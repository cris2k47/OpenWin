// OpenWin's pages: the theme, Start and taskbar, under Personalization, the
// browsers and 7-Zip, under Software, the apps and system packages, under
// Remove, and the settings, each on a page of its own, then your download,
// which this puts together in your browser from oem.json, which
// build/build.mjs makes, the installers and the files setup.js writes, with
// every file in it and what's in it, and how to install it.
import { APPS, ARCHIVE_APPS, BROWSERS, COMPONENT_PACKAGES, CUSTOM, DEFAULT_ACCENT, DEFAULT_PINS, DEFAULT_START, DEFAULT_THEME, PINS, PREFERENCES, SEVEN_ZIP, SYSTEM_PACKAGES, TASKBAR, THEMES, archiveApp, chosenBrowsers, createSetup, pinBrowser, pinned, presetChoices, presetQuery, startPinned, themeLook } from './setup.js';
import { addTheme, deleteTheme, downloadStoreTheme, loadThemes, pictureType, storeId } from './custom.js';
import { iso } from './iso.js';
import { crc32, zip } from './zip.js';

// The choices the website starts with, or a preset link's, with the themes
// from the Microsoft Store it has.
const { choices, preset, store: linkStore } = presetChoices(location.search);
const oem = fetch('oem.json').then((response) => {
    if (!response.ok) throw new Error(`oem.json: ${response.status}`);
    return response.json();
});
oem.catch(() => {});

const $ = (id) => document.getElementById(id);
const html = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// A theme's picture, by its name in images/themes: Windows spotlight's is the
// one Windows shows until it downloads its first, Light Bloom, as Windows
// (light) has. Its own picture is for its tile only, as Settings has it.
const picture = (theme) => (theme.spotlight ? 'aero' : theme.file.replace(/\.theme$/, ''));
// The picture the previews and Mica show: for a theme you added, its first,
// small, which custom.js makes, if the browser can show it.
const pictureUrl = (theme) => (theme.custom ? theme.preview : `images/themes/${picture(theme)}.webp`);
// In single quotes, for a style attribute's double ones.
const background = (theme) => (pictureUrl(theme) ? `url('${pictureUrl(theme)}')` : 'none');

// The themes in the order Settings lists them, with Windows spotlight third.
const spotlight = THEMES.find((theme) => theme.spotlight);
const SHOWN_THEMES = THEMES.filter((theme) => theme !== spotlight).toSpliced(2, 0, spotlight);

// The themes you added, after Windows' own, once custom.js has read them
// from your browser, as Settings lists the ones you install.
let added = [];
// The themes from the Microsoft Store a preset link has that your browser
// doesn't, by their ID, which the page adds once it's read the ones it has.
// Until they're added, the link to your choices keeps them.
let fromLink = linkStore;

// The theme chosen: Windows' own, or one you added, or until those are read,
// Windows' own default.
function currentTheme() {
    return THEMES.find((theme) => theme.file === choices.theme) ??
        added.find((theme) => theme.file === choices.theme) ??
        THEMES.find((theme) => theme.file === DEFAULT_THEME);
}

// A theme's tile, as Settings has it: the picture Windows shows for it, with
// a window on it in the theme's mode, with a button in its accent color, and
// for Windows spotlight, its own picture, with its badge.
function wallpaper(element, theme) {
    const url = theme.custom ? theme.thumbnail : `images/themes/${theme.file.replace(/\.theme$/, '')}.webp`;
    element.style.backgroundImage = url ? `url('${url}')` : 'none';
    if (!url) element.style.backgroundColor = theme.fill;
    const badge = theme.spotlight ? '<svg class="spotlight-badge" aria-hidden="true"><use href="#i-c-spotlight"/></svg>' : '';
    element.innerHTML = `${badge}<span class="mini-window${theme.dark ? ' dark' : ''}"><i style="background:${theme.accent}"></i></span>`;
}

// The choices ---------------------------------------------------------------

// The themes, as Settings shows them to choose from: each its background,
// with its name when pointed at, Windows' own, then the ones you added. Home
// has them too, as Settings' has.
const THEME_LISTS = [[$('themes'), 'theme'], [$('home-themes'), 'home-theme']];

function renderThemes() {
    for (const [list, name] of THEME_LISTS) {
        for (const tile of list.querySelectorAll('.theme-tile')) tile.remove();
        // The themes you added first, as Settings lists them.
        for (const theme of [...added, ...SHOWN_THEMES]) {
            const label = document.createElement('label');
            label.className = 'theme-tile';
            label.title = theme.name;
            label.innerHTML = `<input type="radio" name="${name}" value="${html(theme.file)}"><span class="thumbnail"><span class="wallpaper"></span></span><span class="sr-only">${html(theme.name)}, ${theme.dark ? 'dark' : 'light'}</span>`;
            if (theme.custom) label.dataset.added = theme.id;
            wallpaper(label.querySelector('.wallpaper'), theme);
            list.append(label);
        }
    }
}

// The themes again, once you've added or deleted one, or they've been read,
// and what has them: the search box finds them too.
function refreshThemes() {
    renderThemes();
    updateTheme();
    findable = null;
}

for (const [list] of THEME_LISTS) {
    list.addEventListener('change', (event) => chooseTheme(event.target.value));
    // Each theme has a menu, as Settings has, with Delete, for one you added,
    // and the Delete key deletes one you added too.
    list.addEventListener('contextmenu', (event) => {
        const tile = event.target.closest('.theme-tile');
        if (!tile) return;
        event.preventDefault();
        openMenu(tile);
    });
    list.addEventListener('keydown', (event) => {
        const tile = event.target.closest('.theme-tile[data-added]');
        if (event.key !== 'Delete' || !tile) return;
        event.preventDefault();
        removeTheme(tile.dataset.added, list);
    });
}

function chooseTheme(file) {
    choices.theme = file;
    updateTheme();
}

// Home has six of the themes, as Settings' Home has: the first six, or where
// the one chosen is further on, the first five and it.
function showHomeThemes() {
    const tiles = [...$('home-themes').querySelectorAll('.theme-tile')];
    const chosen = tiles.findIndex((tile) => tile.querySelector('input').checked);
    tiles.forEach((tile, index) => {
        tile.hidden = chosen > 5 ? index > 4 && index !== chosen : index > 5;
    });
}

// The theme on a screen, as Settings' Themes page shows it: its background,
// with a window in its mode on the right, and a button filled with its accent
// color.
function monitor(theme) {
    return `<div class="monitor"><div class="monitor-screen" style="background-image:${background(theme)}">
        <div class="monitor-window${theme.dark ? ' dark' : ''}"><i></i><i></i><i></i><i></i><b style="background:${theme.fill}"></b></div>
    </div></div>`;
}

// The theme chosen, on Home and the Themes page, with what it sets, as
// Settings' Themes page has them, and its background on Home's screen and the
// taskbar's positions. The website takes its mode and accent colors, as
// Settings does, and its background, as Mica.
function updateTheme() {
    const theme = currentTheme();
    for (const input of document.querySelectorAll('.theme-tiles input')) input.checked = input.value === theme.file;
    showHomeThemes();
    $('theme-preview').innerHTML = monitor(theme);
    for (const picture of document.querySelectorAll('.screen-picture')) {
        picture.style.backgroundImage = background(theme);
        picture.style.backgroundColor = pictureUrl(theme) ? '' : theme.fill;
    }
    $('theme-name').textContent = theme.name;
    $('theme-background').textContent = theme.background ?? (theme.spotlight ? 'Windows spotlight' : `Slideshow (${theme.pictures} images)`);
    $('theme-accent').textContent = theme.color;
    const root = document.documentElement;
    const look = themeLook(theme);
    root.dataset.mode = look.mode;
    for (const [name, value] of Object.entries(look.colors)) root.style.setProperty(name, value);
    document.querySelector('meta[name="theme-color"]').content = look.bar;
    mica(theme);
    updateLink();
}

// Mica: the theme's background, small and blurred, which style.css spreads
// over the window, blended here with the window's color, as Windows blends
// what's under it, and with a flyout's for menus. Chrome draws CSS's blend
// modes differently on a page's title, which stays at the top, so it would
// stand out from the window around it. Each picture is made once, and
// blended once in each mode.
const micas = new Map();
const blends = new Map();
function mica(theme) {
    const root = document.documentElement;
    const name = theme.custom ? theme.file : picture(theme);
    const url = pictureUrl(theme);
    const show = () => {
        if (currentTheme() !== theme) return;
        const key = `${name} ${root.dataset.mode}`;
        if (!blends.has(key)) {
            const tint = cssColor('--mica-tint');
            blends.set(key, ['--mica', '--flyout'].map((color) => dataUrl(blend(micas.get(name), cssColor(color), tint))));
        }
        const [main, flyout] = blends.get(key);
        root.style.setProperty('--mica-image', `url(${main})`);
        root.style.setProperty('--flyout-image', `url(${flyout})`);
    };
    if (!url) {
        root.style.removeProperty('--mica-image');
        root.style.removeProperty('--flyout-image');
        return;
    }
    if (micas.has(name)) return show();
    const image = new Image();
    image.addEventListener('load', () => {
        // Halved until it's at most 100 pixels wide, as a smaller one in one
        // step would skip most of its pixels.
        let canvas = image;
        do {
            const half = document.createElement('canvas');
            half.width = Math.ceil(canvas.width / 2);
            half.height = Math.ceil(canvas.height / 2);
            half.getContext('2d').drawImage(canvas, 0, 0, half.width, half.height);
            canvas = half;
        } while (canvas.width > 100);
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        blur(pixels.data, canvas.width, canvas.height, 6);
        micas.set(name, pixels);
        show();
    });
    image.src = url;
}

// One of style.css's colors, as a canvas reads it: its red, green and blue,
// from 0 to 255, and how opaque it is, from 0 to 1.
function cssColor(name) {
    const context = document.createElement('canvas').getContext('2d');
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name);
    const value = context.fillStyle;
    if (value.startsWith('#')) return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)).concat(1);
    return value.match(/[\d.]+/g).map(Number);
}

// Mica's picture blended with a color as CSS's blend modes blend them: on the
// color, the picture takes its lightness and keeps its hue (luminosity), then
// the tint gives it its own hue and saturation, as far as it's opaque
// (color). Windows' gray tints leave half of the picture's saturation in
// light mode and a fifth in dark mode.
function blend(pixels, color, [red, green, blue, opacity]) {
    const blended = new ImageData(pixels.width, pixels.height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        const shown = setLightness([0, 1, 2].map((c) => data[i + c] * alpha + color[c] * (1 - alpha)), lightness(color));
        const tinted = setLightness([red, green, blue], lightness(shown));
        for (let c = 0; c < 3; c++) blended.data[i + c] = Math.round(tinted[c] * opacity + shown[c] * (1 - opacity));
        blended.data[i + 3] = 255;
    }
    return blended;
}

// A color's lightness as CSS's blend modes take it, and a color given another
// lightness, its channels brought back between 0 and 255 keeping its hue.
const lightness = ([red, green, blue]) => 0.3 * red + 0.59 * green + 0.11 * blue;
function setLightness(color, value) {
    const moved = color.map((c) => c + value - lightness(color));
    const low = Math.min(...moved);
    const high = Math.max(...moved);
    return moved.map((c) => {
        if (low < 0) c = value + ((c - value) * value) / (value - low);
        if (high > 255) c = value + ((c - value) * (255 - value)) / (high - value);
        return c;
    });
}

// Pixels as a picture style.css can show.
function dataUrl(pixels) {
    const canvas = document.createElement('canvas');
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    canvas.getContext('2d').putImageData(pixels, 0, 0);
    return canvas.toDataURL();
}

// Blurs a picture's pixels: three box blurs across and down, which come close
// to a Gaussian blur, with its edges' pixels going on past them.
function blur(data, width, height, radius) {
    const values = Float32Array.from(data);
    const line = new Float32Array(Math.max(width, height) * 3);
    const run = (start, step, length) => {
        for (let i = 0; i < length; i++) for (let c = 0; c < 3; c++) line[i * 3 + c] = values[start + i * step + c];
        for (let i = 0; i < length; i++) {
            for (let c = 0; c < 3; c++) {
                let sum = 0;
                for (let k = i - radius; k <= i + radius; k++) sum += line[Math.min(length - 1, Math.max(0, k)) * 3 + c];
                values[start + i * step + c] = sum / (2 * radius + 1);
            }
        }
    };
    for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < height; y++) run(y * width * 4, 4, width);
        for (let x = 0; x < width; x++) run(x * 4, width * 4, height);
    }
    data.set(values);
}

// Get more themes from the Microsoft Store: on Windows, in the Store app, at
// its themes, as the Store's website opens them there, and elsewhere on the
// Store's website.
if (/^win/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')) {
    const store = $('store-themes');
    store.href = 'ms-windows-store://navigatetopage/?PageName=personalize';
    store.removeAttribute('target');
    store.removeAttribute('rel');
}

// Use custom theme: a theme from the Microsoft Store, by a link to it, which
// worker.js downloads. Once it's read, it's chosen, with a tile of its own.
// Cancel stops it.
const customDialog = $('custom-dialog');
let adding = null;

// A ProgressBar: how far along, from 0 to 1, or null while that isn't
// known, or undefined to hide it.
function showProgress(bar, fraction) {
    bar.hidden = fraction === undefined;
    bar.classList.toggle('indeterminate', fraction === null);
    bar.firstElementChild.style.width = fraction ? `${Math.round(fraction * 100)}%` : '';
}

function customStatus(text, error = false, fraction) {
    $('custom-status').textContent = text;
    $('custom-status').classList.toggle('error', error);
    showProgress($('custom-progress'), fraction);
}

function setAdding(controller) {
    adding = controller;
    $('store-link').disabled = Boolean(controller);
    $('custom-add').disabled = Boolean(controller) || !storeId($('store-link').value);
}

$('custom-theme').addEventListener('click', () => {
    $('store-link').value = '';
    setAdding(null);
    customStatus('');
    customDialog.showModal();
});
$('store-link').addEventListener('input', () => {
    setAdding(adding);
    const text = $('store-link').value.trim();
    customStatus(text && !storeId(text) ? 'That isn\'t a link to something in the Microsoft Store.' : '', Boolean(text && !storeId(text)));
});
$('custom-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const id = storeId($('store-link').value);
    if (!id || adding) return;
    // One you added already is chosen.
    const have = added.find((theme) => theme.store === id);
    if (have) {
        chooseTheme(have.file);
        customDialog.close();
        return;
    }
    addWith(async (signal) => {
        customStatus('Finding it in the Microsoft Store…', false, null);
        let download;
        try {
            download = await downloadStoreTheme(id, (received, total) => {
                customStatus(`Downloading: ${themeSize(received)}${total ? ` of ${themeSize(total)}` : ''}`, false, total ? received / total : null);
            }, signal);
        } catch (error) {
            if (error.name === 'TypeError') throw new Error('Couldn\'t reach this website. Check your connection and try again.');
            throw error;
        }
        return { ...download, store: id };
    });
});
$('custom-cancel').addEventListener('click', () => customDialog.close());
customDialog.addEventListener('close', () => adding?.abort());

// Themes are a few megabytes: to a tenth of one.
const themeSize = (bytes) => (bytes < 10e6 ? `${(bytes / 1e6).toFixed(1)} MB` : megabytes(bytes));

// Gets a theme's package with get, then reads it and keeps it, and chooses
// it.
async function addWith(get) {
    const controller = new AbortController();
    setAdding(controller);
    try {
        const { bytes, name, store } = await get(controller.signal);
        if (controller.signal.aborted) return;
        customStatus(`Reading ${name}…`, false, null);
        // Reading a big one takes a moment: what it's doing shows first.
        await new Promise((resolve) => setTimeout(resolve, 50));
        let result;
        try {
            result = await addTheme(bytes, name, store, added);
        } catch (error) {
            throw new Error(error instanceof TypeError || error instanceof RangeError ? `It can't be read as a theme. (${error.message})` : error.message);
        }
        const { theme, saved, again } = result;
        // Cancelled while it was read: it's not kept.
        if (controller.signal.aborted) {
            if (!again) deleteTheme(theme);
            return;
        }
        keep(theme, store);
        chooseTheme(theme.file);
        refreshThemes();
        if (saved) {
            customDialog.close();
        } else {
            customStatus(`${theme.name} is added, but your browser didn't keep it, so it's here only until you close this page.`);
        }
    } catch (error) {
        if (!controller.signal.aborted) customStatus(error.message, true);
    } finally {
        if (adding === controller) setAdding(null);
    }
}

// A theme just added from the Microsoft Store, with the ID store, among the
// ones you added, once. A link that has it doesn't add it again.
function keep(theme, store) {
    if (!added.some((each) => each.id === theme.id)) added = [...added, theme];
    fromLink = fromLink.filter((id) => id !== store);
}

// A preset link's themes from the Microsoft Store that your browser doesn't
// have, added one at a time as Use custom theme adds them, with a note on the
// Themes page and the download's saying how far along it is. If one can't be,
// the note says why, to try again. Cancel stops it, and leaves out the ones
// not added yet, as if the link didn't have them. The download waits for
// them.
let linking = null;

function linkNote(text, error = false, fraction) {
    for (const note of document.querySelectorAll('.link-themes')) {
        note.hidden = text === null;
        note.classList.toggle('error', error);
        note.querySelector('.icon use').setAttribute('href', error ? '#i-c-error' : '#i-info');
        note.querySelector('strong').textContent = error ? 'Couldn\'t add this link\'s themes' : 'Adding this link\'s themes';
        note.querySelector('.link-themes-text').textContent = text ?? '';
        note.querySelector('.link-themes-retry').hidden = !error;
        showProgress(note.querySelector('.custom-progress'), fraction);
    }
}

function addFromLink() {
    const controller = new AbortController();
    const count = fromLink.length;
    const run = (async () => {
        try {
            while (fromLink.length && !controller.signal.aborted) {
                const id = fromLink[0];
                const place = count > 1 ? `${count - fromLink.length + 1} of ${count}: ` : '';
                // One added since, with Use custom theme.
                const have = added.find((theme) => theme.store === id);
                if (have) {
                    keep(have, id);
                    continue;
                }
                linkNote(`${place}Finding it in the Microsoft Store…`, false, null);
                let download;
                try {
                    download = await downloadStoreTheme(id, (received, total, name) => {
                        linkNote(`${place}Downloading ${name}: ${themeSize(received)}${total ? ` of ${themeSize(total)}` : ''}`, false, total ? received / total : null);
                    }, controller.signal);
                } catch (error) {
                    if (error.name === 'TypeError') throw new Error('Couldn\'t reach this website. Check your connection and try again.');
                    throw error;
                }
                linkNote(`${place}Reading ${download.name}…`, false, null);
                await new Promise((resolve) => setTimeout(resolve, 50));
                let result;
                try {
                    result = await addTheme(download.bytes, download.name, id, added);
                } catch (error) {
                    throw new Error(error instanceof TypeError || error instanceof RangeError ? `${download.name} can't be read as a theme. (${error.message})` : error.message);
                }
                // Cancelled while it was read: it's not kept, unless Use
                // custom theme added it meanwhile.
                if (controller.signal.aborted) {
                    if (!result.again && !added.some((theme) => theme.id === result.theme.id)) deleteTheme(result.theme);
                    return;
                }
                const starts = choices.theme === CUSTOM + id;
                keep(result.theme, id);
                if (starts) chooseTheme(result.theme.file);
                refreshThemes();
            }
            linkNote(null);
        } catch (error) {
            if (!controller.signal.aborted) linkNote(error.message, true);
        } finally {
            if (linking?.controller === controller) linking = null;
        }
    })();
    linking = { controller, run };
}

// Cancel: the ones not added yet are left out, and if everyone was to start
// with one of them, Windows' own default is instead.
function cancelFromLink() {
    linking?.controller.abort();
    linking = null;
    const left = fromLink;
    fromLink = [];
    linkNote(null);
    if (left.some((id) => choices.theme === CUSTOM + id)) chooseTheme(DEFAULT_THEME);
    else updateLink();
}

for (const note of document.querySelectorAll('.link-themes')) {
    note.querySelector('.link-themes-retry').addEventListener('click', () => addFromLink());
    note.querySelector('.link-themes-cancel').addEventListener('click', cancelFromLink);
}

// A theme's menu, in the middle above it, as Settings puts it wherever you
// right-click, or under it if there's no room above. Its Delete is grayed out
// for Windows' own themes, which can't be deleted.
let menuTile = null;
function openMenu(tile) {
    const menu = $('theme-menu');
    menuTile = tile;
    $('theme-delete').setAttribute('aria-disabled', String(!tile.dataset.added));
    $('menu-backdrop').hidden = false;
    menu.hidden = false;
    const box = tile.getBoundingClientRect();
    const left = box.left + (box.width - menu.offsetWidth) / 2;
    const above = box.top - 6 - menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(left, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${above >= 8 ? above : Math.min(box.bottom + 6, innerHeight - menu.offsetHeight - 8)}px`;
    $('theme-delete').focus();
}

function closeMenu(focus) {
    if ($('theme-menu').hidden) return;
    $('theme-menu').hidden = true;
    $('menu-backdrop').hidden = true;
    if (focus) menuTile?.querySelector('input').focus();
    menuTile = null;
}

$('theme-delete').addEventListener('click', () => {
    const tile = menuTile;
    if (!tile?.dataset.added) return;
    closeMenu(false);
    removeTheme(tile.dataset.added, tile.closest('.theme-tiles'));
});
$('theme-menu').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        closeMenu(true);
    }
});
// A click anywhere else only closes it, as one does in Settings, and the
// theme has the focus again. A ComboBox's options, a pinned app's menu and
// Choose an app close the same way.
$('menu-backdrop').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    closeMenu(true);
    closeCombo(true);
    closePinMenu(true);
    closePinFlyout(true);
});
addEventListener('scroll', (event) => {
    closeMenu(false);
    closePinMenu(false);
    if (!$('combo-list').contains(event.target)) closeCombo(false);
    if (!$('pin-flyout').contains(event.target)) closePinFlyout(false);
}, true);
addEventListener('resize', () => {
    closeMenu(false);
    closeCombo(false);
    closePinMenu(false);
    closePinFlyout(false);
});
addEventListener('blur', () => {
    closeMenu(false);
    closeCombo(false);
    closePinMenu(false);
    closePinFlyout(false);
});

// Deletes a theme you added, from the page and your browser. If it was the
// one chosen, Windows' own in its mode is instead. The focus stays in the
// list it was deleted from.
function removeTheme(id, list) {
    const theme = added.find((each) => each.id === id);
    if (!theme) return;
    added = added.filter((each) => each !== theme);
    if (choices.theme === theme.file) chooseTheme(THEMES.find((item) => item.dark === theme.dark && item.accent === DEFAULT_ACCENT).file);
    refreshThemes();
    list?.querySelector('input:checked')?.focus();
    deleteTheme(theme);
}

// Each browser in a card: its logo, its name and what it is, and its
// checkbox on the right, as the apps have theirs. You choose the ones to
// install, if any, and one of them is your default browser, in the ComboBox
// above them.
function renderBrowsers() {
    const list = $('browsers');
    for (const browser of BROWSERS) {
        const label = document.createElement('label');
        label.className = 'choice-card browser';
        label.innerHTML = `
            <img src="images/${browser.name.toLowerCase()}.png" width="32" height="32" alt="">
            <span class="card-text"><span>${html(browser.title)}</span><small>${html(browser.description)}</small></span>
            <input class="checkbox" type="checkbox" name="browser" value="${browser.name}">`;
        list.append(label);
    }
    list.addEventListener('change', () => setBrowsers([...list.querySelectorAll('input:checked')].map((input) => input.value)));
}

// The browsers as you choose them: without the default one, the first one
// still chosen is the default, and without any, there's no default browser.
function setBrowsers(names) {
    choices.browsers = BROWSERS.filter((browser) => names.includes(browser.name)).map((browser) => browser.name);
    if (choices.browsers.includes(choices.browser)) updateBrowser();
    else setDefaultBrowser(choices.browsers[0] ?? null);
}

// Where Browser goes in each list of pins once you choose a browser again,
// after none: where it was, or where the website has it, for a link without
// any.
const browserPins = { pins: DEFAULT_PINS.indexOf('Browser'), start: DEFAULT_START.indexOf('Browser') };

// Makes another of the browsers the default one, or none. Browser, in the
// pins, is the default browser, so its pins go with it, but where the new
// default one was pinned on its own too, the two swap places, and both stay
// pinned. Without a default browser, Browser isn't pinned, until you choose
// one again.
function setDefaultBrowser(name) {
    const old = choices.browser;
    for (const key of ['pins', 'start']) {
        const ids = choices[key];
        if (!name) {
            browserPins[key] = ids.indexOf('Browser');
        } else if (!old) {
            const at = Math.min(browserPins[key], ids.length);
            if (at >= 0) choices[key] = [...ids.slice(0, at), 'Browser', ...ids.slice(at)];
        } else {
            const swap = ids.includes(name);
            choices[key] = ids.map((id) => (id === name ? 'Browser' : swap && id === 'Browser' ? old : id));
        }
    }
    choices.browser = name;
    updateBrowser();
}

function updateBrowser() {
    for (const input of $('browsers').querySelectorAll('input')) input.checked = choices.browsers.includes(input.value);
    showCombos();
    // Edge's own app goes with Edge: kept with it, and removed by its
    // uninstaller without it.
    for (const input of $('app-list').querySelectorAll('input:disabled')) {
        const app = APPS.find((item) => item.id === input.value);
        const kept = choices.browsers.includes(app.browser);
        const row = input.closest('.check');
        input.checked = !kept;
        row.querySelector('.id').textContent = kept ? 'Kept with Edge' : 'Removed with Edge';
        row.querySelector('.browser-note').textContent = note(app);
    }
    updateAppCount();
}

// 7-Zip: whether the download installs it, and the app that opens archives
// and disk images, 7-Zip or Windows Explorer, which comes with Windows and
// opens them already. Without 7-Zip, it's Windows Explorer, grayed out, and
// 7-Zip again once you choose to install it, if you had it.
$('seven-zip').addEventListener('change', (event) => {
    choices.sevenZip = event.target.checked;
    updateSevenZip();
});

function setArchives(name) {
    choices.archives = name;
    updateSevenZip();
}

function updateSevenZip() {
    $('seven-zip').checked = choices.sevenZip;
    showCombos();
    updateLink();
}

// What to know about an app that isn't like the others: Edge's own app, which
// goes with Edge.
function note(app) {
    if (app.browser) {
        return 'Edge\'s own app: it opens Edge from its notifications and runs the web apps installed from Edge. ' + (choices.browsers.includes(app.browser)
            ? 'It stays with Edge, one of your browsers.'
            : 'It\'s removed with Edge, which is uninstalled as you didn\'t choose it. Choose Microsoft Edge as one of your browsers to keep it.');
    }
    return '';
}

// The tooltip an app or system package shows when pointed at, like Windows'
// own: its whole name, in case it doesn't fit, the names of its packages, and
// its note if it has one. It shows a moment after the pointer stops on one,
// at once when the keyboard moves to one, and on a tap on a grayed-out one,
// as touch screens have nothing to point with. Each list comes with what it
// lists.
function tooltips(lists) {
    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.id = 'tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    document.body.append(tooltip);
    let shownFor = null;
    let timer;

    const show = (row) => {
        clearTimeout(timer);
        const input = row.querySelector('input');
        const app = lists.find(([list]) => list.contains(row))[1].find((item) => item.id === input.value);
        const text = note(app);
        tooltip.innerHTML = `<span>${html(app.name)}</span><span class="tooltip-id">${html(app.packages ? app.packages.join(', ') : app.id)}</span>${text ? `<span class="tooltip-note">${html(text)}</span>` : ''}`;
        tooltip.hidden = false;
        // Under the app's name, or over it if there's no room under it.
        const name = row.querySelector('.name').getBoundingClientRect();
        const size = tooltip.getBoundingClientRect();
        let top = name.bottom + 8;
        if (top + size.height > window.innerHeight - 8) top = name.top - size.height - 8;
        tooltip.style.top = `${Math.max(8, top)}px`;
        tooltip.style.left = `${Math.max(8, Math.min(name.left, window.innerWidth - size.width - 8))}px`;
        input.setAttribute('aria-describedby', 'tooltip');
        shownFor = row;
    };
    const hide = () => {
        clearTimeout(timer);
        tooltip.hidden = true;
        shownFor?.querySelector('input').removeAttribute('aria-describedby');
        shownFor = null;
    };

    for (const [list] of lists) {
        // Each move starts the moment again, so it shows once the pointer
        // rests, even on the row it was over when a scroll hid it.
        list.addEventListener('pointermove', (event) => {
            const row = event.target.closest('.check');
            if (!row || row === shownFor || event.pointerType !== 'mouse') return;
            hide();
            timer = setTimeout(() => show(row), 500);
        });
        // Only a mouse leaving one hides it: a finger leaves at the end of
        // every tap, before the tap's click, which shows or hides it.
        list.addEventListener('pointerout', (event) => {
            const row = event.target.closest('.check');
            if (event.pointerType === 'mouse' && row && !row.contains(event.relatedTarget)) hide();
        });
        list.addEventListener('focusin', (event) => {
            if (event.target.matches(':focus-visible')) show(event.target.closest('.check'));
        });
        list.addEventListener('focusout', hide);
        list.addEventListener('click', (event) => {
            const row = event.target.closest('.check');
            if (!row?.querySelector('input:disabled')) return;
            event.preventDefault();
            if (row === shownFor) hide();
            else show(row);
        });
    }
    document.addEventListener('pointerdown', (event) => {
        if (shownFor && !shownFor.contains(event.target)) hide();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') hide();
    });
    // It stays where it was shown, so it goes when anything scrolls.
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('hashchange', hide);
}

// The apps, as Settings' Installed apps shows them in its grid: each with its
// icon, its name and its package's, and its checkbox where Settings has its
// menu.
function renderApps() {
    const list = $('app-list');
    const apps = [...APPS].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    for (const app of apps) {
        const item = document.createElement('li');
        item.dataset.name = app.name.toLowerCase();
        item.innerHTML = `<label class="check app-card">${appIcon(app)}
            <span class="card-text"><span class="name">${html(app.name)}</span><small class="id">${html(app.id)}</small></span>${app.browser ? '<span class="sr-only browser-note"></span>' : ''}
            <input class="checkbox" type="checkbox" value="${app.id}"${app.browser ? ' disabled' : ''}></label>`;
        list.append(item);
    }
    list.addEventListener('change', () => {
        choices.apps = [...list.querySelectorAll('input:checked:not(:disabled)')].map((input) => input.value);
        updateAppCount();
    });
    $('search').addEventListener('input', () => {
        const query = $('search').value.trim().toLowerCase();
        let shown = 0;
        for (const item of list.children) {
            item.hidden = !item.dataset.name.includes(query);
            if (!item.hidden) shown++;
        }
        $('no-apps').hidden = shown > 0;
    });
    $('recommended').addEventListener('click', () => setApps(APPS.filter((app) => app.recommended).map((app) => app.id)));
    $('clear').addEventListener('click', () => setApps([]));
}

// An app's icon, as Windows has it in dark mode, and in light mode, its own
// for light mode or the same on a square of the app's color. Each comes at
// twice the size too, for screens with more pixels, and only once the page
// with it shows. A system package's is in a folder of its own.
function appIcon(app, folder = 'app-icons') {
    const image = (name, more = '') => `<img class="app-icon" src="images/${folder}/${name}.png" srcset="images/${folder}/${name}@2x.png 2x" width="24" height="24" alt="" loading="lazy" decoding="async"${more}>`;
    if (app.light) return image(app.id, ' data-mode="dark"') + image(`${app.id}.light`, ' data-mode="light"');
    return image(app.id, app.plate ? ` style="--plate: ${app.plate}"` : '');
}

function setApps(ids) {
    choices.apps = ids;
    for (const input of $('app-list').querySelectorAll('input:not(:disabled)')) input.checked = ids.includes(input.value);
    updateAppCount();
}

function appCount() {
    return choices.apps.length + (choices.browsers.includes('Edge') ? 0 : 1);
}

function updateAppCount() {
    const count = appCount();
    $('app-count').textContent = count === 1 ? '1 app to remove' : `${count} apps to remove`;
    // The apps you remove can't be pinned, nor the browsers you don't choose.
    updatePins();
    updateLink();
}

// The system packages, on a page of their own, as they aren't apps, but in
// the same grid: each with its icon from Windows, its name and its package's,
// and its checkbox on the right.
function renderPackages() {
    const list = $('package-list');
    const items = [...SYSTEM_PACKAGES].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    for (const item of items) {
        const row = document.createElement('li');
        row.innerHTML = `<label class="check app-card">${appIcon(item, 'package-icons')}
            <span class="card-text"><span class="name">${html(item.name)}</span><small class="id">${html(item.packages.join(', '))}</small></span>
            <input class="checkbox" type="checkbox" value="${item.id}"></label>`;
        list.append(row);
    }
    list.addEventListener('change', () => {
        choices.packages = [...list.querySelectorAll('input:checked')].map((input) => input.value);
        updatePackageCount();
    });
    $('packages-recommended').addEventListener('click', () => setPackages(SYSTEM_PACKAGES.filter((item) => item.recommended).map((item) => item.id)));
    $('packages-clear').addEventListener('click', () => setPackages([]));
}

function setPackages(ids) {
    choices.packages = ids;
    for (const input of $('package-list').querySelectorAll('input')) input.checked = ids.includes(input.value);
    updatePackageCount();
}

function updatePackageCount() {
    const count = choices.packages.length;
    $('package-count').textContent = count === 1 ? '1 system package to remove' : `${count} system packages to remove`;
    updateLink();
}

// Each setting's icon, as Settings might show it.
const SETTING_ICONS = {
    FileExtensions: 'l-file-extensions',
    HiddenFiles: 'l-eye',
    ThisPC: 'l-this-pc',
    ClassicMenu: 'l-classic-menu',
    MouseAcceleration: 'l-mouse',
    WebSearch: 'l-web-search',
    DriverInstalls: 'l-drivers',
    CloudContent: 'l-cloud-off',
    MRT: 'l-shield-dismiss',
};

// The settings in groups, as Settings has them, by what they're about.
const SETTING_GROUPS = [
    ['File Explorer', ['FileExtensions', 'HiddenFiles', 'ThisPC', 'ClassicMenu']],
    ['Devices', ['MouseAcceleration', 'DriverInstalls']],
    ['Search and content', ['WebSearch', 'CloudContent']],
    ['Windows Update', ['MRT']],
];

// The settings, each a card with a toggle switch, and On or Off next to it.
function renderPreferences() {
    const grouped = SETTING_GROUPS.flatMap(([, ids]) => ids);
    const groups = [...SETTING_GROUPS, ['More', PREFERENCES.map((setting) => setting.id).filter((id) => !grouped.includes(id))]];
    for (const [title, ids] of groups) {
        const settings = ids.map((id) => PREFERENCES.find((setting) => setting.id === id)).filter(Boolean);
        if (!settings.length) continue;
        const heading = document.createElement('h2');
        heading.className = 'group-title';
        heading.textContent = title;
        const list = document.createElement('div');
        list.className = 'card-group';
        $('option-list').append(heading, list);
        for (const setting of settings) {
            const label = document.createElement('label');
            label.className = 'settings-card setting';
            label.innerHTML = `${icon(SETTING_ICONS[setting.id] ?? 'l-settings')}
                <span class="card-text"><span class="label">${html(setting.title)}</span><small>${html(setting.description)}</small></span>
                <span class="toggle-state" aria-hidden="true"></span>
                <input class="toggle" type="checkbox" role="switch" value="${setting.id}">`;
            const input = label.querySelector('input');
            const state = () => (label.querySelector('.toggle-state').textContent = input.checked ? 'On' : 'Off');
            input.checked = choices.preferences[setting.id];
            state();
            input.addEventListener('change', () => {
                choices.preferences[setting.id] = input.checked;
                state();
                updateLink();
            });
            list.append(label);
        }
    }
}

// The taskbar ------------------------------------------------------------------

// The taskbar's settings, as Settings' Taskbar page has them under Taskbar
// behaviors: its alignment and size, each a ComboBox, and its position a
// picture of the screen for each side, with the theme's background. Each has
// its setting's ID (data-setting), from setup.js.
const taskbarSetting = (id) => TASKBAR.find((setting) => setting.id === id);
// The side a position is on, as style.css has it: bottom, top, left or right.
const edge = (value) => taskbarSetting('Position').options.find(([, each]) => each === value)[0].toLowerCase();
// An option's place in its setting's options, and its name, as Settings
// calls it: Left is Top for a taskbar on the left or right.
const optionIndex = (setting) => setting.options.findIndex(([, value]) => value === choices.taskbar[setting.id]);
function optionName(setting, index) {
    const vertical = ['left', 'right'].includes(edge(choices.taskbar.Position));
    return (vertical && setting.vertical?.[index]) || setting.options[index][0];
}

function renderTaskbar() {
    const tiles = document.querySelector('.position-tiles');
    tiles.innerHTML = taskbarSetting('Position').options.map(([name, value]) => `<label class="position-tile" data-edge="${name.toLowerCase()}">
        <input type="radio" name="taskbar-position" value="${value}">
        <span class="screen" aria-hidden="true"><span class="screen-picture"></span><span class="screen-bar"><i></i><i></i><i></i><i></i><i></i></span></span>
        <span>${html(name)}</span>
    </label>`).join('');
    tiles.addEventListener('change', (event) => setTaskbar('Position', Number(event.target.value)));
}

function setTaskbar(id, value) {
    choices.taskbar[id] = value;
    updateTaskbar();
}

// The taskbar as chosen, on its page.
function updateTaskbar() {
    showCombos();
    for (const input of document.querySelectorAll('.position-tiles input')) input.checked = Number(input.value) === choices.taskbar.Position;
    updateLink();
}

// What the summary says of it: where it is, how its icons line up, if it's
// small, and how many apps are pinned to it.
function taskbarSummary() {
    const side = edge(choices.taskbar.Position);
    const where = { bottom: 'At the bottom', top: 'At the top', left: 'On the left', right: 'On the right' }[side];
    const icons = choices.taskbar.Alignment === 1 ? 'centered' : ['left', 'right'].includes(side) ? 'icons at the top' : 'icons on the left';
    const count = choices.pins.length;
    return `${where}, ${icons}${choices.taskbar.Size === 1 ? ', small' : ''}, ${count === 0 ? 'no apps' : count === 1 ? '1 app' : `${count} apps`} pinned`;
}

// And of Start: how many apps are pinned to it.
function startSummary() {
    const count = choices.start.length;
    return `${count === 0 ? 'No apps' : count === 1 ? '1 app' : `${count} apps`} pinned`;
}

// Names, as a sentence has them: A, B and C.
const and = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0] ?? '');

// Pinned apps --------------------------------------------------------------------

// A pinned app's name and picture: an app's own, as on the Apps page, with
// its own for light mode if it has one, Windows' for the others, each with
// one twice the size for screens with more pixels, and for a browser, its
// logo, or Edge's own app's icon: Browser's is your default browser's.
function pinInfo(id) {
    const pin = PINS.find((item) => item.id === id);
    if (pin.browser) {
        const browser = pinBrowser(pin, choices);
        return browser.name === 'Edge'
            ? { name: browser.title, dark: 'images/app-icons/Microsoft.MicrosoftEdge.Stable' }
            : { name: browser.title, dark: `images/${browser.name.toLowerCase()}`, single: true };
    }
    if (pin.icon) return { name: pin.name, dark: `images/taskbar/${pin.icon}` };
    const app = APPS.find((item) => item.id === id);
    return { name: pin.name, dark: `images/app-icons/${id}`, light: app?.light ? `images/app-icons/${id}.light` : null };
}

// That picture, and its own for light mode if it has one, each shown only in
// its own mode.
function pinImage(info, more = '') {
    const image = (name, extra = '') => `<img src="${name}.png"${info.single ? '' : ` srcset="${name}@2x.png 2x"`} width="24" height="24" alt=""${more}${extra}>`;
    return info.light ? image(info.dark, ' data-mode="dark"') + image(info.light, ' data-mode="light"') : image(info.dark);
}

// The apps pinned to the taskbar and to Start, each on its page, in their
// order, as Settings lists your preferred languages: each a card with its
// gripper, which you drag it by, its picture and name, and a button for its
// menu, with Move up, Move down and Unpin. Pin apps adds more, of the ones
// you can pin: not the ones you remove, which Windows wouldn't have, nor the
// browsers you don't choose, with your default browser as Browser. Each list
// (data-group) has its choice (key), what keeps that to the apps it can
// have, from setup.js, and where its apps are pinned, as its menu and Pin
// apps say.
const PIN_GROUPS = {
    taskbar: { key: 'pins', keep: (ids) => pinned({ ...choices, pins: ids }), where: 'the taskbar' },
    start: { key: 'start', keep: (ids) => startPinned({ ...choices, start: ids }), where: 'Start' },
};
const pinsOf = (group) => choices[PIN_GROUPS[group].key];
const pinnable = (group) => PINS.filter((pin) => !pinsOf(group).includes(pin.id) && pinned(choices, [pin.id])[0] === pin.id).map((pin) => pin.id);

function renderPins(group) {
    const ids = pinsOf(group);
    $(`${group}-pins`).innerHTML = ids.map((id) => {
        const info = pinInfo(id);
        return `<li class="settings-card pin" data-id="${html(id)}">
            <svg class="icon gripper" aria-hidden="true"><use href="#i-gripper"/></svg>
            ${pinImage(info, ' class="pin-icon"')}
            <span class="card-text"><span>${html(info.name)}</span></span>
            <button class="icon-button pin-more" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="pin-menu" aria-label="${html(`More options for ${info.name}`)}">${icon('more')}</button>
        </li>`;
    }).join('');
    $(`${group}-pins-empty`).hidden = ids.length > 0;
    $(`${group}-pin-add`).disabled = !pinnable(group).length;
}

// The pins as you change them, and what shows them.
function setPins(group, ids) {
    choices[PIN_GROUPS[group].key] = PIN_GROUPS[group].keep(ids);
    renderPins(group);
    updateLink();
}

// The pins once you remove apps or choose other browsers: without the apps
// you remove and the browsers you don't choose, and the default browser's
// as Browser.
function updatePins() {
    choices.pins = pinned(choices);
    choices.start = startPinned(choices);
    for (const group of Object.keys(PIN_GROUPS)) renderPins(group);
}

function pinStatus(group, text) {
    $(`${group}-pins-status`).textContent = text;
}

const pinButton = (group, id) => $(`${group}-pins`).querySelector(`.pin[data-id="${CSS.escape(id)}"] .pin-more`);

// Moves a pin by step, and keeps the focus on its menu's button.
function movePin(group, id, step) {
    const ids = [...pinsOf(group)];
    const from = ids.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setPins(group, ids);
    pinButton(group, id)?.focus();
    pinStatus(group, `${pinInfo(id).name}, ${to + 1} of ${ids.length}`);
}

function unpin(group, id) {
    const index = pinsOf(group).indexOf(id);
    setPins(group, pinsOf(group).filter((each) => each !== id));
    // The focus goes to the next one, or the one before, or Pin apps.
    const ids = pinsOf(group);
    const next = ids[Math.min(index, ids.length - 1)];
    (next ? pinButton(group, next) : $(`${group}-pin-add`)).focus();
    pinStatus(group, `${pinInfo(id).name} unpinned`);
}

// A pin's menu, under its button, at its right, or over it if there's no
// room under it, as Settings puts it. Move up and Move down are grayed out
// where it can't go. The arrow keys, Home and End go through what isn't, and
// Escape or Tab closes it.
let menuPin = null;
function openPinMenu(button) {
    const menu = $('pin-menu');
    const group = button.closest('.pin-list').dataset.group;
    const id = button.closest('.pin').dataset.id;
    const ids = pinsOf(group);
    const index = ids.indexOf(id);
    menu.querySelector('[data-action="up"]').setAttribute('aria-disabled', String(index === 0));
    menu.querySelector('[data-action="down"]').setAttribute('aria-disabled', String(index === ids.length - 1));
    menu.querySelector('[data-action="unpin"]').textContent = `Unpin from ${PIN_GROUPS[group].where}`;
    menuPin = { group, id };
    button.setAttribute('aria-expanded', 'true');
    $('menu-backdrop').hidden = false;
    menu.hidden = false;
    const box = button.getBoundingClientRect();
    const below = box.bottom + 4;
    menu.style.left = `${Math.max(8, Math.min(box.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${below + menu.offsetHeight <= innerHeight - 8 ? below : Math.max(8, box.top - 4 - menu.offsetHeight)}px`;
    pinMenuItems()[0]?.focus();
}

const pinMenuItems = () => [...$('pin-menu').querySelectorAll('.menu-item:not([aria-disabled="true"])')];

function closePinMenu(focus) {
    if ($('pin-menu').hidden) return;
    $('pin-menu').hidden = true;
    $('menu-backdrop').hidden = true;
    const button = menuPin && pinButton(menuPin.group, menuPin.id);
    button?.setAttribute('aria-expanded', 'false');
    if (focus) button?.focus();
    menuPin = null;
}

$('pin-menu').addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item || item.getAttribute('aria-disabled') === 'true') return;
    const { group, id } = menuPin;
    closePinMenu(false);
    if (item.dataset.action === 'unpin') unpin(group, id);
    else movePin(group, id, item.dataset.action === 'up' ? -1 : 1);
});
$('pin-menu').addEventListener('keydown', (event) => {
    const items = pinMenuItems();
    const at = items.indexOf(document.activeElement);
    if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        closePinMenu(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        items[(at + step + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        (event.key === 'Home' ? items[0] : items.at(-1))?.focus();
    }
});

// Dragging one moves it: it follows the pointer, and the others make room
// for it. On a touch screen, only by its gripper, so that the page still
// scrolls. Near the top or the bottom of the window, the page scrolls, as a
// list in Windows does, so it can go anywhere in a long list. The pointer
// stays with it wherever it goes, even out of the list, where it can be
// dropped too.
let drag = null;
for (const list of document.querySelectorAll('.pin-list')) {
    const group = list.dataset.group;
    list.addEventListener('click', (event) => {
        const button = event.target.closest('.pin-more');
        if (button) openPinMenu(button);
    });
    // Alt and the up and down arrows move one, as its menu does.
    list.addEventListener('keydown', (event) => {
        const button = event.target.closest('.pin-more');
        if (!button || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        movePin(group, button.closest('.pin').dataset.id, event.key === 'ArrowUp' ? -1 : 1);
    });
    list.addEventListener('pointerdown', (event) => {
        const row = event.target.closest('.pin');
        if (!row || event.button !== 0 || event.target.closest('.pin-more')) return;
        if (event.pointerType === 'touch' && !event.target.closest('.gripper')) return;
        event.preventDefault();
        drag = { list, group, row, pointer: event.pointerId, y: event.clientY, at: event.clientY, grab: event.clientY - row.getBoundingClientRect().top, moved: false, frame: 0 };
        row.setPointerCapture(event.pointerId);
    });
}
document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    // A mouse let go of where the page didn't see it.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
        endDrag(event);
        return;
    }
    drag.at = event.clientY;
    if (!drag.moved) {
        if (Math.abs(event.clientY - drag.y) < 4) return;
        drag.moved = true;
        drag.row.classList.add('dragging');
        drag.list.classList.add('sorting');
        drag.scrolled = scrollY;
        drag.frame = requestAnimationFrame(dragScroll);
    }
    dragTo(drag.at);
});

// Each frame, the page scrolls as fast as the pointer is near the window's
// top, under what stays there, or its bottom, and what's dragged goes with
// the page, however it scrolls.
function dragScroll() {
    if (!drag?.moved) return;
    const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const near = 48;
    const by = drag.at < top + near ? drag.at - top - near : drag.at > innerHeight - near ? drag.at - innerHeight + near : 0;
    if (by) scrollBy(0, Math.max(-near, Math.min(near, by)) / 3);
    if (scrollY !== drag.scrolled) {
        drag.scrolled = scrollY;
        dragTo(drag.at);
    }
    drag.frame = requestAnimationFrame(dragScroll);
}

// What's dragged, where the pointer is, at y, in its list, which it can't
// leave.
function dragTo(y) {
    const { list, row } = drag;
    const top = Math.max(0, Math.min(y - list.getBoundingClientRect().top - drag.grab, list.offsetHeight - row.offsetHeight));
    // It goes past each one whose middle it passes: past the ones after it
    // once it reaches theirs, as it does the last one's at the end.
    const middle = top + row.offsetHeight / 2;
    const index = [...list.children].indexOf(row);
    const others = [...list.children].filter((each) => each !== row);
    const place = others.filter((each, at) => {
        const center = each.offsetTop + each.offsetHeight / 2;
        return at < index ? center < middle : center <= middle;
    }).length;
    if (place !== index) {
        // The others slide to where they go.
        const before = new Map(others.map((each) => [each, each.offsetTop]));
        list.insertBefore(row, others[place] ?? null);
        // Moving it lets the pointer go, so it takes it again.
        if (!row.hasPointerCapture(drag.pointer)) row.setPointerCapture(drag.pointer);
        for (const each of others) {
            const shift = before.get(each) - each.offsetTop;
            if (!shift) continue;
            each.style.transition = 'none';
            each.style.transform = `translateY(${shift}px)`;
            each.getBoundingClientRect();
            each.style.transition = '';
            each.style.transform = '';
        }
    }
    row.style.transform = `translateY(${top - row.offsetTop}px)`;
}

function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { list, group, row, moved, frame } = drag;
    drag = null;
    cancelAnimationFrame(frame);
    if (!moved) return;
    row.classList.remove('dragging');
    row.style.transform = '';
    list.classList.remove('sorting');
    setPins(group, [...list.children].map((each) => each.dataset.id));
    const id = row.dataset.id;
    const ids = pinsOf(group);
    pinButton(group, id)?.focus({ preventScroll: true });
    pinStatus(group, `${pinInfo(id).name}, ${ids.indexOf(id) + 1} of ${ids.length}`);
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

// Pin apps opens Choose an app, as Settings' Add an app does: a flyout on
// the button's left, as Settings puts it, or under it or over it where
// there's no room there, with the apps you can pin, by name, each a card
// you choose to pin it at the end, and the ones you remove, which you can't
// pin, under them. The apps are in as many columns as it takes for them all
// to show in a Flyout's height, or the window's if it's lower, as a GridView
// has them, by rows. Where there isn't room for that many, the flyout is
// as high as the window, and scrolls past that. The arrow keys go through
// the apps as they're laid out, Home and End to the first and the last, Tab
// stays in it, as a Flyout keeps it, and Escape or a click anywhere else
// closes it.
let pinGroup = null;
let pinColumns = 1;
function openPinFlyout(group) {
    closeMenu(false);
    closeCombo(false);
    closePinMenu(false);
    pinGroup = group;
    const flyout = $('pin-flyout');
    const button = $(`${group}-pin-add`);
    $('pin-flyout-where').textContent = ` to pin to ${PIN_GROUPS[group].where}`;
    const items = pinnable(group).map((id) => ({ id, ...pinInfo(id) })).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    $('pin-choices').innerHTML = items.map((item) => `<li><button class="pin-choice" type="button" data-id="${html(item.id)}">${pinImage(item)}<span>${html(item.name)}</span></button></li>`).join('');
    const removed = PINS.filter((pin) => choices.apps.includes(pin.id)).map((pin) => pin.name).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    $('pin-removed').hidden = !removed.length;
    $('pin-removed').textContent = removed.length ? `You remove ${removed.length === 1 ? 'this app' : 'these apps'} on the Apps page, so ${removed.length === 1 ? 'it can\'t' : 'they can\'t'} be pinned: ${and(removed)}.` : '';
    button.setAttribute('aria-expanded', 'true');
    $('menu-backdrop').hidden = false;
    flyout.hidden = false;
    flyout.scrollTop = 0;
    const high = Math.min(754, innerHeight - 16);
    const most = Math.max(1, Math.floor((innerWidth - 55) / 207.5));
    pinColumns = 1;
    flyout.style.setProperty('--columns', pinColumns);
    while (pinColumns < most && flyout.offsetHeight - flyout.clientHeight + flyout.scrollHeight > high) flyout.style.setProperty('--columns', ++pinColumns);
    const box = button.getBoundingClientRect();
    const width = flyout.offsetWidth;
    const height = flyout.offsetHeight;
    let left = box.left - 4 - width;
    let top = box.top + box.height / 2 - height / 2;
    if (left < 8) {
        left = box.right - width;
        top = box.bottom + 4 + height <= innerHeight - 8 ? box.bottom + 4 : box.top - 4 - height;
    }
    flyout.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
    flyout.style.top = `${Math.max(8, Math.min(top, innerHeight - height - 8))}px`;
    pinChoices()[0]?.focus({ preventScroll: true });
}

const pinChoices = () => [...$('pin-choices').querySelectorAll('.pin-choice')];

function closePinFlyout(focus) {
    if ($('pin-flyout').hidden) return;
    $('pin-flyout').hidden = true;
    $('menu-backdrop').hidden = true;
    const button = $(`${pinGroup}-pin-add`);
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
    pinGroup = null;
}

for (const group of Object.keys(PIN_GROUPS)) $(`${group}-pin-add`).addEventListener('click', () => openPinFlyout(group));
// The app chosen is pinned, and the focus goes back to Pin apps, or to the
// app if there's none left to pin.
$('pin-choices').addEventListener('click', (event) => {
    const choice = event.target.closest('.pin-choice');
    if (!choice) return;
    const group = pinGroup;
    const { id } = choice.dataset;
    closePinFlyout(false);
    setPins(group, [...pinsOf(group), id]);
    const button = $(`${group}-pin-add`);
    (button.disabled ? pinButton(group, id) : button)?.focus();
    pinStatus(group, `${pinInfo(id).name} pinned`);
});
$('pin-flyout').addEventListener('keydown', (event) => {
    const items = pinChoices();
    const at = items.indexOf(document.activeElement);
    const go = (index) => items[Math.max(0, Math.min(index, items.length - 1))]?.focus();
    if (event.key === 'Escape') {
        event.preventDefault();
        closePinFlyout(true);
    } else if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        // Left and right in its row, and up and down to the one above or
        // under it, or to the last if the last row ends before it.
        const column = at % pinColumns;
        const last = items.length - 1;
        if (at < 0) go(0);
        else if (event.key === 'ArrowLeft' && column > 0) go(at - 1);
        else if (event.key === 'ArrowRight' && column < pinColumns - 1) go(Math.min(at + 1, last));
        else if (event.key === 'ArrowUp') go(Math.max(at - pinColumns, column));
        else if (event.key === 'ArrowDown' && Math.floor(at / pinColumns) < Math.floor(last / pinColumns)) go(at + pinColumns);
    } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        go(event.key === 'Home' ? 0 : items.length - 1);
    } else if (event.key === 'Tab') {
        event.preventDefault();
        const step = event.shiftKey ? -1 : 1;
        go(at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length);
    }
});

// ComboBox: the option chosen, which opens the options over it, as WinUI's
// does, with the one chosen where it is. With the keyboard, the arrow keys,
// Home and End choose another without opening them, and Enter, Space,
// Alt+Down or F4 open them, where the arrow keys go through them, Enter or
// Space chooses one, Tab chooses one and goes on, and Escape closes them as
// they were. Typing an option's first letters goes to it, either way. The
// options are in one list for every ComboBox (combo-list), which the
// ComboBox keeps the focus while it's open, and the backdrop behind it closes
// it, as the theme's menu's does. Each ComboBox chooses one of the taskbar's
// settings, the default browser or the app for archives (data-setting), and
// one without any options, as the default browser's is without a browser, or
// that can't be changed, as the app for archives without 7-Zip, is grayed
// out.
const comboList = $('combo-list');
let openCombo = null;
let comboActive = -1;
let typed = '';
let typedTimer = 0;

function makeCombo(combo) {
    combo.id = `combo-${combo.dataset.setting}`;
    combo.tabIndex = 0;
    combo.setAttribute('role', 'combobox');
    combo.setAttribute('aria-haspopup', 'listbox');
    combo.setAttribute('aria-expanded', 'false');
    combo.setAttribute('aria-controls', 'combo-list');
    combo.innerHTML = `<span class="combo-value"></span>${icon('chevron-down')}`;
    combo.addEventListener('click', () => {
        if (!comboOff(combo)) openComboList(combo, false);
    });
    combo.addEventListener('keydown', (event) => {
        if (!comboOff(combo)) comboKey(combo, event);
    });
    combo.addEventListener('blur', () => {
        if (openCombo === combo) closeCombo(false);
    });
}

// A ComboBox's options, by their names, the one chosen, what choosing
// another does, and whether it can't be changed (off): the default browser's
// are the browsers chosen, and the app for archives is Windows Explorer
// without 7-Zip.
function comboOptions(combo) {
    if (combo.dataset.setting === 'DefaultBrowser') {
        const browsers = chosenBrowsers(choices);
        return {
            names: browsers.map((browser) => browser.title),
            chosen: browsers.findIndex((browser) => browser.name === choices.browser),
            choose: (index) => setDefaultBrowser(browsers[index].name),
        };
    }
    if (combo.dataset.setting === 'DefaultArchives') {
        return {
            names: ARCHIVE_APPS.map((app) => app.title),
            chosen: ARCHIVE_APPS.findIndex((app) => app.name === archiveApp(choices)),
            choose: (index) => setArchives(ARCHIVE_APPS[index].name),
            off: !choices.sevenZip,
        };
    }
    const setting = taskbarSetting(combo.dataset.setting);
    return {
        names: setting.options.map((option, index) => optionName(setting, index)),
        chosen: optionIndex(setting),
        choose: (index) => setTaskbar(setting.id, setting.options[index][1]),
    };
}

// Each ComboBox's option chosen, or None, grayed out, without any options or
// when it can't be changed, as WinUI's ComboBox is when it can't be used,
// which the keyboard skips.
function showCombos() {
    for (const combo of document.querySelectorAll('.combo')) {
        const { names, chosen, off = !names.length } = comboOptions(combo);
        combo.querySelector('.combo-value').textContent = names[chosen] ?? 'None';
        combo.setAttribute('aria-disabled', String(off));
        combo.tabIndex = off ? -1 : 0;
    }
}
const comboOff = (combo) => combo.getAttribute('aria-disabled') === 'true';

function chooseOption(combo, index) {
    const options = comboOptions(combo);
    if (index >= 0 && index < options.names.length) options.choose(index);
}

function openComboList(combo, keyboard) {
    closeMenu(false);
    const { names, chosen } = comboOptions(combo);
    openCombo = combo;
    comboList.innerHTML = names.map((name, index) => `<div class="combo-option" role="option" id="combo-option-${index}" aria-selected="${index === chosen}">${html(name)}</div>`).join('');
    comboList.setAttribute('aria-labelledby', combo.getAttribute('aria-labelledby'));
    comboList.classList.toggle('keyboard', keyboard);
    comboList.hidden = false;
    $('menu-backdrop').hidden = false;
    combo.setAttribute('aria-expanded', 'true');
    // Where WinUI puts it: at least as wide as the box, with the option
    // chosen over the box and its name where the box's is, on the screen.
    const box = combo.getBoundingClientRect();
    comboList.style.minWidth = `${box.width + 10}px`;
    const option = comboList.children[Math.max(chosen, 0)];
    const top = box.top + box.height / 2 - (comboList.clientTop + option.offsetTop + option.offsetHeight / 2);
    comboList.style.left = `${Math.max(8, Math.min(box.left - 5, innerWidth - comboList.offsetWidth - 8))}px`;
    comboList.style.top = `${Math.max(8, Math.min(top, innerHeight - comboList.offsetHeight - 8))}px`;
    activateOption(Math.max(chosen, 0));
}

function activateOption(index) {
    const options = [...comboList.children];
    if (!options[index]) return;
    options.forEach((option, each) => option.classList.toggle('active', each === index));
    comboActive = index;
    openCombo.setAttribute('aria-activedescendant', options[index].id);
    options[index].scrollIntoView({ block: 'nearest' });
}

function closeCombo(focus) {
    if (!openCombo) return;
    const combo = openCombo;
    openCombo = null;
    comboList.hidden = true;
    $('menu-backdrop').hidden = true;
    combo.setAttribute('aria-expanded', 'false');
    combo.removeAttribute('aria-activedescendant');
    if (focus) combo.focus();
}

function comboKey(combo, event) {
    const { names, chosen } = comboOptions(combo);
    const count = names.length;
    const open = openCombo === combo;
    const at = open ? comboActive : chosen;
    const go = (index) => {
        const next = Math.max(0, Math.min(count - 1, index));
        if (open) {
            comboList.classList.add('keyboard');
            activateOption(next);
        } else {
            chooseOption(combo, next);
        }
    };
    if (event.key === 'ArrowDown' && event.altKey && !open || event.key === 'F4' && !open) {
        openComboList(combo, true);
    } else if (event.key === 'ArrowUp' && event.altKey && open || event.key === 'F4' && open) {
        chooseOption(combo, comboActive);
        closeCombo(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        go(at + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Home' || event.key === 'End') {
        go(event.key === 'Home' ? 0 : count - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
        if (open) {
            chooseOption(combo, comboActive);
            closeCombo(true);
        } else {
            openComboList(combo, true);
        }
    } else if (event.key === 'Escape' && open) {
        // It closes the list before the navigation.
        event.stopPropagation();
        closeCombo(true);
    } else if (event.key === 'Tab' && open) {
        chooseOption(combo, comboActive);
        closeCombo(false);
        return;
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        clearTimeout(typedTimer);
        typed += event.key.toLowerCase();
        typedTimer = setTimeout(() => (typed = ''), 700);
        const index = names.findIndex((name) => name.toLowerCase().startsWith(typed));
        if (index >= 0) go(index);
    } else {
        return;
    }
    event.preventDefault();
}

comboList.addEventListener('pointerdown', (event) => event.preventDefault());
comboList.addEventListener('click', (event) => {
    const option = event.target.closest('.combo-option');
    if (!option || !openCombo) return;
    const combo = openCombo;
    chooseOption(combo, [...comboList.children].indexOf(option));
    closeCombo(true);
});

// Your choices, the download's first step, each going to its page.
function renderSummary() {
    const theme = currentTheme();
    // The browsers, the default one first, or the one, and how it comes, or
    // None.
    const browsers = chosenBrowsers(choices);
    const browser = browsers.find((item) => item.name === choices.browser);
    const browserSummary = !browser ? 'None'
        : browsers.length > 1 ? and([`${browser.title} (default)`, ...browsers.filter((item) => item !== browser).map((item) => item.title)])
        : browser.installer ? `${browser.title}, the latest version` : `${browser.title}, which comes with Windows`;
    // 7-Zip, and whether it opens archives.
    const sevenZip = !choices.sevenZip ? 'Not installed'
        : archiveApp(choices) === SEVEN_ZIP.name ? 'The latest version, which opens archives' : 'The latest version, with Windows Explorer opening archives';
    const on = PREFERENCES.filter((setting) => choices.preferences[setting.id]).length;
    const count = appCount();
    const packages = choices.packages.length;
    const rows = [
        ['Theme', `<i class="dot" style="background:${theme.accent}"></i>${html(theme.name)}`, 'theme'],
        ['Taskbar', taskbarSummary(), 'taskbar'],
        ['Start', startSummary(), 'start'],
        ['Browser', html(browserSummary), 'browser'],
        ['7-Zip', sevenZip, '7-zip', 'l-archive'],
        ['Apps', `${count} to remove`, 'apps'],
        ['System packages', `${packages} to remove`, 'packages'],
        ['Options', `${on} of ${PREFERENCES.length} on`, 'options', 'l-settings'],
    ];
    const chevron = '<svg class="icon chevron" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
    const inside = (name, value, page, symbol) => `${icon(symbol ?? `l-${page}`)}<span class="card-text"><span>${name}</span></span><span class="card-value value">${value}</span>`;
    $('summary').innerHTML = rows.map(([name, value, page, symbol]) => (page
        ? `<a class="settings-card summary-row" href="#${page}">${inside(name, value, page, symbol)}${chevron}</a>`
        : `<div class="settings-card summary-row">${inside(name, value, page, symbol)}</div>`)).join('');
}

// The address always has the link to your choices, a preset link: reloading
// the page keeps them, and the download offers it to copy, to share them or
// keep them, once they aren't the website's own, when it would only be the
// website's address. It has the themes you added from the Microsoft Store,
// and a link's still being added. The Download page's list of your choices
// follows them too.
// The address as the website last left it, for going back or forward.
let address = location.href;

function updateLink() {
    const store = [...added.map((theme) => theme.store), ...fromLink];
    const query = presetQuery(choices, store);
    const link = `${location.origin}${location.pathname}${query ? `?${query}` : ''}`;
    // A preset link without a page opens the download, so Home, with choices
    // made, keeps its own address.
    const hash = location.hash || (query && !preset ? '#home' : '');
    history.replaceState(history.state, '', link + hash);
    address = location.href;
    $('share-link').value = link;
    $('share-box').hidden = !query;
    renderSummary();
}

async function copyLink() {
    const label = $('share-copy').querySelector('span');
    let copied = true;
    try {
        await navigator.clipboard.writeText($('share-link').value);
    } catch {
        // Without the clipboard, the way browsers copied before it had one.
        $('share-link').focus();
        $('share-link').select();
        copied = document.execCommand('copy');
        $('share-copy').focus();
    }
    if (!copied) return;
    label.textContent = 'Copied';
    clearTimeout(copyLink.timer);
    copyLink.timer = setTimeout(() => (label.textContent = 'Copy link'), 2000);
}

// The download -------------------------------------------------------------

// What to download: OpenWin.zip for a USB drive, or autounattend.iso for a
// virtual machine, made from the same files, which stay in memory once
// downloaded until a choice changes.
const TARGETS = {
    usb: { name: 'OpenWin.zip', about: 'With your choices, to copy to a Windows 11 USB drive.', make: zip },
    vm: { name: 'autounattend.iso', about: 'With your choices, for a virtual machine\'s second CD/DVD drive.', make: iso },
};
let target = 'usb';
let gathered;

// The download chosen, with how to install it. Its button says only
// Download, as its step says what.
function updateTarget() {
    for (const input of $('targets').querySelectorAll('input')) input.checked = input.value === target;
    for (const value of Object.keys(TARGETS)) $(`steps-${value}`).hidden = value !== target;
    $('files-title').textContent = `What's inside ${TARGETS[target].name}`;
}

// What the download is doing, in its step: what it downloads, until it's
// started, then what's happening and how far along it is, and once it's
// done, its number turns to a check, with a link to the next step, or if it
// can't be, to an exclamation mark, with why.
function status(text, outcome = null) {
    const { name, about } = TARGETS[target];
    $('download-heading').textContent = outcome === 'done' ? `${name} is ready`
        : outcome === 'error' ? `Couldn't download ${name}`
            : text ? `Preparing ${name}` : `Download ${name}`;
    $('download-text').textContent = text || about;
    $('download-status').classList.toggle('error', outcome === 'error');
    $('download-status').classList.toggle('done', outcome === 'done');
    $('next-step').hidden = outcome !== 'done';
}

function progress(fraction) {
    $('download-progress').hidden = fraction === null;
    $('download-progress').firstElementChild.style.width = `${Math.round((fraction ?? 0) * 100)}%`;
}

const megabytes = (bytes) => `${Math.round(bytes / 1e6)} MB`;

// The order of the files in the download: autounattend.xml first, then by
// path.
const byPath = (a, b) => (a.path === 'autounattend.xml' ? -1 : b.path === 'autounattend.xml' ? 1 : a.path < b.path ? -1 : 1);

async function hex(bytes) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Asks for a file to download.
async function request(item) {
    const response = await fetch(item.url, { cache: 'no-store' });
    if (!response.ok) {
        // worker.js says why in JSON.
        let reason;
        try {
            reason = (await response.json()).error;
        } catch {
            // Not one of its errors, so the status says it.
        }
        throw new Error(reason ?? `Couldn't download ${item.file}: ${response.status} ${response.statusText}.`);
    }
    return response;
}

// How big a file to download is: as oem.json says, or for an installer, as
// worker.js answers for the latest version.
const sizeOf = (item, response) => item.size ?? Number(response.headers.get('X-Installer-Size'));

// Downloads a file into memory, checking its size, and its SHA-256 against
// what oem.json says when it has one, and its CRC-32 for the zip along the
// way.
async function fetchFile(item, onProgress, response) {
    response ??= await request(item);
    const size = sizeOf(item, response);
    const data = new Uint8Array(size);
    const reader = response.body.getReader();
    let offset = 0;
    let crc = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > size) {
            await reader.cancel();
            throw new Error(mismatch(item));
        }
        data.set(value, offset);
        crc = crc32(value, crc);
        offset += value.length;
        onProgress(value.length);
    }
    if (offset !== size || (item.sha256 && (await hex(data)) !== item.sha256)) throw new Error(mismatch(item));
    return { path: item.path, data, crc };
}

function mismatch(item) {
    return item.sha256
        ? `The ${item.file} downloaded isn't the one OpenWin built. If the website was just updated, reload the page and try again.`
        : `${item.file} didn't download in full. Try again.`;
}

// The files for your choices: those setup.js writes, and the downloads.
async function gather() {
    await themesLoaded;
    const setup = createSetup(choices, await oem, added);
    // The installers first: only worker.js's answers tell their sizes, the
    // latest versions', which the total needs.
    const responses = new Map();
    for (const item of setup.downloads) if (!item.size) responses.set(item, await request(item));
    const total = setup.downloads.reduce((sum, item) => sum + sizeOf(item, responses.get(item)), 0);
    let received = 0;
    const files = [...setup.files];
    const rest = setup.downloads.filter((item) => !responses.has(item)).sort((a, b) => a.size - b.size);
    for (const item of [...responses.keys(), ...rest]) {
        files.push(await fetchFile(item, (bytes) => {
            received += bytes;
            status(`Downloading ${item.name}: ${megabytes(received)} of ${megabytes(total)}`);
            progress(received / total);
        }, responses.get(item)));
    }
    return files.sort(byPath);
}

// How many downloads there have been, which Home shows from the first one: as
// many as the website counted when the page opened, and this browser's first,
// if it's made since on the page.
let downloads = null;

// Whether a download is this browser's first, the only one of its downloads
// the website counts, so that downloading again doesn't add to the count.
// The website can't tell who downloads: the browser remembers that it was
// counted, until its data for the website is cleared, or if it can't, the
// page does, while it's open.
let countedOnPage = false;
function firstDownload() {
    const first = !countedOnPage;
    countedOnPage = true;
    try {
        if (localStorage.getItem('openwin-counted') === 'yes') return false;
        localStorage.setItem('openwin-counted', 'yes');
        return true;
    } catch {
        return first;
    }
}

function showDownloads(count) {
    downloads = count;
    $('download-count').textContent = count === 1 ? 'Downloaded once' : `Downloaded ${count.toLocaleString('en')} times`;
    $('download-count').hidden = !(count > 0);
}

async function download() {
    const button = $('download-button');
    const { name, make } = TARGETS[target];
    button.disabled = true;
    try {
        // Every theme you added is in it too, and a link's from the Microsoft
        // Store, once they're added.
        await themesLoaded;
        if (linking) {
            status('Adding this link\'s themes from the Microsoft Store…');
            progress(null);
            await linking.run;
        }
        if (fromLink.length) throw new Error('This link\'s themes from the Microsoft Store aren\'t all added. Try again above, or cancel adding them to download without them.');
        const key = JSON.stringify([choices, added.map((theme) => theme.id)]);
        if (gathered?.key !== key) {
            gathered = null;
            status('Getting ready…');
            progress(0);
            gathered = { key, files: await gather() };
        }
        status(`Creating ${name}…`);
        const blob = make(gathered.files);
        save(blob, name);
        progress(null);
        status(`${megabytes(blob.size)}, downloaded with your choices.`, 'done');
        // For the website to count downloads, by file and default browser,
        // or None, and nothing else (see worker.js): this browser's first.
        // Home shows the total.
        if (firstDownload()) {
            try {
                navigator.sendBeacon(`count?${new URLSearchParams({ file: name, browser: choices.browser ?? 'None' })}`);
                if (downloads !== null) showDownloads(downloads + 1);
            } catch {
                // Not counted.
            }
        }
    } catch (error) {
        progress(null);
        status(error.message.startsWith('oem.json') || error instanceof TypeError
            ? `Couldn't reach OpenWin's files. Check your connection and try again. (${error.message})`
            : error.message, 'error');
    } finally {
        button.disabled = false;
    }
}

function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// What's inside the download ------------------------------------------------

// Every file of the download for your choices, as createSetup lists them for
// gather(), in their folders, and the one chosen, with what it's for and
// what's in it: the text of the files setup.js writes and of those from the
// repository, and for the installers and packages, where they come from, and
// for the packages, the SHA-256 the download checks them against. Choosing a
// package downloads it, checked the same way, to show the files in it.

// Where the files come from, in the repository the website is built from.
const REPOSITORY = 'https://github.com/cris2k47/OpenWin/blob/main/';
// Where Windows Setup copies $OEM$'s folders.
const PLACES = { '$OEM$/$$/': 'C:\\Windows', '$OEM$/$1/': 'C:\\' };
// A folder as File Explorer shows it, and a file and a package.
const ICONS = {
    folder: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#e8a52a" d="M1 3.5C1 2.7 1.7 2 2.5 2h3.4l1.6 1.6h6c.8 0 1.5.7 1.5 1.5v7.4c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5z"/><path fill="#ffc83d" d="M1 5.8h14v6.7c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5z"/></svg>',
    file: icon('document'),
    package: icon('packages'),
};
// What the installers are, by name.
const INSTALLERS = {
    '7-Zip': '7-Zip\'s installer, which installs 7-Zip for everyone: the latest version, from 7-Zip\'s latest release on GitHub. Its name there has the version, such as 7z2606-x64.exe for 7-Zip 26.06, so the download names it 7z-x64.exe for any version. GitHub doesn\'t let other websites download from it, so this website streams the file from there as you download.',
    Brave: 'Brave\'s offline installer, which installs Brave for everyone: the latest version, from the link to Brave\'s latest release on GitHub. That link doesn\'t let other websites download from it, so this website streams the file from there as you download.',
    Chrome: 'Google Chrome\'s installer for organizations, which installs Chrome for everyone: the latest version, from the link Google always has it at. That link doesn\'t let other websites download from it, so this website streams the file from there as you download.',
};
// What the browser's files in the default user's profile are for.
const PROFILES = {
    Brave: {
        Preferences: 'Brave\'s settings every new user starts with, which they can change in Brave\'s settings: no VPN, Leo AI, Wallet or Rewards buttons, and no Leo AI, Brave Talk or Wallet in the sidebar; no Leo or Brave Commands suggestions in the address bar, and no Leo items in the right-click menu; a New Tab page with a clock, without sponsored images, Brave News or widgets; and downloads that go straight to the Downloads folder. It also has the search engine defaults that Brave sets only on a first run.',
        'Local State': 'Brave\'s settings for the whole browser, which every new user starts with: Brave\'s anonymous usage statistics (P3A) off, which its welcome page would otherwise ask about, and search suggestions on, as a first run turns them on in most countries.',
        'First Run': 'Tells Brave it has already run, so that it opens without its welcome page the first time, which nothing else turns off. What Brave sets on a first run is in Preferences and Local State instead.',
    },
    Edge: {
        Preferences: 'Edge\'s settings every new user starts with, which they can change in Edge\'s settings: no Copilot button on the toolbar, and the Downloads button always shown.',
        'Local State': 'Edge\'s settings for the whole browser, which every new user starts with: it skips its welcome screens, and doesn\'t prompt you to use its recommended browser settings.',
        'First Run': 'Tells Edge it has already run, so that it opens without its welcome screens the first time.',
    },
};
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
// The files listed, each with its path and size, and its bytes or what to
// download, and autounattend.xml's commands.
let fileList = [];
let commands = [];
let shownFile = 'autounattend.xml';
// The text of the file shown, to copy, and how many files have been shown,
// so that a package downloaded for one that's no longer shown isn't.
let shownText = null;
let shown = 0;
// The files in each package downloaded, by its SHA-256.
const cabinets = new Map();

const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1);
// A name that wraps between its words rather than anywhere: after a hyphen,
// an underscore or a backslash, and before a capital letter that follows a
// small one, as in Brave|Browser|Standalone|Setup.exe.
const wrappable = (name) => name.replace(/([a-z0-9])(?=[A-Z])|([-_\\])/g, '$1$2\0').split('\0').map(html).join('<wbr>');
// A path, a link or a command that wraps after each \ or /.
const wrapPath = (text) => html(text).replace(/[\\/]/g, '$&<wbr>');
const link = (url, text) => `<a href="${html(url)}" target="_blank" rel="noopener">${wrapPath(text)}</a>`;
// A file's page on GitHub, with each folder's name encoded as GitHub's own
// links have them, $ as %24: signed in to GitHub, its page takes $OEM$ and $$
// in a link for something else and shows that the file isn't there.
const repository = (path) => link(REPOSITORY + path.split('/').map(encodeURIComponent).join('/'), path);
// A file's text in a box, each line apart with how far it's indented, so that
// what wraps of it is indented further, and wrapping after a \ in a path or
// a / in a link rather than anywhere. The text stays as it is, to copy.
function codeHtml(text) {
    text = text.replaceAll('\r\n', '\n');
    const end = text.endsWith('\n') ? '\n' : '';
    const lines = (end ? text.slice(0, -1) : text).split('\n').map((line) => {
        const space = line.match(/^[ \t]*/)[0];
        let indent = 0;
        for (const character of space) indent = character === '\t' ? indent + 4 - (indent % 4) : indent + 1;
        const rest = html(line.slice(space.length)).replace(/\\+|[\w.]\/(?=\w)/g, '$&<wbr>');
        return `<span style="--indent: ${indent}ch">${space && `<span>${space}</span>`}${rest}</span>`;
    });
    return `<pre class="code" tabindex="0">${lines.join('\n')}${end}</pre>`;
}

// A size as File Explorer shows it, in KB below a megabyte.
const size = (bytes) => (bytes < 999_500 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : megabytes(bytes));
const exactSize = (bytes) => (bytes === 1 ? '1 byte' : `${bytes.toLocaleString('en')} bytes`);

// Text in UTF-8, as every file of the download that isn't a program, a
// package or a picture is, but for a theme you added's .theme file with a
// name in other letters, which is in UTF-16, after its byte order mark; or
// null.
function decode(bytes) {
    try {
        const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
        return new TextDecoder(utf16 ? 'utf-16le' : 'utf-8', { fatal: true }).decode(bytes);
    } catch {
        return null;
    }
}

// The picture shown, of a theme you added, which the browser keeps until
// another file is shown.
let shownPicture = null;

async function renderFiles() {
    let data;
    let setup;
    try {
        data = await oem;
        await themesLoaded;
        setup = createSetup(choices, data, added);
    } catch (error) {
        $('file-tree').innerHTML = '';
        $('file-count').textContent = '';
        $('file-viewer').innerHTML = `<p class="file-note error">${html(error.message.startsWith('oem.json') || error instanceof TypeError
            ? `Couldn't reach OpenWin's files. Check your connection and try again. (${error.message})`
            : error.message)}</p>`;
        return;
    }
    // Which files come from the repository's $OEM$ folder as they are:
    // setup.js writes the rest. And which are of a theme you added: its
    // .theme file and its pictures.
    const themeOf = (path) => {
        const placed = setup.themes.find((theme) => path === `$OEM$/$$/Resources/Themes/${theme.file}` || path.startsWith(`$OEM$/$$/Web/Wallpaper/${theme.folder}/`));
        return placed && { ...added.find((theme) => theme.id === placed.id), folder: placed.folder, chosen: choices.theme === CUSTOM + placed.id };
    };
    fileList = [
        ...setup.files.map((file) => ({ path: file.path, size: file.data.length, data: file.data, repository: data.files[file.path] !== undefined, theme: themeOf(file.path) })),
        ...setup.downloads.map((item) => ({ path: item.path, size: item.size, download: item })),
    ].sort(byPath);
    const answer = decode(fileList.find((file) => file.path === 'autounattend.xml').data);
    commands = [...answer.matchAll(/<Path>(.*?)<\/Path>/g)].map((match) => match[1].replaceAll('&lt;', '<').replaceAll('&amp;', '&'));
    $('file-tree').innerHTML = treeHtml(fileTree(fileList), 0, '');
    showCount();
    selectFile(fileList.some((file) => file.path === shownFile) ? shownFile : 'autounattend.xml', false);
    // An installer is as big as its latest version, which worker.js asks its
    // link for.
    const list = fileList;
    for (const file of list.filter((each) => each.size === undefined)) {
        latestSize(file.download).then((bytes) => {
            if (fileList !== list) return;
            file.size = bytes;
            const row = [...$('file-tree').querySelectorAll('.file')].find((each) => each.dataset.path === file.path);
            row.querySelector('.size').textContent = size(bytes);
            showCount();
            if (shownFile === file.path) renderFile(file);
        }, () => {
            // It shows no size.
        });
    }
}

// How many files there are, and how big they are together, once every size
// is known.
function showCount() {
    const sizes = fileList.map((file) => file.size);
    $('file-count').textContent = `${fileList.length} files${sizes.includes(undefined) ? '' : `, ${size(sizes.reduce((total, bytes) => total + bytes, 0))}`}`;
}

// The size of the latest version of an installer, which this asks worker.js
// for once.
const latestSizes = new Map();
function latestSize(item) {
    if (!latestSizes.has(item.url)) {
        const bytes = fetch(item.url, { method: 'HEAD', cache: 'no-store' }).then((response) => {
            const answer = Number(response.headers.get('X-Installer-Size'));
            if (!response.ok || !(answer > 0)) throw new Error(`No size for ${item.file}.`);
            return answer;
        });
        bytes.catch(() => latestSizes.delete(item.url));
        latestSizes.set(item.url, bytes);
    }
    return latestSizes.get(item.url);
}

function fileTree(files) {
    const root = { folders: new Map(), files: [] };
    for (const file of files) {
        let folder = root;
        for (const name of file.path.split('/').slice(0, -1)) {
            if (!folder.folders.has(name)) folder.folders.set(name, { name, folders: new Map(), files: [] });
            folder = folder.folders.get(name);
        }
        folder.files.push(file);
    }
    return root;
}

// A folder's files, then its folders, each with what's in it. A folder with
// nothing in it but another folder shares its row with it, but for $OEM$'s,
// which say where Setup copies them.
function treeHtml(folder, depth, path) {
    const files = [...folder.files].sort((a, b) => collator.compare(nameOf(a.path), nameOf(b.path)));
    const rows = files.map((file) => `<li><button class="file" type="button" data-path="${html(file.path)}" style="--depth: ${depth}">${file.download ? ICONS.package : ICONS.file}<span class="name">${wrappable(nameOf(file.path))}</span><span class="size">${file.size === undefined ? '' : size(file.size)}</span></button></li>`);
    for (let inside of [...folder.folders.values()].sort((a, b) => collator.compare(a.name, b.name))) {
        let name = inside.name;
        let full = `${path}${inside.name}/`;
        while (full !== '$OEM$/' && !PLACES[full] && !inside.files.length && inside.folders.size === 1) {
            [inside] = inside.folders.values();
            name += `\\${inside.name}`;
            full += `${inside.name}/`;
        }
        rows.push(`<li><div class="folder" style="--depth: ${depth}">${ICONS.folder}<span class="name">${wrappable(name)}</span>${PLACES[full] ? `<small>${PLACES[full]}</small>` : ''}</div><ul>${treeHtml(inside, depth + 1, full)}</ul></li>`);
    }
    return rows.join('');
}

// Shows a file, and on a phone, where the file goes below the list, scrolls
// to it when it's chosen.
function selectFile(path, scroll) {
    const file = fileList.find((each) => each.path === path);
    if (!file) return;
    shownFile = path;
    let button;
    for (const each of $('file-tree').querySelectorAll('.file')) {
        if (each.dataset.path === path) {
            each.setAttribute('aria-current', 'true');
            button = each;
        } else {
            each.removeAttribute('aria-current');
        }
    }
    renderFile(file);
    if (scroll && matchMedia('(max-width: 860px)').matches) $('file-viewer').scrollIntoView({ block: 'start' });
    else if (scroll) button.scrollIntoView({ block: 'nearest' });
}

function renderFile(file) {
    const viewer = $('file-viewer');
    const item = file.download;
    const token = ++shown;
    shownText = null;
    let content;
    if (shownPicture) URL.revokeObjectURL(shownPicture);
    shownPicture = null;
    if (file.data && pictureType(file.path) !== 'application/octet-stream') {
        shownPicture = URL.createObjectURL(new Blob([file.data], { type: pictureType(file.path) }));
        content = section('What\'s in it', `<img class="file-picture" src="${shownPicture}" alt="${html(nameOf(file.path))}"><p class="file-note" hidden>Your browser can't show this kind of picture, which Windows can.</p>`);
    } else if (file.data) {
        const text = decode(file.data);
        shownText = text;
        content = text === null
            ? '<p class="file-note">It isn\'t text, so there\'s nothing to show.</p>'
            : section('What\'s in it', `${codeHtml(text)}${text.trim() ? '' : '<p class="file-note">Nothing but a line break: only that it\'s there counts.</p>'}`, `<button class="button" type="button" data-copy>${icon('copy')}<span>Copy</span></button>`);
    } else if (item.link) {
        content = '<p class="file-note">It\'s a program, so there\'s no text to show.</p>';
    } else {
        const components = COMPONENT_PACKAGES[item.name] ?? [];
        content = section('What it empties', `<ul class="components">${components.map((each) => (typeof each === 'string'
            ? `<li><code>${html(each)}</code></li>`
            : `<li><code>${html(each.name)}</code><span>32-bit</span></li>`)).join('')}</ul>`) +
            section('What\'s in it', '<div class="cabinet" id="cabinet"><p class="file-note">Downloading it from this website…</p></div>');
    }
    viewer.innerHTML = `<h2>${html(nameOf(file.path))}</h2><p class="file-about">${html(fileAbout(file))}</p><dl class="facts">${fileFacts(file).map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('')}</dl>${content}`;
    viewer.querySelector('.file-picture')?.addEventListener('error', (event) => {
        event.target.hidden = true;
        event.target.nextElementSibling.hidden = false;
    });
    viewer.scrollTop = 0;
    if (item && !item.link) showCabinet(item, token);
}

function section(title, body, button = '') {
    return `<section class="file-section"><div class="file-heading"><h3>${title}</h3>${button}</div>${body}</section>`;
}

// Where a file goes on the PC, where it comes from, and what runs it.
function fileFacts(file) {
    const item = file.download;
    const facts = [];
    if (item?.link) facts.push(['Version', 'The latest, when you download it']);
    if (file.size !== undefined) facts.push(['Size', exactSize(file.size)]);
    if (item?.sha256) facts.push(['SHA-256', `<code>${item.sha256}</code>`]);
    const place = file.path.replace(/^\$OEM\$\/\$\$\//, 'C:/Windows/').replace(/^\$OEM\$\/\$1\//, 'C:/');
    facts.push(['On the PC', place !== file.path
        ? `<code>${wrapPath(place.replaceAll('/', '\\'))}</code>`
        : 'Windows Setup reads it from the drive, and keeps a copy in <code>C:\\Windows\\Panther</code>.']);
    if (file.theme) {
        facts.push(['From', file.path.endsWith('.theme')
            ? `Your browser, which writes it with ${repository('site/setup.js')} from the one in the theme's package from the Microsoft Store`
            : 'The theme\'s package from the Microsoft Store']);
    } else if (item?.link) {
        facts.push(['From', link(item.link, item.link)]);
    } else if (item) {
        facts.push(['From', `This website, which builds it with ${repository('build/packages.mjs')}`]);
    } else if (file.repository) {
        facts.push(['From', `OpenWin's repository: ${repository(file.path)}`]);
    } else {
        facts.push(['From', `Your browser, which writes it for your choices with ${repository('site/setup.js')}`]);
    }
    const command = commands.find((each) => each.includes(`\\${nameOf(file.path)}"`));
    if (command) facts.push(['Command', `<code>${wrapPath(command)}</code>`]);
    else if (item && !item.link) facts.push(['Installed by', '<button class="link" type="button" data-file="$OEM$/$$/Setup/Scripts/RemovePkgs.cmd">RemovePkgs.cmd</button>']);
    return facts;
}

// What a file is for, for the choices made.
function fileAbout(file) {
    const browser = BROWSERS.find((item) => item.name === choices.browser);
    const item = file.download;
    const name = nameOf(file.path);
    // A browser's file in the default user's profile.
    const profile = BROWSERS.find((each) => each.settings && file.path.startsWith(each.settings));
    if (item?.link) return INSTALLERS[item.name] ?? `${item.name}'s installer.`;
    if (item) {
        const owner = SYSTEM_PACKAGES.find((each) => each.packages.includes(item.name));
        return `OpenWin's package that removes ${owner.name}, which RemovePkgs.cmd installs. It has an empty version of each of the components below, the parts Windows' packages are made of, higher than any Windows ships, so Windows removes the files and registry values of its own and keeps its packages as they are, which keeps Windows Update working. It leaves each language's components, which hold only the text in that language. This website builds it and signs it with a certificate made for each build.`;
    }
    if (profile && PROFILES[profile.name]?.[name] && file.path.includes('/User Data/')) return PROFILES[profile.name][name];
    if (file.theme) return themeAbout(file);
    switch (name) {
        case 'autounattend.xml':
            return `The answer file, which Windows Setup reads from the root of the ${target === 'vm' ? 'second CD/DVD drive' : 'USB drive'}. It has Setup copy the $OEM$ folder into Windows, not ask for a product key, and install on PCs without TPM 2.0, Secure Boot or 4 GB of RAM. As Windows starts for the first time, it runs OpenWin's scripts and installers, in order and without a window. Then Windows asks its own questions, without the screens for a Microsoft account and for privacy, whose optional settings stay off.`;
        case 'RemoveApps.cmd':
            return `Removes the ${choices.apps.length === 1 ? 'app' : `${choices.apps.length} apps`} you chose for everyone, with DISM. For each, it finds the full name of the app's package in the registry, which has its version, such as Microsoft.BingNews_4.11.6001.0_neutral_~_8wekyb3d8bbwe. Editions without some of them skip those.`;
        case 'RemoveEdge.cmd':
            return `Uninstalls Microsoft Edge, as you didn't choose it, with Edge's own uninstaller. It first changes the two registry values Edge checks before it lets itself be uninstalled. The uninstaller only removes Edge when the old Edge's folder, in C:\\Windows\\SystemApps, starts it, so the script makes that folder, with an empty MicrosoftEdge.exe and a copy of cmd.exe that starts the uninstaller, and deletes it afterwards.`;
        case 'RemovePkgs.cmd':
            return 'Installs OpenWin\'s packages, in Setup\\Packages, with DISM: each one removes something you chose by emptying its components. Windows accepts their signature once the registry has the test root key, even empty, which the script adds first.';
        case 'OpenWin.reg':
            return 'OpenWin\'s registry settings, which autounattend.xml imports with reg.exe, with the default user\'s registry loaded as HKEY_USERS\\Default: the HKEY_LOCAL_MACHINE keys are for the whole PC, and the HKEY_USERS\\Default keys are what every new user starts with. A comment over each names it, as this website does, such as your theme and options, ' +
                (archiveApp(choices) === SEVEN_ZIP.name ? 'the Start menu\'s pins and 7-Zip\'s file types.' : 'and the Start menu\'s pins.');
        case 'OEMDefaultAssociations.xml': {
            // The download has it only with an app to name: your default
            // browser, unless it's Edge, or 7-Zip.
            const sevenZip = archiveApp(choices) === SEVEN_ZIP.name;
            const apps = [
                ...(browser?.html ? [`${browser.title}, your default browser, for web pages and PDFs`] : []),
                ...(sevenZip ? ['7-Zip for archives and disk images'] : []),
            ];
            return [
                `The default apps every new user starts with, which Windows reads from here: ${and(apps)}.`,
                !browser ? 'You chose no browser, so no app opens web pages and PDFs until you install one.' : !browser.html ? 'Web pages and PDFs open in Microsoft Edge, as Windows has it.' : '',
                sevenZip ? '' : 'Archives and disk images open in Windows Explorer, as Windows has it.',
            ].filter(Boolean).join(' ');
        }
        case 'LayoutModification.json':
            return choices.start.length
                ? `The apps pinned to the Start menu for every new user, in place of Windows' own, in this order: ${and(choices.start.map((id) => pinInfo(id).name))}. OpenWin.reg's policy ConfigureStartPinsJSON points to it, and Windows pins them once, so that each user can change them.`
                : 'Leaves the Start menu without pinned apps for every new user, in place of Windows\' own. OpenWin.reg\'s policy ConfigureStartPinsJSON points to it, and Windows applies it once, so that each user can pin apps.';
        case 'LayoutModification.xml':
            return choices.pins.length
                ? `The apps pinned to the taskbar for every new user, in place of Windows' own, in this order: ${and(choices.pins.map((id) => pinInfo(id).name))}.`
                : 'Leaves the taskbar without pinned apps for every new user, in place of Windows\' own.';
        default:
            return 'A file from OpenWin\'s repository.';
    }
}

// What a theme you added's files are for.
function themeAbout(file) {
    const theme = file.theme;
    const count = theme.pictures.length;
    if (file.path.endsWith('.theme')) {
        return `${theme.name}, which you added: its theme file, which Settings lists with Windows' own themes for everyone, as it lists the themes in this folder. It has ${count === 1 ? 'its picture as the background' : `a slideshow of its ${count} pictures`}, its accent color and its ${theme.dark ? 'dark' : 'light'} mode, with Windows' own icons, mouse pointers and sounds. ` +
            (theme.chosen ? 'OpenWin.reg starts everyone with it, as you chose it.' : `Everyone starts with ${currentTheme().name}, which you chose, and can choose this one in Settings.`);
    }
    return count === 1
        ? `${theme.name}'s picture, its background, in a folder of its own, as Windows' own themes have theirs.`
        : `One of ${theme.name}'s ${count} pictures, which its slideshow shows in turn, in a folder of its own, as Windows' own themes have theirs.`;
}

// The files in a package, which this downloads and checks like the download,
// once.
function cabinet(item) {
    if (!cabinets.has(item.sha256)) {
        const files = fetchFile(item, () => {}).then(({ data }) => cabinetFiles(data));
        files.catch(() => cabinets.delete(item.sha256));
        cabinets.set(item.sha256, files);
    }
    return cabinets.get(item.sha256);
}

async function showCabinet(item, token) {
    let files;
    try {
        files = await cabinet(item);
    } catch (error) {
        if (token === shown) $('cabinet').innerHTML = `<p class="file-note error">${html(error instanceof TypeError ? `Couldn't download it. Check your connection and try again. (${error.message})` : error.message)}</p>`;
        return;
    }
    if (token !== shown) return;
    // Open: the package's manifest, update.mum, and its deployment's, which
    // lists the components, the third file as build/packages.mjs makes it.
    $('cabinet').innerHTML = `<p class="file-note">Your browser downloaded it and checked its size and SHA-256, as it does for the download. It's a cabinet with these ${files.length} files:</p>` +
        files.map((file, index) => {
            const text = file.name.endsWith('.cat') ? null : decode(file.data);
            const body = text === null
                ? '<p class="file-note">The catalog Windows checks the package against: the SHA-256 and SHA-1 hashes of the other files, signed with the build\'s certificate. It isn\'t text, so there\'s nothing to show.</p>'
                : codeHtml(text);
            return `<details${index === 0 || index === 2 ? ' open' : ''}><summary><span class="name">${wrappable(file.name)}</span><span class="size">${exactSize(file.data.length)}</span></summary>${body}</details>`;
        }).join('');
}

// The files in a cabinet like OpenWin's packages, which build/packages.mjs
// makes with them in one folder, not compressed: its header, the folder, the
// files' entries, and the data, in blocks of up to 32 KB.
function cabinetFiles(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const text = (start, end) => new TextDecoder().decode(bytes.subarray(start, end));
    if (text(0, 4) !== 'MSCF' || view.getUint16(26, true) !== 1 || view.getUint16(30, true) !== 0 || view.getUint16(42, true) !== 0) {
        throw new Error('It isn\'t a package like the ones this website builds.');
    }
    const blocks = [];
    let at = view.getUint32(36, true);
    for (let count = view.getUint16(40, true); count > 0; count--) {
        const length = view.getUint16(at + 4, true);
        blocks.push(bytes.subarray(at + 8, at + 8 + length));
        at += 8 + length;
    }
    const data = new Uint8Array(blocks.reduce((total, block) => total + block.length, 0));
    blocks.reduce((offset, block) => {
        data.set(block, offset);
        return offset + block.length;
    }, 0);
    const files = [];
    at = view.getUint32(16, true);
    for (let count = view.getUint16(28, true); count > 0; count--) {
        const length = view.getUint32(at, true);
        const offset = view.getUint32(at + 4, true);
        const end = bytes.indexOf(0, at + 16);
        files.push({ name: text(at + 16, end), data: data.subarray(offset, offset + length) });
        at = end + 1;
    }
    return files;
}

async function copyFile(button) {
    const label = button.querySelector('span');
    try {
        await navigator.clipboard.writeText(shownText);
        label.textContent = 'Copied';
        setTimeout(() => (label.textContent = 'Copy'), 2000);
    } catch {
        // Without the clipboard, selected for you to copy.
        getSelection().selectAllChildren($('file-viewer').querySelector('.code'));
    }
}

// Starting up --------------------------------------------------------------

for (const combo of document.querySelectorAll('.combo')) makeCombo(combo);
renderThemes();
renderBrowsers();
renderApps();
renderPackages();
renderPreferences();
renderTaskbar();
tooltips([[$('app-list'), APPS], [$('package-list'), SYSTEM_PACKAGES]]);
setApps(choices.apps);
setPackages(choices.packages);
updateBrowser();
updateSevenZip();
updateTheme();
updateTaskbar();

// The themes you added, which custom.js reads from your browser, then a
// preset link's from the Microsoft Store that it doesn't have. A link that
// starts everyone with a theme you added that it doesn't have opens with
// Windows' own default.
const themesLoaded = loadThemes().then((themes) => {
    added = themes;
    fromLink = fromLink.filter((id) => !added.some((theme) => theme.store === id));
    const waiting = fromLink.some((id) => choices.theme === CUSTOM + id);
    if (choices.theme.startsWith(CUSTOM) && !waiting && !added.some((theme) => theme.file === choices.theme)) choices.theme = DEFAULT_THEME;
    refreshThemes();
    if (fromLink.length) addFromLink();
});

$('download-button').addEventListener('click', download);
$('share-copy').addEventListener('click', copyLink);
$('preset-note').hidden = !preset;
$('targets').addEventListener('change', (event) => {
    target = event.target.value;
    updateTarget();
    status('');
});
// OpenWin.zip and autounattend.iso, on Home, go to the download with it
// chosen.
for (const link of $('home').querySelectorAll('a[data-target]')) {
    link.addEventListener('click', () => $('targets').querySelector(`input[value="${link.dataset.target}"]`).click());
}
updateTarget();
status('');

// What's inside, in a dialog over the page, with #files in the address, so
// that the browser's back button closes it and a link with it opens it. The
// list's arrow keys move from file to file, and the file shown has links to
// other files and a Copy button.
function openFiles(push) {
    if (!$('files').open) {
        renderFiles();
        $('files').showModal();
    }
    if (push && location.hash !== '#files') {
        history.pushState({ files: true, depth: depth + 1 }, '', '#files');
        address = location.href;
        depth++;
        $('back').disabled = false;
    }
}

$('files-open').addEventListener('click', () => openFiles(true));
$('files-done').addEventListener('click', () => $('files').close());
// A click beside it, on the dimmed page, closes it too.
$('files').addEventListener('click', (event) => {
    if (event.target === $('files')) $('files').close();
});
$('files').addEventListener('close', () => {
    if (location.hash !== '#files') return;
    if (history.state?.files) history.back();
    else {
        history.replaceState(history.state, '', `${location.pathname}${location.search}#download`);
        address = location.href;
    }
});
$('file-tree').addEventListener('click', (event) => {
    const button = event.target.closest('.file');
    if (button) selectFile(button.dataset.path, true);
});
$('file-tree').addEventListener('keydown', (event) => {
    const buttons = [...$('file-tree').querySelectorAll('.file')];
    const index = buttons.indexOf(document.activeElement);
    const next = buttons[{ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 }[event.key]];
    if (index < 0 || !next) return;
    event.preventDefault();
    next.focus();
    selectFile(next.dataset.path, false);
});
$('file-viewer').addEventListener('click', (event) => {
    const copy = event.target.closest('[data-copy]');
    if (copy) copyFile(copy);
    const other = event.target.closest('[data-file]');
    if (other) {
        selectFile(other.dataset.file, true);
        $('file-tree').querySelector('[aria-current]')?.focus({ preventScroll: true });
    }
});
// Find an app or setting ------------------------------------------------------

// The box at the top of the navigation finds what you type in it, as
// Settings' box finds a setting: a page, or a theme, browser, app, system
// package or setting on one, which it goes to and lights up, as it is.
let findable = null;
let found = [];
let active = -1;
// What was found, to show once its page opens.
let revealing = null;

function findables() {
    const input = (list, value) => $(list).querySelector(`input[value="${CSS.escape(value)}"]`);
    // Each page, by its link in the navigation, and where it is: for one in
    // a menu, as Themes is in Personalization, the menu.
    const pages = [...document.querySelectorAll('.nav-list .nav-item[href^="#"]')].map((link) => ({ name: link.textContent.trim(), page: link.hash.slice(1), where: link.closest('.nav-group')?.querySelector('.nav-parent').textContent.trim() ?? 'Page' }));
    const where = (page) => pages.find((each) => each.page === page).name;
    const on = (page, list, items) => items.map(([name, value]) => ({ name, page, where: where(page), element: input(list, value) }));
    return [
        ...pages,
        ...on('theme', 'themes', [...added, ...SHOWN_THEMES].map((theme) => [theme.name, theme.file])),
        ...TASKBAR.map((setting) => ({ name: setting.title, page: 'taskbar', where: where('taskbar'), element: document.querySelector(`[data-setting="${setting.id}"]`) })),
        // The apps pinned to each, by its Pin apps.
        { name: 'Pinned apps on the taskbar', page: 'taskbar', where: where('taskbar'), element: $('taskbar-pin-add') },
        { name: 'Pinned apps in Start', page: 'start', where: where('start'), element: $('start-pin-add') },
        { name: 'Default browser', page: 'browser', where: where('browser'), element: $('combo-DefaultBrowser') },
        ...on('browser', 'browsers', BROWSERS.map((browser) => [browser.title, browser.name])),
        { name: 'Install 7-Zip', page: '7-zip', where: where('7-zip'), element: $('seven-zip') },
        { name: 'Default app for archives', page: '7-zip', where: where('7-zip'), element: $('combo-DefaultArchives') },
        ...on('apps', 'app-list', APPS.map((app) => [app.name, app.id])),
        ...on('packages', 'package-list', SYSTEM_PACKAGES.map((item) => [item.name, item.id])),
        ...on('options', 'option-list', PREFERENCES.map((setting) => [setting.title, setting.id])),
        { name: 'How to install it', page: 'download', where: where('download'), element: $('install') },
    ];
}

// What has every word typed in its name: first what starts with them, then
// what has a word that does, pages first, up to 8.
function search(query) {
    findable ??= findables();
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (name) => (name.startsWith(words.join(' ')) ? 0 : name.split(/[^a-z0-9]+/).some((word) => word.startsWith(words[0])) ? 1 : 2);
    return findable
        .map((item, index) => ({ item, index, name: item.name.toLowerCase() }))
        .filter(({ name }) => words.every((word) => name.includes(word)))
        .sort((a, b) => rank(a.name) - rank(b.name) || a.index - b.index)
        .slice(0, 8)
        .map(({ item }) => item);
}

function showFound() {
    const query = $('find').value.trim();
    found = query ? search(query) : [];
    active = -1;
    $('find-results').innerHTML = found.length
        ? found.map((item, index) => `<li class="suggestion" id="found-${index}" role="option" aria-selected="false">${icon(navIcon(item.page))}<span class="card-text"><span>${html(item.name)}</span><small>${html(item.where)}</small></span></li>`).join('')
        : '<li class="none" role="option" aria-disabled="true">No results</li>';
    $('find-results').hidden = !query;
    $('find').setAttribute('aria-expanded', String(Boolean(query)));
    $('find').removeAttribute('aria-activedescendant');
}

// A page's icon, as the navigation has it, or for one in a menu, as Themes
// is in Personalization, the menu's.
function navIcon(page) {
    const link = document.querySelector(`.nav-item[href="#${page}"]`);
    const use = link.querySelector('use') ?? link.closest('.nav-group').querySelector('.nav-parent use');
    return use.getAttribute('href').slice('#i-'.length);
}

function closeFound() {
    $('find-results').hidden = true;
    $('find').setAttribute('aria-expanded', 'false');
    $('find').removeAttribute('aria-activedescendant');
    active = -1;
}

function activate(index) {
    const options = [...$('find-results').querySelectorAll('.suggestion')];
    options.forEach((option, each) => option.setAttribute('aria-selected', String(each === index)));
    active = index;
    $('find').setAttribute('aria-activedescendant', options[index].id);
    options[index].scrollIntoView({ block: 'nearest' });
}

function choose(item) {
    $('find').value = '';
    closeFound();
    if (item.element) reveal(item.element);
    else if (item.page === page) {
        openPane(false);
        window.scrollTo({ top: 0, behavior: 'instant' });
    } else {
        location.hash = item.page;
    }
}

// Goes to what was found, on its page, opening its page first, and shows it
// even if the search for apps hides it, or its theme's expander is closed.
function reveal(element) {
    if (element.closest('li')?.hidden) {
        $('search').value = '';
        $('search').dispatchEvent(new Event('input'));
    }
    const details = element.closest('details');
    if (details) details.open = true;
    const where = element.closest('[data-page]').dataset.page;
    if (where === page) {
        openPane(false);
        show(element);
    } else {
        revealing = element;
        location.hash = where;
    }
}

// It has the focus, or its card does if it's grayed out, and its card lights
// up for a moment.
let lit = null;
function show(element) {
    const card = element.closest('.check, .choice-card, .settings-card, .theme-tile, .taskbar-setting') ?? element;
    card.scrollIntoView({ block: 'center', behavior: 'instant' });
    const off = element.disabled || element.getAttribute('aria-disabled') === 'true';
    if (off) card.tabIndex = -1;
    // The taskbar's position, by the one chosen.
    const target = element.matches('fieldset') ? element.querySelector('input:checked') ?? element.querySelector('input') : element;
    (off ? card : target).focus({ preventScroll: true });
    lit?.classList.remove('found');
    clearTimeout(show.timer);
    lit = card;
    card.classList.add('found');
    show.timer = setTimeout(() => card.classList.remove('found'), 2000);
}
$('find').addEventListener('input', showFound);
$('find').addEventListener('focus', () => {
    if ($('find').value.trim()) showFound();
});
$('find').addEventListener('blur', closeFound);
$('find').addEventListener('keydown', (event) => {
    const open = !$('find-results').hidden;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!open) showFound();
        if (!found.length) return;
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        activate(active < 0 ? (step > 0 ? 0 : found.length - 1) : (active + step + found.length) % found.length);
    } else if (event.key === 'Enter') {
        if (!open) showFound();
        if (!found.length) return;
        event.preventDefault();
        choose(found[Math.max(active, 0)]);
    } else if (event.key === 'Escape' && (open || $('find').value)) {
        // It closes the list, then empties the box, before it closes the
        // navigation.
        event.stopPropagation();
        event.preventDefault();
        if (open) closeFound();
        else $('find').value = '';
    }
});
// The box keeps the focus as a result is clicked.
$('find-results').addEventListener('pointerdown', (event) => event.preventDefault());
$('find-results').addEventListener('click', (event) => {
    const option = event.target.closest('.suggestion');
    if (option) choose(found[Number(option.id.slice('found-'.length))]);
});

// The pages ---------------------------------------------------------------------

// The website's pages, each with its address, so that the browser's back
// button, and the title bar's, go back to the one before: Home, with what
// OpenWin is; a page for each choice, with the theme, Start and the taskbar
// on pages of their own under Personalization, and the apps and system
// packages under Remove; and the download, with how to install it, which a
// preset link opens. #files opens what's inside over the download.
const TITLES = {
    home: 'OpenWin',
    theme: 'Themes - OpenWin',
    start: 'Start - OpenWin',
    taskbar: 'Taskbar - OpenWin',
    browser: 'Browser - OpenWin',
    '7-zip': '7-Zip - OpenWin',
    apps: 'Apps - OpenWin',
    packages: 'System packages - OpenWin',
    options: 'Options - OpenWin',
    download: 'Download - OpenWin',
};
let page = null;
// How many of the website's pages back the browser can go, which the title
// bar's Back button can, kept with each of them in the browser's history.
let depth = history.state?.depth ?? 0;
history.scrollRestoration = 'manual';

// A page's title, which stays at the top and wraps on a narrow page, is as
// tall as it is (style.css's --header), for what a link goes to to show
// below it.
const titles = new ResizeObserver(() => {
    const header = document.querySelector('.page:not([hidden]) > .page-header');
    if (header) document.documentElement.style.setProperty('--header', `${header.offsetHeight}px`);
});
for (const header of document.querySelectorAll('.page-header')) titles.observe(header);

function route(event) {
    // A page gone to by a link, rather than back or forward, is one more, and
    // the first is none.
    if (history.state?.depth === undefined) history.replaceState({ ...history.state, depth: event ? depth + 1 : 0 }, '');
    depth = history.state?.depth ?? 0;
    $('back').disabled = depth === 0;
    // Options was Settings, at #settings, which old links still go to.
    if (location.hash === '#settings') history.replaceState(history.state, '', '#options');
    const id = location.hash.slice(1);
    const target = id ? document.getElementById(id) : null;
    const next = id === 'files' ? 'download' : target?.closest('[data-page]')?.dataset.page ?? (!id && preset ? 'download' : 'home');
    const changed = next !== page;
    const first = page === null;
    page = next;
    for (const element of document.querySelectorAll('[data-page]')) {
        element.hidden = element.dataset.page !== page;
        // One that was opened at what a link went to slides in again.
        if (element.hidden) element.style.animation = '';
    }
    $('skip').href = `#${page}`;
    // The page's link is lit in the navigation, and a menu it's in, as
    // Themes is in Personalization, opens to show it, once for each time
    // it's gone to, so that you can close it again.
    for (const link of document.querySelectorAll('.nav-item[href^="#"]')) {
        if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    const group = document.querySelector(`.nav-item[href="#${page}"]`)?.closest('.nav-group');
    if (group && changed) openGroup(group, true);
    document.title = TITLES[page];
    if (id === 'files') openFiles(false);
    else if ($('files').open) $('files').close();
    openPane(false);
    // What was found to show, on its page, or another page at its top, or at
    // what it's linked to.
    const shown = revealing?.closest('[data-page]').dataset.page === page ? revealing : null;
    revealing = null;
    if (shown) {
        show(shown);
    } else if (changed) {
        if (target && !target.matches('[data-page]') && id !== 'files') {
            // Where it is once the page has slid in from a little lower, as
            // it does after. The first page doesn't, as the browser goes to
            // it too while the website loads.
            const section = target.closest('[data-page]');
            section.style.animation = 'none';
            target.scrollIntoView({ behavior: 'instant' });
            if (!first) section.style.animation = '';
        } else {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        if (!first) {
            const heading = document.querySelector(`[data-page="${page}"] h1`);
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
        }
    }
    // The address gone back to has the link from when it was left.
    updateLink();
}

$('back').addEventListener('click', () => history.back());

// The navigation is always there on a wide window, as in Settings. On a
// narrower one, the title bar's button opens it over the page, until you
// choose a page or click beside it.
const wide = matchMedia('(min-width: 1008px)');

function openPane(open) {
    open &&= !wide.matches;
    document.body.classList.toggle('pane-open', open);
    $('pane-backdrop').hidden = !open;
    $('pane-toggle').setAttribute('aria-expanded', String(open));
}

$('pane-toggle').addEventListener('click', () => openPane(!document.body.classList.contains('pane-open')));

$('pane-backdrop').addEventListener('click', () => openPane(false));
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('pane-open')) openPane(false);
});
wide.addEventListener('change', () => openPane(false));

// Personalization and Remove, menus in the navigation, as WinUI's
// NavigationView has pages under others: each one's button opens and closes
// its pages under it, and while it's closed, it's lit for one of them that's
// open, as NavigationView's are.
function openGroup(group, open) {
    const button = group.querySelector('.nav-parent');
    button.setAttribute('aria-expanded', String(open));
    $(button.getAttribute('aria-controls')).hidden = !open;
}

for (const button of document.querySelectorAll('.nav-parent')) {
    button.addEventListener('click', () => openGroup(button.closest('.nav-group'), button.getAttribute('aria-expanded') !== 'true'));
}

// A link, or going back or forward to an address that's only another page,
// fires popstate and then hashchange, once the browser has gone to the page,
// which route() waits for. To an address with other choices in it, as they
// were when it was left, it fires only popstate.
const withoutHash = (url) => url.replace(/#.*$/, '');
window.addEventListener('popstate', (event) => {
    if (withoutHash(location.href) !== withoutHash(address) || location.href === address) route(event);
});
window.addEventListener('hashchange', route);
route();
// The page is shown, so what start.js showed until now goes.
$('start-page')?.remove();

// The download count, on Home, as the website has it.
fetch('count').then((response) => (response.ok ? response.json() : null)).then((count) => {
    if (Number.isInteger(count?.downloads)) showDownloads(count.downloads);
}).catch(() => {
    // Not shown.
});
