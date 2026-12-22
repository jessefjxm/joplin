# app.asar patches (Joplin 3.7.27)

Apply in this order on the extracted release app.asar source tree:

1. zh_CN translation map (`zh-cn/zh_CN.full.map.json`; injection described in workspace `本地魔改事项.md`)
2. `notelist-dynamic/patch-notelist-dynamic.mjs`
3. `notelist-thumb/patch-app-thumbs.mjs` → `build-app-asar.mjs`
4. `search-scope/patch-search-scope.mjs` → `build-search-scope-asar.mjs`
5. `ime-fix/patch-ime.mjs` → `build-ime-asar.mjs`
6. `editor-trailing/patch-trailing.mjs` → `build-trailing-asar.mjs`
7. `titlebar/patch-titlebar.mjs` → `build-titlebar-asar.mjs`
8. `context-menu/patch-context-menu.mjs` (after titlebar, same tree)
9. `empty-list-items/patch-empty-list-items.mjs` → `build-asar.mjs`
10. `checklist-clipboard/patch-checklist-clipboard.mjs` → `build-asar.mjs`
11. `table-resize-fix/patch-table-resize.mjs` → `build-asar.mjs`

All scripts use paths from the original workspace; adjust the `root` / `src` constants for your environment. Each patch script has backups and matching README. Do not include the full app.asar in this repo.
