// The container worker.js sends FE3's requests through: FE3, the Microsoft
// Store's part of Windows Update, has a certificate from Microsoft Root
// Certificate Authority 2011, a root that Windows trusts but Cloudflare's
// Workers don't. This passes the SOAP requests store.js makes on to FE3, and
// trusts only that root for them, from microsoft-root-2011.pem, as the Store
// app on Windows does. It passes nothing else: only FE3's two addresses, and
// only POSTs. GET /health answers once it's listening, which worker.js waits
// for.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { request } from 'node:https';

const HOST = 'fe3.delivery.mp.microsoft.com';
const PATHS = new Set(['/ClientWebService/client.asmx', '/ClientWebService/client.asmx/secured']);
const ROOT = readFileSync(new URL('./microsoft-root-2011.pem', import.meta.url));
// SOAP requests are a few kilobytes.
const LIMIT = 1 << 20;

createServer((incoming, outgoing) => {
    const answer = (status, text) => {
        if (!outgoing.headersSent) outgoing.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
        outgoing.end(text);
    };
    if (incoming.method === 'GET' && incoming.url === '/health') return answer(200, 'OK');
    if (incoming.method !== 'POST' || !PATHS.has(incoming.url)) return answer(404, 'Not found');

    const chunks = [];
    let length = 0;
    incoming.on('data', (chunk) => {
        length += chunk.length;
        if (length > LIMIT) {
            answer(413, 'Too big');
            incoming.destroy();
        } else {
            chunks.push(chunk);
        }
    });
    incoming.on('end', () => {
        const body = Buffer.concat(chunks);
        const upstream = request({
            host: HOST,
            path: incoming.url,
            method: 'POST',
            ca: ROOT,
            headers: {
                'Content-Type': incoming.headers['content-type'] ?? 'application/soap+xml; charset=utf-8',
                'Content-Length': body.length,
            },
            timeout: 60_000,
        }, (response) => {
            outgoing.writeHead(response.statusCode, { 'Content-Type': response.headers['content-type'] ?? 'text/xml; charset=utf-8' });
            response.pipe(outgoing);
        });
        upstream.on('timeout', () => upstream.destroy(new Error(`${HOST} didn't answer in time.`)));
        upstream.on('error', (error) => answer(502, `Couldn't reach ${HOST}: ${error.message}`));
        upstream.end(body);
    });
}).listen(8080);
