// Writes an ISO image, for a virtual machine's second CD/DVD drive, from the
// same files as the zip: an ISO 9660 file system, with Joliet's long names,
// which Windows Setup reads, and ISO 9660's own short ones for anything that
// doesn't. Like the zip, it's a Blob, with each file's bytes as they are.

const SECTOR = 2048;
const encoder = new TextEncoder();

// The CD's label, which Windows shows for the drive.
const LABEL = 'OPENWIN';

// Numbers in both byte orders, as ISO 9660 has most of them.
function both32(view, offset, value) {
    view.setUint32(offset, value, true);
    view.setUint32(offset + 4, value, false);
}

function both16(view, offset, value) {
    view.setUint16(offset, value, true);
    view.setUint16(offset + 2, value, false);
}

function ucs2(text) {
    const bytes = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
        bytes[2 * i] = text.charCodeAt(i) >> 8;
        bytes[2 * i + 1] = text.charCodeAt(i) & 0xff;
    }
    return bytes;
}

function compare(a, b) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
}

// A file's or folder's name in a folder, unique there: with Joliet, the name
// itself, and with ISO 9660, up to 30 upper-case letters, digits and
// underscores, with a dot before a file's extension. Files end in ;1, their
// version.
//
// A Joliet name can be up to 103 characters, a file's ;1 included. Joliet's
// specification says 64, but Windows reads names as long as their directory
// record holds, 110 characters, and other programs up to 103, such as older
// versions of libarchive. Some files need them, such as the empty packages
// named after Windows' longest ones. A longer name is an error rather than
// cut short, which would leave the file where nothing looks for it.
const JOLIET_LENGTH = 103;
function identifier(name, file, joliet, taken) {
    let text;
    if (joliet) {
        if (name.length + (file ? 2 : 0) > JOLIET_LENGTH) throw new Error(`The name ${name} is too long for an ISO image.`);
        text = name;
    } else {
        const clean = (part) => part.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        const dot = file ? name.lastIndexOf('.') : -1;
        const extension = dot > 0 ? clean(name.slice(dot + 1)).slice(0, 8) : '';
        const base = clean(dot > 0 ? name.slice(0, dot) : name).slice(0, (file ? 29 : 31) - extension.length);
        text = file ? `${base}.${extension}` : base;
        for (let n = 1; taken.has(text); n++) {
            const suffix = `~${n}`;
            const short = base.slice(0, Math.max(1, base.length - suffix.length)) + suffix;
            text = file ? `${short}.${extension}` : short;
        }
    }
    taken.add(text);
    if (file) text += ';1';
    return joliet ? ucs2(text) : encoder.encode(text);
}

// The folders of one of the two trees, ISO 9660's or Joliet's, numbered in the
// order its path table lists them: by level, then by their parent's number,
// then by name. Each has its entries, sorted by name.
function tree(root, joliet) {
    const folders = [];
    const queue = [{ node: root, parent: 1, id: new Uint8Array([0]) }];
    while (queue.length) {
        const folder = queue.shift();
        folder.number = folders.length + 1;
        folders.push(folder);
        const taken = new Set();
        folder.entries = [
            ...[...folder.node.folders].map(([name, node]) => ({ id: identifier(name, false, joliet, taken), node })),
            ...folder.node.files.map((file) => ({ id: identifier(file.name, true, joliet, taken), file })),
        ].sort((a, b) => compare(a.id, b.id));
        for (const entry of folder.entries) {
            if (!entry.node) continue;
            entry.folder = { node: entry.node, parent: folder.number, id: entry.id };
            queue.push(entry.folder);
        }
    }
    return folders;
}

const recordLength = (id) => 33 + id.length + (id.length % 2 ? 0 : 1);

// A folder takes whole sectors, and none of its records may cross from one to
// the next.
function folderSize(folder) {
    let size = 0;
    for (const length of [34, 34, ...folder.entries.map((entry) => recordLength(entry.id))]) {
        if ((size % SECTOR) + length > SECTOR) size = Math.ceil(size / SECTOR) * SECTOR;
        size += length;
    }
    return Math.ceil(size / SECTOR) * SECTOR;
}

function record(id, sector, size, folder, stamp) {
    const bytes = new Uint8Array(recordLength(id));
    const view = new DataView(bytes.buffer);
    bytes[0] = bytes.length;
    both32(view, 2, sector);
    both32(view, 10, size);
    bytes.set(stamp, 18);
    bytes[25] = folder ? 2 : 0;
    both16(view, 28, 1);
    bytes[32] = id.length;
    bytes.set(id, 33);
    return bytes;
}

function folderRecords(folder, folders, stamp) {
    const bytes = new Uint8Array(folder.size);
    const parent = folders[folder.parent - 1];
    let offset = 0;
    const add = (part) => {
        if ((offset % SECTOR) + part.length > SECTOR) offset = Math.ceil(offset / SECTOR) * SECTOR;
        bytes.set(part, offset);
        offset += part.length;
    };
    add(record(new Uint8Array([0]), folder.sector, folder.size, true, stamp));
    add(record(new Uint8Array([1]), parent.sector, parent.size, true, stamp));
    for (const entry of folder.entries) {
        add(entry.folder
            ? record(entry.id, entry.folder.sector, entry.folder.size, true, stamp)
            : record(entry.id, entry.file.sector, entry.file.data.length, false, stamp));
    }
    return bytes;
}

function pathTable(folders, bigEndian) {
    const size = folders.reduce((total, folder) => total + 8 + folder.id.length + (folder.id.length % 2), 0);
    const bytes = new Uint8Array(Math.ceil(size / SECTOR) * SECTOR);
    const view = new DataView(bytes.buffer);
    let offset = 0;
    for (const folder of folders) {
        bytes[offset] = folder.id.length;
        view.setUint32(offset + 2, folder.sector, !bigEndian);
        view.setUint16(offset + 6, folder.parent, !bigEndian);
        bytes.set(folder.id, offset + 8);
        offset += 8 + folder.id.length + (folder.id.length % 2);
    }
    return { bytes, size };
}

// The primary volume descriptor, with ISO 9660's names, or Joliet's
// supplementary one, with UCS-2 text.
function descriptor(joliet, root, tables, sectors, created) {
    const bytes = new Uint8Array(SECTOR);
    const view = new DataView(bytes.buffer);
    const text = (offset, length, value) => {
        if (joliet) {
            for (let i = 0; i + 1 < length; i += 2) {
                const code = i / 2 < value.length ? value.charCodeAt(i / 2) : 0x20;
                bytes[offset + i] = code >> 8;
                bytes[offset + i + 1] = code & 0xff;
            }
        } else {
            bytes.fill(0x20, offset, offset + length);
            bytes.set(encoder.encode(value), offset);
        }
    };
    bytes[0] = joliet ? 2 : 1;
    bytes.set(encoder.encode('CD001'), 1);
    bytes[6] = 1;
    text(8, 32, '');
    text(40, 32, LABEL);
    both32(view, 80, sectors);
    // UCS-2 Level 3.
    if (joliet) bytes.set([0x25, 0x2f, 0x45], 88);
    both16(view, 120, 1);
    both16(view, 124, 1);
    both16(view, 128, SECTOR);
    both32(view, 132, tables.size);
    view.setUint32(140, tables.little, true);
    view.setUint32(148, tables.big, false);
    bytes.set(record(new Uint8Array([0]), root.sector, root.size, true, created.short), 156);
    text(190, 128, LABEL);
    text(318, 128, '');
    text(446, 128, '');
    text(574, 128, 'OPENWIN');
    text(702, 37, '');
    text(739, 37, '');
    text(776, 37, '');
    bytes.set(created.long, 813);
    bytes.set(created.long, 830);
    bytes.set(encoder.encode('0000000000000000'), 847);
    bytes.set(encoder.encode('0000000000000000'), 864);
    bytes[881] = 1;
    return bytes;
}

// The files, each { path, data } with data as a Uint8Array, as for zip().
export function iso(files, date = new Date()) {
    const root = { folders: new Map(), files: [] };
    for (const { path, data } of files) {
        const parts = path.split('/');
        let folder = root;
        for (const part of parts.slice(0, -1)) {
            if (!folder.folders.has(part)) folder.folders.set(part, { folders: new Map(), files: [] });
            folder = folder.folders.get(part);
        }
        folder.files.push({ name: parts.at(-1), data });
    }
    const created = {
        // In UTC, to the second, as directory records and volume descriptors
        // have dates.
        short: new Uint8Array([date.getUTCFullYear() - 1900, date.getUTCMonth() + 1, date.getUTCDate(),
            date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), 0]),
        long: new Uint8Array([...encoder.encode(date.toISOString().replace(/\D/g, '').slice(0, 14) + '00'), 0]),
    };

    // The layout: after the 16 sectors nothing uses and the volume
    // descriptors, the path tables, the folders of each tree, and the files.
    const trees = [tree(root, false), tree(root, true)];
    let sector = 19;
    const tables = trees.map((folders) => {
        const sectors = Math.ceil(folders.reduce((total, folder) => total + 8 + folder.id.length + (folder.id.length % 2), 0) / SECTOR);
        const at = { little: sector, big: sector + sectors };
        sector += 2 * sectors;
        return at;
    });
    for (const folders of trees) {
        for (const folder of folders) {
            folder.size = folderSize(folder);
            folder.sector = sector;
            sector += folder.size / SECTOR;
        }
    }
    const all = trees[0].flatMap((folder) => folder.entries.filter((entry) => entry.file).map((entry) => entry.file));
    for (const file of all) {
        file.sector = file.data.length ? sector : 0;
        sector += Math.ceil(file.data.length / SECTOR);
    }

    const parts = [new Uint8Array(16 * SECTOR)];
    const written = trees.map((folders) => [pathTable(folders, false), pathTable(folders, true)]);
    for (const [index, folders] of trees.entries()) {
        parts.push(descriptor(index === 1, folders[0], { ...tables[index], size: written[index][0].size }, sector, created));
    }
    const terminator = new Uint8Array(SECTOR);
    terminator.set([255, ...encoder.encode('CD001'), 1]);
    parts.push(terminator);
    for (const [little, big] of written) parts.push(little.bytes, big.bytes);
    for (const folders of trees) for (const folder of folders) parts.push(folderRecords(folder, folders, created.short));
    for (const file of all) {
        parts.push(file.data);
        const rest = file.data.length % SECTOR;
        if (rest) parts.push(new Uint8Array(SECTOR - rest));
    }
    return new Blob(parts, { type: 'application/x-iso9660-image' });
}
