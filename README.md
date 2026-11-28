# Everforest Theme for Zotero

为 Zotero 7+（兼容至 Zotero 11）提供 [Everforest](https://github.com/sainnhe/everforest)（Medium Light / Medium Dark）配色主题，自动跟随 Zotero 当前的浅色/深色模式（`prefers-color-scheme`）切换。

本插件通过脚本直接将 CSS 作为 `<style>` 注入到 Zotero 主窗口、阅读器外壳及内嵌的 PDF.js 视图中，**不需要**配置 `userChrome.css` / `userContent.css`，也**不需要**开启 `toolkit.legacyUserProfileCustomizations.stylesheets`。

## 安装与使用

### 1. 安装插件

1. 打开 Zotero → **工具（Tools）** → **插件（Plugins）**
2. 点击右上角齿轮 → **Install Plugin From File…（从文件安装插件…）**
3. 选择本仓库中的 `dist/zotero-everforest-1.1.0.xpi`
4. 安装后立即生效，无需重启 Zotero

> 兼容 Zotero 7.0 及以上版本（`strict_max_version` 为 `11.*`），支持 Linux / macOS / Windows。
>
> 若此前手动配置过 profile 目录下的 `chrome/userChrome.css` 或 `chrome/userContent.css`，建议改名或移除，避免样式重复叠加。

### 2. 配置 PDF 页面底色（配合 Ethereal Style 插件）

本插件负责着色 **Zotero 主界面** 与 **PDF 阅读器外壳（侧栏、工具栏、页面周围画布空白）**，**不会直接修改 PDF 页面本身的内容渲染**。

如需将 PDF 页面底色也统一为 Everforest 风格，请配合 [Ethereal Style（zoterostyle）](https://github.com/MuiseDestiny/zotero-style) 插件使用：

1. **安装并启用 Ethereal Style**，确保其 **PDF 样式（PDFStyles）** 功能处于开启状态。
2. **自动初始化预设**：
   - Ethereal Style 的 PDF 样式配置（`extensions.zotero.zoterostyle.PDFStyles`）不参与 Zotero 同步，换新设备后默认为空。
   - 本插件在启动时若检测到已启用 Ethereal Style、且当前设备**尚未选择任何 PDF 样式**，会自动在保留原有内置预设的基础上追加两条预设：
     - `Everforest 浅`（底色 `#fdf6e3`）
     - `Everforest 深`（深色反色滤镜）
   - 并根据当前 Zotero 的深浅色自动选中对应预设（新打开的 PDF 立即生效，已打开的 PDF 需关闭重开）。
3. **手动切换 PDF 样式**：
   - 如果该设备此前已经选过其他样式（例如 `☀️`），本插件不会覆盖你的选择。
   - 随时可以在 PDF 阅读器顶部工具栏的 **Ethereal Style 样式菜单** 中手动切换为 `Everforest 浅`、`Everforest 深` 或恢复原色 `☀️`。
4. **关闭自动写入预设**：
   - 打开 Zotero 设置 → 高级 → 配置编辑器（`about:config`）
   - 将 `extensions.zotero.everforest.autoPdfStyle` 设为 `false`

## 覆盖范围

| 区域 | 效果说明 |
|---|---|
| 主窗口 | 标题栏（Linux 自绘标题栏）、标签栏、工具栏、侧栏、列表条纹、滚动条、右键菜单与弹出面板 |
| 阅读器外壳 | 缩略图/批注/大纲侧栏、阅读器工具栏、PDF 页面周围的画布空白区（支持分屏视图） |
| PDF 页面底色 | 由 Ethereal Style 插件控制，本插件在未配置设备上自动提供 `Everforest 浅` / `Everforest 深` 预设 |

说明：
- Linux 上标题栏由 Zotero 自绘，可完整着色；Windows / macOS 使用系统原生标题栏，窗口内部区域正常着色。
- 浅色/深色跟随 Zotero 的 `prefers-color-scheme` 设置。

## 自定义配色与重新打包

1. 编辑样式源文件：
   - 主窗口样式：[content/theme.css](content/theme.css)
   - 阅读器样式：[content/reader.css](content/reader.css)
   - 颜色集中定义在文件顶部的 `--evf-*` CSS 变量中（浅色与深色各一组）。
2. 运行构建脚本重新生成内联样式并打包 `.xpi`：
   ```bash
   ./build.sh
   ```
   构建脚本会读取 `content/theme.css` 与 `content/reader.css`，生成 `content/styles.js`，并输出 `dist/zotero-everforest-<version>.xpi`。
3. 在 Zotero 插件管理器中重新安装新生成的 `.xpi` 文件即可生效。

## 目录结构

```text
.
├── manifest.json         插件清单（含版本与兼容性声明）
├── bootstrap.js          生命周期管理：主窗口/阅读器/PDF.js iframe 样式注入与卸载清理、Ethereal Style 预设初始化
├── prefs.js              默认首选项（extensions.zotero.everforest.autoPdfStyle）
├── content/
│   ├── theme.css         主窗口 Everforest 样式（浅色 + 深色）
│   ├── reader.css        阅读器外壳与 PDF 画布背景样式（浅色 + 深色）
│   └── styles.js         由 tools/build.py 自动生成，内联 CSS 供插件加载
├── icons/
│   └── icon.svg          插件图标
├── tools/
│   └── build.py          生成 content/styles.js 并打包 .xpi
├── build.sh              构建入口脚本
└── dist/                 打包输出的 .xpi 文件
```

> 注：`manifest.json` 中的 `update_url` 使用 RFC 2606 保留域名 `example.invalid` 占位，用于满足 Zotero 10 本地安装校验（要求该字段非空），不会产生实际网络请求；如需公开发布，请替换为真实的 `updates.json` 地址。
