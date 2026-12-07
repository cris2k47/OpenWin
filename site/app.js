// OpenWin's pages: the theme, browser, apps, system packages and settings,
// and the download, which this puts together in your browser from oem.json,
// which build/build.mjs makes, the installers and the files setup.js writes,
// and every file in it, with what's in it.
import { APPS, BROWSERS, COMPONENT_PACKAGES, PREFERENCES, SYSTEM_PACKAGES, THEMES, createSetup, presetChoices, presetQuery } from './setup.js';
import { iso } from './iso.js';
import { crc32, zip } from './zip.js';

const PAGES = ['welcome', 'theme', 'browser', 'apps', 'packages', 'settings', 'download', 'files'];
// The choices the website starts with, or a preset link's.
const { choices, preset } = presetChoices(location.search);
// Whether this browser's downloads count (see worker.js): not from when
// openwin.dev/?count=no is opened in it, as when testing, until
// openwin.dev/?count=yes is. While they don't, the address has count=no
// (see updateLink).
const counted = (() => {
    const asked = new URLSearchParams(location.search).get('count');
    try {
        if (asked === 'no') localStorage.setItem('openwin-count', 'no');
        if (asked === 'yes') localStorage.removeItem('openwin-count');
        return localStorage.getItem('openwin-count') !== 'no';
    } catch {
        return asked !== 'no';
    }
})();
const oem = fetch('oem.json').then((response) => {
    if (!response.ok) throw new Error(`oem.json: ${response.status}`);
    return response.json();
});
oem.catch(() => {});

const $ = (id) => document.getElementById(id);
const html = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The colors of the theme chosen ----------------------------------------------

// The shades of an accent color that Windows uses, as Windows makes them from
// the accent color: lighter in dark mode, darker in light mode. Windows' own
// blue has its own.
function accentShades(accent) {
    if (accent.toUpperCase() === '#0078D4') {
        return { light2: '#4CC2FF', light3: '#99EBFF', dark1: '#0067C0', dark2: '#003E92', dark3: '#001A68' };
    }
    // From sRGB to OKLab, through the eye's long, medium and short cones.
    const [red, green, blue] = [1, 3, 5].map((i) => {
        const value = parseInt(accent.slice(i, i + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
    const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
    const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
    const lightness = 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short;
    const greenRed = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short;
    const blueYellow = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short;
    // Back to linear sRGB, at another lightness and with a part of its color.
    const toLinear = (target, part) => {
        const l = (target + (0.3963377774 * greenRed + 0.2158037573 * blueYellow) * part) ** 3;
        const m = (target - (0.1055613458 * greenRed + 0.0638541728 * blueYellow) * part) ** 3;
        const s = (target - (0.0894841775 * greenRed + 1.291485548 * blueYellow) * part) ** 3;
        return [
            4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ];
    };
    const fits = (linear) => linear.every((value) => value >= 0 && value <= 1);
    // How much lighter or darker each shade of Windows' blue is, and how much
    // of its color it keeps.
    const steps = { light2: [0.205, 0.81], light3: [0.326, 0.5], dark1: [-0.053, 0.96], dark2: [-0.181, 0.9], dark3: [-0.299, 0.83] };
    const shades = {};
    for (const [name, [change, keep]] of Object.entries(steps)) {
        const target = Math.max(0.05, Math.min(0.99, lightness + change));
        let part = keep;
        // Less of its color, as little less as it takes for a screen to show it.
        if (!fits(toLinear(target, part))) {
            let low = 0;
            let high = part;
            for (let i = 0; i < 24; i++) {
                const middle = (low + high) / 2;
                if (fits(toLinear(target, middle))) low = middle;
                else high = middle;
            }
            part = low;
        }
        shades[name] = '#' + toLinear(target, part).map((value) => {
            value = Math.max(0, Math.min(1, value));
            value = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
            return Math.round(255 * value).toString(16).padStart(2, '0').toUpperCase();
        }).join('');
    }
    return shades;
}

// Black or white, for text on a color: the one Windows puts on its accent
// color in that mode, black on dark and white on light, unless it would be
// hard to read there.
function textOn(color, dark) {
    let luminance = 0;
    for (const [i, weight] of [[1, 0.2126], [3, 0.7152], [5, 0.0722]]) {
        const value = parseInt(color.slice(i, i + 2), 16) / 255;
        luminance += weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    }
    // The contrast of each, as WCAG measures it, of which 3 is enough for a button.
    const white = 1.05 / (luminance + 0.05);
    const black = (luminance + 0.05) / 0.05;
    const useBlack = dark ? black >= 3 || black >= white : white < 3 && black > white;
    return useBlack ? '#000000' : '#FFFFFF';
}

const checkMark = (color) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path d='M3.5 8.5l3 3 6-7' fill='none' stroke='${color}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/></svg>`)}")`;

// Gives the pages the look of a theme: its light or dark mode and the shades
// of its accent color for that mode.
function applyTheme(theme) {
    const root = document.documentElement;
    root.classList.toggle('light', !theme.dark);
    const shades = accentShades(theme.accent);
    const [fill, text, hover, pressed] = theme.dark
        ? [shades.light2, shades.light3, shades.light3, shades.light2]
        : [shades.dark1, shades.dark2, shades.dark3, shades.dark1];
    const onAccent = textOn(fill, theme.dark);
    const set = (name, value) => root.style.setProperty(name, value);
    set('--accent', fill);
    set('--accent-hover', fill + 'E6');
    set('--accent-pressed', fill + 'CC');
    set('--accent-text', text);
    set('--accent-text-hover', hover);
    set('--accent-text-pressed', pressed);
    set('--text-on-accent', onAccent);
    set('--text-on-accent-pressed', onAccent === '#000000' ? 'rgb(0 0 0 / 50%)' : 'rgb(255 255 255 / 70%)');
    set('--check-mark', checkMark(onAccent));
    set('--theme-accent', theme.accent);
    document.querySelector('meta[name="theme-color"]').content = theme.dark ? '#0e141b' : '#d4e2ec';
}

// A theme's background, the picture Windows shows for it, with a window on it
// in the theme's mode, with a bar or a button in its accent color, and lines
// of text in the big preview.
function wallpaper(element, theme, lines) {
    element.style.backgroundImage = `url("images/themes/${theme.file.replace(/\.theme$/, '')}.webp")`;
    element.innerHTML = `<div class="window${theme.dark ? ' dark' : ''}">${lines ? '<div class="line"></div>'.repeat(4) : ''}<div class="bar" style="background:${theme.accent}"></div></div>`;
}

// The pages ----------------------------------------------------------------

function renderThemes() {
    const list = $('themes');
    for (const theme of THEMES) {
        const label = document.createElement('label');
        label.className = 'theme';
        label.title = theme.name;
        label.innerHTML = `<input type="radio" name="theme" value="${theme.file}" aria-label="${html(theme.name)}"><span class="thumbnail"><span class="wallpaper"></span></span>`;
        wallpaper(label.querySelector('.wallpaper'), theme, false);
        list.append(label);
    }
    list.addEventListener('change', (event) => {
        choices.theme = event.target.value;
        updateTheme();
    });
}

function updateTheme() {
    const theme = THEMES.find((item) => item.file === choices.theme);
    for (const input of $('themes').querySelectorAll('input')) input.checked = input.value === theme.file;
    wallpaper($('theme-preview'), theme, true);
    $('theme-name').textContent = theme.name;
    $('theme-mode').innerHTML = theme.dark
        ? '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true"><path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1Z"/></svg> Dark mode'
        : '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3"/></svg> Light mode';
    applyTheme(theme);
    updateLink();
}

function renderBrowsers() {
    const list = $('browsers');
    for (const browser of BROWSERS) {
        const label = document.createElement('label');
        label.className = 'browser';
        label.innerHTML = `
            <input type="radio" name="browser" value="${browser.name}">
            <span class="tile"><img src="images/${browser.name.toLowerCase()}.png" alt=""></span>
            <span><strong>${html(browser.title)}</strong><small>${html(browser.description)}</small></span>`;
        list.append(label);
    }
    list.addEventListener('change', (event) => {
        choices.browser = event.target.value;
        updateBrowser();
    });
}

function updateBrowser() {
    for (const input of $('browsers').querySelectorAll('input')) input.checked = input.value === choices.browser;
    // Edge's own app goes with Edge: removed by its uninstaller with another
    // browser, and kept with Edge.
    for (const input of $('app-list').querySelectorAll('input:disabled')) {
        const app = APPS.find((item) => item.id === input.value);
        input.checked = app.browser !== choices.browser;
        input.closest('.check').querySelector('.browser-note').textContent = note(app);
    }
    updateAppCount();
}

// What to know about an app that isn't like the others: Edge's own app, which
// goes with the browser chosen.
function note(app) {
    if (app.browser) {
        const chosen = BROWSERS.find((browser) => browser.name === choices.browser);
        return 'Edge\'s own app: it opens Edge from its notifications and runs the web apps installed from Edge. ' + (app.browser === choices.browser
            ? 'It stays with Edge, your browser.'
            : `It's removed with Edge, which is uninstalled because you chose ${chosen.title}. Choose Microsoft Edge as your browser to keep it.`);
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
        list.addEventListener('pointerover', (event) => {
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

function renderApps() {
    const list = $('app-list');
    const apps = [...APPS].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    for (const app of apps) {
        const item = document.createElement('li');
        item.dataset.name = app.name.toLowerCase();
        item.innerHTML = `<label class="check">
            <input type="checkbox" value="${app.id}"${app.browser ? ' disabled' : ''}><span class="name">${html(app.name)}</span>${app.browser ? '<span class="sr-only browser-note"></span>' : ''}</label>`;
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

function setApps(ids) {
    choices.apps = ids;
    for (const input of $('app-list').querySelectorAll('input:not(:disabled)')) input.checked = ids.includes(input.value);
    updateAppCount();
}

function appCount() {
    return choices.apps.length + (choices.browser === 'Edge' ? 0 : 1);
}

function updateAppCount() {
    const count = appCount();
    $('app-count').textContent = count === 1 ? '1 app to remove' : `${count} apps to remove`;
    updateLink();
}

// The system packages, on a page of their own, as they aren't apps: checked
// like the apps, in the same kind of list.
function renderPackages() {
    const list = $('package-list');
    const items = [...SYSTEM_PACKAGES].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    for (const item of items) {
        const row = document.createElement('li');
        row.innerHTML = `<label class="check"><input type="checkbox" value="${item.id}"><span class="name">${html(item.name)}</span></label>`;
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

function renderPreferences() {
    const list = $('preferences');
    list.style.setProperty('--rows', Math.ceil(PREFERENCES.length / 2));
    for (const setting of PREFERENCES) {
        const label = document.createElement('label');
        label.className = 'setting';
        label.innerHTML = `
            <span><span class="label">${html(setting.title)}</span><small>${html(setting.description)}</small></span>
            <span class="toggle"><span class="state" aria-hidden="true"></span><input type="checkbox" role="switch" value="${setting.id}"></span>`;
        const input = label.querySelector('input');
        input.checked = choices.preferences[setting.id];
        label.querySelector('.state').textContent = input.checked ? 'On' : 'Off';
        input.addEventListener('change', () => {
            choices.preferences[setting.id] = input.checked;
            label.querySelector('.state').textContent = input.checked ? 'On' : 'Off';
            updateLink();
        });
        list.append(label);
    }
}

function renderSummary() {
    const theme = THEMES.find((item) => item.file === choices.theme);
    const browser = BROWSERS.find((item) => item.name === choices.browser);
    const on = PREFERENCES.filter((setting) => choices.preferences[setting.id]).length;
    const count = appCount();
    const packages = choices.packages.length;
    const rows = [
        ['Theme', theme.name, 'theme'],
        ['Browser', browser.installer ? `${browser.title}, the latest version` : `${browser.title}, which comes with Windows`, 'browser'],
        ['Apps', `${count} to remove`, 'apps'],
        ['System packages', `${packages} to remove`, 'packages'],
        ['Settings', `${on} of ${PREFERENCES.length} preferences on`, 'settings'],
        ['Also installs', '7-Zip, the latest version', null],
    ];
    $('summary').innerHTML = rows.map(([name, value, page]) => `<dt>${name}</dt><dd>${html(value)}</dd><dd>${page ? `<button class="link" type="button" data-page="${page}">Change</button>` : ''}</dd>`).join('');
}

// The address always has the link to your choices, a preset link: reloading
// the page keeps them, and the download page offers it to copy, to share them
// or keep them, once they aren't the website's own, when it would only be the
// website's address. While this browser's downloads don't count, the address
// also has count=no, which shows it and lets you bookmark it, but the link to
// share doesn't, so as not to keep others' downloads out of the count too.
function updateLink() {
    const query = presetQuery(choices);
    const link = `${location.origin}${location.pathname}${query ? `?${query}` : ''}`;
    const address = counted ? link : `${link}${query ? '&' : '?'}count=no`;
    history.replaceState(history.state, '', address + location.hash);
    $('share-link').value = link;
    $('share-box').hidden = !query;
}

async function copyLink() {
    const button = $('share-copy');
    try {
        await navigator.clipboard.writeText($('share-link').value);
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy'), 2000);
    } catch {
        // Without the clipboard, selected for you to copy.
        $('share-link').select();
    }
}

// Moving between pages, each with its address, so the browser's back button
// works too.
let current;

function show(id) {
    if (!PAGES.includes(id)) id = PAGES[0];
    current = id;
    for (const page of document.querySelectorAll('.page')) page.classList.toggle('shown', page.id === id);
    $('back').hidden = id === PAGES[0];
    // A page opened from the download page's Change goes back to it with
    // Done, rather than on to the next page.
    const next = $(id).querySelector('.next');
    if (next) {
        next.dataset.label ??= next.textContent;
        next.textContent = history.state?.returnTo ? 'Done' : next.dataset.label;
    }
    if (id === 'download') renderSummary();
    if (id === 'files') renderFiles();
    document.title = id === PAGES[0] ? 'OpenWin' : `${document.getElementById(id).querySelector('h1').textContent} - OpenWin`;
    window.scrollTo(0, 0);
}

function go(id, returnTo = null) {
    history.pushState({ openwin: true, returnTo }, '', `#${id}`);
    show(id);
    const title = $(id).querySelector('h1');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
}

// The download -------------------------------------------------------------

// What to download: OpenWin.zip for a USB drive, or autounattend.iso for a
// virtual machine, made from the same files, which stay in memory once
// downloaded until a choice changes.
const TARGETS = {
    usb: { name: 'OpenWin.zip', make: zip },
    vm: { name: 'autounattend.iso', make: iso },
};
let target = 'usb';
let gathered;

function updateTarget() {
    for (const input of $('targets').querySelectorAll('input')) input.checked = input.value === target;
    $('steps-usb').hidden = target !== 'usb';
    $('steps-vm').hidden = target !== 'vm';
    $('download-button').textContent = `Download ${TARGETS[target].name}`;
    $('files-title').textContent = `What's inside ${TARGETS[target].name}`;
}

function status(text, error = false) {
    $('download-text').textContent = text;
    $('download-status').classList.toggle('error', error);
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
    const setup = createSetup(choices, await oem);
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

// How many downloads there have been, which the first page shows from the
// first one: as many as the website counted when the page opened, and this
// browser's first, if it's made since on the page.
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
        const key = JSON.stringify(choices);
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
        status(`${name} is ready (${megabytes(blob.size)}). Follow the steps above.`);
        // For the website to count downloads, by file and browser, and
        // nothing else (see worker.js): this browser's first, unless its
        // downloads don't count. The first page shows the total.
        if (counted && firstDownload()) {
            try {
                navigator.sendBeacon(`count?${new URLSearchParams({ file: name, browser: choices.browser })}`);
                if (downloads !== null) showDownloads(downloads + 1);
            } catch {
                // Not counted.
            }
        }
    } catch (error) {
        progress(null);
        status(error.message.startsWith('oem.json') || error instanceof TypeError
            ? `Couldn't reach OpenWin's files. Check your connection and try again. (${error.message})`
            : error.message, true);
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
const ICONS = {
    folder: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#e8a52a" d="M1 3.5C1 2.7 1.7 2 2.5 2h3.4l1.6 1.6h6c.8 0 1.5.7 1.5 1.5v7.4c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5z"/><path fill="#ffc83d" d="M1 5.8h14v6.7c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5z"/></svg>',
    file: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h5.8l3.2 3.2v9.8h-9zM9.3 1.5v3.2h3.2"/></svg>',
    package: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5l6 3v7l-6 3-6-3v-7zM2 4.5l6 3 6-3M8 7.5v7"/></svg>',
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

// Text in UTF-8, as every file of the download that isn't a program or a
// package is, or null.
function decode(bytes) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return null;
    }
}

async function renderFiles() {
    let data;
    let setup;
    try {
        data = await oem;
        setup = createSetup(choices, data);
    } catch (error) {
        $('file-tree').innerHTML = '';
        $('file-count').textContent = '';
        $('file-viewer').innerHTML = `<p class="file-note error">${html(error.message.startsWith('oem.json') || error instanceof TypeError
            ? `Couldn't reach OpenWin's files. Check your connection and try again. (${error.message})`
            : error.message)}</p>`;
        return;
    }
    // Which files come from the repository's $OEM$ folder as they are:
    // setup.js writes the rest.
    fileList = [
        ...setup.files.map((file) => ({ path: file.path, size: file.data.length, data: file.data, repository: data.files[file.path] !== undefined })),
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
    if (scroll && matchMedia('(max-width: 900px)').matches) $('file-viewer').scrollIntoView({ block: 'start' });
    else if (scroll) button.scrollIntoView({ block: 'nearest' });
}

function renderFile(file) {
    const viewer = $('file-viewer');
    const item = file.download;
    const token = ++shown;
    shownText = null;
    let content;
    if (file.data) {
        const text = decode(file.data);
        shownText = text;
        content = text === null
            ? '<p class="file-note">It isn\'t text, so there\'s nothing to show.</p>'
            : section('What\'s in it', `${codeHtml(text)}${text.trim() ? '' : '<p class="file-note">Nothing but a line break: only that it\'s there counts.</p>'}`, '<button class="button" type="button" data-copy>Copy</button>');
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
    if (item?.link) {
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
    if (item?.link) return INSTALLERS[item.name] ?? `${item.name}'s installer.`;
    if (item) {
        const owner = SYSTEM_PACKAGES.find((each) => each.packages.includes(item.name));
        return `OpenWin's package that removes ${owner.name}, which RemovePkgs.cmd installs. It has an empty version of each of the components below, the parts Windows' packages are made of, higher than any Windows ships, so Windows removes the files and registry values of its own and keeps its packages as they are, which keeps Windows Update working. It leaves each language's components, which hold only the text in that language. This website builds it and signs it with a certificate made for each build.`;
    }
    if (PROFILES[browser.name]?.[name] && file.path.includes('/User Data/')) return PROFILES[browser.name][name];
    switch (name) {
        case 'autounattend.xml':
            return `The answer file, which Windows Setup reads from the root of the ${target === 'vm' ? 'second CD/DVD drive' : 'USB drive'}. It has Setup copy the $OEM$ folder into Windows, not ask for a product key, and install on PCs without TPM 2.0, Secure Boot or 4 GB of RAM. As Windows starts for the first time, it runs OpenWin's scripts and installers, in order and without a window. Then Windows asks its own questions, without the screens for a Microsoft account and for privacy, whose optional settings stay off.`;
        case 'RemoveApps.cmd':
            return `Removes the ${choices.apps.length === 1 ? 'app' : `${choices.apps.length} apps`} you chose for everyone, with DISM. For each, it finds the full name of the app's package in the registry, which has its version, such as Microsoft.BingNews_4.11.6001.0_neutral_~_8wekyb3d8bbwe. Editions without some of them skip those.`;
        case 'RemoveEdge.cmd':
            return `Uninstalls Microsoft Edge, as you chose ${browser.title}, with Edge's own uninstaller. It first changes the two registry values Edge checks before it lets itself be uninstalled. The uninstaller only removes Edge when the old Edge's folder, in C:\\Windows\\SystemApps, starts it, so the script makes that folder, with an empty MicrosoftEdge.exe and a copy of cmd.exe that starts the uninstaller, and deletes it afterwards.`;
        case 'RemoveSecHealthUI.cmd':
            return 'Removes Windows Security\'s app for every user, as you chose to remove Microsoft Defender, without which it has nothing to show. Windows marks the app as one that can\'t be removed, so DISM can\'t remove it, and the script uses PowerShell\'s Remove-AppxPackage instead, which also keeps Windows from installing it for new users. It reports an error even so, as Windows keeps the app\'s files for its own account.';
        case 'RemovePkgs.cmd':
            return 'Installs OpenWin\'s packages, in Setup\\Packages, with DISM: each one removes something you chose by emptying its components. Windows accepts their signature once the registry has the test root key, even empty, which the script adds first.';
        case 'OpenWin.reg':
            return 'OpenWin\'s registry settings, which autounattend.xml imports with reg.exe, with the default user\'s registry loaded as HKEY_USERS\\Default: the HKEY_LOCAL_MACHINE keys are for the whole PC, and the HKEY_USERS\\Default keys are what every new user starts with. A comment on each says what it does, such as setting your theme and settings, the Start menu\'s pins and 7-Zip\'s file types.';
        case 'OEMDefaultAssociations.xml':
            return browser.command
                ? `The default apps every new user starts with, which Windows reads from here: ${browser.title} for web pages and PDFs, and 7-Zip for archives and disk images.`
                : 'The default apps every new user starts with, which Windows reads from here: 7-Zip for archives and disk images. Web pages and PDFs open in Microsoft Edge, as Windows has it.';
        case 'LayoutModification.json':
            return `The apps pinned to the Start menu for every new user, in place of Windows' own: ${browser.title}, Microsoft Store, Settings, Photos, Paint, Calculator, Notepad, Snipping Tool and File Explorer. OpenWin.reg's policy ConfigureStartPinsJSON points to it.`;
        case 'LayoutModification.xml':
            return `The apps pinned to the taskbar for every new user, in place of Windows' own: File Explorer and ${browser.title}.`;
        default:
            return 'A file from OpenWin\'s repository.';
    }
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
    try {
        await navigator.clipboard.writeText(shownText);
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy'), 2000);
    } catch {
        // Without the clipboard, selected for you to copy.
        getSelection().selectAllChildren($('file-viewer').querySelector('.code'));
    }
}

// Starting up --------------------------------------------------------------

renderThemes();
renderBrowsers();
renderApps();
renderPackages();
renderPreferences();
tooltips([[$('app-list'), APPS], [$('package-list'), SYSTEM_PACKAGES]]);
setApps(choices.apps);
setPackages(choices.packages);
updateBrowser();
updateTheme();

document.addEventListener('click', (event) => {
    const target = event.target.closest('.next, [data-page]');
    if (!target) return;
    if (target.dataset.page) go(target.dataset.page, current === 'download' ? 'download' : null);
    // Done goes back to the download page it was opened from.
    else if (history.state?.returnTo) history.back();
    else go(PAGES[PAGES.indexOf(current) + 1]);
});
$('back').addEventListener('click', () => {
    if (history.state?.openwin) history.back();
    else {
        const previous = PAGES[Math.max(0, PAGES.indexOf(current) - 1)];
        history.replaceState(null, '', `#${previous}`);
        show(previous);
    }
});
$('download-button').addEventListener('click', download);
$('share-copy').addEventListener('click', copyLink);
// The files page's list, with the arrow keys moving from file to file, and
// the links to other files and the Copy button in the file shown. Done goes
// back to the download page.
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
$('files-done').addEventListener('click', () => {
    if (history.state?.returnTo) history.back();
    else go('download');
});
// The first page's download count, as the website has it.
fetch('count').then((response) => (response.ok ? response.json() : null)).then((count) => {
    if (Number.isInteger(count?.downloads)) showDownloads(count.downloads);
}).catch(() => {
    // Not shown.
});
$('share-link').addEventListener('focus', (event) => event.target.select());
$('preset-note').hidden = !preset;
$('targets').addEventListener('change', (event) => {
    target = event.target.value;
    updateTarget();
    status('');
});
updateTarget();
window.addEventListener('popstate', () => {
    show(location.hash.slice(1));
    // The page gone back to has the link from when you were there.
    updateLink();
});
show(location.hash.slice(1));
