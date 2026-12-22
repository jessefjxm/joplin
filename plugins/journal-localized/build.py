"""Build a Simplified Chinese edition of Journal 2.7.0.

The upstream plugin has no locale files; all UI strings are hard-coded in the
bundled index.js. This script keeps the upstream directory untouched and
writes translated copies to ./localized before packaging the .jpl.
"""
import json
import os
import shutil
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'upstream')
OUT = os.path.join(HERE, 'localized')
JPL = os.path.join(HERE, 'com.leenzhu.journal-2.7.0-zh.jpl')

REPLACEMENTS = [
    # Settings section and Journal menu name
    ('registerSection("Journal",{label:"Journal"', 'registerSection("Journal",{label:"日记"'),
    ('views.menus.create("journal-menu","Journal"', 'views.menus.create("journal-menu","日记"'),
    # Settings labels
    ('label:"Note Name Template"', 'label:"笔记名称模板"'),
    ('label:"Month Style"', 'label:"月份样式"'),
    ('label:"Month Name"', 'label:"月份名称"'),
    ('label:"Day Style"', 'label:"日期样式"'),
    ('label:"Weekday Style"', 'label:"星期样式"'),
    ('label:"Offset for end of Today"', 'label:"今日结束偏移（小时）"'),
    ('label:"Weekday Name"', 'label:"星期名称"'),
    ('label:"Quarter Name"', 'label:"季度名称"'),
    ('label:"Note Template ID"', 'label:"模板笔记 ID"'),
    ('label:"Allow custom title suffix"', 'label:"允许自定义标题后缀"'),
    ('label:"Insert template every time note is opened"', 'label:"每次打开笔记时插入模板"'),
    ('label:"Weeks start on Monday"', 'label:"一周从星期一开始"'),
    ('label:"Open Today\'s Note when Joplin is started"', 'label:"启动 Joplin 时打开今日日记"'),
    ('label:"Time Format"', 'label:"时间格式"'),
    ('label:"Theme Selection"', 'label:"主题"'),
    ('label:"Enable week numbers"', 'label:"显示周数"'),
    ('label:"WeekNum Style"', 'label:"周数样式"'),
    ('label:"Enable AutoTag"', 'label:"自动添加标签"'),
    ('label:"Tag Names"', 'label:"标签名称"'),
    ('label:"Enable Calendar Highlights"', 'label:"高亮有笔记的日期"'),
    ('label:"Add Open Today\'s Note option to menu"', 'label:"在手机端点按菜单中添加“打开今日日记”选项"'),
    ('label:"Add Open Today\'s Note (with Offset) option to menu"', 'label:"在手机端点按菜单中添加“打开今日日记（含偏移）”选项"'),
    ('label:"Add Open Another day\'s Note option to menu"', 'label:"在手机端点按菜单中添加“打开其他日期日记”选项"'),
    # Command / menu labels
    ('"Open Today\'s Note Under Selected Folder"', '"在当前笔记本下打开今日日记"'),
    ('"Open Another day\'s Note Under Selected Folder"', '"在当前笔记本下打开其他日期日记"'),
    ('"Open Today\'s Note (with Offset)"', '"打开今日日记（含偏移）"'),
    ('"Open Today\'s Note"', '"打开今日日记"'),
    ('"Open Another day\'s Note"', '"打开其他日期日记"'),
    ('"Insert link to Today\'s Note (with Offset)"', '"插入今日日记链接（含偏移）"'),
    ('"Insert link to Today\'s Note with label \'Today\' (with Offset) "', '"插入今日日记链接（标签为“今天”，含偏移）"'),
    ('"Insert link to Today\'s Note with label \'Today\'"', '"插入今日日记链接（标签为“今天”）"'),
    ('"Insert link to Today\'s Note with Label (with Offset)"', '"插入带标签的今日日记链接（含偏移）"'),
    ('"Insert link to Today\'s Note with Label"', '"插入带标签的今日日记链接"'),
    ('"Insert link to Today\'s Note"', '"插入今日日记链接"'),
    ('"Insert link to Another day\'s Note"', '"插入其他日期日记链接"'),
    ('"Insert Default Template"', '"插入默认模板"'),
    # Setting option labels
    ('options:{pad_num:"Padding number",num:"Number"}', 'options:{pad_num:"补零格式",num:"数字格式"}'),
    ('options:{0:"Disable",12:"12 Hours Format",24:"24 Hours Format"}', 'options:{0:"禁用",12:"12 小时制",24:"24 小时制"}'),
    ('options:{light:"Light",dark:"Dark"}', 'options:{light:"浅色",dark:"深色"}'),
    # Setting descriptions
    ('"Padding number: 01, 02, ..., 11, 12, Number: 1, 2, 11, 12."', '"补零格式：01、02、…、11、12；数字格式：1、2、…、11、12。"'),
    ('"Padding number: 01, 02, ..., 30, 31, Number: 1, 2, ..., 30, 31."', '"补零格式：01、02、…、30、31；数字格式：1、2、…、30、31。"'),
    ('"Padding number: 01, 02, ..., 06, 07, Number: 1, 2, ..., 6, 7."', '"补零格式：01、02、…、06、07；数字格式：1、2、…、6、7。"'),
    ('"Custom {{monthName}}, each value is separated by \',\'."', '"自定义月份名称（变量 {{monthName}}），多个值用英文逗号分隔。"'),
    ('"Custom {{weekdayName}}, each value is separated by \',\'. First weekday is \'Sunday\'."', '"自定义星期名称（变量 {{weekdayName}}），多个值用英文逗号分隔；第一个值为星期日。"'),
    ('"Custom {{quarterName}}, each value is separated by \',\'"', '"自定义季度名称（变量 {{quarterName}}），多个值用英文逗号分隔。"'),
    ('"Select how many hours before or after midnight your day should end. Affects behavior for commands with Offset. Helpful if you often create notes for the day before after midnight."', '"选择每天在午夜前后偏移多少小时结束。影响带“偏移”的命令，适合经常在午夜后记录前一天日记的情况。"'),
    ('"ID of the note that will be used as a template on creation of the note."', '"创建日记时将作为模板的笔记 ID。"'),
    ('"If checked, Journal will match notes whose titles start with the generated title. Exact title matches are preferred, otherwise the earliest created prefixed match is used."', '"勾选后，Journal 会匹配标题以生成标题开头的笔记；优先精确匹配，否则使用最早创建的带前缀匹配项。"'),
    ('"If checked, the template defined in \'Note Template ID\' will be inserted every time the note is opened."', '"勾选后，每次打开笔记时都会插入“模板笔记 ID”中定义的模板。"'),
    ('"If checked, the first day of week is Monday, otherwise it is Sunday."', '"勾选后一周从星期一开始，否则从星期日开始。"'),
    ('"If checked, Joplin will open Today\'s Note at startup. If the note does not exist, it will be created."', '"勾选后，启动 Joplin 时会打开今日日记；如果笔记不存在则自动创建。"'),
    ('"Select preferred format for time."', '"选择时间的显示格式。"'),
    ('"Choose the theme of the calendar."', '"选择日历主题。"'),
    ('"Show week numbers in calendar."', '"在日历中显示周数。"'),
    ('"Auto add tag(s) when create new  journal notes"', '"创建新日记时自动添加标签"'),
    ('"Custom tag names, each value is separated by \',\'. eg"', '"自定义标签名称，多个值用英文逗号分隔，例如"'),
    ('"Highlight days with notes on the calendar"', '"在日历中高亮有笔记的日期"'),
    ('"Adds the option to the three-dot menu on mobile. Needs restart to be effective"', '"在手机端三点菜单中添加该选项；重启 Joplin 后生效。"'),
    # Note name template description (template literal; keep ${l} interpolation)
    ('`There are several variables: {{year}}, {{decade}}, {{date}}, {{time}}, {{datetime}}, {{month}}, {{monthName}}, {{quarter}}, {{quarterName}}, {{day}}, {{hour}}, {{hour12}}, {{ampm}}, {{min}}, {{weekday}}, {{weekdayName}}, {{weekNum}}, which will expand into the actual value when opening or creating notes. The \'/\' character will create a hierarchical folder. The default value is: \'${l}\'.`',
     '`可用变量：{{year}}、{{decade}}、{{date}}、{{time}}、{{datetime}}、{{month}}、{{monthName}}、{{quarter}}、{{quarterName}}、{{day}}、{{hour}}、{{hour12}}、{{ampm}}、{{min}}、{{weekday}}、{{weekdayName}}、{{weekNum}}。打开或创建笔记时会替换为实际值。“/”会创建层级文件夹。默认值为：\'${l}\'。`'),
    # Dialog buttons
    ('[{id:"ok",title:"OK"},{id:"cancel",title:"Cancel"}]', '[{id:"ok",title:"确定"},{id:"cancel",title:"取消"}]'),
    # Error toasts
    ('"Error in Journal-Plugin: please check that the setting \'Note Template Id\' contains a valid note id."', '"Journal 插件错误：请检查“模板笔记 ID”设置中是否填写了有效的笔记 ID。"'),
    ('"Error in Journal-Plugin: please configure \'Note Template Id\' before inserting a template."', '"Journal 插件错误：插入模板前请先配置“模板笔记 ID”。"'),
    # Upstream mobile bug: closing the date dialog with Android's back button
    # makes dialogs.open() resolve to null; guard before reading result.id.
    ('const s=yield e.open(t);if("ok"==s.id){', 'const s=yield e.open(t);if(!s||"ok"!=s.id)return null;if("ok"==s.id){'),
]


def build():
    os.makedirs(OUT, exist_ok=True)
    shutil.copytree(SRC, OUT, dirs_exist_ok=True)

    index_path = os.path.join(OUT, 'index.js')
    text = open(index_path, encoding='utf-8').read()
    for old, new in REPLACEMENTS:
        if old not in text:
            raise SystemExit(f'Journal source string not found: {old!r}')
        text = text.replace(old, new)
    open(index_path, 'w', encoding='utf-8', newline='\n').write(text)

    # The date picker uses vanilla-calendar, whose language comes from settings.lang.
    cal_path = os.path.join(OUT, 'calendar.js')
    cal = open(cal_path, encoding='utf-8').read()
    old = 'settings:{iso8601:v,selected:{dates:[c]},visibility:{theme:h,weekNumbers:S},selection:{time:y}}'
    new = 'settings:{lang:"zh-CN",iso8601:v,selected:{dates:[c]},visibility:{theme:h,weekNumbers:S},selection:{time:y}}'
    if old not in cal:
        raise SystemExit('Journal calendar settings block not found')
    cal = cal.replace(old, new)
    open(cal_path, 'w', encoding='utf-8', newline='\n').write(cal)

    # Localized manifest metadata (ID/version/settings keys unchanged).
    manifest_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(manifest_path, encoding='utf-8'))
    manifest['name'] = '日记（Journal）'
    manifest['description'] = '简洁的日记插件：创建或打开今天或指定日期的日记。'
    json.dump(manifest, open(manifest_path, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=2)
    open(manifest_path, 'a', encoding='utf-8', newline='\n').write('\n')

    with tarfile.open(JPL, 'w') as tf:
        for name in sorted(os.listdir(OUT)):
            full = os.path.join(OUT, name)
            if os.path.isfile(full):
                tf.add(full, arcname=name)
    print('built', JPL, os.path.getsize(JPL))


if __name__ == '__main__':
    build()
