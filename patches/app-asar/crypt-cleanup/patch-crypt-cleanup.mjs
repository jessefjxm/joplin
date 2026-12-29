// Periodic cleanup of leftover Joplin E2EE .crypted cache files.
// Joplin 3.7.27 encrypts each resource to resources/<id>.crypted for upload
// but never removes the file afterwards (upstream issue #9093). This patch
// hooks ResourceService.maintenance(), which runs ~30s after startup and
// every 4 hours, and deletes .crypted files that:
//   - are not marked as encrypted blobs in the DB (encryption_blob_encrypted = 0
//     or no DB row at all), and
//   - have not been modified for 30 minutes (so an in-flight upload is never touched).
// Input: a source tree extracted from the currently installed app.asar.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const outDir = 'D:/工作综合区/joplin-migration/work/crypt-cleanup-20261228';
const srcDir = process.env.CRYPT_SRC || path.join(outDir, 'src');
const bundlePath = path.join(srcDir, 'main-html.bundle.js');
let bundle = fs.readFileSync(bundlePath, 'utf8');
const marker = '/* joplin-crypted-cleanup v1 */';
const applied = [];

function replaceOnce(name, oldText, newText) {
  const count = bundle.split(oldText).length - 1;
  if (count !== 1) throw new Error(`Replacement "${name}" matched ${count} times (expected 1)`);
  bundle = bundle.replace(oldText, newText);
  applied.push(name);
}

if (!bundle.includes(marker)) {
  const oldMaintenance = 'async maintenance(){this.maintenanceCalls_.push(!0);try{await this.indexNoteResources(),await this.deleteOrphanResources()}finally{this.maintenanceCalls_.pop()}}';
  const method = marker +
    'async joplinCleanupStaleCrypted_(){try{let joplinFs=UV.default.fsDriver(),joplinDir=$tt.default.baseDirectoryPath();if(!await joplinFs.exists(joplinDir))return;let joplinEntries=await joplinFs.readDirStats(joplinDir),joplinCrypted=joplinEntries.filter(joplinEntry=>!joplinEntry.isDirectory()&&joplinEntry.path.endsWith(".crypted"));if(!joplinCrypted.length)return;let joplinRows=await $tt.default.modelSelectAll("SELECT id FROM resources WHERE encryption_blob_encrypted = 1"),joplinKeep=new Set(joplinRows.map(joplinRow=>joplinRow.id)),joplinCutoff=Date.now()-30*60*1000,joplinRemoved=0,joplinBytes=0;for(let joplinEntry of joplinCrypted){let joplinId=joplinEntry.path.slice(0,-8);if(joplinKeep.has(joplinId))continue;let joplinMtime=joplinEntry.mtime&&joplinEntry.mtime.getTime?joplinEntry.mtime.getTime():0;if(!joplinMtime||joplinMtime>joplinCutoff)continue;try{await joplinFs.remove(joplinDir+"/"+joplinEntry.path);joplinRemoved++;joplinBytes+=joplinEntry.size||0}catch(joplinRemoveErr){}}if(joplinRemoved)this.logger().info("ResourceService: cleaned "+joplinRemoved+" stale .crypted cache file(s), "+joplinBytes+" bytes")}catch(joplinErr){this.logger().warn("ResourceService: crypted cache cleanup error:",joplinErr)}}' +
    'async maintenance(){this.maintenanceCalls_.push(!0);try{await this.indexNoteResources(),await this.deleteOrphanResources(),await this.joplinCleanupStaleCrypted_()}finally{this.maintenanceCalls_.pop()}}';
  replaceOnce('crypted-cleanup-method-and-hook', oldMaintenance, method);

  const backupDir = path.join(outDir, 'backup');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupBundle = path.join(backupDir, 'main-html.bundle.js.before-crypted-cleanup');
  if (!fs.existsSync(backupBundle)) fs.writeFileSync(backupBundle, fs.readFileSync(bundlePath));
  fs.writeFileSync(bundlePath, bundle, 'utf8');
  console.log('patched', bundlePath, 'bytes', Buffer.byteLength(bundle));
} else {
  console.log('already patched:', bundlePath);
}

const report = {
  patchedAt: new Date().toISOString(),
  srcDir,
  bundlePath,
  applied,
  marker,
  bundleSha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  bundleBytes: Buffer.byteLength(bundle),
};
fs.writeFileSync(path.join(outDir, 'patch-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log('applied:', applied.join(', ') || '(none)');
