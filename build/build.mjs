// Builds the website into dist/, which Cloudflare serves:
//
// - The pages, from site/.
// - oem.json, with the files of the repository's $OEM$ folders, the shared one
//   and each browser's, which the page puts in your download, and the pins of
//   the installers: the JSON files among them, each with the version, link,
//   size and SHA-256 of the installer it stands for.
// - files/, with 7-Zip's installer, downloaded from its pinned link and
//   checked against its pin, and the packages RemovePkgs.cmd installs,
//   which packages.mjs makes.
//
// Brave's and Chrome's installers are too big for Cloudflare, which serves
// files of up to 25 MiB, so the page downloads them through worker.js instead.
//
// Cloudflare runs this as the build command and serves dist/, as
// wrangler.jsonc says. To try the site on your computer, with Node:
//
//     node build/build.mjs
//     npx wrangler dev
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSERS, COMPONENT_PACKAGES, PACKAGES } from '../site/setup.js';
import { buildPackages } from './packages.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function* walk(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) yield* walk(path);
        else yield path;
    }
}

async function download(url) {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`${url} answered ${response.status}`);
            return Buffer.from(await response.arrayBuffer());
        } catch (error) {
            if (attempt === 4) throw error;
            console.warn(`${error.message}, retrying`);
            await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
        }
    }
}

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'site'), dist, { recursive: true });
mkdirSync(join(dist, 'files'));

// The shared $OEM$ folder, at the root of the repository, and each browser's.
const oem = { folders: {}, pins: {}, packages: {} };
for (const folder of ['', ...BROWSERS.map((browser) => browser.name)]) {
    const base = join(root, folder);
    oem.folders[folder] = {};
    for (const file of walk(join(base, '$OEM$'))) {
        const path = relative(base, file).split(sep).join('/');
        const pin = path.match(/^\$OEM\$\/\$\$\/Setup\/Files\/([^/]+)\.json$/);
        if (pin) oem.pins[pin[1]] = { ...JSON.parse(readFileSync(file, 'utf8')), folder, path };
        else oem.folders[folder][path] = readFileSync(file).toString('base64');
    }
}

// 7-Zip's installer is small enough to serve from here.
const sevenZip = oem.pins['7-Zip'];
const name = sevenZip.url.slice(sevenZip.url.lastIndexOf('/') + 1);
console.log(`Downloading 7-Zip ${sevenZip.version} from ${sevenZip.url}`);
const installer = await download(sevenZip.url);
if (installer.length !== sevenZip.size || sha256(installer) !== sevenZip.sha256) {
    throw new Error(`${sevenZip.url} isn't the pinned 7-Zip ${sevenZip.version}.`);
}
writeFileSync(join(dist, 'files', name), installer);
sevenZip.file = `files/${name}`;

for (const { name, cab } of buildPackages(PACKAGES, COMPONENT_PACKAGES)) {
    writeFileSync(join(dist, 'files', `${name}.cab`), cab);
    oem.packages[name] = { file: `files/${name}.cab`, size: cab.length, sha256: sha256(cab) };
    console.log(`Built ${name}.cab`);
}

writeFileSync(join(dist, 'oem.json'), JSON.stringify(oem));
console.log(`Built the site in ${relative(process.cwd(), dist) || '.'}`);
