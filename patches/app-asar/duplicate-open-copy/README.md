# PC 端「创建副本」后自动打开副本

2026-12-23。通过 `app.asar` 本地补丁实现；不改数据库、同步和 profile 设置。

## 需求与行为

右键笔记 →「创建副本」后，不再停留在原笔记，而是直接选中并打开刚创建的副本：

- 在 `duplicateNote` 命令中保存 `Note.duplicate()` 的返回值（新笔记对象）；
- 复制完（单选或多选）后 `dispatch` `NOTE_SELECT` 指向最后创建的副本，再 `dispatch` `NOTE_SORT`，与 `newNote` 新建笔记后的做法一致；
- 多选复制时同样进入最后创建的副本；复制逻辑、标题规则（`%s - 副本` / 唯一标题）、标签与资源处理均未改。
- 命令仍通过同一入口（笔记右键菜单）执行，只改创建后的选择/打开动作。

## 实现

改 `main-html.bundle.js` 中编译后的 `duplicateNote` 命令：

```js
// 原：(仅 duplicate，不改变当前选中的笔记)
await BCi.default.duplicate(t[n], { uniqueTitle: ... })

// 现：保留返回值，循环结束后选中并排序
joplinDuplicateOpenCopyV1 = await BCi.default.duplicate(t[n], { uniqueTitle: ... })
joplinDuplicateOpenCopyV1 && (
  e.dispatch({ type: "NOTE_SELECT", id: joplinDuplicateOpenCopyV1.id }),
  e.dispatch({ type: "NOTE_SORT" })
)
```

标记串：`/* joplin-duplicate-open-copy v1 */`、`joplinDuplicateOpenCopyV1`。

脚本：

- `patch-duplicate-open-copy.mjs`：幂等地修改解包树 `work/app-3.7.27-trailing-src/main-html.bundle.js`；修改前备份到 `backup/main-html.bundle.js.before-duplicate-open-copy`；
- `build-asar.mjs`：从解包树重打包 `app-3.7.27-duplicate-open-copy.asar`，并校验 asar 条目列表与当前正式包一致（7,653 条，无增删）；
- 本次构建产物：`app-3.7.27-duplicate-open-copy.asar`（`build-report.json` 有 sha256/字节数）。
- 注意：期间另一会话完成了 editor 第 8 版并把 `duplicate-open-copy` 保留进共享树 `work/app-3.7.27-trailing-src`（`main-html.bundle.js` 同时含 `joplinRefreshOldLine` 与 `joplinDuplicateOpenCopyV1`）。最终正式包由该共享树重打包：与当时的 editor v8 正式包相比，唯一差异就是本补丁的 400 字节命令改动。

## 验证（隔离测试实例，2026-12-23 22:39）

环境：独立程序副本 + 独立 profile（`sync.target=0`，8 篇测试笔记，无正式数据）+ `--alt-instance-id` + CDP 9345。通过 `joplin.commands.execute('duplicateNote', [...])` 调用与右键菜单相同的命令运行时；没有操作正式 profile。

- 单选复制 `Table border test 12.21`：`selectedNoteIds` 从原笔记变成新副本（`46413226…`），新副本标题 `Table border test 12.21 - 副本` 排在列表第一，编辑器 `.title-input` 显示副本标题。
- 多选复制 `Table border test 12.21` + `Table border test 12.22`：生成 2 个副本，最终选中并打开最后创建的 `Table border test 12.22 - 副本`，编辑器标题一致。
- 未改变原笔记内容；测试后测试实例已关闭。

## 安装与回滚

- 替换前正式 `app.asar` 备份：`backup/app.asar-before-duplicate-open-copy-20261223.asar`（SHA-256 `a6f3e921…`，editor v8 + 其余补丁）。
- 新包：`app-3.7.27-duplicate-open-copy.asar`（SHA-256 `87d78c087c6c7a38cfa5387bbd85c327dd97c53be36294b08bc6ff80ffa1f0f8`，229,421,363 字节）。
- 2026-12-23 22:48 已安装到正式 `D:\Program\Joplin\resources\app.asar`；API `41184/ping` 返回 200，插件正常启动；`check-local-mods` **23/23** 全部通过。
- 后续（2026-12-23 22:53）：新增 `duplicate-without-images`（创建无图副本）并合并安装，正式 asar 更新为 `87d19494…`，`check-local-mods` **24/24**；本功能仍在包内。
- `work/local-mods/registry.json` 已登记 `duplicate-open-copy` 检查项，`knownGoodAsarSha256` 更新为 `87d78c08…`。
- 安装前同时备份了数据库和设置：`backup/database-before-duplicate-open-copy-20261223.sqlite`、`backup/settings-before-duplicate-open-copy-20261223.json`。
- 回滚：停 Joplin，把 `backup/app.asar-before-duplicate-open-copy-20261223.asar` 覆盖回 `D:\Program\Joplin\resources\app.asar`，重启并确认 `41184/ping` 返回 200（回滚会同时撤掉 editor 第 8 版）。

## 限制

- 只在桌面端生效；手机端没有笔记右键菜单里的「创建副本」（手机端是选中笔记后的复制按钮，本次未改）。
- Joplin 本体更新会覆盖 `app.asar`；升级后按 `patch-duplicate-open-copy.mjs` → `build-asar.mjs` 重做。
- 若 Joplin 将来改 `duplicateNote` 的实现或压缩/命名结构，脚本会精确匹配失败并报错，需要按新 bundle 调整匹配串。
