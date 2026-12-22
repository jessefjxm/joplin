"""Build a Simplified Chinese edition of Note list (Preview) 1.1.0.

Adds locales/zh_CN.json, adds zh_CN to the plugin's locale list, and
translates the few hard-coded labels. The plugin ID/version/settings keys are
kept unchanged so existing desktop settings continue to apply.
"""
import json
import os
import shutil
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'upstream')
OUT = os.path.join(HERE, 'localized')
JPL = os.path.join(HERE, 'io.github.jackgruber.notelistpreview-1.1.0-zh.jpl')

REPLACEMENTS = [
    ('locales:["en_US","de_DE"]', 'locales:["en_US","de_DE","zh_CN"]'),
    ('label:()=>n(this,void 0,void 0,(function*(){return"Preview"})', 'label:()=>n(this,void 0,void 0,(function*(){return"预览"})'),
    ('registerSection("noteListPreview",{label:"Note list (Preview)"', 'registerSection("noteListPreview",{label:"笔记列表（预览）"'),
    ('r.push("<h3>Note list (Preview) plugin</h3>")', 'r.push("<h3>笔记列表（预览）插件</h3>")'),
    ('y.__("msg.settingsChanged","Note list (Preview)")', 'y.__("msg.settingsChanged","笔记列表（预览）")'),
]


def build():
    os.makedirs(OUT, exist_ok=True)
    shutil.copytree(SRC, OUT, dirs_exist_ok=True)

    index_path = os.path.join(OUT, 'index.js')
    text = open(index_path, encoding='utf-8').read()
    for old, new in REPLACEMENTS:
        if old not in text:
            raise SystemExit(f'Note list Preview source string not found: {old!r}')
        text = text.replace(old, new)
    open(index_path, 'w', encoding='utf-8', newline='\n').write(text)

    # Install the Chinese locale file.
    locales_dir = os.path.join(OUT, 'locales')
    os.makedirs(locales_dir, exist_ok=True)
    shutil.copyfile(os.path.join(HERE, 'zh_CN.json'), os.path.join(locales_dir, 'zh_CN.json'))

    manifest_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(manifest_path, encoding='utf-8'))
    manifest['name'] = '笔记列表（预览）'
    manifest['description'] = '在笔记列表中显示笔记预览（标题、摘要、日期、标签、缩略图等）。'
    for screenshot in manifest.get('screenshots', []):
        label = screenshot.get('label')
        if label:
            screenshot['label'] = label.replace('Screenshot: Showing the Note liste preview', '截图：显示笔记预览')
    json.dump(manifest, open(manifest_path, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=2)
    open(manifest_path, 'a', encoding='utf-8', newline='\n').write('\n')

    with tarfile.open(JPL, 'w') as tf:
        for root, dirs, files in os.walk(OUT):
            for name in sorted(files):
                full = os.path.join(root, name)
                rel = os.path.relpath(full, OUT)
                tf.add(full, arcname=rel)
    print('built', JPL, os.path.getsize(JPL))


if __name__ == '__main__':
    build()
