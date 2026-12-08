// Reads a theme you add: a theme pack, .themepack (Windows 7's) or
// .deskthemepack (Windows 8's and later), or a theme's package from the
// Microsoft Store, which has a .deskthemepack in it. Gives what the page shows
// of it and what setup.js puts in your download: its name, its pictures, and
// the settings of its .theme file that Windows 11 still has, its mode and
// accent color and how it shows its pictures. The rest of it, such as its
// sounds, mouse pointers, desktop icons and screen saver, Windows' own ones
// replace: they're files of its own or of an older Windows, which a theme
// shouldn't put in Windows.
import { readCab, readZip } from './unpack.js';

// The pictures Windows can show as a background.
const PICTURE = /\.(jpe?g|jfif|png|bmp|gif|tiff?)$/i;

// A theme pack, a Store package, or a .zip of either, from its bytes; name is
// the theme's name if its .theme file has none, as packs often don't: its
// file's name, or the Store's name for it.
export function readTheme(bytes, name) {
    if (bytes[0] === 0x4d && bytes[1] === 0x53 && bytes[2] === 0x43 && bytes[3] === 0x46) return readThemePack(bytes, name);
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readPackage(bytes, name, 0);
    throw new Error('It isn\'t a theme pack, a .themepack or .deskthemepack file.');
}

// A Store package: an AppX or MSIX package, with a .deskthemepack in it, or a
// bundle of them. Its files' names are encoded as in a URL.
function readPackage(bytes, name, depth) {
    const entries = readZip(bytes).map((entry) => {
        let path = entry.name;
        try {
            path = decodeURIComponent(path);
        } catch {
            // Not encoded.
        }
        return { ...entry, path };
    });
    const pack = entries.find((entry) => /\.(desk)?themepack$/i.test(entry.path));
    if (pack) return readThemePack(pack.read(), name);
    if (depth < 2) {
        for (const inner of entries.filter((entry) => /\.(appx|msix|zip)$/i.test(entry.path)).sort((a, b) => b.size - a.size)) {
            try {
                return readPackage(inner.read(), name, depth + 1);
            } catch {
                // The next one, as a bundle has packages of other kinds.
            }
        }
    }
    throw new Error('There\'s no theme pack in it.');
}

// The text of a .theme file, which can be UTF-16 or UTF-8, or in the old
// Windows code page if it's neither.
function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    if (bytes.length > 3 && bytes[1] === 0 && bytes[3] === 0) return new TextDecoder('utf-16le').decode(bytes);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

// An INI file's sections and their values, by their names in lowercase.
function sections(text) {
    const all = new Map();
    let current = null;
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith(';')) continue;
        const section = line.match(/^\[(.*)\]$/);
        if (section) {
            const key = section[1].trim().toLowerCase();
            current = all.get(key) ?? new Map();
            all.set(key, current);
            continue;
        }
        const equals = line.indexOf('=');
        if (current && equals > 0) current.set(line.slice(0, equals).trim().toLowerCase(), line.slice(equals + 1).trim());
    }
    return all;
}

const baseName = (path) => path.slice(path.lastIndexOf('/') + 1);

export function readThemePack(bytes, name) {
    const files = readCab(bytes);
    const themeFile = files.find((file) => /\.theme$/i.test(file.name));
    if (!themeFile) throw new Error('There\'s no .theme file in it.');
    const settings = sections(decode(themeFile.data));
    const get = (section, key) => settings.get(section)?.get(key) ?? '';

    // Its pictures, by where its .theme file says they are: in the pack, as
    // a path from where it is, or a path on the PC it was saved on, of which
    // only the file's name is in the pack.
    const pictures = files.filter((file) => PICTURE.test(file.name) && file.data.length);
    const local = (path) => path.replace(/^%[^%]*%[\\/]?/, '').replace(/^[a-z]:[\\/]/i, '').replaceAll('\\', '/').replace(/^(\.\/)+/, '').toLowerCase();
    const find = (path) => {
        if (!path) return null;
        const key = local(path);
        return pictures.find((file) => file.name.toLowerCase() === key) ??
            pictures.find((file) => baseName(file.name).toLowerCase() === baseName(key)) ?? null;
    };
    const background = find(get('control panel\\desktop', 'wallpaper'));

    // A slideshow: the pictures it lists, or the ones in its folder, or if
    // neither is in the pack, all of its pictures. Its background first.
    const slideshow = settings.get('slideshow');
    let shown;
    if (slideshow) {
        const items = [...slideshow].filter(([key]) => /^item\d+path$/.test(key)).sort(([a], [b]) => parseInt(a.slice(4), 10) - parseInt(b.slice(4), 10));
        shown = items.map(([, path]) => find(path)).filter(Boolean);
        if (!shown.length) {
            const folder = local(slideshow.get('imagesrootpath') ?? '');
            shown = folder ? pictures.filter((file) => file.name.toLowerCase().startsWith(`${folder}/`)) : [];
        }
        if (!shown.length) shown = pictures;
    } else {
        shown = background ? [background] : pictures.slice(0, 1);
    }
    if (background && shown.includes(background)) shown = [background, ...shown.filter((file) => file !== background)];
    shown = [...new Set(shown)];
    if (!shown.length) throw new Error('There are no pictures in it for a background.');

    const display = get('theme', 'displayname');
    const mode = (key) => (/^dark$/i.test(get('visualstyles', key)) ? 'Dark' : 'Light');
    const colorization = get('visualstyles', 'colorizationcolor').match(/^0x([0-9a-f]{8})$/i)?.[1].toUpperCase() ?? 'C40078D4';
    const number = (value, fallback, min, max) => {
        const parsed = parseInt(value, 10);
        return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
    };
    return {
        name: (display && !display.startsWith('@') ? display : name).trim().slice(0, 100) || 'Custom theme',
        pictures: shown.map((file) => ({ name: baseName(file.name), data: file.data })),
        slideshow: shown.length > 1,
        // Every 30 minutes and in order, unless it says otherwise.
        interval: number(slideshow?.get('interval'), 1800000, 10000, 86400000),
        shuffle: slideshow?.get('shuffle') === '1',
        // Filling the screen, unless it says otherwise.
        style: number(get('control panel\\desktop', 'wallpaperstyle'), 10, 0, 22),
        tile: get('control panel\\desktop', 'tilewallpaper') === '1',
        systemMode: mode('systemmode'),
        appMode: mode('appmode'),
        // The accent color, as 0xAARRGGBB, which Windows picks from the
        // background itself if automatic.
        automatic: get('visualstyles', 'autocolorization') === '1',
        colorization,
    };
}
