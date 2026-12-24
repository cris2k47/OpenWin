// The website's Worker. Cloudflare serves the pages and files build/build.mjs
// puts in dist/ as they are, and runs this for any other address, of which
// only these exist:
//
// - /installer/7-zip, /installer/nanazip, /installer/nanazip-license,
//   /installer/brave, /installer/chrome and /installer/librewolf: the latest
//   installer, or NanaZip's license, streamed from its official link, as those
//   links don't let other websites download from them: the ones site/setup.js
//   has for Brave and Chrome, which always have their latest version, and for
//   7-Zip, NanaZip and LibreWolf, the one in their latest release
//   (sevenZipLink, nanaZipLink and libreWolfLink). Only those links are
//   fetched. A HEAD answers only the installer's size, which the page shows
//   before you download.
// - /count: the download count, in the D1 database wrangler.jsonc binds as
//   DB. A POST, which the page sends once it has made a browser's first
//   download, counts it: how many of each file with each default browser,
//   or None without one, each day (UTC), and in all.
//   Nothing about who downloaded is kept: the browser remembers that it was
//   counted. A GET answers how many downloads there have been in all, which the
//   website's Home page shows.
// - /store-theme/9N6KKQNW55HK: the package of the theme in the Microsoft Store
//   with that ID, which the page adds when you give it a link to the theme.
//   A function on Vercel finds it (see vercel/api/store-theme.js), at the
//   address wrangler.jsonc gives as STORE_LOOKUP, and this streams it from
//   where the Store downloads it, with its name and SHA-256, which the page
//   checks it against.
import { BROWSERS } from './site/setup.js';

// The installers it streams, by the name in their address, each with its
// link, or how it finds it for the ones without a link that always has their
// latest version.
const INSTALLERS = new Map([
    ['7-zip', { name: '7-Zip', latest: sevenZipLink }],
    ['nanazip', { name: 'NanaZip', latest: () => nanaZipLink('msixbundle') }],
    ['nanazip-license', { name: 'NanaZip', latest: () => nanaZipLink('xml') }],
    ['librewolf', { name: 'LibreWolf', latest: libreWolfLink }],
    ...BROWSERS.filter((browser) => browser.installer).map(({ name, installer }) => [name.toLowerCase(), { name, installer }]),
]);

// What the page counts: its two files, with each of its browsers as the
// default one, or None, without any.
const FILES = ['OpenWin.zip', 'autounattend.iso'];
const BROWSER_NAMES = [...BROWSERS.map((browser) => browser.name), 'None'];

// The count's tables, made when they're first needed: the downloads of each
// day, and their total, in its one row, kept so that showing it reads one row
// rather than every day's.
const TABLES = [
    'CREATE TABLE IF NOT EXISTS downloads (day TEXT NOT NULL, file TEXT NOT NULL, browser TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, file, browser))',
    'CREATE TABLE IF NOT EXISTS total (id INTEGER PRIMARY KEY, downloads INTEGER NOT NULL)',
];

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        if (url.pathname === '/count') return request.method === 'GET' ? total(env) : count(request, env, ctx, url);
        const theme = url.pathname.match(/^\/store-theme\/([0-9a-z]{12})$/i)?.[1];
        if (theme && request.method === 'GET') return storeTheme(theme.toUpperCase(), env);

        const item = INSTALLERS.get(url.pathname.match(/^\/installer\/([a-z0-9-]+)$/)?.[1]);
        if (!item || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });

        let link = item.installer;
        let response;
        try {
            link ??= await item.latest();
            // Uncompressed, as far as Cloudflare lets it be: Google gzips
            // Chrome's installer for anyone who accepts it, and a gzipped
            // download's Content-Length is its compressed size, or there's
            // none at all once Cloudflare unzips it on the way. Google gives
            // the installer's own size in X-Identity-Content-Length either way.
            response = await fetch(link, { method: request.method, headers: { 'Accept-Encoding': 'identity' } });
        } catch (error) {
            // No link yet if the latest version wasn't found.
            return failed(link
                ? `Couldn't reach ${item.name}'s download link. Try again in a few minutes.`
                : `Couldn't find ${item.name}'s latest version. Try again in a few minutes.`, { link, reason: String(error) });
        }
        const header = (key) => response.headers.get(key);
        const size = Number(header('X-Identity-Content-Length') ?? header('Content-Length'));
        if (!response.ok || !(size > 0)) {
            await response.body?.cancel();
            // What the link answered, to tell why.
            const answer = { link, status: response.status, size };
            for (const key of ['Content-Length', 'Content-Encoding', 'X-Identity-Content-Length', 'ETag']) answer[key] = header(key);
            return failed(response.ok
                ? `${item.name}'s download link didn't say how big its installer is. Try again in a few minutes.`
                : `${item.name}'s download link answered ${response.status}. Try again in a few minutes.`, answer);
        }
        // The size in a header of its own too, which the answer to a HEAD
        // keeps.
        return new Response(response.body, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(size),
                'X-Installer-Size': String(size),
                'Cache-Control': 'no-store',
            },
        });
    },
};

// The version of the latest release of a repository on GitHub, which its
// releases are named by, from GitHub's link to a file of the latest release: it
// redirects to the file in that release, such as
// .../releases/download/26.06/7zr.exe, even if the release doesn't have it.
// Its link to the latest release's page often answers that there have been too
// many requests from Cloudflare's addresses, which every website on Cloudflare
// shares, and its API allows only 60 an hour from an address without a token.
// Its links to files answer more reliably, but from some of Cloudflare's
// locations they refuse NanaZip's too, or never answer, which this gives up on
// after 5 seconds: the download then has the copy of NanaZip that
// build/build.mjs saves.
async function latestRelease(repository, file) {
    const latest = `https://github.com/${repository}/releases/latest/download/${file}`;
    const response = await fetch(latest, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5_000) });
    const location = response.headers.get('Location');
    const version = location?.match(/\/releases\/download\/(\d+(?:\.\d+)+)\/[^/]+$/)?.[1];
    if (!version) throw new Error(`${latest} answered ${response.status}${location ? `, to ${location}` : ''}`);
    return version;
}

// The link to the latest 7-Zip's installer for x64 PCs, whose name has the
// version, such as .../releases/download/26.06/7z2606-x64.exe.
async function sevenZipLink() {
    const version = await latestRelease('ip7z/7zip', '7zr.exe');
    return `https://github.com/ip7z/7zip/releases/download/${version}/7z${version.replace('.', '')}-x64.exe`;
}

// The link to the latest NanaZip's package, or its license, by its extension,
// whose names have the version too, such as
// .../releases/download/7.0.1935.0/NanaZip_7.0.1935.0.msixbundle.
async function nanaZipLink(extension) {
    const version = await latestRelease('M2Team/NanaZip', `NanaZip.${extension}`);
    return `https://github.com/M2Team/NanaZip/releases/download/${version}/NanaZip_${version}.${extension}`;
}

// The link to LibreWolf's latest installer for x64 PCs, whose name has the
// version, such as librewolf-162.0-1-windows-x86_64-setup.exe, from
// LibreWolf's latest release, as the API of librewolf.dev, which LibreWolf's
// website links to its releases on, answers it: only a link to LibreWolf's
// downloads, on dl.librewolf.net.
const LIBREWOLF_LATEST = 'https://librewolf.dev/api/v1/repos/librewolf/bsys6/releases/latest';

async function libreWolfLink() {
    const response = await fetch(LIBREWOLF_LATEST, { headers: { Accept: 'application/json' } });
    const release = response.ok ? await response.json().catch(() => null) : null;
    const link = (Array.isArray(release?.assets) ? release.assets : [])
        .find((asset) => /^librewolf-[0-9][0-9a-z.-]*-windows-x86_64-setup\.exe$/.test(asset?.name))?.browser_download_url;
    if (typeof link !== 'string' || !link.startsWith('https://dl.librewolf.net/')) {
        throw new Error(`${LIBREWOLF_LATEST} answered ${response.status}${release?.tag_name ? `, with ${release.tag_name}` : ''}${link ? `, with ${link}` : ''}`);
    }
    return link;
}

// An answer that the installer couldn't be streamed, with why for the page
// to show, and what the links answered.
function failed(error, answer, status = 502) {
    return Response.json({ error, answer }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Where the Store downloads packages from: Microsoft's CDN, over HTTP, as the
// Store app on Windows does, as its HTTPS addresses have other websites'
// certificates. The page checks what it gets against the SHA-256 FE3 gives
// for it, over HTTPS.
const STORE_CDN = /^http:\/\/([a-z0-9-]+\.)*dl\.delivery\.mp\.microsoft\.com\/filestreamingservice\/files\//;
// Themes are a few megabytes, and the biggest less than a hundred.
const THEME_LIMIT = 300e6;

// A theme's package, streamed from the Store's CDN.
async function storeTheme(id, env) {
    // The function on Vercel that finds it, which a copy of this website
    // needs a Vercel project of its own for, with its address in
    // wrangler.jsonc and its key as the secret STORE_LOOKUP_KEY, which this
    // takes without spaces or a line break pasted with it.
    const key = env.STORE_LOOKUP_KEY?.trim();
    if (!env.STORE_LOOKUP || !key) return failed('This copy of the website can\'t add themes from the Microsoft Store.', { id }, 503);
    let theme;
    try {
        const lookup = new URL(env.STORE_LOOKUP);
        lookup.searchParams.set('id', id);
        const response = await fetch(lookup, {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(60_000),
        });
        theme = await response.json().catch(() => null);
        // A link that isn't to a theme, with why.
        if (response.status === 404 && typeof theme?.error === 'string') return failed(theme.error, { id }, 404);
        if (!response.ok || typeof theme !== 'object' || theme === null) {
            // Vercel's firewall says so when it stopped the request itself.
            const mitigated = response.headers.get('x-vercel-mitigated');
            throw new Error(`${lookup.host} answered ${response.status}${mitigated ? ` (x-vercel-mitigated: ${mitigated})` : ''}: ${JSON.stringify(theme?.error ?? theme)}`);
        }
    } catch (error) {
        console.error(`Couldn't find ${id}'s package: ${error.stack ?? error}`);
        return failed('Couldn\'t reach the Microsoft Store. Try again in a few minutes.', { id, reason: String(error) });
    }
    // Only a package from the Store's CDN, with what the page checks it by.
    if (typeof theme.name !== 'string' || typeof theme.file !== 'string' || !/^[0-9a-f]{64}$/.test(theme.sha256) ||
        typeof theme.url !== 'string' || !STORE_CDN.test(theme.url) ||
        !Number.isSafeInteger(theme.size) || theme.size <= 0 || theme.size > THEME_LIMIT) {
        const name = typeof theme.name === 'string' ? theme.name : 'the theme';
        return failed(`The Microsoft Store gave a download of ${name} that this website doesn't take.`, { id, url: theme.url, size: theme.size });
    }
    let response;
    try {
        response = await fetch(theme.url, { headers: { 'Accept-Encoding': 'identity' } });
    } catch (error) {
        return failed(`Couldn't download ${theme.name} from the Microsoft Store. Try again in a few minutes.`, { id, reason: String(error) });
    }
    const length = response.headers.get('Content-Length');
    if (!response.ok || (length !== null && Number(length) !== theme.size)) {
        await response.body?.cancel();
        return failed(`The Microsoft Store's download of ${theme.name} answered ${response.status}. Try again in a few minutes.`, { id, status: response.status, length, size: theme.size });
    }
    return new Response(response.body, {
        headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(theme.size),
            'X-Package-Size': String(theme.size),
            'X-Theme-Name': encodeURIComponent(theme.name),
            'X-Package-Name': encodeURIComponent(theme.file),
            'X-Package-SHA256': theme.sha256,
            'Cache-Control': 'no-store',
        },
    });
}

// Adds one to today's count for the file and default browser in the
// address, and to the total, for a POST from the website's own page, which
// other websites' pages can't send.
function count(request, env, ctx, url) {
    const file = url.searchParams.get('file');
    const browser = url.searchParams.get('browser');
    const origin = request.headers.get('Origin');
    if (request.method !== 'POST' || (origin && origin !== url.origin) || !FILES.includes(file) || !BROWSER_NAMES.includes(browser)) {
        return new Response('Not found', { status: 404 });
    }
    const day = new Date().toISOString().slice(0, 10);
    // After answering: the page doesn't wait for it.
    ctx.waitUntil(env.DB.batch([
        ...TABLES.map((sql) => env.DB.prepare(sql)),
        env.DB.prepare('INSERT INTO downloads (day, file, browser, count) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, file, browser) DO UPDATE SET count = count + 1')
            .bind(day, file, browser),
        env.DB.prepare('INSERT INTO total (id, downloads) VALUES (1, 1) ON CONFLICT (id) DO UPDATE SET downloads = downloads + 1'),
    ]).catch((error) => console.error(`Couldn't count the download: ${error}`)));
    return new Response(null, { status: 204 });
}

// How many downloads there have been in all, as { "downloads": 1234 }.
async function total(env) {
    try {
        const results = await env.DB.batch([...TABLES.map((sql) => env.DB.prepare(sql)), env.DB.prepare('SELECT downloads FROM total')]);
        const downloads = results.at(-1).results[0]?.downloads ?? 0;
        return Response.json({ downloads }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        console.error(`Couldn't read the download count: ${error}`);
        return Response.json({ error: 'Couldn\'t read the download count.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
}
