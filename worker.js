// The website's Worker. Cloudflare serves the pages and files build/build.mjs
// puts in dist/ as they are, and runs this for any other address, of which
// only two exist: /installer/brave and /installer/chrome, the browser's
// offline installer, streamed from the official link the repository pins it
// at, as those links don't let other websites download from them. The page
// checks the installer's SHA-256 against the pin before adding it to your
// download.
//
// Only the pinned links are fetched, and only when the installer there has
// the pinned size: a newer Chrome, which Google publishes at the same link,
// fails here at once rather than after its download, until the workflow that
// keeps the pins up to date has pinned it.
export default {
    async fetch(request, env) {
        const browser = new URL(request.url).pathname.match(/^\/installer\/([a-z]+)$/)?.[1];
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
                ? `${name}'s download link no longer has ${name} ${pin.version}, probably because ${name} was just updated. OpenWin checks for new versions every 5 minutes, so try again in a few minutes.`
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
