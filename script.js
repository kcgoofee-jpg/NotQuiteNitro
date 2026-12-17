(() => {
  'use strict';

  // Prevent duplicate initialization if the content script is ever injected twice.
  if (window.__notQuiteNitroInstalled) return;
  window.__notQuiteNitroInstalled = true;

  /* ============================== Settings ============================== */

  const DEFAULTS = Object.freeze({
    BiggerEmoji: false,
    UsePng: false,
    AutoGif: true,
    InsertToComposer: true,
    SuppressEmbed: false,
    GifSize: 'auto',
    DebugLog: true,
  });

  const GIF_SIZES = new Set(['auto', '32', '48', '64', '128']);
  const settings = { ...DEFAULTS };

  /* ============================ Local logging =========================== */

  // Keep a tiny ring buffer in chrome.storage.local (never sent anywhere).
  // Only low-frequency events are logged (init / click / settings / errors);
  // nothing is logged during scrolling, so this adds no scroll overhead.
  const LOG_KEY = 'nqnLogs';
  const LOG_LIMIT = 80;
  const LOG_FLUSH_DELAY = 200;
  let logQueue = [];
  let logFlushScheduled = false;
  let logFlushing = false;

  function getVersion() {
    try {
      return chrome.runtime.getManifest().version;
    } catch (_) {
      return 'unknown';
    }
  }

  function flushLogs() {
    if (logFlushing || logQueue.length === 0) return;
    logFlushing = true;
    const batch = logQueue;
    logQueue = [];
    try {
      chrome.storage.local.get({ [LOG_KEY]: [] }).then((res) => {
        const existing = Array.isArray(res?.[LOG_KEY]) ? res[LOG_KEY] : [];
        const merged = existing.concat(batch).slice(-LOG_LIMIT);
        return chrome.storage.local.set({ [LOG_KEY]: merged });
      }).catch(() => {}).finally(() => {
        logFlushing = false;
        if (logQueue.length > 0) scheduleLogFlush();
      });
    } catch (_) {
      logFlushing = false;
    }
  }

  function scheduleLogFlush() {
    if (logFlushScheduled || logFlushing) return;
    logFlushScheduled = true;
    setTimeout(() => {
      logFlushScheduled = false;
      flushLogs();
    }, LOG_FLUSH_DELAY);
  }

  function logEvent(type, detail) {
    if (!settings.DebugLog) return;
    try {
      const entry = { t: Date.now(), type, ...detail };
      logQueue.push(entry);
      if (logQueue.length > LOG_LIMIT) {
        logQueue.splice(0, logQueue.length - LOG_LIMIT);
      }
      scheduleLogFlush();
    } catch (_) {}
  }

  function applySetting(key, value) {
    if (key === 'GifSize') {
      settings.GifSize = GIF_SIZES.has(value) ? value : 'auto';
    } else if (key === 'AutoGif' || key === 'InsertToComposer' || key === 'DebugLog') {
      settings[key] = value !== false;
    } else if (key in settings) {
      settings[key] = value === true;
    }
  }

  function loadSettings() {
    try {
      chrome.storage.local.get(DEFAULTS).then((result) => {
        for (const key of Object.keys(DEFAULTS)) applySetting(key, result?.[key]);
        logEvent('init', {
          version: getVersion(),
          path: location.pathname,
          settings: { ...settings },
        });
      }).catch(() => {});
    } catch (_) {}
  }

  loadSettings();

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const changed = {};
      for (const key of Object.keys(DEFAULTS)) {
        const change = changes[key];
        if (change) {
          applySetting(key, change.newValue);
          changed[key] = settings[key];
        }
      }
      if (Object.keys(changed).length > 0) logEvent('settings', { changed });
    });
  } catch (_) {}

  /* ================================ Styles ============================== */

  // Keep this stylesheet deliberately small: Discord's picker renders
  // thousands of nodes and re-renders rows while scrolling, so avoid long
  // selector lists and descendant attribute selectors here.
  //
  // Note: never hide [class*="categorySectionNitroDivider_"] — Discord puts
  // that class on the actual locked category section (which would blank out
  // server categories and search results).
  const CSS_TEXT = `
    /* Make locked emojis look normal and clickable */
    button[data-type="emoji"] {
      cursor: pointer !important;
    }
    button[data-type="emoji"] img,
    [data-type="sticker"] img,
    [class*="stickerLocked"],
    [class*="stickerNodeDimmed"] {
      filter: none !important;
      opacity: 1 !important;
      pointer-events: auto !important;
    }

    /* Hide lock badges in the picker */
    [class*="emojiLockIconContainer"],
    [class*="lockIconContainer_"] {
      display: none !important;
    }

    /* Hide Nitro upsell banner/dividers inside the picker only */
    [class*="upsellContainerFloating"],
    [class*="upsellContainer_6c9R7U"],
    [class*="floatingUpsell_"],
    [class*="floatingUpsellSlot_"],
    [class*="premiumUpsell_"] {
      display: none !important;
    }
  `;

  function injectStyles() {
    if (document.getElementById('nqn-style')) return;
    const style = document.createElement('style');
    style.id = 'nqn-style';
    style.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(style);
  }

  injectStyles();
  if (!document.head) {
    document.addEventListener('DOMContentLoaded', injectStyles, { once: true });
  }

  /* ============================== Clipboard ============================= */

  function legacyCopy(text) {
    try {
      const parent = document.body || document.documentElement;
      if (!parent) return false;

      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;';
      parent.appendChild(area);

      const selection = document.getSelection();
      const previousRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

      area.select();
      area.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      area.remove();

      if (previousRange && selection) {
        selection.removeAllRanges();
        selection.addRange(previousRange);
      }
      return ok;
    } catch (_) {
      return false;
    }
  }

  // Must be called synchronously from within the click handler so Chrome
  // still treats it as a user gesture. Returns a Promise<boolean> for
  // failure feedback/logging while still invoking writeText synchronously.
  function copyToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        const result = navigator.clipboard.writeText(text);
        if (result && typeof result.then === 'function') {
          return result.then(() => true).catch(() => legacyCopy(text));
        }
        return Promise.resolve(true);
      }
    } catch (_) {}
    return Promise.resolve(legacyCopy(text));
  }

  /* ================================ Toast =============================== */

  const showToast = (() => {
    let host = null;
    let box = null;
    let timer = 0;

    function ensure() {
      if (host && host.isConnected && box) return;
      host = document.createElement('div');
      host.id = 'nqn-toast-host';
      host.style.cssText = [
        'all: initial',
        'position: fixed',
        'left: 0',
        'right: 0',
        'bottom: 96px',
        'display: flex',
        'justify-content: center',
        'align-items: center',
        'pointer-events: none',
        'z-index: 2147483647',
      ].join(';');

      const root = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : host;
      const style = document.createElement('style');
      style.textContent = `
        .toast {
          pointer-events: none;
          user-select: none;
          font: 500 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
          color: #fff;
          background: rgba(24, 25, 28, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 10px;
          padding: 8px 14px;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
          opacity: 0;
          transform: translateY(8px);
          transition: opacity 0.16s ease, transform 0.16s ease;
          white-space: nowrap;
        }
        .toast.show {
          opacity: 1;
          transform: translateY(0);
        }
        .toast.gif {
          border-color: rgba(235, 69, 158, 0.65);
        }
        .toast.error {
          border-color: rgba(248, 113, 113, 0.85);
          color: #fecaca;
        }
      `;
      box = document.createElement('div');
      box.className = 'toast';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      root.append(style, box);
      (document.body || document.documentElement).appendChild(host);
    }

    return function toast(message, variant) {
      try {
        ensure();
        const tone = variant === 'error' ? 'error' : (variant === 'gif' || variant === true ? 'gif' : '');
        box.textContent = message;
        box.className = tone ? `toast ${tone} show` : 'toast show';
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (box) box.className = tone ? `toast ${tone}` : 'toast';
        }, 1500);
      } catch (_) {}
    };
  })();

  /* ============================ URL helpers ============================= */

  function getEmojiBase(img, id) {
    // Once we swap an image to GIF for playback, keep remembering the
    // original URL so later copies (or Auto GIF turned off) still use the
    // normal webp/png source.
    const raw = img.getAttribute('data-nqn-original-src') || img.getAttribute('src') || img.currentSrc || '';
    const base = raw.split(/[?#]/)[0];
    if (/\/emojis\/\d+\.[a-z0-9]+$/i.test(base)) return base;
    return `https://cdn.discordapp.com/emojis/${id}.webp`;
  }

  function getSize() {
    return settings.BiggerEmoji ? '48c' : '48';
  }

  function getGifSize() {
    return settings.GifSize === 'auto' ? getSize() : settings.GifSize;
  }

  function buildGifUrl(base) {
    const gifBase = base.replace(/\.[a-z0-9]+$/i, '.gif');
    return `${gifBase}?size=${getGifSize()}&animated=true`;
  }

  function buildStaticEmojiUrl(base) {
    let url = `${base}?size=${getSize()}`;
    if (settings.UsePng) url = url.replace(/\.webp\?/i, '.png?');
    return url;
  }

  function buildStickerUrl(base) {
    return `${base}?size=128`;
  }

  /* ============================ DOM detection =========================== */

  function isLockedEmoji(button, img) {
    // Locked guild sections (old and current picker markup).
    if (button.closest('[class*="NitroLocked"]')) return true;
    // Search results / favorites / recents show a lock badge on the button.
    if (button.querySelector('[class*="emojiLockIconContainer"]')) return true;
    // Some picker variants mark the image itself as locked.
    if (img && typeof img.className === 'string' && /lockedEmoji/.test(img.className)) return true;
    return false;
  }

  function isAnimatedEmoji(button, img) {
    if (button.getAttribute('data-animated') === 'true') return true;
    const src = img.getAttribute('src') || img.currentSrc || '';
    return /\.gif(?:[?#]|$)/i.test(src) || /[?&]animated=true(?:&|$)/i.test(src);
  }

  function isLockedSticker(el) {
    if (el.closest('[class*="NitroLocked"]')) return true;
    if (typeof el.matches === 'function' && el.matches('[class*="stickerLocked"]')) return true;
    if (el.closest('[class*="stickerLocked"]')) return true;
    if (el.querySelector('[class*="stickerLocked"], [class*="lockIconContainer"]')) return true;
    return false;
  }

  // The composer emoji picker lives inside the expression picker position
  // layer. The message "add reaction" popover does not, and must keep its
  // normal Discord click behavior (adding a reaction).
  function isComposerPickerButton(button) {
    return !!button.closest('[class*="expressionPickerPositionLayer"]');
  }

  function findComposerEditor() {
    const editors = document.querySelectorAll('div[role="textbox"][data-slate-editor="true"]');
    let fallback = null;
    for (const el of editors) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (el.closest('[class*="channelTextArea"]')) return el;
      if (!fallback && !el.closest('[class*="expressionPickerPositionLayer"]')) fallback = el;
    }
    return fallback;
  }

  function getUnicodeCharacter(button) {
    // Custom emoji buttons have data-id; Unicode sprite buttons carry the
    // actual character in data-surrogates.
    return button.getAttribute('data-surrogates') || '';
  }

  // Insert plain text (a CDN link or a Unicode character) into Discord's Slate
  // composer without sending the message, by dispatching beforeinput so
  // Discord's own editor applies the change.
  function insertIntoComposer(text, isLink) {
    const editor = findComposerEditor();
    if (!editor) return false;
    try {
      const selection = document.getSelection();
      if (!selection) return false;

      let range = null;
      if (selection.rangeCount > 0) {
        const current = selection.getRangeAt(0);
        if (editor.contains(current.startContainer)) range = current;
      }
      if (!range) {
        range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      }

      let payload = text;
      if (isLink) {
        // Put a space between an existing text/url and the new link, and the
        // caller already appends a trailing space so consecutive links do
        // not merge into one broken URL.
        const beforeRange = document.createRange();
        beforeRange.selectNodeContents(editor);
        beforeRange.setEnd(range.startContainer, range.startOffset);
        const before = beforeRange.toString();
        const hasText = before.replace(/[\s\u200B\uFEFF]/g, '') !== '';
        const endsWithGap = /[\s\u200B\uFEFF]$/.test(before);
        if (hasText && !endsWithGap) payload = ` ${payload}`;
      }

      const event = new InputEvent('beforeinput', {
        inputType: 'insertText',
        data: payload,
        bubbles: true,
        cancelable: true,
      });
      const notHandled = editor.dispatchEvent(event);
      if (notHandled) {
        try {
          return document.execCommand('insertText', false, payload);
        } catch (_) {
          return false;
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function buildEmojiMarkdown(button) {
    const id = button.getAttribute('data-id');
    if (!id || !/^\d+$/.test(id)) return '';
    const name = button.getAttribute('data-name') || '';
    if (!name) return '';
    const img = button.querySelector('img');
    const animated = button.getAttribute('data-animated') === 'true'
      || (!!img && isAnimatedEmoji(button, img));
    // Discord markdown only parses \w names; use shortcode for names with
    // other characters such as "~".
    if (/^[A-Za-z0-9_]+$/.test(name)) {
      return `${animated ? '<a:' : '<:'}${name}:${id}>`;
    }
    return `:${name}:`;
  }

  function buildDownloadFilename(name, id, url) {
    const clean = (url || '').split(/[?#]/)[0];
    const match = clean.match(/\.([a-z0-9]+)$/i);
    const ext = match && match[1] ? match[1].toLowerCase() : 'png';
    const safe = String(name || 'emoji').replace(/[^\w.-]+/g, '_').slice(0, 60) || 'emoji';
    return `${safe}_${id || 'file'}.${ext}`;
  }

  function startDownload(url, filename) {
    if (!url) return;
    showToast('正在下载…', null);
    fetch(url).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    }).then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      showToast('已开始下载', 'gif');
    }).catch((err) => {
      logEvent('error', { where: 'download', message: String((err && err.message) || err), url });
      showToast('下载失败', 'error');
    });
  }

  function watchCopyResult(promise, meta) {
    if (!promise || typeof promise.then !== 'function') return;
    const fail = () => {
      logEvent('error', { where: 'copy', ...meta });
      showToast('复制失败，请重试', 'error');
    };
    promise.then((ok) => { if (!ok) fail(); }).catch(fail);
  }

  /* ============================== Handlers ============================== */

  function playGif(img, url) {
    try {
      if (img.getAttribute('src') !== url) {
        if (!img.hasAttribute('data-nqn-original-src')) {
          const original = img.getAttribute('src');
          if (original) img.setAttribute('data-nqn-original-src', original);
        }
        img.setAttribute('data-nqn-gif', 'true');
        img.src = url;
      }
    } catch (_) {}
  }

  function handleEmojiClick(event, button) {
    const id = button.getAttribute('data-id');
    const isCustom = !!(id && /^\d+$/.test(id));
    const img = button.querySelector('img');
    const inComposerPicker = isComposerPickerButton(button);
    const alt = event.altKey;
    const shift = event.shiftKey;
    const mod = event.metaKey || event.ctrlKey;

    if (inComposerPicker) {
      const locked = isCustom && img ? isLockedEmoji(button, img) : false;
      const animated = isCustom && img ? isAnimatedEmoji(button, img) : false;
      const useGif = !!(locked && animated && settings.AutoGif);
      const base = isCustom && img ? getEmojiBase(img, id) : '';
      const url = isCustom && img ? (useGif ? buildGifUrl(base) : buildStaticEmojiUrl(base)) : '';
      const name = button.getAttribute('data-name') || '';
      const meta = {
        picker: 'composer',
        name,
        id: isCustom ? id : null,
        locked,
        animated,
        useGif,
      };

      // Shift+click: copy Discord markdown/shortcode for pasting into a chat.
      if (shift && isCustom) {
        event.preventDefault();
        event.stopPropagation();
        const markdown = buildEmojiMarkdown(button);
        if (!markdown) return;
        logEvent('emoji', { ...meta, action: 'copy-markdown', markdown });
        watchCopyResult(copyToClipboard(markdown), { picker: 'composer', name, id, action: 'copy-markdown' });
        showToast('已复制 Markdown', false);
        return;
      }

      // Cmd/Ctrl+click: download the image/GIF file.
      if (mod && isCustom && img && url) {
        event.preventDefault();
        event.stopPropagation();
        const filename = buildDownloadFilename(name, id, url);
        logEvent('emoji', { ...meta, action: 'download', url, filename });
        startDownload(url, filename);
        return;
      }

      // Alt+click inverts Auto Insert / Copy for custom emojis.
      const wantInsert = isCustom
        ? (alt ? !settings.InsertToComposer : settings.InsertToComposer)
        : settings.InsertToComposer;

      // Copy mode: Unicode emojis have no link to copy; let Discord insert
      // them natively (and close the picker) like before.
      if (!isCustom && !wantInsert) return;

      // Stop Discord's React handler so the picker does not close after each
      // click; this lets the user insert/copy several emojis in a row.
      event.preventDefault();
      event.stopPropagation();

      // Auto Insert: put the SAME link that would have been copied into the
      // composer as text (a Nitro-locked emoji node cannot be sent by a
      // non-Nitro account — Discord rejects it). Unicode emojis have no link,
      // so they are inserted as their actual character instead.
      let insertFailed = false;
      if (wantInsert) {
        let payload = '';
        if (isCustom) {
          if (url) payload = settings.SuppressEmbed ? `<${url}> ` : `${url} `;
        } else {
          payload = getUnicodeCharacter(button);
        }
        if (payload && insertIntoComposer(payload, isCustom)) {
          logEvent('emoji', {
            ...meta,
            action: isCustom ? 'insert-url' : 'insert',
            url: url || undefined,
            alt: alt && isCustom ? true : undefined,
            suppressEmbed: isCustom && settings.SuppressEmbed ? true : undefined,
          });
          showToast(isCustom ? '已添加链接到输入框' : '已添加到输入框', useGif);
          return;
        }
        insertFailed = true;
      }

      if (isCustom && img) {
        const action = insertFailed ? 'copy-fallback' : 'copy';
        logEvent('emoji', { ...meta, action, url, alt: alt && !wantInsert ? true : undefined });
        watchCopyResult(copyToClipboard(url), { picker: 'composer', name, id, action });
        if (useGif) playGif(img, url);
        showToast(useGif ? '已复制 GIF 链接' : '已复制表情链接', useGif);
      } else {
        logEvent('emoji', { ...meta, action: insertFailed ? 'insert-failed' : 'skip' });
      }
      return;
    }

    // Outside the composer picker (e.g. message reaction popover) keep the
    // original behavior for custom emojis: copy the link, and stop Discord's
    // click handler only for Nitro-locked ones.
    if (!isCustom || !img) return;

    const locked = isLockedEmoji(button, img);
    const animated = isAnimatedEmoji(button, img);
    const useGif = locked && animated && settings.AutoGif;

    if (locked) {
      event.preventDefault();
      event.stopPropagation();
    }

    const base = getEmojiBase(img, id);
    const url = useGif ? buildGifUrl(base) : buildStaticEmojiUrl(base);
    const name = button.getAttribute('data-name') || '';
    const action = locked ? 'copy' : 'copy-pass';

    logEvent('emoji', { picker: 'reaction', name, id, locked, animated, useGif, action, url });
    watchCopyResult(copyToClipboard(url), { picker: 'reaction', name, id, action });
    if (useGif) playGif(img, url);

    if (locked) showToast(useGif ? '已复制 GIF 链接' : '已复制表情链接', useGif);
  }

  function handleStickerClick(event, stickerEl) {
    const id = stickerEl.getAttribute('data-id');
    if (!id) return;

    const locked = isLockedSticker(stickerEl);
    const img = typeof stickerEl.matches === 'function' && stickerEl.matches('img[class*="stickerAsset"], img[src*="/stickers/"]')
      ? stickerEl
      : stickerEl.querySelector('img[class*="stickerAsset"], img[src*="/stickers/"]');
    const raw = img ? (img.getAttribute('src') || img.currentSrc || '') : '';
    const base = raw.split(/[?#]/)[0];
    const valid = /\/stickers\/\d+\.[a-z0-9]+$/i.test(base);
    const url = valid ? buildStickerUrl(base) : '';
    const name = stickerEl.getAttribute('data-name') || 'sticker';
    const inComposerPicker = isComposerPickerButton(stickerEl);
    const alt = event.altKey;
    const shift = event.shiftKey;
    const mod = event.metaKey || event.ctrlKey;

    if (inComposerPicker && url) {
      if (shift) {
        event.preventDefault();
        event.stopPropagation();
        logEvent('sticker', { picker: 'composer', name, id, locked, action: 'copy', url });
        watchCopyResult(copyToClipboard(url), { picker: 'composer', name, id, action: 'copy' });
        showToast('已复制贴纸链接', false);
        return;
      }
      if (mod) {
        event.preventDefault();
        event.stopPropagation();
        const filename = buildDownloadFilename(name, id, url);
        logEvent('sticker', { picker: 'composer', name, id, locked, action: 'download', url, filename });
        startDownload(url, filename);
        return;
      }

      const wantInsert = alt ? !settings.InsertToComposer : settings.InsertToComposer;
      if (wantInsert) {
        event.preventDefault();
        event.stopPropagation();
        const payload = settings.SuppressEmbed ? `<${url}> ` : `${url} `;
        if (insertIntoComposer(payload, true)) {
          logEvent('sticker', {
            picker: 'composer',
            name,
            id,
            locked,
            action: 'insert-url',
            url,
            alt: alt ? true : undefined,
            suppressEmbed: settings.SuppressEmbed ? true : undefined,
          });
          showToast('已添加链接到输入框', false);
          return;
        }
        logEvent('sticker', { picker: 'composer', name, id, locked, action: 'copy-fallback', url });
        watchCopyResult(copyToClipboard(url), { picker: 'composer', name, id, action: 'copy-fallback' });
        showToast('已复制贴纸链接', false);
        return;
      }

      if (locked) {
        event.preventDefault();
        event.stopPropagation();
        logEvent('sticker', { picker: 'composer', name, id, locked, action: 'copy', url });
        watchCopyResult(copyToClipboard(url), { picker: 'composer', name, id, action: 'copy' });
        showToast('已复制贴纸链接', false);
        return;
      }

      // Unlocked sticker in copy mode: copy and let Discord insert natively.
      const action = 'copy-pass';
      logEvent('sticker', { picker: 'composer', name, id, locked, action, url });
      watchCopyResult(copyToClipboard(url), { picker: 'composer', name, id, action });
      return;
    }

    // Locked stickers outside the composer picker: keep the upsell from opening.
    if (locked) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!url) return;

    const action = locked ? 'copy' : 'copy-pass';
    logEvent('sticker', { name, id, locked, action, url });
    watchCopyResult(copyToClipboard(url), { name, id, action });
    if (locked) showToast('已复制贴纸链接', false);
  }

  function handleClick(event) {
    try {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('#nqn-toast-host')) return;

      const emojiButton = target.closest('button[data-type="emoji"]');
      if (emojiButton) {
        handleEmojiClick(event, emojiButton);
        return;
      }

      const stickerEl = target.closest('[data-type="sticker"]');
      if (stickerEl) handleStickerClick(event, stickerEl);
    } catch (err) {
      logEvent('error', { where: 'click', message: String((err && err.message) || err) });
    }
  }

  // Capture phase on document runs before Discord's React root listeners,
  // letting us control composer-picker clicks before Discord closes the menu.
  document.addEventListener('click', handleClick, true);
})();
