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
            }).catch(() => {});
        } catch (_) {}

        try {
            const v = document.getElementById('version');
            if (v) v.textContent = `v${chrome.runtime.getManifest().version}`;
        } catch (_) {}

        for (const { key, input } of inputs) {
            input.addEventListener('change', () => {
                chrome.storage.local.set({ [key]: input.checked }).catch(() => {});
            });
        }

        if (gifSizeSelect) {
            gifSizeSelect.addEventListener('change', () => {
                const value = GIF_SIZES.has(gifSizeSelect.value) ? gifSizeSelect.value : 'auto';
                chrome.storage.local.set({ GifSize: value }).catch(() => {});
            });
        }

        const resetButton = document.getElementById('resetDefaults');
        if (resetButton) {
            resetButton.addEventListener('click', () => {
                applyDefaultsToInputs(inputs, gifSizeSelect);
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
