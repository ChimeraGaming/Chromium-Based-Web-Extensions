/**
 * Stremio Addon - Chimera Folders App Addon
 * Version: 0.3.0
 * Description: Shared by the addon and the online copy page.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

'use strict';

(function (root) {
    const VERSION = '0.3.0';
    const ROW_TYPE = 'folder';
    const PAGE_SIZE = 100;
    const TITLE_PATTERN = /^#\/(?:metadetails|detail)\/([^/?]+)\/([^/?]+)(?:\/([^/?]+))?/;
    const ONLINE_ICON = 'https://raw.githubusercontent.com/ChimeraGaming/Chromium-Based-Web-Extensions/main/Stremio%20Addons%20and%20Extensions/Chimera%20Folders/icon.png';

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ FOLDERS TO ROWS                                            ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function safeDecode(value) {
        try {
            return decodeURIComponent(value);
        } catch (error) {
            return value;
        }
    }

    function getTitles(folder, sortMode) {
        const items = (Array.isArray(folder.items) ? folder.items : []).filter((item) => item && typeof item === 'object');
        if (sortMode === 'az') {
            items.sort((left, right) => String(left.title).localeCompare(String(right.title), undefined, { numeric: true }));
        } else if (sortMode === 'newest') {
            items.sort((left, right) => (right.addedAt || 0) - (left.addedAt || 0));
        }

        const titles = new Map();
        items.forEach((item) => {
            const match = String(item.url || '').match(TITLE_PATTERN);
            if (!match) {
                return;
            }

            const type = safeDecode(match[1]);
            const id = safeDecode(match[2]);
            const key = `${type}/${id}`;
            if (titles.has(key)) {
                return;
            }

            const poster = typeof item.poster === 'string' && item.poster.startsWith('https://')
                ? item.poster
                : /^tt\d+$/.test(id) ? `https://images.metahub.space/poster/small/${id}/img` : undefined;
            const name = String(item.title || 'Untitled');
            titles.set(key, { id, type, name: match[3] ? name.replace(/ S\d+ E\d+$/, '') : name, poster });
        });
        return [...titles.values()];
    }

    function getRowId(folder) {
        return `chimera-${String(folder.id).replace(/[^\w-]/g, '_')}`;
    }

    function buildRows(state) {
        const folders = (Array.isArray(state.folders) ? state.folders : []).filter((folder) => folder && typeof folder === 'object');
        const byParent = new Map();
        const ids = new Set(folders.map((folder) => folder.id));
        folders.forEach((folder) => {
            const parent = ids.has(folder.parentId) ? folder.parentId : null;
            byParent.set(parent, [...(byParent.get(parent) || []), folder]);
        });

        const sortMode = state.settings && state.settings.sortMode;
        const profiles = byParent.get(null) || [];
        const rows = [];
        const collect = (folder, names) => {
            if (folder.lock || folder.sealed) {
                return;
            }

            const titles = getTitles(folder, sortMode);
            if (titles.length) {
                rows.push({ id: getRowId(folder), name: names.join(' / '), titles });
            }
            (byParent.get(folder.id) || []).forEach((child) => collect(child, [...names, child.name]));
        };
        profiles.forEach((profile) => {
            if (profile.lock || profile.sealed) {
                return;
            }

            const prefix = profiles.length > 1 ? [profile.name] : [];
            const own = getTitles(profile, sortMode);
            if (own.length) {
                rows.push({ id: getRowId(profile), name: profile.name, titles: own });
            }
            (byParent.get(profile.id) || []).forEach((child) => collect(child, [...prefix, child.name]));
        });
        return rows;
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ MANIFEST AND PAGES                                         ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getManifest(rows, localIcon) {
        return {
            id: localIcon ? 'gaming.chimera.folders.local' : 'gaming.chimera.folders.online',
            version: VERSION,
            name: 'Chimera Folders',
            description: 'Your Chimera Folders as rows in Stremio.',
            logo: localIcon || ONLINE_ICON,
            resources: ['catalog'],
            types: ['movie', 'series', ROW_TYPE],
            catalogs: rows.map((row) => ({
                type: ROW_TYPE,
                id: row.id,
                name: row.name,
                extra: [{ name: 'skip' }]
            }))
        };
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
    }

    function getRowList(rows) {
        return rows.map((row) => (
            `<li><span>${escapeHtml(row.name)}</span><small>${row.titles.length} title${row.titles.length === 1 ? '' : 's'}</small></li>`
        )).join('');
    }

    const PAGE_STYLE = `* { box-sizing: border-box; }
body { margin: 0; background: #0d0c22; color: #f2f1fb; font: 15px/1.5 'Segoe UI', system-ui, sans-serif; }
main { max-width: 620px; margin: 0 auto; padding: 48px 20px; }
header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
header img { width: 52px; height: 52px; border-radius: 14px; }
h1 { margin: 0; font-size: 24px; line-height: 1.2; }
h2 { margin: 0 0 8px; font-size: 16px; }
p { margin: 0 0 14px; color: #aeabd0; }
p:last-child { margin: 0; }
section { margin-bottom: 16px; padding: 20px; border: 1px solid #2c2a55; border-radius: 18px; background: #15142e; }
ul { margin: 0; padding: 0; list-style: none; }
ul li { margin: 0; display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid #26244a; }
ul li:first-child { border: 0; }
ol { margin: 0 0 14px; padding-left: 20px; color: #aeabd0; }
li { margin-bottom: 6px; }
small, header p { color: #aeabd0; font-size: 13px; margin: 0; }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
.buttons a, button { padding: 10px 18px; border-radius: 12px; background: #2c2a58; color: #fff; font-weight: 600; text-decoration: none; }
button { border: 0; font-family: inherit; font-size: inherit; cursor: pointer; }
.buttons a:first-child, button { background: #6d4bea; }
.buttons a:hover, button:hover { filter: brightness(1.15); }
a:focus-visible, button:focus-visible { outline: 2px solid #b9a8ff; outline-offset: 2px; }
.error { color: #ffb3c4; }
[hidden] { display: none; }
input { max-width: 100%; color: #f2f1fb; font: inherit; }
input[type=text] { width: 100%; padding: 10px 12px; border: 1px solid #3a3770; border-radius: 12px; background: #0d0c22; }
li a { color: #b9a8ff; }
code { overflow-wrap: anywhere; color: #dcd9f2; }
`;

    function getShell(icon, subtitle, content) {
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Chimera Folders App Addon</title>
<link rel="icon" href="${icon}">
<style>${PAGE_STYLE}</style>
</head>
<body>
<main>
<header><img src="${icon}" alt=""><div><h1>Chimera Folders App Addon</h1><p>Version ${VERSION}. ${subtitle}</p></div></header>
${content}
</main>
</body>
</html>`;
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ ONLINE FILES                                               ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getInstallPage(rows) {
        return getShell(ONLINE_ICON, 'Online copy.', `<section>
<h2>Add to Stremio</h2>
<div class="buttons">
<a id="app" href="#">Install in the Stremio app</a>
<a id="web" href="#">Install in Stremio Web</a>
</div>
<p>Or paste this address into the search box on the Addons page in Stremio:</p>
<p><code id="address"></code></p>
<p>Sign in to the same Stremio account on your other devices to get these rows there.</p>
</section>
<section>
<h2>Your rows</h2>
<ul>${getRowList(rows)}</ul>
</section>
<script>
const address = new URL('manifest.json', location.href).href.split(/[?#]/)[0];
document.getElementById('address').textContent = address;
document.getElementById('app').href = address.replace(/^https?:/, 'stremio:');
document.getElementById('web').href = 'https://web.stremio.com/#/addons?addon=' + encodeURIComponent(address);
</script>`);
    }

    function buildOnlineFiles(rows, key) {
        const files = [
            { name: '_headers', content: '/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: no-referrer\n' },
            { name: '404.html', content: '<!DOCTYPE html><title>Not found</title><p>Not found</p>' },
            { name: `${key}/index.html`, content: getInstallPage(rows) },
            { name: `${key}/manifest.json`, content: JSON.stringify(getManifest(rows)) }
        ];
        rows.forEach(({ id, titles }) => {
            const base = `${key}/catalog/${ROW_TYPE}/${id}`;
            const add = (name, metas) => files.push({ name, content: JSON.stringify({ metas }) });
            add(`${base}.json`, titles.slice(0, PAGE_SIZE));
            for (let skip = PAGE_SIZE; skip < titles.length; skip += PAGE_SIZE) {
                add(`${base}/skip=${skip}.json`, titles.slice(skip, skip + PAGE_SIZE));
            }
            add(`${base}/skip=${titles.length}.json`, []);
        });
        return files;
    }

    const shared = {
        PAGE_SIZE,
        PAGE_STYLE,
        ROW_TYPE,
        VERSION,
        buildOnlineFiles,
        buildRows,
        escapeHtml,
        getManifest,
        getRowList,
        getShell,
        safeDecode
    };

    if (typeof module === 'object') {
        module.exports = shared;
    } else {
        root.ChimeraAddon = shared;
    }
}(globalThis));
