/*
╔════════════════════════════════════════════════════════════╗
║ ENCRYPTED LOCKS AND AUTOMATIC BACKUPS                    ║
╚════════════════════════════════════════════════════════════╝
*/

globalThis.ChimeraShared = (() => {
    'use strict';

    const STATE_KEY = 'chimera_folders_state';
    const BACKUPS_KEY = 'chimera_folders_backups';
    const MAX_BACKUPS = 10;
    const MAX_BACKUP_CHARACTERS = 4000000;
    const BACKUP_INTERVAL = 24 * 60 * 60 * 1000;
    const PIN_ITERATIONS = 600000;
    const VAULT_MARK = 'vault';
    const SEALED_NAME = 'Locked folder';
    const LOCK_TYPES = ['pin4', 'pin6', 'password'];
    const FOLDER_COLORS = {
        red: '#e5484d',
        orange: '#f0883e',
        yellow: '#e2b93b',
        green: '#3fb950',
        teal: '#2bb3a3',
        blue: '#3b82f6',
        purple: '#8b5cf6',
        pink: '#e15ba6'
    };
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    function toBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let index = 0; index < bytes.length; index += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
        }
        return btoa(binary);
    }

    function fromBase64(value) {
        return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
    }

    function isText(value) {
        return typeof value === 'string' && value.length > 0;
    }

    function normalizeSecretBox(box) {
        if (!box || !isText(box.salt) || !isText(box.iv) || !isText(box.data) || !Number.isFinite(box.iterations)) {
            return null;
        }

        return { salt: box.salt, iv: box.iv, data: box.data, iterations: box.iterations };
    }

    function normalizeMasterVault(vault) {
        const box = normalizeSecretBox(vault);
        return box && isText(vault.publicKey) ? { ...box, publicKey: vault.publicKey } : null;
    }

    function normalizeLockVault(vault) {
        if (!vault || !isText(vault.id)) {
            return null;
        }

        const own = normalizeSecretBox(vault.own);
        const master = isText(vault.master) ? vault.master : '';
        return own || master
            ? { id: vault.id, own, master, masterId: isText(vault.masterId) ? vault.masterId : '' }
            : null;
    }

    function normalizeSealed(sealed) {
        if (!sealed || !isText(sealed.lockId) || !isText(sealed.iv) || !isText(sealed.data)) {
            return null;
        }

        return {
            lockId: sealed.lockId,
            iv: sealed.iv,
            data: sealed.data,
            count: Number.isFinite(sealed.count) ? sealed.count : 0
        };
    }

    function normalizeFolderExtras(folder) {
        const extras = {};
        const sealed = normalizeSealed(folder.sealed);

        if (sealed) {
            extras.sealed = sealed;
        }

        if (Object.prototype.hasOwnProperty.call(FOLDER_COLORS, folder.color)) {
            extras.color = folder.color;
        }

        if (typeof folder.icon === 'string' && folder.icon.trim()) {
            extras.icon = [...folder.icon.trim()].slice(0, 8).join('');
        }

        return extras;
    }

    function getItemCount(folder) {
        return folder.sealed ? folder.sealed.count : folder.items.length;
    }

    async function deriveKey(secret, salt, iterations) {
        const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey(
            { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
            material,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async function lockWithSecret(bytes, secret) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveKey(secret, salt, PIN_ITERATIONS);
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
        return { salt: toBase64(salt), iv: toBase64(iv), data: toBase64(data), iterations: PIN_ITERATIONS };
    }

    async function openWithSecret(box, secret) {
        const key = await deriveKey(secret, fromBase64(box.salt), box.iterations);
        try {
            return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(box.iv) }, key, fromBase64(box.data));
        } catch (error) {
            return null;
        }
    }

    function importFolderKey(bytes) {
        return crypto.subtle.importKey('raw', bytes, 'AES-GCM', true, ['encrypt', 'decrypt']);
    }

    async function hashSecret(secret) {
        const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(secret)));
        return Array.from(new Uint8Array(digest))
            .map((value) => value.toString(16).padStart(2, '0'))
            .join('');
    }

    async function createMasterVault(secret) {
        const pair = await crypto.subtle.generateKey(
            { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
            true,
            ['encrypt', 'decrypt']
        );
        const box = await lockWithSecret(await crypto.subtle.exportKey('pkcs8', pair.privateKey), secret);
        return { ...box, publicKey: toBase64(await crypto.subtle.exportKey('spki', pair.publicKey)) };
    }

    async function openMasterVault(masterVault, secret) {
        const bytes = masterVault ? await openWithSecret(masterVault, secret) : null;
        return bytes
            ? crypto.subtle.importKey('pkcs8', bytes, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['decrypt'])
            : null;
    }

    async function changeMasterSecret(masterVault, privateKey, secret) {
        const box = await lockWithSecret(await crypto.subtle.exportKey('pkcs8', privateKey), secret);
        return { ...box, publicKey: masterVault.publicKey };
    }

    async function getMasterId(masterVault) {
        return (await hashSecret(masterVault.publicKey)).slice(0, 16);
    }

    async function getMasterCopy(key, masterVault) {
        const publicKey = await crypto.subtle.importKey(
            'spki',
            fromBase64(masterVault.publicKey),
            { name: 'RSA-OAEP', hash: 'SHA-256' },
            false,
            ['encrypt']
        );
        const bytes = await crypto.subtle.exportKey('raw', key);
        return {
            master: toBase64(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, bytes)),
            masterId: await getMasterId(masterVault)
        };
    }

    async function createLock(type, secret, masterVault) {
        const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
        const copy = masterVault ? await getMasterCopy(key, masterVault) : { master: '', masterId: '' };
        const own = secret ? await lockWithSecret(await crypto.subtle.exportKey('raw', key), secret) : null;

        return {
            key,
            lock: {
                type,
                hash: secret ? VAULT_MARK : '',
                useMasterCredential: !secret,
                vault: { id: crypto.randomUUID(), own, ...copy }
            }
        };
    }

    async function openLockWithSecret(lock, secret) {
        const bytes = lock.vault && lock.vault.own ? await openWithSecret(lock.vault.own, secret) : null;
        return bytes ? importFolderKey(bytes) : null;
    }

    async function openLockWithMaster(lock, privateKey) {
        if (!lock.vault || !lock.vault.master || !privateKey) {
            return null;
        }

        try {
            return await importFolderKey(
                await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, fromBase64(lock.vault.master))
            );
        } catch (error) {
            return null;
        }
    }

    async function addMasterCopy(lock, key, masterVault) {
        if (!lock.vault || !masterVault || lock.vault.masterId === await getMasterId(masterVault)) {
            return lock;
        }

        return { ...lock, vault: { ...lock.vault, ...await getMasterCopy(key, masterVault) } };
    }

    function getOwnerLock(folder, folderMap) {
        const visited = new Set();
        let current = folder;

        while (current && !visited.has(current.id)) {
            visited.add(current.id);
            if (current.lock && current.lock.vault) {
                return { lock: current.lock, folderId: current.id };
            }
            current = folderMap.get(current.parentId);
        }

        return null;
    }

    async function sealFolders(folders, keys, cache) {
        const folderMap = new Map(folders.map((folder) => [folder.id, folder]));

        return Promise.all(folders.map(async (folder) => {
            const owner = folder.sealed ? null : getOwnerLock(folder, folderMap);
            if (!owner) {
                return folder;
            }

            const key = keys.get(owner.lock.vault.id);
            if (!key) {
                throw new Error(`"${folder.name}" is locked and could not be encrypted.`);
            }

            const hidesName = owner.folderId !== folder.id;
            const content = JSON.stringify({ name: hidesName ? folder.name : '', items: folder.items });
            const cached = cache && cache.get(folder.id);
            let sealed = cached && cached.key === key && cached.content === content ? cached.sealed : null;

            if (!sealed) {
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(content));
                sealed = {
                    lockId: owner.lock.vault.id,
                    iv: toBase64(iv),
                    data: toBase64(data),
                    count: folder.items.length
                };
                if (cache) {
                    cache.set(folder.id, { key, content, sealed });
                }
            }

            return { ...folder, name: hidesName ? SEALED_NAME : folder.name, items: [], sealed };
        }));
    }

    async function openFolders(folders, keys, cache) {
        return Promise.all(folders.map(async (folder) => {
            const key = folder.sealed ? keys.get(folder.sealed.lockId) : null;
            if (!key) {
                return folder;
            }

            try {
                const content = decoder.decode(await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv: fromBase64(folder.sealed.iv) },
                    key,
                    fromBase64(folder.sealed.data)
                ));
                const { name, items } = JSON.parse(content);
                const { sealed, ...openFolder } = folder;
                if (cache) {
                    cache.set(folder.id, { key, content, sealed });
                }
                return { ...openFolder, name: name || folder.name, items };
            } catch (error) {
                return folder;
            }
        }));
    }

    async function upgradeMasterLocks(folders, masterVault) {
        const keys = new Map();
        const upgraded = await Promise.all(folders.map(async (folder) => {
            if (!folder.lock || !folder.lock.useMasterCredential || folder.lock.vault || folder.sealed) {
                return folder;
            }

            const { key, lock } = await createLock(folder.lock.type, '', masterVault);
            keys.set(lock.vault.id, key);
            return { ...folder, lock };
        }));

        return { folders: upgraded, keys };
    }

    async function removeLocks(folders, privateKey) {
        const keys = new Map();
        const stuckIds = new Set();

        await Promise.all(folders.map(async (folder) => {
            if (!folder.lock || !folder.lock.vault) {
                return;
            }

            const key = await openLockWithMaster(folder.lock, privateKey);
            if (key) {
                keys.set(folder.lock.vault.id, key);
            } else {
                stuckIds.add(folder.id);
            }
        }));

        const folderMap = new Map(folders.map((folder) => [folder.id, folder]));
        const isInsideStuck = (folder) => {
            const visited = new Set();
            let current = folder;
            while (current && !visited.has(current.id)) {
                visited.add(current.id);
                if (stuckIds.has(current.id)) {
                    return true;
                }
                current = folderMap.get(current.parentId);
            }
            return false;
        };
        const opened = await openFolders(folders.filter((folder) => !isInsideStuck(folder)), keys);
        const openedMap = new Map(opened.map((folder) => [
            folder.id,
            folder.sealed ? folder : { ...folder, lock: null }
        ]));

        return folders.map((folder) => openedMap.get(folder.id) || folder);
    }

    let backupQueue = Promise.resolve();

    function readStorage(keys) {
        return new Promise((resolve, reject) => {
            chrome.storage.local.get(keys, (result) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                resolve(result);
            });
        });
    }

    function writeStorage(values) {
        return new Promise((resolve, reject) => {
            chrome.storage.local.set(values, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }
                resolve();
            });
        });
    }

    function queueBackupWork(work) {
        const result = backupQueue.then(work);
        backupQueue = result.catch(() => {});
        return result;
    }

    async function getBackups() {
        const stored = (await readStorage([BACKUPS_KEY]))[BACKUPS_KEY];
        return Array.isArray(stored)
            ? stored.filter((entry) => entry && entry.state && Array.isArray(entry.state.folders))
            : [];
    }

    function addBackup(reason, onlyWhenDue) {
        return queueBackupWork(async () => {
            const state = (await readStorage([STATE_KEY]))[STATE_KEY];
            if (!state || !Array.isArray(state.folders) || !state.folders.length) {
                return false;
            }

            const backups = await getBackups();
            const latest = backups[0];
            if (latest && onlyWhenDue && Date.now() - latest.at < BACKUP_INTERVAL) {
                return false;
            }

            if (latest && JSON.stringify(latest.state.folders) === JSON.stringify(state.folders)) {
                return false;
            }

            const nextBackups = [
                { id: crypto.randomUUID(), at: Date.now(), reason, state },
                ...backups
            ].slice(0, MAX_BACKUPS);
            while (nextBackups.length > 1 && JSON.stringify(nextBackups).length > MAX_BACKUP_CHARACTERS) {
                nextBackups.pop();
            }

            await writeStorage({ [BACKUPS_KEY]: nextBackups });
            return true;
        });
    }

    function lockBackups(folderId, lock, key, masterSettings) {
        return queueBackupWork(async () => {
            const backups = await getBackups();
            const nextBackups = await Promise.all(backups.map(async (entry) => {
                const saved = entry.state.folders.find((folder) => folder.id === folderId);
                if (!saved || saved.sealed || (saved.lock && saved.lock.vault)) {
                    return entry;
                }

                const inside = new Set([folderId]);
                let size = 0;
                while (size !== inside.size) {
                    size = inside.size;
                    entry.state.folders.forEach((folder) => {
                        if (inside.has(folder.parentId)) {
                            inside.add(folder.id);
                        }
                    });
                }

                const branch = entry.state.folders
                    .filter((folder) => inside.has(folder.id))
                    .map((folder) => (folder.id === folderId ? { ...folder, lock } : folder));
                const sealedBranch = new Map((await sealFolders(branch, new Map([[lock.vault.id, key]])))
                    .map((folder) => [folder.id, folder]));
                const settings = entry.state.settings || {};

                return {
                    ...entry,
                    state: {
                        ...entry.state,
                        folders: entry.state.folders.map((folder) => sealedBranch.get(folder.id) || folder),
                        settings: settings.masterVault ? settings : { ...settings, ...masterSettings }
                    }
                };
            }));

            if (nextBackups.some((entry, index) => entry !== backups[index])) {
                await writeStorage({ [BACKUPS_KEY]: nextBackups });
            }
        });
    }

    return {
        STATE_KEY,
        BACKUPS_KEY,
        VAULT_MARK,
        FOLDER_COLORS,
        normalizeMasterVault,
        normalizeLockVault,
        normalizeFolderExtras,
        getItemCount,
        hashSecret,
        createMasterVault,
        openMasterVault,
        changeMasterSecret,
        createLock,
        openLockWithSecret,
        openLockWithMaster,
        addMasterCopy,
        sealFolders,
        openFolders,
        upgradeMasterLocks,
        removeLocks,
        getBackups,
        addBackup,
        lockBackups
    };
})();
