// Self-heal the Joplin full-text search index.
//
// Joplin keeps `notes_normalized` / `notes_fts` up to date from `item_changes`.
// If a note never got a change record (for example after a bulk import that
// was interrupted by shutdown), the indexer never sees it again until a manual
// full rebuild. This patch adds:
//   1) a periodic (default hourly) consistency pass at the end of
//      SearchEngine.syncTables_(), and
//   2) a timer that wakes the same pass hourly even when nothing else happens.
//
// The pass indexes indexable notes that are missing from notes_normalized,
// reindexes notes whose cheap metadata fields drifted, and removes stale
// notes_normalized rows for notes that are no longer indexable.
//
// Inputs: a source tree extracted from the currently installed app.asar.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/search-index-selfheal-20261224');
const srcDir = process.env.SELFHEAL_SRC || path.join(outDir, 'src');
const intervalMs = Number(process.env.SELFHEAL_INTERVAL_MS || 3600000);
if (!Number.isFinite(intervalMs) || intervalMs < 1000) throw new Error('Invalid SELFHEAL_INTERVAL_MS: ' + intervalMs);

const bundlePath = path.join(srcDir, 'main-html.bundle.js');
let bundle = fs.readFileSync(bundlePath, 'utf8');
const marker = '/* joplin-search-index-selfheal v1 */';
const applied = [];

function replaceOnce(name, oldText, newText) {
  const count = bundle.split(oldText).length - 1;
  if (count !== 1) throw new Error(`Replacement "${name}" matched ${count} times (expected 1)`);
  bundle = bundle.replace(oldText, newText);
  applied.push(name);
}

if (!bundle.includes(marker)) {
  const methods = marker +
    'joplinScheduleSelfHeal_(){if(this.joplinSelfHealTimer_)return;this.joplinSelfHealTimer_=VGe.default.setTimeout(()=>{this.joplinSelfHealTimer_=null;try{this.scheduleSyncTables()}catch(joplinSelfHealTimerErr){this.logger().error("SearchEngine: self-heal timer error:",joplinSelfHealTimerErr)}},' + intervalMs + ')}' +
    'async joplinSelfHealNotesIndex_(){let joplinNow=Date.now();if(this.joplinLastSelfHealAt_&&joplinNow-this.joplinLastSelfHealAt_<' + intervalMs + ')return;this.joplinLastSelfHealAt_=joplinNow;let joplinDb=this.db(),joplinMissing=await joplinDb.selectAll("SELECT n.id FROM notes n LEFT JOIN notes_normalized nn ON nn.id = n.id WHERE n.is_conflict = 0 AND n.encryption_applied = 0 AND n.is_locked = 0 AND n.deleted_time = 0 AND nn.id IS NULL"),joplinDrifted=await joplinDb.selectAll("SELECT n.id FROM notes n JOIN notes_normalized nn ON nn.id = n.id WHERE n.is_conflict = 0 AND n.encryption_applied = 0 AND n.is_locked = 0 AND n.deleted_time = 0 AND (n.user_created_time IS NOT nn.user_created_time OR n.user_updated_time IS NOT nn.user_updated_time OR n.is_todo IS NOT nn.is_todo OR n.todo_completed IS NOT nn.todo_completed OR n.todo_due IS NOT nn.todo_due OR n.parent_id IS NOT nn.parent_id OR n.latitude IS NOT nn.latitude OR n.longitude IS NOT nn.longitude OR n.altitude IS NOT nn.altitude OR n.source_url IS NOT nn.source_url)"),joplinIds=[...new Set([...joplinMissing.map(r=>r.id),...joplinDrifted.map(r=>r.id)])],joplinFixed=0;' +
    'for(let joplinOffset=0;joplinOffset<joplinIds.length;joplinOffset+=100){let joplinBatch=joplinIds.slice(joplinOffset,joplinOffset+100),joplinRows=await AEe.default.modelSelectAll("SELECT "+e.relevantFields+" FROM notes WHERE id IN ("+AEe.default.escapeIdsForSql(joplinBatch)+") AND is_conflict = 0 AND encryption_applied = 0 AND is_locked = 0 AND deleted_time = 0"),joplinOps=[];for(let joplinRow of joplinRows){let joplinNorm=this.normalizeNote_(joplinRow);joplinOps.push({sql:"DELETE FROM notes_normalized WHERE id = ?",params:[joplinRow.id]}),joplinOps.push({sql:"INSERT INTO notes_normalized("+e.relevantFields+") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",params:[joplinRow.id,joplinNorm.title,joplinNorm.body,joplinNorm.user_created_time,joplinNorm.user_updated_time,joplinNorm.is_todo,joplinNorm.todo_completed,joplinNorm.todo_due,joplinNorm.parent_id,joplinNorm.latitude,joplinNorm.longitude,joplinNorm.altitude,joplinNorm.source_url]})}joplinOps.length&&(await joplinDb.transactionExecBatch(joplinOps),joplinFixed+=joplinRows.length)}' +
    'let joplinOrphan=await joplinDb.selectOne("SELECT count(*) AS total FROM notes_normalized WHERE NOT EXISTS (SELECT 1 FROM notes WHERE notes.id = notes_normalized.id AND notes.is_conflict = 0 AND notes.encryption_applied = 0 AND notes.is_locked = 0 AND notes.deleted_time = 0)"),joplinOrphanCount=joplinOrphan&&joplinOrphan.total||0;if(joplinOrphanCount){await joplinDb.exec("DELETE FROM notes_normalized WHERE NOT EXISTS (SELECT 1 FROM notes WHERE notes.id = notes_normalized.id AND notes.is_conflict = 0 AND notes.encryption_applied = 0 AND notes.is_locked = 0 AND notes.deleted_time = 0)")}if(joplinFixed||joplinOrphanCount){this.logger().info("SearchEngine: self-heal repaired "+joplinFixed+" note(s) (missing "+joplinMissing.length+", metadata drift "+joplinDrifted.length+") and removed "+joplinOrphanCount+" stale row(s)")}}';

  replaceOnce(
    'selfheal-methods',
    ',1e4))}async rebuildIndex(){return Xk.default.setValue("searchEngine.lastProcessedChangeId",0)',
    ',1e4))}' + methods + 'async rebuildIndex(){return Xk.default.setValue("searchEngine.lastProcessedChangeId",0)'
  );

  replaceOnce(
    'selfheal-schedule-on-sync',
    'async syncTables_(){if(this.isIndexing_)return;let t=o8a.taskStart("SearchEngine/syncTables");this.isIndexing_=!0,this.logger().info("SearchEngine: Updating FTS table..."),await bue.default.waitForAllSaved(),',
    'async syncTables_(){if(this.isIndexing_)return;let t=o8a.taskStart("SearchEngine/syncTables");this.isIndexing_=!0,this.joplinScheduleSelfHeal_(),this.logger().info("SearchEngine: Updating FTS table..."),await bue.default.waitForAllSaved(),'
  );

  replaceOnce(
    'selfheal-run-in-sync',
    'this.logger().info(e8a("SearchEngine: Updated FTS table in %dms. Inserted: %d. Deleted: %d",Date.now()-n,r.inserted,r.deleted)),this.isIndexing_=!1,t.onEnd()}',
    'try{await this.joplinSelfHealNotesIndex_()}catch(joplinSelfHealErr){this.logger().error("SearchEngine: self-heal error:",joplinSelfHealErr)}this.logger().info(e8a("SearchEngine: Updated FTS table in %dms. Inserted: %d. Deleted: %d",Date.now()-n,r.inserted,r.deleted)),this.isIndexing_=!1,t.onEnd()}'
  );

  replaceOnce(
    'selfheal-clear-timer',
    'async destroy(){return this.scheduleSyncTablesIID_&&(VGe.default.clearTimeout(this.scheduleSyncTablesIID_),this.scheduleSyncTablesIID_=null),e.instance_=null,',
    'async destroy(){return this.scheduleSyncTablesIID_&&(VGe.default.clearTimeout(this.scheduleSyncTablesIID_),this.scheduleSyncTablesIID_=null),this.joplinSelfHealTimer_&&(VGe.default.clearTimeout(this.joplinSelfHealTimer_),this.joplinSelfHealTimer_=null),e.instance_=null,'
  );

  const backupDir = path.join(outDir, 'backup');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupBundle = path.join(backupDir, 'main-html.bundle.js.before-selfheal');
  if (!fs.existsSync(backupBundle)) fs.writeFileSync(backupBundle, fs.readFileSync(bundlePath));
  fs.writeFileSync(bundlePath, bundle, 'utf8');
  console.log('patched', bundlePath, 'intervalMs', intervalMs, 'bytes', Buffer.byteLength(bundle));
} else {
  console.log('already patched:', bundlePath);
}

const report = {
  patchedAt: new Date().toISOString(),
  srcDir,
  bundlePath,
  intervalMs,
  applied,
  bundleSha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  bundleBytes: Buffer.byteLength(bundle),
  marker,
};
fs.writeFileSync(path.join(outDir, 'patch-report' + (intervalMs === 3600000 ? '' : '-test') + '.json'), JSON.stringify(report, null, 2) + '\n');
console.log('applied:', applied.join(', ') || '(none)');
