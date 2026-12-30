/**
 * Stremio Addon - Chimera Folders App Addon
 * Version: 0.4.0
 * Description: Page for making and editing folders.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

'use strict';

(function () {
    const CINEMETA = 'https://v3-cinemeta.strem.io';
    const KEY_NAME = 'chimeraFoldersKey';
    const NAMES_NAME = 'chimeraFoldersInstalled';
    const KEY_PATTERN = /^[a-f0-9]{32}$/;
    const TITLE_PATTERN = /^#\/(?:metadetails|detail)\/([^/?]+)\/([^/?]+)(?:\/([^/?]+))?/;
    const find = (id) => document.getElementById(id);
    const parts = location.pathname.split('/').slice(1);
    const saving = parts[1] === 'save' ? { type: parts[2], id: parts[3] } : null;

    let key = KEY_PATTERN.test(parts[0]) ? parts[0] : '';
    let list = { revision: 0, folders: [], saveButton: true };
    let queue = Promise.resolve();
    let messageTimer = 0;
    let searchTimer = 0;
    let searchCount = 0;
    let openFolder = '';

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STORAGE                                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function readLocal(name) {
        try {
            return localStorage.getItem(name) || '';
        } catch {
            return '';
        }
    }

    function writeLocal(name, value) {
        try {
            localStorage.setItem(name, value);
        } catch {
            return;
        }
    }

    function makeId(size) {
        return Array.from(crypto.getRandomValues(new Uint8Array(size)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }

    function showMessage(text, isError) {
        clearTimeout(messageTimer);
        find('message').textContent = text;
        find('message').className = isError ? 'error' : '';
        find('message').hidden = !text;
        if (!isError) {
            messageTimer = setTimeout(() => {
                find('message').hidden = true;
            }, 3000);
        }
    }

    async function loadList() {
        const response = await fetch(`/${key}/folders`);
        if (!response.ok) {
            throw new Error('Could not load your folders. Refresh the page to try again.');
        }
        list = await response.json();
    }

    async function save(change) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const next = structuredClone(list);
            const isNew = !key;
            if (change(next) === false) {
                return;
            }

            const useKey = key || makeId(16);
            const response = await fetch(`/${useKey}/folders`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(next)
            });
            const result = await response.json();
            if (response.ok) {
                list = { ...next, revision: result.revision };
                if (isNew) {
                    key = useKey;
                    writeLocal(KEY_NAME, key);
                    history.replaceState(null, '', `/${key}/configure`);
                }
                return;
            }

            if (response.status !== 409) {
                throw new Error(result.error);
            }
            await loadList();
        }
        throw new Error('Your folders changed somewhere else. Try again.');
    }

    function update(change, message) {
        queue = queue.then(() => save(change)).then(() => {
            if (message) {
                showMessage(message);
            }
        }).catch((error) => {
            showMessage(error instanceof TypeError ? 'Could not save. Check your connection.' : error.message, true);
        }).then(render);
        return queue;
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ FOLDERS                                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function make(tag, options, ...children) {
        const element = Object.assign(document.createElement(tag), options);
        element.append(...children);
        return element;
    }

    function getFolder(state, id) {
        return state.folders.find((folder) => folder.id === id);
    }

    function hasTitle(folder, title) {
        return folder.titles.some((entry) => entry.id === title.id && entry.type === title.type);
    }

    function addTitle(folderId, title) {
        return update((state) => {
            const folder = getFolder(state, folderId);
            if (!folder || hasTitle(folder, title)) {
                return false;
            }
            folder.titles.unshift(title);
            return true;
        });
    }

    function removeTitle(folderId, title) {
        return update((state) => {
            const folder = getFolder(state, folderId);
            if (!folder) {
                return false;
            }
            folder.titles = folder.titles.filter((entry) => entry.id !== title.id || entry.type !== title.type);
            return true;
        });
    }

    function moveFolder(id, step) {
        update((state) => {
            const from = state.folders.findIndex((folder) => folder.id === id);
            const to = from + step;
            if (from < 0 || to < 0 || to >= state.folders.length) {
                return false;
            }
            state.folders.splice(to, 0, ...state.folders.splice(from, 1));
            return true;
        });
    }

    function renameFolder(folder, heading) {
        const input = make('input', { type: 'text', maxLength: 80, value: folder.name, ariaLabel: 'Folder name' });
        let done = false;
        const finish = (keep) => {
            if (done) {
                return;
            }
            done = true;
            const name = input.value.trim();
            if (!keep || !name || name === folder.name) {
                render();
                return;
            }
            update((state) => {
                const saved = getFolder(state, folder.id);
                if (!saved) {
                    return false;
                }
                saved.name = name;
                return true;
            });
        };
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
                finish(event.key === 'Enter');
            }
        });
        input.addEventListener('blur', () => finish(true));
        heading.replaceWith(input);
        input.focus();
        input.select();
    }

    function getPoster(title) {
        return title.poster ? make('img', { src: title.poster, alt: '', loading: 'lazy' }) : make('div', { className: 'blank' });
    }

    function getFolderView(folder, index) {
        const heading = make('h3', { textContent: folder.name });
        const button = (text, action, options) => {
            const element = make('button', { type: 'button', className: 'small quiet', textContent: text, ...options });
            element.addEventListener('click', () => action(element));
            return element;
        };
        const remove = button('Delete', (element) => {
            if (folder.titles.length && element.textContent === 'Delete') {
                element.textContent = 'Delete folder?';
                return;
            }
            update((state) => {
                state.folders = state.folders.filter((entry) => entry.id !== folder.id);
                return true;
            }, 'Folder deleted.');
        });

        return make('div', { className: 'folder' },
            make('div', { className: 'line' },
                heading,
                button('Add titles', () => openSearch(folder), { className: 'small' }),
                button('Up', () => moveFolder(folder.id, -1), { disabled: index === 0, ariaLabel: `Move ${folder.name} up` }),
                button('Down', () => moveFolder(folder.id, 1), { disabled: index === list.folders.length - 1, ariaLabel: `Move ${folder.name} down` }),
                button('Rename', () => renameFolder(folder, heading)),
                remove
            ),
            make('div', { className: 'titles' }, ...folder.titles.map((title) => {
                const removeButton = make('button', { type: 'button', textContent: '\u00d7', title: 'Remove', ariaLabel: `Remove ${title.name}` });
                removeButton.addEventListener('click', () => removeTitle(folder.id, title));
                return make('div', { className: 'title' }, getPoster(title), make('span', { textContent: title.name, title: title.name }), removeButton);
            }))
        );
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PAGE                                                       ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getNames() {
        return JSON.stringify([key, list.saveButton, list.folders.map((folder) => [folder.id, folder.name])]);
    }

    function render() {
        if (saving) {
            renderSaving();
            return;
        }

        find('edit-view').hidden = false;
        find('folders').replaceChildren(...list.folders.map(getFolderView));
        find('empty').hidden = list.folders.length > 0;
        find('install').hidden = !list.folders.length;
        find('save-button').checked = list.saveButton;
        const installed = readLocal(NAMES_NAME);
        find('changed').hidden = !installed || installed === getNames();

        const manifest = `${location.origin}/${key}/manifest.json`;
        find('install-app').href = location.protocol === 'https:'
            ? manifest.replace('https:', 'stremio:')
            : `stremio:///addons?addon=${encodeURIComponent(manifest)}`;
        find('install-web').href = `https://web.stremio.com/#/addons?addon=${encodeURIComponent(manifest)}`;
    }

    function markInstalled() {
        writeLocal(NAMES_NAME, getNames());
        setTimeout(render, 500);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SAVE FROM STREMIO                                          ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function renderSaving() {
        find('save-view').hidden = false;
        find('save-link').href = `/${key}/configure`;
        find('save-empty').hidden = list.folders.length > 0;
        find('save-title').textContent = saving.name ? `Save ${saving.name}` : 'Save to a folder';
        find('save-list').replaceChildren(...list.folders.map((folder) => {
            const input = make('input', { type: 'checkbox', checked: hasTitle(folder, saving), disabled: !saving.name });
            input.addEventListener('change', () => {
                const title = { id: saving.id, type: saving.type, name: saving.name, poster: saving.poster };
                (input.checked ? addTitle : removeTitle)(folder.id, title);
            });
            return make('label', { className: 'check' }, input, make('span', { textContent: folder.name }));
        }));
    }

    async function loadSaving() {
        const response = await fetch(`${CINEMETA}/meta/${saving.type}/${saving.id}.json`);
        const { meta } = await response.json();
        if (!meta || !meta.name) {
            throw new Error('Could not find that title.');
        }
        saving.name = meta.name;
        saving.poster = getPosterLink(saving.id, meta.poster);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SEARCH AND IMPORT                                          ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getPosterLink(id, poster) {
        if (typeof poster === 'string' && poster.startsWith('https://')) {
            return poster;
        }
        return /^tt\d+$/.test(id) ? `https://images.metahub.space/poster/small/${id}/img` : undefined;
    }

    function openSearch(folder) {
        openFolder = folder.id;
        find('search-title').textContent = `Add to ${folder.name}`;
        find('search-text').value = '';
        find('results').replaceChildren();
        find('search').showModal();
        find('search-text').focus();
    }

    function getResultView(meta) {
        const title = { id: meta.id, type: meta.type, name: meta.name, poster: getPosterLink(meta.id, meta.poster) };
        const button = make('button', { type: 'button', className: 'small' });
        const refresh = () => {
            const folder = getFolder(list, openFolder);
            const saved = Boolean(folder) && hasTitle(folder, title);
            button.textContent = saved ? 'Remove' : 'Add';
            button.classList.toggle('quiet', saved);
            button.disabled = false;
            return saved;
        };
        button.addEventListener('click', async () => {
            button.disabled = true;
            await (refresh() ? removeTitle : addTitle)(openFolder, title);
            refresh();
        });
        refresh();
        const kind = meta.type === 'series' ? 'Show' : 'Movie';
        return make('div', { className: 'result' },
            make('img', { src: title.poster || '/icon.png', alt: '', loading: 'lazy' }),
            make('div', {}, title.name, make('br'), make('small', { textContent: [kind, meta.releaseInfo].filter(Boolean).join(', ') })),
            button
        );
    }

    async function search() {
        const text = find('search-text').value.trim();
        const count = searchCount += 1;
        if (!text) {
            find('results').replaceChildren();
            return;
        }

        const found = await Promise.all(['movie', 'series'].map(async (type) => {
            try {
                const response = await fetch(`${CINEMETA}/catalog/${type}/top/search=${encodeURIComponent(text)}.json`);
                return (await response.json()).metas || [];
            } catch {
                return null;
            }
        }));
        if (count !== searchCount) {
            return;
        }

        const [movies, shows] = found.map((metas) => metas || []);
        const mixed = Array.from({ length: Math.max(movies.length, shows.length) }, (_, index) => [movies[index], shows[index]])
            .flat().filter((meta) => meta && meta.id && meta.name).slice(0, 40);
        const text2 = found.every((metas) => metas === null) ? 'Search is not working. Try again.' : 'Nothing found.';
        find('results').replaceChildren(...(mixed.length ? mixed.map(getResultView) : [make('p', { textContent: text2 })]));
    }

    function readBackup(state) {
        const safeDecode = (value) => {
            try {
                return decodeURIComponent(value);
            } catch {
                return value;
            }
        };
        const source = state.folders.filter((folder) => folder && typeof folder === 'object');
        const profiles = source.filter((folder) => !source.some((entry) => entry.id === folder.parentId));
        const folders = [];
        const collect = (folder, names, depth) => {
            if (folder.lock || folder.sealed || depth > 50) {
                return;
            }

            const titles = [];
            (Array.isArray(folder.items) ? folder.items : []).forEach((item) => {
                const match = String(item && item.url || '').match(TITLE_PATTERN);
                if (!match) {
                    return;
                }
                const id = safeDecode(match[2]);
                const name = String(item.title || 'Untitled');
                const title = { id, type: safeDecode(match[1]), name: match[3] ? name.replace(/ S\d+ E\d+$/, '') : name, poster: getPosterLink(id, item.poster) };
                if (!hasTitle({ titles }, title)) {
                    titles.push(title);
                }
            });
            if (titles.length) {
                folders.push({ id: makeId(6), name: names.join(' / ').slice(0, 80), titles });
            }
            source.filter((entry) => entry.parentId === folder.id)
                .forEach((child) => collect(child, depth || profiles.length > 1 ? [...names, child.name] : [child.name], depth + 1));
        };
        profiles.forEach((profile) => collect(profile, [profile.name], 0));
        return folders;
    }

    async function importBackup() {
        const file = find('import').files[0];
        if (!file) {
            return;
        }

        try {
            const saved = JSON.parse(await file.text());
            const folders = readBackup(saved && saved.data ? saved.data : saved);
            if (!folders.length) {
                showMessage('No unlocked folders with saved titles found.', true);
                return;
            }
            await update((state) => {
                folders.forEach((folder) => {
                    const same = state.folders.find((entry) => entry.name === folder.name);
                    if (same) {
                        same.titles.push(...folder.titles.filter((title) => !hasTitle(same, title)));
                    } else {
                        state.folders.push(folder);
                    }
                });
                return true;
            }, 'Folders imported.');
        } catch {
            showMessage(`${file.name} could not be read as a Chimera Folders backup.`, true);
        } finally {
            find('import').value = '';
        }
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STARTUP                                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    find('new-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const name = find('new-name').value.trim();
        if (name) {
            find('new-name').value = '';
            update((state) => {
                state.folders.push({ id: makeId(6), name, titles: [] });
                return true;
            });
        }
    });
    find('save-button').addEventListener('change', (event) => {
        const { checked } = event.target;
        update((state) => {
            state.saveButton = checked;
            return true;
        });
    });
    find('copy').addEventListener('click', async () => {
        const link = `${location.origin}/${key}/manifest.json`;
        try {
            await navigator.clipboard.writeText(link);
            showMessage('Link copied.');
            markInstalled();
        } catch {
            showMessage(link);
        }
    });
    find('install-app').addEventListener('click', markInstalled);
    find('install-web').addEventListener('click', markInstalled);
    find('import').addEventListener('change', importBackup);
    find('search-close').addEventListener('click', () => find('search').close());
    find('search-text').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(search, 350);
    });

    (async () => {
        const known = readLocal(KEY_NAME);
        if (!key && KEY_PATTERN.test(known)) {
            key = known;
            history.replaceState(null, '', `/${key}/configure`);
        }

        try {
            if (key) {
                await loadList();
                writeLocal(KEY_NAME, key);
            }
            if (saving) {
                await loadSaving();
            }
            render();
        } catch (error) {
            showMessage(error instanceof TypeError ? 'Could not load. Check your connection.' : error.message, true);
        }
    })();
}());
