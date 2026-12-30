/**
 * Stremio Addon - Chimera Folders App Addon
 * Version: 0.4.0
 * Description: Make your own folders and show them as rows in Stremio.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

const VERSION = '0.4.0';
const ROW_TYPE = 'folder';
const PAGE_SIZE = 100;
const MAX_BODY = 1024 * 1024;
const MAX_FOLDERS = 100;
const MAX_TITLES = 3000;
const KEY_PATTERN = /^[a-f0-9]{32}$/;
const ID_PATTERN = /^[\w-]{1,40}$/;

let tableReady = false;

/*
╔════════════════════════════════════════════════════════════╗
║ SAVED FOLDERS                                              ║
╚════════════════════════════════════════════════════════════╝
*/

async function getRecordId(key) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function prepareTable(env) {
    if (!tableReady) {
        await env.DB.prepare(
            'CREATE TABLE IF NOT EXISTS lists (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL, updated INTEGER NOT NULL)'
        ).run();
        tableReady = true;
    }
}

async function readList(env, key) {
    await prepareTable(env);
    const row = await env.DB.prepare('SELECT revision, content FROM lists WHERE id = ?').bind(await getRecordId(key)).first();
    return row ? { revision: row.revision, ...JSON.parse(row.content) } : null;
}

async function writeList(env, key, revision, content) {
    await prepareTable(env);
    const id = await getRecordId(key);
    const text = JSON.stringify(content);
    const statement = revision === 0
        ? env.DB.prepare('INSERT INTO lists (id, revision, content, updated) VALUES (?, 1, ?, ?) ON CONFLICT (id) DO NOTHING')
            .bind(id, text, Date.now())
        : env.DB.prepare('UPDATE lists SET revision = revision + 1, content = ?, updated = ? WHERE id = ? AND revision = ?')
            .bind(text, Date.now(), id, revision);
    const { meta } = await statement.run();
    return meta.changes === 1;
}

function isText(value, limit) {
    return typeof value === 'string' && value.length > 0 && value.length <= limit;
}

function cleanTitle(title) {
    if (!title || !isText(title.id, 100) || !isText(title.type, 30) || !isText(title.name, 300)) {
        return null;
    }

    const cleaned = { id: title.id, type: title.type, name: title.name };
    if (isText(title.poster, 1000) && title.poster.startsWith('https://')) {
        cleaned.poster = title.poster;
    }
    return cleaned;
}

function cleanList(body) {
    if (!body || !Array.isArray(body.folders) || body.folders.length > MAX_FOLDERS) {
        return null;
    }

    const ids = new Set();
    let count = 0;
    const folders = [];
    for (const folder of body.folders) {
        if (!folder || !ID_PATTERN.test(folder.id) || ids.has(folder.id) || !isText(folder.name, 80) || !Array.isArray(folder.titles)) {
            return null;
        }

        const titles = folder.titles.map(cleanTitle);
        count += titles.length;
        if (count > MAX_TITLES || titles.includes(null)) {
            return null;
        }

        ids.add(folder.id);
        folders.push({ id: folder.id, name: folder.name, titles });
    }
    return { folders, saveButton: body.saveButton !== false };
}

/*
╔════════════════════════════════════════════════════════════╗
║ STREMIO RESPONSES                                          ║
╚════════════════════════════════════════════════════════════╝
*/

function getManifest(origin, list) {
    const folders = list ? list.folders : [];
    const resources = ['catalog'];
    if (list && list.saveButton) {
        resources.push({ name: 'stream', types: ['movie', 'series'], idPrefixes: ['tt'] });
    }

    return {
        id: 'gaming.chimera.folders',
        version: VERSION,
        name: 'Chimera Folders',
        description: 'Make your own folders for movies and shows, and see them as rows in Stremio.',
        logo: `${origin}/icon.png`,
        resources,
        types: ['movie', 'series', ROW_TYPE],
        catalogs: folders.map((folder) => ({
            type: ROW_TYPE,
            id: folder.id,
            name: folder.name,
            extra: [{ name: 'skip' }]
        })),
        behaviorHints: { configurable: true, configurationRequired: !list }
    };
}

function getStreams(origin, key, list, type, id) {
    const titleId = id.split(':')[0];
    if (!list || !list.saveButton || !['movie', 'series'].includes(type) || !/^tt\d+$/.test(titleId)) {
        return [];
    }

    const names = list.folders
        .filter((folder) => folder.titles.some((title) => title.id === titleId && title.type === type))
        .map((folder) => folder.name);
    return [{
        name: 'Chimera Folders',
        description: names.length ? `Saved in ${names.join(', ')}` : 'Save to a folder',
        externalUrl: `${origin}/${key}/save/${type}/${titleId}`
    }];
}

/*
╔════════════════════════════════════════════════════════════╗
║ REQUESTS                                                   ║
╚════════════════════════════════════════════════════════════╝
*/

function sendJson(body, status = 200, headers = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
    });
}

function sendAddon(body) {
    return sendJson(body, 200, { 'Access-Control-Allow-Origin': '*' });
}

async function sendPage(request, env) {
    const page = await env.ASSETS.fetch(new URL('/app', request.url));
    const headers = new Headers(page.headers);
    headers.set('Cache-Control', 'no-cache');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Robots-Tag', 'noindex');
    headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https:; connect-src 'self' https://*.strem.io; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return new Response(page.body, { status: page.status, headers });
}

async function saveList(request, env, key) {
    if (Number(request.headers.get('Content-Length')) > MAX_BODY) {
        return sendJson({ error: 'Too many titles to save.' }, 413);
    }

    if (env.LIMITER) {
        const { success } = await env.LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
        if (!success) {
            return sendJson({ error: 'Too many changes. Try again in a minute.' }, 429);
        }
    }

    let body = null;
    try {
        const text = await request.text();
        body = text.length <= MAX_BODY ? JSON.parse(text) : null;
    } catch {
        body = null;
    }

    const content = cleanList(body);
    if (!content || !Number.isInteger(body.revision) || body.revision < 0) {
        return sendJson({ error: `Could not save. The limit is ${MAX_FOLDERS} folders and ${MAX_TITLES} titles.` }, 400);
    }

    return await writeList(env, key, body.revision, content)
        ? sendJson({ revision: body.revision + 1 })
        : sendJson({ error: 'Your folders changed somewhere else.' }, 409);
}

async function handle(request, env) {
    const url = new URL(request.url);
    let parts;
    try {
        parts = url.pathname.split('/').slice(1).map(decodeURIComponent);
    } catch {
        return sendJson({ error: 'Not found' }, 404);
    }

    const key = KEY_PATTERN.test(parts[0]) ? parts.shift() : '';
    const [route, type, last, extra] = parts;
    const isRead = ['GET', 'HEAD'].includes(request.method);

    if (key && route === 'folders' && parts.length === 1) {
        if (request.method === 'PUT') {
            return saveList(request, env, key);
        }
        if (isRead) {
            return sendJson(await readList(env, key) || { revision: 0, folders: [], saveButton: true });
        }
    }

    if (!isRead) {
        return sendJson({ error: 'Not supported' }, 405);
    }

    if (!key && !url.pathname.slice(1)) {
        return Response.redirect(`${url.origin}/configure`, 302);
    }

    if ((route === 'configure' && parts.length === 1) || (key && route === 'save' && parts.length === 3)) {
        return sendPage(request, env);
    }

    if (route === 'manifest.json' && parts.length === 1) {
        return sendAddon(getManifest(url.origin, key ? await readList(env, key) : null));
    }

    if (key && route === 'catalog' && type === ROW_TYPE && last) {
        const list = await readList(env, key);
        const folder = list && list.folders.find((entry) => entry.id === last.replace(/\.json$/, ''));
        const skip = Number.parseInt(new URLSearchParams((extra || '').replace(/\.json$/, '')).get('skip'), 10) || 0;
        return sendAddon({ metas: folder ? folder.titles.slice(Math.max(0, skip), Math.max(0, skip) + PAGE_SIZE) : [] });
    }

    if (key && route === 'stream' && last) {
        return sendAddon({ streams: getStreams(url.origin, key, await readList(env, key), type, last.replace(/\.json$/, '')) });
    }

    return sendJson({ error: 'Not found' }, 404);
}

export default {
    async fetch(request, env) {
        try {
            return await handle(request, env);
        } catch (error) {
            console.error(error);
            return sendJson({ error: 'Something went wrong. Try again.' }, 500);
        }
    }
};
