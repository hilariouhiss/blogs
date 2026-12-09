// A small probe: loads one page of the prototype in headless Chrome (served over http, so its module
// scripts run) and prints what a JavaScript expression returns. For looking into a check's finding
// or measuring a layout by hand; it judges nothing.
//
//   node tools/probe.mjs <page.html> <width>x<height> [--scroll=<px>|--to=<selector>] [--dark] [--reduced] -- "<expression>"
//
// The expression may await (it runs as an async function body); its value is printed as JSON.
// Chrome uses the folder .taste-skill/chrome-probe under the prototype and is closed by its own PID.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [page = 'index.html', size = '1440x900', ...rest] = process.argv.slice(2);
const dash = rest.indexOf('--');
const flags = rest.slice(0, dash < 0 ? undefined : dash).filter(a => a.startsWith('--'));
const expr = dash < 0 ? 'document.title' : rest.slice(dash + 1).join(' ');
const flag = name => { const f = flags.find(a => a.startsWith(`--${name}=`)); return f ? f.slice(name.length + 3) : (flags.includes(`--${name}`) ? true : null); };
const [W, H] = size.split('x').map(Number);

const local = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : null;
const chromeExe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', local,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
if (!chromeExe) { console.error('no Chrome found'); process.exit(2); }

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(SITE) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

const profile = path.join(SITE, '.taste-skill', 'chrome-probe');
fs.mkdirSync(profile, { recursive: true });
const portFile = path.join(profile, 'DevToolsActivePort');
fs.rmSync(portFile, { force: true });   // a former run's port would be read as this one's
const args = ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio', 'about:blank'];
if (flag('dark')) args.push('--force-dark-mode', '--enable-features=WebContentsForceDark');
const child = spawn(chromeExe, args, { stdio: 'ignore' });
const exit = code => { try { child.kill(); } catch {} server.close(); process.exit(code); };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));

let ws;
try {
  let debugPort = 0;
  for (let i = 0; i < 100 && !debugPort; i++) {   // Chrome rewrites the file: read it once it is whole
    try { debugPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) || 0; } catch {}
    if (!debugPort) await sleep(100);
  }
  if (!debugPort) throw new Error('Chrome wrote no debugging port');
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    target = list.find(t => t.type === 'page');
    if (!target) await sleep(100);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) return { error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
    return r.result.result.value;
  };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 640 });
  if (flag('reduced')) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  if (flag('dark')) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const [pathPart, query] = page.split('?');
  const url = `http://127.0.0.1:${port}/${encodeURIComponent(pathPart)}${query ? '?' + query : ''}`;
  await send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) { if (await evaluate('document.readyState === "complete"')) break; await sleep(100); }
  await evaluate('document.fonts.ready.then(() => true)');
  if (flag('scroll')) await evaluate(`window.scrollTo(0, ${Number(flag('scroll'))}); true`);
  if (flag('to')) await evaluate(`window.scrollTo(0, Math.round(document.querySelector(${JSON.stringify(flag('to'))}).getBoundingClientRect().top + scrollY)); true`);
  await sleep(1200);
  // --fonts="<expression returning strings>": which font draws each string in the page's code face (13px)
  if (flag('fonts')) {
    await evaluate(`(() => { document.querySelectorAll('.__pf').forEach(e => e.remove()); for (const s of ${flag('fonts')}) { const sp = document.createElement('span'); sp.className = '__pf'; sp.style.cssText = 'font:400 13px var(--font-mono);white-space:pre'; sp.textContent = s; document.body.append(sp); } return true; })()`);
    await send('DOM.enable'); await send('CSS.enable');
    const doc = await send('DOM.getDocument', { depth: 0 });
    const strings = await evaluate(`${flag('fonts')}`);
    const fonts = [];
    for (let i = 0; i < strings.length; i++) {
      const q = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: `.__pf:nth-of-type(${i + 1})` });
      const pf = q.result && q.result.nodeId ? await send('CSS.getPlatformFontsForNode', { nodeId: q.result.nodeId }) : null;
      fonts.push({ text: strings[i], width: await evaluate(`document.querySelectorAll('.__pf')[${i}].getBoundingClientRect().width`), fonts: pf && pf.result ? pf.result.fonts.map(f => `${f.familyName}${f.isCustomFont ? ' (web)' : ''}×${f.glyphCount}`) : ['?'] });
    }
    console.log(JSON.stringify(fonts, null, 1));
    exit(0);
  }
  const out = await evaluate(`(async () => { ${expr} })()`);
  console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
  exit(0);
} catch (e) {
  console.error(String(e && e.stack || e));
  exit(1);
}
