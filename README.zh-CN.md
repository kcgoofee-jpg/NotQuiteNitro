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
  - `GIF Size`：单独指定 GIF 链接的 `size` 参数（默认跟随 `BiggerEmoji`）
  - 锁定贴纸复制 `size=128` 链接
- **Auto Insert（自动插入）**
  - 开启后，点击自定义表情或贴纸会把 CDN 链接直接插入 Discord 消息输入框，不再需要复制后手动粘贴
  - 链接之间自动加空格，连续多选不会把多个链接粘成一个坏链接
  - 点击后表情选择器保持打开，方便连续多选
  - `Suppress Embed`：插入链接时用 `<https://...>` 包裹，避免 Discord 生成大图预览
  - Unicode 表情按普通字符插入
- **选择器中的修饰键操作**
  - `Alt + 点击`（自定义表情/贴纸）：临时反向切换 Auto Insert ↔ 复制
  - `Shift + 点击`：复制 Discord Markdown/短代码（`<:name:id>`、`<a:name:id>`，特殊名字用 `:name:`）
  - `⌘/Ctrl + 点击`：直接下载表情/贴纸文件到本地
- **安全、非侵入**
  - 纯 DOM 与剪贴板操作
  - 不调用 Discord API、不使用 token、不自动发送消息
  - 消息上的“添加反应”弹窗保持 Discord 原生行为
- **Popup 与调试日志**
  - 一键恢复默认设置
  - 实时链接预览：直接显示当前 BiggerEmoji / UsePng / Auto GIF / GIF Size 设置会生成的实际静态/GIF 链接；无关选项（GIF Size、Suppress Embed）会自动置灰禁用
  - 在本地 `chrome.storage.local` 中保留最近 80 条低频事件
  - 日志按类型着色并支持筛选（插入/下载、复制、错误、其他），可查看、复制、清空
  - 内置更新检查：对比 GitHub 最新 Release，有新版本时在 Popup 顶部显示更新横幅；右上角 GitHub 图标可一键打开仓库
  - Popup 标题下方显示当前运行版本与更新状态

## 设置说明（Popup）

| 设置项 | 默认值 | 说明 |
| --- | --- | --- |
| `BiggerEmoji` | 关闭 | 使用 `?size=48c` 链接 |
| `Use PNG instead of WEBP` | 关闭 | 优先使用 PNG 链接 |
| `Auto GIF` | 开启 | 将 Nitro 限定动图转为 GIF 链接 |
| `GIF Size` | 自动 | 覆盖 GIF 链接的 `size`：跟随 BiggerEmoji / 32 / 48 / 64 / 128 |
| `Auto Insert` | 开启 | 直接把 CDN 链接插入消息输入框并保持菜单打开 |
| `Suppress Embed` | 关闭 | 插入链接时用尖括号包裹，抑制 Discord 大图预览 |
| `Debug Log` | 开启 | 记录本地诊断日志 |

设置通过 `chrome.storage.onChanged` 实时同步到已打开的 Discord 页面。

## 更新扩展

修改任何扩展文件后，请先在 `chrome://extensions` 中点击本扩展卡片上的 **重新加载** 按钮，再刷新 Discord 页面。只刷新 Discord 不会重新加载已修改的内容脚本。

Popup 标题下方以及 `Debug Log` 的 `init` 日志会显示当前运行的版本号。

## 开发与测试

```bash
node --check script.js
node --check popup.js
node test/check.mjs
```

- `test/fixture.html` 是本地 Discord DOM fixture，包含 21 项断言；在允许文件访问的 Chrome 中打开即可验证复制/解锁/CSS 行为。
- GitHub Actions 工作流（`Check`）会在每次 push 时运行语法检查与 `test/check.mjs`。

## 文件结构

- `manifest.json` — Manifest V3 配置
- `script.js` — 内容脚本（DOM 样式、剪贴板、自动插入、修饰键操作、下载、日志）
- `popup.html` / `popup.js` — 设置、快捷键说明、恢复默认与调试日志界面
- `images/16.png`、`32.png`、`48.png`、`128.png` — 扩展图标
- `docs/screenshot.png` — Popup 界面截图
- `test/` — fixture 与静态检查

## 致谢

基于 [NotQuiteNitro](https://github.com/suhasdissa/NotQuiteNitro)（作者：Suhas Dissanayake，MIT License）。详见 `LICENSE`。
