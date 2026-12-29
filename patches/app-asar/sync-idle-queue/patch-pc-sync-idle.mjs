import fs from 'node:fs';
import path from 'node:path';

const file = 'D:/工作综合区/joplin-migration/work/app-3.7.27-trailing-src/main-html.bundle.js';
let s = fs.readFileSync(file, 'utf8');

const oldMiddleware = 'await B1.reg.syncTarget().syncStarted()||B1.reg.scheduleSync(B1.reg.syncAsYouTypeInterval(),{syncSteps:NAl.default.partialSyncSteps})';
const newMiddleware = 'await B1.reg.syncTarget().syncStarted()?B1.reg.waitForSyncFinishedThenSync(B1.reg.syncAsYouTypeInterval(),{syncSteps:NAl.default.partialSyncSteps}):B1.reg.scheduleSync(B1.reg.syncAsYouTypeInterval(),{syncSteps:NAl.default.partialSyncSteps})';
if (!s.includes(oldMiddleware)) throw new Error('middleware sync snippet not found');
s = s.replace(oldMiddleware, newMiddleware);

const oldSignature = 'this.waitForSyncFinishedThenSync=async()=>{if(!e1.default.value("sync.target"))';
const newSignature = 'this.waitForSyncFinishedThenSync=async(t=0,n=null)=>{if(!e1.default.value("sync.target"))';
if (!s.includes(oldSignature)) throw new Error('waitForSyncFinishedThenSync signature not found');
s = s.replace(oldSignature, newSignature);

const oldSchedule = 'waitForSyncToFinish(),await this.scheduleSync(0)}finally{this.waitForReSyncCalls_.pop()}';
const newSchedule = 'waitForSyncToFinish(),await this.scheduleSync(t,n)}finally{this.waitForReSyncCalls_.pop()}';
if (!s.includes(oldSchedule)) throw new Error('waitForSyncFinishedThenSync schedule call not found');
s = s.replace(oldSchedule, newSchedule);

fs.writeFileSync(file, s, 'utf8');
console.log('PC sync-idle patch applied');
