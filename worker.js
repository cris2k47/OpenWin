// The website's Worker. Cloudflare serves the pages and files build/build.mjs
// puts in dist/ as they are, and runs this for any other address, of which
// only these exist:
//
// - /installer/brave and /installer/chrome: the browser's offline installer,
//   streamed from the official link the repository pins it at, as those links
//   don't let other websites download from them. The page checks the
//   installer's SHA-256 against the pin before adding it to your download.
//   Only the pinned links are fetched, and only when the installer there has
//   the pinned size: a newer Chrome, which Google publishes at the same link,
//   fails here at once rather than after its download, until the workflow
//   that keeps the pins up to date has pinned it.
// - /count: the download count, in the D1 database wrangler.jsonc binds as
//   DB. A POST, which the page sends once it has made a download, unless
//   openwin.dev/?count=no was opened in that browser, counts it: how many of
//   each file with each browser, each day (UTC), and in all.
//   Nothing about who downloaded is kept. A GET answers how many downloads
//   there have been in all, which the first page shows.
import { BROWSERS } from './site/setup.js';

// What the page counts: its two files, with each of its browsers.
const FILES = ['OpenWin.zip', 'autounattend.iso'];
const BROWSER_NAMES = BROWSERS.map((browser) => browser.name);

// The count's tables, made when they're first needed: the downloads of each
// day, and their total, in its one row, kept so that showing it reads one row
// rather than every day's.
const TABLES = [
    'CREATE TABLE IF NOT EXISTS downloads (day TEXT NOT NULL, file TEXT NOT NULL, browser TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, file, browser))',
    'CREATE TABLE IF NOT EXISTS total (id INTEGER PRIMARY KEY, downloads INTEGER NOT NULL)',
];

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        if (url.pathname === '/count') return request.method === 'GET' ? total(env) : count(request, env, ctx, url);

        const browser = url.pathname.match(/^\/installer\/([a-z]+)$/)?.[1];
        const oem = browser && request.method === 'GET'
            ? await (await env.ASSETS.fetch(new URL('/oem.json', request.url))).json()
            : null;
        const [name, pin] = Object.entries(oem?.pins ?? {}).find(([name, pin]) => !pin.file && name.toLowerCase() === browser) ?? [];
        if (!pin) return new Response('Not found', { status: 404 });

        // Uncompressed, as far as Cloudflare lets it be: Google gzips Chrome's
        // installer for anyone who accepts it, and a gzipped download's
        // Content-Length is its compressed size, or there's none at all once
        // Cloudflare unzips it on the way. Google gives the installer's own
        // size in X-Identity-Content-Length either way.
        const response = await fetch(pin.url, { headers: { 'Accept-Encoding': 'identity' } });
        const header = (key) => response.headers.get(key);
        const size = Number(header('X-Identity-Content-Length') ?? header('Content-Length') ?? pin.size);
        if (!response.ok || size !== pin.size) {
            await response.body?.cancel();
            const error = response.ok
                ? `${name}'s download link no longer has ${name} ${pin.version}, probably because ${name} was just updated. OpenWin checks for new versions every day at 22:37 UTC, so try again after that.`
                : `${name}'s download link answered ${response.status}. Try again in a few minutes.`;
            // What the link answered, to tell why.
            const answer = { status: response.status, size };
            for (const key of ['Content-Length', 'Content-Encoding', 'X-Identity-Content-Length', 'ETag']) answer[key] = header(key);
            return Response.json({ error, answer }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
        }
        return new Response(response.body, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(size),
                'Cache-Control': 'no-store',
            },
        });
    },
};

// Adds one to today's count for the file and browser in the address, and to
// the total, for a POST from the website's own page, which other websites'
// pages can't send.
function count(request, env, ctx, url) {
    const file = url.searchParams.get('file');
    const browser = url.searchParams.get('browser');
    const origin = request.headers.get('Origin');
    if (request.method !== 'POST' || (origin && origin !== url.origin) || !FILES.includes(file) || !BROWSER_NAMES.includes(browser)) {
        return new Response('Not found', { status: 404 });
    }
    const day = new Date().toISOString().slice(0, 10);
    // After answering: the page doesn't wait for it.
    ctx.waitUntil(env.DB.batch([
        ...TABLES.map((sql) => env.DB.prepare(sql)),
        env.DB.prepare('INSERT INTO downloads (day, file, browser, count) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, file, browser) DO UPDATE SET count = count + 1')
            .bind(day, file, browser),
        env.DB.prepare('INSERT INTO total (id, downloads) VALUES (1, 1) ON CONFLICT (id) DO UPDATE SET downloads = downloads + 1'),
    ]).catch((error) => console.error(`Couldn't count the download: ${error}`)));
    return new Response(null, { status: 204 });
}

// How many downloads there have been in all, as { "downloads": 1234 }.
async function total(env) {
    try {
        const results = await env.DB.batch([...TABLES.map((sql) => env.DB.prepare(sql)), env.DB.prepare('SELECT downloads FROM total')]);
        const downloads = results.at(-1).results[0]?.downloads ?? 0;
        return Response.json({ downloads }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        console.error(`Couldn't read the download count: ${error}`);
        return Response.json({ error: 'Couldn\'t read the download count.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
}
