(() => {
    'use strict';

    const DEFAULTS = {
        BiggerEmoji: false,
        UsePng: false,
        AutoGif: true,
        InsertToComposer: true,
        DebugLog: true,
    };

    const DEFAULT_ON = new Set(['AutoGif', 'InsertToComposer', 'DebugLog']);
    const LOG_KEY = 'nqnLogs';

    const fields = [
        { id: 'bigemoji', key: 'BiggerEmoji' },
        { id: 'usepng', key: 'UsePng' },
        { id: 'autogif', key: 'AutoGif' },
        { id: 'insertcomposer', key: 'InsertToComposer' },
        { id: 'debuglog', key: 'DebugLog' },
    ];

    let currentLogText = '暂无日志';

    function formatLogs(logs) {
        if (!Array.isArray(logs) || logs.length === 0) return '暂无日志';
        return logs.map((entry) => {
            if (!entry || typeof entry !== 'object') return String(entry);
            const time = new Date(Number(entry.t) || 0);
            const hh = String(time.getHours()).padStart(2, '0');
            const mm = String(time.getMinutes()).padStart(2, '0');
            const ss = String(time.getSeconds()).padStart(2, '0');
            const { t, type, ...rest } = entry;
            return `${hh}:${mm}:${ss} [${type || 'log'}] ${JSON.stringify(rest)}`;
        }).join('\n');
    }

    function loadLogs() {
        const view = document.getElementById('logView');
        const count = document.getElementById('logCount');
        try {
            chrome.storage.local.get({ [LOG_KEY]: [] }).then((res) => {
                const logs = Array.isArray(res[LOG_KEY]) ? res[LOG_KEY] : [];
                currentLogText = formatLogs(logs);
                if (view) view.textContent = currentLogText;
                if (count) count.textContent = logs.length ? `(${logs.length})` : '';
            }).catch(() => {});
        } catch (_) {
            if (view) view.textContent = '读取日志失败';
        }
    }

    function init() {
        const inputs = fields
            .map((field) => ({ ...field, input: document.getElementById(field.id) }))
            .filter((field) => field.input);

        try {
            chrome.storage.local.get(DEFAULTS).then((result) => {
                for (const { key, input } of inputs) {
                    input.checked = DEFAULT_ON.has(key) ? result[key] !== false : result[key] === true;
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

        // Debug log panel
        loadLogs();

        const copyButton = document.getElementById('copyLogs');
        const refreshButton = document.getElementById('refreshLogs');
        const clearButton = document.getElementById('clearLogs');
        const panel = document.getElementById('logsPanel');

        if (refreshButton) refreshButton.addEventListener('click', loadLogs);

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
