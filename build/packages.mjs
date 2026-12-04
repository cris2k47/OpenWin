// Builds the empty Windows packages OpenWin installs in place of the ones it
// removes, with nothing but Node, so that they build on Linux. Each has the
// name of the package it replaces and a higher version than any Windows
// ships, so Windows replaces that package, and everything it installed, with
// nothing.
//
// Where a package holds much more than what OpenWin removes, it builds a
// package of its own instead, which empties only the components it lists,
// the parts Windows' packages are made of. Windows keeps only the highest
// version of a component, so it removes the files and registry values of the
// one it had, and the packages it came with stay as they are.
//
// A package is a cabinet with its manifest, update.mum, and a catalog,
// update.cat, which lists the manifest's hashes and which Windows checks the
// signature of, along with the manifests of the components it empties. This
// builds them as makecat, signtool and makecab do on Windows: the same
// catalog, signed with a certificate made for each build, which Windows
// accepts once OpenWin adds an empty test root key.
//
// build.mjs builds one for each Windows package site/setup.js can replace.
// To build empty ones by hand: node build/packages.mjs <folder> <package name>...
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// DER, the encoding of everything in a catalog and a certificate.
function header(tag, length) {
    if (length < 0x80) return Buffer.from([tag, length]);
    const bytes = [];
    for (let n = length; n > 0; n = Math.floor(n / 256)) bytes.unshift(n % 256);
    return Buffer.from([tag, 0x80 | bytes.length, ...bytes]);
}
const tlv = (tag, ...parts) => {
    const value = Buffer.concat(parts.flat());
    return Buffer.concat([header(tag, value.length), value]);
};
const sequence = (...parts) => tlv(0x30, ...parts);
// A SET OF, in the order DER sorts it.
const set = (...parts) => tlv(0x31, ...[...parts.flat()].sort(Buffer.compare));
const tagged = (number, ...parts) => tlv(0xa0 | number, ...parts);
const empty = (number) => Buffer.from([0x80 | number, 0]);
const nothing = Buffer.from([0x05, 0]);
const octets = (bytes) => tlv(0x04, bytes);
const printable = (text) => tlv(0x13, Buffer.from(text, 'ascii'));
const utf8 = (text) => tlv(0x0c, Buffer.from(text, 'utf8'));
const bits = (bytes) => tlv(0x03, Buffer.from([0]), bytes);
const yes = Buffer.from([0x01, 0x01, 0xff]);
const number = (value) => tlv(0x02, Buffer.from([value]));

// What a DER element holds, without its tag and length.
function contentsOf(element) {
    return element.subarray(2 + (element[1] & 0x80 ? element[1] & 0x7f : 0));
}

// An unsigned big-endian number, such as a serial number.
function integer(bytes) {
    let value = bytes;
    while (value.length > 1 && value[0] === 0 && !(value[1] & 0x80)) value = value.subarray(1);
    if (value[0] & 0x80) value = Buffer.concat([Buffer.from([0]), value]);
    return tlv(0x02, value);
}

function oid(dotted) {
    const [first, second, ...rest] = dotted.split('.').map(Number);
    const bytes = [40 * first + second];
    for (const arc of rest) {
        const chunk = [arc % 128];
        for (let n = Math.floor(arc / 128); n > 0; n = Math.floor(n / 128)) chunk.unshift(0x80 | (n % 128));
        bytes.push(...chunk);
    }
    return tlv(0x06, Buffer.from(bytes));
}

// UTCTime up to 2049, GeneralizedTime after, as X.509 has them.
function time(date) {
    const pad = (value, width = 2) => String(value).padStart(width, '0');
    const rest = pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) + pad(date.getUTCHours()) +
        pad(date.getUTCMinutes()) + pad(date.getUTCSeconds()) + 'Z';
    const year = date.getUTCFullYear();
    return year < 2050 ? tlv(0x17, Buffer.from(pad(year % 100) + rest)) : tlv(0x18, Buffer.from(pad(year, 4) + rest));
}

const SHA256 = sequence(oid('2.16.840.1.101.3.4.2.1'), nothing);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest();
const sha1 = (bytes) => createHash('sha1').update(bytes).digest();

// The name on the certificate, as signtool's packages have it: Windows'
// component servicing checks these packages against it.
const NAME = sequence(
    set(sequence(oid('2.5.4.6'), printable('US'))),
    set(sequence(oid('2.5.4.8'), utf8('Washington'))),
    set(sequence(oid('2.5.4.7'), utf8('Redmond'))),
    set(sequence(oid('2.5.4.10'), utf8('Microsoft Corporation'))),
    set(sequence(oid('2.5.4.3'), utf8('Microsoft Windows'))),
);

// A self-signed certificate for Windows System Component Verification, made
// for each build, with its key.
function certificate() {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const serial = randomBytes(16);
    serial[0] &= 0x7f;
    const extensions = sequence(
        sequence(oid('2.5.29.37'), octets(sequence(oid('1.3.6.1.4.1.311.10.3.6')))),
        sequence(oid('2.5.29.17'), octets(sequence(tagged(4, sequence(
            set(sequence(oid('2.5.4.11'), printable('Microsoft Ireland Operations Limited'))),
            set(sequence(oid('2.5.4.5'), printable('229879+500176'))),
        ))))),
        sequence(oid('2.5.29.14'), octets(octets(sha1(publicKey.export({ type: 'pkcs1', format: 'der' }))))),
        sequence(oid('2.5.29.19'), yes, octets(sequence())),
    );
    const signedWith = sequence(oid('1.2.840.113549.1.1.11'), nothing);
    const tbs = sequence(
        tagged(0, number(2)),
        integer(serial),
        signedWith,
        NAME,
        sequence(time(new Date()), time(new Date(Date.UTC(9999, 11, 31, 23, 59, 59)))),
        NAME,
        publicKey.export({ type: 'spki', format: 'der' }),
        tagged(3, extensions),
    );
    const der = sequence(tbs, signedWith, bits(sign('sha256', tbs, privateKey)));
    return { der, serial, privateKey };
}

// A catalog of the files, as makecat makes it from a CDF with CatalogVersion=2,
// HashAlgorithms=SHA256 and each file listed by its hash: each file once by
// its SHA-256, with the hash as Authenticode has it, and once by its SHA-1.
function catalog(files, signer) {
    const memberInfo = sequence(oid('1.3.6.1.4.1.311.12.2.3'), set(empty(2)));
    const members = [];
    for (const bytes of files) {
        const hash = sha256(bytes);
        members.push(sequence(octets(hash), set(
            memberInfo,
            sequence(oid('1.3.6.1.4.1.311.2.1.4'), set(sequence(
                sequence(oid('1.3.6.1.4.1.311.2.1.25'), tagged(2, empty(0))),
                sequence(SHA256, octets(hash)),
            ))),
        )));
        members.push(sequence(octets(sha1(bytes)), set(memberInfo)));
    }
    const list = sequence(
        sequence(oid('1.3.6.1.4.1.311.12.1.1')),
        octets(randomBytes(16)),
        time(new Date()),
        sequence(oid('1.3.6.1.4.1.311.12.1.3'), nothing),
        sequence(...members),
    );
    // The digest covers what the list holds, without its own tag and length.
    const contents = contentsOf(list);
    const attributes = [
        sequence(oid('1.3.6.1.4.1.311.2.1.12'), set(sequence())),
        sequence(oid('1.2.840.113549.1.9.3'), set(oid('1.3.6.1.4.1.311.10.1'))),
        sequence(oid('1.2.840.113549.1.9.4'), set(octets(sha256(contents)))),
    ];
    const signed = set(...attributes);
    const signerInfo = sequence(
        number(1),
        sequence(NAME, integer(signer.serial)),
        SHA256,
        // The attributes, signed as a SET OF, with their tag as [0].
        Buffer.concat([Buffer.from([0xa0]), signed.subarray(1)]),
        sequence(oid('1.2.840.113549.1.1.1'), nothing),
        octets(sign('sha256', signed, signer.privateKey)),
    );
    return sequence(oid('1.2.840.113549.1.7.2'), tagged(0, sequence(
        number(1),
        set(SHA256),
        sequence(oid('1.3.6.1.4.1.311.10.1'), tagged(0, list)),
        tagged(0, signer.der),
        set(signerInfo),
    )));
}

// The version of every package and component built here: higher than any
// Windows ships, so Windows keeps them in place of its own.
const VERSION = '10.0.65535.65535';

// A manifest, with these lines in its assembly.
function assembly(lines) {
    return Buffer.from([
        '<?xml version="1.0" encoding="utf-8" standalone="yes"?>',
        '<assembly xmlns="urn:schemas-microsoft-com:asm.v3" manifestVersion="1.0" copyright="OpenWin">',
        ...lines.map((line) => `  ${line}`),
        '</assembly>',
        '',
    ].join('\r\n'), 'utf8');
}

// The manifest of an empty package, as the release has always built it.
function manifest(name) {
    return assembly([
        `<assemblyIdentity name="${name}" version="${VERSION}" processorArchitecture="amd64" language="neutral" buildType="release" publicKeyToken="31bf3856ad364e35"/>`,
        `<package identifier="${name}" releaseType="Feature Pack"></package>`,
    ]);
}

// A component, by its name, for x64 and language neutral unless it says
// otherwise: { name, architecture: 'wow64' } for the 32-bit one, which x64
// Windows has for some, or { name, language } for one language's.
function component(entry) {
    return { architecture: 'amd64', language: 'neutral', ...(typeof entry === 'string' ? { name: entry } : entry) };
}

function identity({ name, architecture, language }) {
    return `<assemblyIdentity name="${name}" version="${VERSION}" processorArchitecture="${architecture}" language="${language}" buildType="release" publicKeyToken="31bf3856ad364e35" versionScope="nonSxS"/>`;
}

// The name a package gives a component's manifest, the one Windows gives it
// in WinSxS: its architecture, name, public key token, version and culture,
// none for language neutral, and a hash of its identity.
const MASK = 0xffffffffffffffffn;
function identityHash(text) {
    const parts = [0n, 0n, 0n, 0n];
    const lower = text.toLowerCase();
    for (let i = 0; i < lower.length; i++) {
        parts[i % 4] = (parts[i % 4] * 0x1003fn + BigInt(lower.charCodeAt(i))) & 0xffffffffn;
    }
    return (parts[0] * 0x1e5fffffd27n + parts[1] * 0xffffffdc00000051n + parts[2] * 0x1fffffff7n + parts[3]) & MASK;
}

function sxsName({ name, architecture, language }, version = VERSION) {
    const culture = language === 'neutral' ? 'none' : language;
    let key = 0n;
    for (const [attribute, value] of [['name', name], ['culture', culture], ['version', version],
        ['publicKeyToken', '31bf3856ad364e35'], ['processorArchitecture', architecture], ['versionScope', 'nonSxS']]) {
        if (value === 'none') continue;
        key = (identityHash(value) + 0x1fffffff7n * identityHash(attribute) + 0x1fffffff7n * key) & MASK;
    }
    const clean = name.replace(/[^A-Za-z0-9._-]/g, '');
    const short = clean.length > 40 ? `${clean.slice(0, 19)}..${clean.slice(-19)}` : clean;
    const place = culture.length > 8 ? `${culture.slice(0, 3)}..${culture.slice(-3)}` : culture;
    return [architecture, short, '31bf3856ad364e35', version, place, key.toString(16).padStart(16, '0')].join('_').toLowerCase();
}

// The files of a package of OpenWin's own that empties components: a
// manifest for each, with its identity, the higher version and nothing else,
// and a deployment that installs them, which the package's one update
// installs. Windows takes a manifest of a single component, found by its
// name, for each component the deployment lists, and installs no component
// that isn't in a deployment.
function componentFiles(name, entries) {
    const components = entries.map(component);
    const deployment = component(`${name}-Deployment`);
    return [
        ['update.mum', assembly([
            `<assemblyIdentity name="${name}" version="${VERSION}" processorArchitecture="amd64" language="neutral" buildType="release" publicKeyToken="31bf3856ad364e35"/>`,
            `<package identifier="${name}" releaseType="Feature Pack">`,
            `  <update name="${deployment.name}">`,
            '    <component>',
            `      ${identity(deployment)}`,
            '    </component>',
            '  </update>',
            '</package>',
        ])],
        [`${sxsName(deployment)}.manifest`, assembly([
            identity(deployment),
            '<deployment xmlns="urn:schemas-microsoft-com:asm.v3"/>',
            ...components.flatMap((each) => [
                '<dependency discoverable="yes">',
                '  <dependentAssembly dependencyType="install">',
                `    ${identity(each)}`,
                '  </dependentAssembly>',
                '</dependency>',
            ]),
        ])],
        ...components.map((each) => [`${sxsName(each)}.manifest`, assembly([identity(each)])]),
    ];
}

// A cabinet's checksum of a data block, as MS-CAB defines it.
function checksum(bytes, seed) {
    let sum = seed >>> 0;
    const whole = bytes.length - (bytes.length % 4);
    for (let i = 0; i < whole; i += 4) sum = (sum ^ bytes.readUInt32LE(i)) >>> 0;
    let rest = 0;
    for (let i = whole; i < bytes.length; i++) rest = ((rest << 8) | bytes[i]) >>> 0;
    return (sum ^ rest) >>> 0;
}

// A cabinet with the files in one uncompressed folder.
function cabinet(files) {
    const now = new Date();
    const date = ((now.getUTCFullYear() - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate();
    const clock = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | Math.floor(now.getUTCSeconds() / 2);
    const data = Buffer.concat(files.map(([, bytes]) => bytes));
    const entries = [];
    let offset = 0;
    for (const [name, bytes] of files) {
        const entry = Buffer.alloc(16);
        entry.writeUInt32LE(bytes.length, 0);
        entry.writeUInt32LE(offset, 4);
        entry.writeUInt16LE(0, 8);
        entry.writeUInt16LE(date, 10);
        entry.writeUInt16LE(clock, 12);
        entry.writeUInt16LE(0x20, 14);
        entries.push(Buffer.concat([entry, Buffer.from(name + '\0', 'ascii')]));
        offset += bytes.length;
    }
    const blocks = [];
    for (let start = 0; start < data.length; start += 0x8000) {
        const chunk = data.subarray(start, start + 0x8000);
        const block = Buffer.alloc(8);
        block.writeUInt16LE(chunk.length, 4);
        block.writeUInt16LE(chunk.length, 6);
        block.writeUInt32LE(checksum(block.subarray(4, 8), checksum(chunk, 0)), 0);
        blocks.push(Buffer.concat([block, chunk]));
    }
    const filesAt = 36 + 8;
    const dataAt = filesAt + entries.reduce((total, entry) => total + entry.length, 0);
    const size = dataAt + blocks.reduce((total, block) => total + block.length, 0);
    const head = Buffer.alloc(36);
    head.write('MSCF', 0, 'ascii');
    head.writeUInt32LE(size, 8);
    head.writeUInt32LE(filesAt, 16);
    head.writeUInt8(3, 24);
    head.writeUInt8(1, 25);
    head.writeUInt16LE(1, 26);
    head.writeUInt16LE(files.length, 28);
    head.writeUInt16LE(randomBytes(2).readUInt16LE(0), 32);
    const folder = Buffer.alloc(8);
    folder.writeUInt32LE(dataAt, 0);
    folder.writeUInt16LE(blocks.length, 4);
    folder.writeUInt16LE(0, 6);
    return Buffer.concat([head, folder, ...entries, ...blocks]);
}

// The packages, by name, as the bytes of their cabinets, all signed with the
// same certificate: empty ones, and OpenWin's own for the names that
// components has, which empty the components it lists for them.
export function buildPackages(names, components = {}) {
    const signer = certificate();
    return names.map((name) => {
        const [mum, ...rest] = components[name] ? componentFiles(name, components[name]) : [['update.mum', manifest(name)]];
        const cat = catalog([mum, ...rest].map(([, bytes]) => bytes), signer);
        return { name, cab: cabinet([mum, ['update.cat', cat], ...rest]) };
    });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [folder, ...names] = process.argv.slice(2);
    if (!folder || !names.length) {
        console.error('Usage: node build/packages.mjs <folder> <package name>...');
        process.exit(1);
    }
    mkdirSync(folder, { recursive: true });
    for (const { name, cab } of buildPackages(names)) {
        writeFileSync(join(folder, `${name}.cab`), cab);
        console.log(`${name}.cab`);
    }
}
