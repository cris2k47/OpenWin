// Builds the website into dist/, which Cloudflare serves:
//
// - The pages, from site/, with how each of Windows' themes looks in
//   start.js.
// - oem.json, with the files of the repository's $OEM$ folder, which the page
//   puts in your download as your choices need them, and the size and
//   SHA-256 of each file in files/.
// - files/, with the packages RemovePkgs.cmd installs, which packages.mjs
//   makes, and a copy of NanaZip.
//
// The other installers aren't in it: the page downloads the latest of each
// from its link through worker.js as you download, and NanaZip's too. But
// GitHub refuses worker.js from some of Cloudflare's locations, and the
// download then has the copy.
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
import { PACKAGES, THEMES, themeLook } from '../site/setup.js';
import worker from '../worker.js';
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

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'site'), dist, { recursive: true });
// How each of Windows' themes looks, by its place in THEMES, for start.js to
// start the window with a preset link's.
const start = join(dist, 'start.js');
const script = readFileSync(start, 'utf8');
if (!script.includes('const LOOKS = [];')) throw new Error('start.js has no LOOKS to put the themes\' looks in.');
writeFileSync(start, script.replace('const LOOKS = [];', () => `const LOOKS = ${JSON.stringify(THEMES.map(themeLook))};`));
mkdirSync(join(dist, 'files'));

// The repository's $OEM$ folder.
const oem = { files: {}, packages: {}, copies: {} };
for (const file of walk(join(root, '$OEM$'))) {
    oem.files[relative(root, file).split(sep).join('/')] = readFileSync(file).toString('base64');
}

for (const { name, cab } of buildPackages(PACKAGES)) {
    writeFileSync(join(dist, 'files', `${name}.cab`), cab);
    oem.packages[name] = { file: `files/${name}.cab`, size: cab.length, sha256: sha256(cab) };
    console.log(`Built ${name}.cab`);
}

// NanaZip's latest package and license, from GitHub as worker.js gets them, or
// if GitHub refuses this too, the copy openwin.dev has from its last build.
for (const [address, file] of [['nanazip', 'NanaZip.msixbundle'], ['nanazip-license', 'NanaZip.xml']]) {
    let response = await worker.fetch(new Request(`https://openwin.dev/installer/${address}`), {});
    if (!response.ok) {
        console.log(`GitHub didn't give ${file}: ${await response.text()}`);
        response = await fetch(`https://openwin.dev/files/${file}`);
        if (!response.ok) throw new Error(`openwin.dev has no copy of ${file}: ${response.status}`);
    }
    const copy = Buffer.from(await response.arrayBuffer());
    writeFileSync(join(dist, 'files', file), copy);
    oem.copies[file] = { url: `files/${file}`, size: copy.length, sha256: sha256(copy) };
    console.log(`Copied ${file}`);
}

writeFileSync(join(dist, 'oem.json'), JSON.stringify(oem));
console.log(`Built the site in ${relative(process.cwd(), dist) || '.'}`);
