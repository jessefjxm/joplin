# PC 桌面端 Soft Card 主题

适用于官方 Joplin Desktop **3.7.27**、profile `D:\Program\Joplin\JoplinProfile`。不改 `app.asar`、不改数据库、不改同步和现有 `app.asar` 本地魔改。

## 文件

- `userchrome.css`：桌面主界面主题（侧栏、笔记列表卡片、编辑器外壳、设置页、对话框、按钮与输入框）。
- `userstyle.modern.css`：附加到现有 `userstyle.css` 后面的阅读/编辑排版样式。
- `apply.ps1`：关闭 Joplin 后安装，首次运行自动保存基线备份。
- `rollback.ps1`：关闭 Joplin 后恢复基线 CSS。
- `screenshots/`：隔离 profile 实测截图（使用约 1.2 万篇测试数据的桌面实例；左侧文件夹是测试 profile 的默认图标，正式 profile 会显示自己的 Twilight 图标）。
- `variants/userchrome.flat-v9.css`：不含渐变/毛玻璃的平面版（由当前 v9 生成，除外观外包含全部修复）；`flat-v8.css`、`flat-v7.css`、`flat-v6.css`、`flat-v5.css`、`flat-v4.css` 和 `flat-v2.css` 为历史版本。想回退外观时把想要的版本复制为 profile 的 `userchrome.css` 并重启即可。

## 安装

1. 完全退出 Joplin（包括托盘图标）。
2. 在 PowerShell 运行：

   ```powershell
   cd 'D:\工作综合区\joplin-migration\modern-card-ui-2026-12-21\desktop'
   # 默认 profile 是 D:\Program\Joplin\JoplinProfile
   .\apply.ps1
   ```

   如 profile 不在默认位置，传 `-ProfileDir '...'`。
3. 重新启动 Joplin。主题会跟随 Joplin 的浅色/深色主题切换。
4. 如果 profile 已有另一套 `userchrome.css`，脚本会拒绝覆盖；确认要替换时加 `-Force`。

## 回滚

关闭 Joplin 后运行：

```powershell
.\rollback.ps1
```

脚本会恢复 `apply.ps1` 首次运行时保存的 `backups\baseline`：还原原来的 `userstyle.css`，并在原来没有 `userchrome.css` 时把当前文件送入回收站。随后重启 Joplin。

## 验证情况

- 在隔离 profile 中通过 `--alt-instance-id modernui-test` 与独立 `--remote-debugging-port` 启动 Joplin 3.7.27；未使用正式 profile。
- 浅色与深色主题均验证了主界面、设置页、对话框和 Rich Text 编辑器；通过 CSS 容器查询读取 `--joplin-appearance`，未修改任何设置。
- `.mce-content-body.jop-tinymce` 的正文颜色遵循 Joplin 主题；修复了深色模式下正文标题对比度不足的问题。
- 保留了原 `userstyle.css` 的富文本行高、空行和图片光标规则；`apply.ps1` 只在文件末尾追加/更新标记块。
- 未进行 app.asar 或数据库改动；正式 profile 于 2026-12-21 22:14 安装并重启，v2 修订于 22:56 更新，v3 修订于 23:27 更新，v4 修订于 23:50 更新，v5 修订于 2026-12-22 08:07 更新，v6 修订于 2026-12-22 09:29 更新（含侧栏树干留白收紧；异步缩略图插件同时验证），v7 修订于 2026-12-22 09:36 更新（编辑器首行/行高/段距收紧），v8 修订于 2026-12-22 10:03 更新（自绘窗口标题栏、checklist 缩进、note-list 边缘修复），v9 修订于 2026-12-22 10:24 更新（标题栏图标/应用名、固定布局防上滚、同步区折叠、空 spacer 移除）。临时调试端口验证后关闭并正常重启；剪藏 API 返回 200；运行 `node work\local-mods\check-local-mods.mjs` 的结果是 **10/10 项正常**（新增 `soft-card-theme` 项）。隔离测试 profile 已补装正式 profile 的本地插件并启用 `folder-children` 1.2.0，用于验证插件注入的 `< 文件夹` 标题栏与相关布局。
- 正式 profile 的原 `userstyle.css`（811 字节）和“原 `userchrome.css` 不存在”状态保存在 `backups/baseline/`，可用 `rollback.ps1` 恢复。

## v2 修订（2026-12-21 晚）

针对正式使用反馈调整：

- 侧栏改用比卡片更深的浅灰底色；同步按钮及图标文字重新设为主题文字色，文件夹计数恢复可见。
- 新建笔记/待办与搜索/排序两行的外层重复 padding 去掉，窄窗口下与笔记卡片左边缘对齐、行高收紧。
- 笔记列表右侧不再额外留 `padding-right`，并把滚动条收窄到 8px，使“少记录不出现滑块”时左右留白接近（约 8/9px）。
- 标题栏不再叠加额外左右 padding；标题输入聚焦改为内嵌焦点轮廓，上下边框不会被裁掉。
- 标签选择器里的 react-select 英文 `No options` 通过 CSS `::after` 显示为“无选项”（不修改 app.asar；无障碍文本仍是英文）。
- 笔记本标题栏/侧栏项目聚焦时使用主题浅色底和蓝色描边，避免出现黑底照不亮文字。
- 原生标题栏与菜单栏合并没有做（纯 CSS 无法实现）；见下文的轻量替代建议。

## v3 修订：带本地插件的界面与 PC 渐变/毛玻璃（2026-12-21 晚）

隔离测试实例已补装正式 profile 的本地插件（至少 `local.joplin.folder-children` 1.2.0），使文件夹标题栏等注入内容与正式环境一致后验证：

- **图1 缝隙**：`rli-noteList` 右侧 5px 是 Joplin 给调整分栏宽度保留的 handle 区。此前它是笔记列表底色，挨着编辑器白底看起来像一条缝；现在改为半透明玻璃（与编辑器同色），只保留 1px 分隔线。
- **图2 搜索/排序区整体收紧**：范围按钮（“全局 / 当前笔记本”）取消固定 86px 最小宽度，改为内容自适应、30px 高；搜索条统一为 36px 高；两个排序按钮改成各自 36×36 的圆角按钮，间距 6px，上下左右对齐，不再挤在一起或顶部对齐。窄窗口也验证过。
- **图3 同步区**：同步报告正文（`#sync-report` 内的白字）改为主题灰字并取消 0.5 透明度；底部同步区加白色玻璃底、顶部边框和阴影，与上方列表有清楚边界。
- **图4 笔记本聚焦**：根因是 Joplin 原 `--joplin-selected-color2` 为 `#131313`，且侧栏项目的 `-selected` / `-selected-primary` 类未被旧规则覆盖。现在在侧栏覆盖这些变量与 class，聚焦/选中都使用圆角浅色底 + 蓝色描边；标签图标改为主题灰，不再发白。
- **带返回箭头的文件夹标题**：`#fc-folder-header` 由 `folder-children` 插件注入；已将其改成与主题一致的 32px 行高、对称上下间距、透明底与细分隔线，并统一返回按钮的 hover/focus。
- **渐变/毛玻璃**：仅在 PC 生效（`userchrome.css` 末尾 `Ambient glass skin` 段）：
  - 淡紫/蓝/粉环境渐变铺底（v3 初版曾做 38 秒缓慢漂移；v4 为列表性能改为静态）；
  - v3 初版在侧栏、笔记列表、编辑器三块大表面使用半透明底 + `backdrop-filter`；v4 为解决长列表滚动卡顿，改为只有编辑器保留 `backdrop-filter`，侧栏/笔记列表改为静态半透明玻璃，并移除连续背景漂移；
  - 卡片、搜索条、排序按钮、新建待办等改为半透明白/玻璃描边，选中卡片为半透明蓝；
  - 深色模式单独调了更明显的蓝/紫氛围与玻璃透明度；
  - Rich Text 的 iframe 背景也改为透明，让渐变进入正文区。Markdown 阅读器 / 设置页仍保持可读的实色表面。
- 平面版与历史变体见 `variants/`。

## v4 修订（2026-12-21 深夜）

- 搜索范围按钮激活时视觉文字由“当前笔记本”缩短为“当前”（`aria-label`/`title` 仍保留完整说明）；搜索区只保留外层一条蓝色焦点边框，输入框/按钮不再叠加内部焦点环。
- “全部笔记”图标颜色修正（`icon-notes`）；这是之前发白的另一处。
- 侧栏分区间距项（`sidebar-spacer-item`）不再套用列表项 hover/圆角背景，并设为 `pointer-events:none`，消除左下角空白白条。
- 侧栏标题/标签头在 `:focus`、`:focus-visible`、`:focus-within`、`:active` 下统一为圆角玻璃底 + 蓝色描边；同时覆盖 Joplin 的 `--joplin-selected-color2` / `--joplin-background-color-hover2`，不再出现直角灰块。已在正式 profile 临时调试端口下真实 hover/click 验证。
- 修复 TinyMCE 在 `userchrome.css` 之后注入的白色 iframe 背景：用 `#react-root ... .tox-edit-area__iframe` 更高优先级把 iframe/编辑区设为透明，这样文件加载重启后也能显示渐变（之前只在注入测试时生效）。正式 profile 已确认 iframe 背景为透明。
- 编辑器内容容器与标题栏取消左侧 8px 内缩，标题文字用输入框内边距保持缩进；编辑器面板与垂直分隔线对齐。
- 滚动条恢复为 10px 宽。
- 列表性能：去掉背景漂移动画，并移除了侧栏和笔记列表的 `backdrop-filter`；卡片半透明且更通透，大列表滚动时只剩编辑器面板有静态模糊。长文件夹若仍慢，需要查 Note list Preview 缩略图/虚拟列表补丁。
- 玻璃版浅色下的白色层比例略降（编辑器/列表 0.38、卡片 0.52），让便签卡片和正文区也能看到渐变。

## v5 修订（2026-12-22 上午）

- 浅色环境渐变改为偏白：移除了右下粉色和暖橙层，右上蓝色明显减淡，只保留左上淡蓝和整体近白底，避免影响白底黑字的笔记阅读。
- 长列表卡顿排查：已定位到 **Note list Preview 插件的缩略图即时生成**，不是主题 CSS。
  - 插件日志在切换含图片的文件夹时刷出成百条 `genResourcePreviewImage ... The source image cannot be decoded.`；这些是 12MP WebP 大量并发解码失败、失败不缓存而重复触发。
  - 正式版改为**异步后台生成**：`work/notelistpreview-dynamic-async.jpl`。渲染时只给已有缩略图，缺失项进入后台单任务队列；队列限流、切换文件夹清空旧队列。正式 profile 切换 `2026年` 后 CPU 低占用，缩略图缓存数量持续增加；新缩略图会在条目下一次重绘时显示（用户允许延迟）。
  - 详情、备份与后续立即刷新方案见 `work/notelist-dynamic-README.md`。已登记自检项。

## v11 / userstyle modern 修订（2026-12-22 13:36）

- 普通无序/有序列表的顶部缩进与 checklist 一样修到左边线：`ul, ol { margin-left: 0; padding-left: 1.3em; }`，嵌套列表 `li > ul / li > ol { margin-left: 2em; }`。
- 之前普通列表同时受 Joplin 默认 `margin-left: 1.7em` 和主题 `padding-left: 1.45em` 影响，圆点/编号比正文多缩进约 2 个汉字；checklist 已在 v8 单独把 `margin-left` 归零，这次补齐其余列表。
- 只改 `userstyle.modern.css` 的富文本规则；checklist 规则不变。验证（隔离 profile）：标题左边界 30px、`ul` 左边界 30px、一级列表文字 49.5px、二级列表文字 99px（每级 2em）；圆点/编号紧贴标题左边线。截图 `work/journal-fix/list-final.png`。
- 正式 profile 已重启加载（`app/set up custom CSS` 日志 13:35:27）。若以后只看到 Markdown 查看器缩进，那是查看器另一套 `#rendered-md` 样式，目前未改。
- 经验与教训汇总见 `经验心得.md` 7.9。

## v12 / v13 / userstyle modern 修订（2026-12-22 17:40）

- v12：嵌套清单的完成态只作用于当前 `<li>` 自身（使用 50% text fill 的 `color-mix`），父项已完成时不再把未完成的子项一起带灰，嵌套的已完成项也不会二次变浅。
- v13：粘贴产生的多个相邻顶层清单列表（如连续的 `ul.joplin-checklist`）之间取消额外的上下 margin；用 `:has(+ ul/ol.joplin-checklist)` 和相邻选择器只在两个列表相邻时生效，不影响列表与段落/标题的间距。
- 验证（隔离 profile）：相邻清单列表的垂直 gap 由 9.8px 降到 4.5px，与同一列表内 li 间距一致；最后一个列表的 bottom margin 保持 9.75px。正式 profile 的 `userstyle.css` 当前 sha256 `6824e83c…`；细节见 `work/checklist-style/README.md`。

## v10 / userstyle modern 修订（2026-12-22 11:10）

- 嵌套 checklist 的 `ul.joplin-checklist` 不再保留默认上下 margin；所有层级的 li 间距一致，避免嵌套层级出现额外高度差。
- 相关样式位于 `userstyle.modern.css` 的 `.mce-content-body.jop-tinymce ul.joplin-checklist .joplin-checklist`；`userchrome.css` 仍为 v9。
- 标题栏菜单改为自定义 HTML 菜单，支持即时悬停切换；不再调用原生 `Menu.popup`（app.asar sha256 `5fb164f5…`）。
- 子文件夹插件 1.5.4 桌面端直接注入笔记列表；脚本加载完成后通过 Joplin API 隐藏独立面板，避免中间列表底部残留空位。

## v9 修订（2026-12-22 10:24）

- 标题栏：菜单按钮加上 Font Awesome 图标；应用显示名改为 **`Joplin云笔记`**（顶栏、窗口标题/任务栏；桌面与开始菜单快捷方式已改名，原快捷方式备份在 `work/titlebar/backup/`）。Joplin 程序文件名和启动路径仍是 `Joplin.exe`，不破坏启动项/同步脚本。
- 修复“点击第二张卡后顶部 UI 被顶掉”：自绘标题栏给 `#react-root` 加了 38px padding，但 Joplin profile 是 inline `height:100vh`，文档可滚动导致选中卡片时整页滚动 38px。现在 `#react-root` 固定 100vh，`.profile-default` 为 `calc(100vh - 38px)`，`html/body` 禁止滚动；点击卡片后 `window.scrollY` 实测保持 0。
- 同步区默认折叠：隐藏 Joplin 的 `sidebar-spacer-item`（之前 30px 空行）；默认只显示同步报告展开按钮，展开（`aria-expanded=true`）后才显示“同步”按钮；折叠态 footer 高度压到约 31px。
- 标题栏菜单图标：文件 folder-open、编辑 pen、视图 eye、跳转 compass、笔记本 book、笔记 sticky-note、工具 wrench、帮助 question-circle。
- 菜单悬停切换：点击一个顶级菜单后，鼠标移到另一个顶级菜单会自动关闭当前菜单并打开新菜单；为绕过原生菜单打开时的 Chromium 后台计时器节流，轮询会随窗口聚焦状态工作（现在切到另一个菜单可能需要约 1 秒）。
- 右键菜单：`打开所在文件夹` 移到 `标签` 前并加分割线；右键选项加图标（app.asar 上下文菜单补丁，见 `work/context-menu/README.md`）。
- 子文件夹插件：folder-children 1.3.0 桌面面板移到笔记列表上方（先子文件夹、后笔记）。

## v8 修订（2026-12-22 10:03）

- **自绘窗口标题栏**（本轮允许改动 app.asar）：
  - 主窗口隐藏原生 titlebar 和原生菜单栏，保留 `titleBarOverlay` 的系统最小化/最大化/关闭按钮。
  - 自绘 38px 顶栏：Joplin 标识 + 文件/编辑/视图/跳转/笔记本/笔记/工具/帮助按钮；按钮用 Electron 原生应用菜单弹出对应子菜单；支持拖动、双击最大化、主题配色同步。
  - 具体补丁与回滚见 `work/titlebar/README.md`；当前 app.asar 为 titlebar 版（sha256 `dd49f023…`），自检新增 `custom-titlebar` 项。
- **Checklist 缩进**：
  - 第一级 checkbox 与正文左边线对齐（此前多出约 28px）；每级 Tab 缩进固定 2em，即 15px 字体下 2 个汉字（30px），更接近 Word 默认。
  - 这修掉了此前 `ul.joplin-checklist` 默认 `margin-left:25.5px` 叠加内边距导致的 3 个字缩进。
- **Note list 边缘**：
  - 列表 `padding-right` 8px，卡片不再被右侧滚动条截断右边界。
  - note-list 面板背景改为与侧栏一致的 `--mc-glass-sidebar`，短列表下方空白不再呈现突兀白底。
- 富文本 v7 的行高/段距/首行顶距调整保留。

## v7 修订（2026-12-22 09:36）

- 只改 `userstyle.modern.css`（富文本编辑器）：
  - 首个子元素若有标题外边距（日记以 `###` 开头时）现在强制为 0；此前 `padding-top:22px + h3 margin-top:1.2em` 让日记首行比普通笔记多约 22px 空白。
  - 行高 `1.75 → 1.6`（15px 字体下 26.25px → 24px）。
  - 顶层段落间距 `1.6em → 0.8em`（24px → 12px）。
  - 顶部内边距仍保持 22px；正文开头不再有额外标题间距，和其他笔记对齐。
- 验证：隔离 profile 的日记首个子元素为 H3，实测 `margin-top: 0px`，body line-height 24px，段落 margin-bottom 12px。正式 profile 已重启加载。

## v6 修订（2026-12-22 上午）

- 侧栏树干左侧留白收紧：列表项外边距 `6px → 4px`，首层内边距 `12px → 6px`，每级缩进 `16px → 14px`；左侧实际留白从约 18px 收到约 10px，标题行位置不动。长文件夹名和深层级仍保留清晰层级。
- 这一项只改 `userchrome.css`；顶部原生标题栏/菜单栏未在本轮改动，见下方“顶部两行”。

## 顶部两行（原生窗口 chrome）的现状

顶部两行是 Electron 原生 titlebar + 原生菜单栏，CSS 改不到。可走的方案是自绘标题栏（`titleBarStyle: hidden` + `titleBarOverlay` 保留系统窗口按钮，再在渲染层放 Joplin 自己的顶栏和菜单入口）；这需要改 `app.asar` 主进程窗口参数并处理菜单入口，属于下一阶段，不应与本次主题小修混在一起提交。当前正式版仍保持原生窗口 chrome。

合并原生标题栏与菜单栏要改 Electron 窗口层，成本高；如果只是想让顶部更清爽，当前可行的小改动只有：

1. **隐藏菜单栏**：Joplin 自带 `Toggle menu bar` 命令（视图菜单/命令面板；设置项 `showMenuBar`），只留系统标题栏；菜单可通过 `Alt` 或命令面板使用。需要的话可以帮你打开/关闭，属于设置变更，不动代码。
2. **Windows 标题栏跟随系统深浅色**：属于操作系统/窗口层，CSS 改不到，但无需改 Joplin。
3. 真正做成参考图那种“标题栏内嵌菜单”，需要 `app.asar` 的 `titleBarStyle`/overlay + 自绘菜单，另做；不建议为这点小视觉效果现在动。

## 顶部栏与渐变/毛玻璃的可行性

- **合并顶部两行（原生标题栏 + 菜单栏）**：`userchrome.css` 只能改网页内容，改不到 Windows 原生标题栏和 Electron 原生菜单栏。Joplin 3.7.27 没有自定义标题栏开关；要像参考图那样把菜单嵌进标题栏，需要改 Electron 主进程（`titleBarStyle: hidden` / overlay）并自己绘制菜单/窗口控件，属于 `app.asar` 补丁，不是纯 CSS；本次没有做。单独隐藏菜单栏可以用 Joplin 的 `showMenuBar` 设置（只保留标题栏），但菜单不再常显，需要另行决定。
- **PC 渐变 + 毛玻璃**：已经作为 v3/v4 皮肤实现（见上文），使用 `userchrome.css` 末尾的 `Ambient glass skin` 段；v4 只给静态编辑器保留 `backdrop-filter`，侧栏/列表使用静态半透明玻璃，背景当前为静态渐变以保证长列表滚动性能。
- **Android 渐变 + 毛玻璃**：React Native 没有 CSS `backdrop-filter`。源码已有 `react-native-svg`，可以做渐变背景/渐变描边；真正的毛玻璃需要 `expo-blur` 或社区 blur 原生模块，目前项目依赖里没有，加入后要重新做完整原生 Gradle 构建（当前 APK 只替换了 JS bundle 路线）。建议 Android 先做低成本的渐变 + 半透明卡片，毛玻璃单独立项。

## 注意

- 主题依赖 Joplin 3.7.27 的 DOM class（例如 `.note-list-item`、`.title-input`、`.sidebar`、`.settings-sidebar`、`dialog.dialog-modal-layer`）。Joplin 本体升级后可能需要调整；当前自动更新已关闭。
- Note list Preview 的本地固定 134px 高度 + 缩略图缓存/刷新补丁与主题共存；主题只改外观，不改列表高度逻辑。
- 截图是桌面深色/浅色测试 profile 的实际截图；页面上的“主密钥需要密码”提示属于隔离测试 profile，不是主题的一部分。
