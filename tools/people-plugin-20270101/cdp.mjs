// Tiny CDP helper: node cdp.mjs <targetUrlSubstr> eval "<js expr>" | shot <png path>
import fs from 'node:fs';
const [targetSub, action, arg] = process.argv.slice(2);
const port = process.env.CDP_PORT || '9223';
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find(t => (t.url || '').includes(targetSub) || (t.title || '').includes(targetSub));
if (!target) { console.error('target not found', targetSub, targets.map(t => t.url)); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params = {}) => new Promise((resolve, reject) => { const mid = ++id; pending.set(mid, { resolve, reject }); ws.send(JSON.stringify({ id: mid, method, params })); });
if (action === 'eval') {
  const r = await send('Runtime.evaluate', { expression: arg, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) { console.error('EXCEPTION', JSON.stringify(r.exceptionDetails).slice(0, 800)); process.exitCode = 1; }
  else { const v = r.result.value; console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1)); }
} else if (action === 'click') {
  const [x, y] = arg.split(',').map(Number);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  console.log('clicked', x, y);
} else if (action === 'shot') {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(arg, Buffer.from(r.data, 'base64'));
  console.log('saved', arg);
} else { console.error('unknown action'); process.exitCode = 1; }
ws.close();
