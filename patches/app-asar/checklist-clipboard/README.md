# Rich-text checklist copy/paste fix

Two independent problems are fixed in this app.asar patch (marker
`/* >>> joplin-checklist-clipboard v1 >>> */`):

1. **Selection-boundary wrappers**: TinyMCE's HTML clipboard can include an empty outer
   `<li>` around a nested list when the selection starts near the end of the previous
   item. On paste that wrapper (and any empty checked child) becomes a literal checklist
   item. The patch strips empty leading/trailing wrappers from copied/cut/pasted list HTML.
2. **Paste nesting**: pasting a list while the caret is at the end of, or inside, an empty
   checklist item used to insert it as a child list. The patch inserts the pasted items as
   siblings in the same list when the item is empty or the caret is at its end, and places
   the caret at the end of the last pasted item.

The helpers are `joplinCleanClipboardHtml` and `joplinPasteListAtCurrentLevel`; the patch
also hooks TinyMCE's copy/cut/paste paths in `main-html.bundle.js`.

## Apply

Run on an extracted app.asar source tree that already has the other patches (this patch is
applied last in the current sequence):

```text
node patch-checklist-clipboard.mjs
node build-asar.mjs
```

Adjust the local `root` / `src` constants and stop Joplin before replacing the asar. Do not
commit the built app.asar.

Related checklist styles (completed-item dimming, nested completed items and spacing
between adjacent pasted lists) live in `theme/desktop/userstyle.modern.css`; see
`docs/theme-desktop.md` and the theme source README.

## Verification

Tested in an isolated profile with the same asar used for the installed build. Copying a
partial checklist range no longer emits an extra literal `- [x]` item, and pasting into an
empty or end-of-item checklist position produces siblings rather than a deeper nested
list. Empty items, mixed `<p>`-wrapped items, nested checklists and the ordinary clipboard
plain-text path were regression-tested. The empty-list save fix is a separate app.asar
patch (`../empty-list-items/`).
