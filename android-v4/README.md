# Android Soft Card v4：收掉侧栏顶部/底部多余留白

> 截图保存在本地 `screenshots/`，不随代码仓库上传。

2026-12-23 00:00。v3 的小修：只改 `side-menu-content.tsx`，去掉侧栏顶部 16dp 与底部 12dp 的无意义留白后重新打包。其余布局、功能、数据、包名、签名不变。

- APK：`joplin-3.7.15-softcard-v4.apk`
- 大小：186,478,797 字节
- SHA-256：`E2120DD458EA8B84BBE917160B05AEC05116E1FE6BA88E1E8E45A0027F570B4D`
- 版本：`3.7.15`（versionCode `2097824`），包名 `net.cozic.joplin`，应用显示名仍为 `Joplin云笔记`
- 签名：沿用 `CN=Joplin Modern Card, O=Local, C=CN`，证书 SHA-256 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`；v2/v3 验证通过
- 可覆盖安装 v3/v2 自定义 APK 并继承数据
- 累计源码补丁：`source-patch-v4.diff`（相对上游 v3.7.15，21 个文件；与 v3 补丁相同，仅侧栏顶部/底部间距进一步调整）
- 构建基 APK：`../modern-card-ui-android-2026-12-22-v3/joplin-3.7.15-softcard-v3.apk`

## 实际存在的两处留白

用户标注的“列表最上面、最下面”确实存在，来源是代码里两处固定间距，不是打开动画或错觉：

| 位置 | v3 实际值 | 来源 | v4 |
| --- | --- | --- | --- |
| 侧栏顶部（状态栏到“全部笔记”之间） | **20dp** | `menu` 的 `paddingTop: 4` + ScrollView 顶部 spacer `bottom_top_hack` 的 `theme.marginTop`（16dp） | **4dp**（移除 `menu.paddingTop`，spacer 16→4） |
| 侧栏底部（折叠箭头到系统导航栏之间） | **16dp** | `renderBottomPanel` 的 `paddingBottom: theme.marginBottom`（16dp） | **4dp** |

实测（Android 14 模拟器，1080×2340，440dpi；状态栏/挖孔安全区高 136px）：
- “All notes”文字顶边：v3 y=211px → v4 y=167px（上移 44px = 16dp）；
- 底部折叠按钮：v3 y=2081–2163px → v4 y=2114–2196px；按钮以下到内容底 2208px 的留白：v3 45px（16dp）→ v4 12px（4dp）。
- 展开底部按钮后，折叠按钮自动上移，滚动区相应缩小，功能正常（本地截图见 `screenshots/light-sidebar-expanded.png`，不随仓库上传）。



## 经验记录

本轮与 v3 的密度/留白经验已写入 `经验心得.md` 第 13 节（目标高度 dp 预算、侧栏两处 padding 来源、bounds 实测方法、固定高度空白取舍、v3/v4 版本化交付与累计补丁口径）。

## 验证

- `node .yarn/releases/yarn-4.16.0.cjs workspace @joplin/app-mobile tsc` 通过；
- `eslint --quiet packages/app-mobile/components/side-menu-content.tsx` 通过；
- `build-apk.ps1 -BaseApk ...softcard-v3.apk` 打包成功，`apksigner verify` v2/v3 通过、证书 SHA-256 一致；
- `adb -s emulator-5554 install -r` 覆盖安装成功，启动并打开侧栏正常；
- 通过 `uiautomator dump` 读取节点边界核对上面两组数值；
- 侧栏底部默认收起，点击可展开“新建笔记本 / 标签 / 设置 / 同步”。

未验证：实体手机、大字号/无障碍缩放、深色主题截图（本轮只改两个数值，未改颜色；深色下只是同样减少空白）。

## 构建

```powershell
# 在 work\joplin-android-3.7.15
node .yarn\releases\yarn-4.16.0.cjs workspace @joplin/app-mobile tsc

# 在 modern-card-ui-android-2026-12-22-v4
.\build-apk.ps1 -SourceDir D:\工作综合区\joplin-migration\work\joplin-android-3.7.15 `
  -BaseApk D:\工作综合区\joplin-migration\modern-card-ui-android-2026-12-22-v3\joplin-3.7.15-softcard-v3.apk `
  -OutputApk .\joplin-3.7.15-softcard-v4.apk
```

## 回退

与 v3 同签名、同包名，直接覆盖安装 v3 APK 即可回退。
