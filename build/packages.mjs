// Builds the packages OpenWin installs to remove Windows' system packages,
// with nothing but Node, so that they build on Linux. Each is OpenWin's
// package for one of them, such as OpenWin-OneDrive, with an empty package
// for each of Windows' packages it replaces, which has its name and a higher
// version than any Windows ships, so Windows replaces those packages, and
// everything they installed, with nothing. The empty ones are hidden parts of
// OpenWin's, as Windows' language packs have theirs, so DISM lists only
// OpenWin's.
//
// A package is a cabinet with its manifest, update.mum, and a catalog,
// update.cat, which lists the manifest's hashes and which Windows checks the
// signature of, and the manifest and catalog of each package in it, by its
// full name. This builds them as makecat, signtool and makecab do on
// Windows: the same catalogs, signed with a certificate made for each build,
// which Windows accepts once OpenWin adds an empty test root key.
//
// build.mjs builds one for each of site/setup.js's system packages.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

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

// The version of every package built here, the highest there can be.
const VERSION = '65535.65535.65535.65535';
const identity = (name) => `<assemblyIdentity name="${name}" version="${VERSION}" processorArchitecture="amd64" language="neutral" buildType="release" publicKeyToken="31bf3856ad364e35"/>`;

// The manifest of an empty package.
function manifest(name) {
    return Buffer.from([
        '<?xml version="1.0" encoding="utf-8" standalone="yes"?>',
        '<assembly xmlns="urn:schemas-microsoft-com:asm.v3" manifestVersion="1.0" copyright="OpenWin">',
        `  ${identity(name)}`,
        `  <package identifier="${name}" releaseType="Feature Pack"></package>`,
        '</assembly>',
        '',
    ].join('\r\n'), 'utf8');
}

// The manifest of OpenWin's package with these empty packages in its cabinet,
// as hidden parts of it.
function parentManifest(name, children) {
    return Buffer.from([
        '<?xml version="1.0" encoding="utf-8" standalone="yes"?>',
        '<assembly xmlns="urn:schemas-microsoft-com:asm.v3" manifestVersion="1.0" copyright="OpenWin">',
        `  ${identity(name)}`,
        `  <package identifier="${name}" releaseType="Feature Pack">`,
        ...children.flatMap((child) => [
            `    <update name="${child}">`,
            '      <package contained="true" integrate="hidden">',
            `        ${identity(child)}`,
            '      </package>',
            '    </update>',
        ]),
        '  </package>',
        '</assembly>',
        '',
    ].join('\r\n'), 'utf8');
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

// The packages, by name, with the Windows packages each replaces, as the
// bytes of their cabinets, all signed with the same certificate.
export function buildPackages(packages) {
    const signer = certificate();
    return Object.entries(packages).map(([name, children]) => {
        const mum = parentManifest(name, children);
        const files = [['update.mum', mum], ['update.cat', catalog([mum], signer)]];
        for (const child of children) {
            const empty = manifest(child);
            const full = `${child}~31bf3856ad364e35~amd64~~${VERSION}`;
            files.push([`${full}.mum`, empty], [`${full}.cat`, catalog([empty], signer)]);
        }
        return { name, cab: cabinet(files) };
    });
}
