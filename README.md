# Not Quite Nitro (Enhanced Chrome Extension)

English | [简体中文](README.zh-CN.md)

## Install (unpacked)

1. Download the latest release zip from [Releases](https://github.com/kcgoofee-jpg/NotQuiteNitro/releases/latest) and unzip it (or clone/download this repository).
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
5. Refresh Discord.

<p align="center">
  <img src="docs/screenshot.png" width="320" alt="Not Quite Nitro popup UI">
</p>

Chrome / Edge (Manifest V3) extension that makes Discord Nitro-locked emojis and stickers usable without Nitro.

This is an enhanced rewrite of [suhasdissa/NotQuiteNitro](https://github.com/suhasdissa/NotQuiteNitro), rebuilt in plain JavaScript (no jQuery, no polling timers) with additional features for Chrome 120+.

## Features

- **Unlock Nitro-locked emoji & stickers in the picker**
  - Locked emojis/stickers are displayed in full colour and remain clickable.
  - Lock icons and the bottom Nitro upsell banner are hidden.
  - Server emoji categories and emoji search results are left intact.
- **Click to copy**
  - Click a custom emoji in the picker to copy its CDN link.
  - `BiggerEmoji` uses `size=48c` instead of `size=48`.
  - `UsePng` swaps `.webp` links to `.png`.
  - `Auto GIF` converts Nitro-locked animated emojis into GIF links (`...gif?size=48c&animated=true`) and plays them in the picker.
  - Locked stickers copy a `size=128` link.
- **Auto Insert**
  - When enabled, clicking a custom emoji inserts the same CDN link directly into the Discord message composer instead of copying it, so you don't have to paste it manually.
  - Each link is separated by a space so multiple selections don't merge into a broken URL.
  - The emoji picker stays open after each click for quick multi-select.
  - Unicode emojis are inserted as normal text.
- **Non-invasive**
  - Pure DOM + clipboard operations.
  - No Discord API calls, no token usage, no automatic message sending.
  - The message "add reaction" popover keeps Discord's native behaviour.
- **Debug Log**
  - Local ring buffer (last 80 low-frequency events) stored in `chrome.storage.local`.
  - View, copy, or clear logs from the popup to diagnose issues.

## Settings (popup)

| Setting | Default | Description |
| --- | --- | --- |
| `BiggerEmoji` | Off | Use `?size=48c` emoji links |
| `Use PNG instead of WEBP` | Off | Prefer PNG over WEBP links |
| `Auto GIF` | On | Convert Nitro-locked animated emojis to GIF links |
| `Auto Insert` | On | Insert the CDN link directly into the message composer; keep picker open |
| `Debug Log` | On | Record local diagnostic events |

Settings sync live to open Discord tabs via `chrome.storage.onChanged`.

## Updating

After changing any extension file, click the **Reload** button on the extension card in `chrome://extensions`, then refresh the Discord tab. Refreshing Discord alone does not reload a changed content script.

The popup subtitle and the `Debug Log` `init` entry show the currently running version.

## Files

- `manifest.json` — Manifest V3 configuration
- `script.js` — content script (DOM styling, clipboard, auto-insert, logging)
- `popup.html` / `popup.js` — settings and debug log UI
- `images/16.png`, `32.png`, `48.png`, `128.png` — extension icon
- `docs/screenshot.png` — popup UI screenshot

## Credits

Based on [NotQuiteNitro](https://github.com/suhasdissa/NotQuiteNitro) by Suhas Dissanayake (MIT License). See `LICENSE`.
