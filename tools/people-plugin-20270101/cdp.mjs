// Tiny CDP helper: node cdp.mjs <targetUrlSubstr> eval "<js expr>" | shot <png path>
import fs from 'node:fs';
const [targetSub, action, arg] = process.argv.slice(2);
const port = process.env.CDP_PORT || '9223';
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find(t => (t.url || '').includes(targetSub) || (t.title || '').includes(targetSub));
if (!target) { console.error('target not found', targetSub, targets.map(t => t.url)); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const events = [];
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } else if (m.method === 'Runtime.consoleAPICalled' || m.method === 'Log.entryAdded' || m.method === 'Runtime.exceptionThrown') { events.push(m); } };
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
} else if (action === 'logs') {
  const ms = Number(arg || 2500);
  await send('Runtime.enable'); await send('Log.enable');
  await new Promise(r => setTimeout(r, ms));
  for (const m of events) {
    if (m.method === 'Runtime.consoleAPICalled') {
      const args = (m.params.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || a.type));
      console.log('CONSOLE', m.params.type, args.join(' ').slice(0, 500));
    } else if (m.method === 'Log.entryAdded') {
      console.log('LOG', m.params.entry.level, String(m.params.entry.text || '').slice(0, 500));
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      console.log('EXCEPTION', String((d.exception && d.exception.description) || d.text || '').slice(0, 1500), 'line', d.lineNumber, 'col', d.columnNumber);
    }
  }
} else { console.error('unknown action'); process.exitCode = 1; }
ws.close();
