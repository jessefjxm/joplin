# Freehand Drawing 退出确认框过大 / 空白画布点击退出也提示「放弃更改」修复（2026-12-25）

## 问题

在 Freehand Drawing（js-draw 4.3.0）里点击「退出」时：

- 确认框铺满几乎整个窗口（90vw × 80vh 的白色大卡片），只有一行“放弃未保存的更改？”和右下角按钮，看起来毫无意义；
- 只是打开空白新画布、什么都没画，点击「退出」也会问“放弃未保存的更改？”；
- 保存过的/没有改动的画布退出也会弹同一个大空白页。

用户截图见原消息（1920×1048 的 90vw/80vh 白色大卡片）。

## 根因

1. **大卡片来自 Joplin 对话框尺寸，而不是 js-draw 绘制内容**：
   - 插件 `index.js` 中 `DrawingDialog.initializeDialog()` 调用 `dialogs.setFitToContent(handle, false)`，按 Joplin API 规定此时对话框为 `90vw × 80vh`；
   - 编辑时插件加载的 `dialogFullscreen.css` 用选择器 `.user-webview-dialog:not(:has(* > button)) iframe[id*='jsDrawDialog'] { position:absolute; width:100vw; height:100vh; }` 让绘图 iframe 全屏；
   - 点「退出」后 host 给 Joplin 对话框加了底部按钮（`setDialogButtons`），`:not(:has(* > button))` 不再匹配，iframe 退回普通尺寸，而 Joplin 对话框根仍保持 `--content-width:90vw; --content-height:90vh`，于是变成几乎全屏的白色确认页。
2. **“放弃未保存的更改”对空白新画布也出现**：js-draw 的 `setupToolbar` 里 `let isSaveUpToDate = false`，新画布尚未保存过，所以永远认为有未保存更改，即使一笔都没画。

## 修复

### 1) 紧凑的退出/保存确认框（profile CSS）

在 `userchrome.css` 追加：

```css
/* Freehand Drawing exit/save confirmation must not fill 90vw x 80vh.
   When js-draw's close/save screen adds a Joplin dialog button, use a compact
   centered card instead. Editing (no buttons) remains fullscreen. */
.user-webview-dialog:has(iframe[id*='jsDrawDialog']):has(* > button) {
  --content-width: min(560px, calc(100vw - 96px)) !important;
  --content-height: 220px !important;
}
```

- 编辑时（无底部按钮）仍由插件 `dialogFullscreen.css` 全屏，不受影响；
- 只有出现 Joplin 底部按钮（js-draw 的 close/save screen）时生效：实测对话框可见卡片约 602×258（iframe 560×174），居中显示，不再铺满屏幕；
- 已写入正式 `D:\Program\Joplin\JoplinProfile\userchrome.css` 和源文件 `modern-card-ui-2026-12-21/desktop/userchrome.css`、`variants/userchrome.flat-v9.css`。

### 2) 空白/已保存画布退出直接关闭 + 正确未保存判断（插件 webview.js）

`work/drawing-l10n-fix-20261224/patch-exit-ux.mjs` 对 js-draw 的 `dialog/webview/webview.js` 打两处补丁：

- `let isSaveUpToDate = false;` → `let isSaveUpToDate = true;`：新画布初始视为“无更改”，保存按钮在画一笔之前保持禁用；落笔触发 `UndoRedoStackUpdated` 后才变成未保存；
- `onExit` 回调：
  - 若 `editorControl.hasUnsavedChanges()` 为 false，则先发 `showCloseButton`（带 `isSaved: true`）让 host 设置 Joplin 底部“关闭”按钮，然后在同源 iframe 里通过 `window.frameElement.closest('dialog.user-webview-dialog')` 找到 `.user-dialog-button-bar button` 并点击，直接关闭对话框；
  - 找不到 DOM / 跨域隔离时自动回退到原 `showCloseScreen`；
  - 有未保存更改时仍显示紧凑确认卡片，内容“放弃未保存的更改？”、按钮“继续编辑 / 保存更改 / 放弃更改”。

标记：`/* joplin-plugin-exit-ux v1 */`、`/* joplin-plugin-exit-ux direct v1 */`。

### 3) 插件包与部署

- 用原始 `.jpl` + `patch-plugin-dir.mjs`（完整汉化）+ `patch-exit-ux.mjs` 重新构造默认插件包；
- 当前 `io.github.personalizedrefrigerator.js-draw.jpl` sha256 `1488a147f712b3afe4eb9c3efcd2cd0bc4c519e55605e4c4c12b1fe0523ac636`（1,228,800 bytes，未压缩 USTAR tar）；
- 已替换正式 `resources/build/defaultPlugins` 和 `resources/build/build/defaultPlugins` 下同名 `.jpl`，并同步 profile 缓存 `cache/io.github.personalizedrefrigerator.js-draw/`；
- 备份：`work/drawing-l10n-fix-20261224/backup/userchrome.before-exit-compact-20261225.css`、`userchrome.source.before-exit-compact-20261225.css`、`io.github.personalizedrefrigerator.js-draw.jpl.after-l10n-before-ux`、`io.github.personalizedrefrigerator.js-draw.jpl.original`。

## 验证（隔离实例，真实 / CDP 鼠标事件）

测试环境：`D:\Program\Temp\joplin-selfheal-test-app-20261224`（`defaultPlugins` 已换成新 `.jpl`）+ `work/drawing-tool-fix-20261224/test-profile`（已有同样的 userchrome.css 规则），`--remote-debugging-port=9225`。

1. 打开新画布：保存按钮 `disabled`；点击「退出」→ **对话框直接在 1.2s 内消失**（`document.querySelectorAll('.user-webview-dialog').length === 0`），不再出现空白大确认框。
2. 用 CDP `Input.dispatchMouseEvent` 在画布画一笔 → 保存按钮变为可用；点击「退出」→ 出现紧凑确认卡片：
   - `.content` 矩形 `x=451, y=271, width=602, height=258`（1920 窗口中居中）；
   - 文案“放弃未保存的更改？”，按钮“继续编辑 / 保存更改”，Joplin 底部按钮“放弃更改”；
3. 点击“继续编辑”→ 点击“保存”→ 保存按钮重新禁用且无 close screen；再次点击“退出”→ 对话框直接消失（没有二次确认）。
4. 生产实例 07:57 重启后：`/ping` 200；日志 07:57:27 启动 js-draw、07:57:28 完成；缓存中 `joplin-plugin-exit-ux direct v1` 存在；`plugin-extraction-state.json` 记录新 `.jpl` 大小 `1228800` / timestamp `1798156485942`；userchrome.css 中紧凑规则在重启时加载。

## 回滚

停 Joplin 后：

- 把 `backup/userchrome.before-exit-compact-20261225.css` 复制回 `JoplinProfile/userchrome.css`（或删掉紧凑规则段落）；
- 把 `backup/io.github.personalizedrefrigerator.js-draw.jpl.after-l10n-before-ux` 或 `.jpl.original` 复制回两个 `defaultPlugins` 路径，并把原始缓存目录 `backup/cache-io.github.personalizedrefrigerator.js-draw.original/` 复制回 `JoplinProfile/cache/io.github.personalizedrefrigerator.js-draw`；
- 重启 Joplin。

## 注意

- 这是 js-draw 4.3.0 的本地补丁；Joplin 升级会替换默认插件和 profile 缓存，需要按 `work/drawing-l10n-fix-20261224/README.md` 与本文重打；
- 详细汉化修复见 `work/drawing-l10n-fix-20261224/README.md`；
- 更新时如果 `userchrome.css` 被主题重装覆盖，使用 `modern-card-ui-2026-12-21/desktop/apply.ps1` 会从源文件恢复本条规则。
