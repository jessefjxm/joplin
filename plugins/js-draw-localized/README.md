# Freehand Drawing（js-draw）绘图工具完整汉化（2026-12-25）

## 问题

用户反馈绘图工具（Joplin 内置默认插件 `io.github.personalizedrefrigerator.js-draw`，Freehand Drawing 4.3.0）的鼠标悬浮提示仍然不是中文；同时插件命令、保存/退出确认界面、插件设置等也有英文。

之前几轮汉化只覆盖了 Joplin 主程序 `app.asar` / 主程序 UI，默认插件在 `resources/build/defaultPlugins/*.jpl` 里自带运行时代码，其界面不经过 `app.asar` 的 `zh_CN` 表，因此漏掉。

## 实际缺漏（按层）

1. **插件宿主 `index.js`**：`localizations` 只有 de/en/fr/es/hr/ro/sk，**没有 zh**。
   - 命令标签 `Insert Drawing` → 编辑菜单和编辑器工具栏按钮的悬浮提示都显示英文；
   - 设置里的分类名硬编码 `Freehand Drawing`；
   - 设置项标签/说明、命令“从自动保存恢复/删除自动保存”、文件筛选器、错误提示等全走英文默认值。
2. **webview 包装层**：`dialog/webview/webview.js` 顶部的 `localizations` 同样没有 zh。
   - 保存/退出确认界面：“Discard unsaved changes?”、“Resume editing”、“Save changes”、“Discard changes”、“All changes saved! Click below to exit.” 等全部英文。
3. **js-draw 核心 zh 表**：只有 162/191 个 key 做了覆盖，其余 29 个直接回退到英文；缺的正好是各工具/子项的悬浮帮助文本（`penDropdown__*HelpText`、`handDropdown__*HelpText`、`eraserDropdown__*HelpText`、`selectionDropdown__*HelpText`、`pageDropdown__*HelpText`、`colorPicker*HelpText`）。
4. 核心 zh 表还有两处错字：
   - `paste: "粘v贴"`（应为“粘贴”）
   - `erasedNoElements: "未v删除任何内容"`（应为“未删除任何内容”）

## 修复

保留原插件版本 4.3.0、插件 ID 和所有逻辑，只改本地化数据：

- 给 `index.js` 增加 `zh` 完整表；额外补 `settingsSectionName` / `notSaved` 两个 key，并把硬编码的 `label: "Freehand Drawing"` 改为 `localization_default.settingsSectionName`，把 `alert("Not saved: " + error)` 改为本地化文案。
- 给 `webview.js` 顶部包装层增加 `zh` 完整表；在 js-draw 自己的 `localization2` 末尾追加 29 条缺失的悬浮帮助文本，并覆盖修正 `paste`、`erasedNoElements` 等词条。
- 新表/追加块用 `/* joplin-plugin-zh-completion v1 */` 标记，便于自检。
- 同步更新：
  - 正式 profile 缓存：`D:\Program\Joplin\JoplinProfile\cache\io.github.personalizedrefrigerator.js-draw\`
  - 默认插件包：`D:\Program\Joplin\resources\build\defaultPlugins\io.github.personalizedrefrigerator.js-draw.jpl`
  - 同名备份目录 `resources\build\build\defaultPlugins\io.github.personalizedrefrigerator.js-draw.jpl`
- `.jpl` 重新打包为与原始格式相同的**未压缩 USTAR tar**（原始 1,217,024 bytes；纯汉化版本 sha256 `b48569956cbec4ab23125453992f7d8b8a3ff304b8586a94c03f709f6314196e`）。之后又合并了退出确认框 UX 补丁，当前默认插件包 sha256 为 `1488a147f712b3afe4eb9c3efcd2cd0bc4c519e55605e4c4c12b1fe0523ac636`，详见 `work/drawing-exit-ux-fix-20261225/README.md`。

翻译数据/脚本在 `work/drawing-l10n-fix-20261224/`：

- `l10n-data.mjs`：全部中文词条；
- `patch-plugin-dir.mjs`：给一个解包后的插件目录（含 `manifest.json`）打汉化补丁，幂等；
- `io.github.personalizedrefrigerator.js-draw.jpl.patched`：已打补丁的默认插件包；
- `plugin-patched2/`、`jpl-build/`：打补丁的展开目录；`plugin-patched/` 为第一次试打补丁的中间产物（host 的默认字符串曾写错，未使用）。

## 验证

测试环境：复制出来的 Joplin 测试程序 `D:\Program\Temp\joplin-selfheal-test-app-20261224`，把其 `resources/build/defaultPlugins` 的 js-draw `.jpl` 替换为补丁包；profile 为 `work/drawing-tool-fix-20261224/test-profile`（缓存先移走后由 Joplin 重新解包）。

- 启动后缓存中出现补丁标记（`index.js` 1 处、`webview.js` 2 处），`node --check` 通过；
- 汉化后插件宿主 `zh` 表覆盖 40/40 key，webview 包装层 38/38 key；js-draw 核心 191 key 缺失 0；
- 应用菜单“编辑”下命令显示 **插入绘图**（之前是 Insert Drawing）；
- 打开绘图对话框：工具栏按钮标签全部为中文（画笔 1/2/3、橡皮擦、选择、文本工具、平移、页面、图片、退出、保存、撤销、重做），`title` 属性无英文；
- 点退出后显示“放弃未保存的更改？”、“继续编辑”、“保存更改”，Joplin 对话框按钮为“放弃更改”，不再出现英文；
- 该测试实例的 app.asar 与正式版只有搜索自愈间隔不同；正式版重启后再次核对缓存与默认插件包。

正式实例：

- 2026-12-25 07:36 正常退出后替换默认插件包（两个 `defaultPlugins` 路径）和 profile 缓存，07:36:57 重启（PID 114196，窗口标题 `Joplin云笔记`，`/ping` 200）；
- 重启后 `cache/plugin-extraction-state.json` 记录 js-draw 大小 `1228800`，说明 Joplin 从补丁 `.jpl` 重新解包；
- 生产 Joplin 日志 07:37:03 `Starting plugin` + `Finished running onStart handler: io.github.personalizedrefrigerator.js-draw` 正常；
- 生产实例“编辑”菜单中可见 **插入绘图**（截图 `production-edit-menu-bottom.png`）；重启后截图 `production-after-l10n.png`。

## 备份与回滚

- 原始 `.jpl`：`backup/io.github.personalizedrefrigerator.js-draw.jpl.original`（sha256 `d5880df15d255f1830b7cfca1f77773513d26417d076b35142502815cfe2c5d4`）
- 原始 profile 插件缓存：`backup/cache-io.github.personalizedrefrigerator.js-draw.original/`
- 回滚：停 Joplin，把原始 `.jpl` 复制回两个 `defaultPlugins` 路径，并把原始缓存目录复制回 `JoplinProfile/cache/io.github.personalizedrefrigerator.js-draw`（或直接删缓存让它重新解包原始 `.jpl`），再重启。

## 升级/重做

Joplin 更新会替换 `resources/build/defaultPlugins` 下的默认插件。更新后：

1. 停 Joplin；
2. 解包当前 `D:\Program\Joplin\resources\build\defaultPlugins\io.github.personalizedrefrigerator.js-draw.jpl` 到临时目录（**未压缩 tar**，用 `tar -xf` 或 Python tarfile）；
3. 运行 `node work/drawing-l10n-fix-20261224/patch-plugin-dir.mjs <临时目录>`，再按原文件列表用 **未压缩 USTAR tar** 打回 `.jpl`（并覆盖 `resources/build/build/defaultPlugins` 同名副本）；
4. 删除/移走旧 profile 缓存或让 Joplin 按 size/time 自动重新解包，重启 Joplin；
5. 跑 `node work/local-mods/check-local-mods.mjs` 确认汉化检查项通过。

注意：如果 Joplin 升级把插件版本也升级了，应以新版本为基底重新打补丁；补丁脚本若找不到预期标记会直接报错，不会静默写坏。

## 已知剩余项（不影响可见界面）

- js-draw 内置的 Coloris 颜色选择器有隐藏的屏幕阅读器 `aria-label`（如 “Color value field”、“Hue slider”等），属于第三方库内部的无障碍标签，未纳入本次可见文案汉化；颜色选择器可见按钮（Clear/Close）默认隐藏。
