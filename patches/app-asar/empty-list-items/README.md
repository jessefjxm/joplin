# 日记空记录丢失 + Journal 插件汉化（2026-12-22）

适用：Joplin 3.7.27，profile `D:\Program\Joplin\JoplinProfile`。
经验与教训总结见 `经验心得.md` 7.9。

## 1. Journal 插件没有汉化

**原因**：正式 profile 里装的是上游英文 2.7.0（`plugins/com.leenzhu.journal.jpl`，sha256 `39b14e3c…`），
而汉化构建早就存在于 `joplin-plugins/journal-localized/`，只是没有安装到桌面 profile。

**处理**：停 Joplin，把 `joplin-plugins/journal-localized/com.leenzhu.journal-2.7.0-zh.jpl`
复制为 `JoplinProfile/plugins/com.leenzhu.journal.jpl`，重启。

- 安装后 sha256 `3c0bcc4ffed4376b54437ec266d7e8c62969dc4ddbaf5e65f6713091fb28f84d`。
- 启动日志确认重新解压：`PluginService: Extracting plugin: com.leenzhu.journal`。
- `cache/com.leenzhu.journal/index.js` 已含 `label:"打开今日日记"`，不再含 `Open Today's Note`，
  因此工具栏 hover hint、命令面板、`工具 > 日记` 菜单都显示中文；日期选择器为 `zh-CN`。
- 备份：`work/journal-fix/backup/com.leenzhu.journal.jpl-before-zh-20261222.jpl`（英文原版）。
- 以后若插件更新覆盖，重新复制汉化 `.jpl` 并重启即可；`check-local-mods` 的 `journal-zh` 会检测。

## 2. 日记的空白列表项丢失

**现象**：日记模板里每个小节下都有一个空列表项（`- `，即图 2 里的空圆点占位，允许空记录）。
在富文本（TinyMCE）里编辑并保存后，这些空圆点消失；`今日不足 / 今日思考 / 知乎概要 / 开销`
紧挨在一起（图 3），部分笔记只剩一个水平线。

**根因确认**：不是 Journal 插件，也不是模板；是 Joplin 的 HTML→Markdown 序列化
（`@joplin/turndown`，打包在 `main-html.bundle.js`）在 `Rules.forNode` 把所有空白节点先交给
`blankRule`。Markdown `- ` 渲染成 `<li></li>`（markdown-it 实测），而空 `<li>` 没有文本、
没有 void 元素、也没有 `meaningfulWhenBlank` 后代，于是整个 `<ul>` 被当空白节点丢弃。
TinyMCE 的 `getContent()` 里其实还保留着 `<ul><li></li></ul>`，是在保存成 Markdown 时丢的。
复现：隔离测试 profile 打开模板式笔记 → 富文本里点一下改个字 → DB body 从
`#### 今日不足\n\n- \n` 变成 `#### 今日不足\n\n`。

**修复**：在 Turndown 的 `meaningfulWhenBlankElements` 数组中加入 `"LI"`。
这样空 `<li>`（以及包含它的 `<ul>`/`<ol>`）不再被视为 blank，`listItem` 规则会正常输出
`- `；保存后重新打开仍是空列表项。修改位于 `work/app-3.7.27-trailing-src/main-html.bundle.js`：

```js
/* joplin-empty-list-v1 */var bkr=["A","TABLE","THEAD","TBODY","TFOOT","TH","TD","IFRAME","SCRIPT","AUDIO","VIDEO","P","LI"];
```

- 脚本：`work/journal-fix/patch-empty-list-items.mjs`（幂等）
- 构建：`work/journal-fix/build-asar.mjs` → `work/app-3.7.27-journal-fix.asar`
- 空列表项补丁单独添加后的 formal asar sha256：`bdc12225f95d1af11f2c0aafd01f890f3b52a5e297213fa22077a1cd0bad54d9`（历史）；2026-12-22 14:14 共享树叠加 editor 第 6 版（当时 asar `a4dc5a33…`），15:04 叠加 Note list 固定高度/缩略图刷新，20:25 起叠加 editor 第 7 版与 checklist 复制/粘贴，当前正式 asar 为 `d7a696bd…`（空列表项补丁仍在包内；见 `work/notelist-dynamic-README.md` 第 9 节）。
- 条目数/文件列表与 `work/app-3.7.27-titlebar.asar` 完全一致（7653 / 无增删）
- 安装前备份：`work/journal-fix/backup/app.asar-before-journal-fix-20261222.asar`
- 原 bundle 备份：`work/journal-fix/backup/main-html.bundle.js.before-empty-list`

**验证**（隔离测试 profile `work/journal-fix/test-profile`，独立 userdata / alt instance / CDP 9336）：
同一份模板式笔记在富文本里插入 `Y` 并保存后，DB body 仍为：

```
#### 今日不足

- 

#### 今日思考

- 

#### 知乎概要

- 

* * *

### 开销Y

-
```

（最后一项 `-` 没有尾随空格，是 Markdown 标准的空列表项；markdown-it 渲染为 `<li></li>`。）

**已丢失空记录的数据修复**：仅对 3 篇确定为富文本序列化损失的日记补回 5 个空占位
（表格后的独立 `- `、`今日不足`、`今日思考`、`知乎概要`、`开销` 各一个；保留 12.20 原有的
`&nbsp;` 行）：

- `2026.12.20 周日 笔记升级喽`（`dff139de…`）：1501 → 1521 字符
- `2026.12.21 周一 忙得头昏脑胀`（`eb9de746…`）：1432 → 1452 字符
- `2026.12.22 周二`（`26e8820f…`）：1570 → 1590 字符

修复脚本 `work/journal-fix/repair-empty-list-items.py`（按笔记 ID 与精确标题结构校验；
Joplin 停止时执行）。备份：根目录 `backup-before-journal-fix-20261222.sqlite`、
`settings-before-journal-fix-20261222.json`。

## 回滚

1. 停 Joplin。
2. 恢复 `resources/app.asar`：复制 `work/journal-fix/backup/app.asar-before-journal-fix-20261222.asar`。
3. 恢复英文插件：复制 `work/journal-fix/backup/com.leenzhu.journal.jpl-before-zh-20261222.jpl`
   为 `JoplinProfile/plugins/com.leenzhu.journal.jpl`。
4. 如需回滚笔记修复：用 `backup-before-journal-fix-20261222.sqlite` 替换
   `JoplinProfile/database.sqlite`（会丢失该备份之后的新改动，谨慎）。
5. 重启 Joplin。

## 限制

- 只修桌面端渲染进程（`main-html.bundle.js`）；Android 自定义 APK 的 `index.android.bundle`
  未重编，手机端富文本保存仍可能丢空列表项；Markdown 编辑器和模板本身不受影响。
- 空列表项是合法 Markdown，但 Joplin 上游的 Turndown 仍会把**没有任何子节点的空 `<li>` 以外的
  空白节点**按原逻辑丢弃；如果以后升级 Joplin，需要重跑 `patch-empty-list-items.mjs` 并重打 asar。
- 已在 `work/local-mods/registry.json` 登记 `empty-list-items` 与 `journal-zh`，升级后运行
  `node work/local-mods/check-local-mods.mjs` 自检。
