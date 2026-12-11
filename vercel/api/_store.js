// A theme in the Microsoft Store, for store-theme.js: what it's called,
// and where its package is, which worker.js streams to the page that adds it.
// The page gives the Store's ID for it, such as 9N6KKQNW55HK, from a link to
// it, such as https://apps.microsoft.com/detail/9n6kkqnw55hk.
//
// The Store's catalog says what each product is: a theme is a package with
// the extension Windows' themes have, and says which of Windows Update's
// categories the Store delivers it in. Windows Update's service for the
// Store, FE3, says which updates that category has, which files each has, and
// for the package's file, where to download it from and its SHA-256, which
// the page checks. FE3 has a certificate from a Microsoft root that only
// Windows trusts, which Cloudflare's Workers don't, so this runs on Vercel,
// whose functions can trust it: store-theme.js sends what's for FE3, with
// post. Its name starts with an underscore so that Vercel neither makes it a
// function of its own nor serves it.
const CATALOG = 'https://displaycatalog.mp.microsoft.com/v7.0/products';
export const FE3 = 'https://fe3.delivery.mp.microsoft.com/ClientWebService/client.asmx';
const NS = 'http://www.microsoft.com/SoftwareDistribution/Server/ClientWebService';
// What a theme's package has, in the catalog.
const THEME_EXTENSION = 'AppExtension-com.microsoft.windows.deskthemepack';

// An error that's the link's, not the website's.
export class NotFound extends Error {}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescape = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');

// The PC FE3 is told it answers, as the Store app on Windows 11 tells it.
const DEVICE = escape(`E:${Object.entries({
    BranchReadinessLevel: 'CB',
    CurrentBranch: 'ge_release',
    FlightRing: 'Retail',
    AttrDataVer: '331',
    InstallLanguage: 'en-US',
    OSUILocale: 'en-US',
    InstallationType: 'Client',
    OSSkuId: '48',
    App: 'WU_STORE',
    AppVer: '1.0',
    OSArchitecture: 'AMD64',
    IsFlightingEnabled: '0',
    TelemetryLevel: '1',
    OSVersion: '10.0.26100.1',
    DeviceFamily: 'Windows.Desktop',
}).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`);

// The theme with the Store's ID id: its name, and its package's file, with
// where to download it from. post(url, envelope) sends FE3 a SOAP envelope
// and gives the text it answers.
export async function findTheme(id, post) {
    const theme = await catalog(id);
    const call = async (action, body, secured = false) => {
        const to = FE3 + (secured ? '/secured' : '');
        return post(to, envelope(action, to, body));
    };
    const cookie = (await call('GetCookie', `<GetCookie xmlns="${NS}"><oldCookie></oldCookie><lastChange>2015-10-21T17:01:07.1472913Z</lastChange><currentTime>${new Date().toISOString()}</currentTime><protocolVersion>1.40</protocolVersion></GetCookie>`))
        .match(/<EncryptedData>([^<]*)<\/EncryptedData>/)?.[1];
    if (!cookie) throw new Error('FE3 gave no cookie.');

    // The category's updates: FE3 answers with those the PC needs first,
    // then the ones they need, so each time it's told the PC has those it
    // gave, until it gives the ones that are packages.
    let installed = [];
    let updates = [];
    for (let pass = 0; pass < 5 && !updates.some((update) => update.leaf); pass++) {
        const text = await call('SyncUpdates', syncUpdates(cookie, theme.category, installed));
        updates = [...text.matchAll(/<UpdateInfo>([\s\S]*?)<\/UpdateInfo>/g)].map(([, info]) => ({
            id: info.match(/<ID>(\d+)<\/ID>/)?.[1],
            leaf: /<IsLeaf>true<\/IsLeaf>/.test(info),
            xml: unescape(info.match(/<Xml>([\s\S]*?)<\/Xml>/)?.[1] ?? ''),
        }));
        const extended = new Map([...text.matchAll(/<Update>\s*<ID>(\d+)<\/ID>\s*<Xml>([\s\S]*?)<\/Xml>/g)].map(([, update, xml]) => [update, unescape(xml)]));
        for (const update of updates) update.extended = extended.get(update.id) ?? '';
        const others = updates.filter((update) => !update.leaf).map((update) => update.id);
        if (!others.length) break;
        installed = [...new Set([...installed, ...others])];
    }

    // The package's file: the one named as the catalog names the package,
    // or if none is, the biggest package.
    const files = updates.filter((update) => update.leaf).flatMap((update) => {
        const identity = update.xml.match(/<UpdateIdentity UpdateID="([^"]+)" RevisionNumber="(\d+)"/);
        if (!identity) return [];
        return [...update.extended.matchAll(/<File ([^>]*)>([\s\S]*?)<\/File>/g)].map(([, attributes, inside]) => {
            const get = (name) => unescape(attributes.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? '');
            return {
                update: identity[1],
                revision: identity[2],
                name: get('FileName'),
                package: get('InstallerSpecificIdentifier'),
                size: Number(get('Size')),
                sha1: get('Digest'),
                sha256: inside.match(/<AdditionalDigest Algorithm="SHA256">([^<]*)<\/AdditionalDigest>/)?.[1] ?? '',
            };
        });
    }).filter((file) => /\.(appx|msix)(bundle)?$/i.test(file.name) && file.sha256);
    const file = files.find((each) => theme.packages.includes(each.package.toLowerCase())) ??
        files.sort((a, b) => b.size - a.size)[0];
    if (!file) throw new Error(`FE3 has no package for ${theme.category}.`);

    const locations = await call('GetExtendedUpdateInfo2', `<GetExtendedUpdateInfo2 xmlns="${NS}">
<updateIDs><UpdateIdentity><UpdateID>${file.update}</UpdateID><RevisionNumber>${file.revision}</RevisionNumber></UpdateIdentity></updateIDs>
<infoTypes><XmlUpdateFragmentType>FileUrl</XmlUpdateFragmentType><XmlUpdateFragmentType>FileDecryption</XmlUpdateFragmentType></infoTypes>
<deviceAttributes>${DEVICE}</deviceAttributes>
</GetExtendedUpdateInfo2>`, true);
    const url = [...locations.matchAll(/<FileLocation><FileDigest>([^<]*)<\/FileDigest><Url>([^<]*)<\/Url><\/FileLocation>/g)]
        .find(([, digest]) => digest === file.sha1)?.[2];
    if (!url) throw new Error(`FE3 gave no link to ${file.name}.`);
    return {
        name: theme.name,
        file: file.package || file.name,
        size: file.size,
        sha256: hex(file.sha256),
        url: unescape(url),
    };
}

// The product in the catalog, if it's a theme: its name, the category its
// packages are in, and their full names.
async function catalog(id) {
    const response = await fetch(`${CATALOG}?bigIds=${id}&market=US&languages=en-US`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`The Store's catalog answered ${response.status}.`);
    const product = (await response.json()).Products?.[0];
    if (!product) throw new NotFound('There\'s nothing in the Microsoft Store with this link. Copy it again from the theme\'s page in the Store.');
    const name = product.LocalizedProperties?.[0]?.ProductTitle ?? id;
    const skus = (product.DisplaySkuAvailabilities ?? []).map((each) => each.Sku?.Properties ?? {});
    const packages = skus.flatMap((sku) => sku.Packages ?? [])
        .filter((item) => (item.Applications ?? []).some((application) => (application.Extensions ?? []).includes(THEME_EXTENSION)));
    const category = skus.map((sku) => sku.FulfillmentData?.WuCategoryId).find(Boolean);
    if (!packages.length || !category) throw new NotFound(`${name} isn't a theme. Choose one from the Store's themes.`);
    return { name, category, packages: packages.map((item) => String(item.PackageFullName).toLowerCase()) };
}

function envelope(action, to, body) {
    const now = new Date();
    const later = new Date(now.getTime() + 5 * 60 * 1000);
    return `<s:Envelope xmlns:a="http://www.w3.org/2005/08/addressing" xmlns:s="http://www.w3.org/2003/05/soap-envelope">
<s:Header>
<a:Action s:mustUnderstand="1">${NS}/${action}</a:Action>
<a:MessageID>urn:uuid:${crypto.randomUUID()}</a:MessageID>
<a:To s:mustUnderstand="1">${to}</a:To>
<o:Security s:mustUnderstand="1" xmlns:o="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
<Timestamp xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd"><Created>${now.toISOString()}</Created><Expires>${later.toISOString()}</Expires></Timestamp>
<wuws:WindowsUpdateTicketsToken wsu:id="ClientMSA" xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd" xmlns:wuws="http://schemas.microsoft.com/msus/2014/10/WindowsUpdateAuthorization"><TicketType Name="MSA" Version="1.0" Policy="MBI_SSL"><User/></TicketType></wuws:WindowsUpdateTicketsToken>
</o:Security>
</s:Header>
<s:Body>${body}</s:Body>
</s:Envelope>`;
}

function syncUpdates(cookie, category, installed) {
    return `<SyncUpdates xmlns="${NS}">
<cookie><Expiration>2045-03-11T02:02:48Z</Expiration><EncryptedData>${cookie}</EncryptedData></cookie>
<parameters>
<ExpressQuery>false</ExpressQuery>
<InstalledNonLeafUpdateIDs>${installed.map((id) => `<int>${id}</int>`).join('')}</InstalledNonLeafUpdateIDs>
<OtherCachedUpdateIDs></OtherCachedUpdateIDs>
<SkipSoftwareSync>false</SkipSoftwareSync>
<NeedTwoGroupOutOfScopeUpdates>true</NeedTwoGroupOutOfScopeUpdates>
<FilterAppCategoryIds><CategoryIdentifier><Id>${category}</Id></CategoryIdentifier></FilterAppCategoryIds>
<TreatAppCategoryIdsAsInstalled>true</TreatAppCategoryIdsAsInstalled>
<AlsoPerformRegularSync>false</AlsoPerformRegularSync>
<ComputerSpec/>
<ExtendedUpdateInfoParameters><XmlUpdateFragmentTypes><XmlUpdateFragmentType>Extended</XmlUpdateFragmentType></XmlUpdateFragmentTypes><Locales><string>en-US</string><string>en</string></Locales></ExtendedUpdateInfoParameters>
<ClientPreferredLanguages><string>en-US</string></ClientPreferredLanguages>
<ProductsParameters><SyncCurrentVersionOnly>false</SyncCurrentVersionOnly><DeviceAttributes>${DEVICE}</DeviceAttributes><CallerAttributes>${escape('E:Interactive=1&IsSeeker=1&')}</CallerAttributes><Products/></ProductsParameters>
</parameters>
</SyncUpdates>`;
}

// A digest in base64, as FE3 gives it, in hex.
function hex(base64) {
    return [...atob(base64)].map((character) => character.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}
