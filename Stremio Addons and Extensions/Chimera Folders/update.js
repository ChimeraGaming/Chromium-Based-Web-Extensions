/*
╔════════════════════════════════════════════════════════════╗
║ UPDATE CHECK                                             ║
╚════════════════════════════════════════════════════════════╝
*/

globalThis.ChimeraUpdate = (() => {
    'use strict';

    const RELEASES_URL = 'https://api.github.com/repos/ChimeraGaming/Chromium-Based-Web-Extensions/releases?per_page=100';
    const RELEASE_PAGE_PREFIX = 'https://github.com/ChimeraGaming/';
    const STATE_KEY = 'chimera_folders_state';
    const UPDATE_KEY = 'chimera_update';
    const CHECK_INTERVAL = 12 * 60 * 60 * 1000;
    const RETRY_INTERVAL = 60 * 60 * 1000;
    const LATER_INTERVAL = 24 * 60 * 60 * 1000;

    const NAME_PATTERN = /^\s*chimera[\s_-]*folders(?![a-z])/i;
    const ADDON_PATTERN = /add[\s_-]?on/i;

    function readVersion(text) {
        const match = String(text || '').match(/\d+(?:\.\d+)*/);
        return match ? match[0] : '';
    }

    function compareVersions(left, right) {
        const a = left.split('.').map(Number);
        const b = right.split('.').map(Number);
        for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
            const difference = (a[index] || 0) - (b[index] || 0);
            if (difference) {
                return Math.sign(difference);
            }
        }
        return 0;
    }

    function findNewest(releases) {
        return (Array.isArray(releases) ? releases : [])
            .filter((release) => (
                release &&
                !release.draft &&
                !release.prerelease &&
                [release.name, release.tag_name].some((text) => NAME_PATTERN.test(text || '')) &&
                ![release.name, release.tag_name].some((text) => ADDON_PATTERN.test(text || '')) &&
                String(release.html_url).startsWith(RELEASE_PAGE_PREFIX)
            ))
            .map((release) => ({ version: readVersion(release.tag_name), url: release.html_url }))
            .filter((release) => release.version)
            .sort((left, right) => compareVersions(right.version, left.version))[0] || null;
    }

    async function read(key) {
        return (await chrome.storage.local.get([key]))[key];
    }

    async function save(changes) {
        await chrome.storage.local.set({ [UPDATE_KEY]: { ...(await read(UPDATE_KEY)), ...changes } });
    }

    async function getStatus() {
        const saved = (await read(UPDATE_KEY)) || {};
        const current = chrome.runtime.getManifest().version;
        const available = Boolean(saved.version) && compareVersions(saved.version, current) > 0;
        return {
            current,
            available,
            version: saved.version || '',
            url: saved.url || '',
            checkedAt: saved.checkedAt || 0,
            error: saved.error || '',
            show: available && saved.skipped !== saved.version && Date.now() > (saved.laterUntil || 0)
        };
    }

    async function check(force) {
        const state = await read(STATE_KEY);
        const turnedOff = Boolean(state && state.settings && state.settings.checkForUpdates === false);
        if (turnedOff && !force) {
            return { ...(await getStatus()), show: false };
        }

        const saved = (await read(UPDATE_KEY)) || {};
        if (!force && Date.now() < (saved.nextCheck || 0)) {
            return getStatus();
        }

        try {
            const response = await fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
            if (!response.ok) {
                throw new Error(`GitHub answered ${response.status}`);
            }

            const newest = findNewest(await response.json());
            await save({
                version: newest ? newest.version : '',
                url: newest ? newest.url : '',
                checkedAt: Date.now(),
                nextCheck: Date.now() + CHECK_INTERVAL,
                error: ''
            });
        } catch (error) {
            await save({ nextCheck: Date.now() + RETRY_INTERVAL, error: 'Could not reach GitHub to check for updates.' });
        }

        return getStatus();
    }

    const actions = {
        'chimera-update-check': (message) => check(message.force === true),
        'chimera-update-later': () => save({ laterUntil: Date.now() + LATER_INTERVAL }),
        'chimera-update-skip': async () => save({ skipped: (await getStatus()).version })
    };

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        const action = message && Object.prototype.hasOwnProperty.call(actions, message.type) ? actions[message.type] : null;
        if (!action) {
            return undefined;
        }

        action(message).then(
            (result) => sendResponse({ ok: true, result }),
            (error) => sendResponse({ ok: false, error: error.message })
        );
        return true;
    });

    return { findNewest, compareVersions };
})();
