// The Microsoft Store's themes, for worker.js, as a function Vercel runs: a GET
// of /api/store-theme?id=9N6KKQNW55HK answers, as JSON, the name of the theme
// in the Store with that ID, its package's file name, size and SHA-256, and
// where to download it from, which _store.js finds. worker.js then streams the
// package from there. Otherwise it answers an error, with 404 when the link
// the page was given isn't to a theme.
//
// It runs here rather than in worker.js because FE3, the Store's part of
// Windows Update, has a certificate from Microsoft Root Certificate Authority
// 2011, a root that Windows trusts but Cloudflare's Workers don't and can't be
// told to. Vercel's functions run Node.js, which this tells to trust only that
// root for FE3, from _microsoft-root-2011.pem, as the Store app on Windows
// does. It answers only worker.js: each request has to have the key that
// Vercel and Cloudflare both keep as STORE_LOOKUP_KEY.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import https from 'node:https';
import { FE3, NotFound, findTheme } from './_store.js';

const ROOT = readFileSync(new URL('./_microsoft-root-2011.pem', import.meta.url));
// FE3's answers about a theme are tens of kilobytes.
const LIMIT = 8 << 20;

export async function GET(request) {
    // Without spaces or a line break pasted with it.
    const key = process.env.STORE_LOOKUP_KEY?.trim();
    if (!key) return answer(503, { error: 'This Vercel project has no STORE_LOOKUP_KEY.' });
    if (!same(request.headers.get('Authorization') ?? '', `Bearer ${key}`)) return answer(401, { error: 'Wrong key.' });
    const id = new URL(request.url, 'http://localhost').searchParams.get('id') ?? '';
    if (!/^[0-9a-z]{12}$/i.test(id)) return answer(400, { error: 'Give the Store\'s ID for the theme, such as ?id=9N6KKQNW55HK.' });

    // One connection to FE3 for all of the theme's requests.
    const agent = new https.Agent({ keepAlive: true, maxSockets: 1, ca: ROOT });
    try {
        return answer(200, await findTheme(id.toUpperCase(), (to, envelope) => post(to, envelope, agent)));
    } catch (error) {
        if (error instanceof NotFound) return answer(404, { error: error.message });
        console.error(`Couldn't find ${id}'s package: ${error.stack ?? error}`);
        return answer(502, { error: error.message ?? String(error) });
    } finally {
        agent.destroy();
    }
}

function answer(status, body) {
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Whether two texts are the same, compared in a time that doesn't tell how
// much of them is.
function same(a, b) {
    const digest = (text) => createHash('sha256').update(text).digest();
    return timingSafeEqual(digest(a), digest(b));
}

// Sends FE3 a SOAP envelope, trusting only Microsoft's root, and gives the
// text it answers.
function post(to, envelope, agent) {
    if (!to.startsWith(FE3)) return Promise.reject(new Error(`${to} isn't FE3.`));
    const url = new URL(to);
    const body = Buffer.from(envelope);
    return new Promise((resolve, reject) => {
        const outgoing = https.request(url, {
            method: 'POST',
            agent,
            headers: { 'Content-Type': 'application/soap+xml; charset=utf-8', 'Content-Length': body.length },
            timeout: 30_000,
        }, (response) => {
            const chunks = [];
            let length = 0;
            response.on('data', (chunk) => {
                length += chunk.length;
                if (length > LIMIT) response.destroy(new Error(`${url.host}'s answer is bigger than ${LIMIT} bytes.`));
                else chunks.push(chunk);
            });
            response.on('error', reject);
            response.on('end', () => {
                const text = Buffer.concat(chunks).toString('utf8');
                if (response.statusCode === 200) resolve(text);
                else reject(new Error(`FE3 answered ${response.statusCode}: ${text.slice(0, 500)}`));
            });
        });
        outgoing.on('timeout', () => outgoing.destroy(new Error(`${url.host} didn't answer in time.`)));
        outgoing.on('error', (error) => reject(new Error(`Couldn't reach ${url.host}: ${error.message}`)));
        outgoing.end(body);
    });
}
