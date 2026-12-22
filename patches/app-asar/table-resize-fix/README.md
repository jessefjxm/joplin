# TinyMCE 表格 resize 修复

关闭富文本编辑器 TinyMCE 隐藏的表格列/行 resize 条，并把 `table` 从 `object_resizing` 中移除。点击表格边界时不再触发 resize 处理，不再把表格写入 `width: 100%` 或百分比列宽，从而避免表格宽高跳变。

## 应用顺序

在已叠加前面全部 app.asar 补丁的 `work/app-3.7.27-trailing-src` 共享树上运行：

```powershell
node work/table-resize-fix/patch-table-resize.mjs
node work/table-resize-fix/build-asar.mjs
```

必须排在 `checklist-clipboard` 之后。脚本中的 `root` / `src` 是原工作区路径，换环境时按需调整。

## 改动点

`main-html.bundle.js` 中 TinyMCE 初始化锚点：

```text
plugins:"link joplinLists searchreplace codesample table"
```

追加：

```text
table_resize_bars:!1,object_resizing:"img,figure.image,video,iframe"
```

- `table_resize_bars=false`：关掉默认的 7px 透明列/行拖拽条；
- `object_resizing`：保留图片、figure.image、video、iframe，移除 `table`；
- 可重复执行，已注入时直接跳过；
- 打包后与当前正式 app.asar 对比文件条目数，无增删（7653/7653）。

## 配套主题 CSS

表格内 checklist 的紧凑行高位于 [`theme/desktop/userstyle.modern.css`](../../../theme/desktop/userstyle.modern.css)：

- 表格内 `ul.joplin-checklist` 上下 margin 归零；
- 表格内 `li` 上下 margin `0.1em`；
- 含 checklist 的 `td` 上下 padding `2px`；
- 含 checklist 的表格 `th` 上下 padding `4px`；
- 只影响富文本中内嵌 checklist 的表格单元格。

正式 profile 的 `userstyle.css` 与 `theme/desktop/userstyle.modern.css` 当前 sha256 均为 `26ece7ee…`。

## 验证与回滚

- 共享树条目 7653/7653 无增删；正式 asar 曾以 `7cf54892…` 安装；
- 点击表格右边界前后 `style` 保持为空，表格宽高不再被改写；
- checklist 仍可点击切换；
- 回滚：停 Joplin，恢复旧 `app.asar` 和旧 `userstyle.css` 后重启；
- 相关记录与备份保留在本机工作区 `work/table-resize-fix/`（构建产物、备份与用户数据不入库）。
