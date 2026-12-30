# 富文本编辑器：空行高度与光标修复（2026-12-21）

适用：Joplin 3.7.27，`D:\Program\Joplin\JoplinProfile`。  
状态：**已写入正式 profile 的 `userstyle.css`；用户 2026-12-21 20:48:05 已重启 Joplin，启动日志显示 `app/set up custom CSS` 已执行。**  
续修：**笔记最后是图片时点击下方空白没有光标、粘贴图片后光标不可见、上下键落到隐藏位置、空段落无法停靠、清单空项无法进入、大图异步加载后末尾空行被顶出视野/按下键无反应、末尾图片段落按向下键停在隐藏边界、跨图片向下键在滚动/隐藏边界下失准、图片加载后的布局位移把光标顶出视野、末尾空行被输入/粘贴填充后不再被当作空哨兵**，已由 app.asar 补丁修复并安装（2026-12-23 22:44 第 8 版；2026-12-30 第 9 版；当前正式 asar `901202ee…`）；用户 2026-12-21 21:49 确认第 3 版可用，第 4/5/6/7/8/9 版待验收。见文末“第二个问题”。

## 现象与根因

截图里的现象（图片与「来了！是那一招！」之间的空白行很矮、删掉文字后更矮、看不到闪烁光标）不是“默认字体变小”，当时量到的默认值是：

- 正文字号 15px；`line-height: 24px`（富文本编辑器）
- 段落间距：`margin-top: .6em; margin-bottom: 1.35em` → 实际段落间隙 20.25px，短于一行文字（24px）
- 图片是 `display: inline`，直接和文字同在一个 `<p>` 里；图片的基线落在图片底边，图片所在行盒有 553px 高

因此有三件事叠加：

1. 在图片和文字之间按回车，TinyMCE 只是在同一段落里拆出两个 `<p>`；中间看到的“一行空白”其实是 20.25px 的段落间距，不是真正的空行。
2. 当光标贴着一个很高的行内图片（例如按回车后光标落在下一张图片前）时，Chromium 会把光标画成**跟整张图片一样高**的竖线，贴在图片左边缘；预览图多是深色（黑边、暗画面），黑光标落在深色图上就完全看不见。
3. 删掉文字后，因为该视觉行和下一张图片还在同一个段落里，文字行消失，只剩 20.25px 的段落间距，看起来“突然变矮”。

## 修复

在 profile 的 `userstyle.css` 写入（只作用于 TinyMCE 富文本编辑器 iframe 的 body，不影响 Markdown 预览/查看器）：

```css
/* Rich Text Editor (TinyMCE) line/caret fixes */
.mce-content-body.jop-tinymce > p {
    margin-top: 0;
    margin-bottom: 1.6em; /* = line-height at the editor font size */
}
.mce-content-body.jop-tinymce > p > img {
    display: block;
}
.mce-content-body.jop-tinymce {
    padding-left: 1px;
}
```

- `> p` 的 `margin-bottom: 1.6em`：把段落间隙改成与 `line-height` 相等（15px 字号下 24px），空行、空段落、有字行高度一致。
- `> p > img { display: block }`：只把**顶层段落里的直接图片**变成块级；光标贴着高图时恢复成正常的一行高（17px），不再拉成整张图高度；同时消除行内图片基线带来的额外空隙。
- `padding-left: 1px`：防止行首 x=0 的光标被 iframe 左边界裁掉（与 Joplin CodeMirror 的空行光标修复同类）。
- 这是 profile 级 CSS，**不是 app.asar 补丁**；Joplin 更新不会覆盖。加载发生在启动时的 `app/set up custom CSS`，所以改完需要重启 Joplin。

## 验证（隔离实例，同一份 app.asar）

测试环境：`work/editor-bug/test-env`（复制自 `doc-colors-test/profile` 的 3.7.27 profile，独立 userdata，CDP 9335；测试 note 复制自正式库，原 body 5 张图 + 文字）；程序目录 `D:\Program\Temp\dsh-NnZecj\joplin-test-app`（与正式 `app.asar` 同 hash）。验证脚本 `verify-final.mjs`，结果 `final-verification.json`，截图 `final-*.png`、`blink-final-*`。

量得的结果（CSS 生效后）：

| 场景 | 结果 |
| --- | --- |
| 段落间距 | 24px，等于 `line-height` 24px |
| 写入 `userstyle.css` 前（对照） | 20.25px 段落间隙 + 图片行基线下降 6.6px |
| 在说明文字前按回车 | 图片段落下边 → 文字段落下边 24px；文字行盒 24px；光标 17px 高、x=521、正常闪烁 |
| 在说明文字后按回车（光标落在下一张图的段落开头） | 光标 17px 高、位于新段落左上角；不再拉成 552px 的图片高度 |
| 双击回车（真正空段落） | `<p><br data-mce-bogus="1"></p>` 高 24px；上下段落间距 24px |
| 删除说明文字后 | 该段仍保留 24px 的 `<br>` 空行（段高 576.38px = 24 + 图片 552.38px），两张图之间总空白不再塌掉；空行光标可见 |

光标闪烁的验证用连续截图差分：`capture-blink.mjs` 每 150ms 截一帧，比较出 17px 高的光标像素列（x=521，y≈703/706，随场景）。修复前在图片前会看到一整列 445+px 的“光标”（与图片同高），修复后只有 17px。

### 测试环境中看到的对照（修复前）

- 段落间隙 20.25px；图片行内时图片底到文字段行盒顶会再叠加图片基线下降，总间隙 30.25px。
- 光标在图片前时：光标像素列从图片顶部一直延伸到视口底（>445px），实际在深色图片上不可见。

## 产物 / 文件

- `userstyle.css`：修复源文件（与正式 profile 中的文件同 hash）
- `verify-final.mjs`、`final-verification.json`：最终验证脚本与结果
- `final-enter-before-caption.png`、`final-enter-after-caption.png`、`final-empty-paragraph.png`、`final-after-deleting-caption.png`：最终场景截图
- `blink-final-*`：光标闪烁连续帧
- `test-env/`：隔离 profile 与测试 userdata（测试用，不是正式数据）
- 旧分析脚本、对照脚本、修复前截图：`expr-*.js`、`setup-test-profile.py`、`cdp-eval.mjs`、`capture-blink.mjs` 等

## 应用 / 回滚

- 正式文件：`D:\Program\Joplin\JoplinProfile\userstyle.css`（2026-12-21 20:36:59 写入；此前不存在）
- 生效：重启 Joplin。用户已于 20:48:05 重启；启动日志 `Performance: app/set up custom CSS: End ... (took 4.6ms)`。
- 验证 API：`http://127.0.0.1:41184/ping` 返回 200。
- 回滚：停 Joplin，把 `userstyle.css` 移入回收站（不要永久删除），重启即可；由于修复前没有这个文件，不需要恢复旧内容。源码副本在 `work/editor-bug/userstyle.css`。

## 限制与后续

- 只影响桌面端 Rich Text 编辑器（TinyMCE）；Markdown 查看器和移动端不受影响。
- `> p > img` 会让**顶层段落里的直接图片**在编辑器里独占一行；图片链接（`<a><img></a>`）、列表/表格里的图片保持行内。若以后遇到小图标被强制换行，可把选择器收窄为带 `data-resource-id` 的图片或按尺寸加 class；目前该笔记的截图都是顶层段落的直接图片。
- Joplin 更新不会覆盖 `userstyle.css`；但若以后用户主动清空 profile CSS，需要重新粘贴本文件。

## 第二个问题：笔记最后是图片时，点击下方空白没有光标 / 时好时坏（2026-12-23 22:44 第 8 版 app.asar 补丁）

现象（用户新截图）：一篇“作者/评分/评价/链接/文字+图片”的笔记，最后一张图片下面是编辑器空白；有时点击能出现光标，过一会（重新载入笔记后）又不行。

根因：Joplin 把最后一张图片放在最后一个 `<p>` 的末尾，图片后面没有可编辑的行。光标位置在图片后面（`P` 的末尾子节点之后），Chromium 在这个位置没有行盒，所以画不出光标；点击下方空白实际把选区放到这里，能直接打字但看不到光标。若恰好存在尾随空段落（刚按过回车/编辑状态残留）就能看见，重载后空段落不在 Markdown 里，于是“时好时坏”。Joplin 上游 issue #14622 同款。

补丁（app.asar，不是 CSS）：

- 在 TinyMCE 的 `init` / `SetContent` / `NodeChange` 时，如果最后一个内容的末尾是 `IMG/IFRAME/OBJECT/VIDEO/AUDIO/EMBED/SVG/HR`，在编辑器 body 末尾追加一个带标记的空段落：
  `<p data-joplin-trailing-sentinel="1"><br data-mce-bogus="1"></p>`
- 在两条整篇保存路径（`content()` 和 `execOnChangeEvent`）调用 `getContent()` 后，只有当带标记的尾随段落仍为空时，才用正则把它从 HTML 中去掉再交给 HTML→Markdown。用户在这个空行里输入文字后，它变成普通段落内容，正常保存；没有输入就完全不写入 Markdown（不会多出 `&nbsp;`/空行）。
- 补丁在现有全部 app.asar 补丁（zh_CN/Note list/搜索范围/IME）之上应用；IME 标记保留。

### 21:34 第 3 版补充：粘贴后光标仍不可见、上下键落到隐藏位置

用户反馈：先打一行字，再粘贴图片，光标应位于图片下方却仍没有光标；按上键能在上方文字末尾看到光标，再按下键又看不到，且没有像正常编辑器那样切到最后一行。

原因：第 2 版只在 `NodeChange` 时追加空段落，没有把粘贴后停留在图片之后的选区移进去。粘贴后 TinyMCE 的选区通常落在最后一个 `<p>` 的末尾偏移（或嵌套 `<span>` 的末尾），这里没有行盒，所以虽然存在尾部空段落，光标仍然不可见。上下键也会在图片前后的元素边界位置之间移动，这些位置同样画不出光标；所以看起来像“最后一行不存在”。此外，滚动条未跟随隐藏位置，按上/下时目标行可能仍在视口外。

第 3 版增加：

- `joplinNormalizeHiddenEnd`：在 `SetContent`/`NodeChange` 之后，如果选区是折叠的，位于最后一个以对象结尾的块元素末尾（支持 `p` 偏移与嵌套 `<span>` 末尾），且当前没有可见光标，则直接移到尾随空段落并滚动到可见。这样粘贴图片后光标会立即出现在图片下方。
- `joplinCorrectArrow` / 原生 `keydown`（捕获）记录按键前所在可见行；`keyup` 时，如果普通上下键让选区落在图片边界等没有行盒的位置，就按方向选最近的可见文本行或尾随空段落，用 `caretRangeFromPoint` 定位并滚动到可见。普通文本里的上下键保持默认；Shift/Ctrl/Alt 组合键、IME 组合期间不介入。
- 原有空段追加与空段在保存前剔除的逻辑不变；图片粘贴仍走 Joplin 原有的 `editor.insertContent(result.html)`，不修改资源/保存/同步路径。

### 22:01 第 4 版补充：空段落/仅空白段落无法用上下键到达

用户反馈：笔记是“首行文字 + 5 张图片”，想在图片间加评论；点击首张图片右侧回车造新行后，按上能回第一行，但按下又回到最底部，无法回到第二行。检查笔记 body 发现图片之间有仅含两个空格的段落，末尾还有 4 个 `&nbsp;` 段落。

原因：

- `joplinCollectLines` 只收 `trim()` 非空的文本节点行和 sentinel，`<p><br>`、`<p>&nbsp;</p>`、`<p>  </p>` 这类空/空白段落全部被跳过；所以上下键只在首行文字和最后一个 sentinel 之间跳。
- 旧 `joplinTrailingEndsWithObject` 把末尾 `&nbsp;`/空格段落按 `trim()` 当透明，继续向前找到图片，导致末尾本来已有空行时仍多补一个 sentinel，进一步造成“最后一行”被放在最底部。
- 空段落的选区同样测不到 `getClientRects()`，原来的可见性判断和旧行记录会把它当作隐藏位置。

修复：

- `joplinIsEmptyBlock` / `joplinEmptyBlockForSelection` 识别 body 直接子级里“无对象且 `textContent.trim()` 为空”的块；`joplinCollectLines` 把它们作为可停靠行；`joplinLineRectForSelection` / `joplinSelectionHasVisibleCaret` 把它们当作可见行；`joplinSetCaretInEmptyBlock` 把光标放到块内有效文本节点或块起始位置。
- `joplinTrailingEndsWithObject(body, true)` 在 body 顶层遇到末尾有内容的块就停止判断，不再跨过末尾空/空白段落向前找图片；图片结尾仍补 sentinel，`<p>&nbsp;</p>` / `<p><br></p>` 结尾不再补。
- 上下键修正的条件扩展为“隐藏位置、sentinel 或空段落”；正常文本行内的默认导航不变。空段落/空白段落会逐行停靠，不再被跳过。

验证（同一隔离实例）：

- 结构“首行文字 + 图片 + `<p>  </p>` + 4 张图 + 4 个 `<p>&nbsp;</p>`”不再追加 sentinel（body 8 块）；Down 从首行落到图片后的 `  ` 空行，再 Down 到首个 `&nbsp;` 行；Up 能返回；空行光标帧差为 17px（`<p>  </p>` y=429..445，`<p>&nbsp;</p>` y=430..446）。
- 结构“首行 + 图片 + `<p><br></p>` + 图片”无 sentinel；Down 落到空行。
- 在首张图片后按真实回车创建新行：新行插入在图片后；Up 回首行，Down 回到新行，连续 Down 会经过后续空行而不是跳到底部；新行光标帧差 17px（y=429..445）。
- 图片结尾仍追加 sentinel，Down/Up 正常；空段输入 `T` 保存 / 删除后无 `&nbsp;`。

### 2026-12-22 第 5 版补充：清单里的空 check 项无法用上下键进入

用户反馈：在日记笔记的 checkbox 清单首项后新增一个空 check，鼠标点击能用，上下键进不去，只能鼠标点（怀疑与前面的上下键补丁有关）。

复现与根因：在隔离实例的 `.joplin-checklist` 清单首项按真实回车，TinyMCE 生成 `<li class=""><br data-mce-bogus="1"></li>`（嵌套在 `<ul>` 里，不是 body 直接子级）。旧 `joplinIsEmptyBlock`/`joplinEmptyBlockForSelection` 只扫描 body 直接子级，空 `<li>` 不在候选行里；第一次把它纳入候选后仍会被跳过，因为 keydown 后 TinyMCE 已移到空 `<li>`，NodeChange 的 `joplinUpdateOldLine` 把“旧行”更新成了空 `<li>`，keyup 修正又向下一行走。

修复：`joplinBlockTag` 限定块标签；`joplinIsEmptyBlock` 要求无对象、无块级后代、`textContent.trim()===''`；`joplinEmptyBlockForSelection` 从当前选区向上找空叶块；`joplinCollectLines` 用 `body.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre,td,th,dt,dd')` 收集所有空叶块（包括清单里的空 `<li>`）；`joplinUpdateOldLine` 在 `joplinPendingArrow` 期间直接返回，保留 keydown 捕获的旧行。图片粘贴/末尾 sentinel/保存剔除逻辑不变。

验证（隔离实例；独立 v5 构建 `6874f9be…` 和最终 titlebar+v5 包 `c0a81d10…` 都测）：

- 清单首项后真实回车：Up 回首项，Down 回空 `<li>`，再 Down 到下一项，Up 回空 `<li>`；不再直接跳过空项。
- 空 `<li>` 原生光标帧差 17px（x=547, y=212..228）。
- 图片结尾 sentinel、空段落/空白段落笔记、空段输入 `T` 保存/删除无 `&nbsp;` 回归通过。
- 最终 `c0a81d10…` 包（含 titlebar/右键菜单）在隔离实例通过；正式安装时 API 200、同步完成。

附带发现（未改）：Joplin 会把完全空的 checklist 项序列化成缩进的空行（不是 `- [ ]`）；本次只修编辑器内上下键定位，不改 Markdown 保存格式。

### 2026-12-22 第 6 版补充：粘贴大图异步加载后末尾空行被顶出视野

用户 14:03 反馈：在「格雷科技｜GTSH 5.0 三台巨构开机实录…」里粘贴图片，按下键没有反应，焦点没有移动到底部（截图显示正文末尾文字后是新粘贴的大图）。

复现：Joplin 的 paste 处理最终调用 `editor.insertContent(Ft.html)`（`main-html.bundle.js` 的 `onPaste`），与隔离实例模拟的插入路径一致。测试笔记末尾是文本行；在文本末尾插入一张新的 900×2400 图片后：

- 插入瞬间：图片 `complete=false`、高度 0；sentinel 已补出，`top=101`、`scrollTop=0`，选区已在 `p[data-joplin-trailing-sentinel]`。
- 图片加载完成后（约 0.9 秒）：图片高 1765px，sentinel `top=1866`（视口高 652px）、`scrollTop` 仍是 0；光标仍在 sentinel，但人已经看不见它在底部。此时用户按下键时，光标本来就在 sentinel，`joplinCorrectArrow` 的 `oldLine.sentinel` 分支直接 return，页面不会主动滚回该行；是否滚动变成依赖浏览器/TinyMCE 的默认行为。

根因：`joplinNormalizeHiddenEnd` 在插入瞬间（图片高度还是 0）已经滚过一次；图片随后异步加载，把 sentinel 推离视口，但没有任何布局变化后的“保持末尾光标可见”处理。用户实际体验就是“粘贴图片—按下键—没有反应，焦点不在底部”。

修复：

- 在 `joplinBindDoc` 里用 capture 监听编辑器文档的 `load` 事件；当完成加载的是图片、位于 sentinel 前一个块内、且当前选区仍在 sentinel 时，重新调用 `joplinEnsureLineVisible(sentinel.getBoundingClientRect())`。
- `joplinCorrectArrow` 的 `ArrowDown`+`oldLine.sentinel` 早退分支改为先执行 `joplinEnsureLineVisible(joplinOldLine)`，再返回。

验证（隔离实例，v6 私有包 `a4dc5a33…` 与最终正式包同一 hash）：

- 新图片插入时 `complete=false`、sentinel `top=101`、`scrollTop=0`；图片加载完成后，无按键即自动滚到底：sentinel `top=454`（视口内）、`scrollTop=1412`（滚动到底）。
- 焦点在普通文本（不是 sentinel）时，新图片加载不会抢滚动：选区保持第一段、`scrollTop=0`、sentinel `top=1866`。 
- 把已选中的 sentinel 通过程序设回 `scrollTop=0`，按向下键后 `scrollTop` 回到 1412、sentinel 回到视口内。
- 清单首项后真实回车：Down/Up 仍能进入空 check 项；图片结尾 sentinel 的 Down/Up 仍正常。
- 本修复只影响光标在末尾 sentinel 的图片加载；不改变后加的 `empty-list-items`、标题栏/右键菜单等补丁。

限制：监听的是 `IMG` 的 `load`，且要求图片在末尾块内；iframe/视频等其它异步对象的尺寸变化尚未单独处理。

### 2026-12-22 第 7 版补充：末尾图片段落按向下键停在隐藏边界

用户 20:04 反馈：笔记「【心得分享】UI美化模组」的最后一行字按下键，焦点依然无法跳到下面（之前某版可以）。当时的保存 body 末尾是 `…模组。![](:/23eb…)`，编辑器 DOM 最后一段 `P` 包含文字和一个 `IMG`，后面有 sentinel——不是 sentinel 丢失。截图里看不到光标，说明光标停在非文字行位置。

在隔离实例里稳定复现的失败落点：

- 从末尾文字按向下键，keydown 起点仍是可见文字；当文档 `scrollTop` 为 0/100/200（光标在视口外）时，keyup 后选区停在段落 `P offset=1`（文字后、图片前的元素边界），`getClientRects` 为空；页面只滚到半路，光标没有进入 sentinel。`scrollTop>=300` 或视口内按 Down 时通常能到 sentinel。
- 起点本身在图片前/后的段末元素边界（P offset 1/2），或已选中图片（P 1..2）时，若没有可用的可见 oldLine，向下键也会停在原隐藏边界。

根因：`joplinCorrectArrow` 依赖 keydown 捕获的 oldLine（视口坐标）寻找目标行。起点是元素边界时 `joplinLineRectForSelection()` 返回 null；原生按键移动若同时滚动文档，旧行的视口坐标会与 keyup 时的目标行失配。两种情况下都可能找不到目标或没有执行 target 选择，选区留在无行盒位置，看起来就是“按了没反应”。

修复：新增 `joplinSelectionTailTextEmpty()`，判断当前选区是否在 sentinel 前的末尾块内、且选区结尾到块末只剩图片/空白（`Range.toString()` 无文字）；`joplinKeyDownHandler` 在 ArrowDown 时记录 `joplinArrowTailStart`；`joplinCorrectArrow` 在 keyup 时若仍满足，则直接 `joplinSetCaretInEmptyBlock(sentinel)` 并 `joplinEnsureLineVisible`，不再依赖 oldLine。v6 的图片加载后滚动与 ArrowDown sentinel 可见性处理保留。

验证（同一份末尾图片版笔记，隔离测试实例；私有 v7 包与正式包同 hash）：

- 从末尾文字按 Down，scrollTop 0/100/200/700 全部落到 sentinel（修复前 0/100/200 停在 P offset=1）。
- 起点为 P offset=1（图片前）、P offset=2（图片后）、P 1..2（图片被选中）时，按 Down 都落到 sentinel。
- 从上一段按 Down 仍先落到最后的文字行，不被抢到 sentinel；最后文字中点按 Down 也到 sentinel；从 sentinel Up 回文字末尾、再 Down 回 sentinel。
- 调研期间该笔记在 20:25 又保存了新内容（692 字符，末尾变成 H2 而非图片）；把这份内容放进测试笔记后，从原“每一个…”文字按 Down 进入下一节 H1，正常——“有后续小节”和“末尾为图片”两种版本都验证过。
- 正式包 `d7a696bd…`（`work/checklist-style/app-3.7.27-checklist-clipboard.asar`）与隔离测试包同 hash；`check-local-mods` 16/16。

### 2026-12-23 第 8 版补充：DOM 锚定跨图片导航 + 图片加载后的布局位移

用户 22:19 反馈新建笔记「鹈鹕镇的圣诞节到来」后，按向下键偶尔无反应；从倒数第二行文字按向下键时，光标没有跨过倒数第二张图片出现在最后一行，而是消失；几秒后或打几个字又恢复。在该笔记结构上（末尾段 `text1 + img1 + text2 + img2`，后接 sentinel）复现到两类原因：

1. **跨图片向下键依赖视口坐标**：v7 的 `joplinCorrectArrow` 用 keydown 时 oldLine 的视口矩形找目标行；原生按键如果滚动文档，视口坐标会与 keyup 时的目标行失配。起点在隐藏图片边界、或原生箭头没有移动时，修正会直接返回或选错目标，选区停在旧文字行 / 无行盒边界 / 被跳过到 sentinel。测试脚本在 scrollTop 0、200、1600+ 等状态复现过。
2. **图片加载后的布局位移**：把末尾段两张图片的 `src` 暂时移除（高度 24px），从 text1 按向下键，选区到 text2；随后恢复 `src` 触发真实 load（高度 534px）。修复前光标 y=991、视口高 716，`scrollTop` 保持 988，光标完全在视野外；这正是“光标消失、过几秒 / 再输入又正常”的间歇形态——图片加载把下方行顶出视口，打字会让浏览器滚回光标。修复后同一流程光标回到 y=358、`scrollTop` 1621（可见）。

修复：

- `joplinLineRectForSelection` 为 oldLine 额外保存 `range`、块元素和捕获时的 `scrollTop/scrollLeft`；新增 `joplinRefreshOldLine`，keyup 时用当前 DOM 重新量行，不再只信 keydown 的视口坐标。
- keydown 保存 `joplinArrowStart`；keyup 发现原生箭头没有移动（同节点、同偏移）时，即使落点可见也按刷新后的 oldLine 找最近目标行。
- 箭头 keydown 先 `joplinEnsureTrailingParagraph()`；图片 `load` 也先补 sentinel。末尾段内、选区之后无文字时，ArrowDown 在 keyup 直接落到 sentinel，不再依赖原生当前落点。
- 图片 load 时若选区在 sentinel 前的末尾块内（包括普通文字行，不再只限 sentinel），用 `joplinLineRectForSelection` 取当前行并 `joplinEnsureLineVisible`，把被布局位移顶出视野的光标滚回可见；原 sentinel 滚动保留。

验证（v8 私有包 `a6f3e921…` 于 22:44 装入正式；22:47:58 另一会话用共享树重建 `duplicate-open-copy` 并安装 `87d78c08…`；22:53 再安装含 `duplicate-without-images` 的 `87d19494…`（当前正式）；经核对其中 editor v8 块与测试块逐字一致且出现 1 次；测试笔记 757ece16… 的资源替换为同比例 1920×1080 测试图）：

- 向下键矩阵 35 条（text1 各种 scrollTop/视口、text2→sentinel、p8→text2）全部通过；向上键/移位矩阵 8 条通过。
- 真实鼠标点击 text1 的行首/中/尾/行尾外，再按向下键都到 text2；空段落、空 checklist `<li>` 的上下停靠保留；Shift+Down 不被接管。
- 删除 sentinel 后立即按向下键，会先补回 sentinel 并落到它。
- 图片真实 load 布局位移：修复前光标 y=991（视口 716，不可见），修复后 y=358（可见），`scrollTop` 988→1621。
- 合并安装后 `check-local-mods` 23/23（`duplicate-open-copy` 于 22:47:58 安装）；本编辑器项通过。用户笔记在 22:22 又增长到 1199 字符，末尾仍为图片，结构同类。

验证（隔离实例，同一 3.7.27 + 当前 app.asar 补丁树，测试笔记 757ece16… 原 body 以图片结尾）：

| 检查 | 结果 |
| --- | --- |
| 载入以图片结尾的笔记 | 自动追加 `p[data-joplin-trailing-sentinel]`；测试笔记 DB body 保持 339 字符、尾部无 `&nbsp;` |
| 点击图片下方 10px / 空行 / 150px 远处 | 选区都落在尾随空段落；连续截图差分得到 17px 光标（x=521, y=533..549） |
| 用真实 key 事件在空行输入 `QR` | 保存为 `...图片\n\nQR`，长度 343，无标记属性/空 sentinel |
| 删掉 `QR` | 空段落 `<p ...><br></p>` 被保存前剔除；DB body 回到 339 字符，尾部无 `&nbsp;` |
| `setContent('<p>hello</p>')` | 不追加空段落 |
| 去掉 sentinel 后 `editor.nodeChanged()` | 再次自动追加 |
| 21:34 第 3 版：文字后 `editor.insertContent(图片)` | 选区立即进入尾随空段落（包括图片被插入嵌套 `<span>` 的情况），并滚动到可见 |
| 21:34 第 3 版：从空段落连续按上/上/下/下 | 依次落到上一文本行末尾、再上一文本行、下一文本行、空段落；每次都有可见文本光标，需要时自动滚动（测试中 `scrollTop` 779→284→0→284→779） |
| 21:34 第 3 版：空段输入 `T` 再删除 | 保存为 `...\\n\\nT`；删除后 DB body 43 字符、尾部无 `&nbsp;`、无空 sentinel 标记 |
| 21:34 第 3 版：测试实例重载 | TinyMCE 正常初始化、无异常；纯文本内容不补空段 |
| 第 3 版用户验收（2026-12-21 21:49） | 用户在正式实例真实使用后确认“可以了” |
| 22:01 第 4 版：首行+图片+`<p>  </p>`+4 图+4 个 `<p>&nbsp;</p>` | 不追加 sentinel（8 块）；Down 停在图片后的空行，再 Down 停在首个 `&nbsp;` 行；Up 可返回；空行光标 17px |
| 22:01 第 4 版：首行+图片+`<p><br></p>`+图片 | 无 sentinel；Down 落到空行；`<p>&nbsp;</p>`/`<p><br></p>` 结尾不再补 sentinel |
| 22:01 第 4 版：首张图片后真实回车 | 新行插入图片后；Up 回首行、Down 回新行；连续 Down 经过后续空行；新行光标 17px |
| 22:01 第 4 版：图片结尾回归 | 仍追加 sentinel；Down/Up 正常；空段输入 `T` 保存、删除无 `&nbsp;` |
| 22:01 第 4 版：正式安装 | 22:01 替换为 `977ee796…b108`；API 200；22:03 同步完成；`check-local-mods` 9/9；第 4 版待用户验收 |
| 2026-12-22 第 5 版：清单首项后真实回车 | 空 `<li>` 生成；Up 首项、Down 空项、再 Down 下一项、Up 空项；不再跳过 |
| 第 5 版：空 `<li>` 光标 | 连续帧差 17px（x=547, y=212..228） |
| 第 5 版：回归 | 图片结尾 sentinel、空段落笔记、空段输入/删除无 `&nbsp;` 均通过 |
| 第 5 版：正式安装（c0a8） | 2026-12-22 10:42 换入 titlebar+v5 包；API 200；10:43:27 同步完成；`check-local-mods` 12/12；第 4/5 版待验收 |
| 2026-12-22 第 6 版：粘贴大图（异步加载） | 插入时 sentinel top=101、scrollTop=0；加载后无按键自动滚到底：sentinel top=454、scrollTop=1412、光标仍在 sentinel |
| 第 6 版：焦点在普通文本时图片加载 | 不抢滚动：scrollTop 保持 0、sentinel 仍在视口外、选区保持普通文本 |
| 第 6 版：末尾空行上按向下键 | 程序性把滚动设回顶部后按键，sentinel 重新滚入视野（scrollTop 0→1412） |
| 第 5 版回归（v6 下） | 清单首项真实回车后 Up/Down 进入空 check 项；图片结尾 sentinel Down/Up 正常 |
| 第 6 版：正式安装（a4dc） | 2026-12-22 14:14 换入；API 200；CSS/插件/同步正常；`check-local-mods` 14/14；第 4/5/6 版待验收 |
| 2026-12-22 第 7 版：末尾文字 Down（scrollTop 0/100/200） | 修复前停在 P offset=1；修复后全部落到 sentinel，`scrollTop` 0→1323/531 等 |
| 第 7 版：隐藏边界/图片选择 Down | 起点 P offset=1、P offset=2、P 1..2 时都落到 sentinel |
| 第 7 版：不误跳回归 | 从上一段按 Down 仍落在最后文字行，不跳过；sentinel Up/Down 循环正常 |
| 第 7 版：当前后续小节版本 | 从原最后文字按 Down 进入后面的 H1，不卡住 |
| 第 7 版：正式安装（d7a6） | 2026-12-22 20:25 换入；API 200；CSS/插件/同步正常；`check-local-mods` 16/16；第 4/5/6/7 版待验收 |
| 第 8 版：图片真实 load 的布局位移 | 修复前光标 y=991、视口 716，滚出视野；修复后 y=358、`scrollTop` 988→1621，光标可见 |
| 第 8 版：向下/向上矩阵回归 | 向下 35 条、向上/移位 8 条全部通过；含 scrollTop 0/200/1600+、text2→sentinel、p8→text2 |
| 第 8 版：空段/清单/Shift+Down | 空段落、空 checklist `<li>` 上下停靠保留；Shift+Down 不被接管；删除 sentinel 后立即 Down 会补回并落到 sentinel |
| 第 8 版：正式安装（a6f3） | 2026-12-23 22:44 换入；API 200；CSS/插件/同步正常；当时 `check-local-mods` 22/23；第 4/5/6/7/8 版待验收 |
| 第 8 版：合并安装（87d7） | 22:47:58 另一会话从共享树安装 `duplicate-open-copy`，包含 editor v8（块在官方 bundle 出现 1 次）；当时正式 `87d78c08…`；`check-local-mods` 23/23；Joplin 22:48:01 重启，API 200 |
| 第 8 版：合并安装（87d1） | 22:53 再安装 `duplicate-without-images` 后当前正式 `87d19494…`，`check-local-mods` 24/24；Joplin 22:53:38 重启，API 200 |
| 打包 | 文件列表 7653（无增删）；私有/临时正式 v8 asar `a6f3e921…`；当前正式 asar `87d1949401ea2c524c567c06d8f0d618e3df7e1fd3b6d6664f8aa934a7112ab3` |

产物 / 文件：

- `asar-trailing/patch-trailing.mjs`（非幂等；要求当前 bundle sha256 `8cbe645b…`；可从 argv[2] 指定新的 IME 基础解包树；读取 `insert-setup.js` 作为注入到 TinyMCE setup 的完整代码）
- `asar-trailing/insert-setup.js`（v9：空段 + 粘贴/恢复归一化 + DOM 锚定上下键/空段落/清单空项导航 + 末尾图片段落向下键落到 sentinel + 图片加载后重新滚入视野 + sentinel 判定 + 非空哨兵块不再被当作空哨兵，供重复应用）
- `asar-trailing/insert-setup-v4.js` / `insert-setup-v5.js` / `insert-setup-v6.js` / `insert-setup-v7.js` / `insert-setup-v8.js` / `insert-setup-v9.js`（各版注入代码，供增量匹配替换）
- `asar-trailing/patch-editor-current.mjs`（用法 `node patch-editor-current.mjs <树> [上一版注入文件]`；argv[3] 省略时为 v4；v5→v6 传 `insert-setup-v5.js`，v6→v7 传 `insert-setup-v6.js`，v7→v8 传 `insert-setup-v7.js`，v8→v9 传 `insert-setup-v8.js`；保留 titlebar 块）
- `asar-trailing/build-trailing-asar.mjs`（可选 argv[2] 源树、argv[3] 输出 asar、argv[4] 报告路径）
- `asar-trailing/build-current-asar.mjs`（按当前正式包的 unpackDir 规则构建私有/候选 asar，并核对条目列表无增删）
- `asar-trailing/patch-report.json`、`asar-trailing/build-report.json`、`asar-trailing/build-report-v5.json`、`asar-trailing/build-report-v6.json`、`asar-trailing/build-report-v7.json`、`asar-trailing/build-report-v8.json`
- `work/app-3.7.27-trailing.asar`（第 4 版独立 asar，sha256 `977ee796b2bd824b1c13d6371fb17bda21e4a8701a84d4f83953bd2334ebb108`，作为历史基线保留）
- `work/app-3.7.27-editor-v5.asar`（IME 基础 + editor v5 的独立 asar，sha256 `6874f9be5a68c19c29bb602abf56df4ea44eaa712acaa5ce0d9a3b086b35ea9d`）；源码树 `work/app-3.7.27-editor-v5-src/`
- `work/app-3.7.27-editor-v6.asar`（editor v6 安装时共享树副本 + 私有构建，sha256 `a4dc5a33d3cc14d204e451ddf321b13ba9b287843bbdc71f38e4689c8daaa198`；仅作 14:14 版本备份）；源码树 `work/app-3.7.27-editor-v6-src/`
- `work/app-3.7.27-editor-v7.asar`（editor v7 私有构建，sha256 `d7a696bd3480195b4c0bce21c2a6b0332b95d9a923183eb2ec42e9813c1d569a`）；源码树 `work/app-3.7.27-editor-v7-src/`
- `work/app-3.7.27-editor-v8.asar`（从正式 `4521137a…` 的干净解包树叠加 editor v8，sha256 `a6f3e92180e5057667d6bfad837c3c078389c2461a29d4e4a9904660fa8cd0df`，是 22:44 临时正式安装包；22:47 由合并包 `87d78c08…` 接替）；源码树 `work/app-3.7.27-editor-v8-src/`
- `work/app-3.7.27-trailing-src/`（共享树：titlebar/右键菜单/空列表项保留 + editor v8 + Note list 固定高度/缩略图刷新 + checklist 复制/粘贴 + 另一会话的 `duplicate-open-copy`、`duplicate-without-images`。当前正式包 `87d19494…` 就是这棵树在 22:53 的重打包，相对 editor v8 包 `a6f3e921…` 多 `duplicate-open-copy` 与 `duplicate-without-images`）。
- `backup/app-3.7.27-before-editor-v8-20261223-224345.asar`（第 8 版安装前正式 asar 备份，sha256 `4521137a…`）；对应共享树 bundle 备份 `backup/main-html.bundle.before-editor-v8-20261223-224345.js`（sha256 `dc5235b7…`，含 `duplicate-open-copy` 与 editor v7）。
- `backup/app-3.7.27-before-tail-down-20261222-202454.asar`（第 7 版安装前正式 asar 备份，sha256 `c978088b…`，含 editor v6/Note list 固定高度/checklist 复制粘贴）；对应共享树 bundle 备份 `backup/main-html.bundle.before-editor-v7-20261222-202454.js`（sha256 `5212649c…`）
- `backup/app-3.7.27-before-checklist-20261222-104157.asar`（第 5 版安装前正式 asar 备份，sha256 `47fa6813…`，含 titlebar + editor v4）；对应共享树 bundle 备份 `backup/main-html.bundle.before-editor-v5-20261222-104157.js`
- `backup/app-3.7.27-before-paste-scroll-20261222-141357.asar`（第 6 版安装前正式 asar 备份，sha256 `bdc12225…`，titlebar + empty-list-items + editor v5）；对应共享树 bundle 备份 `backup/main-html.bundle.before-editor-v6-20261222-141357.js`（sha256 `6471bf17…`）
- `asar-trailing/backup/app-3.7.27-before-trailing-20261221-210518.asar`（第 2 版安装前正式 asar 备份，sha256 `ef645eb9…`）
- `asar-trailing/backup/app-3.7.27-before-arrow-20261221-213351.asar`（第 3 版安装前正式 asar 备份，sha256 `12734997…`，含第 2 版末尾空段补丁）
- `asar-trailing/backup/app-3.7.27-before-emptyline-20261221-220102.asar`（第 4 版安装前正式 asar 备份，sha256 `7b02e0e8…`，含第 3 版）
- `asar-trailing/backup/test-app-asar-before.asar`（测试机旧 asar）
- `blink-patched/`：第 2 版尾随空段落里的 17px 闪烁光标帧；`blink-final-sentinel/`：第 3 版尾随空段里的 17px 闪烁光标帧（x=521, y=709..722）；`blink-blank-p2/`、`blink-blank-p4/`：第 4 版空格/`&nbsp;` 空行光标帧；`blink-newline-p2/`：第 4 版“图片后回车新建行”的光标帧；`blink-empty-checklist-v5/`：第 5 版清单空 `<li>` 里的 17px 闪烁光标帧（x=547, y=212..228）

安装记录：

- 2026-12-21 21:05:18 确认官方 asar hash 仍为 `ef645eb9…`（未与其他补丁冲突）并备份；停正式 Joplin；替换 app.asar 为 `12734997…`。
- 21:06:56 通过 `Start-Process Joplin.exe --profile ...` 重启；API 200；21:07:02 `app/set up custom CSS` 完成；21:07:02–03 全部插件启动；21:07:03 同步开始。
- 21:33:51 确认正式 asar 为 `12734997…`（第 2 版末尾空段补丁），备份为 `asar-trailing/backup/app-3.7.27-before-arrow-20261221-213351.asar`；停正式 Joplin（PID 160984）；替换为第 3 版 `7b02e0e8…`。
- 21:34:05 重启正式 Joplin（PID 228320）；API 200；21:34:12 插件正常启动、同步开始。正式笔记「可灵4.5实测」在 21:27:12 被用户更新后仍以图片结尾，body 1639 字符、尾部无 `&nbsp;`；重启未改其内容。
- 21:35:07 本轮同步完成；21:36:47 的下一轮计划同步 21:37:51 完成；`node work/local-mods/check-local-mods.mjs` 9/9 通过（第 3 版 asar 已登记，检测标记含 `joplinNormalizeHiddenEnd`、`joplinCorrectArrow`）。
- 21:49 用户在正式实例实际使用笔记「可灵4.5实测」后确认“可以了”，第 3 版通过验收。
- 22:01:53 第 4 版安装：确认正式 asar 为 `7b02e0e8…`（第 3 版），备份为 `asar-trailing/backup/app-3.7.27-before-emptyline-20261221-220102.asar`；停正式 Joplin（PID 69076）；替换为 `977ee796…`；重启（PID 153980）；API 200；22:02:10 `app/set up custom CSS` 完成、22:02:11 插件启动/同步开始；22:03:24 同步完成。
- 第 4 版安装后 `node work/local-mods/check-local-mods.mjs` 9/9 通过（标记增加 `joplinIsEmptyBlock`、`joplinEmptyBlockForSelection`）；正式笔记「美术设计灵感」body 仍 321 字符、更新于 21:51:54、以空行结尾且未改内容；第 4 版待用户验收。
- 2026-12-22 10:41:57 确认官方 asar 为 `47fa6813…`（titlebar + editor v4），备份为 `asar-trailing/backup/app-3.7.27-before-checklist-20261222-104157.asar`；在共享树 `work/app-3.7.27-trailing-src` 上用 `patch-editor-current.mjs` 把 editor v4 块替换为 v5，titlebar 块保留；`build-titlebar-asar.mjs` 生成 `c0a81d10…`（条目 6354 / unpacked 50，文件列表无变化）。
- 10:42:23 安装 `c0a81d10…` 并启动正式 Joplin；API 200；10:42:30 `app/set up custom CSS` 完成、10:42:31 插件启动/同步开始；10:43:27 同步完成；`check-local-mods` 12/12（editor 标记增加 `joplinBlockTag`；titlebar/context-menu 等同时通过）；第 4/5 版待用户验收。
- 期间另一会话在持续更新 titlebar/右键菜单，并加入了 empty-list-items；到 14:13 共享树为 titlebar + empty-list-items + editor v5，正式包为 `bdc12225…`。
- 2026-12-22 14:13:57 确认正式 asar 为 `bdc12225…`，备份为 `asar-trailing/backup/app-3.7.27-before-paste-scroll-20261222-141357.asar`；共享树 bundle 同时备份为 `backup/main-html.bundle.before-editor-v6-20261222-141357.js`（sha256 `6471bf17…`）。
- 在共享树上运行 `patch-editor-current.mjs work/app-3.7.27-trailing-src insert-setup-v5.js` 把 editor v5 块替换为 v6（保留 titlebar/empty-list-items 块），`node --check` 通过；运行 `work/journal-fix/build-asar.mjs` 得到正式包 `a4dc5a33…`（条目 6354 / unpacked 50，文件列表无变化；与私有测试包 `work/app-3.7.27-editor-v6.asar` 同 hash）。
- 14:14 安装 `a4dc5a33…` 并停正式 Joplin；第一次启动因单实例竞争立即退出，14:14:39 重试启动成功；API 200；14:14:45 `app/set up custom CSS` 完成、14:14:46 插件启动、14:14:48 同步开始；14:15:43 同步完成；`check-local-mods` 14/14（标记增加 `joplinOnImageLoad`）；第 4/5/6 版待用户验收。
- 2026-12-22 20:24:54 确认正式 asar 为 `c978088b…`，备份为 `asar-trailing/backup/app-3.7.27-before-tail-down-20261222-202454.asar`；共享树 bundle 备份为 `backup/main-html.bundle.before-editor-v7-20261222-202454.js`（sha256 `5212649c…`）。
- 在共享树上运行 `patch-editor-current.mjs work/app-3.7.27-trailing-src insert-setup-v6.js` 把 editor v6 块替换为 v7；`node --check` 通过。运行当前正式构建脚本 `work/checklist-style/build-asar.mjs` 得到 `d7a696bd…`（条目 6354 / unpacked 50，文件列表无变化；与私有测试包 `work/app-3.7.27-editor-v7.asar` 同 hash）。
- 20:25 安装 `d7a696bd…`；第一次启动因单实例竞争立即退出，20:25:55 重试启动成功（PID 78296）；API 200；20:26:08 `app/set up custom CSS` 完成、20:26:08–11 插件启动、20:26:09 同步开始；20:27:29 同步完成；`check-local-mods` 16/16（editor 标记增加 `joplinSelectionTailTextEmpty`）；第 4/5/6/7 版待用户验收。
- 2026-12-23 22:43:45 确认正式 asar 为 `4521137a…`，备份为 `asar-trailing/backup/app-3.7.27-before-editor-v8-20261223-224345.asar`；共享树 bundle（含另一会话尚未安装的 `duplicate-open-copy`）备份为 `backup/main-html.bundle.before-editor-v8-20261223-224345.js`。
- 从正式 `4521137a…` 干净解包树（`work/app-3.7.27-editor-v8-src`）用 `insert-setup-v7.js` 增量替换为 editor v8；`node --check` 通过；`build-current-asar` 得到 `a6f3e921…`（文件列表 7653，无增删；临时正式安装同 hash）。之后也把共享树（含 `duplicate-open-copy`）的 editor v7 块替换为 v8，保留该会话的功能。
- 22:44 安装 `a6f3e921…`（旧进程 CloseMainWindow 超时后强制停止，PID 213732）；22:44:39 启动成功（PID 225968）；API 200；22:44:46 `app/set up custom CSS` 完成、插件启动；22:44:47 同步开始、22:45:03 完成；`check-local-mods` 22/23（仅 `duplicate-open-copy` 尚未安装；editor 标记增加 `joplinRefreshOldLine`）。
- 22:47:58 另一会话从共享树构建并安装 `duplicate-open-copy`（当时正式 asar `87d78c08…`，含 editor v8 的完整测试块，出现 1 次）；Joplin 22:48:01 重启（PID 206048）；API 200；`check-local-mods` 23/23。
- 22:48 另一会话安装从共享树重打包的 `87d78c08…`（editor v8 + `duplicate-open-copy`），`check-local-mods` 23/23；详见 `work/duplicate-open-copy-2026-12-23/README.md`。
- 22:53 同一会话从共享树安装 `duplicate-without-images`，当前正式 `87d19494…`，`check-local-mods` 24/24；详见 `work/duplicate-without-images-2026-12-23/README.md`。
- 回滚：停 Joplin，把 `asar-trailing/backup/app-3.7.27-before-editor-v8-20261223-224345.asar` 复制回 `resources/app.asar`，重启（撤回到 editor v7）；再往前用 `app-3.7.27-before-tail-down-20261222-202454.asar`（editor v6）、`app-3.7.27-before-paste-scroll-20261222-141357.asar`（editor v5）、`app-3.7.27-before-checklist-20261222-104157.asar`（titlebar + editor v4）、`app-3.7.27-before-emptyline-20261221-220102.asar`（第 3 版，无标题栏）、`app-3.7.27-before-arrow-20261221-213351.asar`（第 2 版）或 `app-3.7.27-before-trailing-20261221-210518.asar`（原 CSS 修复，无 app.asar 末尾补丁）。不需要改 DB/设置。Joplin 更新会覆盖补丁；重做顺序见 `本地魔改事项.md` / `运维手册.md` 第 5 节。

限制：

- 只在最后一个以对象结尾的块后补 sentinel；不改变笔记 Markdown 本身；空/空白段落、清单空 `<li>` 只作为上下键停靠点，不会增删用户已有的空段落/空项。Joplin 会把完全空的 checklist 项保存为缩进空行（不是 `- [ ]`）；本补丁只修编辑器内导航，不改该保存格式。
- 如果最后的内容以文本/空行结尾，本来就有可编辑行，不会补空段落。
- 如果末尾是 `<a><img></a>`，函数会递归识别并补空行；直接图片旁的行内光标问题由 `userstyle.css` 的块级图片规则处理，链接包裹的图片不在该 CSS 选择器内，但点击下方有 sentinel 空行可用。
- 上下键修正只在 TinyMCE 默认移动结果落在无行盒位置（图片前后、末尾空段）、sentinel 或空叶块（含清单空 `<li>`）时重定位；已经在正常文本行内的上下移动保持默认。`joplinUpdateOldLine` 在 `joplinPendingArrow` 期间冻结旧行，避免箭头落下后被 NodeChange 当成新的出发行。Shift/Ctrl/Alt 组合键与 IME 组合期间不介入。
- 空/空白段落会成为上下键停靠点并逐行经过；一篇笔记里如果有多个空行，需要逐行按上下键，不会直接跳过。 
- 图片异步加载后的可见性只针对 `IMG` 且在 sentinel 前的末尾块内；如果选区在该末尾块内（包括普通文字行），会把光标行重新滚入视野；文档其它位置图片加载不触碰滚动。iframe/视频等其它异步对象的尺寸变化不会触发该滚动。
- 如果图片加载发生在文档更早的段落、而光标位于末尾块，仍可能把光标顶出视口而未被本版重滚覆盖（本版只覆盖末尾块内图片加载）。当前用户笔记的两次“倒数第二/最后的图片”都在末尾段内，已覆盖。
- v7 的末尾向下键兜底要求 keydown 起点在末尾块内且其后已无文字；从末尾段落最开头的元素边界（文字之前）按向下键仍未单独处理。当前用户场景（最后文字行、图片前/后边界、图片选择）已覆盖。
- 用户 22:19 所述的“几秒后 / 按 Alt 又正常”没有按真实用户操作逐帧复现；已复现的两类机制（滚动/隐藏边界的落点失准、图片加载后的布局位移）都能产生相同症状。若再次出现，先看光标是否其实在视口外，或是否处于中文输入法候选/编辑器失焦状态。
- 鼠标点在正文中间图片边界的隐藏位置没有单独归一化；本补丁的 `joplinNormalizeHiddenEnd` 只处理最后一个以对象结尾的段落末尾。当前用户场景（笔记末尾图片、粘贴图片、图片间空行、粘贴大图异步加载）已覆盖。
- 依赖 Chromium 的 `caretRangeFromPoint`/`getClientRects`/`selectionchange` 和 TinyMCE 的 `selection`/`NodeChange` 行为；升级 Joplin 或 TinyMCE 后需要重新验证。
- 只影响桌面 Rich Text 编辑器；Markdown 编辑器、查看器和移动端不受影响。

### 2026-12-30 第 9 版补充：末尾哨兵空段被输入/粘贴填充后不再被当作空哨兵

用户反馈图文日记（一行字 → 一张图 → 一行字 → 一张图）在编辑过程中：粘贴图片后按向下键，光标到了最后一行，但视口（镜头）经常没有跟过去；继续打字时视口又能切到光标；再粘贴图片仍有同样问题；此时用上下键切换光标，视口也不能稳定显示光标所在行；过一段时间/重新载入后恢复正常。

根因：`joplinGetSentinel()` 只检查最后一个块是否带 `data-joplin-trailing-sentinel="1"`，不检查它是否仍为空。用户在末尾“兜底空行”（sentinel）里输入文字或粘贴图片后，这个块带着哨兵标记变成有内容的普通块，但 `joplinGetSentinel()` 仍返回它：

- `joplinEnsureTrailingParagraph()` 认为已有哨兵，不再补新的空行；粘贴的图片仍落在这个带标记的块里，图片后没有可编辑行，光标停在无行盒的隐藏边界；
- `joplinNormalizeHiddenEnd()` / `joplinSelectionTailTextEmpty()` / `joplinOnImageLoad()` 都把这个带图/文字的块当成“末尾空行”，无法把光标归一化到真正的空行，也不再把图片加载后的行滚回视野；
- `joplinCorrectArrow()` 也把它当 sentinel：向下键走 `oldLine.sentinel` 早退，只滚动整块矩形（大图时滚到图片中部），上下键落点和滚动因此不稳定。

打字时浏览器自身会把新建的可视文字滚入视野，所以“打字又好”；保存/重载后 Markdown 不保留该属性、哨兵重新生成，所以“过一段时间又正常”。

修复：`joplinGetSentinel()` 增加 `joplinIsEmptyBlock(last)` 条件，只有仍为空的末尾哨兵才算哨兵；非空哨兵块保留原标记（若用户把内容删空，仍按空哨兵在保存前剔除），`joplinEnsureTrailingParagraph()` 看到最后块以对象结尾时会立即再补一个新的空哨兵，后续 `joplinNormalizeHiddenEnd()` 把隐藏光标移入该新空行并滚动可见；`NodeChange`/`keydown`/图片 `load` 都会触发补行。改动字面量只有 `joplinGetSentinel()` 中的 `&&joplinIsEmptyBlock(last)`。

教训：带标记的“空哨兵/占位段”只在它仍为空、仍为末尾时有效；用户把兜底空行当输入区（输入文字、粘贴图片）是主路径，必须在每次读取标记时校验条件并在需要时重建空哨兵，而不是只在 `init`/`SetContent` 补一次。复现与回归都要覆盖“占位段被内容填充后”的过渡态；同一处失效会同时表现成补行、归一化、图片加载滚动和上下键四个功能的问题。

验证（隔离实例：当前正式 3.7.27 asar 解包树 + `insert-setup-v9.js`，候选包 sha256 `901202ee…`，条目 7653 无增删；测试环境与正式 profile 分离，`sync.target=0`）：

| 检查 | 结果 |
| --- | --- |
| 在末尾哨兵空行里粘贴图片（`insertContent`，与 Joplin onPaste 同路径） | 修复前：图片留在带哨兵标记的最后一块内、选区停在无行盒边界、向下键不补新行也不滚到底；修复后：该块不再被当作空哨兵，其后追加新的空哨兵，选区进入新空哨兵，`scrollTop=scrollMax`，光标可见 |
| 粘贴图片延迟加载（先无 src 后恢复） | 新哨兵保留且图片 `load` 后仍可见，`scrollTop` 随图片加载增大并滚到底（最终等于 `scrollMax`，测试中 810→1343） |
| 一行字 + 一张图的交替结构：Up/Down × 起点 × 顶部/中部/底部 | 30/30 光标可见（选区矩形或空块矩形在视口内） |
| 真实笔记形状（每段文字 + 2 张内联图）：Up/Down 矩阵 | 48/48 光标可见；末尾哨兵中粘贴图片后出现新空哨兵并滚到底 |
| 在哨兵空行输入 `X` 再退格删除 | 块保留空哨兵标记，`getContent()` 末尾 `&nbsp;` 仍被保存正则剔除（不写入多余空行） |
| 图片日期脚注 `data-pending` → 解析显示（栏高增加） | 滚动锚定使新哨兵保持可见（`scrollTop` 1305→1343） |

正式安装：2026-12-30 13:32 停 Joplin，把 `work/editor-focus-20261230/app-3.7.27-editor-focus-v9.asar` 复制到 `D:\Program\Joplin\resources\app.asar`（sha256 `901202eec69a0dd97e30507e4b5f1efcd3a813972dac815d98f1df75e40700ba`；安装前 `fdbd2a9f…` 已备份到 `work/editor-focus-20261230/backup/app.asar-before-editor-v9-20261230.asar`），重启后 API 200，`check-local-mods` 39/39，日志显示自定义 CSS 加载。回滚：停 Joplin，把该备份复制回 `resources/app.asar` 并重启。第 9 版待用户验收。
