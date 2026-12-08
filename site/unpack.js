// Reads the files in theme packs and in the Microsoft Store's packages, in
// the browser: a theme pack, .themepack or .deskthemepack, is a cabinet
// (.cab), compressed with LZX or MSZIP, and a Store package, .appx, .msix or a
// bundle of them, is a zip file. Their formats are Microsoft's: cabinets in
// the Cabinet SDK and [MS-PATCH], LZX in [MS-PATCH] and zip files in PKWARE's
// APPNOTE, with deflate as RFC 1951 has it.
import { crc32 } from './zip.js';

// Deflate, as zip files and MSZIP compress with it. Its bits come a byte at
// a time, lowest first, and output is where the bytes go, from at: earlier
// bytes in it are the history a match can copy from, which for MSZIP is the
// cabinet's previous blocks. Gives where the stream ends in input, and in
// output.
const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// A Huffman code's table, for codes that come a bit at a time from the
// lowest: each entry, at the code's bits and any bits after them, is
// symbol << 5 | the code's length. Codes are canonical, as both formats have
// them: shorter ones first, and ones of a length in their symbols' order.
function lowFirstTable(lengths) {
    let bits = 0;
    for (const length of lengths) bits = Math.max(bits, length);
    const table = new Int32Array(1 << bits);
    let code = 0;
    for (let length = 1; length <= bits; length++, code <<= 1) {
        for (let symbol = 0; symbol < lengths.length; symbol++) {
            if (lengths[symbol] !== length) continue;
            if (code >= 1 << length) throw new Error('The data is damaged: a Huffman code is too long.');
            let reversed = 0;
            for (let i = 0; i < length; i++) reversed |= ((code >> i) & 1) << (length - 1 - i);
            for (let i = reversed; i < table.length; i += 1 << length) table[i] = (symbol << 5) | length;
            code++;
        }
    }
    return { table, bits };
}

const FIXED_LENGTHS = lowFirstTable(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
const FIXED_DISTANCES = lowFirstTable(new Array(30).fill(5));

export function inflate(input, output, at = 0) {
    let position = 0;
    let buffer = 0;
    let count = 0;
    const need = (n) => {
        while (count < n) {
            if (position >= input.length + 4) throw new Error('The data is damaged: it ends too soon.');
            buffer |= (input[position++] ?? 0) << count;
            count += 8;
        }
    };
    const bits = (n) => {
        need(n);
        const value = buffer & ((1 << n) - 1);
        buffer >>>= n;
        count -= n;
        return value;
    };
    const decode = (code) => {
        need(code.bits);
        const entry = code.table[buffer & ((1 << code.bits) - 1)];
        const length = entry & 31;
        if (!length) throw new Error('The data is damaged: a Huffman code is unknown.');
        buffer >>>= length;
        count -= length;
        return entry >> 5;
    };

    let last = 0;
    do {
        last = bits(1);
        const type = bits(2);
        if (type === 0) {
            // Stored: from the next byte, its length and the length's
            // complement, then its bytes.
            bits(count & 7);
            const length = bits(16);
            if (length !== (~bits(16) & 0xffff)) throw new Error('The data is damaged: a stored block\'s length is wrong.');
            if (at + length > output.length) throw new Error('The data is longer than it says.');
            // Bytes already read into the buffer come first.
            let left = length;
            while (left && count) {
                output[at++] = bits(8);
                left--;
            }
            if (position + left > input.length) throw new Error('The data is damaged: it ends too soon.');
            output.set(input.subarray(position, position + left), at);
            at += left;
            position += left;
            continue;
        }
        let lengths = FIXED_LENGTHS;
        let distances = FIXED_DISTANCES;
        if (type === 2) {
            const literalCount = bits(5) + 257;
            const distanceCount = bits(5) + 1;
            const codeCount = bits(4) + 4;
            const codeLengths = new Uint8Array(19);
            for (let i = 0; i < codeCount; i++) codeLengths[CODE_ORDER[i]] = bits(3);
            const code = lowFirstTable(codeLengths);
            const all = new Uint8Array(literalCount + distanceCount);
            for (let i = 0; i < all.length;) {
                const symbol = decode(code);
                if (symbol < 16) {
                    all[i++] = symbol;
                    continue;
                }
                const repeat = symbol === 16 ? 3 + bits(2) : symbol === 17 ? 3 + bits(3) : 11 + bits(7);
                if (symbol === 16 && !i) throw new Error('The data is damaged: a length repeats before the first.');
                if (i + repeat > all.length) throw new Error('The data is damaged: too many lengths.');
                all.fill(symbol === 16 ? all[i - 1] : 0, i, i + repeat);
                i += repeat;
            }
            lengths = lowFirstTable(all.subarray(0, literalCount));
            distances = lowFirstTable(all.subarray(literalCount));
        } else if (type !== 1) {
            throw new Error('The data is damaged: a block is of an unknown type.');
        }
        for (;;) {
            const symbol = decode(lengths);
            if (symbol < 256) {
                if (at >= output.length) throw new Error('The data is longer than it says.');
                output[at++] = symbol;
                continue;
            }
            if (symbol === 256) break;
            const index = symbol - 257;
            if (index >= 29) throw new Error('The data is damaged: a match\'s length is unknown.');
            const length = LENGTH_BASE[index] + bits(LENGTH_EXTRA[index]);
            const code = decode(distances);
            if (code >= 30) throw new Error('The data is damaged: a match\'s distance is unknown.');
            const distance = DISTANCE_BASE[code] + bits(DISTANCE_EXTRA[code]);
            if (distance > at) throw new Error('The data is damaged: a match starts before the data.');
            if (at + length > output.length) throw new Error('The data is longer than it says.');
            for (let i = 0; i < length; i++, at++) output[at] = output[at - distance];
        }
    } while (!last);
    return { end: position - (count >> 3), at };
}

// LZX, as cabinets compress with it: a window of 2^bits bytes to copy matches
// from, with its bits in 16-bit words, little-endian, each read from its
// highest bit. Gives size bytes, decoded in frames of 32 KB.
const LZX_EXTRA = new Uint8Array(52);
const LZX_BASE = new Uint32Array(51);
for (let i = 0, j = 0; i < 51; i += 2) {
    LZX_EXTRA[i] = LZX_EXTRA[i + 1] = j;
    if (i && j < 17) j++;
}
for (let i = 0, j = 0; i < 51; i++) {
    LZX_BASE[i] = j;
    j += 1 << LZX_EXTRA[i];
}
const LZX_FRAME = 32768;

// A Huffman code's table for codes that come a bit at a time from the
// highest: each entry, at the code's bits and any after them, is
// symbol << 5 | the code's length. None if no symbol has a code.
function highFirstTable(lengths, symbols) {
    let bits = 0;
    for (let symbol = 0; symbol < symbols; symbol++) bits = Math.max(bits, lengths[symbol]);
    if (!bits) return null;
    const table = new Int32Array(1 << bits);
    let code = 0;
    for (let length = 1; length <= bits; length++, code <<= 1) {
        for (let symbol = 0; symbol < symbols; symbol++) {
            if (lengths[symbol] !== length) continue;
            const start = code << (bits - length);
            const end = (code + 1) << (bits - length);
            if (end > table.length) throw new Error('The data is damaged: a Huffman code is too long.');
            table.fill((symbol << 5) | length, start, end);
            code++;
        }
    }
    return { table, bits };
}

export function lzx(input, windowBits, size) {
    if (windowBits < 15 || windowBits > 21) throw new Error('The data is damaged: its LZX window is of an unknown size.');
    const slots = windowBits === 21 ? 50 : windowBits === 20 ? 42 : windowBits * 2;
    const mainSymbols = 256 + slots * 8;
    const window = new Uint8Array(size);

    let position = 0;
    let buffer = 0;
    let count = 0;
    // Up to 17 bits, a word at a time, for the bits above count.
    const need = (n) => {
        while (count < n) {
            if (position >= input.length + 4) throw new Error('The data is damaged: it ends too soon.');
            const word = (input[position] ?? 0) | ((input[position + 1] ?? 0) << 8);
            position += 2;
            buffer = (buffer | (word << (16 - count))) >>> 0;
            count += 16;
        }
    };
    const drop = (n) => {
        buffer = (buffer << n) >>> 0;
        count -= n;
    };
    const bits = (n) => {
        if (!n) return 0;
        need(n);
        const value = buffer >>> (32 - n);
        drop(n);
        return value;
    };
    const decode = (code) => {
        if (!code) throw new Error('The data is damaged: it uses a Huffman code it has no lengths for.');
        need(16);
        const entry = code.table[buffer >>> (32 - code.bits)];
        const length = entry & 31;
        if (!length) throw new Error('The data is damaged: a Huffman code is unknown.');
        drop(length);
        return entry >> 5;
    };
    // A tree's lengths, as differences from its last ones, with the 20
    // symbols of a pretree that comes first.
    const readLengths = (lengths, first, last) => {
        const pre = new Uint8Array(20);
        for (let i = 0; i < 20; i++) pre[i] = bits(4);
        const pretree = highFirstTable(pre, 20);
        for (let x = first; x < last;) {
            let symbol = decode(pretree);
            if (symbol === 17) {
                for (let run = bits(4) + 4; run--;) lengths[x++] = 0;
            } else if (symbol === 18) {
                for (let run = bits(5) + 20; run--;) lengths[x++] = 0;
            } else if (symbol === 19) {
                const run = bits(1) + 4;
                symbol = decode(pretree);
                const length = (lengths[x] - symbol + 17) % 17;
                for (let i = 0; i < run; i++) lengths[x++] = length;
            } else {
                lengths[x] = (lengths[x] - symbol + 17) % 17;
                x++;
            }
        }
    };

    // The lengths are kept from block to block, with room for runs that
    // overshoot.
    const mainLengths = new Uint8Array(mainSymbols + 64);
    const lengthLengths = new Uint8Array(249 + 64);
    let main = null;
    let lengths = null;
    let aligned = null;
    let r0 = 1;
    let r1 = 1;
    let r2 = 1;
    let type = 0;
    let blockLength = 0;
    let remaining = 0;

    // Whether calls' addresses were made relative before compressing (E8
    // translation), and in a file of what size.
    const translation = bits(1) ? ((bits(16) << 16) | bits(16)) : 0;
    const output = translation ? new Uint8Array(size) : window;

    let at = 0;
    for (let frame = 0; at < size; frame++) {
        const frameStart = at;
        const frameSize = Math.min(LZX_FRAME, size - at);
        let todo = frameSize;
        while (todo > 0) {
            if (!remaining) {
                // An uncompressed block of an odd length has a byte after it.
                if (type === 3 && (blockLength & 1)) position++;
                type = bits(3);
                blockLength = remaining = (bits(16) << 8) | bits(8);
                if (type === 2) {
                    const alignedLengths = new Uint8Array(8);
                    for (let i = 0; i < 8; i++) alignedLengths[i] = bits(3);
                    aligned = highFirstTable(alignedLengths, 8);
                }
                if (type === 1 || type === 2) {
                    readLengths(mainLengths, 0, 256);
                    readLengths(mainLengths, 256, mainSymbols);
                    main = highFirstTable(mainLengths, mainSymbols);
                    readLengths(lengthLengths, 0, 249);
                    lengths = highFirstTable(lengthLengths, 249);
                } else if (type === 3) {
                    // From the next 16-bit word, with 1 to 16 bits skipped
                    // to it, then the three last match offsets.
                    if (!count) need(16);
                    buffer = 0;
                    count = 0;
                    if (position + 12 > input.length) throw new Error('The data is damaged: it ends too soon.');
                    const view = new DataView(input.buffer, input.byteOffset + position, 12);
                    r0 = view.getUint32(0, true);
                    r1 = view.getUint32(4, true);
                    r2 = view.getUint32(8, true);
                    position += 12;
                } else {
                    throw new Error('The data is damaged: an LZX block is of an unknown type.');
                }
            }
            let run = Math.min(remaining, todo);
            todo -= run;
            remaining -= run;
            if (type === 3) {
                if (position + run > input.length) throw new Error('The data is damaged: it ends too soon.');
                window.set(input.subarray(position, position + run), at);
                position += run;
                at += run;
                continue;
            }
            while (run > 0) {
                const symbol = decode(main);
                if (symbol < 256) {
                    window[at++] = symbol;
                    run--;
                    continue;
                }
                const element = symbol - 256;
                let length = element & 7;
                if (length === 7) length += decode(lengths);
                length += 2;
                const slot = element >> 3;
                let offset;
                if (slot === 0) {
                    offset = r0;
                } else if (slot === 1) {
                    offset = r1;
                    r1 = r0;
                    r0 = offset;
                } else if (slot === 2) {
                    offset = r2;
                    r2 = r0;
                    r0 = offset;
                } else {
                    const extra = slot >= 36 ? 17 : LZX_EXTRA[slot];
                    offset = LZX_BASE[slot] - 2;
                    if (type === 1) {
                        offset += bits(extra);
                    } else if (extra > 3) {
                        offset += bits(extra - 3) << 3;
                        offset += decode(aligned);
                    } else if (extra === 3) {
                        offset += decode(aligned);
                    } else if (extra > 0) {
                        offset += bits(extra);
                    } else {
                        offset = 1;
                    }
                    r2 = r1;
                    r1 = r0;
                    r0 = offset;
                }
                if (offset > at || offset < 1) throw new Error('The data is damaged: a match starts before the data.');
                if (at + length > frameStart + frameSize) throw new Error('The data is damaged: a match runs past its frame.');
                for (let i = 0; i < length; i++, at++) window[at] = window[at - offset];
                run -= length;
            }
            // A match that ran past what this run needed took it from the
            // rest of its block.
            if (run < 0) {
                remaining += run;
                if (remaining < 0) throw new Error('The data is damaged: a match runs past its block.');
            }
        }
        if (at !== frameStart + frameSize) throw new Error('The data is damaged: a frame is the wrong size.');
        // Each frame ends on a 16-bit word.
        drop(count & 15);

        if (translation) {
            output.set(window.subarray(frameStart, at), frameStart);
            if (frame < 32768 && frameSize > 10) {
                const view = new DataView(output.buffer, output.byteOffset + frameStart, frameSize);
                let current = frameStart;
                for (let i = 0; i < frameSize - 10;) {
                    if (output[frameStart + i++] !== 0xe8) {
                        current++;
                        continue;
                    }
                    const absolute = view.getInt32(i, true);
                    if (absolute >= -current && absolute < translation) {
                        view.setInt32(i, absolute >= 0 ? absolute - current : absolute + translation, true);
                    }
                    i += 4;
                    current += 5;
                }
            }
        }
    }
    return output;
}

// The files in a cabinet, each { name, data }, with / between folders. Only
// a cabinet on its own: not one of a set that spans several files.
export function readCab(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 36 || view.getUint32(0, true) !== 0x4643534d) throw new Error('It isn\'t a cabinet.');
    const fileOffset = view.getUint32(16, true);
    const folderCount = view.getUint16(26, true);
    const fileCount = view.getUint16(28, true);
    const flags = view.getUint16(30, true);
    if (flags & 3) throw new Error('It\'s one of a set of cabinets, which this can\'t read.');
    let offset = 36;
    let folderReserve = 0;
    let dataReserve = 0;
    if (flags & 4) {
        folderReserve = bytes[38];
        dataReserve = bytes[39];
        offset = 40 + view.getUint16(36, true);
    }
    const folders = [];
    for (let i = 0; i < folderCount; i++, offset += 8 + folderReserve) {
        folders.push({ start: view.getUint32(offset, true), blocks: view.getUint16(offset + 4, true), compression: view.getUint16(offset + 6, true) });
    }
    const files = [];
    offset = fileOffset;
    for (let i = 0; i < fileCount; i++) {
        const size = view.getUint32(offset, true);
        const start = view.getUint32(offset + 4, true);
        const folder = view.getUint16(offset + 8, true);
        const attributes = view.getUint16(offset + 14, true);
        let end = offset + 16;
        while (end < bytes.length && bytes[end]) end++;
        const name = new TextDecoder(attributes & 0x80 ? 'utf-8' : 'windows-1252').decode(bytes.subarray(offset + 16, end));
        if (folder >= folders.length) throw new Error('It\'s one of a set of cabinets, which this can\'t read.');
        files.push({ name: name.replaceAll('\\', '/'), size, start, folder });
        offset = end + 1;
    }
    const outputs = folders.map((folder) => readFolder(bytes, view, folder, dataReserve));
    return files.map((file) => {
        if (file.start + file.size > outputs[file.folder].length) throw new Error('The cabinet is damaged: a file is past its data.');
        return { name: file.name, data: outputs[file.folder].subarray(file.start, file.start + file.size) };
    });
}

// A cabinet's checksum of a block, its data's 32-bit words XORed, little-
// endian, with any bytes after the last whole word as one more.
function checksum(bytes, sum) {
    const words = bytes.length >> 2;
    const view = new DataView(bytes.buffer, bytes.byteOffset, words * 4);
    for (let i = 0; i < words; i++) sum ^= view.getUint32(i * 4, true);
    let rest = 0;
    for (let i = words * 4; i < bytes.length; i++) rest = (rest << 8) | bytes[i];
    return (sum ^ rest) >>> 0;
}

// A folder's data: its blocks, each compressed on its own but with the
// earlier ones as history, and each checked against its checksum if it has
// one.
function readFolder(bytes, view, folder, reserve) {
    const blocks = [];
    let offset = folder.start;
    let size = 0;
    for (let i = 0; i < folder.blocks; i++) {
        const sum = view.getUint32(offset, true);
        const compressed = view.getUint16(offset + 4, true);
        const uncompressed = view.getUint16(offset + 6, true);
        const start = offset + 8 + reserve;
        if (start + compressed > bytes.length) throw new Error('The cabinet is damaged: it ends too soon.');
        const data = bytes.subarray(start, start + compressed);
        if (sum && checksum(bytes.subarray(offset + 4, offset + 8), checksum(data, 0)) !== sum) throw new Error('The cabinet is damaged: a block isn\'t as it was.');
        blocks.push({ data, size: uncompressed });
        size += uncompressed;
        offset = start + compressed;
    }
    const type = folder.compression & 15;
    const output = new Uint8Array(size);
    if (type === 0) {
        let at = 0;
        for (const block of blocks) {
            output.set(block.data.subarray(0, block.size), at);
            at += block.size;
        }
        return output;
    }
    if (type === 1) {
        let at = 0;
        for (const block of blocks) {
            if (block.data[0] !== 0x43 || block.data[1] !== 0x4b) throw new Error('The cabinet is damaged: an MSZIP block has no CK.');
            const end = inflate(block.data.subarray(2), output.subarray(0, at + block.size), at).at;
            if (end !== at + block.size) throw new Error('The cabinet is damaged: an MSZIP block is the wrong size.');
            at = end;
        }
        return output;
    }
    if (type === 3) {
        const input = new Uint8Array(blocks.reduce((total, block) => total + block.data.length, 0));
        let at = 0;
        for (const block of blocks) {
            input.set(block.data, at);
            at += block.data.length;
        }
        return lzx(input, (folder.compression >> 8) & 31, size);
    }
    throw new Error('It\'s compressed with Quantum, which this can\'t read.');
}

// The files in a zip file, each { name, size, read() } where read() gives its
// bytes, checked against its CRC-32. Names have / between folders, as zip
// files do.
export function readZip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end < 0) throw new Error('It isn\'t a zip file.');
    let count = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true);
    // ZIP64, for a zip with more than 65,535 files or more than 4 GB, or
    // whose maker always writes it.
    if (end >= 20 && view.getUint32(end - 20, true) === 0x07064b50) {
        const record = Number(view.getBigUint64(end - 12, true));
        if (record + 56 > bytes.length || view.getUint32(record, true) !== 0x06064b50) throw new Error('The zip file is damaged.');
        count = Number(view.getBigUint64(record + 32, true));
        offset = Number(view.getBigUint64(record + 48, true));
    }
    const entries = [];
    for (let i = 0; i < count; i++) {
        if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) throw new Error('The zip file is damaged.');
        const entry = {
            flags: view.getUint16(offset + 8, true),
            method: view.getUint16(offset + 10, true),
            crc: view.getUint32(offset + 16, true),
            compressed: view.getUint32(offset + 20, true),
            size: view.getUint32(offset + 24, true),
            local: view.getUint32(offset + 42, true),
        };
        const nameLength = view.getUint16(offset + 28, true);
        const extraEnd = offset + 46 + nameLength + view.getUint16(offset + 30, true);
        entry.name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
        for (let extra = offset + 46 + nameLength; extra + 4 <= extraEnd;) {
            const id = view.getUint16(extra, true);
            let field = extra + 4;
            if (id === 1) {
                for (const key of ['size', 'compressed', 'local']) {
                    if (entry[key] === 0xffffffff) {
                        entry[key] = Number(view.getBigUint64(field, true));
                        field += 8;
                    }
                }
            }
            extra += 4 + view.getUint16(extra + 2, true);
        }
        offset = extraEnd + view.getUint16(offset + 32, true);
        entries.push(entry);
    }
    return entries.map((entry) => ({ name: entry.name, size: entry.size, read: () => readEntry(bytes, view, entry) }));
}

function readEntry(bytes, view, entry) {
    if (entry.flags & 1) throw new Error('The zip file is encrypted.');
    const local = entry.local;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new Error('The zip file is damaged.');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + entry.compressed > bytes.length) throw new Error('The zip file is damaged: it ends too soon.');
    const stored = bytes.subarray(start, start + entry.compressed);
    let data;
    if (entry.method === 0) {
        data = stored;
    } else if (entry.method === 8) {
        data = new Uint8Array(entry.size);
        if (inflate(stored, data).at !== entry.size) throw new Error('The zip file is damaged: a file is the wrong size.');
    } else {
        throw new Error('The zip file is compressed in a way this can\'t read.');
    }
    if (crc32(data) !== entry.crc) throw new Error(`The zip file is damaged: ${entry.name} isn't as it was.`);
    return data;
}
