// The themes you add with Use custom theme: a theme pack from your PC, or a
// theme in the Microsoft Store, from a link to it, which worker.js downloads.
// themepack.js reads each one. This keeps them in your browser, in IndexedDB,
// until you delete them, and works out what the page shows of them, as it
// shows Windows' own themes: their accent colors, and their first picture,
// small.
import { CUSTOM, STORE_ID } from './setup.js';
import { readTheme } from './themepack.js';

// The Microsoft Store ------------------------------------------------------

// The Store's ID for a theme, from a link to it: its page on
// apps.microsoft.com or www.microsoft.com, the link the Store app copies, or
// an ms-windows-store: link, or the ID itself, such as 9N6KKQNW55HK.
export function storeId(text) {
    const value = text.trim();
    const id = (part) => (STORE_ID.test(part?.toUpperCase() ?? '') ? part.toUpperCase() : null);
    if (id(value)) return id(value);
    let url;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    if (url.protocol === 'ms-windows-store:') {
        return id([...url.searchParams].find(([key]) => key.toLowerCase() === 'productid')?.[1]);
    }
    if (!['http:', 'https:'].includes(url.protocol) || !/(^|\.)microsoft\.com$/i.test(url.hostname)) return null;
    return url.pathname.split('/').reverse().map(id).find(Boolean) ?? null;
}

// The theme's package, from worker.js, which streams it from the Store, and
// says its SHA-256, which it has to match. onProgress(received, total, name)
// as it downloads.
export async function downloadStoreTheme(id, onProgress, signal) {
    const response = await fetch(`store-theme/${id}`, { signal, cache: 'no-store' });
    if (!response.ok) {
        let error = null;
        try {
            error = (await response.json()).error;
        } catch {
            // Not the Worker's answer.
        }
        throw new Error(error ?? `The website answered ${response.status}. Try again in a few minutes.`);
    }
    let name = id;
    try {
        name = decodeURIComponent(response.headers.get('X-Theme-Name') ?? '') || id;
    } catch {
        // Its ID, then.
    }
    const sha256 = response.headers.get('X-Package-SHA256');
    const total = Number(response.headers.get('X-Package-Size')) || 0;
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        onProgress(received, total, name);
    }
    const bytes = new Uint8Array(received);
    let at = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
    }
    if (!sha256 || (total && received !== total) || await hex(bytes) !== sha256) {
        throw new Error(`${name} didn't download as the Microsoft Store has it. Try again.`);
    }
    return { bytes, name };
}

async function hex(bytes) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Adding and keeping them --------------------------------------------------

// Reads a theme from its file's bytes, and keeps it. name is what to call it
// if its .theme file doesn't say, and source where it's from, which its
// .theme file in your download says. One from the Microsoft Store is kept by
// its ID there, store, which links have it by. Gives the theme, and whether
// your browser kept it: if it didn't, it's here until you close the page. A
// theme that's already here, with the same name and pictures, isn't added
// again: that one is given instead.
export async function addTheme(bytes, name, source, themes, store = null) {
    const read = readTheme(bytes, name);
    const same = themes.find((theme) => theme.name === read.name && theme.pictures.length === read.pictures.length &&
        theme.pictures.every((picture, i) => picture.name === read.pictures[i].name && picture.data.length === read.pictures[i].data.length));
    if (same) return { theme: same, saved: true, again: true };
    const images = await pictures(read.pictures[0]);
    const record = {
        id: store ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        store,
        added: Date.now(),
        source,
        ...read,
        // Windows works out an automatic accent color from the background,
        // as this does, near enough, for the page to show.
        accent: (read.automatic && images.accent) || `#${read.colorization.slice(2)}`,
        thumbnail: images.thumbnail,
        preview: images.preview,
    };
    let saved = true;
    try {
        await transact('readwrite', (store) => store.put(record));
    } catch {
        saved = false;
    }
    return { theme: prepare(record), saved, again: false };
}

// The themes your browser kept, in the order they were added.
export async function loadThemes() {
    try {
        const records = await transact('readonly', (store) => store.getAll());
        return records.sort((a, b) => a.added - b.added).map(prepare);
    } catch {
        return [];
    }
}

export async function deleteTheme(theme) {
    for (const url of new Set([theme.thumbnail, theme.preview])) if (url) URL.revokeObjectURL(url);
    try {
        await transact('readwrite', (store) => store.delete(theme.id));
    } catch {
        // It wasn't kept.
    }
}

// A theme as the page shows it, like Windows' own in setup.js's THEMES: its
// choice, mode, colors and facts, and its pictures, small, to show.
function prepare(record) {
    const dark = record.appMode === 'Dark';
    const thumbnail = record.thumbnail ? URL.createObjectURL(record.thumbnail) : null;
    return {
        ...record,
        file: CUSTOM + record.id,
        custom: true,
        dark,
        ...accentShades(record.accent, dark),
        color: record.automatic ? 'Automatic' : 'Custom',
        background: record.pictures.length > 1
            ? `Slideshow (${record.pictures.length} images)`
            : record.pictures[0].name.replace(/\.[^.]+$/, ''),
        thumbnail,
        preview: record.preview ? URL.createObjectURL(record.preview) : thumbnail,
    };
}

const DATABASE = 'openwin';
let opened = null;

function database() {
    opened ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.addEventListener('upgradeneeded', () => request.result.createObjectStore('themes', { keyPath: 'id' }));
        request.addEventListener('success', () => resolve(request.result));
        request.addEventListener('error', () => reject(request.error));
        request.addEventListener('blocked', () => reject(new Error('The database is open in another tab.')));
    });
    opened.catch(() => {
        opened = null;
    });
    return opened;
}

// Runs run with the themes' store in a transaction, and gives its request's
// result once the transaction is done.
async function transact(mode, run) {
    const db = await database();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('themes', mode);
        const request = run(transaction.objectStore('themes'));
        transaction.addEventListener('complete', () => resolve(request.result));
        transaction.addEventListener('error', () => reject(transaction.error));
        transaction.addEventListener('abort', () => reject(transaction.error ?? new Error('The database didn\'t keep it.')));
    });
}

// Pictures -------------------------------------------------------------------

const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', bmp: 'image/bmp', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff' };
export const pictureType = (name) => TYPES[name.slice(name.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream';

// A theme's first picture, small: for its tile, and for the previews and
// Mica, with the accent color Windows would pick from it. Nulls if the
// browser can't show it, as most can't show a TIFF.
async function pictures(picture) {
    let bitmap;
    try {
        bitmap = await createImageBitmap(new Blob([picture.data], { type: pictureType(picture.name) }));
    } catch {
        return { thumbnail: null, preview: null, accent: null };
    }
    const scaled = (width) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(width, bitmap.width);
        canvas.height = Math.max(1, Math.round(bitmap.height * (canvas.width / bitmap.width)));
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas;
    };
    const blob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    const preview = scaled(960);
    const result = { thumbnail: await blob(scaled(240)), preview: await blob(preview), accent: dominant(preview) };
    bitmap.close();
    return result;
}

// The picture's most colorful hue, as an accent color: its pixels' colors,
// grouped by hue, the more colorful the more each counts, and the average of
// the group that counts most, as light as Windows' accent colors are. A
// picture that's mostly gray gives a gray.
function dominant(source) {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = Math.max(1, Math.round(source.height * (48 / source.width)));
    const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const groups = Array.from({ length: 24 }, () => ({ weight: 0, a: 0, b: 0 }));
    let gray = 0;
    for (let i = 0; i < data.length; i += 4) {
        const [, a, b] = oklab(data[i], data[i + 1], data[i + 2]);
        const chroma = Math.hypot(a, b);
        if (chroma < 0.04) {
            gray++;
            continue;
        }
        const group = groups[Math.floor(((Math.atan2(b, a) + Math.PI) / (2 * Math.PI)) * 24) % 24];
        group.weight += chroma * chroma;
        group.a += a * chroma * chroma;
        group.b += b * chroma * chroma;
    }
    const best = groups.reduce((most, group) => (group.weight > most.weight ? group : most));
    if (!best.weight || gray > (data.length / 4) * 0.9) return '#7A7574';
    return shade([0.57, best.a / best.weight, best.b / best.weight], 0.57, 1);
}

// Colors ---------------------------------------------------------------------

// The colors Windows makes from an accent color for its apps, as setup.js's
// THEMES have them for Windows' own themes: for icons, for what's filled with
// it, and for links, in the theme's mode. Each is the accent color's hue and
// colorfulness at the lightness Windows gives it, in Oklab, as Windows'
// own themes' colors measure.
export function accentShades(accent, dark) {
    const lab = oklab(...[1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16)));
    return {
        accent,
        icon: shade(lab, 0.57, 1),
        fill: dark ? shade(lab, 0.76, 0.7) : shade(lab, 0.49, 0.9),
        link: dark ? shade(lab, 0.85, 0.5) : shade(lab, 0.375, 0.8),
    };
}

const linear = (value) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const gamma = (value) => (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);

function oklab(red, green, blue) {
    const [r, g, b] = [red, green, blue].map(linear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
}

function rgb(lightness, a, b) {
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
}

// The color with lab's hue at the lightness given, with its colorfulness
// times chroma, or less if the screen can't show that much of it.
function shade(lab, lightness, chroma) {
    const hue = Math.atan2(lab[2], lab[1]);
    let amount = Math.hypot(lab[1], lab[2]) * chroma;
    let color;
    for (;;) {
        color = rgb(lightness, amount * Math.cos(hue), amount * Math.sin(hue));
        if (color.every((value) => value >= -0.0005 && value <= 1.0005) || amount < 0.001) break;
        amount *= 0.96;
    }
    return `#${color.map((value) => Math.round(gamma(Math.min(1, Math.max(0, value))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
