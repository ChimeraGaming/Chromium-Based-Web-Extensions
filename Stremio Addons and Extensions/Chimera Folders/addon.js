/**
 * Stremio Addon - Chimera Folders
 * Version: 5.0.0
 * Description: Enhances Stremio Web with customizable folders, edit tools, shared extension storage, and backup tools.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

(function () {
    'use strict';

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ BOOT GUARD AND CORE STATE                                ║
    ╚════════════════════════════════════════════════════════════╝
    */

    if (window.__chimeraFoldersLoaded) {
        return;
    }
    window.__chimeraFoldersLoaded = true;

    const Shared = globalThis.ChimeraShared;
    const APP_VERSION = chrome.runtime.getManifest().version;
    const LEGACY_STORAGE_KEY = 'streamio_folders';
    const LEGACY_MASTER_KEY = 'chimera_folders_master';
    const STORAGE_KEY = Shared.STATE_KEY;
    const TRAKT_MARKS_KEY = 'chimera_trakt_marks';
    const TRAKT_STATUS_KEY = 'chimera_trakt_status';
    const SORT_MODES = [
        ['manual', 'My order'],
        ['az', 'A to Z'],
        ['newest', 'Newest first'],
        ['unwatched', 'Unwatched first']
    ];
    const FOLDER_ICONS = [
        '\u{1F3AC}', '\u{1F4FA}', '\u{1F37F}', '\u2B50', '\u2764\uFE0F', '\u{1F525}', '\u{1F602}', '\u{1F47B}',
        '\u{1F680}', '\u{1F9D9}', '\u{1F50D}', '\u{1F4A5}', '\u{1F3AD}', '\u{1F496}', '\u{1F9F8}', '\u{1F46A}',
        '\u{1F338}', '\u{1F384}', '\u{1F383}', '\u{1F3C6}', '\u{1F3B5}', '\u{1F30D}', '\u{1F4DA}', '\u23F0'
    ];
    const DRAG_MIME = 'application/x-chimera-folders-drag';
    const DEFAULT_SETTINGS = {
        sidebarMinimized: false,
        layoutMode: 'sidebar-left',
        autoHideFullscreen: true,
        showQuickAdd: true,
        showPosters: true,
        showWatchMarks: true,
        sortMode: 'manual',
        masterCredentialType: '',
        masterCredentialHash: '',
        masterVault: null,
        allowDeleteLockedFoldersWithoutPin: false,
        useMasterCredentialForNewLocks: false,
        bypassShowPopups: false,
        checkForUpdates: true,
        lastAddTargetFolderId: null
    };
    const DEFAULT_STATS = {
        showsWatched: 0,
        moviesWatched: 0,
        totalWatchSeconds: 0,
        updatedAt: ''
    };
    const LOCKED_GLYPH = '\uD83D\uDD12';
    const ACTIVE_PROFILE_KEY = 'chimera_folders_profile';
    const ALL_PROFILES = 'all';

    let appState = createDefaultState();
    let sidebar;
    let folderList;
    let searchInput;
    let editToggleButton;
    let launcherButton;
    let isEditMode = false;
    let searchQuery = '';
    let searchTimeoutId = 0;
    let activeDragPayload = null;
    let watchHistory = new Map();
    let quickAddButton;
    let quickAddSelection = null;
    let lastRenderKey = '';
    let lastLegacyFolders = '';
    let sidebarPlaybackHidden = false;
    let panelClosed = false;
    const unlockedFolderIds = new Set();
    const folderKeys = new Map();
    const sealCache = new Map();
    const ownWriteIds = new Set();
    let writeQueue = Promise.resolve();
    let traktMarks = { movies: {}, shows: {} };
    let traktStatus = {};
    const showEpisodes = new Map();
    const watchedEpisodes = new Map();
    const showObserver = new IntersectionObserver((entries) => {
        entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
            showObserver.unobserve(entry.target);
            loadShowEpisodes(entry.target.dataset.showId);
        });
    });
    let panelDragState = {
        active: false,
        pointerId: null,
        offsetX: 0,
        offsetY: 0,
        startLeft: 0,
        startTop: 0
    };
    let launcherDragState = {
        active: false,
        pointerId: null,
        offsetX: 0,
        offsetY: 0,
        startX: 0,
        startY: 0,
        moved: false,
        suppressClick: false
    };
    let windowPosition = {
        left: 88,
        top: 96
    };
    let launcherPositions = {
        'sidebar-left': {
            left: 58,
            top: 84,
            custom: false
        },
        'sidebar-right': {
            left: null,
            top: 84,
            custom: false
        },
        'folder-view': {
            left: 20,
            top: 20,
            custom: false
        },
        'compact-folder-view': {
            left: 20,
            top: 20,
            custom: false
        }
    };
    const trackedVideos = new WeakSet();

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ DATA SHAPE AND NORMALIZATION                             ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function createDefaultState() {
        return {
            version: APP_VERSION,
            folders: [],
            settings: { ...DEFAULT_SETTINGS },
            stats: { ...DEFAULT_STATS }
        };
    }

    function getSafeText(value, fallback) {
        if (typeof value !== 'string') {
            return fallback;
        }

        const trimmed = value.trim();
        return trimmed || fallback;
    }

    function getSafeBoolean(value, fallback) {
        if (value === true || value === false) {
            return value;
        }

        if (typeof value === 'string') {
            const normalized = value.trim().toLowerCase();
            if (normalized === 'true') {
                return true;
            }

            if (normalized === 'false') {
                return false;
            }
        }

        return fallback;
    }

    function normalizeItems(items) {
        if (!Array.isArray(items)) {
            return [];
        }

        return items
            .map((item) => {
                if (!item || typeof item !== 'object') {
                    return null;
                }

                const url = typeof item.url === 'string' ? item.url.trim() : '';
                if (!url) {
                    return null;
                }

                const poster = typeof item.poster === 'string' && item.poster.startsWith('https://')
                    ? item.poster
                    : '';

                return {
                    title: getSafeText(item.title, 'Untitled'),
                    url,
                    ...(poster ? { poster } : {}),
                    ...(Number.isFinite(item.addedAt) ? { addedAt: item.addedAt } : {})
                };
            })
            .filter(Boolean);
    }

    function normalizeFolderLock(lock) {
        const source = lock && typeof lock === 'object' ? lock : {};
        const type = typeof source.type === 'string' ? source.type : '';
        const hash = typeof source.hash === 'string' ? source.hash.trim() : '';
        const useMasterCredential = getSafeBoolean(source.useMasterCredential, false);
        const vault = Shared.normalizeLockVault(source.vault);

        if (useMasterCredential) {
            if (!['pin4', 'pin6', 'password'].includes(type)) {
                return null;
            }

            return {
                type,
                hash: '',
                useMasterCredential: true,
                ...(vault ? { vault } : {})
            };
        }

        if (!['pin4', 'pin6', 'password'].includes(type) || !hash) {
            return null;
        }

        return {
            type,
            hash,
            useMasterCredential: false,
            ...(vault ? { vault } : {})
        };
    }

    function normalizeFolders(folders) {
        if (!Array.isArray(folders)) {
            return [];
        }

        const normalizedFolders = folders
            .map((folder, index) => {
                if (!folder || typeof folder !== 'object') {
                    return null;
                }

                const numericId = Number(folder.id);
                const numericParentId = Number(folder.parentId);
                const hasExplicitType = typeof folder.type === 'string' && folder.type.trim();
                const hasParentId = Number.isFinite(numericParentId);
                const type = hasParentId
                    ? 'folder'
                    : hasExplicitType && folder.type.trim().toLowerCase() === 'folder'
                        ? 'folder'
                        : 'profile';

                return {
                    id: Number.isFinite(numericId) ? numericId : Date.now() + index,
                    type,
                    parentId: hasParentId ? numericParentId : null,
                    name: getSafeText(folder.name, 'Untitled Folder'),
                    collapsed: getSafeBoolean(folder.collapsed, false),
                    items: normalizeItems(folder.items),
                    lock: normalizeFolderLock(folder.lock),
                    ...Shared.normalizeFolderExtras(folder)
                };
            })
            .filter(Boolean);

        const validIds = new Set(normalizedFolders.map((folder) => folder.id));

        return normalizedFolders.map((folder) => {
            if (!folder.parentId || !validIds.has(folder.parentId)) {
                return {
                    ...folder,
                    type: 'profile',
                    parentId: null
                };
            }

            return {
                ...folder,
                type: 'folder'
            };
        });
    }

    function normalizeStats(stats) {
        const source = stats && typeof stats === 'object' ? stats : {};

        return {
            showsWatched: Number.isFinite(Number(source.showsWatched))
                ? Math.max(0, Math.floor(Number(source.showsWatched)))
                : DEFAULT_STATS.showsWatched,
            moviesWatched: Number.isFinite(Number(source.moviesWatched))
                ? Math.max(0, Math.floor(Number(source.moviesWatched)))
                : DEFAULT_STATS.moviesWatched,
            totalWatchSeconds: Number.isFinite(Number(source.totalWatchSeconds))
                ? Math.max(0, Math.floor(Number(source.totalWatchSeconds)))
                : DEFAULT_STATS.totalWatchSeconds,
            updatedAt: typeof source.updatedAt === 'string'
                ? source.updatedAt
                : DEFAULT_STATS.updatedAt
        };
    }

    function normalizeSettings(settings) {
        const source = settings && typeof settings === 'object' ? settings : {};
        const layoutMode = typeof source.layoutMode === 'string'
            ? source.layoutMode
            : DEFAULT_SETTINGS.layoutMode;
        const normalized = {
            ...DEFAULT_SETTINGS,
            ...source,
            sidebarMinimized: getSafeBoolean(source.sidebarMinimized, false),
            layoutMode: ['sidebar-left', 'sidebar-right', 'folder-view', 'compact-folder-view'].includes(layoutMode)
                ? layoutMode
                : DEFAULT_SETTINGS.layoutMode,
            autoHideFullscreen: getSafeBoolean(source.autoHideFullscreen, true),
            showQuickAdd: getSafeBoolean(source.showQuickAdd, true),
            showPosters: getSafeBoolean(source.showPosters, true),
            showWatchMarks: getSafeBoolean(source.showWatchMarks, true),
            sortMode: ['manual', 'az', 'newest', 'unwatched'].includes(source.sortMode) ? source.sortMode : 'manual',
            masterCredentialType: ['pin4', 'pin6', 'password'].includes(source.masterCredentialType)
                ? source.masterCredentialType
                : '',
            masterCredentialHash: typeof source.masterCredentialHash === 'string'
                ? source.masterCredentialHash.trim()
                : '',
            masterVault: Shared.normalizeMasterVault(source.masterVault),
            allowDeleteLockedFoldersWithoutPin: getSafeBoolean(source.allowDeleteLockedFoldersWithoutPin, false),
            useMasterCredentialForNewLocks: getSafeBoolean(source.useMasterCredentialForNewLocks, false),
            bypassShowPopups: getSafeBoolean(source.bypassShowPopups, false),
            checkForUpdates: getSafeBoolean(source.checkForUpdates, true),
            lastAddTargetFolderId: Number.isFinite(Number(source.lastAddTargetFolderId))
                ? Number(source.lastAddTargetFolderId)
                : null
        };

        const lostVault = normalized.masterCredentialHash === Shared.VAULT_MARK && !normalized.masterVault;
        if (!normalized.masterCredentialType || !normalized.masterCredentialHash || lostVault) {
            normalized.masterCredentialType = '';
            normalized.masterCredentialHash = '';
            normalized.masterVault = null;
            normalized.allowDeleteLockedFoldersWithoutPin = false;
        }

        return normalized;
    }

    function normalizeState(rawState) {
        if (Array.isArray(rawState)) {
            return {
                version: APP_VERSION,
                folders: normalizeFolders(rawState),
                settings: { ...DEFAULT_SETTINGS },
                stats: { ...DEFAULT_STATS }
            };
        }

        const source = rawState && typeof rawState === 'object' ? rawState : {};

        return {
            version: typeof source.version === 'string' ? source.version : APP_VERSION,
            folders: normalizeFolders(source.folders),
            settings: normalizeSettings(source.settings),
            stats: normalizeStats(source.stats)
        };
    }

    function storageAvailable() {
        return Boolean(
            typeof chrome !== 'undefined' &&
            chrome.storage &&
            chrome.storage.local
        );
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STORAGE BRIDGE AND LEGACY MIGRATION                      ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function showToast(message, action) {
        let toast = document.getElementById('toast-message');

        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'toast-message';
            Object.assign(toast.style, {
                position: 'fixed',
                bottom: '30px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: '#2a2858',
                border: '1px solid #4a4790',
                color: '#fff',
                padding: '12px 30px',
                fontSize: '16px',
                borderRadius: '12px',
                zIndex: '10002',
                opacity: '0',
                transition: 'opacity 0.5s',
                pointerEvents: 'none'
            });
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.style.pointerEvents = action ? 'auto' : 'none';

        if (action) {
            const actionButton = document.createElement('button');
            actionButton.type = 'button';
            actionButton.textContent = action.label;
            Object.assign(actionButton.style, {
                marginLeft: '16px',
                padding: '4px 12px',
                border: '1px solid rgba(255, 255, 255, 0.6)',
                borderRadius: '6px',
                background: 'transparent',
                color: '#fff',
                font: 'inherit',
                cursor: 'pointer'
            });
            actionButton.addEventListener('click', () => {
                window.clearTimeout(showToast.timeoutId);
                toast.style.opacity = '0';
                toast.style.pointerEvents = 'none';
                actionButton.disabled = true;
                action.run();
            });
            toast.appendChild(actionButton);
        }

        toast.style.opacity = '1';
        window.clearTimeout(showToast.timeoutId);
        showToast.timeoutId = window.setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.pointerEvents = 'none';
        }, action ? 7000 : 2500);
    }

    function showPopupNotice(message, durationMs) {
        let popup = document.getElementById('popup-notice');

        if (!popup) {
            popup = document.createElement('button');
            popup.id = 'popup-notice';
            popup.type = 'button';
            Object.assign(popup.style, {
                position: 'fixed',
                left: '50%',
                bottom: '30px',
                transform: 'translateX(-50%)',
                minWidth: '240px',
                maxWidth: 'min(460px, calc(100vw - 32px))',
                padding: '12px 18px',
                borderRadius: '10px',
                border: '1px solid #8d72f5',
                background: '#6d4bea',
                color: '#ffffff',
                fontSize: '15px',
                fontWeight: '700',
                textAlign: 'center',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                zIndex: '10003',
                opacity: '0',
                cursor: 'pointer',
                transition: 'opacity 0.2s ease'
            });

            popup.addEventListener('click', () => {
                popup.style.opacity = '0';
            });

            document.body.appendChild(popup);
        }

        popup.textContent = message;
        popup.style.opacity = '1';
        window.clearTimeout(showPopupNotice.timeoutId);
        showPopupNotice.timeoutId = window.setTimeout(() => {
            popup.style.opacity = '0';
        }, Math.max(1000, Number(durationMs) || 5000));
    }

    function readLegacyFolders() {
        try {
            return JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || '[]');
        } catch (error) {
            return [];
        }
    }

    function syncLegacyFolders(savedFolders, settings) {
        try {
            const nextLegacyFolders = JSON.stringify(savedFolders);
            const master = JSON.stringify({
                masterCredentialType: settings.masterCredentialType,
                masterCredentialHash: settings.masterCredentialHash,
                masterVault: settings.masterVault
            });
            if (nextLegacyFolders + master === lastLegacyFolders) {
                return;
            }

            localStorage.setItem(LEGACY_STORAGE_KEY, nextLegacyFolders);
            localStorage.setItem(LEGACY_MASTER_KEY, master);
            lastLegacyFolders = nextLegacyFolders + master;
        } catch (error) {
        }
    }

    function readStoredState() {
        if (!storageAvailable()) {
            return normalizeState(readLegacyFolders());
        }

        return new Promise((resolve, reject) => {
            chrome.storage.local.get([STORAGE_KEY], (result) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                resolve(normalizeState(result[STORAGE_KEY]));
            });
        });
    }

    async function openState(state) {
        return {
            ...state,
            folders: normalizeFolders(await Shared.openFolders(state.folders, folderKeys, sealCache))
        };
    }

    async function getStoredState() {
        await writeQueue;
        return openState(await readStoredState());
    }

    async function writeState(state, keys) {
        const folders = await Shared.sealFolders(state.folders, keys, sealCache);
        syncLegacyFolders(folders, state.settings);

        if (!storageAvailable()) {
            return;
        }

        const writeId = crypto.randomUUID();
        ownWriteIds.add(writeId);
        await new Promise((resolve, reject) => {
            chrome.storage.local.set({ [STORAGE_KEY]: { ...state, folders, writeId } }, () => {
                if (chrome.runtime.lastError) {
                    ownWriteIds.delete(writeId);
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                resolve();
            });
        });
    }

    async function saveState(nextState) {
        appState = normalizeState(nextState);
        const state = appState;
        const keys = new Map(folderKeys);
        const write = writeQueue.then(() => writeState(state, keys));
        writeQueue = write.catch(() => {});
        await write;
        return state;
    }

    async function updateFoldersInMemory(convert) {
        let base;
        let folders;
        do {
            base = appState;
            folders = await convert(base.folders);
        } while (base !== appState);
        appState = { ...base, folders: normalizeFolders(folders) };
    }

    function openFoldersInMemory() {
        return updateFoldersInMemory((folders) => Shared.openFolders(folders, folderKeys, sealCache));
    }

    async function relockFolders(folderIds) {
        const closing = new Set();
        folderIds.forEach((folderId) => {
            const folder = getFolderById(folderId);
            [folder, ...getFolderDescendants(folderId)].forEach((entry) => {
                if (entry && hasFolderLock(entry)) {
                    closing.add(entry.id);
                }
            });
        });
        const lockIds = new Set(appState.folders
            .filter((folder) => closing.has(folder.id) && folder.lock.vault)
            .map((folder) => folder.lock.vault.id));

        closing.forEach((folderId) => unlockedFolderIds.delete(folderId));
        await updateFoldersInMemory(async (folders) => {
            const sealed = await Shared.sealFolders(folders, folderKeys, sealCache);
            return folders.map((folder, index) => {
                return sealed[index].sealed && lockIds.has(sealed[index].sealed.lockId) ? sealed[index] : folder;
            });
        });
        lockIds.forEach((lockId) => folderKeys.delete(lockId));
        sealCache.forEach((entry, folderId) => {
            if (lockIds.has(entry.sealed.lockId)) {
                sealCache.delete(folderId);
            }
        });
    }

    async function migrateLegacyStateIfNeeded() {
        const storedState = await getStoredState();
        appState = storedState;

        if (appState.folders.length > 0) {
            syncLegacyFolders(appState.folders, appState.settings);
            return;
        }

        const legacyFolders = normalizeFolders(readLegacyFolders());
        if (!legacyFolders.length) {
            return;
        }

        let master = {};
        try {
            master = JSON.parse(localStorage.getItem(LEGACY_MASTER_KEY) || '{}') || {};
        } catch (error) {
        }

        await saveState({
            version: APP_VERSION,
            folders: legacyFolders,
            settings: hasMasterCredential() ? appState.settings : { ...appState.settings, ...master },
            stats: appState.stats
        });
    }

    function normalizeMediaType(value) {
        if (typeof value !== 'string') {
            return '';
        }

        const normalized = value.trim().toLowerCase();
        if (['movie', 'film'].includes(normalized)) {
            return 'movie';
        }

        if (['series', 'show', 'tv', 'tvshow', 'tv-series'].includes(normalized)) {
            return 'show';
        }

        return '';
    }

    function getCandidateMediaType(candidate) {
        if (!candidate || typeof candidate !== 'object') {
            return '';
        }

        const sources = [
            candidate.type,
            candidate.metaType,
            candidate.contentType,
            candidate.itemType,
            candidate.kind,
            candidate.meta && candidate.meta.type,
            candidate.metaItem && candidate.metaItem.type,
            candidate.id && candidate.id.type
        ];

        for (const value of sources) {
            const mediaType = normalizeMediaType(value);
            if (mediaType) {
                return mediaType;
            }
        }

        return '';
    }

    function serializeIdentity(value) {
        if (value === null || value === undefined) {
            return '';
        }

        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            return String(value);
        }

        if (Array.isArray(value)) {
            const serializedItems = value
                .map((entry) => serializeIdentity(entry))
                .filter(Boolean);

            return serializedItems.length ? serializedItems.join('|') : '';
        }

        if (typeof value === 'object') {
            const preferredKeys = ['id', 'type', 'videoId', 'season', 'episode', 'imdb_id', 'imdbId'];
            const pickedEntries = preferredKeys
                .filter((key) => Object.prototype.hasOwnProperty.call(value, key))
                .map((key) => [key, value[key]]);

            if (pickedEntries.length) {
                return pickedEntries
                    .map(([key, entryValue]) => `${key}:${serializeIdentity(entryValue)}`)
                    .join('|');
            }

            return Object.keys(value)
                .sort()
                .map((key) => `${key}:${serializeIdentity(value[key])}`)
                .join('|');
        }

        return '';
    }

    function getCandidateIdentity(candidate) {
        if (!candidate || typeof candidate !== 'object') {
            return '';
        }

        const sources = [
            candidate.id,
            candidate._id,
            candidate.metaId,
            candidate.imdbId,
            candidate.imdb_id,
            candidate.meta && candidate.meta.id,
            candidate.metaItem && candidate.metaItem.id
        ];

        for (const value of sources) {
            const identity = serializeIdentity(value);
            if (identity) {
                return identity;
            }
        }

        return '';
    }

    function getStateContainer(candidate) {
        if (candidate && candidate.state && typeof candidate.state === 'object') {
            return candidate.state;
        }

        return candidate;
    }

    function getNumericFieldValue(sources, fieldNames) {
        for (const source of sources) {
            if (!source || typeof source !== 'object') {
                continue;
            }

            for (const fieldName of fieldNames) {
                if (!Object.prototype.hasOwnProperty.call(source, fieldName)) {
                    continue;
                }

                const numericValue = Number(source[fieldName]);
                if (Number.isFinite(numericValue) && numericValue > 0) {
                    return {
                        value: numericValue,
                        field: fieldName
                    };
                }
            }
        }

        return {
            value: 0,
            field: ''
        };
    }

    function getFieldValue(sources, fieldNames) {
        for (const source of sources) {
            if (!source || typeof source !== 'object') {
                continue;
            }

            for (const fieldName of fieldNames) {
                if (!Object.prototype.hasOwnProperty.call(source, fieldName)) {
                    continue;
                }

                const value = source[fieldName];
                if (value !== null && value !== undefined && value !== '') {
                    return value;
                }
            }
        }

        return null;
    }

    function hasWatchedBitField(value) {
        if (typeof value === 'string') {
            return /[1-9a-f]/i.test(value);
        }

        if (Array.isArray(value)) {
            return value.some(Boolean);
        }

        if (typeof value === 'number') {
            return value > 0;
        }

        return Boolean(value && typeof value === 'object' && Object.keys(value).length > 0);
    }

    function buildWatchCandidate(candidate) {
        const mediaType = getCandidateMediaType(candidate);
        const identity = getCandidateIdentity(candidate);

        if (!mediaType || !identity) {
            return null;
        }

        const stateContainer = getStateContainer(candidate);
        const sources = [stateContainer, candidate];
        const durationSample = getNumericFieldValue(sources, [
            'overallTimeWatched',
            'overall_time_watched',
            'timeWatched',
            'time_watched',
            'timeOffset',
            'time_offset'
        ]);
        const timesWatched = getNumericFieldValue(sources, [
            'timesWatched',
            'times_watched',
            'watchedCount',
            'watchCount'
        ]).value;
        const watchedFlag = Boolean(getFieldValue(sources, ['watched', 'isWatched']));
        const watchedBits = getFieldValue(sources, [
            'watchedBitField',
            'watchedBitfield',
            'watchedVideos',
            'videosWatched'
        ]);
        const lastWatched = getFieldValue(sources, [
            'lastWatched',
            'last_watched',
            'lastVideoId',
            'last_video_id'
        ]);
        const watched = mediaType === 'movie'
            ? watchedFlag || timesWatched > 0
            : watchedFlag || timesWatched > 0 || hasWatchedBitField(watchedBits);
        const hasActivity = watched || durationSample.value > 0 || Boolean(lastWatched);

        if (!hasActivity) {
            return null;
        }

        return {
            key: `${mediaType}:${identity}`,
            mediaType,
            watched,
            durationRaw: durationSample.value,
            durationField: durationSample.field
        };
    }

    function walkJsonTree(node, visitor, seenObjects) {
        if (!node || typeof node !== 'object') {
            return;
        }

        if (seenObjects.has(node)) {
            return;
        }

        seenObjects.add(node);
        visitor(node);

        if (Array.isArray(node)) {
            node.forEach((entry) => {
                walkJsonTree(entry, visitor, seenObjects);
            });
            return;
        }

        Object.values(node).forEach((value) => {
            walkJsonTree(value, visitor, seenObjects);
        });
    }

    function sampleLooksLikeMilliseconds(sample) {
        if (!sample || !Number.isFinite(sample.value) || sample.value <= 0) {
            return false;
        }

        const fieldName = sample.field.toLowerCase();
        if (fieldName.includes('offset')) {
            return sample.value > 43200;
        }

        if (fieldName.includes('overall')) {
            return sample.value > 432000;
        }

        return sample.value > 432000;
    }

    function convertSampleToSeconds(sample, useMilliseconds) {
        if (!sample || !Number.isFinite(sample.value) || sample.value <= 0) {
            return 0;
        }

        if (useMilliseconds) {
            return Math.max(0, Math.floor(sample.value / 1000));
        }

        return Math.max(0, Math.floor(sample.value));
    }

    function collectWatchStats() {
        const candidates = new Map();
        const durationSamples = [];

        for (let index = 0; index < localStorage.length; index += 1) {
            const key = localStorage.key(index);
            if (!key) {
                continue;
            }

            let parsedValue;

            try {
                parsedValue = JSON.parse(localStorage.getItem(key) || '');
            } catch (error) {
                continue;
            }

            walkJsonTree(parsedValue, (node) => {
                const watchCandidate = buildWatchCandidate(node);
                if (!watchCandidate) {
                    return;
                }

                const previousCandidate = candidates.get(watchCandidate.key);
                if (previousCandidate) {
                    previousCandidate.watched = previousCandidate.watched || watchCandidate.watched;

                    if (watchCandidate.durationRaw > previousCandidate.durationRaw) {
                        previousCandidate.durationRaw = watchCandidate.durationRaw;
                        previousCandidate.durationField = watchCandidate.durationField;
                    }

                    return;
                }

                candidates.set(watchCandidate.key, watchCandidate);
                if (watchCandidate.durationRaw > 0) {
                    durationSamples.push({
                        value: watchCandidate.durationRaw,
                        field: watchCandidate.durationField || ''
                    });
                }
            }, new WeakSet());
        }

        const populatedSamples = durationSamples.filter((sample) => sample.value > 0);
        const millisecondVotes = populatedSamples.filter((sample) => sampleLooksLikeMilliseconds(sample)).length;
        const useMilliseconds = populatedSamples.length > 0 && millisecondVotes >= Math.ceil(populatedSamples.length / 2);

        let showsWatched = 0;
        let moviesWatched = 0;
        let totalWatchSeconds = 0;

        candidates.forEach((candidate) => {
            if (candidate.watched) {
                if (candidate.mediaType === 'movie') {
                    moviesWatched += 1;
                } else {
                    showsWatched += 1;
                }
            }

            totalWatchSeconds += convertSampleToSeconds({
                value: candidate.durationRaw,
                field: candidate.durationField
            }, useMilliseconds);
        });

        return normalizeStats({
            showsWatched,
            moviesWatched,
            totalWatchSeconds,
            updatedAt: new Date().toISOString()
        });
    }

    function statsChanged(leftStats, rightStats) {
        return (
            leftStats.showsWatched !== rightStats.showsWatched ||
            leftStats.moviesWatched !== rightStats.moviesWatched ||
            leftStats.totalWatchSeconds !== rightStats.totalWatchSeconds
        );
    }

    async function refreshWatchStats() {
        const nextStats = collectWatchStats();
        if (!statsChanged(appState.stats, nextStats)) {
            return;
        }

        await saveState({
            ...appState,
            stats: nextStats
        });
    }

    function startWatchStatsSync() {
        const syncStats = () => {
            refreshWatchHistory();
            renderFolders();
            updateTraktStatus();
            refreshWatchStats().catch(() => {
            });
            requestTraktSync();
            Shared.addBackup('Daily', true).catch(() => {
            });
        };

        window.setTimeout(syncStats, 900);
        window.addEventListener('focus', syncStats);
        window.addEventListener('hashchange', () => {
            window.setTimeout(syncStats, 400);
        });
        window.setInterval(() => {
            if (!document.hidden) {
                syncStats();
            }
        }, 60000);
    }

    function getCredentialLabel(type) {
        if (type === 'pin4') {
            return '4 Digit PIN';
        }

        if (type === 'pin6') {
            return '6 Digit PIN';
        }

        if (type === 'password') {
            return 'Password';
        }

        return 'Master PIN';
    }

    function getCredentialFieldLabel(type) {
        if (type === 'password') {
            return 'Password';
        }

        return 'PIN';
    }

    function getCredentialPlaceholder(type) {
        if (type === 'pin4') {
            return '4 digits';
        }

        if (type === 'pin6') {
            return '6 digits';
        }

        return 'Up to 32 characters';
    }

    function getCredentialMaxLength(type) {
        if (type === 'pin4') {
            return 4;
        }

        if (type === 'pin6') {
            return 6;
        }

        return 32;
    }

    function validateCredential(type, value) {
        const secret = typeof value === 'string' ? value.trim() : '';
        if (!secret) {
            return `Enter a ${getCredentialFieldLabel(type).toLowerCase()}.`;
        }

        if (type === 'pin4' && !/^\d{4}$/.test(secret)) {
            return 'Use exactly 4 digits.';
        }

        if (type === 'pin6' && !/^\d{6}$/.test(secret)) {
            return 'Use exactly 6 digits.';
        }

        if (type === 'password' && secret.length > 32) {
            return 'Passwords can be up to 32 characters.';
        }

        return '';
    }

    async function secretMatchesHash(secret, hash) {
        if (!hash) {
            return false;
        }

        return (await Shared.hashSecret(secret.trim())) === hash;
    }

    function hasMasterCredential() {
        return Boolean(appState.settings.masterCredentialType && appState.settings.masterCredentialHash);
    }

    function hasFolderLock(folder) {
        return Boolean(
            folder &&
            folder.lock &&
            folder.lock.type &&
            (folder.lock.useMasterCredential || folder.lock.hash)
        );
    }

    function isFolderUsingMasterLock(folder) {
        return Boolean(folder && folder.lock && folder.lock.useMasterCredential);
    }

    function getFolderLockType(folder) {
        if (!hasFolderLock(folder)) {
            return '';
        }

        if (isFolderUsingMasterLock(folder) && appState.settings.masterCredentialType) {
            return appState.settings.masterCredentialType;
        }

        return folder.lock.type;
    }

    function getFolderLockHash(folder) {
        if (!hasFolderLock(folder)) {
            return '';
        }

        if (isFolderUsingMasterLock(folder)) {
            return appState.settings.masterCredentialHash || '';
        }

        return folder.lock.hash;
    }

    function isFolderUnlocked(folderId) {
        return unlockedFolderIds.has(folderId);
    }

    function getFolderLockSignature(folder, settings) {
        if (!folder || !folder.lock || !folder.lock.type) {
            return '';
        }

        if (folder.lock.vault) {
            return `vault:${folder.lock.vault.id}`;
        }

        if (folder.lock.useMasterCredential) {
            const masterType = settings && settings.masterCredentialType
                ? settings.masterCredentialType
                : folder.lock.type;
            const masterHash = settings && settings.masterCredentialHash
                ? settings.masterCredentialHash
                : '';
            return `master:${masterType}:${masterHash}`;
        }

        return `folder:${folder.lock.type}:${folder.lock.hash}`;
    }

    function syncUnlockedFolderIds(previousFolders, nextFolders, previousSettings, nextSettings) {
        const nextLockMap = new Map(
            nextFolders.map((folder) => [folder.id, getFolderLockSignature(folder, nextSettings)])
        );

        Array.from(unlockedFolderIds).forEach((folderId) => {
            const previousFolder = previousFolders.find((folder) => folder.id === folderId);
            const nextLockSignature = nextLockMap.get(folderId) || '';
            const previousLockSignature = getFolderLockSignature(previousFolder, previousSettings);

            if (!nextLockSignature || previousLockSignature !== nextLockSignature) {
                unlockedFolderIds.delete(folderId);
            }
        });

        const lockIds = new Set(nextFolders
            .filter((folder) => unlockedFolderIds.has(folder.id) && folder.lock.vault)
            .map((folder) => folder.lock.vault.id));
        folderKeys.forEach((key, lockId) => {
            if (!lockIds.has(lockId)) {
                folderKeys.delete(lockId);
            }
        });
    }

    function createDialogShell(title, description) {
        const backdrop = document.createElement('div');
        backdrop.className = 'picker-backdrop';

        const box = document.createElement('div');
        box.className = 'picker-box dialog-box';

        const heading = document.createElement('h3');
        heading.textContent = title;
        box.appendChild(heading);

        if (description) {
            const details = document.createElement('p');
            details.className = 'dialog-description';
            details.textContent = description;
            box.appendChild(details);
        }

        const error = document.createElement('div');
        error.className = 'dialog-error';
        box.appendChild(error);

        backdrop.appendChild(box);

        return {
            backdrop,
            box,
            setError(message) {
                error.textContent = message || '';
                error.classList.toggle('visible', Boolean(message));
            }
        };
    }

    function showChoiceDialog(title, description, choices) {
        return new Promise((resolve) => {
            const dialog = createDialogShell(title, description);
            const buttonList = document.createElement('div');
            buttonList.className = 'picker-button-list';

            const closeDialog = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };

            choices.forEach((choice) => {
                const button = document.createElement('button');
                button.className = 'picker-action';
                button.type = 'button';
                button.textContent = choice.label;
                button.addEventListener('click', () => {
                    closeDialog(choice.value);
                });
                buttonList.appendChild(button);
            });

            const cancelButton = document.createElement('button');
            cancelButton.className = 'picker-cancel';
            cancelButton.type = 'button';
            cancelButton.textContent = 'Cancel';
            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            dialog.box.appendChild(buttonList);
            dialog.box.appendChild(cancelButton);
            document.body.appendChild(dialog.backdrop);
        });
    }

    async function showConfirmDialog(title, description, confirmLabel) {
        const result = await showChoiceDialog(title, description, [
            {
                label: confirmLabel || 'Confirm',
                value: 'confirm'
            }
        ]);

        return result === 'confirm';
    }

    async function confirmShowRemoval(folderName, itemTitle) {
        if (appState.settings.bypassShowPopups) {
            return true;
        }

        return showConfirmDialog(
            'Remove Saved Title',
            `Remove "${itemTitle}" from "${folderName}"?`,
            'Remove'
        );
    }

    function showCredentialSetupDialog(title, description, initialType) {
        return new Promise((resolve) => {
            const dialog = createDialogShell(title, description);
            const form = document.createElement('form');
            form.className = 'dialog-form';

            const typeField = document.createElement('div');
            typeField.className = 'dialog-field';
            const typeLabel = document.createElement('span');
            typeLabel.textContent = 'Security Type';
            const typeNote = document.createElement('div');
            typeNote.className = 'dialog-helper dialog-type-note';
            typeNote.textContent = 'Pick a lock type below. You can switch between them before saving.';
            const typeGrid = document.createElement('div');
            typeGrid.className = 'dialog-type-grid';
            let selectedType = initialType || 'pin4';
            const typeButtons = [];

            [
                {
                    type: 'pin4',
                    copy: 'Quick 4 digit lock'
                },
                {
                    type: 'pin6',
                    copy: 'Stronger 6 digit lock'
                },
                {
                    type: 'password',
                    copy: 'Up to 32 characters'
                }
            ].forEach((entry) => {
                const button = document.createElement('button');
                button.className = 'dialog-type-option';
                button.type = 'button';
                button.dataset.type = entry.type;

                const titleNode = document.createElement('span');
                titleNode.className = 'dialog-type-option-title';
                titleNode.textContent = getCredentialLabel(entry.type);

                const copyNode = document.createElement('span');
                copyNode.className = 'dialog-type-option-copy';
                copyNode.textContent = entry.copy;

                button.appendChild(titleNode);
                button.appendChild(copyNode);
                button.addEventListener('click', () => {
                    selectedType = entry.type;
                    applyTypeLabels();
                });

                typeButtons.push(button);
                typeGrid.appendChild(button);
            });

            typeField.appendChild(typeLabel);
            typeField.appendChild(typeNote);
            typeField.appendChild(typeGrid);

            const secretField = document.createElement('label');
            secretField.className = 'dialog-field';
            const secretLabel = document.createElement('span');
            const secretInput = document.createElement('input');
            secretInput.className = 'dialog-input';
            secretInput.type = 'password';
            secretInput.autocomplete = 'off';

            const confirmField = document.createElement('label');
            confirmField.className = 'dialog-field';
            const confirmLabel = document.createElement('span');
            const confirmInput = document.createElement('input');
            confirmInput.className = 'dialog-input';
            confirmInput.type = 'password';
            confirmInput.autocomplete = 'off';

            const helper = document.createElement('div');
            helper.className = 'dialog-helper';

            const applyTypeLabels = () => {
                const type = selectedType;
                const fieldLabel = getCredentialFieldLabel(type);
                const placeholder = getCredentialPlaceholder(type);
                const maxLength = getCredentialMaxLength(type);

                typeButtons.forEach((button) => {
                    button.classList.toggle('active', button.dataset.type === type);
                });
                secretLabel.textContent = fieldLabel;
                confirmLabel.textContent = `Confirm ${fieldLabel}`;
                secretInput.placeholder = placeholder;
                confirmInput.placeholder = placeholder;
                secretInput.maxLength = maxLength;
                confirmInput.maxLength = maxLength;
                secretInput.inputMode = type === 'password' ? 'text' : 'numeric';
                confirmInput.inputMode = type === 'password' ? 'text' : 'numeric';
                helper.textContent = type === 'password'
                    ? 'Passwords can be up to 32 characters.'
                    : `Use exactly ${maxLength} digits.`;
            };

            applyTypeLabels();

            secretField.appendChild(secretLabel);
            secretField.appendChild(secretInput);
            confirmField.appendChild(confirmLabel);
            confirmField.appendChild(confirmInput);

            const actionRow = document.createElement('div');
            actionRow.className = 'dialog-actions';

            const saveButton = document.createElement('button');
            saveButton.className = 'picker-action';
            saveButton.type = 'submit';
            saveButton.textContent = 'Save';

            const cancelButton = document.createElement('button');
            cancelButton.className = 'picker-cancel dialog-inline-cancel';
            cancelButton.type = 'button';
            cancelButton.textContent = 'Cancel';

            const closeDialog = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };

            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            form.addEventListener('submit', (event) => {
                event.preventDefault();

                const type = selectedType;
                const secret = secretInput.value.trim();
                const confirm = confirmInput.value.trim();
                const error = validateCredential(type, secret);
                if (error) {
                    dialog.setError(error);
                    return;
                }

                if (secret !== confirm) {
                    dialog.setError('The entries do not match.');
                    return;
                }

                closeDialog({
                    type,
                    secret
                });
            });

            actionRow.appendChild(saveButton);
            actionRow.appendChild(cancelButton);
            form.appendChild(typeField);
            form.appendChild(secretField);
            form.appendChild(confirmField);
            form.appendChild(helper);
            form.appendChild(actionRow);
            dialog.box.appendChild(form);
            document.body.appendChild(dialog.backdrop);
            secretInput.focus();
        });
    }

    function showSecretEntryDialog(title, description, type) {
        return new Promise((resolve) => {
            const dialog = createDialogShell(title, description);
            const form = document.createElement('form');
            form.className = 'dialog-form';

            const secretField = document.createElement('label');
            secretField.className = 'dialog-field';
            const secretLabel = document.createElement('span');
            secretLabel.textContent = getCredentialFieldLabel(type);
            const secretInput = document.createElement('input');
            secretInput.className = 'dialog-input';
            secretInput.type = 'password';
            secretInput.autocomplete = 'off';
            secretInput.placeholder = `${getCredentialPlaceholder(type)} or master credential`;
            secretInput.maxLength = 32;
            secretInput.inputMode = appState.settings.masterCredentialType === 'password' || type === 'password'
                ? 'text'
                : 'numeric';
            secretField.appendChild(secretLabel);
            secretField.appendChild(secretInput);

            const helper = document.createElement('div');
            helper.className = 'dialog-helper';
            helper.textContent = type === 'password'
                ? 'The master password also works here.'
                : 'The master credential also works here.';

            const actionRow = document.createElement('div');
            actionRow.className = 'dialog-actions';

            const unlockButton = document.createElement('button');
            unlockButton.className = 'picker-action';
            unlockButton.type = 'submit';
            unlockButton.textContent = 'Continue';

            const cancelButton = document.createElement('button');
            cancelButton.className = 'picker-cancel dialog-inline-cancel';
            cancelButton.type = 'button';
            cancelButton.textContent = 'Cancel';

            const closeDialog = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };

            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            form.addEventListener('submit', (event) => {
                event.preventDefault();
                const secret = secretInput.value.trim();
                if (!secret) {
                    dialog.setError(`Enter a ${getCredentialFieldLabel(type).toLowerCase()}.`);
                    return;
                }

                closeDialog(secret);
            });

            actionRow.appendChild(unlockButton);
            actionRow.appendChild(cancelButton);
            form.appendChild(secretField);
            form.appendChild(helper);
            form.appendChild(actionRow);
            dialog.box.appendChild(form);
            document.body.appendChild(dialog.backdrop);
            secretInput.focus();
        });
    }

    async function ensureMasterCredentialConfigured() {
        if (hasMasterCredential()) {
            return appState.settings.masterVault ? true : confirmOldMasterPin();
        }

        const masterSetup = await showCredentialSetupDialog(
            'Set Master Pin',
            'Choose the master override for locked folders. If you lose both the folder PIN and master PIN, the titles cannot be recovered.',
            'pin4'
        );

        if (!masterSetup) {
            return false;
        }

        const masterVault = await Shared.createMasterVault(masterSetup.secret);
        await saveState({
            ...appState,
            settings: {
                ...appState.settings,
                masterCredentialType: masterSetup.type,
                masterCredentialHash: Shared.VAULT_MARK,
                masterVault
            }
        });

        showToast('Master pin saved.');
        return true;
    }

    async function confirmOldMasterPin() {
        const secret = await showSecretEntryDialog(
            'Confirm Master Pin',
            'Enter your current master PIN to update your locks.',
            appState.settings.masterCredentialType
        );
        if (secret === null) {
            return false;
        }

        if (!(await secretMatchesHash(secret, appState.settings.masterCredentialHash))) {
            showToast('That code or password did not match.');
            return false;
        }

        await upgradeOldMaster(secret);
        return true;
    }

    async function upgradeOldMaster(secret) {
        const masterVault = await Shared.createMasterVault(secret);
        const { folders, keys } = await Shared.upgradeMasterLocks(appState.folders, masterVault);
        await saveNewLocks(folders, keys, {
            masterCredentialHash: Shared.VAULT_MARK,
            masterVault
        });
    }

    async function saveNewLocks(folders, keys, nextSettings) {
        const openIds = new Set(unlockedFolderIds);
        keys.forEach((key, lockId) => folderKeys.set(lockId, key));
        await saveState({
            ...appState,
            folders,
            settings: { ...appState.settings, ...nextSettings }
        });

        const { masterCredentialType, masterCredentialHash, masterVault } = appState.settings;
        const changed = appState.folders.filter((folder) => folder.lock && folder.lock.vault && keys.has(folder.lock.vault.id));
        for (const folder of changed) {
            await Shared.lockBackups(folder.id, folder.lock, keys.get(folder.lock.vault.id), {
                masterCredentialType,
                masterCredentialHash,
                masterVault
            });
        }

        await relockFolders(changed.filter((folder) => !openIds.has(folder.id)).map((folder) => folder.id));
        renderFolders();
    }

    async function requestFolderAccess(folder, actionLabel, options) {
        const accessOptions = options && typeof options === 'object' ? options : {};
        const alwaysPrompt = Boolean(accessOptions.alwaysPrompt);
        const keepUnlocked = accessOptions.keepUnlocked !== false;
        const lockType = getFolderLockType(folder);
        const lockHash = getFolderLockHash(folder);

        if (!hasFolderLock(folder)) {
            return true;
        }

        if (!alwaysPrompt && isFolderUnlocked(folder.id)) {
            return true;
        }

        if (!lockType || !lockHash) {
            showToast('Set the master pin first.');
            return false;
        }

        const enteredSecret = await showSecretEntryDialog(
            `${actionLabel} "${folder.name}"`,
            'Enter the folder credential or the master credential.',
            lockType
        );

        if (enteredSecret === null) {
            return false;
        }

        if (!(await openFolderLock(folder.id, enteredSecret, keepUnlocked))) {
            showToast('That code or password did not match.');
            return false;
        }

        return true;
    }

    async function openFolderLock(folderId, secret, keepUnlocked) {
        const { masterCredentialHash, masterVault } = appState.settings;
        let folder = getFolderById(folderId);
        let key = await Shared.openLockWithSecret(folder.lock, secret);
        const matchesOldFolder = !folder.lock.vault && !folder.lock.useMasterCredential &&
            await secretMatchesHash(secret, folder.lock.hash);
        const masterKey = key || matchesOldFolder ? null : await Shared.openMasterVault(masterVault, secret);
        const matchesOldMaster = !key && !matchesOldFolder && hasMasterCredential() && !masterVault &&
            await secretMatchesHash(secret, masterCredentialHash);

        if (!key && masterKey) {
            key = await Shared.openLockWithMaster(folder.lock, masterKey);
            if (!key && folder.lock.vault) {
                return false;
            }
        }

        if (!key && !masterKey && !matchesOldFolder && !matchesOldMaster) {
            return false;
        }

        if (keepUnlocked) {
            unlockedFolderIds.add(folderId);
        }

        if (matchesOldMaster) {
            await upgradeOldMaster(secret);
        } else if ((matchesOldFolder && (masterVault || !hasMasterCredential())) || (masterKey && isFolderUsingMasterLock(folder) && !folder.lock.vault)) {
            const created = await Shared.createLock(
                folder.lock.type,
                matchesOldFolder ? secret : '',
                masterVault
            );
            await saveNewLocks(
                appState.folders.map((entry) => (entry.id === folderId ? { ...entry, lock: created.lock } : entry)),
                new Map([[created.lock.vault.id, created.key]])
            );
        } else if (key && keepUnlocked) {
            folder = getFolderById(folderId);
            folderKeys.set(folder.lock.vault.id, key);
            await openFoldersInMemory();
            const lock = await Shared.addMasterCopy(folder.lock, key, masterVault);
            if (lock !== folder.lock) {
                await saveState({
                    ...appState,
                    folders: appState.folders.map((entry) => (entry.id === folderId ? { ...entry, lock } : entry))
                });
            }
            renderFolders();
        }

        return true;
    }

    async function saveFolderLock(folderId, type, secret) {
        const { key, lock } = await Shared.createLock(type, secret, appState.settings.masterVault);
        unlockedFolderIds.delete(folderId);
        await saveNewLocks(
            appState.folders.map((folder) => (folder.id === folderId ? { ...folder, collapsed: true, lock } : folder)),
            new Map([[lock.vault.id, key]])
        );
    }

    async function removeFolderLock(folderId) {
        const nextFolders = appState.folders.map((folder) => {
            if (folder.id !== folderId) {
                return folder;
            }

            return {
                ...folder,
                lock: null
            };
        });

        await persistFolders(nextFolders);
        syncUnlockedFolderIds(appState.folders, appState.folders, appState.settings, appState.settings);
    }

    async function handleFolderLockAction(folderId) {
        const folder = getFolderById(folderId);
        if (!folder) {
            return;
        }

        if (hasLockedDescendant(folder.id)) {
            showToast(`${getFolderDisplayName(folder)} cannot change while a child section is locked.`);
            return;
        }

        if (!hasFolderLock(folder)) {
            const ready = await ensureMasterCredentialConfigured();
            if (!ready) {
                return;
            }

            if (appState.settings.useMasterCredentialForNewLocks) {
                await saveFolderLock(folder.id, appState.settings.masterCredentialType, '');
                showToast(`Locked "${folder.name}" with the master pin.`);
                return;
            }

            const lockSetup = await showCredentialSetupDialog(
                `Lock "${folder.name}"`,
                `Choose a ${getFolderLabel(folder).toLowerCase()} pin or password. The master credential will always work as an override.`,
                'pin4'
            );

            if (!lockSetup) {
                return;
            }

            await saveFolderLock(folder.id, lockSetup.type, lockSetup.secret);
            showToast(`Locked "${folder.name}".`);
            return;
        }

        const wasUnlocked = isFolderUnlocked(folder.id);
        const verified = await requestFolderAccess(folder, 'Manage', {
            alwaysPrompt: true
        });
        if (!verified) {
            return;
        }

        const cancelChange = async () => {
            if (!wasUnlocked) {
                await relockFolders([folder.id]);
                renderFolders();
            }
        };

        const action = await showChoiceDialog(
            `Manage "${folder.name}"`,
            `Choose what to do with this locked ${getFolderLabel(folder).toLowerCase()}.`,
            [
                { label: 'Change Lock', value: 'change' },
                { label: 'Remove Lock', value: 'remove' }
            ]
        );

        if (!action) {
            await cancelChange();
            return;
        }

        if (action === 'remove') {
            await removeFolderLock(folder.id);
            showToast(`Removed lock from "${folder.name}".`);
            return;
        }

        if (!(await ensureMasterCredentialConfigured())) {
            await cancelChange();
            return;
        }

        const updatedLock = await showCredentialSetupDialog(
            `Change "${folder.name}"`,
            `Choose the new pin or password for this ${getFolderLabel(folder).toLowerCase()}.`,
            getFolderLockType(folder)
        );

        if (!updatedLock) {
            await cancelChange();
            return;
        }

        await saveFolderLock(folder.id, updatedLock.type, updatedLock.secret);
        showToast(`Updated the lock on "${folder.name}".`);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SIDEBAR MARKUP AND STYLING                               ║
    ╚════════════════════════════════════════════════════════════╝
    */

    const ICON_PATHS = {
        home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
        pin: '<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6"/>',
        settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
        close: '<path d="M6 6l12 12M18 6L6 18"/>',
        search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        import: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
        random: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M12 12h.01"/>',
        edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
        folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        profile: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',
        locked: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
        unlocked: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
        chevron: '<path d="M6 9l6 6 6-6"/>',
        grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>'
    };

    function createIcon(name, size = 18) {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
    }

    function buildSidebar() {
        const iconUrl = storageAvailable() && chrome.runtime
            ? chrome.runtime.getURL('icon.png')
            : '';

        sidebar = document.createElement('div');
        sidebar.id = 'folder-sidebar';
        sidebar.innerHTML = `
            <div id="panel-titlebar">
                <img id="panel-logo" src="${iconUrl}" alt="" draggable="false">
                <strong>Chimera Folders</strong>
                <button id="home-button" class="icon-btn" type="button" title="Stremio home" aria-label="Stremio home">${createIcon('home')}</button>
                <button id="minimize-button" class="icon-btn" type="button">${createIcon('pin')}</button>
                <button id="settings-button" class="icon-btn" type="button" title="Settings" aria-label="Settings">${createIcon('settings')}</button>
                <button id="close-button" class="icon-btn" type="button" title="Close folders" aria-label="Close folders">${createIcon('close')}</button>
            </div>
            <div id="now-card" hidden>
                <div id="now-copy">
                    <span>Open now</span>
                    <div id="now-title"></div>
                </div>
                <button id="add-button" type="button">Save</button>
            </div>
            <div id="search-row">
                <label class="search-box">
                    ${createIcon('search', 16)}
                    <input id="folder-search" type="text" placeholder="Search" aria-label="Search folders and titles" autocomplete="off">
                </label>
                <select id="sort-mode" title="Sort titles" aria-label="Sort titles">
                    ${SORT_MODES.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
                </select>
            </div>
            <div id="profile-tabs">
                <button id="create-profile" class="profile-tab" type="button" title="New profile" aria-label="New profile">${createIcon('plus', 16)}</button>
            </div>
            <ul id="folder-list"></ul>
            <div id="panel-actions">
                <button id="create-folder" class="bar-btn" type="button">${createIcon('plus')}<span>New folder</span></button>
                <button id="import-library" class="bar-btn" type="button" title="Add titles from your Stremio library">${createIcon('import')}<span>Import</span></button>
                <button id="pick-random" class="bar-btn" type="button" title="Pick something to watch">${createIcon('random')}<span>Random</span></button>
                <button id="edit-button" class="bar-btn" type="button">${createIcon('edit')}<span>Edit</span></button>
            </div>
            <div id="sidebar-footer">
                <button id="trakt-status" type="button">Trakt Scrobbling<b>+</b> <span></span></button>
                <span id="sidebar-version">v${APP_VERSION}</span>
            </div>
        `;

        document.body.appendChild(sidebar);
        folderList = sidebar.querySelector('#folder-list');
        searchInput = sidebar.querySelector('#folder-search');
        editToggleButton = sidebar.querySelector('#edit-button');

        launcherButton = document.createElement('button');
        launcherButton.id = 'folder-launcher';
        launcherButton.type = 'button';
        launcherButton.title = `Open Chimera Folders v${APP_VERSION}`;
        launcherButton.innerHTML = `
            <img src="${iconUrl}" alt="" draggable="false">
            <span>Chimera Folders</span>
        `;
        document.body.appendChild(launcherButton);
    }

    function injectStyles() {
        const style = document.createElement('style');
        style.textContent = `
            #folder-sidebar,
            #folder-launcher,
            #chimera-quick-add,
            #chimera-update,
            .picker-backdrop {
                --cf-panel: #15142e;
                --cf-raised: #201f42;
                --cf-input: #0d0c22;
                --cf-footer: #1a1938;
                --cf-line: #26244a;
                --cf-border: #2c2a55;
                --cf-text: #f2f1fb;
                --cf-soft: #dcd9f2;
                --cf-muted: #aeabd0;
                --cf-primary: #6d4bea;
                --cf-accent: #b9a8ff;
                font-family: 'PlusJakartaSans', 'Plus Jakarta Sans', system-ui, sans-serif;
                color: var(--cf-text);
            }

            #folder-sidebar *,
            .picker-backdrop * {
                box-sizing: border-box;
                scrollbar-width: thin;
                scrollbar-color: #3d3a70 transparent;
            }

            #folder-sidebar button,
            #folder-sidebar input,
            #folder-sidebar select,
            .picker-backdrop button,
            .picker-backdrop input,
            .picker-backdrop select {
                font-family: inherit;
            }

            #folder-sidebar button:focus-visible,
            #folder-sidebar select:focus-visible,
            #folder-sidebar a:focus-visible,
            #folder-sidebar .search-box:focus-within,
            #folder-launcher:focus-visible,
            .picker-backdrop button:focus-visible,
            .picker-backdrop input:focus-visible,
            .picker-backdrop select:focus-visible {
                outline: 2px solid var(--cf-accent);
                outline-offset: 1px;
            }

            .picker-backdrop input:not([type='checkbox']):focus-visible,
            .picker-backdrop select:focus-visible {
                outline: none;
                border-color: var(--cf-accent);
            }

            #folder-sidebar .bar-btn span,
            #folder-sidebar .profile-tab span,
            #folder-sidebar #sidebar-footer span {
                font-size: inherit;
            }

            #folder-sidebar [hidden] {
                display: none !important;
            }

            #folder-sidebar svg,
            .picker-backdrop svg {
                display: block;
                flex: none;
                fill: none;
                stroke: currentColor;
                stroke-width: 2;
                stroke-linecap: round;
                stroke-linejoin: round;
            }

            #folder-sidebar {
                position: fixed;
                top: 70px;
                bottom: 12px;
                display: flex;
                flex-direction: column;
                width: min(340px, calc(100vw - 24px));
                box-sizing: border-box;
                border: 1px solid var(--cf-border);
                border-radius: 18px;
                background: var(--cf-panel);
                box-shadow: 0 18px 50px rgba(0, 0, 0, 0.5);
                overflow: hidden;
                transition: transform 0.3s, opacity 0.2s;
                z-index: 10000;
            }

            #folder-sidebar.layout-sidebar-left {
                left: 12px;
            }

            #folder-sidebar.layout-sidebar-right {
                right: 12px;
            }

            #folder-sidebar.layout-folder-view {
                top: 96px;
                bottom: auto;
                left: 88px;
                width: min(420px, calc(100vw - 32px));
                height: min(78vh, 760px);
            }

            #folder-sidebar.layout-sidebar-left.minimized {
                transform: translateX(calc(-100% + 8px));
            }

            #folder-sidebar.layout-sidebar-left.minimized:hover,
            #folder-sidebar.layout-sidebar-left.minimized:has(:focus-visible) {
                transform: translateX(-12px);
            }

            #folder-sidebar.layout-sidebar-right.minimized {
                transform: translateX(calc(100% - 8px));
            }

            #folder-sidebar.layout-sidebar-right.minimized:hover,
            #folder-sidebar.layout-sidebar-right.minimized:has(:focus-visible) {
                transform: translateX(12px);
            }

            #folder-sidebar.minimized:not(:hover):not(:has(:focus-visible)) > * {
                opacity: 0;
            }

            #folder-sidebar.playback-hidden,
            #folder-sidebar.playback-hidden:hover,
            #folder-sidebar.panel-closed {
                visibility: hidden;
                opacity: 0;
                pointer-events: none;
                transform: scale(0.96);
                transition: transform 0.3s, opacity 0.2s, visibility 0s 0.3s;
            }

            #panel-titlebar {
                display: flex;
                align-items: center;
                gap: 6px;
                flex: none;
                padding: 12px 14px;
                user-select: none;
            }

            #folder-sidebar.layout-folder-view #panel-titlebar {
                cursor: move;
                touch-action: none;
            }

            #panel-logo {
                width: 32px;
                height: 32px;
                border-radius: 9px;
            }

            #panel-titlebar strong {
                flex: 1;
                min-width: 0;
                margin-left: 4px;
                overflow: hidden;
                font-size: 15px;
                font-weight: 700;
                line-height: 1.2;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            #folder-sidebar .icon-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                flex: none;
                width: 30px;
                height: 30px;
                padding: 0;
                border: none;
                border-radius: 9px;
                background: var(--cf-raised);
                color: #cfcce8;
                cursor: pointer;
            }

            #folder-sidebar .icon-btn:hover,
            #folder-sidebar .bar-btn:hover,
            #folder-sidebar .profile-tab:hover {
                filter: brightness(1.25);
            }

            #folder-sidebar .icon-btn.active-mode {
                background: #4a35a8;
                color: #fff;
            }

            #folder-sidebar.layout-folder-view #minimize-button {
                display: none;
            }

            #now-card {
                display: flex;
                align-items: center;
                flex: none;
                gap: 12px;
                margin: 0 14px 12px;
                padding: 10px;
                border-radius: 14px;
                background: var(--cf-raised);
            }

            #folder-sidebar #now-card .item-poster {
                width: 40px;
                height: 58px;
            }

            #now-copy {
                flex: 1;
                min-width: 0;
            }

            #now-copy span {
                display: block;
                color: var(--cf-muted);
                font-size: 12px;
            }

            #now-title {
                display: -webkit-box;
                overflow: hidden;
                font-size: 15px;
                font-weight: 600;
                line-height: 1.3;
                overflow-wrap: anywhere;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 2;
            }

            #add-button {
                flex: none;
                height: 38px;
                padding: 0 16px;
                border: none;
                border-radius: 12px;
                background: var(--cf-primary);
                color: #fff;
                font-size: 14px;
                font-weight: 700;
                cursor: pointer;
            }

            #add-button:hover {
                filter: brightness(1.15);
            }

            #add-button.is-saved {
                background: #37346b;
            }

            #search-row {
                display: flex;
                flex: none;
                gap: 8px;
                padding: 0 14px;
            }

            #folder-sidebar .search-box {
                display: flex;
                align-items: center;
                flex: 1;
                gap: 8px;
                min-width: 0;
                height: 40px;
                padding: 0 12px;
                border: 1px solid var(--cf-border);
                border-radius: 12px;
                background: var(--cf-input);
                color: var(--cf-muted);
            }

            #folder-search {
                flex: 1;
                min-width: 0;
                height: 100%;
                padding: 0;
                border: none;
                outline: none;
                background: none;
                color: var(--cf-text);
                font-size: 14px;
            }

            #folder-search::placeholder {
                color: var(--cf-muted);
                opacity: 1;
            }

            #sort-mode {
                appearance: auto;
                flex: none;
                max-width: 120px;
                height: 40px;
                padding: 0 8px;
                border: 1px solid var(--cf-border);
                border-radius: 12px;
                background: var(--cf-input);
                color: var(--cf-text);
                color-scheme: dark;
                font-size: 13px;
                cursor: pointer;
            }

            #profile-tabs {
                display: flex;
                flex: none;
                flex-wrap: wrap;
                gap: 8px;
                max-height: 104px;
                padding: 12px 14px;
                overflow-y: auto;
            }

            #folder-sidebar .profile-tab {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                max-width: 200px;
                height: 32px;
                padding: 0 14px;
                border: none;
                border-radius: 16px;
                background: var(--cf-raised);
                color: var(--cf-soft);
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;
            }

            #folder-sidebar .profile-tab span {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            #folder-sidebar .profile-tab i {
                flex: none;
                width: 8px;
                height: 8px;
                border-radius: 50%;
            }

            #folder-sidebar .profile-tab[aria-pressed='true'] {
                background: var(--cf-text);
                color: var(--cf-panel);
            }

            #folder-sidebar #create-profile {
                justify-content: center;
                width: 32px;
                padding: 0;
                border: 1px dashed #55528a;
                background: none;
            }

            #folder-list {
                flex: 1;
                min-height: 0;
                margin: 0;
                padding: 0 8px 8px;
                border-top: 1px solid var(--cf-line);
                list-style: none;
                overflow-y: auto;
            }

            #folder-sidebar .folder-row {
                margin: 0;
                padding: 4px 0;
                border-radius: 10px;
                list-style: none;
            }

            #folder-sidebar .folder-row + .folder-row,
            #folder-sidebar .folder-items + .child-folder-list {
                border-top: 1px solid var(--cf-line);
            }

            .folder-row.dragging,
            .folder-item.dragging {
                opacity: 0.45;
            }

            #folder-sidebar .folder-row.drop-target > .folder-header,
            #folder-sidebar .folder-item.drop-target,
            #folder-sidebar .folder-items.drop-target {
                box-shadow: inset 0 0 0 2px var(--cf-accent);
            }

            #folder-sidebar:not(.edit-mode) .tab-profile:not(.locked-folder) > .folder-header {
                display: none;
            }

            #folder-sidebar .folder-header {
                display: flex;
                flex-direction: column;
                justify-content: center;
                gap: 6px;
                min-height: 40px;
                padding: 5px 8px;
                border-radius: 10px;
                cursor: pointer;
            }

            #folder-sidebar .folder-header:hover,
            #folder-sidebar .folder-item:hover {
                background: var(--cf-raised);
            }

            #folder-sidebar .tab-profile > .folder-header:not(.is-closed) {
                cursor: default;
            }

            #folder-sidebar.edit-mode [draggable='true'] > .folder-header,
            #folder-sidebar.edit-mode .folder-item[draggable='true'] {
                cursor: grab;
            }

            .folder-left {
                display: flex;
                align-items: center;
                gap: 10px;
                min-width: 0;
            }

            #folder-sidebar .folder-icon {
                display: flex;
                align-items: center;
                justify-content: center;
                flex: none;
                width: 20px;
                color: var(--folder-color, #7b5bf5);
                font-size: 16px;
                line-height: 1.25;
            }

            #folder-sidebar .has-color .folder-title {
                color: color-mix(in srgb, var(--folder-color) 45%, #fff);
            }

            .folder-title {
                flex: 1;
                min-width: 0;
                font-size: 14px;
                font-weight: 700;
                line-height: 1.3;
                overflow-wrap: anywhere;
            }

            #folder-sidebar .profile-row > .folder-header .folder-title {
                font-size: 15px;
            }

            #folder-sidebar .folder-lock-state {
                display: flex;
                flex: none;
                padding: 4px;
                margin: -4px;
                border: none;
                background: none;
                color: var(--cf-muted);
                cursor: pointer;
            }

            #folder-sidebar .folder-lock-state.can-relock {
                color: var(--cf-accent);
            }

            .folder-count {
                flex: none;
                color: var(--cf-muted);
                font-size: 13px;
                font-variant-numeric: tabular-nums;
            }

            #folder-sidebar .chevron {
                display: flex;
                flex: none;
                padding: 4px;
                margin: -4px;
                border: none;
                border-radius: 6px;
                background: none;
                color: var(--cf-muted);
                cursor: pointer;
                transition: transform 0.15s;
            }

            #folder-sidebar .chevron.collapsed {
                transform: rotate(-90deg);
            }

            #folder-sidebar .tab-profile > .folder-header:not(.is-closed) .chevron {
                visibility: hidden;
            }

            .folder-actions,
            .item-actions {
                display: flex;
                flex: none;
                gap: 6px;
            }

            #folder-sidebar .folder-action,
            #folder-sidebar .item-action {
                height: 28px;
                padding: 0 10px;
                border: none;
                border-radius: 8px;
                background: #2c2a58;
                color: var(--cf-soft);
                font-size: 12px;
                font-weight: 600;
                white-space: nowrap;
                cursor: pointer;
            }

            #folder-sidebar .item-action {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 30px;
                height: 30px;
                padding: 0;
            }

            #folder-sidebar .folder-action.danger,
            #folder-sidebar .item-action.danger {
                background: #3a2140;
                color: #ffb3c4;
            }

            #folder-sidebar .folder-action:hover,
            #folder-sidebar .item-action:hover {
                filter: brightness(1.3);
            }

            #folder-sidebar .folder-items,
            #folder-sidebar .child-folder-list {
                margin: 0;
                padding: 0;
                border-radius: 10px;
                list-style: none;
            }

            #folder-sidebar .child-folder-list .child-folder-list {
                margin-left: 12px;
                padding-left: 6px;
                border-left: 1px solid var(--cf-border);
            }

            #folder-sidebar .folder-item {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: 0;
                padding: 5px 8px;
                border-radius: 10px;
            }

            #folder-sidebar .folder-item.current-title {
                background: #2a2562;
                box-shadow: inset 3px 0 0 var(--cf-accent);
            }

            .item-left {
                display: flex;
                align-items: center;
                flex: 1;
                gap: 12px;
                min-width: 0;
            }

            .drag-handle {
                flex: none;
                margin-right: -6px;
                color: #7f7bb0;
            }

            .item-poster {
                position: relative;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                flex: none;
                width: 32px;
                height: 46px;
                border-radius: 6px;
                overflow: hidden;
                background: #34325f;
                color: var(--cf-soft, #dcd9f2);
                font-size: 14px;
                font-weight: 700;
            }

            .item-poster img {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: cover;
            }

            .item-copy {
                display: flex;
                flex: 1;
                flex-direction: column;
                gap: 6px;
                min-width: 0;
            }

            #folder-sidebar .folder-item-link {
                display: -webkit-box;
                overflow: hidden;
                color: var(--cf-text);
                font-size: 14px;
                font-weight: 500;
                line-height: 1.3;
                text-decoration: none;
                overflow-wrap: anywhere;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 2;
            }

            #folder-sidebar .folder-item-link:hover {
                color: #d6ccff;
            }

            .item-progress {
                display: none;
                height: 4px;
                border-radius: 2px;
                background: linear-gradient(#a792ff, #a792ff) 0 / var(--watch-progress, 0%) 100% no-repeat #34325f;
            }

            .has-progress .item-progress {
                display: block;
            }

            .item-watch-mark {
                flex: none;
                color: #c4c1e2;
                font-size: 12px;
                line-height: 1.45;
                text-align: right;
                white-space: pre;
                font-variant-numeric: tabular-nums;
            }

            .item-watch-mark.is-done {
                color: var(--cf-accent);
                font-weight: 600;
            }

            .item-watch-mark.is-new {
                color: #918eb8;
            }

            .empty-state,
            .folder-drop-note {
                padding: 10px 8px;
                color: var(--cf-muted);
                font-size: 13px;
                line-height: 1.45;
                list-style: none;
            }

            #panel-actions {
                display: grid;
                flex: none;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 4px;
                padding: 6px 10px;
                border-top: 1px solid var(--cf-border);
                background: var(--cf-footer);
            }

            #folder-sidebar .bar-btn {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 4px;
                height: 50px;
                padding: 0;
                border: none;
                border-radius: 12px;
                background: var(--cf-footer);
                color: var(--cf-soft);
                font-size: 12px;
                font-weight: 600;
                white-space: nowrap;
                cursor: pointer;
            }

            #folder-sidebar .bar-btn.active-mode {
                background: #4a35a8;
                color: #fff;
            }

            #sidebar-footer {
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex: none;
                padding: 8px 16px;
                border-top: 1px solid var(--cf-line);
                background: var(--cf-footer);
                color: var(--cf-muted);
                font-size: 12px;
            }

            #trakt-status {
                padding: 0;
                border: none;
                background: none;
                color: var(--cf-soft);
                font-size: 12px;
                cursor: pointer;
            }

            #trakt-status:hover {
                color: #fff;
            }

            #trakt-status b {
                opacity: 0.45;
            }

            #trakt-status.marks-on b {
                color: var(--cf-accent);
                opacity: 1;
            }

            #folder-sidebar.layout-folder-view-compact {
                width: min(340px, calc(100vw - 32px));
                height: min(68vh, 620px);
            }

            .layout-folder-view-compact #panel-titlebar {
                padding: 8px 8px 8px 12px;
            }

            .layout-folder-view-compact #panel-logo {
                width: 24px;
                height: 24px;
                border-radius: 7px;
            }

            .layout-folder-view-compact #panel-titlebar strong {
                font-size: 14px;
            }

            #folder-sidebar.layout-folder-view-compact .icon-btn {
                width: 28px;
                height: 28px;
                border-radius: 8px;
            }

            .layout-folder-view-compact #now-card {
                margin: 0 10px 8px;
                padding: 6px 8px;
            }

            #folder-sidebar.layout-folder-view-compact #now-card .item-poster,
            .layout-folder-view-compact .item-poster {
                width: 22px;
                height: 32px;
                border-radius: 4px;
                font-size: 11px;
            }

            .layout-folder-view-compact #now-copy span {
                display: none;
            }

            .layout-folder-view-compact #now-title {
                font-size: 13px;
            }

            .layout-folder-view-compact #add-button {
                height: 30px;
                padding: 0 12px;
                border-radius: 9px;
                font-size: 13px;
            }

            .layout-folder-view-compact #search-row {
                padding: 0 10px;
            }

            #folder-sidebar.layout-folder-view-compact .search-box,
            .layout-folder-view-compact #sort-mode {
                height: 32px;
                border-radius: 9px;
            }

            .layout-folder-view-compact #profile-tabs {
                gap: 6px;
                max-height: 76px;
                padding: 8px 10px;
            }

            #folder-sidebar.layout-folder-view-compact .profile-tab {
                height: 26px;
                padding: 0 11px;
                font-size: 12px;
            }

            #folder-sidebar.layout-folder-view-compact #create-profile {
                width: 26px;
                padding: 0;
            }

            #folder-sidebar.layout-folder-view-compact .folder-row {
                padding: 2px 0;
            }

            #folder-sidebar.layout-folder-view-compact .folder-header {
                min-height: 30px;
                padding: 3px 6px;
            }

            #folder-sidebar.layout-folder-view-compact .folder-item {
                padding: 3px 6px;
            }

            .layout-folder-view-compact .folder-title,
            #folder-sidebar.layout-folder-view-compact .folder-item-link {
                font-size: 13px;
            }

            .layout-folder-view-compact .item-copy {
                gap: 3px;
            }

            .layout-folder-view-compact .item-progress {
                height: 3px;
            }

            .layout-folder-view-compact .item-watch-mark {
                font-size: 11px;
                line-height: 1.3;
            }

            #folder-sidebar.layout-folder-view-compact .bar-btn {
                flex-direction: row;
                gap: 5px;
                height: 32px;
                font-size: 11px;
            }

            .layout-folder-view-compact .bar-btn svg {
                width: 14px;
                height: 14px;
            }

            .layout-folder-view-compact #sidebar-footer {
                padding: 5px 12px;
            }

            #folder-launcher {
                position: fixed;
                top: 84px;
                left: 58px;
                display: none;
                align-items: center;
                gap: 10px;
                padding: 9px 16px 9px 10px;
                border: 1px solid var(--cf-border);
                border-radius: 14px;
                background: var(--cf-panel);
                font-size: 14px;
                font-weight: 700;
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
                cursor: grab;
                user-select: none;
                touch-action: none;
                z-index: 10001;
            }

            #folder-launcher:hover {
                background: var(--cf-raised);
            }

            #folder-launcher.visible {
                display: inline-flex;
            }

            #folder-launcher.dragging {
                cursor: grabbing;
            }

            #folder-launcher img {
                width: 26px;
                height: 26px;
                border-radius: 7px;
            }

            #chimera-quick-add {
                position: fixed;
                display: none;
                align-items: center;
                justify-content: center;
                width: 34px;
                height: 34px;
                border: 1px solid rgba(255, 255, 255, 0.5);
                border-radius: 50%;
                background: var(--cf-primary);
                color: #fff;
                font-size: 20px;
                font-weight: 700;
                line-height: 1;
                cursor: pointer;
                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
                z-index: 9999;
            }

            #chimera-quick-add.visible {
                display: flex;
            }

            #chimera-quick-add:hover {
                filter: brightness(1.2);
            }

            #chimera-update {
                position: fixed;
                top: 84px;
                right: 24px;
                width: min(320px, calc(100vw - 32px));
                box-sizing: border-box;
                padding: 16px 18px;
                border: 1px solid #4a4790;
                border-radius: 16px;
                background: var(--cf-raised);
                box-shadow: 0 18px 50px rgba(0, 0, 0, 0.5);
                z-index: 10002;
            }

            #chimera-update.on-left {
                right: auto;
                left: 24px;
            }

            #chimera-update[hidden] {
                display: none;
            }

            #chimera-update strong {
                font-size: 15px;
                font-weight: 700;
            }

            #chimera-update p {
                margin: 4px 0 14px;
                color: var(--cf-soft);
                font-size: 14px;
                line-height: 1.45;
            }

            #chimera-update div {
                display: flex;
                gap: 8px;
            }

            #chimera-update a,
            #chimera-update button {
                padding: 8px 14px;
                border: none;
                border-radius: 10px;
                background: #37346b;
                color: #fff;
                font-family: inherit;
                font-size: 13px;
                font-weight: 700;
                line-height: 1.4;
                text-decoration: none;
                white-space: nowrap;
                cursor: pointer;
            }

            #chimera-update a {
                background: var(--cf-primary);
            }

            #chimera-update a:hover,
            #chimera-update button:hover {
                filter: brightness(1.15);
            }

            #chimera-update a:focus-visible,
            #chimera-update button:focus-visible {
                outline: 2px solid var(--cf-accent);
                outline-offset: 2px;
            }

            .picker-box input[type='checkbox'] {
                appearance: auto;
                width: 16px;
                height: 16px;
                flex: none;
            }

            .picker-box select {
                appearance: auto;
                color-scheme: dark;
            }

            .picker-action,
            .picker-cancel {
                width: 100%;
                min-height: 40px;
                padding: 8px 14px;
                border: none;
                border-radius: 12px;
                background: var(--cf-primary);
                color: #fff;
                font-size: 14px;
                font-weight: 700;
                cursor: pointer;
            }

            .picker-action:hover,
            .picker-cancel:hover {
                filter: brightness(1.15);
            }

            .picker-cancel {
                margin-top: 10px;
                background: #2c2a58;
            }

            .style-colors,
            .style-icons {
                display: grid;
                grid-template-columns: repeat(9, 1fr);
                gap: 6px;
            }

            .style-icons {
                grid-template-columns: repeat(8, 1fr);
            }

            .style-option {
                height: 32px;
                padding: 0;
                border: 2px solid transparent;
                border-radius: 8px;
                background: var(--cf-raised);
                color: #fff;
                font-size: 17px;
                cursor: pointer;
            }

            .style-option.active {
                border-color: #fff;
            }

            .import-list {
                display: flex;
                flex-direction: column;
                gap: 4px;
                height: min(320px, 40vh);
                overflow-y: auto;
            }

            .import-row {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 5px 8px;
                border-radius: 6px;
                background: var(--cf-raised);
                font-size: 13px;
                cursor: pointer;
            }

            .import-row input {
                margin: 0;
                accent-color: var(--cf-primary);
            }

            .import-row span:nth-of-type(2) {
                flex: 1;
                min-width: 0;
                overflow-wrap: anywhere;
            }

            .import-row small {
                color: var(--cf-muted);
            }

            .pick-card {
                display: flex;
                align-items: center;
                gap: 14px;
                min-height: 108px;
                margin-bottom: 4px;
                font-size: 17px;
                font-weight: 700;
            }

            .pick-card .item-poster {
                width: 72px;
                height: 108px;
            }

            .pick-card small {
                display: block;
                margin-top: 6px;
                color: var(--cf-muted);
                font-size: 12px;
                font-weight: 400;
            }

            .picker-backdrop {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(7, 6, 20, 0.72);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 10001;
            }

            .picker-box {
                background: var(--cf-panel);
                padding: 20px;
                border: 1px solid var(--cf-border);
                border-radius: 18px;
                min-width: 300px;
                max-width: min(420px, calc(100vw - 32px));
                max-height: calc(100vh - 32px);
                overflow-y: auto;
                color: var(--cf-text);
                box-shadow: 0 20px 40px rgba(0, 0, 0, 0.45);
            }

            .picker-box h3 {
                margin-top: 0;
                margin-bottom: 14px;
                font-size: 18px;
                font-weight: 700;
            }

            .dialog-description {
                margin: 0 0 14px;
                color: var(--cf-muted);
                line-height: 1.45;
            }

            .dialog-form {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }

            .dialog-field {
                display: flex;
                flex-direction: column;
                gap: 6px;
                font-size: 13px;
            }

            .dialog-field span {
                color: var(--cf-soft);
                font-weight: 600;
            }

            .dialog-checkbox-row {
                display: flex;
                align-items: center;
                gap: 10px;
                font-size: 13px;
                padding: 10px 12px;
                border-radius: 8px;
                border: 1px solid var(--cf-border);
                background: var(--cf-raised);
                cursor: pointer;
            }

            .dialog-checkbox-row input {
                width: 16px;
                height: 16px;
                margin: 0;
                flex: 0 0 auto;
                accent-color: var(--cf-primary);
            }

            .dialog-checkbox-row span {
                color: #fff;
                font-weight: 600;
            }

            .dialog-type-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 10px;
                padding-top: 2px;
                padding-inline: 1px;
            }

            .dialog-type-option {
                display: flex;
                flex-direction: column;
                align-items: flex-start;
                gap: 4px;
                width: 100%;
                padding: 12px;
                border-radius: 10px;
                border: 1px solid var(--cf-border);
                background: var(--cf-raised);
                color: #fff;
                cursor: pointer;
                text-align: left;
                transition: border-color 0.2s ease;
            }

            .dialog-type-option:hover {
                border-color: rgba(123, 97, 255, 0.55);
            }

            .dialog-type-option.active {
                border-color: var(--cf-accent);
                background: #332c78;
            }

            .dialog-type-option-title {
                font-size: 13px;
                font-weight: 700;
                line-height: 1.2;
            }

            .dialog-type-option-copy {
                color: var(--cf-muted);
                font-size: 11px;
                line-height: 1.35;
            }

            .dialog-input,
            .dialog-select {
                width: 100%;
                padding: 10px 12px;
                border-radius: 12px;
                border: 1px solid var(--cf-border);
                background: var(--cf-input);
                color: var(--cf-text);
                font-size: 14px;
            }

            .dialog-helper {
                color: var(--cf-muted);
                font-size: 12px;
                line-height: 1.45;
            }

            .dialog-type-note {
                margin-top: -2px;
            }

            .dialog-error {
                display: none;
                margin-bottom: 12px;
                padding: 10px 12px;
                border-radius: 8px;
                background: rgba(154, 43, 43, 0.18);
                border: 1px solid rgba(230, 92, 92, 0.35);
                color: #fff;
                font-size: 12px;
                line-height: 1.4;
            }

            .dialog-error.visible {
                display: block;
            }

            .dialog-actions {
                display: flex;
                gap: 10px;
                margin-top: 4px;
            }

            .dialog-inline-cancel {
                margin-top: 0;
            }

            .picker-button-list {
                display: flex;
                flex-direction: column;
                gap: 10px;
            }

            .add-picker-box {
                display: flex;
                flex-direction: column;
                width: fit-content;
                min-width: min(360px, calc(100vw - 48px));
                max-width: calc(100vw - 48px);
            }

            .add-picker-grid {
                --profile-card-width: 260px;
                display: flex;
                flex-wrap: wrap;
                justify-content: center;
                align-items: flex-start;
                gap: 18px;
                width: 100%;
            }

            .add-picker-card {
                display: flex;
                flex-direction: column;
                gap: 12px;
                flex: 0 1 var(--profile-card-width);
                width: min(100%, var(--profile-card-width));
                max-width: var(--profile-card-width);
                padding: 14px;
                border-radius: 12px;
                background: #1b1a39;
                border: 1px solid var(--cf-border);
            }

            .add-picker-card-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
            }

            .add-picker-card-title {
                margin: 0;
                font-size: 1rem;
                line-height: 1.25;
                overflow-wrap: anywhere;
                word-break: break-word;
            }

            .add-picker-card-close {
                flex: 0 0 auto;
                width: 28px;
                height: 28px;
                border-radius: 8px;
                border: 1px solid var(--cf-border);
                background: rgba(255, 255, 255, 0.04);
                color: #fff;
                font-size: 14px;
                font-weight: 700;
                cursor: pointer;
                transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
            }

            .add-picker-card-close:hover {
                background: rgba(123, 97, 255, 0.18);
                border-color: rgba(123, 97, 255, 0.45);
                transform: translateY(-1px);
            }

            .add-picker-card-list {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }

            .add-picker-action {
                min-height: 54px;
                background: #2c2a58;
                white-space: normal;
                text-align: left;
                line-height: 1.25;
            }

            .add-picker-action-label {
                display: block;
                width: 100%;
            }

            .add-picker-action-type {
                display: block;
                margin-bottom: 3px;
                font-size: 11px;
                color: rgba(255, 255, 255, 0.78);
                text-transform: uppercase;
                letter-spacing: 0.04em;
            }

            .add-picker-action-name {
                display: block;
                font-size: 15px;
                font-weight: 700;
                overflow-wrap: anywhere;
                word-break: break-word;
            }

            .add-picker-empty {
                width: min(100%, 360px);
                max-width: 360px;
                margin: 0 auto;
                padding: 10px 12px;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                color: var(--cf-muted);
                font-size: 13px;
                line-height: 1.45;
                text-align: center;
                overflow-wrap: anywhere;
                word-break: break-word;
            }
        `;

        document.head.appendChild(style);
    }

    function getLayoutMode() {
        return appState.settings.layoutMode;
    }

    function isCompactFolderViewLayout() {
        return getLayoutMode() === 'compact-folder-view';
    }

    function isFolderViewLayout() {
        return getLayoutMode() === 'folder-view' || isCompactFolderViewLayout();
    }

    function applyWindowPosition() {
        if (!sidebar || !isFolderViewLayout()) {
            return;
        }

        sidebar.style.left = `${windowPosition.left}px`;
        sidebar.style.top = `${windowPosition.top}px`;
        sidebar.style.right = 'auto';
    }

    function applyLauncherMode() {
        if (!launcherButton) {
            return;
        }

        launcherButton.classList.remove('layout-sidebar-left', 'layout-sidebar-right', 'layout-folder-view', 'layout-folder-view-compact');

        if (isCompactFolderViewLayout()) {
            launcherButton.classList.add('layout-folder-view', 'layout-folder-view-compact');
            return;
        }

        launcherButton.classList.add(`layout-${getLayoutMode()}`);
    }

    function getDefaultLauncherPosition(mode) {
        if (mode === 'sidebar-right') {
            const launcherWidth = launcherButton ? (launcherButton.offsetWidth || 178) : 178;
            return {
                left: Math.max(16, window.innerWidth - launcherWidth - 16),
                top: 84
            };
        }

        if (mode === 'folder-view' || mode === 'compact-folder-view') {
            return {
                left: 20,
                top: 20
            };
        }

        return {
            left: 58,
            top: 84
        };
    }

    function applyLauncherPosition() {
        if (!launcherButton || !panelClosed) {
            return;
        }

        const mode = getLayoutMode();
        const defaultPosition = getDefaultLauncherPosition(mode);
        const storedPosition = launcherPositions[mode] || {
            left: defaultPosition.left,
            top: defaultPosition.top,
            custom: false
        };
        const baseLeft = storedPosition.custom && Number.isFinite(storedPosition.left)
            ? storedPosition.left
            : defaultPosition.left;
        const baseTop = storedPosition.custom && Number.isFinite(storedPosition.top)
            ? storedPosition.top
            : defaultPosition.top;
        const launcherWidth = launcherButton.offsetWidth || 178;
        const launcherHeight = launcherButton.offsetHeight || 46;
        const maxLeft = Math.max(16, window.innerWidth - launcherWidth - 16);
        const maxTop = Math.max(16, window.innerHeight - launcherHeight - 16);
        const clampedLeft = Math.max(16, Math.min(baseLeft, maxLeft));
        const clampedTop = Math.max(16, Math.min(baseTop, maxTop));

        if (storedPosition.custom) {
            storedPosition.left = clampedLeft;
            storedPosition.top = clampedTop;
        }

        launcherPositions[mode] = storedPosition;
        launcherButton.style.left = `${clampedLeft}px`;
        launcherButton.style.top = `${clampedTop}px`;
        launcherButton.style.right = 'auto';
    }

    function setLauncherPosition(left, top) {
        if (!launcherButton) {
            return;
        }

        const mode = getLayoutMode();
        const launcherWidth = launcherButton.offsetWidth || 178;
        const launcherHeight = launcherButton.offsetHeight || 46;
        const maxLeft = Math.max(16, window.innerWidth - launcherWidth - 16);
        const maxTop = Math.max(16, window.innerHeight - launcherHeight - 16);

        launcherPositions[mode] = {
            left: Math.max(16, Math.min(left, maxLeft)),
            top: Math.max(16, Math.min(top, maxTop)),
            custom: true
        };

        applyLauncherPosition();
    }

    function applySidebarLayout() {
        if (!sidebar) {
            return;
        }

        sidebar.classList.remove('layout-sidebar-left', 'layout-sidebar-right', 'layout-folder-view', 'layout-folder-view-compact');

        if (isCompactFolderViewLayout()) {
            sidebar.classList.add('layout-folder-view', 'layout-folder-view-compact');
        } else {
            sidebar.classList.add(`layout-${getLayoutMode()}`);
        }

        if (isFolderViewLayout()) {
            applyWindowPosition();
        } else {
            sidebar.style.top = '';
            sidebar.style.left = '';
            sidebar.style.right = '';
        }

        applyLauncherMode();
        applyLauncherPosition();
    }

    function setPanelClosed(closed) {
        panelClosed = Boolean(closed);
        applySidebarVisibility();
    }

    function applySidebarVisibility() {
        if (!sidebar) {
            return;
        }

        applySidebarLayout();

        const shouldHideForFullscreen = appState.settings.autoHideFullscreen && sidebarPlaybackHidden;

        sidebar.classList.toggle('minimized', !isFolderViewLayout() && appState.settings.sidebarMinimized);
        sidebar.classList.toggle('playback-hidden', shouldHideForFullscreen);
        sidebar.classList.toggle('panel-closed', panelClosed);
        sidebar.classList.toggle('edit-mode', isEditMode);

        if (launcherButton) {
            launcherButton.classList.toggle('visible', panelClosed && !shouldHideForFullscreen);
        }

        if (editToggleButton) {
            editToggleButton.querySelector('span').textContent = isEditMode ? 'Done' : 'Edit';
            editToggleButton.classList.toggle('active-mode', isEditMode);
            editToggleButton.setAttribute('aria-pressed', String(isEditMode));
        }

        const pinned = !appState.settings.sidebarMinimized;
        const pinButton = sidebar.querySelector('#minimize-button');
        pinButton.classList.toggle('active-mode', pinned);
        pinButton.title = pinned ? 'Pinned open. Click to hide it until you point at the edge.' : 'Pin sidebar open';
        pinButton.setAttribute('aria-label', 'Pin sidebar open');
        pinButton.setAttribute('aria-pressed', String(pinned));
    }

    function clampWindowPosition(left, top) {
        const maxLeft = Math.max(16, window.innerWidth - sidebar.offsetWidth - 16);
        const maxTop = Math.max(16, window.innerHeight - 120);

        windowPosition.left = Math.max(16, Math.min(left, maxLeft));
        windowPosition.top = Math.max(16, Math.min(top, maxTop));
        applyWindowPosition();
    }

    function beginWindowDrag(event) {
        if (!isFolderViewLayout()) {
            return;
        }

        panelDragState.active = true;
        panelDragState.pointerId = event.pointerId;
        panelDragState.startLeft = windowPosition.left;
        panelDragState.startTop = windowPosition.top;
        panelDragState.offsetX = event.clientX - windowPosition.left;
        panelDragState.offsetY = event.clientY - windowPosition.top;
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function moveWindowDrag(event) {
        if (!panelDragState.active || !isFolderViewLayout()) {
            return;
        }

        clampWindowPosition(
            event.clientX - panelDragState.offsetX,
            event.clientY - panelDragState.offsetY
        );
    }

    function endWindowDrag() {
        const moved = panelDragState.active && (
            windowPosition.left !== panelDragState.startLeft ||
            windowPosition.top !== panelDragState.startTop
        );

        panelDragState.active = false;
        panelDragState.pointerId = null;

        if (moved) {
            savePanelPositions();
        }
    }

    function savePanelPositions() {
        const savedLaunchers = {};
        Object.entries(launcherPositions).forEach(([mode, position]) => {
            if (position.custom) {
                savedLaunchers[mode] = { left: position.left, top: position.top };
            }
        });

        saveState({
            ...appState,
            settings: {
                ...appState.settings,
                windowPosition: { ...windowPosition },
                launcherPositions: savedLaunchers
            }
        }).catch(() => {
            showToast('Could not save the new position.');
        });
    }

    function restorePanelPositions() {
        const isPosition = (value) => Boolean(value) && Number.isFinite(value.left) && Number.isFinite(value.top);
        const savedLaunchers = appState.settings.launcherPositions || {};

        Object.keys(launcherPositions).forEach((mode) => {
            if (isPosition(savedLaunchers[mode])) {
                launcherPositions[mode] = {
                    left: savedLaunchers[mode].left,
                    top: savedLaunchers[mode].top,
                    custom: true
                };
            }
        });

        if (isPosition(appState.settings.windowPosition)) {
            const { left, top } = appState.settings.windowPosition;
            windowPosition = { left, top };

            if (isFolderViewLayout()) {
                applySidebarLayout();
                clampWindowPosition(left, top);
            }
        }
    }

    function beginLauncherDrag(event) {
        if (!launcherButton || !panelClosed) {
            return;
        }

        launcherDragState.active = true;
        launcherDragState.pointerId = event.pointerId;
        launcherDragState.offsetX = event.clientX - launcherButton.getBoundingClientRect().left;
        launcherDragState.offsetY = event.clientY - launcherButton.getBoundingClientRect().top;
        launcherDragState.startX = event.clientX;
        launcherDragState.startY = event.clientY;
        launcherDragState.moved = false;
        launcherDragState.suppressClick = false;
        launcherButton.classList.add('dragging');
        launcherButton.setPointerCapture(event.pointerId);
    }

    function moveLauncherDrag(event) {
        if (!launcherDragState.active || !launcherButton) {
            return;
        }

        const nextLeft = event.clientX - launcherDragState.offsetX;
        const nextTop = event.clientY - launcherDragState.offsetY;

        if (!launcherDragState.moved) {
            const movedEnough =
                Math.abs(event.clientX - launcherDragState.startX) > 2 ||
                Math.abs(event.clientY - launcherDragState.startY) > 2;

            if (!movedEnough) {
                return;
            }

            launcherDragState.moved = true;
        }

        setLauncherPosition(nextLeft, nextTop);
    }

    function endLauncherDrag() {
        if (!launcherButton) {
            return;
        }

        const moved = launcherDragState.active && launcherDragState.moved;
        if (moved) {
            launcherDragState.suppressClick = true;
        }

        if (
            launcherDragState.pointerId !== null &&
            launcherButton.hasPointerCapture &&
            launcherButton.hasPointerCapture(launcherDragState.pointerId)
        ) {
            launcherButton.releasePointerCapture(launcherDragState.pointerId);
        }

        launcherDragState.active = false;
        launcherDragState.pointerId = null;
        launcherDragState.offsetX = 0;
        launcherDragState.offsetY = 0;
        launcherDragState.moved = false;
        launcherButton.classList.remove('dragging');

        if (moved) {
            savePanelPositions();
        }
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PLAYBACK AUTO HIDE                                       ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getFullscreenElement() {
        return (
            document.fullscreenElement ||
            document.webkitFullscreenElement ||
            document.msFullscreenElement ||
            null
        );
    }

    function hasFullscreenPlayback() {
        const fullscreenElement = getFullscreenElement();
        if (fullscreenElement) {
            return true;
        }

        return Array.from(document.querySelectorAll('video')).some((video) => {
            return Boolean(video && video.webkitDisplayingFullscreen);
        });
    }

    function updatePlaybackHiddenState() {
        const nextHiddenState = hasFullscreenPlayback();
        if (sidebarPlaybackHidden === nextHiddenState) {
            return;
        }

        sidebarPlaybackHidden = nextHiddenState;
        applySidebarVisibility();
    }

    function bindVideoPlaybackEvents(video) {
        if (!video || trackedVideos.has(video)) {
            return;
        }

        trackedVideos.add(video);

        ['fullscreenchange', 'webkitbeginfullscreen', 'webkitendfullscreen'].forEach((eventName) => {
            video.addEventListener(eventName, updatePlaybackHiddenState);
        });
    }

    function scanPlaybackTargets() {
        document.querySelectorAll('video').forEach((video) => {
            bindVideoPlaybackEvents(video);
        });

        updatePlaybackHiddenState();
    }

    function startPlaybackWatcher() {
        scanPlaybackTargets();

        const playbackObserver = new MutationObserver(() => {
            scanPlaybackTargets();
        });

        playbackObserver.observe(document.body, {
            childList: true,
            subtree: true
        });

        ['fullscreenchange', 'webkitfullscreenchange', 'msfullscreenchange'].forEach((eventName) => {
            document.addEventListener(eventName, updatePlaybackHiddenState);
        });

        window.addEventListener('hashchange', () => {
            sidebarPlaybackHidden = false;
            applySidebarVisibility();
            window.setTimeout(scanPlaybackTargets, 200);
        });

        window.setInterval(() => {
            updatePlaybackHiddenState();
        }, 1500);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SIDEBAR STATE HELPERS                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    async function persistFolders(nextFolders, nextSettings) {
        await saveState({
            ...appState,
            folders: nextFolders,
            settings: nextSettings
                ? {
                    ...appState.settings,
                    ...nextSettings
                }
                : appState.settings
        });
        applySidebarVisibility();
        renderFolders();
    }

    function getFolderById(folderId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        return sourceFolders.find((folder) => folder.id === folderId) || null;
    }

    function getChildFolders(parentId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        return sourceFolders.filter((folder) => {
            return (folder.parentId || null) === (parentId || null);
        });
    }

    function getFolderDepth(folderId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        let depth = 0;
        let currentFolder = getFolderById(folderId, sourceFolders);
        const visited = new Set();

        while (currentFolder && currentFolder.parentId && !visited.has(currentFolder.parentId)) {
            visited.add(currentFolder.parentId);
            depth += 1;
            currentFolder = getFolderById(currentFolder.parentId, sourceFolders);
        }

        return depth;
    }

    function getFolderLabel(folder, folders) {
        if (!folder || folder.parentId === null) {
            return 'Profile';
        }

        const parentFolder = getFolderById(folder.parentId, folders);
        if (parentFolder && parentFolder.parentId !== null) {
            return 'Sub Folder';
        }

        return 'Folder';
    }

    function getFolderDisplayName(folder, folders) {
        return `${getFolderLabel(folder, folders)} "${folder.name}"`;
    }

    function getChildFolderLabel(parentFolder) {
        if (!parentFolder || parentFolder.parentId === null) {
            return 'Folder';
        }

        return 'Sub Folder';
    }

    function getRootProfiles(folders) {
        return getChildFolders(null, folders).filter((folder) => folder.type === 'profile');
    }

    function collectAddTargetsForProfile(profileId, folders, depth) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        const nextDepth = Number.isFinite(depth) ? depth : 0;
        const entries = [];

        getChildFolders(profileId, sourceFolders).forEach((folder) => {
            entries.push({
                folder,
                depth: nextDepth
            });

            entries.push(...collectAddTargetsForProfile(folder.id, sourceFolders, nextDepth + 1));
        });

        return entries;
    }

    function getFolderDescendants(folderId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        const descendants = [];
        const stack = getChildFolders(folderId, sourceFolders);

        while (stack.length) {
            const childFolder = stack.shift();
            descendants.push(childFolder);
            stack.unshift(...getChildFolders(childFolder.id, sourceFolders));
        }

        return descendants;
    }

    function hasLockedDescendant(folderId, folders) {
        return getFolderDescendants(folderId, folders).some((folder) => hasFolderLock(folder));
    }

    function findLockedDescendant(folderId, folders) {
        return getFolderDescendants(folderId, folders).find((folder) => hasFolderLock(folder)) || null;
    }

    function findLockedAncestor(folderId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        let currentFolder = getFolderById(folderId, sourceFolders);
        const visited = new Set();

        while (currentFolder && currentFolder.parentId && !visited.has(currentFolder.parentId)) {
            visited.add(currentFolder.parentId);
            currentFolder = getFolderById(currentFolder.parentId, sourceFolders);

            if (currentFolder && hasFolderLock(currentFolder) && !isFolderUnlocked(currentFolder.id)) {
                return currentFolder;
            }
        }

        return null;
    }

    function canEditFolderNode(folder, folders) {
        const lockedDescendant = findLockedDescendant(folder.id, folders);
        if (!lockedDescendant) {
            return true;
        }

        showToast(`${getFolderDisplayName(folder)} cannot change while ${getFolderDisplayName(lockedDescendant, folders)} is locked.`);
        return false;
    }

    function canDeleteFolderNode(folder, folders) {
        const lockedDescendant = findLockedDescendant(folder.id, folders);
        if (!lockedDescendant) {
            return true;
        }

        showToast(`${getFolderDisplayName(folder)} cannot be deleted while ${getFolderDisplayName(lockedDescendant, folders)} is locked.`);
        return false;
    }

    function getFolderItemCount(folderId, folders) {
        const sourceFolders = Array.isArray(folders) ? folders : appState.folders;
        const folder = getFolderById(folderId, sourceFolders);
        if (!folder) {
            return 0;
        }

        return [folder, ...getFolderDescendants(folderId, sourceFolders)].reduce((total, entry) => {
            return total + Shared.getItemCount(entry);
        }, 0);
    }

    function reorderArray(array, fromIndex, toIndex) {
        const nextArray = [...array];
        const [movedItem] = nextArray.splice(fromIndex, 1);
        nextArray.splice(toIndex, 0, movedItem);
        return nextArray;
    }

    function findFolderIndex(folderId) {
        return appState.folders.findIndex((folder) => folder.id === folderId);
    }

    function canViewFolderItems(folder) {
        return !hasFolderLock(folder) || isFolderUnlocked(folder.id);
    }

    function canMoveFolderItems(folder) {
        return !hasFolderLock(folder);
    }

    function sortVisibleItems(entries) {
        const { sortMode } = appState.settings;
        if (sortMode === 'az') {
            entries.sort((left, right) => left.item.title.localeCompare(right.item.title, undefined, { numeric: true }));
        } else if (sortMode === 'newest') {
            entries.sort((left, right) => {
                return (right.item.addedAt || 0) - (left.item.addedAt || 0) || right.itemIndex - left.itemIndex;
            });
        } else if (sortMode === 'unwatched') {
            entries.sort((left, right) => isWatched(left.item) - isWatched(right.item));
        }
    }

    function getVisibleFolderData() {
        const query = searchQuery.trim().toLowerCase();
        const collectVisibleFolders = (parentId) => {
            return getChildFolders(parentId).reduce((visibleFolders, folder) => {
                const folderMatch = folder.name.toLowerCase().includes(query);
                const visibleItems = canViewFolderItems(folder)
                    ? folder.items
                    .map((item, itemIndex) => ({
                        item,
                        itemIndex
                    }))
                    .filter(({ item }) => {
                        if (!query) {
                            return true;
                        }

                        if (folderMatch) {
                            return true;
                        }

                        return (
                            item.title.toLowerCase().includes(query) ||
                            item.url.toLowerCase().includes(query)
                        );
                    })
                    : [];
                if (!isEditMode) {
                    sortVisibleItems(visibleItems);
                }
                const visibleChildren = canViewFolderItems(folder)
                    ? collectVisibleFolders(folder.id)
                    : [];

                if (!query || folderMatch || visibleItems.length > 0 || visibleChildren.length > 0) {
                    visibleFolders.push({
                        folder,
                        visibleItems,
                        visibleChildren
                    });
                }

                return visibleFolders;
            }, []);
        };

        return collectVisibleFolders(null);
    }

    async function setFolderCollapsed(folderId, collapsed) {
        const nextFolders = appState.folders.map((folder) => {
            if (folder.id !== folderId) {
                return folder;
            }

            return {
                ...folder,
                collapsed
            };
        });

        await persistFolders(nextFolders);
    }

    async function renameFolder(folderId) {
        const folder = getFolderById(folderId);
        if (!folder) {
            return;
        }

        if (!canEditFolderNode(folder)) {
            return;
        }

        if (hasFolderLock(folder)) {
            const verified = await requestFolderAccess(folder, 'Rename', {
                alwaysPrompt: true,
                keepUnlocked: false
            });
            if (!verified) {
                return;
            }
        }

        const label = getFolderLabel(folder);
        const name = await showNameEntryDialog(`Rename ${label}`, '', `${label} Name`, '', 'Rename', folder.name);
        if (name === null) {
            return;
        }

        const exists = appState.folders.some((entry) => {
            return (
                entry.id !== folderId &&
                (entry.parentId || null) === (folder.parentId || null) &&
                entry.name.toLowerCase() === name.toLowerCase()
            );
        });

        if (exists) {
            showToast(`${getFolderLabel(folder)} already exists.`);
            return;
        }

        const nextFolders = appState.folders.map((entry) => {
            if (entry.id !== folderId) {
                return entry;
            }

            return {
                ...entry,
                name
            };
        });

        await persistFolders(nextFolders);
        showToast(`${getFolderLabel(folder)} renamed to "${name}".`);
    }

    async function removeSavedItem(folderId, item) {
        const folder = getFolderById(folderId);
        const itemIndex = folder ? folder.items.findIndex((entry) => entry.url === item.url) : -1;
        if (itemIndex === -1) {
            return;
        }

        const removedItem = folder.items[itemIndex];
        await persistFolders(appState.folders.map((entry) => {
            return entry.id === folderId
                ? { ...entry, items: entry.items.filter((entryItem) => entryItem !== removedItem) }
                : entry;
        }));

        showToast(`Removed "${removedItem.title}".`, {
            label: 'Undo',
            run: () => {
                restoreSavedItem(folderId, removedItem, itemIndex).catch(() => {
                    showToast('Could not restore that title.');
                });
            }
        });
    }

    async function restoreSavedItem(folderId, item, itemIndex) {
        const folder = getFolderById(folderId);
        if (!folder) {
            showToast('That folder no longer exists.');
            return;
        }

        if (folder.sealed) {
            showToast(`Unlock "${folder.name}" first, then try again.`);
            return;
        }

        if (folder.items.some((entry) => entry.url === item.url)) {
            return;
        }

        await persistFolders(appState.folders.map((entry) => {
            if (entry.id !== folderId) {
                return entry;
            }

            const items = [...entry.items];
            items.splice(Math.min(itemIndex, items.length), 0, item);
            return { ...entry, items };
        }));
        showToast(`Restored "${item.title}".`);
    }

    async function renameItem(folderId, itemIndex) {
        const folder = getFolderById(folderId);
        const item = folder && folder.items[itemIndex];
        if (!folder || !item) {
            return;
        }

        const title = await showNameEntryDialog('Rename Title', '', 'Title', '', 'Rename', item.title);
        if (title === null) {
            return;
        }

        const nextFolders = appState.folders.map((entry) => {
            if (entry.id !== folderId) {
                return entry;
            }

            return {
                ...entry,
                items: entry.items.map((entryItem) => {
                    if (entryItem.url !== item.url || entryItem.title !== item.title) {
                        return entryItem;
                    }

                    return {
                        ...entryItem,
                        title
                    };
                })
            };
        });

        await persistFolders(nextFolders);
        showToast('Saved title updated.');
    }

    function buildMovedItemsState(sourceFolderId, sourceItemIndex, targetFolderId, targetItemIndex) {
        const nextFolders = appState.folders.map((folder) => ({
            ...folder,
            items: [...folder.items]
        }));

        const sourceFolder = getFolderById(sourceFolderId, nextFolders);
        const targetFolder = getFolderById(targetFolderId, nextFolders);

        if (!sourceFolder || !targetFolder) {
            return { error: 'Could not find that folder.' };
        }

        if (!canMoveFolderItems(sourceFolder) || !canMoveFolderItems(targetFolder)) {
            return { error: 'Locked folders cannot move saved titles.' };
        }

        if (sourceItemIndex < 0 || sourceItemIndex >= sourceFolder.items.length) {
            return { error: 'Could not find that saved title.' };
        }

        const movingToSameFolder = sourceFolderId === targetFolderId;
        const existingTargetItem = !movingToSameFolder && targetFolder.items.some((item) => {
            return item.url === sourceFolder.items[sourceItemIndex].url;
        });

        if (existingTargetItem) {
            return { error: `Already in "${targetFolder.name}".` };
        }

        const [movedItem] = sourceFolder.items.splice(sourceItemIndex, 1);

        let insertIndex = typeof targetItemIndex === 'number'
            ? targetItemIndex
            : targetFolder.items.length;

        if (movingToSameFolder && sourceItemIndex < insertIndex) {
            insertIndex -= 1;
        }

        insertIndex = Math.max(0, Math.min(insertIndex, targetFolder.items.length));
        targetFolder.items.splice(insertIndex, 0, movedItem);

        return { folders: nextFolders };
    }

    async function reorderFolders(sourceFolderId, targetFolderId) {
        if (sourceFolderId === targetFolderId) {
            return;
        }

        const sourceFolder = getFolderById(sourceFolderId);
        const targetFolder = getFolderById(targetFolderId);
        if (!sourceFolder || !targetFolder) {
            return;
        }

        if ((sourceFolder.parentId || null) !== (targetFolder.parentId || null)) {
            showToast('Only matching sections can be reordered.');
            return;
        }

        const sourceIndex = findFolderIndex(sourceFolderId);
        const targetIndex = findFolderIndex(targetFolderId);
        if (sourceIndex === -1 || targetIndex === -1) {
            return;
        }

        const nextFolders = reorderArray(appState.folders, sourceIndex, targetIndex);
        await persistFolders(nextFolders);
    }

    async function moveItem(sourceFolderId, sourceItemIndex, targetFolderId, targetItemIndex) {
        const result = buildMovedItemsState(
            sourceFolderId,
            sourceItemIndex,
            targetFolderId,
            targetItemIndex
        );

        if (result.error) {
            showToast(result.error);
            return;
        }

        await persistFolders(result.folders);

        if (sourceFolderId !== targetFolderId) {
            const targetFolder = result.folders.find((folder) => folder.id === targetFolderId);
            if (targetFolder) {
                showToast(`Moved to "${targetFolder.name}".`);
            }
        }
    }

    function clearDragIndicators() {
        activeDragPayload = null;
        if (!sidebar) {
            return;
        }

        sidebar.querySelectorAll('.dragging, .drop-target').forEach((element) => {
            element.classList.remove('dragging', 'drop-target');
        });
    }

    function writeDragPayload(event, payload) {
        if (!event.dataTransfer) {
            return;
        }

        activeDragPayload = payload;
        const rawPayload = JSON.stringify(payload);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(DRAG_MIME, rawPayload);
        event.dataTransfer.setData('text/plain', rawPayload);
    }

    function readDragPayload(event) {
        return event.dataTransfer ? activeDragPayload : null;
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SIDEBAR RENDERING                                        ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function renderEmptyState(message) {
        const emptyRow = document.createElement('li');
        emptyRow.className = 'empty-state';
        emptyRow.textContent = message;
        folderList.appendChild(emptyRow);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PROFILE TABS                                             ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getActiveProfile() {
        const ids = getRootProfiles().map((profile) => String(profile.id));
        const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
        if (ids.length > 1 && saved === ALL_PROFILES) {
            return ALL_PROFILES;
        }

        return ids.includes(saved) ? saved : ids[0];
    }

    function setActiveProfile(profileId) {
        localStorage.setItem(ACTIVE_PROFILE_KEY, String(profileId));
    }

    function getProfileId(folderId) {
        const folder = getFolderById(folderId);
        return !folder || folder.parentId === null ? folderId : getProfileId(folder.parentId);
    }

    function showsAllProfiles() {
        return Boolean(searchQuery) || getActiveProfile() === ALL_PROFILES;
    }

    function renderProfileTabs() {
        const tabs = sidebar.querySelector('#profile-tabs');
        const addTab = tabs.querySelector('#create-profile');
        const focused = tabs.contains(document.activeElement) ? document.activeElement.dataset.profile : '';
        const active = getActiveProfile();
        const profiles = getRootProfiles();
        tabs.querySelectorAll('[data-profile]').forEach((tab) => tab.remove());

        const addTabButton = (id, name, profile) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'profile-tab';
            tab.dataset.profile = id;
            tab.title = name;
            tab.setAttribute('aria-pressed', String(id === active));

            if (profile && profile.icon) {
                tab.append(profile.icon);
            } else if (profile && profile.color) {
                const dot = document.createElement('i');
                dot.style.background = Shared.FOLDER_COLORS[profile.color];
                tab.appendChild(dot);
            }

            const label = document.createElement('span');
            label.textContent = name;
            tab.appendChild(label);
            if (profile && hasFolderLock(profile)) {
                tab.insertAdjacentHTML('beforeend', createIcon(canViewFolderItems(profile) ? 'unlocked' : 'locked', 14));
            }

            tab.addEventListener('click', () => {
                setActiveProfile(id);
                renderFolders();
            });
            addTab.before(tab);
            if (id === focused) {
                tab.focus();
            }
        };

        if (profiles.length > 1) {
            addTabButton(ALL_PROFILES, 'All');
        }
        profiles.forEach((profile) => addTabButton(String(profile.id), profile.name, profile));
    }

    function renderFolderTree(folderData, container) {
        const { folder, visibleItems, visibleChildren } = folderData;
        const row = document.createElement('li');
        row.className = 'folder-row';
        row.classList.add(`folder-depth-${Math.min(getFolderDepth(folder.id), 3)}`);
        row.classList.toggle('locked-folder', hasFolderLock(folder));
        row.classList.toggle('profile-row', folder.parentId === null);
        const isTabProfile = folder.parentId === null && !showsAllProfiles();
        row.classList.toggle('tab-profile', isTabProfile);
        row.draggable = isEditMode && !hasFolderLock(folder) && !hasLockedDescendant(folder.id);

        const header = document.createElement('div');
        header.className = 'folder-header';

        const left = document.createElement('div');
        left.className = 'folder-left';
        const folderLocked = hasFolderLock(folder);
        const folderUnlocked = canViewFolderItems(folder);

        const toggleFolderAccess = async (event) => {
            event.stopPropagation();

            if (searchQuery) {
                return;
            }

            if (folderLocked && !folderUnlocked) {
                const verified = await requestFolderAccess(folder, 'Open');
                if (!verified) {
                    return;
                }

                await setFolderCollapsed(folder.id, false);
                return;
            }

            if (!isTabProfile) {
                await setFolderCollapsed(folder.id, !folder.collapsed);
            }
        };

        const isClosed = (folderLocked && !folderUnlocked) || (folder.collapsed && !searchQuery && !isTabProfile);
        header.classList.toggle('is-closed', isClosed);
        header.addEventListener('click', (event) => {
            toggleFolderAccess(event).catch(() => {
                showToast('Could not update folder state.');
            });
        });

        const chevron = document.createElement('button');
        chevron.type = 'button';
        chevron.className = 'chevron';
        chevron.innerHTML = createIcon('chevron', 16);
        chevron.classList.toggle('collapsed', isClosed);
        chevron.setAttribute('aria-expanded', String(!isClosed));
        chevron.setAttribute('aria-label', folder.name);

        const title = document.createElement('span');
        title.className = 'folder-title';
        title.textContent = folder.name;

        const lockState = document.createElement('button');
        if (folderLocked) {
            lockState.type = 'button';
            lockState.className = 'folder-lock-state';
            lockState.innerHTML = createIcon(folderUnlocked ? 'unlocked' : 'locked', 16);
            lockState.title = folderUnlocked ? 'Lock again now' : 'Locked. Click to open it.';
            lockState.setAttribute('aria-label', lockState.title);
            lockState.classList.toggle('can-relock', folderUnlocked);
            lockState.addEventListener('click', (event) => {
                if (!folderUnlocked) {
                    return;
                }

                event.stopPropagation();
                relockFolders([folder.id]).then(() => {
                    renderFolders();
                    showToast(`Locked "${folder.name}" again.`);
                }).catch(() => {
                    showToast('Could not lock that section.');
                });
            });
        }

        if (isEditMode) {
            const actions = document.createElement('div');
            actions.className = 'folder-actions';

            const renameButton = document.createElement('button');
            renameButton.className = 'folder-action';
            renameButton.type = 'button';
            renameButton.textContent = 'Rename';
            renameButton.addEventListener('click', (event) => {
                event.stopPropagation();
                renameFolder(folder.id).catch(() => {
                    showToast(`Could not rename that ${getFolderLabel(folder).toLowerCase()}.`);
                });
            });
            actions.appendChild(renameButton);

            const styleButton = document.createElement('button');
            styleButton.className = 'folder-action';
            styleButton.type = 'button';
            styleButton.textContent = 'Style';
            styleButton.title = 'Choose a color and icon';
            styleButton.addEventListener('click', (event) => {
                event.stopPropagation();
                styleFolder(folder.id).catch(() => {
                    showToast('Could not change the style.');
                });
            });
            actions.appendChild(styleButton);

            const lockButton = document.createElement('button');
            lockButton.className = 'folder-action';
            lockButton.type = 'button';
            lockButton.textContent = 'Lock';
            lockButton.title = folderLocked ? `Manage ${getFolderLabel(folder).toLowerCase()} lock` : `Add ${getFolderLabel(folder).toLowerCase()} lock`;
            lockButton.addEventListener('click', (event) => {
                event.stopPropagation();
                handleFolderLockAction(folder.id).catch(() => {
                    showToast('Could not update that lock.');
                });
            });
            actions.appendChild(lockButton);

            const deleteButton = document.createElement('button');
            deleteButton.className = 'folder-action danger';
            deleteButton.type = 'button';
            deleteButton.textContent = 'Delete';
            deleteButton.title = `Delete ${getFolderLabel(folder).toLowerCase()}`;
            deleteButton.addEventListener('click', async (event) => {
                event.stopPropagation();

                const latestState = await getStoredState();
                appState = latestState;

                const latestFolder = getFolderById(folder.id, latestState.folders);
                if (!latestFolder) {
                    showToast('Could not find that section.');
                    return;
                }

                if (!canDeleteFolderNode(latestFolder, latestState.folders)) {
                    return;
                }

                if (hasFolderLock(latestFolder) && !latestState.settings.allowDeleteLockedFoldersWithoutPin) {
                    const verified = await requestFolderAccess(latestFolder, 'Delete', {
                        alwaysPrompt: true,
                        keepUnlocked: false
                    });
                    if (!verified) {
                        return;
                    }
                }

                const descendantIds = getFolderDescendants(latestFolder.id, latestState.folders).map((entry) => entry.id);
                const deleteConfirmed = await showConfirmDialog(
                    `Delete ${getFolderLabel(latestFolder)}`,
                    descendantIds.length
                        ? `Delete ${getFolderLabel(latestFolder).toLowerCase()} "${latestFolder.name}", its child sections, and all saved titles?`
                        : `Delete ${getFolderLabel(latestFolder).toLowerCase()} "${latestFolder.name}" and its saved titles?`,
                    'Delete'
                );
                if (!deleteConfirmed) {
                    return;
                }

                const blockedIds = new Set([latestFolder.id, ...descendantIds]);
                await backUp('Before deleting a folder');
                await persistFolders(appState.folders.filter((entry) => !blockedIds.has(entry.id)));
                syncUnlockedFolderIds(appState.folders, appState.folders, appState.settings, appState.settings);
                renderFolders();
            });
            actions.appendChild(deleteButton);

            header.appendChild(actions);
        }

        if (folder.color) {
            header.classList.add('has-color');
            header.style.setProperty('--folder-color', Shared.FOLDER_COLORS[folder.color]);
        }
        const icon = document.createElement('span');
        icon.className = 'folder-icon';
        if (folder.icon) {
            icon.textContent = folder.icon;
        } else {
            icon.innerHTML = createIcon(folder.parentId === null ? 'profile' : 'folder', 16);
        }
        left.append(icon, title);
        if (folderLocked) {
            left.appendChild(lockState);
        }

        const count = document.createElement('span');
        count.className = 'folder-count';
        count.textContent = String(getFolderItemCount(folder.id));
        left.append(count, chevron);
        header.prepend(left);
        row.appendChild(header);

        if (isEditMode && row.draggable) {
            row.addEventListener('dragstart', (event) => {
                event.stopPropagation();
                writeDragPayload(event, {
                    type: 'folder',
                    sourceFolderId: folder.id
                });
                row.classList.add('dragging');
            });

            row.addEventListener('dragend', () => {
                clearDragIndicators();
            });
        }

        if (isEditMode) {
            header.addEventListener('dragover', (event) => {
                const payload = readDragPayload(event);
                if (!payload) {
                    return;
                }

                if (payload.type === 'item' && !canMoveFolderItems(folder)) {
                    return;
                }

                if (payload.type === 'folder') {
                    const sourceFolder = getFolderById(payload.sourceFolderId);
                    if (!sourceFolder || (sourceFolder.parentId || null) !== (folder.parentId || null)) {
                        return;
                    }
                }

                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                row.classList.add('drop-target');
            });

            header.addEventListener('dragleave', (event) => {
                if (!row.contains(event.relatedTarget)) {
                    row.classList.remove('drop-target');
                }
            });

            header.addEventListener('drop', (event) => {
                const payload = readDragPayload(event);
                if (!payload) {
                    return;
                }

                if (payload.type === 'item' && !canMoveFolderItems(folder)) {
                    return;
                }

                event.preventDefault();
                clearDragIndicators();

                if (payload.type === 'folder') {
                    reorderFolders(payload.sourceFolderId, folder.id).catch(() => {
                        showToast('Could not reorder sections.');
                    });
                    return;
                }

                if (payload.type === 'item') {
                    moveItem(payload.sourceFolderId, payload.sourceItemIndex, folder.id).catch(() => {
                        showToast('Could not move that title.');
                    });
                }
            });
        }

        const branch = document.createElement('div');
        branch.className = 'folder-branch';

        if (isClosed) {
            container.appendChild(row);
            return;
        }

        const itemsList = document.createElement('ul');
        itemsList.className = 'folder-items';

        if (isEditMode) {
            itemsList.addEventListener('dragover', (event) => {
                const payload = readDragPayload(event);
                if (!payload || payload.type !== 'item') {
                    return;
                }

                if (!canMoveFolderItems(folder)) {
                    return;
                }

                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                itemsList.classList.add('drop-target');
            });

            itemsList.addEventListener('dragleave', (event) => {
                if (!itemsList.contains(event.relatedTarget)) {
                    itemsList.classList.remove('drop-target');
                }
            });

            itemsList.addEventListener('drop', (event) => {
                const payload = readDragPayload(event);
                if (!payload || payload.type !== 'item') {
                    return;
                }

                if (!canMoveFolderItems(folder)) {
                    return;
                }

                event.preventDefault();
                clearDragIndicators();
                moveItem(
                    payload.sourceFolderId,
                    payload.sourceItemIndex,
                    folder.id,
                    folder.items.length
                ).catch(() => {
                    showToast('Could not move that title.');
                });
            });
        }

        if (!folder.items.length && !visibleChildren.length) {
            const hint = document.createElement('li');
            hint.className = 'folder-drop-note';
            hint.textContent = isEditMode
                ? 'Drop saved titles here.'
                : folder.parentId === null
                    ? 'No folders yet.'
                    : 'No saved titles yet.';
            itemsList.appendChild(hint);
        } else if (folder.items.length && !visibleItems.length && !visibleChildren.length) {
            const hint = document.createElement('li');
            hint.className = 'folder-drop-note';
            hint.textContent = 'No saved titles match this search.';
            itemsList.appendChild(hint);
        } else {
            visibleItems.forEach(({ item, itemIndex }) => {
                const itemRow = document.createElement('li');
                itemRow.className = 'folder-item';
                itemRow.draggable = isEditMode && canMoveFolderItems(folder);

                const itemLeft = document.createElement('div');
                itemLeft.className = 'item-left';

                if (isEditMode) {
                    const dragHandle = document.createElement('span');
                    dragHandle.className = 'drag-handle';
                    dragHandle.innerHTML = createIcon('grip', 16);
                    itemLeft.appendChild(dragHandle);
                }

                const link = document.createElement('a');
                link.className = 'folder-item-link';
                link.textContent = item.title;
                link.title = item.title;
                link.href = item.url;
                if (!item.url.startsWith('#')) {
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                }
                link.dataset.titleBase = getTitleBase(item.url);
                link.dataset.videoId = getEpisodeId(item.url);
                if (appState.settings.showPosters) {
                    itemLeft.appendChild(createPoster(item));
                }
                link.draggable = false;

                if (isEditMode) {
                    const itemActions = document.createElement('div');
                    itemActions.className = 'item-actions';

                    const renameItemButton = document.createElement('button');
                    renameItemButton.className = 'item-action';
                    renameItemButton.type = 'button';
                    renameItemButton.innerHTML = createIcon('edit', 16);
                    renameItemButton.title = 'Rename';
                    renameItemButton.setAttribute('aria-label', `Rename ${item.title}`);
                    renameItemButton.addEventListener('click', (event) => {
                        event.stopPropagation();
                        renameItem(folder.id, itemIndex).catch(() => {
                            showToast('Could not rename that title.');
                        });
                    });
                    itemActions.appendChild(renameItemButton);

                    const removeButton = document.createElement('button');
                    removeButton.className = 'item-action danger';
                    removeButton.type = 'button';
                    removeButton.innerHTML = createIcon('close', 16);
                    removeButton.title = 'Remove';
                    removeButton.setAttribute('aria-label', `Remove ${item.title}`);
                    removeButton.addEventListener('click', async (event) => {
                        event.stopPropagation();

                        const removeConfirmed = await confirmShowRemoval(folder.name, item.title);
                        if (!removeConfirmed) {
                            return;
                        }

                        removeSavedItem(folder.id, item).catch(() => {
                            showToast('Could not remove that title.');
                        });
                    });
                    itemActions.appendChild(removeButton);
                    itemRow.appendChild(itemActions);
                }

                const [titleType, titleId] = JSON.parse(link.dataset.titleBase || '[]');
                if (titleType === 'series' && appState.settings.showWatchMarks && !showEpisodes.has(titleId)) {
                    itemRow.dataset.showId = titleId;
                    showObserver.observe(itemRow);
                }

                const copy = document.createElement('div');
                copy.className = 'item-copy';
                const progressBar = document.createElement('div');
                progressBar.className = 'item-progress';
                copy.append(link, progressBar);
                itemLeft.appendChild(copy);
                itemRow.prepend(itemLeft);
                itemsList.appendChild(itemRow);

                if (isEditMode) {
                    itemRow.addEventListener('dragstart', (event) => {
                        event.stopPropagation();
                        writeDragPayload(event, {
                            type: 'item',
                            sourceFolderId: folder.id,
                            sourceItemIndex: itemIndex
                        });
                        itemRow.classList.add('dragging');
                    });

                    itemRow.addEventListener('dragend', () => {
                        clearDragIndicators();
                    });

                    itemRow.addEventListener('dragover', (event) => {
                        const payload = readDragPayload(event);
                        if (!payload || payload.type !== 'item') {
                            return;
                        }

                        event.preventDefault();
                        event.stopPropagation();
                        event.dataTransfer.dropEffect = 'move';
                        itemRow.classList.add('drop-target');
                    });

                    itemRow.addEventListener('dragleave', (event) => {
                        if (!itemRow.contains(event.relatedTarget)) {
                            itemRow.classList.remove('drop-target');
                        }
                    });

                    itemRow.addEventListener('drop', (event) => {
                        const payload = readDragPayload(event);
                        if (!payload || payload.type !== 'item') {
                            return;
                        }

                        event.preventDefault();
                        event.stopPropagation();
                        clearDragIndicators();
                        moveItem(
                            payload.sourceFolderId,
                            payload.sourceItemIndex,
                            folder.id,
                            itemIndex
                        ).catch(() => {
                            showToast('Could not move that title.');
                        });
                    });
                }
            });
        }

        if (itemsList.childNodes.length) {
            branch.appendChild(itemsList);
        }

        if (visibleChildren.length) {
            const childList = document.createElement('ul');
            childList.className = 'child-folder-list';
            visibleChildren.forEach((childFolderData) => {
                renderFolderTree(childFolderData, childList);
            });
            branch.appendChild(childList);
        }

        row.appendChild(branch);
        container.appendChild(row);
    }

    function getRenderKey() {
        const { windowPosition: savedWindow, launcherPositions: savedLaunchers, ...settings } = appState.settings;
        const watchedOrder = settings.sortMode === 'unwatched' && !isEditMode
            ? appState.folders.map((folder) => folder.items.map((item) => (isWatched(item) ? 1 : 0)).join(''))
            : '';
        return JSON.stringify([appState.folders, settings, searchQuery, isEditMode, getActiveProfile(), [...unlockedFolderIds], watchedOrder]);
    }

    function renderFolders() {
        const renderKey = getRenderKey();
        if (renderKey !== lastRenderKey) {
            lastRenderKey = renderKey;
            drawFolders();
        }

        updateSavedMarkers();
    }

    function getFoldersWithTitle(titleBase) {
        if (!titleBase) {
            return [];
        }

        return appState.folders.filter((folder) => {
            return (
                canViewFolderItems(folder) &&
                !findLockedAncestor(folder.id) &&
                folder.items.some((item) => getTitleBase(item.url) === titleBase)
            );
        });
    }

    function getEpisodeId(url) {
        const match = String(url || '').match(DETAIL_ROUTE_PATTERN);
        const videoId = match && match[3] ? safeDecode(match[3]) : '';
        return match && videoId !== safeDecode(match[2]) ? videoId : '';
    }

    function createPoster(item) {
        const frame = document.createElement('span');
        frame.className = 'item-poster';
        frame.textContent = item.title.charAt(0).toUpperCase();

        const match = item.url.match(DETAIL_ROUTE_PATTERN);
        const id = match ? safeDecode(match[2]) : '';
        const source = item.poster || (/^tt\d+$/.test(id) ? `https://images.metahub.space/poster/small/${id}/img` : '');
        if (source) {
            const image = document.createElement('img');
            image.alt = '';
            image.loading = 'lazy';
            image.draggable = false;
            image.addEventListener('error', () => image.remove());
            image.src = source;
            frame.appendChild(image);
        }

        return frame;
    }

    function refreshWatchHistory() {
        const nextHistory = new Map();

        ['library', 'library_recent'].forEach((key) => {
            try {
                const items = (JSON.parse(localStorage.getItem(key) || '{}') || {}).items || {};
                Object.entries(items).forEach(([id, entry]) => {
                    if (entry && entry.state) {
                        nextHistory.set(JSON.stringify([entry.type, id]), entry.state);
                    }
                });
            } catch (error) {
            }
        });

        watchHistory = nextHistory;
        Promise.all([...showEpisodes.keys()].map(readWatchedEpisodes)).then((changes) => {
            if (changes.some(Boolean)) {
                scheduleMarkerUpdate();
            }
        });
    }

    async function readTraktData() {
        const result = await new Promise((resolve) => {
            chrome.storage.local.get([TRAKT_MARKS_KEY, TRAKT_STATUS_KEY], (stored) => {
                resolve(chrome.runtime.lastError ? {} : stored);
            });
        });
        traktMarks = { movies: {}, shows: {}, ...result[TRAKT_MARKS_KEY] };
        traktStatus = result[TRAKT_STATUS_KEY] || {};
        updateTraktStatus();
        renderFolders();
    }

    function requestTraktSync() {
        if (traktStatus.connected && storageAvailable() && chrome.runtime.sendMessage) {
            chrome.runtime.sendMessage({ type: 'chimera-trakt-sync' }, () => chrome.runtime.lastError);
        }
    }

    function isTraktScrobbling() {
        try {
            const { trakt } = JSON.parse(localStorage.getItem('profile')).auth.user;
            return Date.now() / 1000 < trakt.created_at + trakt.expires_in;
        } catch (error) {
            return false;
        }
    }

    function updateTraktStatus() {
        const button = sidebar.querySelector('#trakt-status');
        const scrobbling = isTraktScrobbling();
        const marksOn = Boolean(traktStatus.connected);
        button.querySelector('span').textContent = scrobbling ? '\u{1F7E2}' : '\u{1F534}';
        button.classList.toggle('marks-on', marksOn);
        button.title = [
            `Stremio's Trakt scrobbling: ${scrobbling ? 'connected' : 'not connected'}`,
            `+ Watched marks from Trakt: ${marksOn ? 'connected' : 'not connected'}`
        ].join('\n');
    }

    function openStremioTraktSettings() {
        const page = '#/settings/integrations';
        const endsAt = Date.now() + 5000;
        window.location.hash = page;

        const check = () => {
            const app = document.getElementById('app');
            if (window.location.hash !== page || (app && /trakt/i.test(app.innerText))) {
                return;
            }

            if (Date.now() > endsAt) {
                window.location.hash = '#/settings';
                return;
            }

            window.setTimeout(check, 250);
        };
        window.setTimeout(check, 250);
    }

    async function showTraktDialog() {
        const scrobbling = isTraktScrobbling();
        const lastSync = traktStatus.lastSync ? new Date(traktStatus.lastSync).toLocaleString() : '';
        const marks = !traktStatus.connected
            ? 'Not connected.'
            : traktStatus.error || (lastSync ? `Connected. Last updated ${lastSync}.` : 'Connected.');
        const action = await showChoiceDialog(
            'Trakt Scrobbling+',
            `${scrobbling ? '\u{1F7E2}' : '\u{1F534}'} Stremio Trakt scrobbling: ${scrobbling ? 'connected' : 'not connected'}. ` +
            `+ Watched marks from Trakt: ${marks}`,
            [
                { label: scrobbling ? 'Open Stremio settings' : 'Connect in Stremio settings', value: 'stremio' },
                { label: 'Chimera Folders Trakt settings', value: 'chimera' }
            ]
        );

        if (action === 'stremio') {
            openStremioTraktSettings();
        } else if (action === 'chimera') {
            await openSettingsPage('trakt');
        }
    }

    function getTraktMark(titleBase, episodeId) {
        if (!titleBase || !traktStatus.connected) {
            return null;
        }

        const [type, id] = JSON.parse(titleBase);
        if (type === 'movie') {
            return traktMarks.movies[id] ? { done: true } : null;
        }

        const show = traktMarks.shows[id];
        const episode = show && episodeId ? episodeId.match(/:(\d+):(\d+)$/) : null;
        const seen = episode && (show.seen[episode[1]] || []).includes(Number(episode[2]));
        return seen ? { done: true } : null;
    }

    async function loadShowEpisodes(id) {
        if (showEpisodes.has(id) || !/^tt\d+$/.test(id)) {
            return;
        }

        showEpisodes.set(id, null);
        try {
            const response = await fetch(`https://v3-cinemeta.strem.io/meta/series/${id}.json`);
            const { meta } = await response.json();
            showEpisodes.set(id, meta.videos
                .map((video) => ({
                    id: video.id,
                    season: Number(video.season),
                    episode: Number(video.episode === undefined ? video.number : video.episode),
                    aired: Date.parse(video.released) <= Date.now()
                }))
                .filter((video) => Number.isInteger(video.season) && Number.isInteger(video.episode))
                .sort((left, right) => left.season - right.season || left.episode - right.episode));
        } catch (error) {
            window.setTimeout(() => showEpisodes.delete(id), 60000);
            return;
        }

        await readWatchedEpisodes(id);
        scheduleMarkerUpdate();
    }

    async function readWatchedEpisodes(id) {
        const episodes = showEpisodes.get(id);
        const state = watchHistory.get(JSON.stringify(['series', id]));
        const raw = (state && state.watched) || '';
        const known = watchedEpisodes.get(id);
        if (!episodes || (known && known.raw === raw)) {
            return false;
        }

        const entry = { raw, ids: new Set() };
        watchedEpisodes.set(id, entry);
        const match = raw.match(/^(.+):(\d+):([^:]+)$/);
        const anchor = match ? episodes.findIndex((episode) => episode.id === match[1]) : -1;
        if (anchor === -1) {
            return true;
        }

        try {
            const packed = Uint8Array.from(atob(match[3]), (character) => character.charCodeAt(0));
            const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
            const bits = new Uint8Array(await new Response(stream).arrayBuffer());
            const offset = Number(match[2]) - 1 - anchor;
            episodes.forEach((episode, index) => {
                const position = index + offset;
                if (position >= 0 && (bits[position >> 3] >> (position & 7)) & 1) {
                    entry.ids.add(episode.id);
                }
            });
        } catch (error) {
        }

        return true;
    }

    function scheduleMarkerUpdate() {
        window.clearTimeout(scheduleMarkerUpdate.timeoutId);
        scheduleMarkerUpdate.timeoutId = window.setTimeout(renderFolders, 80);
    }

    function getShowProgress(id, state) {
        const seen = new Map();
        const addSeen = (season, episode) => {
            if (season > 0) {
                seen.set(season, (seen.get(season) || new Set()).add(episode));
            }
        };
        const watched = watchedEpisodes.get(id);
        const episodes = showEpisodes.get(id) || [];
        const aired = episodes.filter((episode) => episode.season > 0 && episode.aired);
        episodes.forEach((episode) => {
            if (watched && watched.ids.has(episode.id)) {
                addSeen(episode.season, episode.episode);
            }
        });
        const traktShow = traktStatus.connected ? traktMarks.shows[id] : null;
        Object.entries((traktShow && traktShow.seen) || {}).forEach(([season, numbers]) => {
            numbers.forEach((number) => addSeen(Number(season), number));
        });

        const last = String((state && state.video_id) || '').match(/:(\d+):(\d+)$/);
        const season = last && Number(last[1]) > 0 ? Number(last[1]) : Math.max(0, ...seen.keys());
        if (!season) {
            return null;
        }

        const inSeason = aired.filter((episode) => episode.season === season);
        const isSeen = (episode) => Boolean(seen.get(episode.season) && seen.get(episode.season).has(episode.episode));
        return {
            season,
            seasons: new Set(aired.map((episode) => episode.season)).size,
            episodes: seen.has(season) ? seen.get(season).size : 0,
            seasonEpisodes: inSeason.length,
            total: aired.filter(isSeen).length,
            aired: aired.length,
            done: aired.length > 0 && aired.every(isSeen)
        };
    }

    function getWatchMark(titleBase, episodeId) {
        if (!appState.settings.showWatchMarks || !titleBase) {
            return null;
        }

        const state = watchHistory.get(titleBase);
        const trakt = getTraktMark(titleBase, episodeId);
        const isSeries = JSON.parse(titleBase)[0] !== 'movie';
        const progress = state && state.duration > 0
            ? Math.min(100, Math.round((state.timeOffset / state.duration) * 100))
            : 0;
        const traktDone = { text: '\u2713', title: 'Watched on Trakt', progress: 0 };

        if (!isSeries) {
            if (progress > 0) {
                return { text: `${progress}% watched`, title: `${progress}% watched`, progress };
            }

            if (state && (state.timesWatched > 0 || state.flaggedWatched > 0)) {
                return { text: '\u2713', title: 'Watched', progress: 0 };
            }

            return trakt ? traktDone : null;
        }

        const id = JSON.parse(titleBase)[1];
        const watched = watchedEpisodes.get(id);

        if (episodeId) {
            if (state && episodeId === state.video_id && progress > 0) {
                return { text: `${progress}% watched`, title: `${progress}% watched`, progress };
            }

            if (watched && watched.ids.has(episodeId)) {
                return { text: '\u2713', title: 'Watched', progress: 0 };
            }

            return trakt ? traktDone : null;
        }

        const show = getShowProgress(id, state);
        if (!show) {
            return null;
        }

        const seasonShare = show.seasonEpisodes ? Math.min(100, Math.round((show.episodes / show.seasonEpisodes) * 100)) : 0;

        if (show.done && !progress) {
            return { text: '\u2713', title: `All ${show.aired} episodes watched`, progress: 0 };
        }

        const lastEpisode = String((state && state.video_id) || '').match(/:(\d+):(\d+)$/);
        return {
            text: `S ${show.season}${show.seasons ? `/${show.seasons}` : ''}\nE ${show.episodes}${show.seasonEpisodes ? `/${show.seasonEpisodes}` : ''}`,
            title: [
                `Season ${show.season}${show.seasons ? ` of ${show.seasons}` : ''}`,
                `${show.episodes}${show.seasonEpisodes ? ` of ${show.seasonEpisodes}` : ''} episodes of this season watched`,
                show.aired ? `${show.total} of ${show.aired} episodes watched in total` : '',
                lastEpisode ? `Last opened S${lastEpisode[1]} E${lastEpisode[2]}${progress > 0 ? `, ${progress}% watched` : ''}` : ''
            ].filter(Boolean).join('\n'),
            progress: seasonShare
        };
    }

    function isWatched(item) {
        const titleBase = getTitleBase(item.url);
        if (!titleBase) {
            return false;
        }

        const [type, id] = JSON.parse(titleBase);
        const episodeId = getEpisodeId(item.url);
        if (getTraktMark(titleBase, episodeId)) {
            return true;
        }

        const state = watchHistory.get(titleBase);
        if (type === 'movie') {
            return Boolean(state) && (state.timesWatched > 0 || state.flaggedWatched > 0);
        }

        if (episodeId) {
            return Boolean(watchedEpisodes.has(id) && watchedEpisodes.get(id).ids.has(episodeId));
        }

        const show = getShowProgress(id, state);
        return Boolean(show && show.done);
    }

    function updateWatchMark(row, link) {
        const isNew = { text: 'Not started', title: 'Not watched yet', progress: 0 };
        const mark = getWatchMark(link.dataset.titleBase, link.dataset.videoId) ||
            (appState.settings.showWatchMarks && link.dataset.titleBase ? isNew : null);
        const isDone = Boolean(mark) && mark.text === '\u2713';
        let badge = row.querySelector('.item-watch-mark');

        if (!mark) {
            if (badge) {
                badge.remove();
            }
        } else {
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'item-watch-mark';
                link.parentElement.after(badge);
            }

            badge.textContent = isDone ? `${mark.text} Watched` : mark.text;
            badge.title = mark.title;
            badge.classList.toggle('is-done', isDone);
            badge.classList.toggle('is-new', mark.text === isNew.text);
        }

        row.classList.toggle('has-progress', Boolean(mark && mark.progress));
        row.style.setProperty('--watch-progress', `${mark ? mark.progress : 0}%`);
    }

    function updateSavedMarkers() {
        const currentBase = getTitleBase(window.location.hash.trim());

        folderList.querySelectorAll('.folder-item-link').forEach((link) => {
            const isCurrent = Boolean(currentBase) && link.dataset.titleBase === currentBase;
            const row = link.closest('.folder-item');
            row.classList.toggle('current-title', isCurrent);
            updateWatchMark(row, link);
        });

        sidebar.querySelector('#sort-mode').value = appState.settings.sortMode;

        updateNowCard();
        const savedIn = getFoldersWithTitle(currentBase);
        const addButton = sidebar.querySelector('#add-button');
        addButton.textContent = savedIn.length ? 'Saved \u2713' : 'Save';
        addButton.classList.toggle('is-saved', savedIn.length > 0);
        addButton.title = savedIn.length
            ? `Saved in ${savedIn.map((folder) => folder.name).join(', ')}. Click to add it to another folder.`
            : 'Save the open title to a folder';
    }

    function updateNowCard() {
        const card = sidebar.querySelector('#now-card');
        card.hidden = !isDetailPage();
        if (card.hidden) {
            return;
        }

        const selection = getCurrentSelection();
        const url = window.location.hash.trim();
        const title = selection ? selection.title : 'Loading...';
        const cardKey = JSON.stringify([url, title]);
        if (card.dataset.key === cardKey) {
            return;
        }

        card.dataset.key = cardKey;
        card.querySelector('#now-title').textContent = title;
        const oldPoster = card.querySelector('.item-poster');
        if (oldPoster) {
            oldPoster.remove();
        }
        card.prepend(createPoster({ title, url }));
    }

    function watchOpenTitle() {
        updateSavedMarkers();
        window.clearInterval(watchOpenTitle.intervalId);
        const endsAt = Date.now() + 10000;
        watchOpenTitle.intervalId = window.setInterval(() => {
            updateNowCard();
            if (!isDetailPage() || Date.now() > endsAt) {
                window.clearInterval(watchOpenTitle.intervalId);
            }
        }, 400);
    }

    function drawFolders() {
        if (!folderList) {
            return;
        }

        folderList.innerHTML = '';
        renderProfileTabs();

        const activeProfile = getActiveProfile();
        const visibleFolders = getVisibleFolderData().filter(({ folder }) => {
            return showsAllProfiles() || String(folder.id) === activeProfile;
        });

        if (!getRootProfiles().length) {
            renderEmptyState('Press + to create a profile.');
            return;
        }

        if (!visibleFolders.length) {
            renderEmptyState('No folders or titles match that search.');
            return;
        }

        visibleFolders.forEach((folderData) => {
            renderFolderTree(folderData, folderList);
        });
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STREMIO PAGE DETECTION                                   ║
    ╚════════════════════════════════════════════════════════════╝
    */

    const DETAIL_ROUTE_PATTERN = /^#\/(?:metadetails|detail)\/([^/?]+)\/([^/?]+)(?:\/([^/?]+))?\/?(?:\?(.*))?$/;

    function safeDecode(value) {
        try {
            return decodeURIComponent(value);
        } catch (error) {
            return value;
        }
    }

    function getTitleKey(url) {
        const match = String(url || '').match(DETAIL_ROUTE_PATTERN);
        if (!match) {
            return url;
        }

        const type = safeDecode(match[1]);
        const id = safeDecode(match[2]);
        const videoId = match[3] ? safeDecode(match[3]) : '';
        const season = new URLSearchParams(match[4] || '').get('season') || '';

        return JSON.stringify([type, id, videoId === id ? '' : videoId, season]);
    }

    function getTitleBase(url) {
        const match = String(url || '').match(DETAIL_ROUTE_PATTERN);
        return match ? JSON.stringify([safeDecode(match[1]), safeDecode(match[2])]) : '';
    }

    function findDetailTitle() {
        const heroes = Array.from(document.querySelectorAll('[class*="details-"] [class*="hero-"], [class*="details-"] [class*="copy-"]'));

        for (const hero of heroes) {
            const logo = hero.querySelector('[class*="logo-"][title]');
            const name = hero.querySelector('[class*="name-"]');
            const heading = hero.querySelector('h1');
            const title = getSafeText(
                (logo && logo.getAttribute('title')) ||
                (name && name.textContent) ||
                (heading && heading.textContent),
                ''
            );

            if (title) {
                return title;
            }
        }

        return '';
    }

    function isDetailPage() {
        return DETAIL_ROUTE_PATTERN.test(window.location.hash.trim());
    }

    function getCurrentSelection() {
        if (!isDetailPage()) {
            return null;
        }

        const url = window.location.hash.trim();
        const title = findDetailTitle();
        if (!title) {
            return null;
        }

        const videoId = safeDecode(url.match(DETAIL_ROUTE_PATTERN)[3] || '');
        const episode = videoId.match(/:(\d+):(\d+)$/);
        return {
            title: episode ? `${title} S${episode[1]} E${episode[2]}` : title,
            url
        };
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SIDEBAR ACTIONS                                          ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function hideQuickAdd() {
        quickAddSelection = null;
        quickAddButton.classList.remove('visible');
    }

    function showQuickAdd(link) {
        const match = String(link.getAttribute('href') || '').match(DETAIL_ROUTE_PATTERN);
        const title = getSafeText(link.title, '');
        if (!match || !title) {
            hideQuickAdd();
            return;
        }

        const frame = (link.querySelector('[class*="poster-container"]') || link).getBoundingClientRect();
        const image = link.querySelector('img[class*="poster-image"]');
        const url = `#/metadetails/${match[1]}/${match[2]}`;
        const savedIn = getFoldersWithTitle(getTitleBase(url));

        quickAddSelection = { title, url, poster: image ? image.src : '' };
        quickAddButton.textContent = savedIn.length ? '\u2713' : '+';
        quickAddButton.title = savedIn.length
            ? `Saved in ${savedIn.map((folder) => folder.name).join(', ')}. Click to add it to another folder.`
            : `Add "${title}" to a folder`;
        quickAddButton.setAttribute('aria-label', quickAddButton.title);
        quickAddButton.style.left = `${frame.right - 42}px`;
        quickAddButton.style.top = `${frame.bottom - 46}px`;
        quickAddButton.classList.add('visible');
    }

    function bindQuickAdd() {
        quickAddButton = document.createElement('button');
        quickAddButton.id = 'chimera-quick-add';
        quickAddButton.type = 'button';
        document.body.appendChild(quickAddButton);

        document.addEventListener('pointerover', (event) => {
            if (!appState.settings.showQuickAdd || event.pointerType === 'touch' || event.target === quickAddButton) {
                return;
            }

            const link = event.target.closest ? event.target.closest('a[class*="meta-item-link"]') : null;
            if (link) {
                showQuickAdd(link);
            } else if (quickAddSelection) {
                hideQuickAdd();
            }
        });
        document.addEventListener('scroll', () => {
            if (quickAddSelection) {
                hideQuickAdd();
            }
        }, { capture: true, passive: true });
        window.addEventListener('hashchange', hideQuickAdd);

        quickAddButton.addEventListener('click', () => {
            const selection = quickAddSelection;
            hideQuickAdd();
            showFolderPicker(selection).catch(() => {
                showToast('Could not add this item right now.');
            });
        });
    }

    async function openSettingsPage(section = '') {
        const fallbackUrl = storageAvailable() && chrome.runtime
            ? chrome.runtime.getURL('settings.html')
            : '';

        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
            if (fallbackUrl) {
                window.open(fallbackUrl, '_blank', 'noopener');
            }
            return;
        }

        chrome.runtime.sendMessage({ type: 'chimera-open-settings', section }, (response) => {
            if (chrome.runtime.lastError || !response || !response.ok) {
                if (fallbackUrl) {
                    window.open(fallbackUrl, '_blank', 'noopener');
                } else {
                    showToast('Could not open settings.');
                }
            }
        });
    }

    async function toggleSidebarPin() {
        await saveState({
            ...appState,
            settings: {
                ...appState.settings,
                sidebarMinimized: !appState.settings.sidebarMinimized
            }
        });

        applySidebarVisibility();
    }

    function createFolderRecord(name, parentId) {
        return {
            id: Date.now() + Math.floor(Math.random() * 1000),
            type: parentId === null ? 'profile' : 'folder',
            parentId,
            name,
            collapsed: false,
            items: [],
            lock: null
        };
    }

    function showNameEntryDialog(title, description, label, placeholder, submitLabel, currentName = '') {
        return new Promise((resolve) => {
            const dialog = createDialogShell(title, description);
            const form = document.createElement('form');
            form.className = 'dialog-form';

            const nameField = document.createElement('label');
            nameField.className = 'dialog-field';
            const nameLabel = document.createElement('span');
            nameLabel.textContent = label;
            const nameInput = document.createElement('input');
            nameInput.className = 'dialog-input';
            nameInput.type = 'text';
            nameInput.autocomplete = 'off';
            nameInput.value = currentName;
            nameInput.placeholder = placeholder;

            const actionRow = document.createElement('div');
            actionRow.className = 'dialog-actions';

            const saveButton = document.createElement('button');
            saveButton.className = 'picker-action';
            saveButton.type = 'submit';
            saveButton.textContent = submitLabel;

            const cancelButton = document.createElement('button');
            cancelButton.className = 'picker-cancel dialog-inline-cancel';
            cancelButton.type = 'button';
            cancelButton.textContent = 'Cancel';

            const closeDialog = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };

            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            form.addEventListener('submit', (event) => {
                event.preventDefault();

                const name = getSafeText(nameInput.value, '');
                if (!name) {
                    dialog.setError(`${label} cannot be empty.`);
                    return;
                }

                closeDialog(name);
            });

            nameField.appendChild(nameLabel);
            nameField.appendChild(nameInput);
            actionRow.appendChild(saveButton);
            actionRow.appendChild(cancelButton);
            form.appendChild(nameField);
            form.appendChild(actionRow);
            dialog.box.appendChild(form);
            document.body.appendChild(dialog.backdrop);
            nameInput.select();
        });
    }

    function showCreateFolderDialog() {
        return new Promise((resolve) => {
            const profiles = getRootProfiles();
            if (!profiles.length) {
                resolve(null);
                return;
            }

            const dialog = createDialogShell(
                'Create Folder',
                'Choose the profile for the new folder. Turn on sub folder if it belongs inside an existing folder.'
            );
            const form = document.createElement('form');
            form.className = 'dialog-form';

            const nameField = document.createElement('label');
            nameField.className = 'dialog-field';
            const nameLabel = document.createElement('span');
            nameLabel.textContent = 'Folder Name';
            const nameInput = document.createElement('input');
            nameInput.className = 'dialog-input';
            nameInput.type = 'text';
            nameInput.autocomplete = 'off';
            nameInput.placeholder = 'New folder name';

            const profileField = document.createElement('label');
            profileField.className = 'dialog-field';
            const profileLabel = document.createElement('span');
            profileLabel.textContent = 'Profile';
            const profileSelect = document.createElement('select');
            profileSelect.className = 'dialog-select';

            profiles.forEach((profile) => {
                const option = document.createElement('option');
                option.value = String(profile.id);
                option.textContent = profile.name;
                profileSelect.appendChild(option);
            });
            if (getActiveProfile() !== ALL_PROFILES) {
                profileSelect.value = getActiveProfile();
            }

            const subFolderField = document.createElement('label');
            subFolderField.className = 'dialog-checkbox-row';
            const subFolderInput = document.createElement('input');
            subFolderInput.type = 'checkbox';
            const subFolderLabel = document.createElement('span');
            subFolderLabel.textContent = 'Create Sub Folder';
            subFolderField.appendChild(subFolderInput);
            subFolderField.appendChild(subFolderLabel);

            const parentField = document.createElement('label');
            parentField.className = 'dialog-field';
            const parentLabel = document.createElement('span');
            parentLabel.textContent = 'Parent Folder';
            const parentSelect = document.createElement('select');
            parentSelect.className = 'dialog-select';

            const helper = document.createElement('div');
            helper.className = 'dialog-helper';

            const syncCreateMode = () => {
                const selectedProfileId = Number(profileSelect.value);
                const directFolders = getChildFolders(selectedProfileId).filter((entry) => entry.parentId === selectedProfileId);

                parentSelect.innerHTML = '';
                directFolders.forEach((folder) => {
                    const option = document.createElement('option');
                    option.value = String(folder.id);
                    option.textContent = folder.name;
                    parentSelect.appendChild(option);
                });

                const isSubFolder = subFolderInput.checked;
                parentField.style.display = isSubFolder ? 'flex' : 'none';
                parentSelect.disabled = !isSubFolder || !directFolders.length;
                saveButton.textContent = isSubFolder ? 'Create Sub Folder' : 'Create';

                helper.textContent = isSubFolder
                    ? directFolders.length
                        ? 'Pick the folder that should hold this sub folder.'
                        : 'Create a folder in this profile first before adding a sub folder.'
                    : 'The new folder will be created directly inside the selected profile.';
            };

            const actionRow = document.createElement('div');
            actionRow.className = 'dialog-actions';

            const saveButton = document.createElement('button');
            saveButton.className = 'picker-action';
            saveButton.type = 'submit';
            saveButton.textContent = 'Create';

            const cancelButton = document.createElement('button');
            cancelButton.className = 'picker-cancel dialog-inline-cancel';
            cancelButton.type = 'button';
            cancelButton.textContent = 'Cancel';

            const closeDialog = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };

            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            profileSelect.addEventListener('change', syncCreateMode);
            subFolderInput.addEventListener('change', syncCreateMode);

            form.addEventListener('submit', (event) => {
                event.preventDefault();

                const name = getSafeText(nameInput.value, '');
                if (!name) {
                    dialog.setError('Folder name cannot be empty.');
                    return;
                }

                const profileId = Number(profileSelect.value);
                if (!Number.isFinite(profileId)) {
                    dialog.setError('Choose a profile first.');
                    return;
                }

                let parentId = profileId;

                if (subFolderInput.checked) {
                    parentId = Number(parentSelect.value);
                    if (!Number.isFinite(parentId)) {
                        dialog.setError('Choose a parent folder first.');
                        return;
                    }
                }

                closeDialog({
                    name,
                    parentId
                });
            });

            nameField.appendChild(nameLabel);
            nameField.appendChild(nameInput);
            profileField.appendChild(profileLabel);
            profileField.appendChild(profileSelect);
            parentField.appendChild(parentLabel);
            parentField.appendChild(parentSelect);
            actionRow.appendChild(saveButton);
            actionRow.appendChild(cancelButton);
            form.appendChild(nameField);
            form.appendChild(profileField);
            form.appendChild(subFolderField);
            form.appendChild(parentField);
            form.appendChild(helper);
            form.appendChild(actionRow);
            dialog.box.appendChild(form);
            document.body.appendChild(dialog.backdrop);
            syncCreateMode();
            nameInput.focus();
        });
    }

    async function createProfile() {
        const name = await showNameEntryDialog(
            'Create Profile',
            'Profiles sit at the top of the tree and can hold folders or saved titles.',
            'Profile Name',
            'New profile name',
            'Create'
        );

        if (name === null) {
            return;
        }

        const exists = getRootProfiles().some((folder) => {
            return folder.name.toLowerCase() === name.toLowerCase();
        });

        if (exists) {
            showToast('Profile already exists.');
            return;
        }

        const profile = createFolderRecord(name, null);
        const nextFolders = [
            ...appState.folders,
            profile
        ];
        setActiveProfile(profile.id);

        await persistFolders(nextFolders);
        showToast(`Profile "${name}" created.`);
    }

    async function createFolder() {
        const profiles = getRootProfiles();
        if (!profiles.length) {
            showToast('Create a profile first.');
            return;
        }

        const result = await showCreateFolderDialog();
        if (!result) {
            return;
        }

        const parentFolder = getFolderById(result.parentId);
        if (!parentFolder) {
            showToast('Choose a valid parent section.');
            return;
        }

        if (hasFolderLock(parentFolder)) {
            showToast(`${getFolderDisplayName(parentFolder)} is locked.`);
            return;
        }

        const lockedAncestor = findLockedAncestor(parentFolder.id);
        if (lockedAncestor) {
            showToast(`${getFolderDisplayName(lockedAncestor)} is locked.`);
            return;
        }

        const exists = appState.folders.some((folder) => {
            return (
                (folder.parentId || null) === result.parentId &&
                folder.name.toLowerCase() === result.name.toLowerCase()
            );
        });

        const createdFolderLabel = getChildFolderLabel(parentFolder);

        if (exists) {
            showToast(`${createdFolderLabel} already exists.`);
            return;
        }

        const nextFolders = [
            ...appState.folders,
            createFolderRecord(result.name, result.parentId)
        ];
        if (getActiveProfile() !== ALL_PROFILES) {
            setActiveProfile(getProfileId(result.parentId));
        }

        await persistFolders(nextFolders);
        showToast(`${createdFolderLabel} "${result.name}" created.`);
    }

    async function backUp(reason) {
        try {
            await writeQueue;
            await Shared.addBackup(reason);
        } catch (error) {
            showToast('Could not make an automatic backup.');
        }
    }

    function appendDialogActions(dialog, form, submitLabel, onCancel) {
        const row = document.createElement('div');
        row.className = 'dialog-actions';
        const submitButton = document.createElement('button');
        submitButton.className = 'picker-action';
        submitButton.type = 'submit';
        submitButton.textContent = submitLabel;
        const cancelButton = document.createElement('button');
        cancelButton.className = 'picker-cancel dialog-inline-cancel';
        cancelButton.type = 'button';
        cancelButton.textContent = 'Cancel';
        cancelButton.addEventListener('click', onCancel);
        row.append(submitButton, cancelButton);
        form.appendChild(row);
        dialog.box.appendChild(form);
        document.body.appendChild(dialog.backdrop);
        return submitButton;
    }

    function createDialogField(labelText, control) {
        const field = document.createElement('label');
        field.className = 'dialog-field';
        const label = document.createElement('span');
        label.textContent = labelText;
        field.append(label, control);
        return field;
    }

    function getOpenFolders() {
        return appState.folders.filter((folder) => canViewFolderItems(folder) && !findLockedAncestor(folder.id));
    }

    function getFolderPath(folder) {
        const parent = getFolderById(folder.parentId);
        return parent ? `${getFolderPath(parent)} / ${folder.name}` : folder.name;
    }

    async function styleFolder(folderId) {
        const folder = getFolderById(folderId);
        const choice = await new Promise((resolve) => {
            const dialog = createDialogShell(`Style "${folder.name}"`, 'Choose a color and icon.');
            const form = document.createElement('form');
            form.className = 'dialog-form';
            let color = folder.color || '';

            const colors = document.createElement('div');
            colors.className = 'style-colors';
            ['', ...Object.keys(Shared.FOLDER_COLORS)].forEach((name) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'style-option';
                button.title = name || 'No color';
                button.setAttribute('aria-label', button.title);
                button.textContent = name ? '' : '\u2715';
                button.style.background = Shared.FOLDER_COLORS[name] || '';
                button.classList.toggle('active', name === color);
                button.addEventListener('click', () => {
                    color = name;
                    [...colors.children].forEach((entry) => entry.classList.toggle('active', entry === button));
                });
                colors.appendChild(button);
            });

            const iconInput = document.createElement('input');
            iconInput.className = 'dialog-input';
            iconInput.type = 'text';
            iconInput.maxLength = 16;
            iconInput.placeholder = 'Leave empty for no icon';
            iconInput.value = folder.icon || '';

            const icons = document.createElement('div');
            icons.className = 'style-icons';
            FOLDER_ICONS.forEach((icon) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'style-option';
                button.textContent = icon;
                button.addEventListener('click', () => {
                    iconInput.value = icon;
                });
                icons.appendChild(button);
            });

            const close = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                close({ color, icon: iconInput.value.trim() });
            });
            form.append(colors, createDialogField('Icon', iconInput), icons);
            appendDialogActions(dialog, form, 'Save', () => close(null));
        });

        if (choice) {
            await persistFolders(appState.folders.map((entry) => (
                entry.id === folderId ? { ...entry, ...choice } : entry
            )));
        }
    }

    function getLibraryTitles() {
        const titles = new Map();
        ['library', 'library_recent'].forEach((key) => {
            try {
                Object.values((JSON.parse(localStorage.getItem(key) || '{}') || {}).items || {}).forEach((entry) => {
                    if (entry && entry._id && entry.name && !entry.removed && !entry.temp) {
                        const url = `#/metadetails/${encodeURIComponent(entry.type)}/${encodeURIComponent(entry._id)}`;
                        titles.set(getTitleKey(url), {
                            title: entry.name,
                            url,
                            type: entry.type,
                            poster: entry.poster || ''
                        });
                    }
                });
            } catch (error) {
            }
        });

        return [...titles.values()].sort((left, right) => left.title.localeCompare(right.title));
    }

    async function importFromLibrary() {
        const titles = getLibraryTitles();
        const targets = getOpenFolders().filter((folder) => folder.parentId !== null && !hasFolderLock(folder));
        if (!titles.length) {
            showToast('Your Stremio library is empty in this browser.');
            return;
        }

        if (!targets.length) {
            showToast('Create an unlocked folder first.');
            return;
        }

        const result = await new Promise((resolve) => {
            const dialog = createDialogShell('Import From Library', 'Choose the titles to add and a folder.');
            const form = document.createElement('form');
            form.className = 'dialog-form';
            const chosen = new Set();
            let shown = [];

            const targetSelect = document.createElement('select');
            targetSelect.className = 'dialog-select';
            targets.forEach((folder) => targetSelect.add(new Option(getFolderPath(folder), String(folder.id))));
            if (targets.some((folder) => folder.id === appState.settings.lastAddTargetFolderId)) {
                targetSelect.value = String(appState.settings.lastAddTargetFolderId);
            }

            const filterInput = document.createElement('input');
            filterInput.className = 'dialog-input';
            filterInput.type = 'text';
            filterInput.placeholder = 'Search your library...';

            const allRow = document.createElement('label');
            allRow.className = 'dialog-checkbox-row';
            const allInput = document.createElement('input');
            allInput.type = 'checkbox';
            const allLabel = document.createElement('span');
            allRow.append(allInput, allLabel);

            const list = document.createElement('div');
            list.className = 'import-list';
            let submitButton;

            const getAvailable = () => {
                const folder = getFolderById(Number(targetSelect.value));
                const saved = new Set((folder ? folder.items : []).map((item) => getTitleKey(item.url)));
                return titles.filter((entry) => !saved.has(getTitleKey(entry.url)));
            };
            const updateCount = () => {
                const available = getAvailable();
                const count = available.filter((entry) => chosen.has(entry)).length;
                submitButton.textContent = count ? `Import ${count}` : 'Import';
                submitButton.disabled = !count;
                allInput.checked = shown.length > 0 && shown.every((entry) => chosen.has(entry));
            };
            const draw = () => {
                const query = filterInput.value.trim().toLowerCase();
                const available = getAvailable();
                shown = available.filter((entry) => entry.title.toLowerCase().includes(query));
                allLabel.textContent = `Select all ${shown.length} shown`;
                list.replaceChildren(...shown.map((entry) => {
                    const row = document.createElement('label');
                    row.className = 'import-row';
                    const input = document.createElement('input');
                    input.type = 'checkbox';
                    input.checked = chosen.has(entry);
                    input.addEventListener('change', () => {
                        chosen[input.checked ? 'add' : 'delete'](entry);
                        updateCount();
                    });
                    const name = document.createElement('span');
                    name.textContent = entry.title;
                    const type = document.createElement('small');
                    type.textContent = entry.type;
                    row.append(input, createPoster(entry), name, type);
                    return row;
                }));
                if (!shown.length) {
                    list.textContent = available.length
                        ? 'No library titles match.'
                        : 'All library titles are already in this folder.';
                }
                updateCount();
            };

            allInput.addEventListener('change', () => {
                shown.forEach((entry) => chosen[allInput.checked ? 'add' : 'delete'](entry));
                draw();
            });
            filterInput.addEventListener('input', draw);
            targetSelect.addEventListener('change', draw);

            const close = (value) => {
                dialog.backdrop.remove();
                resolve(value);
            };
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                close({
                    folderId: Number(targetSelect.value),
                    entries: getAvailable().filter((entry) => chosen.has(entry))
                });
            });
            form.append(createDialogField('Add To', targetSelect), filterInput, allRow, list);
            submitButton = appendDialogActions(dialog, form, 'Import', () => close(null));
            draw();
        });

        if (!result) {
            return;
        }

        const folder = getFolderById(result.folderId);
        if (!folder || hasFolderLock(folder) || findLockedAncestor(folder.id)) {
            showToast('That folder is no longer available.');
            return;
        }

        const saved = new Set(folder.items.map((item) => getTitleKey(item.url)));
        const items = result.entries
            .filter((entry) => !saved.has(getTitleKey(entry.url)))
            .map(({ title, url, poster }) => ({ title, url, poster, addedAt: Date.now() }));
        await backUp('Before importing from the library');
        await persistFolders(appState.folders.map((entry) => (
            entry.id === folder.id ? { ...entry, items: [...entry.items, ...items] } : entry
        )), { lastAddTargetFolderId: folder.id });
        showToast(`Added ${items.length} title${items.length === 1 ? '' : 's'} to "${folder.name}".`);
    }

    function pickRandomTitle() {
        refreshWatchHistory();
        const folders = getOpenFolders().filter((folder) => getOpenItems(folder).length);
        if (!folders.length) {
            showToast('Save some titles to an unlocked folder first.');
            return;
        }

        const dialog = createDialogShell('Pick Something To Watch', '');
        const form = document.createElement('form');
        form.className = 'dialog-form';
        const card = document.createElement('div');
        card.className = 'pick-card';
        const folderSelect = document.createElement('select');
        folderSelect.className = 'dialog-select';
        folderSelect.add(new Option('All unlocked folders', ''));
        folders.forEach((folder) => folderSelect.add(new Option(getFolderPath(folder), String(folder.id))));

        const unwatchedRow = document.createElement('label');
        unwatchedRow.className = 'dialog-checkbox-row';
        const unwatchedInput = document.createElement('input');
        unwatchedInput.type = 'checkbox';
        unwatchedInput.checked = true;
        const unwatchedLabel = document.createElement('span');
        unwatchedLabel.textContent = 'Unwatched titles only';
        unwatchedRow.append(unwatchedInput, unwatchedLabel);

        const againButton = document.createElement('button');
        againButton.className = 'picker-action';
        againButton.type = 'button';
        againButton.textContent = 'Pick Another';
        let picked = null;
        let openButton;

        const pick = () => {
            const source = folderSelect.value ? [getFolderById(Number(folderSelect.value))] : getOpenFolders();
            const choices = source.filter(Boolean)
                .flatMap((folder) => getOpenItems(folder).map((item) => ({ item, folder })))
                .filter(({ item }) => !unwatchedInput.checked || !isWatched(item));
            const others = choices.filter(({ item }) => !picked || item.url !== picked.url);
            const pool = others.length ? others : choices;
            const choice = pool[Math.floor(Math.random() * pool.length)];
            picked = choice ? choice.item : null;
            openButton.disabled = !picked;
            againButton.disabled = pool.length < 1 || choices.length < 2;

            if (!choice) {
                card.textContent = 'No titles to pick from.';
                return;
            }

            const text = document.createElement('div');
            text.textContent = choice.item.title;
            const from = document.createElement('small');
            from.textContent = `From ${getFolderPath(choice.folder)}`;
            text.appendChild(from);
            card.replaceChildren(createPoster(choice.item), text);
        };
        const close = () => dialog.backdrop.remove();

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            close();
            if (picked.url.startsWith('#')) {
                window.location.hash = picked.url;
            } else {
                window.open(picked.url, '_blank', 'noopener');
            }
        });
        againButton.addEventListener('click', pick);
        folderSelect.addEventListener('change', pick);
        unwatchedInput.addEventListener('change', pick);
        form.append(card, createDialogField('Pick From', folderSelect), unwatchedRow);
        openButton = appendDialogActions(dialog, form, 'Open', close);
        openButton.after(againButton);
        pick();
    }

    function getOpenItems(folder) {
        return folder.sealed ? [] : folder.items;
    }

    async function addSelectionToFolder(selection, targetFolderId, stateOverride) {
        const latestState = stateOverride || await getStoredState();
        appState = latestState;

        const latestFolder = getFolderById(targetFolderId, latestState.folders);
        if (!latestFolder) {
            showToast('Could not find that section.');
            return { status: 'missing' };
        }

        if (latestFolder.parentId === null) {
            showToast('Choose a folder or sub folder.');
            return { status: 'invalid' };
        }

        if (hasFolderLock(latestFolder)) {
            showPopupNotice(`"${latestFolder.name}" is locked.`, 5000);
            return { status: 'locked' };
        }

        const lockedAncestor = findLockedAncestor(latestFolder.id, latestState.folders);
        if (lockedAncestor) {
            showPopupNotice(`"${lockedAncestor.name}" is locked.`, 5000);
            return { status: 'locked' };
        }

        const exists = latestFolder.items.some((item) => getTitleKey(item.url) === getTitleKey(selection.url));
        if (exists) {
            showToast(`Already in "${latestFolder.name}".`);
            return { status: 'duplicate' };
        }

        const nextFolders = latestState.folders.map((entry) => {
            if (entry.id !== latestFolder.id) {
                return entry;
            }

            return {
                ...entry,
                items: [
                    ...entry.items,
                    {
                        title: selection.title,
                        url: selection.url,
                        ...(selection.poster ? { poster: selection.poster } : {}),
                        addedAt: Date.now()
                    }
                ]
            };
        });

        await persistFolders(nextFolders, {
            lastAddTargetFolderId: latestFolder.id
        });
        showToast(`Added to "${latestFolder.name}".`);
        return { status: 'added' };
    }

    async function showFolderPicker(requestedSelection) {
        if (!getRootProfiles().length) {
            showToast('Create a profile first.');
            return;
        }

        const selection = requestedSelection || getCurrentSelection();
        if (!selection) {
            showToast(isDetailPage() ? 'Still loading this title. Try again in a moment.' : 'Open a show or movie first.');
            return;
        }

        const latestState = await getStoredState();
        appState = latestState;

        const profileGroups = getRootProfiles(latestState.folders)
            .map((profile) => ({
                profile,
                entries: collectAddTargetsForProfile(profile.id, latestState.folders, 0)
            }))
            .filter((group) => group.entries.length);

        const quickTargets = latestState.folders.filter((folder) => {
            return (
                folder.parentId !== null &&
                !hasFolderLock(folder) &&
                !findLockedAncestor(folder.id, latestState.folders)
            );
        });

        if (!profileGroups.length) {
            showToast('Create a folder or sub folder first.');
            return;
        }

        if (latestState.settings.bypassShowPopups) {
            const rememberedTarget = getFolderById(latestState.settings.lastAddTargetFolderId, latestState.folders);
            const quickTarget = rememberedTarget && quickTargets.some((folder) => folder.id === rememberedTarget.id)
                ? rememberedTarget
                : quickTargets.length === 1
                    ? quickTargets[0]
                    : null;

            if (quickTarget) {
                const quickResult = await addSelectionToFolder(selection, quickTarget.id, latestState);
                if (quickResult.status === 'added') {
                    return;
                }

                if (quickResult.status !== 'duplicate' || quickTargets.length === 1) {
                    return;
                }
            }
        }

        const picker = document.createElement('div');
        picker.className = 'picker-backdrop';

        const box = document.createElement('div');
        box.className = 'picker-box add-picker-box';

        const heading = document.createElement('h3');
        heading.textContent = 'Select Folder';
        box.appendChild(heading);

        const profileGrid = document.createElement('div');
        profileGrid.className = 'add-picker-grid';

        const emptyNotice = document.createElement('div');
        emptyNotice.className = 'add-picker-empty';
        emptyNotice.textContent = 'All profile boxes were hidden. Close this window and open Add again if you want them back.';

        const updateProfileGridLayout = () => {
            const visibleCards = Array.from(profileGrid.children).filter((element) => element.classList.contains('add-picker-card'));
            const visibleCount = visibleCards.length;
            const cardWidth = visibleCount <= 1
                ? '340px'
                : visibleCount === 2
                    ? '290px'
                    : visibleCount === 3
                        ? '250px'
                        : visibleCount === 4
                            ? '225px'
                            : '210px';
            const numericCardWidth = Number.parseInt(cardWidth, 10) || 260;
            const gapWidth = 18;
            const horizontalPadding = 42;

            profileGrid.style.setProperty('--profile-card-width', cardWidth);

            if (!visibleCount) {
                if (!emptyNotice.isConnected) {
                    profileGrid.appendChild(emptyNotice);
                }
                box.style.width = 'min(420px, calc(100vw - 48px))';
                return;
            }

            if (emptyNotice.isConnected) {
                emptyNotice.remove();
            }

            const targetWidth = (visibleCount * numericCardWidth) + (Math.max(0, visibleCount - 1) * gapWidth) + horizontalPadding;
            box.style.width = `min(${targetWidth}px, calc(100vw - 48px))`;
        };

        profileGroups.forEach(({ profile, entries }) => {
            const profileCard = document.createElement('section');
            profileCard.className = 'add-picker-card';

            const profileHeader = document.createElement('div');
            profileHeader.className = 'add-picker-card-header';

            const profileTitle = document.createElement('h4');
            profileTitle.className = 'add-picker-card-title';
            profileTitle.textContent = `Profile: ${profile.name}`;

            const hideButton = document.createElement('button');
            hideButton.className = 'add-picker-card-close';
            hideButton.type = 'button';
            hideButton.textContent = 'X';
            hideButton.title = `Hide ${profile.name}`;
            hideButton.addEventListener('click', () => {
                profileCard.remove();
                updateProfileGridLayout();
            });

            const profileList = document.createElement('div');
            profileList.className = 'add-picker-card-list';

            entries.forEach(({ folder, depth }) => {
                const button = document.createElement('button');
                button.className = 'picker-action add-picker-action';
                button.type = 'button';

                const label = document.createElement('span');
                label.className = 'add-picker-action-label';
                label.style.paddingLeft = `${12 + (depth * 16)}px`;

                const typeLine = document.createElement('span');
                typeLine.className = 'add-picker-action-type';
                typeLine.textContent = getFolderLabel(folder);

                const nameLine = document.createElement('span');
                nameLine.className = 'add-picker-action-name';

                const selfLocked = hasFolderLock(folder);
                const lockedAncestor = findLockedAncestor(folder.id, latestState.folders);
                nameLine.textContent = `${selfLocked || lockedAncestor ? `${LOCKED_GLYPH} ` : ''}${folder.name}`;

                label.appendChild(typeLine);
                label.appendChild(nameLine);
                button.appendChild(label);

                button.addEventListener('click', async () => {
                    const result = await addSelectionToFolder(selection, folder.id);
                    if (
                        result.status === 'added' ||
                        result.status === 'duplicate' ||
                        result.status === 'missing'
                    ) {
                        picker.remove();
                    }
                });

                profileList.appendChild(button);
            });

            profileHeader.appendChild(profileTitle);
            profileHeader.appendChild(hideButton);
            profileCard.appendChild(profileHeader);
            profileCard.appendChild(profileList);
            profileGrid.appendChild(profileCard);
        });
        updateProfileGridLayout();

        const cancelButton = document.createElement('button');
        cancelButton.className = 'picker-cancel';
        cancelButton.type = 'button';
        cancelButton.textContent = 'Cancel';
        cancelButton.addEventListener('click', () => {
            picker.remove();
        });

        box.appendChild(profileGrid);
        box.appendChild(cancelButton);
        picker.appendChild(box);
        document.body.appendChild(picker);
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ EVENTS AND STARTUP                                       ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function bindEvents() {
        sidebar.querySelector('#home-button').addEventListener('click', () => {
            window.location.href = 'https://web.stremio.com/';
        });

        sidebar.querySelector('#add-button').addEventListener('click', () => {
            showFolderPicker().catch(() => {
                showToast('Could not add this item right now.');
            });
        });

        editToggleButton.addEventListener('click', () => {
            isEditMode = !isEditMode;
            applySidebarVisibility();
            renderFolders();
        });

        sidebar.querySelector('#settings-button').addEventListener('click', () => {
            openSettingsPage().catch(() => {
                showToast('Could not open settings.');
            });
        });

        sidebar.querySelector('#close-button').addEventListener('click', () => {
            setPanelClosed(true);
        });

        launcherButton.addEventListener('pointerdown', (event) => {
            beginLauncherDrag(event);
        });

        launcherButton.addEventListener('pointermove', (event) => {
            moveLauncherDrag(event);
        });

        launcherButton.addEventListener('pointerup', () => {
            endLauncherDrag();
        });

        launcherButton.addEventListener('pointercancel', () => {
            endLauncherDrag();
        });

        launcherButton.addEventListener('click', (event) => {
            if (launcherDragState.suppressClick) {
                launcherDragState.suppressClick = false;
                event.preventDefault();
                return;
            }

            setPanelClosed(false);
        });

        sidebar.querySelector('#minimize-button').addEventListener('click', () => {
            toggleSidebarPin().catch(() => {
                showToast('Could not update sidebar state.');
            });
        });

        sidebar.querySelector('#panel-titlebar').addEventListener('pointerdown', (event) => {
            if (event.target.closest('button')) {
                return;
            }

            beginWindowDrag(event);
        });

        sidebar.querySelector('#panel-titlebar').addEventListener('pointermove', (event) => {
            moveWindowDrag(event);
        });

        sidebar.querySelector('#panel-titlebar').addEventListener('pointerup', () => {
            endWindowDrag();
        });

        sidebar.querySelector('#panel-titlebar').addEventListener('pointercancel', () => {
            endWindowDrag();
        });

        sidebar.querySelector('#create-folder').addEventListener('click', () => {
            createFolder().catch(() => {
                showToast('Could not create folder.');
            });
        });

        sidebar.querySelector('#create-profile').addEventListener('click', () => {
            createProfile().catch(() => {
                showToast('Could not create profile.');
            });
        });

        sidebar.querySelector('#import-library').addEventListener('click', () => {
            importFromLibrary().catch(() => {
                showToast('Could not import from your library.');
            });
        });

        sidebar.querySelector('#pick-random').addEventListener('click', () => {
            pickRandomTitle();
        });

        sidebar.querySelector('#sort-mode').addEventListener('change', (event) => {
            refreshWatchHistory();
            persistFolders(appState.folders, { sortMode: event.target.value }).catch(() => {
                showToast('Could not save the sort order.');
            });
        });

        sidebar.querySelector('#trakt-status').addEventListener('click', () => {
            showTraktDialog().catch(() => {
                showToast('Could not open the Trakt status.');
            });
        });

        searchInput.addEventListener('input', (event) => {
            window.clearTimeout(searchTimeoutId);
            searchTimeoutId = window.setTimeout(() => {
                searchQuery = getSafeText(event.target.value, '').toLowerCase();
                renderFolders();
            }, 120);
        });

        window.addEventListener('hashchange', watchOpenTitle);

        window.addEventListener('resize', () => {
            applyLauncherPosition();

            if (isFolderViewLayout()) {
                clampWindowPosition(windowPosition.left, windowPosition.top);
            }
        });

        if (storageAvailable() && chrome.storage.onChanged) {
            chrome.storage.onChanged.addListener((changes, areaName) => {
                if (areaName !== 'local') {
                    return;
                }

                if (changes[TRAKT_MARKS_KEY] || changes[TRAKT_STATUS_KEY]) {
                    readTraktData().catch(() => {
                    });
                }

                if (!changes[STORAGE_KEY]) {
                    return;
                }

                const newValue = changes[STORAGE_KEY].newValue;
                if (!newValue || ownWriteIds.delete(newValue.writeId)) {
                    return;
                }

                applyOutsideChange(normalizeState(newValue)).catch(() => {
                    showToast('Could not refresh the folders.');
                });
            });
        }
    }

    async function applyOutsideChange(savedState) {
        const previousState = appState;
        const previousLayoutMode = getLayoutMode();
        syncUnlockedFolderIds(previousState.folders, savedState.folders, previousState.settings, savedState.settings);
        const nextState = await openState(savedState);
        if (appState !== previousState) {
            appState = await getStoredState();
        } else {
            appState = nextState;
        }
        syncLegacyFolders(savedState.folders, savedState.settings);

        if (previousLayoutMode !== getLayoutMode()) {
            panelClosed = false;
        }

        applySidebarVisibility();
        placeUpdatePopup();
        renderFolders();
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ UPDATE POPUP                                             ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function sendUpdateMessage(type) {
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({ type }, (response) => {
                resolve(!chrome.runtime.lastError && response && response.ok ? response.result : null);
            });
        });
    }

    function placeUpdatePopup() {
        const popup = document.getElementById('chimera-update');
        if (popup) {
            popup.hidden = window.location.hash.startsWith('#/player');
            popup.classList.toggle('on-left', getLayoutMode() === 'sidebar-right');
        }
    }

    function showUpdatePopup(update) {
        const popup = document.createElement('div');
        popup.id = 'chimera-update';
        popup.setAttribute('role', 'status');

        const title = document.createElement('strong');
        title.textContent = 'Update available';
        const text = document.createElement('p');
        text.textContent = `Chimera Folders ${update.version} is out. You have ${update.current}.`;

        const actions = document.createElement('div');
        const link = document.createElement('a');
        link.href = update.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Get it';
        const later = document.createElement('button');
        later.type = 'button';
        later.textContent = 'Later';
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.textContent = 'Skip this version';

        const close = (type) => {
            popup.remove();
            sendUpdateMessage(type);
        };
        link.addEventListener('click', () => close('chimera-update-later'));
        later.addEventListener('click', () => close('chimera-update-later'));
        skip.addEventListener('click', () => close('chimera-update-skip'));

        actions.append(link, later, skip);
        popup.append(title, text, actions);
        document.body.appendChild(popup);
        placeUpdatePopup();
    }

    async function checkForUpdate() {
        const update = await sendUpdateMessage('chimera-update-check');
        const shown = document.getElementById('chimera-update');
        if (shown) {
            shown.remove();
        }

        if (update && update.show) {
            showUpdatePopup(update);
        }
    }

    function startUpdateCheck() {
        checkForUpdate();
        window.setInterval(checkForUpdate, 6 * 60 * 60 * 1000);
        window.addEventListener('hashchange', placeUpdatePopup);
    }

    async function init() {
        if (!document.body || document.getElementById('folder-sidebar')) {
            return;
        }

        injectStyles();
        buildSidebar();
        bindEvents();
        bindQuickAdd();
        await migrateLegacyStateIfNeeded();
        restorePanelPositions();
        refreshWatchHistory();
        applySidebarVisibility();
        renderFolders();
        watchOpenTitle();
        await readTraktData();
        startPlaybackWatcher();
        startWatchStatsSync();
        startUpdateCheck();
    }

    init().catch(() => {
        showToast('Chimera Folders failed to load.');
    });
})();
