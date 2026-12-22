# 富文本编辑器中文输入法（IME）修复（Joplin 3.7.27，本地 app.asar 补丁）

> 状态（2026-12-21 20:48）：**已安装到正式 Joplin 并重启**（`app.asar` sha256 `ef645eb9…3bff`，API 200，插件正常启动）。  
> 后续：2026-12-22 20:25 正式 `app.asar` 叠加了 `editor-trailing-paragraph` 第 7 版（末尾图片后可编辑行 + 粘贴/上下键/空段落/清单空项光标 + 图片加载后滚动 + 末尾图片段落向下键落点，Joplin #14622），2026-12-22 15:04 又叠加 Note list 固定高度/缩略图刷新，当前正式 asar sha256 `d7a696bd…`；本 IME 补丁仍在包内。详见 `work/editor-bug/README.md` 与 `work/notelist-dynamic-README.md` 第 9 节。
> 安装前 `app.asar` 备份：`work/ime-fix/backup/app-3.7.27-before-ime-install-20261221-204748.asar`（sha256 `8afeb094…30fb`）。
> 正式实例的同步在安装前已确认空闲；重启后未做真实输入法端到端验证。
> 2026-12-21 20:57 已关闭 Joplin 自动更新；升级后用 `node work/local-mods/check-local-mods.mjs` 检查本补丁仍在，清单和重做顺序见 `本地魔改事项.md`。

## 1. 问题

在 Joplin 的富文本编辑器（TinyMCE，默认 `editor.codeView=false`）里用中文/日文等输入法打字时，候选窗还开着时会出现拼音被当成普通文字提交、和中文重复或互相覆盖，例如：

- `糟了，哲哥yu d遇到gao shou高手了！`
- 数据库里短暂保存过 `这是zhe哲哥di j` 这种中间态

看起来像“同步把字改回去了”，实际根因不在同步：

1. `TinyMCE.tsx` 的 `loadContent` 在 `content` 或 `resourceInfos`（或 `resourcesStatus` 变为非 ready）变化时调用 `editor.setContent(htmlAndCss)`，整篇替换编辑器内容。
2. 资源列表比较 `resourceInfosEqual()` 用对象引用 `!==` 比较每个资源信息。同步上传/解密、粘贴图片、切笔记等会清空 `attachedResources` 缓存并重新生成对象；内容没变也会被判成“变了”，于是整篇重载。
3. `setContent` 没有检查 IME 组合状态；同步频繁运行时（当前每约 40–60 秒一次）很容易在候选窗未上屏时重载，拼音被提交成正文并造成重复。

这与上游 [issue #13276](https://github.com/laurent22/joplin/issues/13276) 同类（Rich Text 编辑器 + CJK 输入法）；有人提出 [PR #14848](https://github.com/laurent22/joplin/pull/14848) 改资源比较，但 3.7.27 里没有合入。上游报告里关闭同步仍能复现，所以**延迟同步不是根治**。

## 2. 补丁内容

只改 `app.asar` 里的 `main-html.bundle.js`（TinyMCE 模块），两处：

1. **IME 会话保护**
   - 监听 TinyMCE 的 `compositionstart`，在 editor 上标记 `__joplinImeSession=true`。
   - 在 `execOnChangeEvent` 把变更回传给宿主后（且已退出组合）清除标记。
   - `loadContent` 的两处 `setContent`（资源未 ready 时清空、正常整篇重载）在 `editor.composing || __joplinImeSession` 时跳过；切笔记（`noteId` 变化）不受影响，仍立即加载新笔记。
2. **资源比较改为字段比较**
   - `resourceInfosEqual` 不再比较对象引用，改为与 `useFormNote.resourceInfosChanged` 相同的字段：`updated_time`、`encryption_applied`、`is_shared`、`localState.fetch_status`（加/删资源仍算变化）。
   - 这样同步/解密造成的缓存重建不会误触发 `setContent`。

不改数据库、不改同步/E2EE/插件，也不改变非 IME 时的外部内容更新行为。

## 3. 产物

| 用途 | 路径 |
|---|---|
| 补丁后 asar（sha256 `ef645eb9…3bff`，229,357,409 B） | `work/app-3.7.27-ime.asar` |
| 补丁前 asar 备份（与当前正式一致，sha256 `8afeb094…30fb`） | `work/ime-fix/backup/app-3.7.27-before-ime-20261221.asar` |
| 解包并打好补丁的源码树 | `work/app-3.7.27-ime-src/` |
| 补丁脚本（非幂等） | `work/ime-fix/patch-ime.mjs` |
| 重打包脚本 | `work/ime-fix/build-ime-asar.mjs` |
| 补丁报告 / 打包报告 | `work/ime-fix/patch-report.json`、`work/ime-fix/build-report.json` |
| 补丁前 `main-html.bundle.js` 基线 | `work/ime-fix/baseline/main-html.bundle.baseline.js` |
| 行为测试脚本 / 结果 | `work/ime-fix/test-ime.mjs`、`work/ime-fix/test-results/result-{baseline,patched}.json` |
| 资源比较单测 | `work/ime-fix/test-resourceinfos-equal.mjs`、`work/ime-fix/test-results/result-resourceinfos-equal.json` |
| 隔离测试实例 | 程序副本 `D:\\Program\\Temp\\joplin-ime-test-app`；profile `D:\\Program\\Temp\\joplin-ime-profile`；端口 9336（测试完应关闭） |

`build-report.json`：条目 6354 / unpacked 50，与补丁前一致，无文件增删。

## 4. 验证（隔离实例，未动正式 profile）

测试用独立程序副本 + 独立 profile + 独立 `--user-data-dir` + 端口 9336，同步关闭（`sync.target=0`）。环境限制：CDP 的 `Input.imeSetComposition` 在这个最小化窗口里到不了 TinyMCE iframe，因此用 TinyMCE 自身事件 `editor.fire('compositionstart')` / DOM 写入临时拼音 / `editor.fire('compositionend')` 模拟输入法，触发 TinyMCE 的真实监听器（已验证 `editor.composing` 和 `__joplinImeSession` 都置位）。

行为测试流程：宿主内容设为 `START_CONTENT` → 开启组合并显示 `START_CONTENTzhe` → 组合中让宿主 prop 变为 `HOST_DURING_IME` → 提交为 `哲` → 再做一次普通宿主更新 `NORMAL_UPDATE`。

| 检查 | 基线（补丁前） | 补丁后 |
|---|---|---|
| 组合中宿主更新时编辑器内容被覆盖（`HOST_DURING_IME`） | **是**（`START_CONTENTzhe` → `HOST_DURING_IME`，复现覆盖） | **否**（保持 `START_CONTENTzhe`） |
| 组合期间 `__joplinImeSession` | 不存在 | 是 |
| 提交后内容为 `哲` 且会话标记清除 | 是 / — | 是 / 是 |
| 组合结束后普通外部更新仍生效（`NORMAL_UPDATE`） | 是 | 是 |

结果文件：`test-results/result-baseline.json`、`test-results/result-patched.json`。

资源比较单测（`test-resourceinfos-equal.mjs`，13 个用例）：`failed: 0`；其中“同元数据不同对象（缓存已清）”基线返回 false、补丁返回 true；“updated_time/encryption_applied/is_shared/fetch_status 变化”“增删资源”仍返回 false。

**证据限制**：没有用真实中文输入法在正式实例上做端到端验证；CDP 无法向该 iframe 注入真实 IME 事件，所以使用 TinyMCE 事件模拟。正式安装后建议找机会用微软拼音实际打几段中文、粘贴图片并观察。

## 5. 安装（需要停一次 Joplin）

1. 确认没有正在进行的编辑；优先等一个同步间隙（`JoplinProfile\\log.txt` 里刚出现 `Sync: finished`）。
2. 停掉正式 Joplin（`D:\\Program\\Joplin\\Joplin.exe`，profile `D:\\Program\\Joplin\\JoplinProfile`）。
3. 备份当前 `D:\\Program\\Joplin\\resources\\app.asar`（若与 8afeb094… 不同，说明中间又被别人改过，应先停手、以当前 asar 重新解包并打补丁，不要直接覆盖）。
4. 替换 `D:\\Program\\Joplin\\resources\\app.asar` 为 `work/app-3.7.27-ime.asar`。
5. 用启动目录的 `JoplinAutoStart.vbs` / 计划任务重启，确认 `http://127.0.0.1:41184/ping` 返回 200、日志里插件与同步正常。
6. 验证：打开有图片的笔记，用中文输入法连续输入并粘贴图片；观察是否还会出现拼音残留。

> 注意：当前正式 `app.asar` 还带着翻译、Note list Preview 动态高度、搜索范围切换补丁；本补丁是在这个完整 asar 上打的，会一并保留。该目录另有 `work/editor-bug/` 活动工作流，安装前先核对当前 asar 哈希，避免互相覆盖。

## 6. 回滚

停 Joplin 后，把 `work/ime-fix/backup/app-3.7.27-before-ime-20261221.asar` 复制回 `D:\\Program\\Joplin\\resources\\app.asar`，再重启。回滚不需要改数据库或设置。

## 7. Joplin 更新后

Joplin 更新会覆盖 `app.asar`，本补丁会丢失。需要按 `运维手册.md` 第 5 节重新打翻译/Note list/搜索范围补丁后，再以新的解包树重新运行 `patch-ime.mjs`（锚点不匹配会直接报错退出），重新打包并核对条目数。
