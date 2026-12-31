# app.asar patches (Joplin 3.7.27)

Apply in this order on the extracted release app.asar source tree. Scripts use
paths from the original workspace; adjust the `root` / `src` constants for your
environment. Each patch directory has its own README with exact instructions,
markers and rollback notes. **Never commit the built `app.asar`** (about 229 MB
and contains upstream code).

1. zh_CN translation map (`zh-cn/zh_CN.full.map.json`; injection described in workspace `本地魔改事项.md`)
2. `notelist-dynamic/patch-notelist-dynamic.mjs`
3. `notelist-thumb/patch-app-thumbs.mjs` → `build-app-asar.mjs`
4. `search-scope/patch-search-scope.mjs` → `build-search-scope-asar.mjs`
5. `ime-fix/patch-ime.mjs` → `build-ime-asar.mjs`
6. `editor-trailing/patch-trailing.mjs` → `build-trailing-asar.mjs` (`insert-setup.js` is the current injection; v4/v5/v6/v7/v8/v9 are history)
7. `titlebar/patch-titlebar.mjs` → `build-titlebar-asar.mjs`
8. `context-menu/patch-context-menu.mjs` (after titlebar, same tree; uses the latest `context-menu-inject.js` + `icons/`)
9. `image-rotate-menu/patch-rotate-and-menu-icons.mjs` (after context-menu; adds rotate items, note-area menu icons, WebP MIME fix; uses the latest shared `context-menu-inject.js`)
10. `empty-list-items/patch-empty-list-items.mjs` → `build-asar.mjs`
11. `checklist-clipboard/patch-checklist-clipboard.mjs` → `build-asar.mjs`
12. `table-resize-fix/patch-table-resize.mjs` → `build-asar.mjs`
13. `image-batch-spacing/patch-pc-image-spacing.mjs` → `build-pc-asar.mjs`
14. `note-jump-buttons/patch-pc-jump.mjs` → `build-asar.mjs`
15. `sync-idle-queue/patch-pc-sync-idle.mjs`
16. `duplicate-open-copy/patch-duplicate-open-copy.mjs` → `build-asar.mjs`
17. `duplicate-without-images/patch-duplicate-without-images.mjs` (+ `patch-duplicate-icon.mjs` on older trees) → `build-asar.mjs`
18. `topbar-layout-fix/patch-topbar-layout.mjs` → `build-asar.mjs`
19. `search-index-selfheal/patch-search-index-selfheal.mjs` → `build-asar.mjs`
20. `crypt-cleanup/patch-crypt-cleanup.mjs` → `build-asar.mjs`
21. `image-date-resources/patch-app-asar.mjs` → `build-asar.mjs`
22. `secondary-window-topbar/patch-secondary-topbar.mjs` → `build-asar.mjs` (also updates the profile/git userchrome CSS by default)
23. `copy-image-clipboard/patch-copy-image.mjs` → `build-asar.mjs` (WebP right-click Copy image + Ctrl+C/Cut image/png; keeps internal paste reusing the original resource)
24. `image-viewer/patch-image-viewer.mjs` → `build-asar.mjs` (in-note image viewer: double-click image, full-window overlay, current-note image gallery, ←/→ switch, Delete removes the current image reference)

All patches match exact strings from the 3.7.27 bundles (after the previous
patches). Multiple sessions may build the same `app.asar`: always unpack from
the currently installed package and verify every marker with
`tools/check-local-mods.mjs` (see also `tools/registry.json`).
