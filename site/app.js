// OpenWin's pages: the theme and taskbar, under Personalization, the browser,
// apps, system packages and settings, each on a page of its own, then your
// download, which this puts together in
// your browser from oem.json, which build/build.mjs makes, the installers and
// the files setup.js writes, with every file in it and what's in it, and how
// to install it.
import { APPS, BROWSERS, COMPONENT_PACKAGES, CUSTOM, DEFAULT_ACCENT, DEFAULT_THEME, PINS, PREFERENCES, SYSTEM_PACKAGES, TASKBAR, THEMES, createSetup, pinned, presetChoices, presetQuery, startPinned, themeLook } from './setup.js';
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
// and Personalization have them too, as Settings' have.
const THEME_LISTS = [[$('themes'), 'theme'], [$('home-themes'), 'home-theme'], [$('personalization-themes'), 'personalization-theme']];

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

// A desktop with the theme, as Settings' Home shows it: its background, a
// window in its mode with a button in its accent color, and the taskbar,
// where you chose it, with its icons lined up as you chose.
function desktop(theme) {
    const mode = theme.dark ? ' dark' : '';
    const { Position, Alignment, Size } = choices.taskbar;
    return `<div class="desktop" style="background-image:${background(theme)};--taskbar-accent:${theme.accent}">
        <div class="desktop-window${mode}"><i></i><i></i><i></i><b style="background:${theme.accent}"></b></div>
        <div class="desktop-taskbar${mode}" data-edge="${edge(Position)}" data-align="${Alignment === 0 ? 'start' : 'center'}" data-size="${Size === 1 ? 'small' : 'default'}"><i></i><i></i><i></i><i></i><i></i></div>
    </div>`;
}

// The desktops, on Home and Personalization, and the taskbar and Start, on
// their pages, as you choose them.
function desktops(theme) {
    $('home-preview').innerHTML = desktop(theme);
    $('personalization-preview').innerHTML = desktop(theme);
    renderPreviews();
}

// The theme on a screen, as Settings' Themes page shows it: its background,
// with a window in its mode on the right, and a button filled with its accent
// color.
function monitor(theme) {
    return `<div class="monitor"><div class="monitor-screen" style="background-image:${background(theme)}">
        <div class="monitor-window${theme.dark ? ' dark' : ''}"><i></i><i></i><i></i><i></i><b style="background:${theme.fill}"></b></div>
    </div></div>`;
}

// The theme chosen, on Home, Personalization and the Themes page, with what
// it sets, as Settings' Themes page has them, and on the taskbar's positions.
// The website takes its mode and accent colors, as Settings does, and its
// background, as Mica.
function updateTheme() {
    const theme = currentTheme();
    for (const input of document.querySelectorAll('.theme-tiles input')) input.checked = input.value === theme.file;
    $('theme-preview').innerHTML = monitor(theme);
    desktops(theme);
    for (const picture of document.querySelectorAll('.screen-picture')) {
        picture.style.backgroundImage = background(theme);
        picture.style.backgroundColor = pictureUrl(theme) ? '' : theme.fill;
    }
    $('theme-name').textContent = theme.name;
    $('theme-background').textContent = theme.background ?? (theme.spotlight ? 'Windows spotlight' : `Slideshow (${theme.pictures} images)`);
    $('theme-accent').textContent = theme.color;
    $('theme-switch').textContent = `Switch to a ${theme.dark ? 'light' : 'dark'} theme now.`;
    const root = document.documentElement;
    const look = themeLook(theme);
    root.dataset.mode = look.mode;
    for (const [name, value] of Object.entries(look.colors)) root.style.setProperty(name, value);
    document.querySelector('meta[name="theme-color"]').content = look.bar;
    mica(theme);
    updateLink();
}

// Mica: the theme's background, small and blurred, which style.css spreads
// over the window and blends with its color, as Windows blends what's under
// it. Each is made once.
const micas = new Map();
function mica(theme) {
    const name = theme.custom ? theme.file : picture(theme);
    const url = pictureUrl(theme);
    const show = () => {
        if (currentTheme() === theme) document.documentElement.style.setProperty('--mica-image', `url(${micas.get(name)})`);
    };
    if (!url) return document.documentElement.style.removeProperty('--mica-image');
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
        const context = canvas.getContext('2d');
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        blur(pixels.data, canvas.width, canvas.height, 6);
        context.putImageData(pixels, 0, 0);
        micas.set(name, canvas.toDataURL());
        show();
    });
    image.src = url;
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

// Help with themes: the same theme in the other mode, Windows' own, as
// Settings has to switch to a dark one.
$('theme-switch').addEventListener('click', () => {
    const dark = !currentTheme().dark;
    chooseTheme(THEMES.find((item) => item.dark === dark && item.accent === DEFAULT_ACCENT).file);
});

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
// theme has the focus again. A ComboBox's options close the same way.
$('menu-backdrop').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    closeMenu(true);
    closeCombo(true);
    closeAppMenu(true);
});
addEventListener('scroll', (event) => {
    closeMenu(false);
    closeAppMenu(false);
    if (!$('combo-list').contains(event.target)) closeCombo(false);
}, true);
addEventListener('resize', () => {
    closeMenu(false);
    closeCombo(false);
    closeAppMenu(false);
});
addEventListener('blur', () => {
    closeMenu(false);
    closeCombo(false);
    closeAppMenu(false);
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

function renderBrowsers() {
    const list = $('browsers');
    for (const browser of BROWSERS) {
        const label = document.createElement('label');
        label.className = 'choice-card browser';
        label.innerHTML = `
            <input class="radio" type="radio" name="browser" value="${browser.name}">
            <img src="images/${browser.name.toLowerCase()}.png" width="32" height="32" alt="">
            <span class="card-text"><span>${html(browser.title)}</span><small>${html(browser.description)}</small></span>`;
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
        const row = input.closest('.check');
        input.checked = app.browser !== choices.browser;
        row.querySelector('.id').textContent = app.browser === choices.browser ? 'Kept with Edge' : 'Removed with Edge';
        row.querySelector('.browser-note').textContent = note(app);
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
// with it shows.
function appIcon(app) {
    const image = (name, more = '') => `<img class="app-icon" src="images/app-icons/${name}.png" srcset="images/app-icons/${name}@2x.png 2x" width="24" height="24" alt="" loading="lazy" decoding="async"${more}>`;
    if (app.light) return image(app.id, ' data-mode="dark"') + image(`${app.id}.light`, ' data-mode="light"');
    return image(app.id, app.plate ? ` style="--plate: ${app.plate}"` : '');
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
    // The apps you remove can't be pinned, and the browser's pin is yours.
    updatePins();
    updateLink();
}

// The system packages, on a page of their own, as they aren't apps: checked
// like the apps, in the same kind of list.
function renderPackages() {
    const list = $('package-list');
    const items = [...SYSTEM_PACKAGES].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    for (const item of items) {
        const row = document.createElement('li');
        row.innerHTML = `<label class="check">
            <input class="checkbox" type="checkbox" value="${item.id}">
            <span class="card-text"><span class="name">${html(item.name)}</span><small class="id">${html(item.packages.join(', '))}</small></span></label>`;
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
};

// The settings in groups, as Settings has them, by what they're about.
const SETTING_GROUPS = [
    ['File Explorer', ['FileExtensions', 'HiddenFiles', 'ThisPC', 'ClassicMenu']],
    ['Devices', ['MouseAcceleration', 'DriverInstalls']],
    ['Search and content', ['WebSearch', 'CloudContent']],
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
        $('preferences').append(heading, list);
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

// The taskbar's settings, as Settings' Taskbar page has them: Search, its
// alignment and size, each a ComboBox, Task view a toggle switch, and its
// position a picture of the screen for each side, with the theme's
// background. Each has its setting's ID (data-setting), from setup.js.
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
    const toggle = document.querySelector('.toggle[data-setting="TaskView"]');
    toggle.addEventListener('change', () => setTaskbar('TaskView', toggle.checked ? 1 : 0));
    for (const combo of document.querySelectorAll('.combo')) makeCombo(combo);
}

function setTaskbar(id, value) {
    choices.taskbar[id] = value;
    updateTaskbar();
}

// The taskbar as chosen, on its page and the desktops.
function updateTaskbar() {
    for (const combo of document.querySelectorAll('.combo')) {
        const setting = taskbarSetting(combo.dataset.setting);
        combo.querySelector('.combo-value').textContent = optionName(setting, optionIndex(setting));
    }
    const toggle = document.querySelector('.toggle[data-setting="TaskView"]');
    toggle.checked = choices.taskbar.TaskView === 1;
    toggle.closest('label').querySelector('.toggle-state').textContent = toggle.checked ? 'On' : 'Off';
    for (const input of document.querySelectorAll('.position-tiles input')) input.checked = Number(input.value) === choices.taskbar.Position;
    desktops(currentTheme());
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

// The previews ----------------------------------------------------------------------

// The taskbar as you choose it, on its page, and the Start menu, on its own
// page, as Windows draws them, at their own size, for a screen of 1280 by
// 720, as a 1080p screen is at 150%, made smaller to fit the page, in the
// theme's mode, with the apps pinned to each, which you pin, unpin and move
// on them, as you would in Windows. style.css has the rest.
const SCREEN = { width: 1280, height: 720 };

// The taskbar: Start, Search, Task view and your pinned apps in the middle
// or at the start, as you choose, with an overflow button for the ones that
// don't fit, as Windows has, and the system tray at the end, with the time.
// How thick it is, by its size, and its parts' lengths along it: a
// button's, the search box's and Search with its label's, with their
// margins, and the system tray's, along it and down it.
const BAR = {
    default: { thickness: 48, button: 44, box: 224, label: 106, tray: 208, trayDown: 176 },
    small: { thickness: 32, button: 32, box: 168, label: 84, tray: 172, trayDown: 136 },
};
// The room it leaves before Start at the start, and before the system tray.
const BAR_START = 4;
const BAR_END = 8;
// How small it gets on a narrow page, where it shows the part with its apps.
const BAR_SMALLEST = 0.6;

// The Start menu, as Windows lays it out on that screen, with the taskbar at
// the bottom: 642 wide, and as tall as the screen has room for, up to 726,
// with 36 to spare at the far end and 12 around it, which is 612. The apps
// pinned to it are 6 to a row, each 96 by 84, from 32 in, two rows of them
// until you show all.
const START = { width: 642, height: 612, columns: 6, rows: 2, tile: { width: 96, height: 84 }, grid: 32 };
const FOLDED = START.columns * START.rows;

// What the previews show that isn't a choice: whether Start shows all its
// pinned apps, and how small each is drawn, with the part of the taskbar
// that shows on a narrow page.
const previews = { all: false, bar: 0.5, offset: 0, start: 1 };

const glyph = (name) => `<svg class="tb-glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// A pinned app's name and picture, as the taskbar shows it: an app's own,
// as on the Apps page, with its own for light mode if it has one, Windows'
// for the others, each with one twice the size for screens with more
// pixels, and for the browser, the one you chose.
function pinInfo(id) {
    const pin = PINS.find((item) => item.id === id);
    if (pin.browser) {
        const browser = BROWSERS.find((item) => item.name === choices.browser);
        return browser.name === 'Edge'
            ? { name: browser.title, dark: 'images/app-icons/Microsoft.MicrosoftEdge.Stable' }
            : { name: browser.title, dark: `images/${browser.name.toLowerCase()}`, single: true };
    }
    if (pin.icon) return { name: pin.name, dark: `images/taskbar/${pin.icon}` };
    const app = APPS.find((item) => item.id === id);
    return { name: pin.name, dark: `images/app-icons/${id}`, light: app?.light ? `images/app-icons/${id}.light` : null };
}

// That picture, for the mode given, dark or light.
function pinImage(info, mode) {
    const name = mode === 'light' && info.light ? info.light : info.dark;
    return `<img src="${name}.png"${info.single ? '' : ` srcset="${name}@2x.png 2x"`} width="24" height="24" alt="" draggable="false">`;
}

// The apps you can pin, as the Start menu's All lists them, by name: not
// the ones you remove, which Windows wouldn't have.
const allApps = () => PINS.filter((pin) => !choices.apps.includes(pin.id))
    .map((pin) => ({ id: pin.id, name: pinInfo(pin.id).name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

// Where the taskbar is, how big, and whether its icons are in the middle.
function barLayout() {
    const { Position, Alignment, Size } = choices.taskbar;
    const side = edge(Position);
    const sized = Size === 1 ? 'small' : 'default';
    return { side, down: side === 'left' || side === 'right', sized, size: BAR[sized], centered: Alignment === 1 };
}

// The apps on the taskbar or in Start as they show: as pinned, or while you
// drag one there, with it where it would go.
function pinsShown(group) {
    const list = group === 'taskbar' ? choices.pins : choices.start;
    if (!drag?.moved || drag.target?.where !== group) return list;
    return list.filter((id) => id !== drag.id).toSpliced(drag.target.index, 0, drag.id);
}

// An app's button, in its group: the taskbar, Start's Pinned or its All.
// The one you drag is lighter where it would go, or until it's over where
// it can go, where it was.
function appButton(group, id, inner, label) {
    const lifted = drag?.moved && drag.id === id && (drag.target ? drag.target.where === group : drag.from === group);
    return `<button class="app${lifted ? ' lifted' : ''}" type="button" data-group="${group}" data-id="${html(id)}" tabindex="-1" aria-haspopup="menu"${label ? ` aria-label="${html(label)}"` : ''}>${inner}</button>`;
}

// Where the taskbar's pinned apps start along it, how far apart they are,
// and how many show, for dropping one there, and where its apps begin and
// end, for the part of it a narrow page shows.
const barSlots = { at: 0, button: 44, shown: 0, first: 0, last: 0 };

// The taskbar, with Windows' own icons, in the theme's mode: Start's,
// Search's and Task view's as they rest between their animations, the
// search box's glyph, and the apps'. Only the apps are yours to change on
// it, so only they are buttons.
let overflowed = [];
function taskbar(theme, layout) {
    const mode = theme.dark ? 'dark' : 'light';
    const { Search, TaskView } = choices.taskbar;
    const { side, down, size, sized } = layout;
    const length = down ? SCREEN.height : SCREEN.width;
    const tray = down ? size.trayDown : size.tray;
    // Search as you chose it, but only its icon on the left or right, where
    // there's no room for more.
    const search = Search === 0 ? null : down || Search === 1 ? 'icon' : Search === 3 ? 'label' : 'box';
    const fixed = size.button + ({ icon: size.button, label: size.label, box: size.box }[search] ?? 0) + (TaskView === 1 ? size.button : 0);
    // The apps that fit before the system tray, and the overflow button for
    // the rest.
    const pins = pinsShown('taskbar');
    const room = Math.max(0, Math.floor((length - BAR_START - tray - BAR_END - fixed) / size.button));
    const overflow = pins.length > room;
    const visible = overflow ? pins.slice(0, Math.max(0, room - 1)) : pins;
    overflowed = pins.slice(visible.length);
    const group = fixed + (visible.length + (overflow ? 1 : 0)) * size.button;
    // In the middle, unless that would take it into the system tray.
    const middle = layout.centered ? (length - group) / 2 : BAR_START;
    const start = Math.max(BAR_START, Math.min(middle, length - tray - BAR_END - group));
    Object.assign(barSlots, { at: start + fixed, button: size.button, shown: visible.length, first: start, last: start + group });
    const picture = (name) => `<img src="images/taskbar/${name}-${mode}.svg" width="24" height="24" alt="" draggable="false">`;
    const searchBox = {
        box: `<span class="tb-search" aria-hidden="true">${glyph('tb-search')}<span>Search</span></span>`,
        label: `<span class="tb-search-label" aria-hidden="true">${glyph('tb-search')}<span>Search</span></span>`,
        icon: `<span class="tb-button" aria-hidden="true">${picture('search')}</span>`,
    }[search] ?? '';
    const apps = visible.map((id) => {
        const info = pinInfo(id);
        return `<li>${appButton('taskbar', id, pinImage(info, mode), info.name)}</li>`;
    }).join('');
    const more = overflowed.length === 1 ? '1 more app' : `${overflowed.length} more apps`;
    // Show hidden icons' arrow points where they open, away from the edge.
    const chevron = { bottom: 'up', top: 'down', left: 'right', right: 'left' }[side];
    return `<div class="tb-bar${theme.dark ? ' dark' : ''}" data-edge="${side}" data-size="${sized}" role="group" aria-label="Taskbar">
        <div class="tb-apps" style="--start:${start}px">
            <span class="tb-button tb-start" aria-hidden="true">${picture('start')}</span>
            ${searchBox}
            ${TaskView === 1 ? `<span class="tb-button" aria-hidden="true">${picture('taskview')}</span>` : ''}
            <ul class="tb-pins" aria-label="Pinned to the taskbar" aria-describedby="taskbar-help">${apps}</ul>
            ${overflow ? `<button class="tb-button tb-overflow" type="button" aria-label="${more}" aria-haspopup="menu">${glyph('tb-more')}</button>` : ''}
        </div>
        <span class="tb-tray" aria-hidden="true">
            <span class="tb-tray-button tb-chevron">${glyph(`tb-chevron-${chevron}`)}</span>
            <span class="tb-tray-button tb-quick">${glyph('tb-wifi')}${glyph('tb-volume')}</span>
            <span class="tb-clock"><span class="tb-time"></span><span class="tb-date"></span></span>
            <span class="tb-tray-button tb-bell">${glyph('tb-bell')}</span>
        </span>
    </div>`;
}

// The Start menu, in the theme's mode: its search box, the apps pinned to
// it, with Show all over them once there are more than two rows of them,
// and all the apps, under their first letters, then your account and the
// power button.
function startMenu(theme) {
    const mode = theme.dark ? 'dark' : 'light';
    const pins = pinsShown('start');
    const many = pins.length > FOLDED;
    const tiles = (many && !previews.all ? pins.slice(0, FOLDED) : pins).map((id) => {
        const info = pinInfo(id);
        return `<li>${appButton('start', id, `${pinImage(info, mode)}<span>${html(info.name)}</span>`)}</li>`;
    }).join('');
    let letter = '';
    const apps = allApps().map(({ id, name }) => {
        const first = /^[a-z]/i.test(name) ? name[0].toUpperCase() : '#';
        const heading = first === letter ? '' : `<li class="sm-letter" aria-hidden="true">${(letter = first)}</li>`;
        return `${heading}<li>${appButton('all', id, `${pinImage(pinInfo(id), mode)}<span>${html(name)}</span>`)}</li>`;
    }).join('');
    const more = many
        ? `<button class="sm-more" type="button" aria-expanded="${previews.all}" aria-controls="sm-pinned">${previews.all ? 'Show less' : 'Show all'}${glyph(previews.all ? 'tb-chevron-up' : 'tb-chevron-down')}</button>`
        : '';
    return `<div class="sm${theme.dark ? ' dark' : ''}" id="start-menu" role="group" aria-label="Start">
        <div class="sm-search" aria-hidden="true">${glyph('tb-search')}<span>Search for apps, settings, and documents</span></div>
        <div class="sm-body">
            <div class="sm-head"><span class="sm-title" id="sm-pinned-title">Pinned</span>${more}</div>
            <ul class="sm-grid" id="sm-pinned" aria-labelledby="sm-pinned-title" aria-describedby="start-help">${tiles}</ul>
            <div class="sm-head"><span class="sm-title" id="sm-all-title">All</span><span class="sm-view" aria-hidden="true">List${glyph('tb-chevron-down')}</span></div>
            <ul class="sm-list" id="sm-all" aria-labelledby="sm-all-title" aria-describedby="start-help">${apps}</ul>
        </div>
        <div class="sm-foot" aria-hidden="true">
            <span class="sm-user"><span class="sm-avatar">${glyph('sm-person')}</span><span>User</span></span>
            <span class="sm-power">${glyph('sm-power')}</span>
        </div>
    </div>`;
}

// The preview each group is in, the taskbar's or Start's, and how small
// that's drawn.
const surfaceOf = (group) => $(group === 'taskbar' ? 'taskbar-preview' : 'start-preview');
const scaleOf = (surface) => (surface.id === 'taskbar-preview' ? previews.bar : previews.start);

// The app in each group that Tab goes to: the last one you were on.
const current = { taskbar: null, start: null, all: null };

// Draws a preview again, keeping what you were on: Start's scrolling, and
// what has the focus, and the apps that move slide to where they go.
function redraw(surface, inner) {
    const scrolled = surface.querySelector('.sm-body')?.scrollTop ?? 0;
    const active = surface.contains(document.activeElement) && document.activeElement !== surface ? document.activeElement : null;
    const before = places(surface);
    surface.dataset.mode = currentTheme().dark ? 'dark' : 'light';
    surface.innerHTML = inner;
    const body = surface.querySelector('.sm-body');
    if (body) body.scrollTop = scrolled;
    for (const group of Object.keys(current)) rove(group);
    if (active) {
        const button = ['.sm-more', '.tb-overflow'].find((selector) => active.matches(selector));
        const again = active.dataset.group ? appAt(active.dataset.group, active.dataset.id)
            : button ? surface.querySelector(button) : null;
        (again ?? surface).focus({ preventScroll: true });
    }
    slide(surface, before);
}

// The taskbar, on its page: along the top of the settings, or down their
// side.
function renderBar() {
    const layout = barLayout();
    const surface = $('taskbar-preview');
    $('taskbar-layout').dataset.edge = surface.dataset.edge = layout.side;
    surface.dataset.size = layout.sized;
    redraw(surface, taskbar(currentTheme(), layout));
    showTime();
    fitBar();
}

// Start, on its page.
function renderStart() {
    redraw($('start-preview'), startMenu(currentTheme()));
    fitStart();
}

// Both, as the theme, the apps pinned or the browser change.
function renderPreviews() {
    renderBar();
    renderStart();
}

// An app's button in a group, if it shows.
const appAt = (group, id) => surfaceOf(group).querySelector(`.app[data-group="${group}"][data-id="${CSS.escape(String(id))}"]`);

// Only one app in a group is in the page's Tab order: the one you were on,
// or the first.
function rove(group) {
    const buttons = [...surfaceOf(group).querySelectorAll(`.app[data-group="${group}"]`)];
    const chosen = buttons.find((button) => button.dataset.id === current[group]) ?? buttons[0];
    for (const button of buttons) button.tabIndex = button === chosen ? 0 : -1;
}

// Scrolls Start, if it has to, to show an app in it.
function showApp(button) {
    const body = button.closest('.sm-body');
    if (!body) return;
    const top = button.offsetTop;
    const bottom = top + button.offsetHeight;
    if (top < body.scrollTop) body.scrollTop = top - 8;
    else if (bottom > body.scrollTop + body.clientHeight) body.scrollTop = bottom - body.clientHeight + 8;
}

// Where the apps on the taskbar and in Start's Pinned are, and each one that
// moved sliding from where it was, as Windows' do.
function places(surface) {
    return new Map([...surface.querySelectorAll('.app[data-group="taskbar"], .app[data-group="start"]')]
        .map((button) => [`${button.dataset.group} ${button.dataset.id}`, button.getBoundingClientRect()]));
}

function slide(surface, before) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scale = scaleOf(surface);
    for (const button of surface.querySelectorAll('.app[data-group="taskbar"], .app[data-group="start"]')) {
        const was = before.get(`${button.dataset.group} ${button.dataset.id}`);
        if (!was) continue;
        const now = button.getBoundingClientRect();
        const x = (was.left - now.left) / scale;
        const y = (was.top - now.top) / scale;
        if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue;
        button.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(0.1, 0.9, 0.2, 1)' });
    }
}

// The time and date, as Windows shows them in your language: down the left
// or right, the time, with AM or PM under it, if it has them.
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'numeric', day: 'numeric' });
function showTime() {
    const bar = $('taskbar-preview').querySelector('.tb-bar');
    if (!bar) return;
    const now = new Date();
    const down = bar.dataset.edge === 'left' || bar.dataset.edge === 'right';
    const parts = timeFormat.formatToParts(now);
    const period = parts.filter((part) => part.type === 'dayPeriod').map((part) => part.value).join('');
    const time = parts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim();
    bar.querySelector('.tb-time').textContent = down ? time : timeFormat.format(now);
    bar.querySelector('.tb-date').textContent = down ? period : dateFormat.format(now);
}
// Each minute, as it starts.
(function tick() {
    showTime();
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
})();

// The taskbar, made as small as the page needs: as long as the settings are
// wide, and down their side, no longer than the window has room for below
// the page's title, but on a narrow page, no smaller than 0.6, with the
// part of it with its apps, unless the window is too short for that down
// the side. And the room it takes under the title along the top, where it
// stays, as the window changes and as its page shows, before it scrolls to
// what it goes to, which it shows below it.
function fitBar() {
    const layout = $('taskbar-layout');
    const holder = $('taskbar-holder');
    const width = layout.clientWidth;
    if (!width) return;
    const { down } = barLayout();
    const room = innerHeight - parseFloat(getComputedStyle(holder).top) - 24;
    const tall = down ? room / SCREEN.height : Infinity;
    const scale = Math.max(0, Math.min(width / SCREEN.width, tall), Math.min(BAR_SMALLEST, tall));
    const seen = width / scale;
    const middle = (barSlots.first + barSlots.last) / 2;
    previews.bar = scale;
    previews.offset = down ? 0 : Math.max(0, Math.min(middle - seen / 2, SCREEN.width - seen));
    const surface = $('taskbar-preview');
    surface.style.setProperty('--scale', String(scale));
    surface.style.setProperty('--offset', `${-previews.offset}px`);
    document.documentElement.style.setProperty('--taskbar-top', `${down ? 0 : holder.getBoundingClientRect().height}px`);
}
// Again as the window changes, and as the page's width changes without it,
// when a scroll bar comes or goes, which its title shows: fitting the
// taskbar changes the settings' size, but not the title's. The title, which
// wraps on a narrow page, is as tall as it is (style.css's --header), for
// the taskbar and what a link goes to to show below it.
addEventListener('resize', fitBar);
const titles = new ResizeObserver(() => {
    const header = document.querySelector('.page:not([hidden]) > .page-header');
    if (header) document.documentElement.style.setProperty('--header', `${header.offsetHeight}px`);
    fitBar();
});
for (const header of document.querySelectorAll('.page-header')) titles.observe(header);

// Start, at its own size, or on a narrow page, as small as it needs to be
// across it.
function fitStart() {
    const surface = $('start-preview');
    const width = surface.clientWidth;
    if (!width) return;
    previews.start = Math.min(1, width / START.width);
    surface.style.setProperty('--scale', String(previews.start));
}
new ResizeObserver(fitStart).observe($('start-preview'));

// Pinned apps --------------------------------------------------------------------

// The pins as you change them, and what shows them.
function setPins(ids) {
    choices.pins = pinned({ ...choices, pins: ids });
    renderPreviews();
    updateLink();
}

function setStart(ids) {
    choices.start = startPinned({ ...choices, start: ids });
    renderPreviews();
    updateLink();
}

// The pins once you remove apps or choose another browser: without the apps
// you remove.
function updatePins() {
    choices.pins = pinned(choices);
    choices.start = startPinned(choices);
    renderPreviews();
}

// What changed, said on the page it changed on.
function pinStatus(group, text) {
    $(group === 'taskbar' ? 'taskbar-status' : 'start-status').textContent = text;
}

// Puts the focus on an app in its group, or if it doesn't show there, on
// what's nearest: the overflow button for one on the taskbar, All for one
// in Start, or the preview.
function focusApp(group, id) {
    const surface = surfaceOf(group);
    current[group] = id;
    rove(group);
    const button = appAt(group, id)
        ?? (group === 'taskbar' ? surface.querySelector('.tb-overflow') : null)
        ?? (group === 'start' ? surface.querySelector('.app[data-group="all"][tabindex="0"]') : null)
        ?? surface;
    button.focus({ preventScroll: true });
    showApp(button);
}

// What an app's menu does: pins or unpins it, or moves it to the front of
// Start.
function act(action, group, id) {
    const name = pinInfo(id).name;
    const taskbar = action.endsWith('taskbar');
    const list = taskbar ? choices.pins : choices.start;
    const others = list.filter((each) => each !== id);
    if (action.startsWith('unpin')) {
        const index = list.indexOf(id);
        (taskbar ? setPins : setStart)(others);
        pinStatus(group, `${name} unpinned from ${taskbar ? 'the taskbar' : 'Start'}`);
        // In the group it was unpinned from, the focus goes to the next one,
        // or the one before.
        const from = taskbar ? 'taskbar' : 'start';
        const left = taskbar ? choices.pins : choices.start;
        focusApp(group, group === from ? left[Math.min(index, left.length - 1)] : id);
    } else if (action.startsWith('pin')) {
        // At the end of Start, which shows all of them for it to show.
        if (!taskbar && others.length >= FOLDED) previews.all = true;
        (taskbar ? setPins : setStart)([...others, id]);
        pinStatus(group, `${name} pinned to ${taskbar ? 'the taskbar' : 'Start'}`);
        focusApp(group, id);
    } else if (action === 'front') {
        setStart([id, ...others]);
        pinStatus(group, `${name} moved to the front`);
        focusApp(group, id);
    }
}

// Moves an app on the taskbar or in Start by step: one along, or in Start, a
// row up or down.
function moveApp(group, id, step) {
    const taskbar = group === 'taskbar';
    const list = [...(taskbar ? choices.pins : choices.start)];
    const from = list.indexOf(id);
    const to = Math.max(0, Math.min(list.length - 1, from + step));
    if (from < 0 || to === from) return;
    list.splice(to, 0, ...list.splice(from, 1));
    if (!taskbar && to >= FOLDED) previews.all = true;
    (taskbar ? setPins : setStart)(list);
    focusApp(group, id);
    pinStatus(group, `${pinInfo(id).name}, ${to + 1} of ${list.length}`);
}

// The app in a group that Tab goes to, for the search box to show: on the
// taskbar, or the taskbar itself without one, and in Start, in Pinned, or
// without one, in All.
function pinsTarget(group) {
    const surface = surfaceOf(group);
    return surface.querySelector(`.app[data-group="${group}"][tabindex="0"]`)
        ?? surface.querySelector(group === 'taskbar' ? '.tb-bar' : '.app[data-group="all"][tabindex="0"]')
        ?? surface;
}

// An app's menu, where you click it, or with the keyboard, beside it, with
// what you can do with it where it is, as Windows has: on the taskbar,
// unpin it, or pin it to Start; in Start's Pinned, unpin it, move it to the
// front, or pin it to the taskbar; and in its All, pin it to either, or
// unpin it. The overflow button's menu has the apps that don't fit on the
// taskbar, each of which opens its own.
let menuFor = null;
function openAppMenu(group, id, anchor, point) {
    const onBar = choices.pins.includes(id);
    const onStart = choices.start.includes(id);
    const bar = [onBar ? 'unpin-taskbar' : 'pin-taskbar', onBar ? 'Unpin from taskbar' : 'Pin to taskbar'];
    const start = [onStart ? 'unpin-start' : 'pin-start', onStart ? 'Unpin from Start' : 'Pin to Start'];
    const items = group === 'taskbar' ? [bar, start]
        : group === 'start' ? [start, ['front', 'Move to front', choices.start[0] === id], bar]
        : [start, bar];
    showMenu(items.map(([action, text, disabled]) => `<button class="menu-item" type="button" role="menuitem" tabindex="-1" data-action="${action}"${disabled ? ' aria-disabled="true"' : ''}>${text}</button>`).join(''),
        pinInfo(id).name, anchor, point);
    menuFor = { group, id, anchor };
}

function openOverflow(anchor) {
    const mode = currentTheme().dark ? 'dark' : 'light';
    showMenu(overflowed.map((id) => {
        const info = pinInfo(id);
        return `<button class="menu-item menu-app" type="button" role="menuitem" tabindex="-1" aria-haspopup="menu" data-app="${html(id)}">${pinImage(info, mode)}<span>${html(info.name)}</span></button>`;
    }).join(''), 'More apps', anchor, null);
    menuFor = { group: 'taskbar', id: null, anchor };
}

// At the point given, or for the keyboard, beside what it's for: away from
// the taskbar, as Windows opens its menus there, or under it, or over it if
// there's no room under it.
function showMenu(items, label, anchor, point) {
    const menu = $('app-menu');
    closeAppMenu(false);
    menu.innerHTML = items;
    menu.setAttribute('aria-label', label);
    $('menu-backdrop').hidden = false;
    menu.hidden = false;
    anchor.setAttribute('aria-expanded', 'true');
    const { offsetWidth: width, offsetHeight: height } = menu;
    let left;
    let top;
    if (point) {
        left = point.x;
        top = point.y + height <= innerHeight - 8 ? point.y : point.y - height;
    } else {
        const box = anchor.getBoundingClientRect();
        const side = anchor.closest('.tb-bar')?.dataset.edge;
        if (side === 'left' || side === 'right') {
            left = side === 'left' ? box.right + 4 : box.left - 4 - width;
            top = box.top;
        } else {
            const below = box.bottom + 4;
            const above = box.top - 4 - height;
            left = box.left;
            top = side === 'bottom' ? (above >= 8 ? above : below) : below + height <= innerHeight - 8 ? below : above;
        }
    }
    menu.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(top, innerHeight - height - 8))}px`;
    menuItems()[0]?.focus();
}

const menuItems = () => [...$('app-menu').querySelectorAll('.menu-item:not([aria-disabled="true"])')];

function closeAppMenu(focus) {
    if ($('app-menu').hidden) return;
    $('app-menu').hidden = true;
    $('menu-backdrop').hidden = true;
    const { group, id, anchor } = menuFor ?? {};
    menuFor = null;
    if (anchor?.isConnected) {
        anchor.setAttribute('aria-expanded', 'false');
        if (focus) anchor.focus({ preventScroll: true });
    } else if (focus && id) {
        focusApp(group, id);
    }
}

$('app-menu').addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item || item.getAttribute('aria-disabled') === 'true') return;
    const { group, id, anchor } = menuFor;
    closeAppMenu(false);
    if (item.dataset.app) openAppMenu('taskbar', item.dataset.app, anchor, null);
    else act(item.dataset.action, group, id);
});
$('app-menu').addEventListener('contextmenu', (event) => event.preventDefault());
// The arrow keys, Home and End go through what isn't grayed out, the right
// arrow opens an app's own menu, and Escape or Tab closes it.
$('app-menu').addEventListener('keydown', (event) => {
    const items = menuItems();
    const at = items.indexOf(document.activeElement);
    if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        closeAppMenu(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        (event.key === 'Home' ? items[0] : items.at(-1))?.focus();
    } else if (event.key === 'ArrowRight' && document.activeElement?.dataset.app) {
        event.preventDefault();
        document.activeElement.click();
    }
});

// In each preview, a click on an app opens its menu, as a right-click does,
// there being nothing to open in a picture of Windows; the overflow button
// opens its own, and Show all shows them all. Not the click that ends a
// drag, though.
let ignoreClick = 0;
for (const surface of [$('taskbar-preview'), $('start-preview')]) {
    surface.addEventListener('click', (event) => {
        if (event.detail && performance.now() < ignoreClick) return;
        const button = event.target.closest('.app[data-group], .sm-more, .tb-overflow');
        if (!button) return;
        if (button.classList.contains('sm-more')) {
            previews.all = !previews.all;
            renderStart();
        } else if (button.classList.contains('tb-overflow')) {
            openOverflow(button);
        } else {
            openAppMenu(button.dataset.group, button.dataset.id, button, event.detail ? { x: event.clientX, y: event.clientY } : null);
        }
    });
    surface.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        const button = event.target.closest('.app[data-group]');
        if (!button || drag) return;
        openAppMenu(button.dataset.group, button.dataset.id, button, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : null);
    });
    surface.addEventListener('focusin', (event) => {
        const button = event.target.closest('.app[data-group]');
        if (!button) return;
        current[button.dataset.group] = button.dataset.id;
        rove(button.dataset.group);
    });

    // With the keyboard, as in Windows' lists: the arrow keys go through a
    // group, Home and End to its first and last, Shift+F10 or the menu key
    // opens an app's menu, Delete unpins it, and Alt and the arrow keys move
    // it, as dragging does.
    surface.addEventListener('keydown', (event) => {
        const button = event.target.closest('.app[data-group]');
        if (!button) return;
        const { group, id } = button.dataset;
        if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
            event.preventDefault();
            openAppMenu(group, id, button, null);
            return;
        }
        if (event.key === 'Delete' && group !== 'all') {
            event.preventDefault();
            act(group === 'taskbar' ? 'unpin-taskbar' : 'unpin-start', group, id);
            return;
        }
        const steps = group === 'start' ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -START.columns, ArrowDown: START.columns }
            : group === 'all' || barLayout().down ? { ArrowUp: -1, ArrowDown: 1 }
            : { ArrowLeft: -1, ArrowRight: 1 };
        const step = steps[event.key];
        const buttons = [...surface.querySelectorAll(`.app[data-group="${group}"]`)];
        const index = buttons.indexOf(button);
        let next = null;
        if (step && event.altKey) {
            event.preventDefault();
            if (group !== 'all') moveApp(group, id, step);
        } else if (step) {
            event.preventDefault();
            next = buttons[index + step];
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            next = event.key === 'Home' ? buttons[0] : buttons.at(-1);
        }
        if (next) {
            next.focus({ preventScroll: true });
            showApp(next);
        }
    });

    // Dragging an app moves it, as in Windows: along the taskbar, or in
    // Start's Pinned, the others making room for it, and from Start's All
    // into Pinned, pins it there. Let go anywhere else, or with Escape, it
    // goes back. With a mouse, it drags once it moves; on a touch screen,
    // once it's held a moment, so that the page still scrolls, and held and
    // let go, it opens its menu. Start scrolls near its top and bottom, so
    // that an app goes anywhere in it.
    surface.addEventListener('pointerdown', (event) => {
        ignoreClick = 0;
        const button = event.target.closest('.app[data-group]');
        if (!button || event.button !== 0 || drag) return;
        drag = { button, id: button.dataset.id, from: button.dataset.group, surface, pointer: event.pointerId, x: event.clientX, y: event.clientY, at: null, touch: event.pointerType === 'touch', held: false, moved: false, target: null, frame: 0 };
        if (drag.touch) {
            drag.timer = setTimeout(() => {
                if (!drag || drag.moved) return;
                drag.held = true;
                button.classList.add('held');
            }, 400);
        }
    });
}

let drag = null;
document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    // A mouse let go of where the page didn't see it.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
        endDrag(false);
        return;
    }
    drag.at = { x: event.clientX, y: event.clientY };
    if (!drag.moved) {
        const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
        // A finger that moves before it's held scrolls the page.
        if (drag.touch && !drag.held) {
            if (far > 8) endDrag(false);
            return;
        }
        if (far < 4) return;
        startDrag();
    }
    moveDrag();
});
// What a finger that's held does is the drag's, not the page's.
addEventListener('touchmove', (event) => {
    if (drag?.held || drag?.moved) event.preventDefault();
}, { passive: false });
document.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { button, moved, held } = drag;
    if (moved || held) ignoreClick = performance.now() + 500;
    endDrag(moved);
    if (held && !moved && button.isConnected) openAppMenu(button.dataset.group, button.dataset.id, button, null);
});
document.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.pointer) endDrag(false);
});
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag?.moved) {
        event.preventDefault();
        endDrag(false);
    }
});

// A point on the page, in a preview's own units: along the taskbar, from
// its start, or in Start, from its corner.
function surfacePoint(surface, { x, y }) {
    const box = surface.getBoundingClientRect();
    const scale = scaleOf(surface);
    const shift = surface.id === 'taskbar-preview' ? previews.offset : 0;
    return { x: (x - box.left) / scale + shift, y: (y - box.top) / scale };
}

// The preview an app's dragged in, drawn again as it goes.
const redrawDragged = () => (drag.from === 'taskbar' ? renderBar : renderStart)();

function startDrag() {
    clearTimeout(drag.timer);
    closeAppMenu(false);
    drag.moved = true;
    drag.button.classList.remove('held');
    // What you drag follows the pointer over everything, and the app you
    // began dragging stays, out of sight, for the events of the finger on
    // it.
    drag.ghost = document.createElement('div');
    drag.ghost.className = `drag-ghost ${drag.from}`;
    drag.ghost.innerHTML = pinImage(pinInfo(drag.id), currentTheme().dark ? 'dark' : 'light');
    drag.keep = document.createElement('div');
    drag.keep.hidden = true;
    drag.button.removeAttribute('data-group');
    drag.keep.append(drag.button);
    document.body.append(drag.ghost, drag.keep);
    document.documentElement.classList.add('dragging-app');
    drag.target = dropTarget(drag.at);
    redrawDragged();
    drag.frame = requestAnimationFrame(dragScroll);
}

// Where what you drag would go: on the taskbar, in the place along it that
// it's over, while it's over the taskbar or near it, and from Start's
// Pinned or All, in Pinned, in the row and column it's over, from Pinned's
// title to just under its apps.
function dropTarget(at) {
    const { surface } = drag;
    const point = surfacePoint(surface, at);
    const others = (list) => list.filter((id) => id !== drag.id).length;
    if (drag.from === 'taskbar') {
        const { down, size } = barLayout();
        const across = down ? point.x : point.y;
        if (across < -24 || across > size.thickness + 24) return null;
        const index = Math.floor(((down ? point.y : point.x) - barSlots.at) / barSlots.button);
        return { where: 'taskbar', index: Math.max(0, Math.min(index, others(choices.pins), barSlots.shown)) };
    }
    const corner = (box) => surfacePoint(surface, { x: box.left, y: box.top });
    const far = (box) => surfacePoint(surface, { x: box.right, y: box.bottom });
    const body = surface.querySelector('.sm-body').getBoundingClientRect();
    const grid = $('sm-pinned').getBoundingClientRect();
    const title = corner(surface.querySelector('.sm-head').getBoundingClientRect());
    const [top, bottom, origin, end] = [corner(body), far(body), corner(grid), far(grid)];
    if (point.x < top.x || point.x > bottom.x || point.y < Math.max(top.y, title.y) || point.y > Math.min(bottom.y, end.y + 24)) return null;
    const column = Math.max(0, Math.min(START.columns - 1, Math.floor((point.x - origin.x - START.grid) / START.tile.width)));
    const row = Math.max(0, Math.min(previews.all ? Infinity : START.rows - 1, Math.floor((point.y - origin.y) / START.tile.height)));
    return { where: 'start', index: Math.min(row * START.columns + column, others(choices.start)) };
}

function moveDrag() {
    drag.ghost.style.transform = `translate(${drag.at.x}px, ${drag.at.y}px) scale(${scaleOf(drag.surface)})`;
    const target = dropTarget(drag.at);
    if (target?.where !== drag.target?.where || target?.index !== drag.target?.index) {
        drag.target = target;
        redrawDragged();
    }
}

// Each frame, Start scrolls as fast as the pointer is near its top or
// bottom, and what you drag goes where it's then over.
function dragScroll() {
    if (!drag?.moved) return;
    const body = drag.from === 'taskbar' ? null : drag.surface.querySelector('.sm-body');
    if (body && drag.at) {
        const box = body.getBoundingClientRect();
        const near = 40 * previews.start;
        const { x, y } = drag.at;
        const by = y < box.top + near && y > box.top - near ? y - box.top - near
            : y > box.bottom - near && y < box.bottom + near ? y - box.bottom + near : 0;
        if (by && x >= box.left && x <= box.right) {
            const was = body.scrollTop;
            body.scrollTop += Math.max(-near, Math.min(near, by)) / 2 / previews.start;
            if (body.scrollTop !== was) moveDrag();
        }
    }
    drag.frame = requestAnimationFrame(dragScroll);
}

// Lets go of what's dragged: where it would go, or back where it was.
function endDrag(drop) {
    const ended = drag;
    drag = null;
    clearTimeout(ended.timer);
    cancelAnimationFrame(ended.frame);
    ended.button.classList.remove('held');
    if (!ended.moved) return;
    ended.ghost.remove();
    ended.keep.remove();
    document.documentElement.classList.remove('dragging-app');
    const { id, from, target } = ended;
    if (!drop || !target) {
        (from === 'taskbar' ? renderBar : renderStart)();
        return;
    }
    const taskbar = target.where === 'taskbar';
    const list = taskbar ? choices.pins : choices.start;
    const was = list.includes(id);
    const after = list.filter((each) => each !== id).toSpliced(target.index, 0, id);
    if (!taskbar && target.index >= FOLDED) previews.all = true;
    (taskbar ? setPins : setStart)(after);
    pinStatus(target.where, was ? `${pinInfo(id).name}, ${after.indexOf(id) + 1} of ${after.length}` : `${pinInfo(id).name} pinned to ${taskbar ? 'the taskbar' : 'Start'}`);
    focusApp(target.where, id);
}

// ComboBox: the option chosen, which opens the options over it, as WinUI's
// does, with the one chosen where it is. With the keyboard, the arrow keys,
// Home and End choose another without opening them, and Enter, Space,
// Alt+Down or F4 open them, where the arrow keys go through them, Enter or
// Space chooses one, Tab chooses one and goes on, and Escape closes them as
// they were. Typing an option's first letters goes to it, either way. The
// options are in one list for every ComboBox (combo-list), which the
// ComboBox keeps the focus while it's open, and the backdrop behind it closes
// it, as the theme's menu's does.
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
    combo.addEventListener('click', () => openComboList(combo, false));
    combo.addEventListener('keydown', (event) => comboKey(combo, event));
    combo.addEventListener('blur', () => {
        if (openCombo === combo) closeCombo(false);
    });
}

function chooseOption(combo, index) {
    const setting = taskbarSetting(combo.dataset.setting);
    if (setting.options[index]) setTaskbar(setting.id, setting.options[index][1]);
}

function openComboList(combo, keyboard) {
    closeMenu(false);
    const setting = taskbarSetting(combo.dataset.setting);
    const chosen = optionIndex(setting);
    openCombo = combo;
    comboList.innerHTML = setting.options.map((option, index) => `<div class="combo-option" role="option" id="combo-option-${index}" aria-selected="${index === chosen}">${html(optionName(setting, index))}</div>`).join('');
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
    const setting = taskbarSetting(combo.dataset.setting);
    const count = setting.options.length;
    const open = openCombo === combo;
    const at = open ? comboActive : optionIndex(setting);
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
        const index = setting.options.findIndex((option, each) => optionName(setting, each).toLowerCase().startsWith(typed));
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

// Your choices, on Home and with the download, each going to its page.
function renderSummary() {
    const theme = currentTheme();
    const browser = BROWSERS.find((item) => item.name === choices.browser);
    const on = PREFERENCES.filter((setting) => choices.preferences[setting.id]).length;
    const count = appCount();
    const packages = choices.packages.length;
    const rows = [
        ['Theme', `<i class="dot" style="background:${theme.accent}"></i>${html(theme.name)}`, 'theme'],
        ['Taskbar', taskbarSummary(), 'taskbar'],
        ['Start', startSummary(), 'start'],
        ['Browser', html(browser.installer ? `${browser.title}, the latest version` : `${browser.title}, which comes with Windows`), 'browser'],
        ['Apps', `${count} to remove`, 'apps'],
        ['System packages', `${packages} to remove`, 'packages'],
        ['Settings', `${on} of ${PREFERENCES.length} preferences on`, 'settings'],
        ['Also installs', '7-Zip, the latest version', null, 'l-archive'],
    ];
    const chevron = '<svg class="icon chevron" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
    const inside = (name, value, page, symbol) => `${icon(symbol ?? `l-${page}`)}<span class="card-text"><span>${name}</span></span><span class="card-value value">${value}</span>`;
    $('summary').innerHTML = rows.map(([name, value, page, symbol]) => (page
        ? `<a class="settings-card summary-row" href="#${page}">${inside(name, value, page, symbol)}${chevron}</a>`
        : `<div class="settings-card summary-row">${inside(name, value, page, symbol)}</div>`)).join('');
    $('home-summary').innerHTML = rows.filter(([, , page]) => page)
        .map(([name, value, page, symbol]) => `<a class="home-row" href="#${page}">${inside(name, value, page, symbol)}${chevron}</a>`).join('');
}

// The address always has the link to your choices, a preset link: reloading
// the page keeps them, and the download offers it to copy, to share them or
// keep them, once they aren't the website's own, when it would only be the
// website's address. It has the themes you added from the Microsoft Store,
// and a link's still being added. The summary next to the download follows
// them too.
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
    try {
        await navigator.clipboard.writeText($('share-link').value);
        label.textContent = 'Copied';
        setTimeout(() => (label.textContent = 'Copy'), 2000);
    } catch {
        // Without the clipboard, selected for you to copy.
        $('share-link').select();
    }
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

// How to install it, for both, opens the one for the download chosen.
function updateTarget() {
    for (const input of $('targets').querySelectorAll('input')) input.checked = input.value === target;
    for (const [id, value] of [['steps-usb', 'usb'], ['steps-vm', 'vm']]) {
        $(id).classList.toggle('current', target === value);
        $(id).open = target === value;
    }
    $('download-label').textContent = `Download ${TARGETS[target].name}`;
    $('files-title').textContent = `What's inside ${TARGETS[target].name}`;
}

// What the download is doing, as Windows Update says what it's doing: its
// icon, what's happening and how far along it is, and once it's done, a link
// to how to install it, or if it can't be, why.
function status(text, outcome = null) {
    const { name, about } = TARGETS[target];
    $('download-heading').textContent = outcome === 'done' ? `${name} is ready`
        : outcome === 'error' ? `Couldn't download ${name}`
            : text ? `Preparing ${name}` : 'Ready to download';
    $('download-text').textContent = text || about;
    $('download-status').classList.toggle('error', outcome === 'error');
    $('download-status').classList.toggle('done', outcome === 'done');
    $('download-status').querySelector('.status-icon use').setAttribute('href', `#i-c-${outcome === 'error' ? 'error' : outcome === 'done' ? 'success' : 'ready'}`);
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
        // For the website to count downloads, by file and browser, and
        // nothing else (see worker.js): this browser's first. Home shows the
        // total.
        if (firstDownload()) {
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
    if (item?.link) return INSTALLERS[item.name] ?? `${item.name}'s installer.`;
    if (item) {
        const owner = SYSTEM_PACKAGES.find((each) => each.packages.includes(item.name));
        return `OpenWin's package that removes ${owner.name}, which RemovePkgs.cmd installs. It has an empty version of each of the components below, the parts Windows' packages are made of, higher than any Windows ships, so Windows removes the files and registry values of its own and keeps its packages as they are, which keeps Windows Update working. It leaves each language's components, which hold only the text in that language. This website builds it and signs it with a certificate made for each build.`;
    }
    if (PROFILES[browser.name]?.[name] && file.path.includes('/User Data/')) return PROFILES[browser.name][name];
    if (file.theme) return themeAbout(file);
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
$('share-link').addEventListener('focus', (event) => event.target.select());
$('preset-note').hidden = !preset;
$('targets').addEventListener('change', (event) => {
    target = event.target.value;
    updateTarget();
    status('');
});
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
    const pages = [...document.querySelectorAll('.nav-list .nav-item[href^="#"]')].map((link) => ({ name: link.textContent.trim(), page: link.hash.slice(1), where: 'Page' }));
    // The pages under Personalization, by its links to them.
    const under = [...document.querySelectorAll('#personalization a.settings-card')].map((link) => ({ name: link.querySelector('.card-text > span').textContent, page: link.hash.slice(1), where: 'Personalization' }));
    const where = (page) => [...pages, ...under].find((each) => each.page === page).name;
    const on = (page, list, items) => items.map(([name, value]) => ({ name, page, where: where(page), element: input(list, value) }));
    return [
        ...pages,
        ...under,
        ...on('theme', 'themes', [...added, ...SHOWN_THEMES].map((theme) => [theme.name, theme.file])),
        ...TASKBAR.map((setting) => ({ name: setting.title, page: 'taskbar', where: where('taskbar'), element: document.querySelector(`[data-setting="${setting.id}"]`) })),
        // The apps pinned to each, as they are when you choose one.
        { name: 'Pinned apps on the taskbar', page: 'taskbar', where: where('taskbar'), get element() { return pinsTarget('taskbar'); } },
        { name: 'Pinned apps in Start', page: 'start', where: where('start'), get element() { return pinsTarget('start'); } },
        ...on('browser', 'browsers', BROWSERS.map((browser) => [browser.title, browser.name])),
        ...on('apps', 'app-list', APPS.map((app) => [app.name, app.id])),
        ...on('packages', 'package-list', SYSTEM_PACKAGES.map((item) => [item.name, item.id])),
        ...on('settings', 'preferences', PREFERENCES.map((setting) => [setting.title, setting.id])),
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

// A page's icon, as the navigation has it, or for a page under another, as
// Personalization's, the one it's under's.
function navIcon(page) {
    const nav = document.querySelector(`[data-page="${page}"]`).dataset.nav ?? page;
    return document.querySelector(`.nav-item[href="#${nav}"] use`).getAttribute('href').slice('#i-'.length);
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
    if (element.disabled) card.tabIndex = -1;
    // The taskbar's position, by the one chosen.
    const target = element.matches('fieldset') ? element.querySelector('input:checked') ?? element.querySelector('input') : element;
    (element.disabled ? card : target).focus({ preventScroll: true });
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
// on pages of their own under Personalization; the download, which a preset
// link opens; and how to install it. #files opens what's inside over the
// download.
const TITLES = {
    home: 'OpenWin',
    personalization: 'Personalization - OpenWin',
    theme: 'Themes - OpenWin',
    start: 'Start - OpenWin',
    taskbar: 'Taskbar - OpenWin',
    browser: 'Browser - OpenWin',
    apps: 'Apps - OpenWin',
    packages: 'System packages - OpenWin',
    settings: 'Settings - OpenWin',
    download: 'Download - OpenWin',
    install: 'Install - OpenWin',
};
let page = null;
// How many of the website's pages back the browser can go, which the title
// bar's Back button can, kept with each of them in the browser's history.
let depth = history.state?.depth ?? 0;
history.scrollRestoration = 'manual';

function route(event) {
    // A page gone to by a link, rather than back or forward, is one more, and
    // the first is none.
    if (history.state?.depth === undefined) history.replaceState({ ...history.state, depth: event ? depth + 1 : 0 }, '');
    depth = history.state?.depth ?? 0;
    $('back').disabled = depth === 0;
    const id = location.hash.slice(1);
    const target = id ? document.getElementById(id) : null;
    const next = id === 'files' ? 'download' : target?.closest('[data-page]')?.dataset.page ?? (!id && preset ? 'download' : 'home');
    const changed = next !== page;
    const first = page === null;
    page = next;
    for (const element of document.querySelectorAll('[data-page]')) element.hidden = element.dataset.page !== page;
    if (page === 'taskbar') fitBar();
    if (page === 'start') fitStart();
    $('skip').href = `#${page}`;
    // A page under another, as Themes, Start and Taskbar are under
    // Personalization, has the one it's under lit in the navigation.
    const nav = document.querySelector(`[data-page="${page}"]`).dataset.nav ?? page;
    for (const link of document.querySelectorAll('.nav-item[href^="#"]')) {
        if (link.hash === `#${nav}`) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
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
        if (target && !target.matches('[data-page]') && id !== 'files') target.scrollIntoView({ behavior: 'instant' });
        else window.scrollTo({ top: 0, behavior: 'instant' });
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
