# Joplin 笔记本自定义图标 · Twilight（全量）

同一套 Twilight 风格的笔记本自定义图标，现已覆盖全部 344 个活跃笔记本（不含回收站）。

## 当前覆盖

按「顶层笔记本 = 第 1 级」计数，实际共有 6 级：

| 层级 | 数量 | 状态 |
| --- | ---: | --- |
| 第 1 级 | 14 | 全部自定义 |
| 第 2 级 | 58 | 全部自定义 |
| 第 3 级 | 125 | 全部自定义 |
| 第 4 级 | 133 | 全部自定义 |
| 第 5 级 | 13 | 全部自定义 |
| 第 6 级 | 1 | 全部自定义 |
| **合计** | **344** | **344/344** |

唯一的第 6 级文件夹是：`【2】记录：人生体验 / 「书籍」读后感 / 工具书籍 / 自我管理 / 【计划】《GTD：Get Things Done》 / 略去部分`。

- 第 1-3 级（193 个）在第二轮完成；第 4-6 级（145 个）在第三轮补齐。
- 全库共使用 **222 枚**不同的 64×64 PNG 图标（第一轮 17 枚 + 第二轮 150 枚 + 第三轮 51 枚 + 第四轮 3 枚 + 第五轮 1 枚 `sky--scan-face`）。
- 第三轮新增的 145 个文件夹来自 51 枚新“配色 × 图形”组合；同类/同名文件夹复用图标，例如：
  - `【二创作品】` → 调色盘 `palette`
  - `【官方视频】` → 摄像机 `video`
  - `【官方动画】` → 场记板 `clapperboard`
  - `【他人作品】` → 用户 `user-round`
  - 各年份文件夹 → 日历 `calendar`
  - `【EW】团队共用信息` 下的 `管理制度` / `商业化与合作` / `组织架构` → 天平 / 握手 / 网络
- 2026-12-29 第四轮：为新增的 冲突同步（slate · git-merge）、【哈利·波特】（rose · wand-sparkles）、[1.4] 世外桃源（orange · 	ree-pine）补图标，记录在 pplied-record-new-20261229.json。
- 2026-12-31 第五轮：为新增的 【矮人要塞】（orange · pickaxe，复用）补图标，记录在 pplied-record-new-20261231.json。
- 2027-01-01 第六轮：为新增的 [试点] 人脸识别（sky · scan-face，新图形，Lucide 源 lucide/scan-face.svg）与 【0】记录：时间流 / [1]日记 / 2027年（violet · calendar，复用）补图标，记录在 pplied-record-new-20270101.json。

## 设计规格

- 源图：64×64 PNG，透明背景；Joplin 侧栏按 20×20 px 显示。
- 底板：60×60、圆角 17 的圆角方形，左上到右下的柔和对角渐变，内缘 1.5 px 白色高光。
- 图形：Lucide 线性图标（ISC 许可），24 视口缩放到 38.4 px，白色 2.4 px 圆头/圆角描边。
- 配色按顶层分支继承：时间流紫、个人面板天蓝、人生体验玫红、游戏体验橙、五个指南青绿、冒险岛琥珀、建信金科深海蓝、模板灰蓝。

## Joplin 字段与实现要点

- 原生字段 `folders.icon`（无需插件）是 JSON 字符串；本项目全部为 DataUrl：`{"type":2,"emoji":"","name":"","dataUrl":"data:image/png;base64,..."}`。Emoji 是 `type:1`，FontAwesome 是 `type:3`。
- 通过 Data API `PUT /folders/:id`，body 只需 `{"icon":"<序列化 JSON>"}`；PUT 只更新传入字段。`GET /folders` 每次最多返回 100 个，344 个文件夹必须循环翻页。
- 侧栏固定按 20×20 px 渲染；源图为 64×64 透明 PNG。Joplin UI 手动选择图片会经 `shim.imageToDataUrl(filePath, 256)` 重采样到最大 256px；脚本直接写 64×64。
- `folders.icon` 会进入 E2EE 同步；当前 344 个文件夹全部使用按 `(palette, lucide)` 复用的图片，共 222 枚图。
- 应用/回滚全部走官方 API，不直接写 SQLite；写入前按 32 位文件夹 ID 读取并核对标题，写入后回读并逐字节比较 `dataUrl`。本次没有重启 Joplin。

## 踩坑与复盘

- **不要假设最大层级**：实际按顶层算第 1 级共有 6 级（现为 14/58/125/133/13/1，第三轮完成时为 12/58/123/131/13/1）；第 6 级只有 `略去部分` 这一个文件夹。层级要从 `parent_id` 递归算并带 visited 防环。
- **标题有全角标点**：`[？]潜在待办事项` 的 `？` 是 U+FF1F；用文件夹 ID 定位，不要手写或按“清理后的标题”匹配。
- **图标名先检查**：Lucide 1.94.0 没有 `planet`（CDN 404），改用 `satellite`；下载前先校验。Node 并发 `fetch` 比 PowerShell 串行 `Invoke-WebRequest` 快得多。
- **透明雪碧图**：Chrome headless 需要 `--default-background-color=00000000`；Pillow 按 64px 裁剪后校验四角 alpha，避免白底/错位。
- **令牌安全**：`log-clipper.txt` 会把完整 API token 写进请求 URL；`settings.json` 也含 token。脚本读取但不输出、不落盘；不要分享这两个文件的原文。
- **回滚按轮次来**：`restore-full-folder-icons.mjs --apply`（第 4-6 级 145 个）→ `restore-all-folder-icons.mjs --apply`（第 2-3 级新增 176 个）→ `set-folder-icons.mjs --clear`（第一轮 17 个；回 Emoji 用 `--apply`）。
- **不要为改图标重启 Joplin**：全部通过运行中的 Data API 完成；同步上传仍在进行，重启只会打断同步。

## 文件

- `png/<slug>.png`：第一轮 17 枚 PNG。
- `png/auto/<配色>--<lucide>.png`：第二、三轮新增 201 枚 PNG。
- `svg/`、`svg/auto/`：对应的完整 SVG 源文件。
- `lucide/`：Lucide 原始图标与 `LICENSE`。
- `manifest.json`：第一轮 17 枚清单（`build-all-folder-icons.mjs` 的输入）。
- `manifest-all.json`：第一至三级 193 个分配关系（`build-full-folder-icons.mjs` 的输入；不要删）。
- `manifest-full.json`：全部 344 个分配关系、222 枚图标、配色和 SHA-256（当前权威清单）。
- `preview.png`：第一轮 17 枚预览。
- `preview-all.png`：第一至三级 193 个预览。
- `preview-depth4plus.png`：本轮新增 145 个（四级至六级）按父级分组的预览。
- `sheet-depth4plus.png`：第三轮 51 枚新图标源图。
- `applied-record.json` / `applied-record-all.json` / `applied-record-full.json` / `applied-record-new-20261229.json` / `applied-record-new-20261231.json` / `applied-record-new-20270101.json`：应用记录，含应用前状态，可用于逐轮还原。
- `joplin-notebook-icons-twilight-complete.zip`：本目录全部资产的打包副本（218 枚 PNG/SVG、清单、记录与预览）。

## 重建与应用

```powershell
# 重新生成全量图标集与 manifest-full.json（需要 Node、Chrome、Python + Pillow）
node build-full-folder-icons.mjs

# 生成三级扩展/深度扩展预览
node build-preview-all.mjs
node build-preview-depth4plus.mjs

# 应用第 4-6 级 145 个图标（Data API；默认 dry-run，需 Joplin 运行）
node apply-full-folder-icons.mjs --apply

# 还原第三轮 145 个文件夹（不影响前 193 个）
node restore-full-folder-icons.mjs --apply
```

```powershell
# 2026-12-29 第四轮 3 个新增文件夹（已应用；默认 dry-run，需 Joplin 运行）
node new-folder-icons-20261229.mjs --apply
# 之后单个新增文件夹（复用现有 png；默认 dry-run）
node add-folder-icon.mjs --id <uuid> --palette orange --lucide pickaxe --apply
```

其余命令见上一版说明：`apply-all-folder-icons.mjs` / `restore-all-folder-icons.mjs` 负责第 2-3 级 176 个，`set-folder-icons.mjs` 负责第一轮 17 个。

> 脚本从 Joplin `settings.json` 读取 API token，但不会把 token 写进任何产物；也不要把 `log-clipper.txt` 等含 token 的日志发到公开位置。
