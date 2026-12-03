// OpenWin's pages: the theme, browser, apps, system packages and settings,
// and the download, which this puts together in your browser from oem.json,
// which build/build.mjs makes, the installers and the files setup.js writes.
import { APPS, BROWSERS, PREFERENCES, SYSTEM_PACKAGES, THEMES, createSetup, presetChoices, presetQuery } from './setup.js';
import { iso } from './iso.js';
import { crc32, zip } from './zip.js';

const PAGES = ['welcome', 'theme', 'browser', 'apps', 'packages', 'settings', 'download'];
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

async function renderSummary() {
    const theme = THEMES.find((item) => item.file === choices.theme);
    const browser = BROWSERS.find((item) => item.name === choices.browser);
    let pins = {};
    try {
        pins = (await oem).pins;
    } catch {
        // The download says why once it's tried.
    }
    const version = (name) => (pins[name] ? ` ${pins[name].version}` : '');
    const on = PREFERENCES.filter((setting) => choices.preferences[setting.id]).length;
    const count = appCount();
    const packages = choices.packages.length;
    const rows = [
        ['Theme', theme.name, 'theme'],
        ['Browser', browser.name === 'Edge' ? `${browser.title}, which comes with Windows` : browser.title + version(browser.name), 'browser'],
        ['Apps', `${count} to remove`, 'apps'],
        ['System packages', `${packages} to remove`, 'packages'],
        ['Settings', `${on} of ${PREFERENCES.length} preferences on`, 'settings'],
        ['Also installs', `7-Zip${version('7-Zip')}`, null],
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

async function hex(bytes) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Downloads a file into memory, checking its size and SHA-256 against what
// oem.json says, and its CRC-32 for the zip along the way.
async function fetchFile(item, onProgress) {
    const response = await fetch(item.url, { cache: 'no-store' });
    if (!response.ok) {
        // The installer's Function says why in JSON.
        let reason;
        try {
            reason = (await response.json()).error;
        } catch {
            // Not one of its errors, so the status says it.
        }
        throw new Error(reason ?? `Couldn't download ${item.file}: ${response.status} ${response.statusText}.`);
    }
    const data = new Uint8Array(item.size);
    const reader = response.body.getReader();
    let offset = 0;
    let crc = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > item.size) {
            await reader.cancel();
            throw new Error(mismatch(item));
        }
        data.set(value, offset);
        crc = crc32(value, crc);
        offset += value.length;
        onProgress(value.length);
    }
    if (offset !== item.size || (await hex(data)) !== item.sha256) throw new Error(mismatch(item));
    return { path: item.path, data, crc };
}

function mismatch(item) {
    return `The ${item.file} downloaded isn't the one OpenWin checked${item.version ? `, ${item.name} ${item.version}` : ''}. If ${item.name} was just updated, try again in a few minutes.`;
}

// The files for your choices: those setup.js writes, and the downloads.
async function gather() {
    const setup = createSetup(choices, await oem);
    const total = setup.downloads.reduce((sum, item) => sum + item.size, 0);
    let received = 0;
    const files = [...setup.files];
    // The browser's installer, the biggest, last, as it's the one that can
    // fail when its maker has just published a new version.
    for (const item of [...setup.downloads].sort((a, b) => a.size - b.size)) {
        const label = item.version ? `${item.name} ${item.version}` : item.name;
        files.push(await fetchFile(item, (bytes) => {
            received += bytes;
            status(`Downloading ${label}: ${megabytes(received)} of ${megabytes(total)}`);
            progress(received / total);
        }));
    }
    return files.sort((a, b) => (a.path === 'autounattend.xml' ? -1 : b.path === 'autounattend.xml' ? 1 : a.path < b.path ? -1 : 1));
}

// How many downloads there have been, which the first page shows from the
// first one: as many as the website counted when the page opened, and those
// made since on the page.
let downloads = null;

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
        // nothing else (see worker.js), unless this browser's don't count.
        // The first page shows the total.
        if (counted) {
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
