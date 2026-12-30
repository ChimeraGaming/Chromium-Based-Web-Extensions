/*
╔════════════════════════════════════════════════════════════╗
║ TRAKT WATCHED MARKS                                      ║
╚════════════════════════════════════════════════════════════╝
*/

globalThis.ChimeraTrakt = (() => {
    'use strict';

    const API = 'https://api.trakt.tv';
    const AUTH = 'https://auth.trakt.tv';
    const ACCOUNT_KEY = 'chimera_trakt_account';
    const MARKS_KEY = 'chimera_trakt_marks';
    const STATUS_KEY = 'chimera_trakt_status';
    const SYNC_INTERVAL = 15 * 60 * 1000;
    const MAX_PAGES = 200;
    let activeSync = null;

    async function read(key) {
        return (await chrome.storage.local.get([key]))[key] || null;
    }

    function postAuth(path, body) {
        return fetch(`${AUTH}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
    }

    function toAccount(clientId, token) {
        const seconds = Number(token.expires_in) || 7 * 24 * 60 * 60;
        return {
            clientId,
            accessToken: token.access_token,
            refreshToken: token.refresh_token,
            expiresAt: Date.now() + seconds * 1000
        };
    }

    async function connect(clientId) {
        const response = await postAuth('/oauth/device/code', { client_id: clientId });
        if (!response.ok) {
            throw new Error([400, 401, 403].includes(response.status)
                ? 'Trakt did not accept that Client ID.'
                : `Trakt answered with error ${response.status}. Try again later.`);
        }

        const code = await response.json();
        return {
            deviceCode: code.device_code,
            userCode: code.user_code,
            url: code.verification_url,
            interval: Number(code.interval) || 5,
            expiresIn: Number(code.expires_in) || 600
        };
    }

    async function poll(clientId, deviceCode) {
        const response = await postAuth('/oauth/device/token', { client_id: clientId, code: deviceCode });
        if (response.ok) {
            await chrome.storage.local.set({
                [ACCOUNT_KEY]: toAccount(clientId, await response.json()),
                [STATUS_KEY]: { connected: true, lastSync: 0, error: '' }
            });
            return 'connected';
        }

        if (response.status === 400) {
            const { error } = await response.json().catch(() => ({}));
            if (!error || error === 'authorization_pending') {
                return 'waiting';
            }
            if (error === 'slow_down') {
                return 'slower';
            }
        }

        if (response.status === 429) {
            return 'slower';
        }

        throw new Error(response.status === 418
            ? 'The connection was declined on Trakt.'
            : 'The Trakt code expired or did not work. Try again.');
    }

    async function disconnect() {
        const account = await read(ACCOUNT_KEY);
        await chrome.storage.local.remove([ACCOUNT_KEY, MARKS_KEY, STATUS_KEY]);
        if (account) {
            await postAuth('/oauth/revoke', { token: account.accessToken, client_id: account.clientId }).catch(() => {});
        }
    }

    async function getAccount() {
        const account = await read(ACCOUNT_KEY);
        if (!account || account.expiresAt - Date.now() > 60 * 60 * 1000) {
            return account;
        }

        const response = await postAuth('/oauth/token', {
            client_id: account.clientId,
            refresh_token: account.refreshToken,
            redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
            grant_type: 'refresh_token'
        });
        if ([400, 401, 403].includes(response.status)) {
            throw new Error('Trakt needs you to connect again.');
        }
        if (!response.ok) {
            throw new Error(`Trakt answered with error ${response.status}.`);
        }

        const nextAccount = toAccount(account.clientId, await response.json());
        await chrome.storage.local.set({ [ACCOUNT_KEY]: nextAccount });
        return nextAccount;
    }

    async function get(account, path) {
        const response = await fetch(`${API}${path}`, {
            headers: {
                'Content-Type': 'application/json',
                'trakt-api-version': '2',
                'trakt-api-key': account.clientId,
                Authorization: `Bearer ${account.accessToken}`
            }
        });
        if (response.status === 401) {
            throw new Error('Trakt needs you to connect again.');
        }
        if (!response.ok) {
            throw new Error(`Trakt answered with error ${response.status}.`);
        }
        return response;
    }

    async function getAll(account, path, limit) {
        const entries = [];
        for (let page = 1; page <= MAX_PAGES; page += 1) {
            const response = await get(account, `${path}${path.includes('?') ? '&' : '?'}page=${page}&limit=${limit}`);
            const batch = await response.json();
            entries.push(...batch);
            const pageCount = Number(response.headers.get('X-Pagination-Page-Count')) || 1;
            if (!batch.length || page >= pageCount) {
                break;
            }
        }
        return entries;
    }

    function wasSeen(episode) {
        if (typeof episode.completed === 'boolean') {
            return episode.completed;
        }
        return episode.plays === undefined || episode.plays > 0;
    }

    function buildMarks(movies, shows) {
        const marks = { movies: {}, shows: {} };

        movies.forEach((entry) => {
            const id = entry.movie && entry.movie.ids && entry.movie.ids.imdb;
            if (id) {
                marks.movies[id] = 1;
            }
        });

        shows.forEach((entry) => {
            const id = entry.show && entry.show.ids && entry.show.ids.imdb;
            if (!id) {
                return;
            }

            const seen = {};
            (entry.seasons || []).forEach((season) => {
                const numbers = (season.episodes || []).filter(wasSeen).map((episode) => episode.number);
                if (numbers.length) {
                    seen[season.number] = numbers;
                }
            });
            marks.shows[id] = { aired: Number(entry.show.aired_episodes) || 0, seen };
        });

        return marks;
    }

    async function runSync(force) {
        const status = await read(STATUS_KEY);
        if (!status || !status.connected) {
            return { connected: false };
        }

        if (!force && Date.now() - (status.lastTry || 0) < SYNC_INTERVAL) {
            return status;
        }

        const next = { ...status, lastTry: Date.now(), error: '' };
        try {
            const account = await getAccount();
            const activity = await (await get(account, '/sync/last_activities')).json();
            const stamp = [activity.movies, activity.episodes].map((entry) => (entry && entry.watched_at) || '').join('|');
            if (force || stamp !== status.stamp || Date.now() - status.lastFull > 24 * 60 * 60 * 1000) {
                const movies = await getAll(account, '/sync/watched/movies', 250);
                const shows = await getAll(account, '/sync/watched/shows?extended=progress', 100);
                const marks = buildMarks(movies, shows);
                await chrome.storage.local.set({ [MARKS_KEY]: marks });
                next.stamp = stamp;
                next.lastFull = Date.now();
                next.movies = Object.keys(marks.movies).length;
                next.shows = Object.keys(marks.shows).length;
            }
            next.lastSync = Date.now();
        } catch (error) {
            next.error = error instanceof TypeError ? 'Could not reach Trakt.' : error.message;
        }

        if (!(await read(ACCOUNT_KEY))) {
            await chrome.storage.local.remove([MARKS_KEY, STATUS_KEY]);
            return { connected: false };
        }

        await chrome.storage.local.set({ [STATUS_KEY]: next });
        return next;
    }

    function sync(force) {
        if (!activeSync) {
            activeSync = runSync(force).finally(() => {
                activeSync = null;
            });
        }
        return activeSync;
    }

    const actions = {
        'chimera-trakt-connect': (message) => connect(message.clientId),
        'chimera-trakt-poll': (message) => poll(message.clientId, message.deviceCode),
        'chimera-trakt-sync': (message) => sync(message.force === true),
        'chimera-trakt-disconnect': () => disconnect()
    };

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        const action = message && Object.prototype.hasOwnProperty.call(actions, message.type) ? actions[message.type] : null;
        if (!action) {
            return undefined;
        }

        action(message).then(
            (result) => sendResponse({ ok: true, result }),
            (error) => sendResponse({
                ok: false,
                error: error instanceof TypeError ? 'Could not reach Trakt.' : error.message
            })
        );
        return true;
    });

    return { buildMarks };
})();
