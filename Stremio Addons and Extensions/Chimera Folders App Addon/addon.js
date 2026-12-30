/**
 * Stremio Addon - Chimera Folders App Addon
 * Version: 0.3.0
 * Description: Shows Chimera Folders as rows in Stremio.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const {
    PAGE_SIZE, ROW_TYPE, VERSION,
    buildRows, escapeHtml, getManifest, getRowList, getShell, safeDecode
} = require('./shared.js');
const PORT = Number(process.env.PORT) || 7117;
const HOST = '127.0.0.1';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const FILE_PATTERN = /^chimera-folders-backup.*\.json$/i;
const GIVEN_FILE = process.argv[2] ? path.resolve(process.argv[2]) : '';
const SEARCH_PLACES = [
    __dirname,
    path.join(os.homedir(), 'Downloads'),
    path.join(os.homedir(), 'OneDrive', 'Downloads')
];

let cache = { key: '', rows: [], file: null, error: '' };

/*
╔════════════════════════════════════════════════════════════╗
║ BACKUP FILE SEARCH                                         ║
╚════════════════════════════════════════════════════════════╝
*/

function findFile() {
    if (GIVEN_FILE) {
        const stats = fs.statSync(GIVEN_FILE, { throwIfNoEntry: false });
        return stats ? { path: GIVEN_FILE, time: stats.mtimeMs, size: stats.size } : null;
    }

    return SEARCH_PLACES.flatMap((place) => {
        let names = [];
        try {
            names = fs.readdirSync(place);
        } catch (error) {
            return [];
        }

        return names.filter((name) => FILE_PATTERN.test(name)).map((name) => {
            const file = path.join(place, name);
            const stats = fs.statSync(file, { throwIfNoEntry: false });
            return stats && stats.isFile() ? { path: file, time: stats.mtimeMs, size: stats.size } : null;
        });
    }).filter(Boolean).sort((left, right) => right.time - left.time)[0] || null;
}

function readRows() {
    const file = findFile();
    if (!file) {
        return { key: '', rows: [], file: null, error: '' };
    }

    const key = `${file.path}|${file.time}|${file.size}`;
    if (key === cache.key) {
        return cache;
    }

    try {
        if (file.size > MAX_FILE_SIZE) {
            throw new Error('too large');
        }

        const saved = JSON.parse(fs.readFileSync(file.path, 'utf8'));
        const state = saved && saved.data ? saved.data : saved;
        if (!state || !Array.isArray(state.folders)) {
            throw new Error('not a backup');
        }

        cache = { key, rows: buildRows(state), file, error: '' };
    } catch (error) {
        return { ...cache, file, error: `${path.basename(file.path)} could not be read as a Chimera Folders backup.` };
    }

    return cache;
}

/*
╔════════════════════════════════════════════════════════════╗
║ SETUP PAGE                                                 ║
╚════════════════════════════════════════════════════════════╝
*/

function getPage({ rows, file, error }) {
    const manifestUrl = `http://${HOST}:${PORT}/manifest.json`;
    const appUrl = `stremio:///addons?addon=${encodeURIComponent(manifestUrl)}`;
    const list = getRowList(rows);
    const empty = file
        ? 'No unlocked folders with saved titles found.'
        : 'No backup file found. Download one from Backups in the Chimera Folders settings, then refresh this page.';
    return getShell('/icon.png', 'Running on this computer.', `${error ? `<section><p class="error">${escapeHtml(error)}</p></section>` : ''}
<section>
<h2>Your rows</h2>
${file && !error ? `<p>From ${escapeHtml(path.basename(file.path))}, saved ${escapeHtml(new Date(file.time).toLocaleString())}. Locked folders are left out.</p>` : ''}
${list ? `<ul>${list}</ul>` : `<p>${empty}</p>`}
</section>
${rows.length ? `<section>
<h2>Use on this computer</h2>
<div class="buttons">
<a href="${escapeHtml(appUrl)}">Install in the Stremio app</a>
<a href="https://web.stremio.com/#/addons?addon=${encodeURIComponent(manifestUrl)}" target="_blank" rel="noopener noreferrer">Install in Stremio Web</a>
</div>
<p>If the app does not open, paste <code>${manifestUrl}</code> into the search box on its Addons page.</p>
<p>Stremio saves the row names to your account when signed in. The titles are not saved.</p>
<p>Rows only work while the addon is running. If the browser asks to access your local network, allow it.</p>
</section>
<section>
<h2>Use on every device</h2>
<p>Open <code>Make Online Copy.html</code> in the addon folder.</p>
</section>
<section>
<h2>When your folders change</h2>
<p>Download a new backup to update saved titles.</p>
<p>After adding, renaming, or removing folders, click install again and select <b>Upgrade</b> in Stremio.</p>
</section>` : ''}`);
}

/*
╔════════════════════════════════════════════════════════════╗
║ REQUESTS AND STARTUP                                       ║
╚════════════════════════════════════════════════════════════╝
*/

function isStremio(origin) {
    try {
        const { protocol, hostname } = new URL(origin);
        return protocol === 'https:' && /(^|\.)(stremio\.com|strem\.io)$/.test(hostname);
    } catch (error) {
        return false;
    }
}

function handle(request, response) {
    if (![`${HOST}:${PORT}`, `localhost:${PORT}`].includes(request.headers.host)) {
        response.writeHead(403).end();
        return;
    }

    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (isStremio(request.headers.origin)) {
        headers['Access-Control-Allow-Origin'] = request.headers.origin;
        headers['Access-Control-Allow-Private-Network'] = 'true';
    }
    const send = (status, type, body) => {
        response.writeHead(status, { ...headers, 'Content-Type': type });
        response.end(request.method === 'HEAD' ? undefined : body);
    };
    const sendJson = (status, body) => send(status, 'application/json; charset=utf-8', JSON.stringify(body));

    if (request.method === 'OPTIONS') {
        response.writeHead(204, { ...headers, 'Access-Control-Allow-Headers': 'Content-Type' }).end();
        return;
    }

    if (!['GET', 'HEAD'].includes(request.method)) {
        sendJson(405, { error: 'Not supported' });
        return;
    }

    const url = request.url.split('?')[0];
    if (url === '/icon.png') {
        send(200, 'image/png', fs.readFileSync(path.join(__dirname, 'icon.png')));
        return;
    }

    const found = readRows();
    if (url === '/') {
        send(200, 'text/html; charset=utf-8', getPage(found));
        return;
    }

    if (url === '/manifest.json') {
        sendJson(200, getManifest(found.rows, `http://${HOST}:${PORT}/icon.png`));
        return;
    }

    const match = url.match(/^\/catalog\/([^/]+)\/([^/]+?)(?:\/([^/]+))?\.json$/);
    const row = match && safeDecode(match[1]) === ROW_TYPE
        ? found.rows.find((entry) => entry.id === safeDecode(match[2]))
        : null;
    if (row) {
        const skip = Math.max(0, Number.parseInt(new URLSearchParams(match[3] || '').get('skip'), 10) || 0);
        sendJson(200, { metas: row.titles.slice(skip, skip + PAGE_SIZE) });
        return;
    }

    sendJson(match ? 200 : 404, match ? { metas: [] } : { error: 'Not found' });
}

const server = http.createServer((request, response) => {
    try {
        handle(request, response);
    } catch (error) {
        console.error(error);
        if (!response.headersSent) {
            response.writeHead(500);
        }
        response.end();
    }
});

function openPage() {
    if (process.env.CHIMERA_OPEN_PAGE && process.platform === 'win32') {
        spawn('cmd', ['/c', 'start', '', `http://${HOST}:${PORT}/`], { stdio: 'ignore' }).on('error', () => {
        });
    }
}

server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE'
        ? `The addon is already running, or another program uses port ${PORT}. Open http://${HOST}:${PORT}/ to check.`
        : error.message);
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    console.log(`Chimera Folders App Addon ${VERSION}`);
    console.log(`Open http://${HOST}:${PORT}/ to add your folders to Stremio.`);
    console.log('Keep this window open while using Stremio.');
    openPage();
});
