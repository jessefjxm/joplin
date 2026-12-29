# 日记表格：紧凑行高 + 点击边界不再自动改宽高（2026-12-23 07:53）

## 用户反馈

1. 同一格两个 checklist 时第二个莫名缩进。
2. 格子里文字上下 margin 太高，想缩小省空间。
3. 点击表格边界线会立刻触发“调整高度”，表格自动变成更宽、更浪费空间的尺寸。

## 排查与修复

### 1) 第二个检查项缩进

根因：`2026.12.22` 的表格本来是 HTML 表格，上一轮转换时被分两次处理：第二次转换把 `☐` 项插进了已存在
`<li>` 的内部，变成嵌套 `<ul class="joplin-checklist">`，所以第二项按嵌套层级缩进。
其余 300 篇 Markdown 表格和模板是平铺的 `<li>`，没有这个问题。

处理：`work/diary-checklists/fix-nested-checklists.py` 把 12.22 的 4 个嵌套单元格拍平成同级 `<li>`，
保留已勾状态（`class="checked"`）、链接和 `<br>`。正式库 12.22 4839 → 4551 字符，
嵌套检查为 0；测试实例里两行缩进差为 0px。备份：`backup-before-diary-nested-fix-20261223.sqlite`。

### 2) 表格内文字上下 margin 太高

根因：Joplin 默认 `ul.joplin-checklist` 有上下 margin（0.6em/0.65em），`li` 上下 0.3em，
主题的 `td` 上下 padding 7px；单行格实测行高 58.8px，两行格 87.3px。

处理（userstyle，纯 CSS，两处同步修改：
`modern-card-ui-2026-12-21/desktop/userstyle.modern.css` 与 `JoplinProfile/userstyle.css`；
CSS 块见 `work/table-resize-fix/compact-table-css-block.css`）：

- 表格内 checklist `ul` 上下 margin 归零；
- 表格内 checklist `li` 上下 margin 0.1em；
- 含 checklist 的 `td` 上下 padding 2px；
- 含 checklist 的表格 `th` 上下 padding 4px；
- 只影响含 checklist 的表格单元格，普通笔记和表格外清单不受影响。

测试实例实测：单行格 58.8 → 33.0px，两行（两个 check）87.3 → 58.5px，
整张表 488.8 → 324px；已检查截图 `after-compact-1222.png`（无第二项缩进）。
备份：`work/table-resize-fix/backup/userstyle.modern.before-table-ui-fix.css`、
`work/table-resize-fix/backup/userstyle.formal.before-table-ui-fix.css`。

### 3) 点击表格边界自动改宽高

根因：TinyMCE 的表格列/行 resize bars 默认开启（`table_resize_bars` 默认 true，7px 宽的透明拖拽条
覆盖在单元格边界上），且 `object_resizing` 默认包含 `table`。点击边界即命中拖拽条，
触发 `TableResizeHandler` → `resizeTable`/`setElementWidth`，把表格写成
`width: 100%` 和百分比列宽；列宽被固定后换行变化，看起来就是宽高被自动调大。

处理（app.asar，`main-html.bundle.js` 的 TinyMCE init 选项）：
在 `plugins:"link joplinLists searchreplace codesample table"` 后加入
`table_resize_bars:!1,object_resizing:"img,figure.image,video,iframe"`，
关闭表格列/行 resize bars，并把 `table` 从对象缩放里移除（图片等仍可缩放）。
脚本：`work/table-resize-fix/patch-table-resize.mjs`、`build-asar.mjs`。
新 asar sha256 `7cf54892a0f994e22ffd4699fdd9b2e9c02b4b490e8d04d61ef6686c34a6da23`
（条目 7653/7653 无增删）。已登记 `table-resize-fix`、`table-compact-css` 到
`work/local-mods/registry.json`，自检 18/18 通过。
备份：`work/table-resize-fix/backup/app.asar-before-table-resize-fix-20261223.asar`、
`backup-before-table-ui-fix-20261223.sqlite`、`settings-before-table-ui-fix-20261223.json`。

测试实例验证（同正式 asar + 同 userstyle，CDP 9337）：
- 点击表格右边界前后 `style` 均为 null，表格宽高保持 949×324，不再出现 100%/百分比列宽；
- checklist 仍可点击切换 `li.checked`；
- 12.22 拍平后两行缩进差 0px。

## 回滚

1. 停 Joplin。
2. app.asar：恢复 `work/table-resize-fix/backup/app.asar-before-table-resize-fix-20261223.asar`
   到 `D:\Program\Joplin\resources\app.asar`。
3. CSS：恢复 `work/table-resize-fix/backup/userstyle.formal.before-table-ui-fix.css`
   到 `JoplinProfile/userstyle.css`（同时把 `modern-card-ui-2026-12-21/desktop/userstyle.modern.css`
   回退到 `work/table-resize-fix/backup/userstyle.modern.before-table-ui-fix.css`）。
4. 数据：用 `backup-before-diary-nested-fix-20261223.sqlite` 恢复 DB（会丢备份后编辑，谨慎）。
5. 重启 Joplin。

## 追加优化：分割线上下间距（2026-12-23 09:30）

用户反馈分割线上下留白太大。实测原 CSS：`hr` 上下 margin 1.5em（22.5px），且与相邻
`ul`/`p`/`h3` margin 折叠后，每条分割线前后各 22.5px（合计约 45px+线）。
在 userstyle 追加（`work/table-resize-fix/hr-compact-css-block.css`）：
- `.mce-content-body.jop-tinymce hr { margin: 0.6em 0 !important; }`（9px）
- `hr + h1..h6 { margin-top: 0.35em !important; }`（6.3px）
测试实例（12.21）实测每条 hr 上下间距 22.5/22.5px → 9.8/9px（前 9~12px、后 9px）；
截图 `work/table-resize-fix/after-hr-compact.png`。已同步更新
`modern-card-ui-2026-12-21/desktop/userstyle.modern.css` 与正式 `userstyle.css`
（sha256 前缀 `7F1B9766AE52`），备份 `work/table-resize-fix/backup/userstyle.formal.before-hr-compact.css`。
`hr-compact-css` 已登记到 `work/local-mods/registry.json`，自检 19/19。