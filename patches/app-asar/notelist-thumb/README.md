# Note list Preview: fixed item height + thumbnail refresh

This is the app.asar half of the 2026-12-22 Note list Preview fix. The plugin half lives in
`plugins/notelistpreview/` (source) and `plugins/notelistpreview/notelistpreview-thumbfix.jpl`.

Apply this after `../notelist-dynamic/patch-notelist-dynamic.mjs` on the extracted app.asar
source tree; adjust the `root` / `src` constants for the local workspace.

- `patch-app-thumbs.mjs`: sets `Dy=!1` (fixed height), registers the
  `notelistPreviewRefreshThumbnails` runtime command, and makes `useRenderedNote` listen for
  `joplin-notelistpreview-refresh` and include a refresh tick in its cache key.
- `build-app-asar.mjs`: repacks the shared source tree and checks the asar file list against
  the previous baseline.
- `patch-plugin-thumbs.mjs`: incremental plugin patch that produced the fixed-height plugin
  source. It expects the earlier `work/notelistpreview-dynamic-async` source directory and
  writes `work/notelistpreview-thumbfix`; it is kept for reproducible patching, not needed when
  using the checked-in plugin source.

Full root-cause notes, settings and verification are in `docs/notelistpreview.md` (section 9).
Do not commit the 229 MB app.asar; rebuild it locally and install with Joplin stopped.
