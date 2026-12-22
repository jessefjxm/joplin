# 富文本编辑器：空行高度与光标修复（2026-12-21）

适用：Joplin 3.7.27，`D:\Program\Joplin\JoplinProfile`。  
状态：**已写入正式 profile 的 `userstyle.css`；用户 2026-12-21 20:48:05 已重启 Joplin，启动日志显示 `app/set up custom CSS` 已执行。**  
续修：**笔记最后是图片时点击下方空白没有光标、粘贴图片后光标不可见、上下键落到隐藏位置、空段落无法停靠**，已由 app.asar 补丁修复并安装（2026-12-21 22:01 第 4 版，asar sha256 `977ee796…b108`）；用户 2026-12-21 21:49 确认第 3 版可用，第 4 版待验收。见文末“第二个问题”。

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

## 第二个问题：笔记最后是图片时，点击下方空白没有光标 / 时好时坏（2026-12-21 22:01 第 4 版 app.asar 补丁）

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
| 打包 | 条目 6354 / unpacked 50，与安装前一致；第 4 版 asar sha256 `977ee796…b108` |

产物 / 文件：

- `asar-trailing/patch-trailing.mjs`（非幂等；要求当前 bundle sha256 `8cbe645b…`；读取 `insert-setup.js` 作为注入到 TinyMCE setup 的完整代码）
- `asar-trailing/insert-setup.js`（空段 + 粘贴/恢复归一化 + 上下键/空段落导航 + sentinel 判定代码，供重复应用）
- `asar-trailing/build-trailing-asar.mjs`
- `asar-trailing/patch-report.json`、`asar-trailing/build-report.json`
- `work/app-3.7.27-trailing.asar`（第 4 版 asar，sha256 `977ee796b2bd824b1c13d6371fb17bda21e4a8701a84d4f83953bd2334ebb108`）
- `work/app-3.7.27-trailing-src/`（解包并打好补丁的树）
- `asar-trailing/backup/app-3.7.27-before-trailing-20261221-210518.asar`（第 2 版安装前正式 asar 备份，sha256 `ef645eb9…`）
- `asar-trailing/backup/app-3.7.27-before-arrow-20261221-213351.asar`（第 3 版安装前正式 asar 备份，sha256 `12734997…`，含第 2 版末尾空段补丁）
- `asar-trailing/backup/app-3.7.27-before-emptyline-20261221-220102.asar`（第 4 版安装前正式 asar 备份，sha256 `7b02e0e8…`，含第 3 版）
- `asar-trailing/backup/test-app-asar-before.asar`（测试机旧 asar）
- `blink-patched/`：第 2 版尾随空段落里的 17px 闪烁光标帧；`blink-final-sentinel/`：第 3 版尾随空段里的 17px 闪烁光标帧（x=521, y=709..722）；`blink-blank-p2/`、`blink-blank-p4/`：第 4 版空格/`&nbsp;` 空行光标帧；`blink-newline-p2/`：第 4 版“图片后回车新建行”的光标帧

安装记录：

- 2026-12-21 21:05:18 确认官方 asar hash 仍为 `ef645eb9…`（未与其他补丁冲突）并备份；停正式 Joplin；替换 app.asar 为 `12734997…`。
- 21:06:56 通过 `Start-Process Joplin.exe --profile ...` 重启；API 200；21:07:02 `app/set up custom CSS` 完成；21:07:02–03 全部插件启动；21:07:03 同步开始。
- 21:33:51 确认正式 asar 为 `12734997…`（第 2 版末尾空段补丁），备份为 `asar-trailing/backup/app-3.7.27-before-arrow-20261221-213351.asar`；停正式 Joplin（PID 160984）；替换为第 3 版 `7b02e0e8…`。
- 21:34:05 重启正式 Joplin（PID 228320）；API 200；21:34:12 插件正常启动、同步开始。正式笔记「可灵4.5实测」在 21:27:12 被用户更新后仍以图片结尾，body 1639 字符、尾部无 `&nbsp;`；重启未改其内容。
- 21:35:07 本轮同步完成；21:36:47 的下一轮计划同步 21:37:51 完成；`node work/local-mods/check-local-mods.mjs` 9/9 通过（第 3 版 asar 已登记，检测标记含 `joplinNormalizeHiddenEnd`、`joplinCorrectArrow`）。
- 21:49 用户在正式实例实际使用笔记「可灵4.5实测」后确认“可以了”，第 3 版通过验收。
- 22:01:53 第 4 版安装：确认正式 asar 为 `7b02e0e8…`（第 3 版），备份为 `asar-trailing/backup/app-3.7.27-before-emptyline-20261221-220102.asar`；停正式 Joplin（PID 69076）；替换为 `977ee796…`；重启（PID 153980）；API 200；22:02:10 `app/set up custom CSS` 完成、22:02:11 插件启动/同步开始；22:03:24 同步完成。
- 第 4 版安装后 `node work/local-mods/check-local-mods.mjs` 9/9 通过（标记增加 `joplinIsEmptyBlock`、`joplinEmptyBlockForSelection`）；正式笔记「美术设计灵感」body 仍 321 字符、更新于 21:51:54、以空行结尾且未改内容；第 4 版待用户验收。
- 回滚：停 Joplin，把 `asar-trailing/backup/app-3.7.27-before-emptyline-20261221-220102.asar` 复制回 `resources/app.asar`，重启（撤回到第 3 版，保留末尾图片/粘贴修复）；如需回到更早版本，依次用 `app-3.7.27-before-arrow-20261221-213351.asar`（第 2 版）或 `app-3.7.27-before-trailing-20261221-210518.asar`（原 CSS 修复）。不需要改 DB/设置。Joplin 更新会覆盖补丁；重做顺序见 `本地魔改事项.md` / `运维手册.md` 第 5 节。

限制：

- 只在最后一个以对象结尾的块后补 sentinel；不改变笔记 Markdown 本身；空/空白段落只作为上下键停靠点，不会增删用户已有的空段落。
- 如果最后的内容以文本/空行结尾，本来就有可编辑行，不会补空段落。
- 如果末尾是 `<a><img></a>`，函数会递归识别并补空行；直接图片旁的行内光标问题由 `userstyle.css` 的块级图片规则处理，链接包裹的图片不在该 CSS 选择器内，但点击下方有 sentinel 空行可用。
- 上下键修正只在 TinyMCE 默认移动结果落在无行盒位置（图片前后、末尾空段）、sentinel 或空段落时重定位；已经在正常文本行内的上下移动保持默认。Shift/Ctrl/Alt 组合键与 IME 组合期间不介入。
- 空/空白段落会成为上下键停靠点并逐行经过；一篇笔记里如果有多个空行，需要逐行按上下键，不会直接跳过。 
- 鼠标点在正文中间图片边界的隐藏位置没有单独归一化；本补丁的 `joplinNormalizeHiddenEnd` 只处理最后一个以对象结尾的段落末尾。当前用户场景（笔记末尾图片、粘贴图片、图片间空行）已覆盖。
- 依赖 Chromium 的 `caretRangeFromPoint`/`getClientRects`/`selectionchange` 和 TinyMCE 的 `selection`/`NodeChange` 行为；升级 Joplin 或 TinyMCE 后需要重新验证。
- 只影响桌面 Rich Text 编辑器；Markdown 编辑器、查看器和移动端不受影响。
