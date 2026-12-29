// Joplin 本地魔改自检。
// 用法：
//   node work/local-mods/check-local-mods.mjs
//   node work/local-mods/check-local-mods.mjs --json
//   node work/local-mods/check-local-mods.mjs --asar <app.asar> --profile <profileDir>
//
// 逐项检查 work/local-mods/registry.json 中登记的本地魔改是否仍在。
// app.asar 补丁按“标记串”判断（不看整包 hash，便于跨版本重打后继续用）；
// profile 层改动按文件内容判断；设置项按 settings.json 的 key 判断。
// 任何一项缺失时退出码为 1（Joplin 正在运行也可以运行，只读检查）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const registryPath = path.join(root, 'work/local-mods/registry.json');

const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const jsonMode = args.includes('--json');
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法: node work/local-mods/check-local-mods.mjs [--json] [--asar <app.asar>] [--profile <profileDir>]');
  process.exit(0);
}

const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
const asarPath = path.resolve(root, getArg('--asar') || registry.joplin.appAsar);
const profileDir = path.resolve(root, getArg('--profile') || registry.joplin.profileDir);

let asar;
try {
  const toolDir = process.env.ASAR_TOOL_DIR || 'D:/工作综合区/_tmp/asartool';
  const requireTool = createRequire(path.join(toolDir, 'package.json'));
  asar = requireTool('@electron/asar');
} catch (e) {
  console.error('无法加载 @electron/asar（需要 ' + (process.env.ASAR_TOOL_DIR || 'D:/工作综合区/_tmp/asartool') + ' 的依赖）：' + e.message);
  process.exit(2);
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const results = [];
const entryCache = new Map();
let asarBytes = null;
let asarSha = null;
let asarVersion = null;
let asarError = null;
let settings = null;
let settingsError = null;

try {
  const buf = fs.readFileSync(asarPath);
  asarBytes = buf.length;
  asarSha = sha256(buf);
  try {
    const pkg = JSON.parse(asar.extractFile(asarPath, 'package.json').toString('utf8'));
    asarVersion = pkg.version || null;
  } catch (e) {
    asarError = '无法读取 app.asar/package.json: ' + e.message;
  }
} catch (e) {
  asarError = '无法读取 app.asar: ' + e.message;
}

try {
  const raw = fs.readFileSync(path.join(profileDir, 'settings.json'), 'utf8').replace(/^\uFEFF/, '');
  settings = JSON.parse(raw);
} catch (e) {
  settingsError = '无法读取 profile/settings.json: ' + e.message;
}

const getAsarText = (entry) => {
  if (entryCache.has(entry)) return entryCache.get(entry);
  let result;
  try {
    result = { text: asar.extractFile(asarPath, entry).toString('utf8') };
  } catch (e) {
    result = { error: '找不到 app.asar 内条目 ' + entry + ' (' + e.message + ')' };
  }
  entryCache.set(entry, result);
  return result;
};

const checkFile = (check, baseDir) => {
  const absolute = path.isAbsolute(check.file) ? check.file : path.join(baseDir, check.file);
  const exists = fs.existsSync(absolute);
  if (check.exists !== undefined && exists !== !!check.exists) {
    return { pass: false, detail: `${check.file} ${check.exists ? '不存在' : '存在（应不存在）'}` };
  }
  if (check.contains || check.notContains) {
    if (!exists) return { pass: false, detail: `${check.file} 不存在` };
    const text = fs.readFileSync(absolute, 'utf8');
    const missing = (check.contains || []).filter(x => !text.includes(x));
    const unwanted = (check.notContains || []).filter(x => text.includes(x));
    if (missing.length || unwanted.length) {
      const parts = [];
      if (missing.length) parts.push('缺少: ' + missing.map(x => JSON.stringify(x.slice(0, 80))).join(', '));
      if (unwanted.length) parts.push('不应出现: ' + unwanted.map(x => JSON.stringify(x.slice(0, 80))).join(', '));
      return { pass: false, detail: `${check.file} ${parts.join('; ')}` };
    }
  }
  return { pass: true, detail: check.file };
};

for (const mod of registry.mods) {
  const failures = [];
  const details = [];
  if (mod.layer === 'app.asar') {
    if (asarError) {
      failures.push(asarError);
    } else {
      for (const check of mod.check) {
        const got = getAsarText(check.entry);
        if (got.error) {
          failures.push(got.error);
          continue;
        }
        const text = got.text;
        const missing = (check.contains || []).filter(x => !text.includes(x));
        const unwanted = (check.notContains || []).filter(x => text.includes(x));
        if (missing.length) failures.push(`${check.entry} 缺少标记: ${missing.map(x => JSON.stringify(x.slice(0, 80))).join(', ')}`);
        if (unwanted.length) failures.push(`${check.entry} 出现不应有的标记: ${unwanted.map(x => JSON.stringify(x.slice(0, 80))).join(', ')}`);
        if (!missing.length && !unwanted.length) details.push(check.entry);
      }
    }
  } else if (mod.layer === 'profile') {
    for (const check of mod.check) {
      const r = checkFile(check, profileDir);
      if (!r.pass) failures.push(r.detail);
      else details.push(r.detail);
    }
  } else if (mod.layer === 'settings') {
    if (settingsError) {
      failures.push(settingsError);
    } else {
      for (const check of mod.check) {
        const present = Object.prototype.hasOwnProperty.call(settings, check.key);
        const actual = settings[check.key];
        if (!present) failures.push(`settings.json 缺少 ${check.key}`);
        else if (actual !== check.equals) failures.push(`${check.key} = ${JSON.stringify(actual)}，期望 ${JSON.stringify(check.equals)}`);
        else details.push(`${check.key}=${JSON.stringify(actual)}`);
      }
    }
  } else {
    failures.push('未知的 layer: ' + mod.layer);
  }
  results.push({
    id: mod.id,
    name: mod.name,
    layer: mod.layer,
    pass: failures.length === 0,
    failures,
    details,
    doc: mod.doc || null,
    reapply: mod.reapply || null,
  });
}

const missing = results.filter(r => !r.pass);
const versionWarn = asarVersion && registry.joplin.testedVersion && asarVersion !== registry.joplin.testedVersion
  ? `Joplin 版本 ${asarVersion} 与上次验证版本 ${registry.joplin.testedVersion} 不同；本工具按标记检查，但仍需逐项确认并更新 registry.joplin.testedVersion`
  : null;
const shaWarn = asarSha && registry.joplin.knownGoodAsarSha256 && asarSha !== registry.joplin.knownGoodAsarSha256
  ? `app.asar 与登记 hash 不同（可能是升级或重打包）：登记 ${registry.joplin.knownGoodAsarSha256.slice(0, 16)}…，当前 ${asarSha.slice(0, 16)}…`
  : null;

if (jsonMode) {
  console.log(JSON.stringify({
    checkedAt: new Date().toISOString(),
    workspace: root,
    asar: { path: asarPath, version: asarVersion, bytes: asarBytes, sha256: asarSha, error: asarError },
    profileDir,
    testedVersion: registry.joplin.testedVersion,
    warnings: [versionWarn, shaWarn].filter(Boolean),
    results,
    summary: { total: results.length, ok: results.length - missing.length, missing: missing.length },
  }, null, 2));
} else {
  console.log('Joplin 本地魔改自检');
  console.log('时间:', new Date().toISOString());
  console.log('app.asar:', asarPath);
  console.log('  版本:', asarVersion || '(未知)', ' 大小:', asarBytes ?? '(读取失败)', ' sha256:', asarSha ? asarSha.slice(0, 16) + '…' : '(读取失败)');
  console.log('profile:', profileDir);
  if (versionWarn) console.log('⚠ ' + versionWarn);
  if (shaWarn) console.log('提示:', shaWarn);
  console.log('');
  for (const r of results) {
    const tag = r.pass ? 'OK  ' : '缺失';
    const layer = r.layer === 'app.asar' ? 'app.asar' : r.layer === 'profile' ? 'profile ' : 'settings';
    console.log(`[${tag}] [${layer}] ${r.name}`);
    if (!r.pass) {
      for (const f of r.failures) console.log('          - ' + f);
    }
  }
  console.log('');
  console.log(`结果: ${results.length - missing.length}/${results.length} 项正常` + (missing.length ? `，缺失 ${missing.length} 项` : '，全部通过'));
  if (missing.length) {
    console.log('');
    console.log('缺失项的文档/重做方式:');
    for (const r of missing) {
      console.log(`- ${r.name} (${r.id})`);
      if (r.doc) console.log('  文档: ' + r.doc);
      if (r.reapply) console.log('  重做: ' + r.reapply);
    }
  }
}

process.exit(missing.length ? 1 : 0);
