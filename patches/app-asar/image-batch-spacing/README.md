# 手机端体验优化 + PC 批量插图空行（2026-12-23）

目标（来自用户）：
1. 手机端同步冲突要能到 PC：把冲突笔记转存/迁移到真实笔记本，随同步上传。
2. 手机搜索框支持「当前文件夹（递归子文件夹）」搜索，和 PC 一致。
3. 手机顶部加同步按钮：点击触发同步；简洁显示 同步中 / 出错；点击展开详情。
4. 日记编辑工具栏最左加「插入图片」，一键打开图片选择。
5. 图片选择界面：展示本机全部图片（按天分组网格为默认；文件列表；小缩略图），最新在前，可多选。
6. 批量插图时每张图片前后至少一行空行，两张图片之间恰好一行；PC 端也要。

实现环境：
- 手机源码：`work/joplin-android-3.7.15`（官方 Android 3.7.15 源码 + v2/v3/v4 本地补丁）
- PC 源码树：`work/app-3.7.27-trailing-src`（当前正式 app.asar 7cf54892… 的共享解包树）

策略：
- 冲突迁移：同步结束后把 `is_conflict=1` 笔记改到真实笔记本「冲突同步」（`is_conflict=0`），保留内容/时间戳，自动触发下一次同步。
- 搜索范围：在 `SearchEngineUtils.notesForQuery` 增加 `folderId`，递归过滤子树；手机 SearchBar 加范围切换。
- 同步按钮：复用侧栏 performSync 逻辑，状态来自 `syncStarted` / `syncReport.errors`。
- 图片选择：新增自定义 Modal，用已打包的 RNFS 扫描 `/storage/emulated/0` 图片（需要 READ_MEDIA_IMAGES 权限，Android 13+；12 及以下 READ_EXTERNAL_STORAGE 已有），缓存索引；三种展示模式；权限拒绝或扫描失败回退系统相册（`launchImageLibrary`）。
- 批量插图：收集选中图片后一次性构造插入块；RichText 用 `&nbsp;` 空段落，Markdown 用空行；PC app.asar 在 `commandAttachFileToBody` + TinyMCE 插入路径做同样处理。
