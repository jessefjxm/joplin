# Preserve empty Markdown list items in Rich Text saves

## Problem

The Markdown `- ` list item renders in the Rich Text editor as an empty `<li></li>`.
When the editor saves, `@joplin/turndown` sees that `<li>` as a blank node and drops it
(along with an otherwise empty list) before the `listItem` rule can emit `- `. Opening a
note in Rich Text and saving can therefore silently remove empty list placeholders.

## Fix

Add `"LI"` to Turndown's `meaningfulWhenBlankElements` array in the bundled
`main-html.bundle.js` (the detection marker is
`/* joplin-empty-list-v1 */var bkr=["A","TABLE",...,"VIDEO","P","LI"];`). Empty `<li>` nodes
then reach the `listItem` rule and serialize back as `- `.

The patch only changes the blank-node classification; it does not add `&nbsp;` or change
the Markdown format.

## Files

- `patch-empty-list-items.mjs`: idempotent patch for the shared unpacked app.asar source
  tree. It backs up `main-html.bundle.js` on first run.
- `build-asar.mjs`: repacks the tree and compares the file list with the previous baseline.

Apply it after the earlier app.asar patches, then run the checklist-clipboard patch last.
Like the other patch scripts, it contains local workspace paths; adjust `root` / `src`
before use. Do not commit the built app.asar.

## Verification

In an isolated profile, empty `<li>`, `<li><br></li>`, consecutive, mixed, nested and empty
checklist items survived two Rich Text edit/save cycles. The Markdown viewer/export path
was unchanged. The one-off database repair for notes already damaged before the fix was a
local recovery operation and is not part of this generic patch.
