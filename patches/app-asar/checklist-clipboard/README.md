# 富文本编辑器：嵌套清单颜色 + 清单复制/粘贴（2026-12-22）

## 第三部分：复制来的清单行间距偏大（userstyle.css v13）

### 现象

复制粘贴清单后，某些相邻行（截图里「预约一个会议室…」到「龙虾，1225版本」、
「协助申请非功能资源…」到「我觉得自己需要…」）比普通行距多出约 5–6px。

### 根因

粘贴/编辑时清单可能形成**多个相邻的顶层 `<ul class="joplin-checklist">`**（而不是合并成
一个列表）。Joplin 默认给 `ul` 设置了较大的上下外边距：
`ul { margin-top: 0.6em; margin-bottom: 0.65em; }`（编辑器里约 9px / 9.75px），而普通清单
项之间只有 `.joplin-checklist li { margin: 0.3em 0 }`（4.5px）。两个相邻 `<ul>` 之间
发生 margin collapse 后仍约 9.75px，比同一列表内的 4.5px 多约 5.3px，正是截图看到的
额外行距。原 v10 只把**嵌套**清单列表的上下 margin 归零，顶层列表仍是默认值。

### 修复

`JoplinProfile\userstyle.css` v13 追加：用 `:has()` 只在两个清单列表**相邻**时取消
前一个的 bottom margin 和后一个的 top margin，保留列表与段落/标题之间的正常间距：

```css
.mce-content-body.jop-tinymce ul.joplin-checklist:has(+ ul.joplin-checklist),
.mce-content-body.jop-tinymce ul.joplin-checklist:has(+ ol.joplin-checklist),
.mce-content-body.jop-tinymce ol.joplin-checklist:has(+ ul.joplin-checklist),
.mce-content-body.jop-tinymce ol.joplin-checklist:has(+ ol.joplin-checklist) {
  margin-bottom: 0 !important;
}
.mce-content-body.jop-tinymce ul.joplin-checklist + ul.joplin-checklist,
.mce-content-body.jop-tinymce ul.joplin-checklist + ol.joplin-checklist,
.mce-content-body.jop-tinymce ol.joplin-checklist + ul.joplin-checklist,
.mce-content-body.jop-tinymce ol.joplin-checklist + ol.joplin-checklist {
  margin-top: 0 !important;
}
```

### 验证

隔离测试实例中构造三个相邻的 `ul.joplin-checklist`（模拟粘贴出来的分组），量得：

| | 修复前 | 修复后 |
| --- | --- | --- |
| 相邻 ul 间垂直 gap | 9.8px | 4.5px |
| 同列表内 li 间 gap | 4.5px | 4.5px |
| 最后一个 ul 的 bottom margin | 9.75px | 9.75px（未受影响） |

另外测了普通 `<li>` 与带 `<p>` 的 `<li>` 混排、嵌套子项后的行距，均为 4.5px；即
段内 `<p>` 包装本身不会造成行距差异。正式 profile 的 `userstyle.css` 已更新（sha256
`6824e83c…`）并已重启 Joplin 加载；`checklist-css` 自检项已登记。

---

## 第二部分：清单复制/粘贴错乱（app.asar 补丁 `checklist-clipboard`）

### 现象

在富文本编辑器里复制一段清单（例如从「DSH-RPA验收」到「导出生产配置」），再粘贴到别的清单项后面/新空行：

- 多出一个内容为 `- [x]` 的清单项（用户图 2 顶部）；
- 或者整段被多缩进一层（成为父项的嵌套子清单），有时还多出空项。

### 根因（两条独立原因叠加）

1. **选区边界伪项**：用鼠标从上一项末尾附近开始选到目标项结尾时，TinyMCE 的
   `selection.getContent()` 会生成一个没有自己文本的外层 `<li>`，里面只包一个
   `<ul class="joplin-checklist">`；如果选区起点落在上一项（已勾选）末尾，这个包装里
   会带一个空的 `<li class="checked"></li>`。复制时 `htmlToMarkdown` 把外层 li 当成
   清单项、把嵌套的空 checked li 也当成清单项，输出成
   `- [ ] - [x]`，于是粘贴后就出现一个文字为 `- [x]` 的复选框项。选区在结尾贴到下一项
   开头时还会多出空的尾部 `<li>`。
2. **粘贴位置**：`onPaste` 对 HTML 内容调用 `editor.insertContent(html)`。如果光标在
   清单项里（用户常常先按 Enter 造一个空项再粘贴），TinyMCE 会把整个 `<ul>` 插进当前
   `<li>`，所以整段变成下一级子清单（并让空项 + 嵌套列表叠出「☐ ☐」的视觉）。

### 修复（`main-html.bundle.js`，源码树 `work/app-3.7.27-trailing-src`）

补丁脚本：`work/checklist-style/patch-checklist-clipboard.mjs`（幂等，标记
`/* >>> joplin-checklist-clipboard v1 >>> */`）。改动三处：

- 复制/剪切时先把选区 HTML 交给 `joplinCleanClipboardHtml`：
  - 删除 TinyMCE 的 `x-tinymce/html` 注释；
  - 对所有 `ul/ol`：删掉「没有自身内容但包裹嵌套列表」的首项空包装、首尾空项；
  - 再生成 Markdown 文本和 HTML 剪贴板内容。
- 粘贴 HTML 前对剪贴板 HTML 也做同一清理（兼容旧剪贴板/外部 HTML）。
- 粘贴后若结果正好是单个 `ul/ol`，且光标在清单项末尾或空清单项中：
  - 空项：用粘贴的 `<li>` 替换空项（不会留下多余空项）；
  - 非空项末尾：把粘贴的 `<li>` 作为同级兄弟插到当前项后面；
  - 仅在「当前父列表与粘贴列表同为清单或同为普通列表」时生效；光标在项中间、
    多块内容或其它情况仍走原来的 `insertContent`。

### 验证（隔离测试实例，与正式安装同一份 asar）

使用 `work/editor-bug/test-env` 独立 profile，临时把新 asar 装到
`D:\Program\Temp\dsh-NnZecj\joplin-test-app\resources\app.asar`（测试实例，非正式）：

| 场景 | 修复前 | 修复后 |
| --- | --- | --- |
| 从上一项（已勾选）末尾选到目标项结尾并复制 | 剪贴板 Markdown 出现 `- [ ] - [x]`，粘贴多出 `- [x]` 项 | 剪贴板文本从 `- [ ] DSH-RPA…` 开始，无 `- [x]` 包装/注释 |
| 复制后在锚点项末尾直接粘贴 | 整段嵌套为子清单（+1 层） | 作为同一列表的同级 item 插入，层级与源一致 |
| 按 Enter 新建空清单项后粘贴 | 空项包裹整段，多出空项且整段 +1 层 | 空项被替换为粘贴 item，无多余空项 |
| 粘贴仍带旧伪项的 HTML | 出现 `- [x]` | 清理后结构正常（纯列表类丢失时仍按原逻辑插入） |

另外验证了保存：粘贴后 2 秒测试笔记已保存的 Markdown 中，粘贴块与锚点项同级，
无 `- [x]`/空项；Ctrl+Z 一次可整体撤销本次粘贴。

### 生效 / 回滚

- 已装入正式 `D:\Program\Joplin\resources\app.asar`（sha256
  `c978088b1e5bb78350304a7934b3dae385af398df6d1238573822bb8e34c3dd7`，
  大小 229401028），Joplin 已优雅退出后重启加载；新 asar 构建在
  `work/checklist-style/app-3.7.27-checklist-clipboard.asar`，旧包备份在
  `work/checklist-style/backup/` 和 `work/checklist-style/app-3.7.27-before-checklist-clipboard.asar`。
- 数据库/设置备份：`backup-before-checklist-clipboard-20261222-173245.sqlite`、
  `settings-before-checklist-clipboard-20261222-173245.json`。
- Joplin 更新会覆盖 `app.asar`：按 `work/local-mods/README` 顺序先重做前面所有
  app.asar 补丁，再运行 `node work/checklist-style/patch-checklist-clipboard.mjs`、
  `node work/checklist-style/build-asar.mjs`；自检项 `checklist-clipboard`。
- 已登记到 `work/local-mods/registry.json`；加入后续补丁后当前自检 16/16 通过。
- 2026-12-22 20:25 在共享树叠加 editor 第 7 版后，当前正式 asar 为 `d7a696bd3480195b4c0bce21c2a6b0332b95d9a923183eb2ec42e9813c1d569a`；`build-asar.mjs` 已重跑，`app-3.7.27-checklist-clipboard.asar` 与 `build-report.json` 已更新，文件列表仍 7653 / 无增删。

---

## 第一部分：嵌套清单（Tab 缩进）颜色异常（2026-12-22）

## 现象

用户截图红框里，把一个待办项按 Tab 缩进到已完成项下面后：

- 未勾选的子项直接变灰，看起来像已经完成；
- 再勾选该子项，颜色变成更浅的灰（0.25 不透明度）；
- 未缩进的项颜色正常。

## 根因

Joplin 自带的富文本编辑器样式（`app.asar` 里的 `main-html.bundle(.dynamic).js` 生成的
note style）有一条：

```css
.jop-tinymce ul.joplin-checklist .checked {
    opacity: 0.5;
}
```

`.checked` 挂在 `<li>` 上，而 `opacity` 会作用到整个子树。嵌套清单的 `<ul>` 就在父
`<li>` 内，因此：

| 项目 | 父项已勾选？ | 自身已勾选？ | 生效不透明度 |
| --- | --- | --- | --- |
| 父项文字 | 是 | 是 | 0.5 |
| 缩进的未完成子项 | 是 | 否 | 0.5（被父项带灰） |
| 缩进的已完成子项 | 是 | 是 | 0.25（两次叠加） |

## 修复

`D:\Program\Joplin\JoplinProfile\userstyle.css` 追加（只作用于 TinyMCE 富文本编辑器）：

```css
.mce-content-body.jop-tinymce ul.joplin-checklist li.checked {
  opacity: 1 !important;
  -webkit-text-fill-color: color-mix(in srgb, currentColor 50%, transparent);
}
.mce-content-body.jop-tinymce ul.joplin-checklist li.checked > ul,
.mce-content-body.jop-tinymce ul.joplin-checklist li.checked > ol {
  -webkit-text-fill-color: currentColor;
}
.mce-content-body.jop-tinymce ul.joplin-checklist li.checked::before {
  -webkit-text-fill-color: currentColor;
  opacity: 0.5;
}
```

思路：让 `<li>` 自身保持不透明，只把自己的文字和复选框画成 50%；嵌套列表用
`currentColor` 重置文字填充，从而每层只对自己的项生效一次。

## 验证（隔离测试实例）

环境：`work/editor-bug/test-env`（独立 profile/userdata，CDP 9335，同步关闭，非正式数据）。
在测试实例的新笔记里通过 TinyMCE API 写入 3 层清单，读取 computed style：

| 项目 | 修复前 effective opacity | 修复后 |
| --- | --- | --- |
| 父项（已勾选） | 0.5 | 文字填充 50%，`li` opacity 1 |
| 子项A（未勾选） | 0.5（错误） | 1（正常颜色） |
| 子项B（已勾选） | 0.25（错误） | 文字填充 50%，单次 |
| 三级子项（未勾选） | 0.25（错误） | 1（正常颜色） |
| 顶层未勾选 | 1 | 1 |

- 实时注入验证后，又重启测试实例从 `userstyle.css` 启动加载，结果一致（正式 profile
  与测试 profile 的 CSS sha256 均为 `92c572e8…`）。
- 截图：`before.png`（修复前，整段子项发灰、已完成子项更浅） / `after.png`（修复后）。

## 生效 / 回滚

- 已写入正式 profile 的 `userstyle.css`。该文件是启动时由
  `app/set up custom CSS` 加载，**需要重启 Joplin 才生效**；写入时用户正在编辑笔记
  且刚完成一次同步，因此没有强制重启。
- 回滚：停 Joplin 后用 `userstyle-before.css` 覆盖回去（或移走 `userstyle.css` 即恢复
  Joplin 默认），再重启。
- 备份：`userstyle-before.css`（修复前）、`userstyle-after.css`（修复后）。
