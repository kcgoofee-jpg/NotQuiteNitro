# Not Quite Nitro（增强版 Chrome 扩展）

[English](README.md) | 简体中文

## 安装（未打包扩展）

1. 前往 [Releases](https://github.com/kcgoofee-jpg/NotQuiteNitro/releases/latest) 下载最新版本的 zip 并解压（或直接下载本仓库源码）
2. 打开 `chrome://extensions`
3. 开启右上角 **开发者模式**
4. 点击 **加载已解压的扩展程序**，选择解压后的文件夹（包含 `manifest.json` 的那个目录）
5. 刷新 Discord 页面

<p align="center">
  <img src="docs/screenshot.png" width="320" alt="Not Quite Nitro Popup 界面截图">
</p>

一个 Chrome / Edge（Manifest V3）扩展，让你在没有 Discord Nitro 的情况下使用 Nitro 限定的表情和贴纸。

本项目基于 [suhasdissa/NotQuiteNitro](https://github.com/suhasdissa/NotQuiteNitro) 重写与增强：移除 jQuery 和轮询定时器，使用原生 JavaScript 实现，并适配 Chrome 120+。

## 功能

- **解锁表情选择器中的 Nitro 限定表情/贴纸**
  - 锁定表情/贴纸恢复彩色并可正常点击
  - 隐藏锁图标与底部 Nitro 推广横幅
  - 保留服务器表情分类与表情搜索结果
- **点击复制链接**
  - 点击选择器中的自定义表情，复制对应 CDN 链接
  - `BiggerEmoji`：使用 `size=48c` 而不是 `size=48`
  - `UsePng`：将 `.webp` 链接替换为 `.png`
  - `Auto GIF`：Nitro 限定的动图表情会自动转换为 GIF 链接（`...gif?size=48c&animated=true`），并在选择器中以 GIF 播放
  - 锁定贴纸复制 `size=128` 链接
- **Auto Insert（自动插入）**
  - 开启后，点击自定义表情会把同一 CDN 链接直接插入 Discord 消息输入框，不再需要复制后手动粘贴
  - 链接之间自动加空格，连续多选不会把多个链接粘成一个坏链接
  - 点击后表情选择器保持打开，方便连续多选
  - Unicode 表情按普通字符插入
- **安全、非侵入**
  - 纯 DOM 与剪贴板操作
  - 不调用 Discord API、不使用 token、不自动发送消息
  - 消息上的“添加反应”弹窗保持 Discord 原生行为
- **调试日志（Debug Log）**
  - 在本地 `chrome.storage.local` 中保留最近 80 条低频事件
  - 可在 Popup 中查看、复制、清空日志，便于排查问题

## 设置说明（Popup）

| 设置项 | 默认值 | 说明 |
| --- | --- | --- |
| `BiggerEmoji` | 关闭 | 使用 `?size=48c` 链接 |
| `Use PNG instead of WEBP` | 关闭 | 优先使用 PNG 链接 |
| `Auto GIF` | 开启 | 将 Nitro 限定动图转为 GIF 链接 |
| `Auto Insert` | 开启 | 直接把 CDN 链接插入消息输入框并保持菜单打开 |
| `Debug Log` | 开启 | 记录本地诊断日志 |

设置通过 `chrome.storage.onChanged` 实时同步到已打开的 Discord 页面。

## 更新扩展

修改任何扩展文件后，请先在 `chrome://extensions` 中点击本扩展卡片上的 **重新加载** 按钮，再刷新 Discord 页面。只刷新 Discord 不会重新加载已修改的内容脚本。

Popup 标题下方以及 `Debug Log` 的 `init` 日志会显示当前运行的版本号。

## 文件结构

- `manifest.json` — Manifest V3 配置
- `script.js` — 内容脚本（DOM 样式、剪贴板、自动插入、日志）
- `popup.html` / `popup.js` — 设置与调试日志界面
- `images/16.png`、`32.png`、`48.png`、`128.png` — 扩展图标
- `docs/screenshot.png` — Popup 界面截图

## 致谢

基于 [NotQuiteNitro](https://github.com/suhasdissa/NotQuiteNitro)（作者：Suhas Dissanayake，MIT License）。详见 `LICENSE`。
