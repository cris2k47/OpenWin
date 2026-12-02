// Writes a zip file from files given as bytes, without compressing them: the
// installers are compressed already, and the rest is small. The zip is a
// Blob, which the browser can keep on disk rather than in memory.

const TABLE = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
});

// The CRC-32 a zip has for each file, which can be computed a part at a time:
// pass the CRC of the parts so far to add the next one.
export function crc32(bytes, crc = 0) {
    let c = ~crc;
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return ~c >>> 0;
}

// The files, each { path, data } with data as a Uint8Array, and its CRC-32 as
// crc if it's already known. Paths use forward slashes.
export function zip(files, date = new Date()) {
    // Zip files keep the local time, to the even second.
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const parts = [];
    const directory = [];
    let offset = 0;
    for (const file of files) {
        const name = new TextEncoder().encode(file.path);
        const size = file.data.length;
        const crc = file.crc ?? crc32(file.data);
        // Without ZIP64, which isn't needed for the few hundred megabytes of
        // a download, sizes and offsets must fit in 32 bits.
        if (offset + size + 30 + name.length > 0xffffffff) throw new Error('The download is too big for a zip file.');
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(10, time, true);
        local.setUint16(12, day, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, size, true);
        local.setUint32(22, size, true);
        local.setUint16(26, name.length, true);
        parts.push(local, name, file.data);

        const central = new DataView(new ArrayBuffer(46));
        central.setUint32(0, 0x02014b50, true);
        central.setUint16(4, 20, true);
        central.setUint16(6, 20, true);
        central.setUint16(12, time, true);
        central.setUint16(14, day, true);
        central.setUint32(16, crc, true);
        central.setUint32(20, size, true);
        central.setUint32(24, size, true);
        central.setUint16(28, name.length, true);
        central.setUint32(42, offset, true);
        directory.push(central, name);
        offset += 30 + name.length + size;
    }
    const directorySize = directory.reduce((total, part) => total + part.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}
