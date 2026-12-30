(function () {
    'use strict';

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PAGE STATE AND DOM REFERENCES                            ║
    ╚════════════════════════════════════════════════════════════╝
    */

    const APP_VERSION = chrome.runtime.getManifest().version;

    document.querySelectorAll('[data-app-version]').forEach((element) => {
        element.textContent = APP_VERSION;
    });
    const Shared = globalThis.ChimeraShared;
    const STORAGE_KEY = Shared.STATE_KEY;
    const TRAKT_STATUS_KEY = 'chimera_trakt_status';
    const REQUESTED_SECTION_KEY = 'chimera_settings_section';
    const TRAKT_ORIGINS = ['https://api.trakt.tv/*', 'https://auth.trakt.tv/*'];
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

    const folderCountElement = document.getElementById('folder-count');
    const itemCountElement = document.getElementById('item-count');
    const layoutModeLabelElement = document.getElementById('layout-mode-label');
    const showsWatchedElement = document.getElementById('shows-watched');
    const moviesWatchedElement = document.getElementById('movies-watched');
    const totalWatchTimeElement = document.getElementById('total-watch-time');
    const masterTypeLabelElement = document.getElementById('master-type-label');
    const statusElement = document.getElementById('status');
    const exportButton = document.getElementById('export-button');
    const importButton = document.getElementById('import-button');
    const importFileInput = document.getElementById('import-file');
    const exportRemoveLocksInput = document.getElementById('export-remove-locks');
    const saveMasterButton = document.getElementById('save-master-button');
    const removeAllLocksButton = document.getElementById('remove-all-locks-button');
    const clearMasterButton = document.getElementById('clear-master-button');
    const autoHideFullscreenInput = document.getElementById('autohide-fullscreen');
    const showQuickAddInput = document.getElementById('show-quick-add');
    const showPostersInput = document.getElementById('show-posters');
    const showWatchMarksInput = document.getElementById('show-watch-marks');
    const encryptionNoteElement = document.getElementById('encryption-note');
    const backupListElement = document.getElementById('auto-backup-list');
    const traktSetupElement = document.getElementById('trakt-setup');
    const traktConnectedElement = document.getElementById('trakt-connected');
    const traktCodeElement = document.getElementById('trakt-code');
    const traktStateElement = document.getElementById('trakt-state');
    const traktClientInput = document.getElementById('trakt-client-id');
    const masterTypeSelect = document.getElementById('master-type-select');
    const currentMasterLabel = document.getElementById('current-master-label');
    const newMasterLabel = document.getElementById('new-master-label');
    const confirmMasterLabel = document.getElementById('confirm-master-label');
    const currentMasterSecretInput = document.getElementById('current-master-secret');
    const newMasterSecretInput = document.getElementById('new-master-secret');
    const confirmMasterSecretInput = document.getElementById('confirm-master-secret');
    const allowDeleteLockedInput = document.getElementById('allow-delete-locked');
    const useMasterForNewLocksInput = document.getElementById('use-master-for-new-locks');
    const checkUpdatesInput = document.getElementById('check-updates');
    const bypassShowPopupsInput = document.getElementById('bypass-show-popups');
    const layoutModeInputs = Array.from(document.querySelectorAll('input[name="layout-mode"]'));
    const keepPinnedInput = document.getElementById('keep-pinned');
    const masterForm = document.getElementById('master-form');
    const masterActions = document.getElementById('master-actions');
    const editMasterButton = document.getElementById('edit-master-button');
    const importConfirmElement = document.getElementById('import-confirm');
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    let pendingImport = null;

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

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STORAGE READS AND WRITES                                 ║
    ╚════════════════════════════════════════════════════════════╝
    */

    async function getState() {
        return new Promise((resolve) => {
            chrome.storage.local.get([STORAGE_KEY], (result) => {
                if (chrome.runtime.lastError) {
                    resolve(createDefaultState());
                    return;
                }

                resolve(normalizeState(result[STORAGE_KEY]));
            });
        });
    }

    async function saveState(nextState) {
        const normalizedState = normalizeState(nextState);

        return new Promise((resolve, reject) => {
            chrome.storage.local.set({ [STORAGE_KEY]: normalizedState }, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                resolve(normalizedState);
            });
        });
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ STATUS AND SUMMARY UI                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function setStatus(message, tone) {
        statusElement.textContent = message;
        statusElement.className = 'status visible';

        if (tone) {
            statusElement.classList.add(tone);
        }

        window.clearTimeout(setStatus.timeoutId);
        setStatus.timeoutId = window.setTimeout(() => {
            statusElement.classList.remove('visible');
        }, tone === 'error' ? 8000 : 4000);
    }

    function showSection(sectionId) {
        const active = tabs.some((tab) => tab.dataset.section === sectionId) ? sectionId : 'overview';
        tabs.forEach((tab) => {
            const selected = tab.dataset.section === active;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            document.getElementById(`section-${tab.dataset.section}`).hidden = !selected;
        });
        statusElement.classList.remove('visible');
        history.replaceState(null, '', `#${active}`);
        window.scrollTo(0, 0);
    }

    async function openRequestedSection() {
        const requested = (await chrome.storage.session.get(REQUESTED_SECTION_KEY))[REQUESTED_SECTION_KEY];
        if (requested) {
            await chrome.storage.session.remove(REQUESTED_SECTION_KEY);
            showSection(requested);
        }
    }

    function getLayoutModeLabel(layoutMode) {
        if (layoutMode === 'sidebar-right') {
            return 'Sidebar Right';
        }

        if (layoutMode === 'compact-folder-view') {
            return 'Compact Folder View';
        }

        if (layoutMode === 'folder-view') {
            return 'Folder View';
        }

        return 'Sidebar Left';
    }

    function formatWatchTime(totalSeconds) {
        let remainingSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        if (!remainingSeconds) {
            return 'Nothing yet';
        }

        const units = [
            ['year', 31536000],
            ['month', 2592000],
            ['day', 86400],
            ['hour', 3600],
            ['minute', 60],
            ['second', 1]
        ];
        const parts = [];

        units.forEach(([label, unitSeconds]) => {
            if (remainingSeconds < unitSeconds) {
                return;
            }

            const amount = Math.floor(remainingSeconds / unitSeconds);
            remainingSeconds -= amount * unitSeconds;
            parts.push(`${amount} ${label}${amount === 1 ? '' : 's'}`);
        });

        return parts.slice(0, 3).join(', ');
    }

    function getCredentialLabel(type) {
        if (type === 'pin4') {
            return '4 digit PIN';
        }

        if (type === 'pin6') {
            return '6 digit PIN';
        }

        if (type === 'password') {
            return 'Password';
        }

        return 'Not Set';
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

    async function openMaster(state, secret) {
        const { masterCredentialHash, masterVault } = state.settings;
        if (masterVault) {
            const privateKey = await Shared.openMasterVault(masterVault, secret);
            return privateKey ? { state, privateKey } : null;
        }

        if (!masterCredentialHash || (await Shared.hashSecret(secret)) !== masterCredentialHash) {
            return null;
        }

        const nextVault = await Shared.createMasterVault(secret);
        const { folders, keys } = await Shared.upgradeMasterLocks(state.folders, nextVault);
        const settings = {
            ...state.settings,
            masterCredentialHash: Shared.VAULT_MARK,
            masterVault: nextVault
        };
        const nextState = await saveState({ ...state, folders: await Shared.sealFolders(folders, keys), settings });
        for (const folder of folders.filter((entry) => entry.lock && entry.lock.vault && keys.has(entry.lock.vault.id))) {
            await Shared.lockBackups(folder.id, folder.lock, keys.get(folder.lock.vault.id), {
                masterCredentialType: settings.masterCredentialType,
                masterCredentialHash: settings.masterCredentialHash,
                masterVault: nextVault
            });
        }

        return { state: nextState, privateKey: await Shared.openMasterVault(nextVault, secret) };
    }

    function hasMasterCredential(settings) {
        return Boolean(settings.masterCredentialType && settings.masterCredentialHash);
    }

    function getLockedFolderCount(folders) {
        return Array.isArray(folders)
            ? folders.reduce((total, folder) => total + (folder && folder.lock ? 1 : 0), 0)
            : 0;
    }

    function getDescendantFolderIds(folderId, folders) {
        const descendants = [];
        const stack = folders.filter((folder) => (folder.parentId || null) === folderId);

        while (stack.length) {
            const childFolder = stack.shift();
            descendants.push(childFolder.id);
            stack.unshift(...folders.filter((folder) => (folder.parentId || null) === childFolder.id));
        }

        return descendants;
    }

    function clearMasterFields() {
        currentMasterSecretInput.value = '';
        newMasterSecretInput.value = '';
        confirmMasterSecretInput.value = '';
    }

    function showCredentialPromptDialog(title, description, type, check) {
        return new Promise((resolve) => {
            const backdrop = document.createElement('div');
            backdrop.className = 'credential-prompt-backdrop';

            const box = document.createElement('div');
            box.className = 'credential-prompt-box';

            const heading = document.createElement('h3');
            heading.textContent = title;

            const copy = document.createElement('p');
            copy.textContent = description;

            const input = document.createElement('input');
            input.className = 'text-input';
            input.type = 'password';
            input.autocomplete = 'off';
            input.placeholder = getCredentialPlaceholder(type);
            input.maxLength = getCredentialMaxLength(type);
            input.inputMode = type === 'password' ? 'text' : 'numeric';

            const error = document.createElement('div');
            error.className = 'credential-prompt-error';

            const actionRow = document.createElement('div');
            actionRow.className = 'button-row';

            const submitButton = document.createElement('button');
            submitButton.type = 'button';
            submitButton.className = 'button primary';
            submitButton.textContent = 'Continue';

            const cancelButton = document.createElement('button');
            cancelButton.type = 'button';
            cancelButton.className = 'button';
            cancelButton.textContent = 'Cancel';

            const closeDialog = (value) => {
                backdrop.remove();
                resolve(value);
            };

            submitButton.addEventListener('click', async () => {
                const secret = input.value.trim();
                if (!secret) {
                    error.textContent = `Enter a ${getCredentialFieldLabel(type).toLowerCase()}.`;
                    return;
                }

                error.textContent = '';
                submitButton.disabled = true;
                const result = await check(secret).catch(() => null);
                submitButton.disabled = false;
                if (!result) {
                    error.textContent = 'That did not match. Try again.';
                    input.select();
                    return;
                }

                closeDialog(result);
            });

            cancelButton.addEventListener('click', () => {
                closeDialog(null);
            });

            input.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    submitButton.click();
                } else if (event.key === 'Escape') {
                    closeDialog(null);
                }
            });

            actionRow.appendChild(submitButton);
            actionRow.appendChild(cancelButton);
            box.appendChild(heading);
            box.appendChild(copy);
            box.appendChild(input);
            box.appendChild(error);
            box.appendChild(actionRow);
            backdrop.appendChild(box);
            document.body.appendChild(backdrop);
            input.focus();
        });
    }

    function updateMasterFormLabels(existingType) {
        const selectedType = masterTypeSelect.value;
        const currentLabel = existingType
            ? getCredentialFieldLabel(existingType)
            : 'PIN';
        const nextLabel = getCredentialFieldLabel(selectedType);

        currentMasterLabel.textContent = `Current ${currentLabel}`;
        newMasterLabel.textContent = `New ${nextLabel}`;
        confirmMasterLabel.textContent = `Confirm ${nextLabel}`;

        currentMasterSecretInput.placeholder = existingType ? getCredentialPlaceholder(existingType) : '';
        currentMasterSecretInput.maxLength = existingType ? getCredentialMaxLength(existingType) : 32;
        currentMasterSecretInput.inputMode = existingType && existingType !== 'password' ? 'numeric' : 'text';

        newMasterSecretInput.placeholder = getCredentialPlaceholder(selectedType);
        confirmMasterSecretInput.placeholder = getCredentialPlaceholder(selectedType);
        newMasterSecretInput.maxLength = getCredentialMaxLength(selectedType);
        confirmMasterSecretInput.maxLength = getCredentialMaxLength(selectedType);
        newMasterSecretInput.inputMode = selectedType === 'password' ? 'text' : 'numeric';
        confirmMasterSecretInput.inputMode = selectedType === 'password' ? 'text' : 'numeric';
    }

    function buildExportState(state, removeLocks) {
        const skippedIds = new Set();

        if (!removeLocks) {
            state.folders.forEach((folder) => {
                if (!folder.lock) {
                    return;
                }

                skippedIds.add(folder.id);
                getDescendantFolderIds(folder.id, state.folders).forEach((entryId) => {
                    skippedIds.add(entryId);
                });
            });
        }

        const folders = removeLocks
            ? state.folders.map((folder) => ({
                ...folder,
                lock: null
            }))
            : state.folders.filter((folder) => !skippedIds.has(folder.id));

        const settings = removeLocks
            ? {
                ...state.settings,
                masterCredentialType: '',
                masterCredentialHash: '',
                masterVault: null,
                allowDeleteLockedFoldersWithoutPin: false,
                useMasterCredentialForNewLocks: false,
                bypassShowPopups: false
            }
            : state.settings;

        return normalizeState({
            ...state,
            folders,
            settings
        });
    }

    function loadFormFromState(state) {
        layoutModeInputs.forEach((input) => {
            input.checked = input.value === state.settings.layoutMode;
        });

        const lockedFolderCount = getLockedFolderCount(state.folders);

        const masterSet = hasMasterCredential(state.settings);
        keepPinnedInput.checked = !state.settings.sidebarMinimized;
        autoHideFullscreenInput.checked = state.settings.autoHideFullscreen;
        showQuickAddInput.checked = state.settings.showQuickAdd;
        showPostersInput.checked = state.settings.showPosters;
        showWatchMarksInput.checked = state.settings.showWatchMarks;
        allowDeleteLockedInput.checked = state.settings.allowDeleteLockedFoldersWithoutPin;
        useMasterForNewLocksInput.checked = state.settings.useMasterCredentialForNewLocks;
        checkUpdatesInput.checked = state.settings.checkForUpdates;
        bypassShowPopupsInput.checked = state.settings.bypassShowPopups;
        useMasterForNewLocksInput.disabled = !masterSet;
        allowDeleteLockedInput.disabled = !masterSet;
        editMasterButton.textContent = masterSet ? 'Change master PIN' : 'Set master PIN';
        clearMasterButton.hidden = !masterSet;
        removeAllLocksButton.disabled = !masterSet || !lockedFolderCount;
    }

    async function refreshSummary() {
        const state = await getState();
        const itemCount = state.folders.reduce((total, folder) => total + Shared.getItemCount(folder), 0);
        const stats = normalizeStats(state.stats);

        folderCountElement.textContent = String(state.folders.length);
        itemCountElement.textContent = String(itemCount);
        layoutModeLabelElement.textContent = getLayoutModeLabel(state.settings.layoutMode);
        showsWatchedElement.textContent = String(stats.showsWatched);
        moviesWatchedElement.textContent = String(stats.moviesWatched);
        totalWatchTimeElement.textContent = formatWatchTime(stats.totalWatchSeconds);
        masterTypeLabelElement.textContent = hasMasterCredential(state.settings)
            ? getCredentialLabel(state.settings.masterCredentialType)
            : 'not set';
        const lockCount = getLockedFolderCount(state.folders);
        document.getElementById('lock-summary').textContent = [
            lockCount ? `${lockCount} locked folder${lockCount === 1 ? '' : 's'}` : 'No locked folders',
            hasMasterCredential(state.settings) ? 'master PIN set' : 'no master PIN'
        ].join(', ');
        const plainLocks = state.folders.filter((folder) => folder.lock && !folder.lock.vault && !folder.sealed).length;
        encryptionNoteElement.textContent = plainLocks
            ? `${plainLocks} older lock${plainLocks === 1 ? ' is' : 's are'} not encrypted yet. Open ${plainLocks === 1 ? 'it' : 'each'} once in Stremio with its PIN to encrypt it. Folders that use the master PIN are all encrypted the first time you enter it.`
            : 'Locked folders are encrypted. If you lose both the folder PIN and master PIN, the titles cannot be recovered.';
        loadFormFromState(state);
        await refreshBackups();
        await refreshTrakt();
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ AUTOMATIC BACKUPS                                        ║
    ╚════════════════════════════════════════════════════════════╝
    */

    async function refreshBackups() {
        const backups = await Shared.getBackups();
        backupListElement.replaceChildren(...backups.map((backup) => {
            const row = document.createElement('div');
            row.className = 'auto-backup-row';
            const text = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = new Date(backup.at).toLocaleString();
            const folderCount = backup.state.folders.length;
            const itemCount = normalizeFolders(backup.state.folders)
                .reduce((total, folder) => total + Shared.getItemCount(folder), 0);
            const details = document.createElement('span');
            details.textContent = `${backup.reason} \u00B7 ${folderCount} folder${folderCount === 1 ? '' : 's'}, ${itemCount} title${itemCount === 1 ? '' : 's'}`;
            text.append(title, details);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'button';
            button.textContent = 'Restore';
            button.addEventListener('click', () => {
                if (button.dataset.sure !== 'yes') {
                    button.dataset.sure = 'yes';
                    button.textContent = 'Click again to restore';
                    window.setTimeout(() => {
                        button.dataset.sure = '';
                        button.textContent = 'Restore';
                    }, 5000);
                    return;
                }

                restoreBackup(backup).catch(() => {
                    setStatus('Could not restore that backup.', 'error');
                });
            });
            row.append(text, button);
            return row;
        }));

        document.getElementById('backup-summary').textContent = backups.length
            ? new Date(backups[0].at).toLocaleString()
            : 'None yet';

        if (!backups.length) {
            backupListElement.textContent = 'No backups yet.';
        }
    }

    async function restoreBackup(backup) {
        const state = await getState();
        const saved = normalizeState(backup.state);
        await Shared.addBackup('Before restoring a backup');

        const settings = { ...state.settings };
        const savedVault = saved.settings.masterVault;
        const currentVault = state.settings.masterVault;
        const usesSavedMaster = savedVault
            ? !currentVault || savedVault.publicKey !== currentVault.publicKey
            : !hasMasterCredential(state.settings);
        if (usesSavedMaster) {
            settings.masterCredentialType = saved.settings.masterCredentialType;
            settings.masterCredentialHash = saved.settings.masterCredentialHash;
            settings.masterVault = savedVault;
        }

        await saveState({ ...state, folders: saved.folders, settings });
        await refreshSummary();
        setStatus(
            usesSavedMaster && hasMasterCredential(saved.settings)
                ? 'Backup restored with its old master PIN.'
                : 'Backup restored.',
            'success'
        );
    }

    async function backUpNow() {
        const made = await Shared.addBackup('Manual backup');
        await refreshBackups();
        setStatus(made ? 'Backup made.' : 'No changes since the last backup.', 'success');
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ TRAKT                                                    ║
    ╚════════════════════════════════════════════════════════════╝
    */

    let traktAttempt = 0;

    function sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else if (!response || !response.ok) {
                    reject(new Error((response && response.error) || 'Something went wrong.'));
                } else {
                    resolve(response.result);
                }
            });
        });
    }

    async function showUpdateStatus(force) {
        const update = await sendMessage({ type: 'chimera-update-check', force });
        const link = document.getElementById('update-link');
        link.hidden = !update.available;
        link.href = update.url || '#';
        document.getElementById('update-summary').textContent = update.available
            ? `Version ${update.version} is out. You have ${update.current}.`
            : update.error || (update.checkedAt
                ? `Up to date. Checked ${new Date(update.checkedAt).toLocaleString()}.`
                : 'Not checked yet.');
        if (force) {
            setStatus(update.error || (update.available ? 'Update available.' : 'No updates found.'), update.error ? 'error' : 'success');
        }
    }

    async function refreshTrakt() {
        const status = (await chrome.storage.local.get([TRAKT_STATUS_KEY]))[TRAKT_STATUS_KEY] || {};
        const connected = Boolean(status.connected);
        traktSetupElement.hidden = connected;
        traktConnectedElement.hidden = !connected;
        document.getElementById('trakt-summary').textContent = !connected
            ? 'Not connected'
            : status.error || 'Connected';
        if (!connected) {
            return;
        }

        traktCodeElement.hidden = true;
        traktStateElement.textContent = status.error || (status.lastSync
            ? `Connected. ${status.movies || 0} movie${status.movies === 1 ? '' : 's'} and ${status.shows || 0} show${status.shows === 1 ? '' : 's'} with watched history. Last updated ${new Date(status.lastSync).toLocaleString()}.`
            : 'Connected. Reading your history.');
    }

    async function connectTrakt() {
        const clientId = traktClientInput.value.trim();
        if (!/^[A-Za-z0-9_-]{20,200}$/.test(clientId)) {
            setStatus('Paste the Client ID from your Trakt app first.', 'error');
            return;
        }

        const attempt = ++traktAttempt;
        if (!(await chrome.permissions.request({ origins: TRAKT_ORIGINS }))) {
            setStatus('Allow the permission to connect Trakt.', 'error');
            return;
        }

        const code = await sendMessage({ type: 'chimera-trakt-connect', clientId });
        const link = document.getElementById('trakt-link');
        link.href = /^https:\/\/([a-z]+\.)?trakt\.tv\//.test(code.url) ? code.url : 'https://trakt.tv/activate';
        link.textContent = link.href;
        document.getElementById('trakt-user-code').textContent = code.userCode;
        traktCodeElement.hidden = false;
        setStatus('Enter the code on Trakt.');

        const endsAt = Date.now() + code.expiresIn * 1000;
        let interval = code.interval;
        while (attempt === traktAttempt && Date.now() < endsAt) {
            await new Promise((resolve) => {
                window.setTimeout(resolve, interval * 1000);
            });
            if (attempt !== traktAttempt) {
                return;
            }

            const result = await sendMessage({ type: 'chimera-trakt-poll', clientId, deviceCode: code.deviceCode });
            if (result === 'slower') {
                interval += 5;
            } else if (result === 'connected') {
                setStatus('Trakt connected. Reading your history.', 'success');
                await syncTrakt();
                return;
            }
        }

        if (attempt === traktAttempt) {
            traktCodeElement.hidden = true;
            setStatus('The Trakt code expired. Try again.', 'error');
        }
    }

    async function syncTrakt() {
        const status = await sendMessage({ type: 'chimera-trakt-sync', force: true });
        await refreshTrakt();
        setStatus(status.error || 'Watched marks updated from Trakt.', status.error ? 'error' : 'success');
    }

    async function disconnectTrakt() {
        traktAttempt += 1;
        await sendMessage({ type: 'chimera-trakt-disconnect' });
        await chrome.permissions.remove({ origins: TRAKT_ORIGINS });
        await refreshTrakt();
        setStatus('Trakt disconnected.', 'success');
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PANEL AND LOCK SETTINGS                                  ║
    ╚════════════════════════════════════════════════════════════╝
    */

    let settingsWork = Promise.resolve();

    function changeSettings(changes) {
        settingsWork = settingsWork.then(async () => {
            const state = await getState();
            await saveState({ ...state, settings: { ...state.settings, ...changes } });
            setStatus('Saved.', 'success');
        }).catch(async () => {
            setStatus('Could not save that setting.', 'error');
            await refreshSummary();
        });
        return settingsWork;
    }

    async function changeDeleteOverride() {
        const allowed = allowDeleteLockedInput.checked;
        const state = await getState();
        const opened = await showCredentialPromptDialog(
            allowed ? 'Allow Deletion Without Pin' : 'Require Pin for Deletion',
            'Enter the current master PIN or password to change this.',
            state.settings.masterCredentialType,
            async (secret) => openMaster(await getState(), secret)
        );
        if (!opened) {
            allowDeleteLockedInput.checked = !allowed;
            return;
        }

        await changeSettings({ allowDeleteLockedFoldersWithoutPin: allowed });
    }

    async function toggleMasterForm(open) {
        clearMasterFields();
        if (open) {
            const { settings } = await getState();
            masterTypeSelect.value = settings.masterCredentialType || 'pin4';
            document.getElementById('current-master-field').hidden = !hasMasterCredential(settings);
            updateMasterFormLabels(settings.masterCredentialType);
        }

        masterForm.hidden = !open;
        masterActions.hidden = open;
        if (open) {
            masterTypeSelect.focus();
        }
    }

    async function saveMasterSettings() {
        saveMasterButton.disabled = true;

        try {
            let state = await getState();
            let currentSettings = state.settings;
            let privateKey = null;
            const selectedType = masterTypeSelect.value;
            const currentSecret = currentMasterSecretInput.value.trim();
            const newSecret = newMasterSecretInput.value.trim();

            const validationError = validateCredential(selectedType, newSecret);
            if (validationError) {
                setStatus(validationError, 'error');
                return;
            }

            if (newSecret !== confirmMasterSecretInput.value.trim()) {
                setStatus('The new master entries do not match.', 'error');
                return;
            }

            if (hasMasterCredential(currentSettings)) {
                if (!currentSecret) {
                    setStatus(`Enter the current ${getCredentialLabel(currentSettings.masterCredentialType)}.`, 'error');
                    return;
                }

                const opened = await openMaster(state, currentSecret);
                if (!opened) {
                    setStatus('The current master PIN did not match.', 'error');
                    return;
                }

                state = opened.state;
                currentSettings = state.settings;
                privateKey = opened.privateKey;
            }

            const nextVault = privateKey
                ? await Shared.changeMasterSecret(currentSettings.masterVault, privateKey, newSecret)
                : await Shared.createMasterVault(newSecret);

            const nextFolders = state.folders.map((folder) => {
                if (!folder.lock || !folder.lock.useMasterCredential) {
                    return folder;
                }

                return {
                    ...folder,
                    lock: {
                        ...folder.lock,
                        type: selectedType,
                        hash: ''
                    }
                };
            });

            await saveState({
                ...state,
                folders: nextFolders,
                settings: {
                    ...currentSettings,
                    masterCredentialType: selectedType,
                    masterCredentialHash: Shared.VAULT_MARK,
                    masterVault: nextVault
                }
            });

            await toggleMasterForm(false);
            await refreshSummary();
            setStatus('Master PIN saved.', 'success');
        } catch (error) {
            setStatus('Could not save the master PIN.', 'error');
        } finally {
            saveMasterButton.disabled = false;
        }
    }

    async function clearMasterSettings() {
        try {
            const state = await getState();
            const currentSettings = state.settings;

            if (state.folders.some((folder) => folder.lock && folder.lock.useMasterCredential)) {
                setStatus('Some folders are locked with the master PIN. Change or remove those locks first.', 'error');
                return;
            }

            const opened = await showCredentialPromptDialog(
                'Remove Master PIN',
                'Enter the current master PIN or password to remove it. Folder PINs will be the only way to open locked folders.',
                currentSettings.masterCredentialType,
                async (secret) => openMaster(await getState(), secret)
            );
            if (!opened) {
                return;
            }

            await saveState({
                ...opened.state,
                settings: {
                    ...opened.state.settings,
                    masterCredentialType: '',
                    masterCredentialHash: '',
                    masterVault: null,
                    allowDeleteLockedFoldersWithoutPin: false,
                    useMasterCredentialForNewLocks: false
                }
            });

            await refreshSummary();
            setStatus('Master PIN removed.', 'success');
        } catch (error) {
            setStatus('Could not remove the master PIN.', 'error');
        }
    }

    async function removeAllLocks() {
        try {
            const state = await getState();
            const currentSettings = normalizeSettings(state.settings);
            const lockedFolderCount = getLockedFolderCount(state.folders);

            if (!hasMasterCredential(currentSettings)) {
                setStatus('Set a master PIN first.', 'error');
                return;
            }

            if (!lockedFolderCount) {
                setStatus('No locks were found.', 'error');
                return;
            }

            const opened = await showCredentialPromptDialog(
                'Remove All Locks',
                'Enter the current master PIN or password to remove every lock from profiles, folders, and sub folders.',
                currentSettings.masterCredentialType,
                async (secret) => openMaster(await getState(), secret)
            );
            if (!opened) {
                return;
            }

            await Shared.addBackup('Before removing all locks');
            const folders = await Shared.removeLocks(opened.state.folders, opened.privateKey);
            await saveState({ ...opened.state, folders });

            await refreshSummary();
            const leftCount = getLockedFolderCount(folders);
            const removedCount = lockedFolderCount - leftCount;
            setStatus(
                `Removed ${removedCount} lock${removedCount === 1 ? '' : 's'}.${leftCount ? ` ${leftCount} can only be opened with their own PIN in Stremio.` : ''}`,
                leftCount ? 'error' : 'success'
            );
        } catch (error) {
            setStatus('Could not remove all locks.', 'error');
        }
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ EXPORT FLOW                                              ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function downloadBackup(content) {
        const blob = new Blob([content], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 10);

        anchor.href = url;
        anchor.download = `chimera-folders-backup-${stamp}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
    }

    async function exportEverything() {
        exportButton.disabled = true;

        try {
            let state = await getState();
            const lockedFolders = state.folders.filter((folder) => folder.lock);
            const removeLocks = exportRemoveLocksInput.checked;

            if (removeLocks && lockedFolders.length) {
                const currentSettings = normalizeSettings(state.settings);
                if (!hasMasterCredential(currentSettings)) {
                    setStatus('Set a master PIN before exporting locked folders without locks.', 'error');
                    return;
                }

                const opened = await showCredentialPromptDialog(
                    'Remove Locks',
                    'Enter the current master PIN or password to export locked folders without locks.',
                    currentSettings.masterCredentialType,
                    async (secret) => openMaster(await getState(), secret)
                );
                if (!opened) {
                    return;
                }

                const folders = await Shared.removeLocks(opened.state.folders, opened.privateKey);
                if (getLockedFolderCount(folders)) {
                    setStatus('Some locks can only be opened with their own PIN. Unlock those folders once in Stremio, then export again.', 'error');
                    return;
                }
                state = { ...opened.state, folders };
            }

            const exportState = buildExportState(state, removeLocks);
            const payload = {
                source: 'chimera-folders',
                version: APP_VERSION,
                exportedAt: new Date().toISOString(),
                data: exportState
            };

            downloadBackup(JSON.stringify(payload, null, 2));
            await refreshSummary();

            if (removeLocks && lockedFolders.length) {
                setStatus('Backup exported with locks removed.', 'success');
                return;
            }

            if (!removeLocks && lockedFolders.length) {
                setStatus(`Backup exported. ${lockedFolders.length} locked folder${lockedFolders.length === 1 ? ' was' : 's were'} skipped.`, 'success');
                return;
            }

            setStatus('Backup exported successfully.', 'success');
        } catch (error) {
            setStatus('Export failed. Try again.', 'error');
        } finally {
            exportButton.disabled = false;
        }
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ IMPORT FLOW                                              ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function parseImportedState(rawValue) {
        const parsed = JSON.parse(rawValue);

        if (Array.isArray(parsed)) {
            return normalizeState(parsed);
        }

        if (!parsed || typeof parsed !== 'object') {
            throw new Error('Invalid backup format.');
        }

        const candidate = Object.prototype.hasOwnProperty.call(parsed, 'data')
            ? parsed.data
            : parsed;

        if (
            !Array.isArray(candidate) &&
            (
                !candidate ||
                typeof candidate !== 'object' ||
                (
                    !Object.prototype.hasOwnProperty.call(candidate, 'folders') &&
                    !Object.prototype.hasOwnProperty.call(candidate, 'settings')
                )
            )
        ) {
            throw new Error('Invalid backup format.');
        }

        return normalizeState(candidate);
    }

    function clearImport() {
        pendingImport = null;
        importFileInput.value = '';
        importConfirmElement.hidden = true;
    }

    async function readImportFile() {
        const file = importFileInput.files && importFileInput.files[0];
        pendingImport = null;
        importConfirmElement.hidden = true;
        if (!file) {
            return;
        }

        try {
            pendingImport = parseImportedState(await file.text());
        } catch (error) {
            clearImport();
            setStatus('That file is not a Chimera Folders backup.', 'error');
            return;
        }

        const describe = (state) => {
            const titles = state.folders.reduce((total, folder) => total + Shared.getItemCount(folder), 0);
            return `${state.folders.length} folder${state.folders.length === 1 ? '' : 's'} and ${titles} title${titles === 1 ? '' : 's'}`;
        };
        document.getElementById('import-summary').textContent =
            `The file has ${describe(pendingImport)}. You have ${describe(await getState())} now.`;
        importConfirmElement.hidden = false;
        statusElement.classList.remove('visible');
    }

    async function importEverything() {
        if (!pendingImport) {
            return;
        }

        importButton.disabled = true;

        try {
            await Shared.addBackup('Before loading a file');
            await saveState(pendingImport);
            clearImport();
            await refreshSummary();
            setStatus('Backup loaded. Your old folders are in Automatic backups.', 'success');
        } catch (error) {
            setStatus('Could not load that file.', 'error');
        } finally {
            importButton.disabled = false;
        }
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ PAGE EVENTS AND LIVE REFRESH                             ║
    ╚════════════════════════════════════════════════════════════╝
    */

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => showSection(tab.dataset.section));
        tab.addEventListener('keydown', (event) => {
            const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
            if (step) {
                event.preventDefault();
                const next = tabs[(index + step + tabs.length) % tabs.length];
                showSection(next.dataset.section);
                next.focus();
            }
        });
    });

    document.querySelectorAll('[data-open]').forEach((button) => {
        button.addEventListener('click', () => showSection(button.dataset.open));
    });

    layoutModeInputs.forEach((input) => {
        input.addEventListener('change', () => changeSettings({ layoutMode: input.value }));
    });

    keepPinnedInput.addEventListener('change', () => changeSettings({ sidebarMinimized: !keepPinnedInput.checked }));

    [
        [autoHideFullscreenInput, 'autoHideFullscreen'],
        [showPostersInput, 'showPosters'],
        [showWatchMarksInput, 'showWatchMarks'],
        [showQuickAddInput, 'showQuickAdd'],
        [bypassShowPopupsInput, 'bypassShowPopups'],
        [checkUpdatesInput, 'checkForUpdates'],
        [useMasterForNewLocksInput, 'useMasterCredentialForNewLocks']
    ].forEach(([input, name]) => {
        input.addEventListener('change', () => changeSettings({ [name]: input.checked }));
    });

    allowDeleteLockedInput.addEventListener('change', () => {
        changeDeleteOverride().catch(() => {
            setStatus('Could not save that setting.', 'error');
        });
    });

    editMasterButton.addEventListener('click', () => toggleMasterForm(true));
    document.getElementById('cancel-master-button').addEventListener('click', () => toggleMasterForm(false));

    importFileInput.addEventListener('change', () => {
        readImportFile().catch(() => {
            setStatus('Could not read that file.', 'error');
        });
    });
    document.getElementById('import-cancel-button').addEventListener('click', clearImport);

    masterTypeSelect.addEventListener('change', () => {
        getState().then((state) => {
            updateMasterFormLabels(state.settings.masterCredentialType);
        }).catch(() => {
        });
    });

    masterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        saveMasterSettings().catch(() => {
            setStatus('Could not save the master PIN.', 'error');
        });
    });

    clearMasterButton.addEventListener('click', () => {
        clearMasterSettings().catch(() => {
            setStatus('Could not remove the master PIN.', 'error');
        });
    });

    removeAllLocksButton.addEventListener('click', () => {
        removeAllLocks().catch(() => {
            setStatus('Could not remove all locks.', 'error');
        });
    });

    exportButton.addEventListener('click', () => {
        exportEverything().catch(() => {
            setStatus('Export failed. Try again.', 'error');
        });
    });

    importButton.addEventListener('click', () => {
        importEverything().catch(() => {
            setStatus('Could not load that file.', 'error');
        });
    });

    [
        ['backup-now-button', backUpNow],
        ['check-update-button', () => showUpdateStatus(true)],
        ['trakt-connect-button', connectTrakt],
        ['trakt-sync-button', syncTrakt],
        ['trakt-disconnect-button', disconnectTrakt]
    ].forEach(([id, action]) => {
        const button = document.getElementById(id);
        button.addEventListener('click', () => {
            button.disabled = true;
            action().catch((error) => {
                traktCodeElement.hidden = true;
                setStatus(error.message, 'error');
            }).finally(() => {
                button.disabled = false;
            });
        });
    });

    showSection(window.location.hash.slice(1));
    openRequestedSection().catch(() => {
    });

    if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'session' && changes[REQUESTED_SECTION_KEY] && changes[REQUESTED_SECTION_KEY].newValue) {
                openRequestedSection().catch(() => {
                });
            }

            if (areaName !== 'local' || !(changes[STORAGE_KEY] || changes[Shared.BACKUPS_KEY] || changes[TRAKT_STATUS_KEY])) {
                return;
            }

            refreshSummary().catch(() => {
                setStatus('Could not refresh current data.', 'error');
            });
        });
    }

    refreshSummary().catch(() => {
        setStatus('Could not load current data.', 'error');
    });
    showUpdateStatus(false).catch(() => {
    });
})();
