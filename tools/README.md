# Local mod self-check

`registry.json` and `check-local-mods.mjs` come from the local workspace self-check.
The checker reads the asar/profile paths in `registry.json`; use `--asar` /
`--profile` after moving it to another machine. Current registry expects the
locally installed profile (`D:\Program\Joplin\JoplinProfile`) and
`D:\Program\Joplin\resources\app.asar` (Joplin 3.7.27, 34 mods).

`doc` / `reapply` paths in `registry.json` are the original workspace paths;
the matching source scripts and READMEs are mirrored in this repository under
`patches/app-asar/`, `plugins/`, `theme/`, `android-*/` and `docs/` (including
`docs/local-mods.md` and `docs/lessons.md`, copies of the workspace `本地魔改事项.md` / `经验心得.md`).
