/**
 * Stremio Addon - Chimera Folders App Addon
 * Version: 0.3.0
 * Description: Makes the online copy from a backup file.
 * Author: Chimera Gaming
 * GitHub: https://github.com/ChimeraGaming/Stremio-Addons
 * License: MIT
 */

'use strict';

(function () {
    const { PAGE_STYLE, VERSION, buildOnlineFiles, buildRows, getRowList } = window.ChimeraAddon;
    const KEY_NAME = 'chimeraFoldersOnlineKey';
    const KEY_PATTERN = /[a-f0-9]{24}/;
    const find = (id) => document.getElementById(id);
    let rows = [];

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ ZIP FILE                                                   ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function getChecksum(bytes) {
        let value = -1;
        for (const byte of bytes) {
            value ^= byte;
            for (let bit = 0; bit < 8; bit += 1) {
                value = (value >>> 1) ^ (value & 1 ? 0xEDB88320 : 0);
            }
        }
        return ~value >>> 0;
    }

    function makeZip(files) {
        const encoder = new TextEncoder();
        const now = new Date();
        const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
        const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
        const parts = [];
        const entries = [];
        let offset = 0;

        const getHeader = (signature, fields) => {
            const view = new DataView(new ArrayBuffer(4 + fields.reduce((total, [size]) => total + size, 0)));
            let position = 4;
            view.setUint32(0, signature, true);
            fields.forEach(([size, value]) => {
                view[size === 2 ? 'setUint16' : 'setUint32'](position, value, true);
                position += size;
            });
            return new Uint8Array(view.buffer);
        };

        files.forEach((file) => {
            const name = encoder.encode(file.name);
            const content = encoder.encode(file.content);
            const common = [
                [2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, getChecksum(content)],
                [4, content.length], [4, content.length], [2, name.length], [2, 0]
            ];
            const header = getHeader(0x04034B50, common);
            entries.push(getHeader(0x02014B50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
            parts.push(header, name, content);
            offset += header.length + name.length + content.length;
        });

        const size = entries.reduce((total, entry) => total + entry.length, 0);
        const end = getHeader(0x06054B50, [
            [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]
        ]);
        return new Blob([...parts, ...entries, end], { type: 'application/zip' });
    }

    /*
    ╔════════════════════════════════════════════════════════════╗
    ║ SETUP                                                      ║
    ╚════════════════════════════════════════════════════════════╝
    */

    function readKey() {
        try {
            return (localStorage.getItem(KEY_NAME) || '').match(KEY_PATTERN)?.[0] || '';
        } catch (error) {
            return '';
        }
    }

    function saveKey(key) {
        try {
            localStorage.setItem(KEY_NAME, key);
        } catch (error) {
            return;
        }
    }

    function makeKey() {
        return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }

    function showError(message) {
        find('error').textContent = message;
        find('error').hidden = !message;
    }

    async function loadFile() {
        const file = find('file').files[0];
        rows = [];
        showError('');
        find('steps').hidden = true;
        if (file) {
            try {
                const saved = JSON.parse(await file.text());
                const state = saved && saved.data ? saved.data : saved;
                if (!state || !Array.isArray(state.folders)) {
                    throw new Error('not a backup');
                }

                rows = buildRows(state);
                showError(rows.length ? '' : 'No unlocked folders with saved titles found.');
            } catch (error) {
                showError(`${file.name} could not be read as a Chimera Folders backup.`);
            }
        }

        find('rows').innerHTML = getRowList(rows);
        find('ready').hidden = !rows.length;
        find('make').hidden = !rows.length;
    }

    function download() {
        const address = find('address').value.trim();
        const given = address.match(KEY_PATTERN)?.[0];
        if (address && !given) {
            showError('That address does not have a Chimera Folders code in it.');
            find('error').scrollIntoView({ block: 'center' });
            return;
        }

        const key = given || readKey() || makeKey();
        saveKey(key);
        showError('');

        const url = URL.createObjectURL(makeZip(buildOnlineFiles(rows, key)));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'Chimera Folders Online.zip';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        find('key').textContent = `/${key}/`;
        find('steps').hidden = false;
    }

    const style = document.createElement('style');
    style.textContent = PAGE_STYLE;
    document.head.appendChild(style);
    find('version').textContent = `Version ${VERSION}. Online copy setup.`;
    find('file').addEventListener('change', loadFile);
    find('download').addEventListener('click', download);
}());
