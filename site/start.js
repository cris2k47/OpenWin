// Starts the page as its address has it, before the browser first shows it:
// app.js shows the page in the address, in the look of the theme chosen, only
// once it has loaded, which is after that, so until then a reload, or a link,
// showed Home in the default theme's look.
//
// It tells which page from the address alone, as app.js does (route): a
// page's own, such as #theme, the download's for its files (#files) and for a
// preset link without a page, and Home for neither. Something on a page, such
// as #store-themes, it can't tell the page of before the page is there, so it
// shows no page until app.js does, which takes this out once it has shown one.
//
// And a preset link's theme, from its code, where presetQuery (setup.js) puts
// it: its place in THEMES, after the code's version, in its first byte. A
// theme you added (ADDED_THEME) only app.js can tell the look of.
{
    // How each of Windows' themes looks (themeLook), by its place in THEMES,
    // which build/build.mjs puts here.
    const LOOKS = [];
    const id = location.hash.slice(1);
    const code = new URLSearchParams(location.search).get('p');
    const page = CSS.escape(id === 'files' ? 'download' : id || (code ? 'download' : 'home'));
    const style = document.createElement('style');
    style.id = 'start-page';
    style.textContent = `.page:not(#${page}) { display: none !important; } .page#${page} { display: block !important; }`;
    document.head.append(style);

    let look;
    try {
        look = code && LOOKS[atob(code.slice(0, 4).replaceAll('-', '+').replaceAll('_', '/')).charCodeAt(0) & 15];
    } catch {
        // Not a code app.js can read either.
    }
    if (look) {
        const root = document.documentElement;
        root.dataset.mode = look.mode;
        for (const [name, value] of Object.entries(look.colors)) root.style.setProperty(name, value);
        document.querySelector('meta[name="theme-color"]').content = look.bar;
    }
}
