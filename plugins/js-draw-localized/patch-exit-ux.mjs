// Patch Freehand Drawing exit/unsaved UX (webview only):
// - A new blank drawing is considered saved (no changes) until the user draws.
// - When there are no unsaved changes, clicking Exit closes the dialog directly
//   instead of showing the full-screen "All changes saved" / "Discard changes" screen.
// Usage: node patch-exit-ux.mjs <extracted-plugin-dir>
import fs from 'node:fs';
import path from 'node:path';

const markerFlag = '/* joplin-plugin-exit-ux v1 */';
const markerExit = '/* joplin-plugin-exit-ux direct v1 */';
const pluginDir = process.argv[2];
if (!pluginDir) throw new Error('Usage: node patch-exit-ux.mjs <pluginDir>');

const webviewPath = path.join(pluginDir, 'dialog', 'webview', 'webview.js');

function patchWebview(text) {
  let changed = false;

  if (!text.includes(markerFlag)) {
    const needle = '    let isSaveUpToDate = false;';
    if (!text.includes(needle)) throw new Error('webview: isSaveUpToDate initializer not found');
    text = text.replace(needle, `    let isSaveUpToDate = true;\n    ${markerFlag}`);
    changed = true;
  }

  if (!text.includes(markerExit)) {
    const needle = '      onExit: () => showCloseScreen_default(editorControl, postMessageCallback, addSaveCompletedListener),';
    if (!text.includes(needle)) throw new Error('webview: onExit callback not found');
    const replacement = `      onExit: async () => {
        ${markerExit}
        if (editorControl && !editorControl.hasUnsavedChanges()) {
          try {
            const frame = window.frameElement;
            const dialog = frame && frame.closest ? frame.closest("dialog.user-webview-dialog") : null;
            if (dialog) {
              await postMessageCallback({ type: "showCloseButton", isSaved: true });
              for (let i = 0; i < 40; i++) {
                const closeButton = dialog.querySelector(".user-dialog-button-bar button");
                if (closeButton) {
                  closeButton.click();
                  return;
                }
                await new Promise((resolve) => setTimeout(resolve, 20));
              }
            }
          } catch (error) {
            console.warn("js-draw: direct exit failed", error);
          }
        }
        await showCloseScreen_default(editorControl, postMessageCallback, addSaveCompletedListener);
      },`;
    text = text.replace(needle, replacement);
    changed = true;
  }

  return { text, changed };
}

const original = fs.readFileSync(webviewPath, 'utf8');
const { text, changed } = patchWebview(original);
if (changed) {
  fs.writeFileSync(webviewPath, text, 'utf8');
  console.log(`patched exit UX: ${webviewPath}`);
} else {
  console.log(`exit UX already patched: ${webviewPath}`);
}
console.log('done');
