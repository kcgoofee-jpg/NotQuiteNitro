(() => {
    'use strict';

    const DEFAULTS = {
        BiggerEmoji: false,
        UsePng: false,
        AutoGif: true,
        InsertToComposer: true,
        SuppressEmbed: false,
        GifSize: 'auto',
        DebugLog: true,
    };

    const DEFAULT_ON = new Set(['AutoGif', 'InsertToComposer', 'DebugLog']);
    const GIF_SIZES = new Set(['auto', '32', '48', '64', '128']);
    const LOG_KEY = 'nqnLogs';
    const UPDATE_CACHE_KEY = 'nqnUpdateCache';
    const UPDATE_API = 'https://api.github.com/repos/kcgoofee-jpg/NotQuiteNitro/releases/latest';
    const RELEASES_URL = 'https://github.com/kcgoofee-jpg/NotQuiteNitro/releases/latest';
    const UPDATE_TTL = 6 * 60 * 60 * 1000;

    const fields = [
        { id: 'bigemoji', key: 'BiggerEmoji' },
        { id: 'usepng', key: 'UsePng' },
        { id: 'autogif', key: 'AutoGif' },
        { id: 'insertcomposer', key: 'InsertToComposer' },
        { id: 'suppressembed', key: 'SuppressEmbed' },
        { id: 'debuglog', key: 'DebugLog' },
    ];

    let allLogs = [];
    let currentLogText = '暂无日志';

    function parseVersion(value) {
        return String(value || '').replace(/^v/i, '').split(/[^0-9]+/).filter(Boolean).slice(0, 3).map((n) => Number(n) || 0);
    }

    function isNewerVersion(latest, current) {
        const a = parseVersion(latest);
        const b = parseVersion(current);
        if (a.length === 0) return false;
        for (let i = 0; i < 3; i++) {
            const x = a[i] || 0;
            const y = b[i] || 0;
            if (x !== y) return x > y;
        }
        return false;
    }

    function setUpdateStatus(text, isNew) {
        const el = document.getElementById('updateStatus');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('new', !!isNew);
    }

    function showUpdateBanner(latest, url) {
        const banner = document.getElementById('updateBanner');
        const label = document.getElementById('updateText');
        if (!banner || !label) return;
        label.textContent = `发现新版本 v${latest} · 前往更新`;
        banner.href = url || RELEASES_URL;
        banner.hidden = false;
        setUpdateStatus(' · 有新版本', true);
    }

    function handleUpdateInfo(info, current) {
        if (!info || !info.latest) return;
        if (isNewerVersion(info.latest, current)) {
            showUpdateBanner(info.latest, info.url);
        } else {
            setUpdateStatus(' · 已是最新', false);
        }
    }

    function checkForUpdates(current) {
        let cachePromise;
        try {
            cachePromise = chrome.storage.local.get({ [UPDATE_CACHE_KEY]: null }).then((res) => res[UPDATE_CACHE_KEY] || null);
        } catch (_) {
            return;
        }
        cachePromise.then((cache) => {
            const fresh = cache && typeof cache === 'object' && (Date.now() - (Number(cache.checkedAt) || 0)) < UPDATE_TTL;
            if (fresh) {
                handleUpdateInfo(cache, current);
                return;
            }
            return fetch(UPDATE_API, {
                cache: 'no-store',
                headers: { Accept: 'application/vnd.github+json' },
            }).then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            }).then((data) => {
                const latest = String(data.tag_name || '').replace(/^v/i, '');
                if (!latest) return;
                const info = {
                    latest,
                    url: data.html_url || RELEASES_URL,
                    checkedAt: Date.now(),
                };
                try {
                    chrome.storage.local.set({ [UPDATE_CACHE_KEY]: info }).catch(() => {});
                } catch (_) {}
                handleUpdateInfo(info, current);
            });
        }).catch(() => {});
    }

    function logCategory(entry) {
        if (!entry || typeof entry !== 'object') return 'other';
        const action = entry.action;
        if (entry.type === 'error' || action === 'insert-failed' || action === 'copy-failed') return 'error';
        if (action === 'insert' || action === 'insert-url' || action === 'download' || entry.type === 'download') return 'insert';
        if (action === 'copy' || action === 'copy-fallback' || action === 'copy-pass' || action === 'copy-markdown') return 'copy';
        if (entry.type === 'settings') return 'settings';
        return 'other';
    }

    function formatEntry(entry) {
        if (!entry || typeof entry !== 'object') return String(entry);
        const time = new Date(Number(entry.t) || 0);
        const hh = String(time.getHours()).padStart(2, '0');
        const mm = String(time.getMinutes()).padStart(2, '0');
        const ss = String(time.getSeconds()).padStart(2, '0');
        const { t, type, action, ...rest } = entry;
        const label = action ? `${type}:${action}` : (type || 'log');
        return `${hh}:${mm}:${ss} [${label}] ${JSON.stringify(rest)}`;
    }

    function renderLogs() {
        const view = document.getElementById('logView');
        const count = document.getElementById('logCount');
        const filterSelect = document.getElementById('logFilter');
        if (!view) return;
        const filter = filterSelect ? filterSelect.value : 'all';

        const visible = allLogs.filter((entry) => filter === 'all' || logCategory(entry) === filter || (filter === 'other' && logCategory(entry) === 'settings'));
        view.textContent = '';

        if (visible.length === 0) {
            view.textContent = '暂无日志';
            currentLogText = '暂无日志';
        } else {
            const lines = visible.map(formatEntry);
            currentLogText = lines.join('\n');
            for (const entry of visible) {
                const line = document.createElement('div');
                line.className = `log-line ${logCategory(entry)}`;
                line.textContent = formatEntry(entry);
                view.appendChild(line);
            }
        }

        if (count) {
            count.textContent = filter === 'all'
                ? `(${allLogs.length})`
                : `(${visible.length}/${allLogs.length})`;
        }
    }

    function loadLogs() {
        try {
            chrome.storage.local.get({ [LOG_KEY]: [] }).then((res) => {
                allLogs = Array.isArray(res[LOG_KEY]) ? res[LOG_KEY] : [];
                renderLogs();
            }).catch(() => {});
        } catch (_) {
            const view = document.getElementById('logView');
            if (view) view.textContent = '读取日志失败';
        }
    }

    function applyDefaultsToInputs(inputs, gifSizeSelect) {
        for (const { key, input } of inputs) {
            input.checked = DEFAULTS[key] === true;
        }
        if (gifSizeSelect) gifSizeSelect.value = DEFAULTS.GifSize;
    }

    function syncPreviewAndDependencies() {
        const bigInput = document.getElementById('bigemoji');
        const pngInput = document.getElementById('usepng');
        const autoGifInput = document.getElementById('autogif');
        const insertInput = document.getElementById('insertcomposer');
        const suppressInput = document.getElementById('suppressembed');
        const gifSizeSelect = document.getElementById('gifsize');
        if (!bigInput || !pngInput || !autoGifInput || !insertInput) return;

        const suppressOption = document.getElementById('suppressembedOption');
        const gifSizeOption = document.getElementById('gifsizeOption');

        if (suppressInput && suppressOption) {
            const off = !insertInput.checked;
            suppressInput.disabled = off;
            suppressOption.classList.toggle('disabled', off);
        }
        if (gifSizeSelect && gifSizeOption) {
            const off = !autoGifInput.checked;
            gifSizeSelect.disabled = off;
            gifSizeOption.classList.toggle('disabled', off);
        }

        const size = bigInput.checked ? '48c' : '48';
        const staticEl = document.getElementById('previewStatic');
        const gifEl = document.getElementById('previewGif');
        if (staticEl) staticEl.textContent = `emoji.${pngInput.checked ? 'png' : 'webp'}?size=${size}`;
        if (gifEl) {
            if (!autoGifInput.checked) {
                gifEl.textContent = '—（Auto GIF 关闭）';
            } else {
                const selected = gifSizeSelect ? gifSizeSelect.value : 'auto';
                const gifSize = selected === 'auto' ? size : selected;
                gifEl.textContent = `emoji.gif?size=${gifSize}&animated=true`;
            }
        }
    }

    function init() {
        const inputs = fields
            .map((field) => ({ ...field, input: document.getElementById(field.id) }))
            .filter((field) => field.input);
        const gifSizeSelect = document.getElementById('gifsize');

        try {
            chrome.storage.local.get(DEFAULTS).then((result) => {
                for (const { key, input } of inputs) {
                    input.checked = DEFAULT_ON.has(key) ? result[key] !== false : result[key] === true;
                }
                if (gifSizeSelect) {
                    const size = result.GifSize === undefined ? 'auto' : String(result.GifSize);
                    gifSizeSelect.value = GIF_SIZES.has(size) ? size : 'auto';
                }
                syncPreviewAndDependencies();
            }).catch(() => {
                syncPreviewAndDependencies();
            });
        } catch (_) {
            syncPreviewAndDependencies();
        }

        try {
            const v = document.getElementById('version');
            const current = chrome.runtime.getManifest().version;
            if (v) v.textContent = `v${current}`;
            checkForUpdates(current);
        } catch (_) {}

        for (const { key, input } of inputs) {
            input.addEventListener('change', () => {
                syncPreviewAndDependencies();
                chrome.storage.local.set({ [key]: input.checked }).catch(() => {});
            });
        }

        if (gifSizeSelect) {
            gifSizeSelect.addEventListener('change', () => {
                const value = GIF_SIZES.has(gifSizeSelect.value) ? gifSizeSelect.value : 'auto';
                syncPreviewAndDependencies();
                chrome.storage.local.set({ GifSize: value }).catch(() => {});
            });
        }

        const resetButton = document.getElementById('resetDefaults');
        if (resetButton) {
            resetButton.addEventListener('click', () => {
                applyDefaultsToInputs(inputs, gifSizeSelect);
                syncPreviewAndDependencies();
                chrome.storage.local.set({ ...DEFAULTS }).then(() => {
                    const label = resetButton.textContent;
                    resetButton.textContent = '已恢复默认';
                    setTimeout(() => { resetButton.textContent = label; }, 1400);
                }).catch(() => {});
            });
        }

        // Debug log panel
        loadLogs();

        const copyButton = document.getElementById('copyLogs');
        const refreshButton = document.getElementById('refreshLogs');
        const clearButton = document.getElementById('clearLogs');
        const panel = document.getElementById('logsPanel');
        const filterSelect = document.getElementById('logFilter');

        if (refreshButton) refreshButton.addEventListener('click', loadLogs);
        if (filterSelect) filterSelect.addEventListener('change', renderLogs);

        if (clearButton) {
            clearButton.addEventListener('click', () => {
                chrome.storage.local.set({ [LOG_KEY]: [] }).then(loadLogs).catch(() => {});
            });
        }

        if (copyButton) {
            copyButton.addEventListener('click', async () => {
                const text = currentLogText || '暂无日志';
                let copied = false;
                try {
                    await navigator.clipboard.writeText(text);
                    copied = true;
                } catch (_) {}
                if (!copied) {
                    try {
                        const area = document.createElement('textarea');
                        area.value = text;
                        area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
                        document.body.appendChild(area);
                        area.select();
                        copied = document.execCommand('copy');
                        area.remove();
                    } catch (_) {}
                }
                const label = copyButton.textContent;
                copyButton.textContent = copied ? '已复制' : '复制失败';
                setTimeout(() => { copyButton.textContent = label; }, 1400);
            });
        }

        if (panel) panel.addEventListener('toggle', () => { if (panel.open) loadLogs(); });

        try {
            chrome.storage.onChanged.addListener((changes, areaName) => {
                if (areaName === 'local' && changes[LOG_KEY]) loadLogs();
            });
        } catch (_) {}
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
