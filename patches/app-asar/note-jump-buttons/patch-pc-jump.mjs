// PC: floating "jump to top / bottom" buttons inside the note pane + TinyMCE
// zh_CN translation for the toolbar overflow tooltip. Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/app-3.7.27-trailing-src');
const outDir = path.join(root, 'work/jump-buttons-2026-12-23');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const eventFile = path.join(srcDir, 'utils/window/eventHandlerOverrides.js');
const marker = '/* joplin-note-jump-buttons v1 */';
let eventText = fs.readFileSync(eventFile, 'utf8');
const markerIndex = eventText.indexOf(marker);
if (markerIndex >= 0) eventText = eventText.slice(0, markerIndex);
if (true) {
  const backup = path.join(backupDir, 'eventHandlerOverrides.js.before-jump');
  if (!fs.existsSync(backup)) fs.copyFileSync(eventFile, backup);
  eventText += `\n${marker}\n` + `(function() {
  if (window.__joplinNoteJumpButtonsInstalled) return;
  window.__joplinNoteJumpButtonsInstalled = true;

  const installStyle = () => {
    if (!document.head || document.getElementById('joplin-note-jump-buttons-style')) return;
    const style = document.createElement('style');
    style.id = 'joplin-note-jump-buttons-style';
    style.textContent = \`
      .note-editor-wrapper { position: relative; }
      .joplin-note-jump-buttons {
        position: absolute;
        right: 14px;
        bottom: 18px;
        z-index: 20;
        display: flex;
        flex-direction: column;
        gap: 6px;
        opacity: 0.82;
      }
      .joplin-note-jump-buttons:hover { opacity: 1; }
      .joplin-note-jump-buttons button {
        width: 34px;
        height: 34px;
        padding: 0;
        border-radius: 17px;
        border: 1px solid var(--joplin-divider-color);
        background: var(--joplin-background-color3);
        color: var(--joplin-color);
        font-size: 18px;
        line-height: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.28);
        font-family: inherit;
      }
      .joplin-note-jump-buttons button:hover {
        background: var(--joplin-background-color-hover3);
      }
    \`;
    document.head.appendChild(style);
  };

  const scrollable = (el, toBottom) => {
    if (!el) return;
    const y = toBottom ? el.scrollHeight : 0;
    try {
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ top: y, behavior: 'smooth' });
      } else {
        el.scrollTop = y;
      }
    } catch (e) {
      el.scrollTop = y;
    }
  };

  const scrollDocument = (doc, win, toBottom) => {
    const target = doc.scrollingElement || doc.documentElement || doc.body;
    if (!target) return;
    const y = toBottom ? target.scrollHeight : 0;
    try {
      if (win && typeof win.scrollTo === 'function') {
        win.scrollTo({ top: y, behavior: 'smooth' });
      } else {
        target.scrollTop = y;
      }
    } catch (e) {
      target.scrollTop = y;
    }
  };

  const jump = (container, toBottom) => {
    const viewer = container.querySelector('.viewer iframe.noteTextViewer, .viewer iframe, .viewer webview, webview.noteTextViewer, iframe.noteTextViewer');
    if (viewer) {
      try {
        if (viewer.tagName === 'IFRAME' && viewer.contentWindow) {
          viewer.contentWindow.postMessage({
            target: 'webview',
            name: 'setPercentScroll',
            data: { percent: toBottom ? 1 : 0 },
          }, '*');
        } else if (typeof viewer.executeJavaScript === 'function') {
          const code = "(()=>{const d=document.scrollingElement||document.documentElement||document.body;if(!d)return;const y=" + (toBottom ? 'd.scrollHeight' : '0') + ";try{window.scrollTo({top:y,behavior:'smooth'});}catch(e){d.scrollTop=y;}})()";
          void viewer.executeJavaScript(code, true);
        } else if (viewer.contentDocument) {
          scrollDocument(viewer.contentDocument, viewer.contentWindow, toBottom);
        }
      } catch (e) {
        console.warn('joplin-note-jump-buttons viewer scroll failed', e);
      }
    }

    const cm = container.querySelector('.cm-scroller');
    if (cm) scrollable(cm, toBottom);

    const iframes = container.querySelectorAll('.editor iframe, iframe.tox-edit-area__iframe, .joplin-tinymce iframe');
    for (const iframe of iframes) {
      try {
        if (iframe.contentDocument) scrollDocument(iframe.contentDocument, iframe.contentWindow, toBottom);
      } catch (e) {
        // Cross-origin iframe: ignore.
      }
    }

    const toxArea = container.querySelector('.tox-edit-area');
    if (toxArea && !iframes.length) scrollable(toxArea, toBottom);
  };

  const addButtons = (container) => {
    if (!container || container.querySelector('.joplin-note-jump-buttons')) return;
    const box = document.createElement('div');
    box.className = 'joplin-note-jump-buttons';
    const make = (label, text, toBottom) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = text;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        jump(container, toBottom);
      });
      return btn;
    };
    box.appendChild(make('跳到顶部', '↑', false));
    box.appendChild(make('跳到底部', '↓', true));
    container.appendChild(box);
  };

  const scan = (rootNode) => {
    if (!rootNode || !rootNode.querySelectorAll) return;
    if (rootNode.matches && rootNode.matches('.note-editor-wrapper')) addButtons(rootNode);
    for (const container of rootNode.querySelectorAll('.note-editor-wrapper')) addButtons(container);
  };

  const start = () => {
    installStyle();
    scan(document);
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === 1) scan(node);
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
`;
  fs.writeFileSync(eventFile, eventText, 'utf8');
  console.log('patched', eventFile);
} else {
  console.log('jump button script already present');
}

const tinymceLangFile = path.join(srcDir, 'vendor/lib/tinymce/langs/zh_CN.js');
let langText = fs.readFileSync(tinymceLangFile, 'utf8');
const key = 'Reveal or hide additional toolbar items';
if (!langText.includes(JSON.stringify(key))) {
  const backup = path.join(backupDir, 'zh_CN.js.before-toolbar-tooltip');
  if (!fs.existsSync(backup)) fs.copyFileSync(tinymceLangFile, backup);
  const lastEntryRe = /("Insert template": "\\u63d2\\u5165\\u6a21\\u677f")(\r?\n\}\);\s*)$/;
  if (!lastEntryRe.test(langText)) throw new Error('TinyMCE zh_CN anchor not found');
  langText = langText.replace(lastEntryRe, `$1,\r\n${JSON.stringify(key)}: "\\u5c55\\u5f00\\u6216\\u6536\\u8d77\\u66f4\\u591a\\u5de5\\u5177\\u680f\\u6309\\u94ae"\r\n});`);
  fs.writeFileSync(tinymceLangFile, langText, 'utf8');
  console.log('translated TinyMCE toolbar tooltip');
} else {
  console.log('TinyMCE toolbar tooltip already translated');
}

const sha = crypto.createHash('sha256').update(fs.readFileSync(eventFile)).digest('hex');
console.log('eventHandlerOverrides.js sha256', sha);
