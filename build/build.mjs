// Builds the website into dist/, which Cloudflare serves:
//
// - The pages, from site/, with how each of Windows' themes looks in
//   start.js.
// - oem.json, with the files of the repository's $OEM$ folder, which the page
//   puts in your download as your choices need them, and the size and
//   SHA-256 of each package.
// - files/, with the packages RemovePkgs.cmd installs, which packages.mjs
//   makes.
//
// The installers aren't in it: the page downloads the latest of each from
// its link through worker.js as you download.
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
import { COMPONENT_PACKAGES, PACKAGES, THEMES, themeLook } from '../site/setup.js';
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
const oem = { files: {}, packages: {} };
for (const file of walk(join(root, '$OEM$'))) {
    oem.files[relative(root, file).split(sep).join('/')] = readFileSync(file).toString('base64');
}

for (const { name, cab } of buildPackages(PACKAGES, COMPONENT_PACKAGES)) {
    writeFileSync(join(dist, 'files', `${name}.cab`), cab);
    oem.packages[name] = { file: `files/${name}.cab`, size: cab.length, sha256: sha256(cab) };
    console.log(`Built ${name}.cab`);
}

writeFileSync(join(dist, 'oem.json'), JSON.stringify(oem));
console.log(`Built the site in ${relative(process.cwd(), dist) || '.'}`);
