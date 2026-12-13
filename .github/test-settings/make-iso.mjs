// Temporary: makes autounattend.iso with the website's iso.js from a folder,
// the test's answer file and scripts, for the virtual machine's
// second CD/DVD drive.
//
// Usage: node make-iso.mjs <folder> <iso>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { iso } from '../../site/iso.js';

const [folder, out] = process.argv.slice(2);
const files = [];
(function walk(dir) {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else files.push({ path: relative(folder, path).split(sep).join('/'), data: new Uint8Array(readFileSync(path)) });
    }
})(folder);
writeFileSync(out, Buffer.from(await iso(files).arrayBuffer()));
console.log(`Wrote ${out} with ${files.length} files`);
