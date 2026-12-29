import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const src = 'D:/Program/Joplin/resources/app.asar';
const dst = 'D:/工作综合区/joplin-migration/work/crypt-cleanup-20261228/src';
if (fs.existsSync(dst)) throw new Error('dst exists');
asar.extractAll(src, dst);
console.log('extracted', dst);
