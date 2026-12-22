import { execFileSync, spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CHROME = process.env.CHROME_PATH || {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
}[process.platform] || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const argv = process.argv.slice(2);
const effect = argv[0];
const opt = {};
for (let i = 1; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) throw new Error('unexpected argument ' + argv[i]);
  const key = argv[i].slice(2);
  opt[key] = i + 1 < argv.length && !argv[i + 1].startsWith('--') ? argv[++i] : true;
}
const [width, height] = String(opt.size || '960x540').split('x').map(Number);
const samples = Number(opt.samples || 4);
const VIDEO_FPS = 60, VIDEO_SAMPLES = { blades: 64, frost: 24, smoke: 24, teleport: 24 };
const LOOP_SEAM = { fire: 0.6 };
const quality = opt.quality || 'high';
const times = typeof opt.t === 'string' ? opt.t.split(',').map(Number) : null;
const outDir = path.resolve(typeof opt.out === 'string' ? opt.out : path.join(ROOT, 'renders', 'tmp'));

const logs = [];
let chrome, ws, session, profile;
let nextId = 0;
const pending = new Map();

function send(method, params = {}, sess = session) {
  const id = ++nextId;
  const msg = { id, method, params };
  if (sess) msg.sessionId = sess;
  ws.send(JSON.stringify(msg));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`timeout waiting for ${method}`)); }, 600000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
  });
}

function onMessage(ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.reject(new Error(`${m.error.message} ${m.error.data || ''}`));
    else p.resolve(m.result);
    return;
  }
  const p = m.params || {};
  if (m.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' || p.type === 'log')) {
    logs.push({ level: p.type, text: (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 1500) });
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = p.exceptionDetails || {};
    logs.push({ level: 'error', text: `${d.exception?.description || d.text} @ ${d.url || ''}:${d.lineNumber ?? ''}`.slice(0, 3000) });
  } else if (m.method === 'Log.entryAdded') {
    const e = p.entry || {};
    if (e.level === 'error' || e.level === 'warning') logs.push({ level: e.level, text: `${e.text} ${e.url || ''}`.slice(0, 600) });
  } else if (m.method === 'Inspector.targetCrashed') {
    logs.push({ level: 'error', text: 'the page crashed (GPU memory or watchdog)' });
    for (const q of pending.values()) q.reject(new Error('page crashed'));
    pending.clear();
  }
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
}

const WARM = path.join(os.tmpdir(), 'vfxforge-chrome-warm');

async function launch() {
  try { await start(); } catch (e) {
    try { chrome?.kill('SIGKILL'); } catch {}
    rmSync(WARM, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    await start();
  }
}

async function start() {
  profile = WARM;
  mkdirSync(profile, { recursive: true });
  for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) rmSync(path.join(profile, f), { force: true });
  chrome = spawn(CHROME, [
    '--headless', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars',
    '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--allow-file-access-from-files',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome did not start: ' + err.slice(-1200))), 30000);
    chrome.stderr.on('data', (d) => {
      err = (err + d).slice(-4000);
      const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    chrome.on('error', (e) => { clearTimeout(timer); reject(new Error(`Could not start Chrome at ${CHROME}. Set CHROME_PATH. ${e.message}`)); });
    chrome.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited (${code}): ${err.slice(-1200)}`)); });
  });
  ws = new WebSocket(url);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('devtools socket failed')); });
  ws.onmessage = onMessage;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  session = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Inspector.enable');
}

function close() {
  try { chrome?.kill('SIGKILL'); } catch {}
}
process.on('SIGINT', () => { close(); process.exit(130); });
process.on('SIGTERM', () => { close(); process.exit(143); });

const writeDataURL = (url, file) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved ' + file);
};

const frameExpr = (t, w, h, jpeg = 0, s = samples, fps = Number(opt.fps || VIDEO_FPS)) => `FXCapture.frame(${JSON.stringify({ t, width: w, height: h, samples: s, jpeg, fps, shutter: opt.shutter ? Number(opt.shutter) / 360 / fps : undefined })})`;
const stillExpr = (t, w, h, jpeg = 0) => (opt.live ? `FXCapture.live(${JSON.stringify({ t, width: w, height: h, frames: 30, jpeg })})` : frameExpr(t, w, h, jpeg));

async function main() {
  if (!effect) throw new Error('usage: node tools/render.mjs <effect> [options]');
  await launch();
  const url = pathToFileURL(path.join(ROOT, 'index.html'));
  url.search = `?effect=${encodeURIComponent(effect)}&capture=1&quality=${quality}${opt.live && !opt.video ? '&live=1' : ''}`;
  await send('Page.navigate', { url: url.href });
  const t0 = Date.now();
  for (;;) {
    await sleep(100);
    const state = await evaluate(`document.readyState === 'complete' ? (window.FXCapture ? 'ok' : 'fail:' + (window.FXErrors || []).join('\\n')) : 'wait'`).catch(() => 'wait');
    if (state === 'ok') break;
    if (state.startsWith('fail')) throw new Error('page did not start:\n' + state.slice(5));
    if (Date.now() - t0 > 60000) throw new Error('page load timed out');
  }
  const info = await evaluate('FXCapture.ready');
  console.log(`[${effect}] ready in ${((Date.now() - t0) / 1000).toFixed(1)}s, duration ${info.duration}s, quality ${quality}, gpu textures ${info.gpuMB} MB`);
  const duration = info.duration;

  if (typeof opt.eval === 'string') console.log('eval:', JSON.stringify(await evaluate(opt.eval)));

  if (opt.stats) {
    const at = typeof opt.stats === 'string' ? opt.stats.split(',').map(Number) : [duration * 0.25, duration * 0.6];
    for (const t of at) console.log('stats', JSON.stringify(await evaluate(`FXCapture.stats(${t})`)));
  }

  if (opt.sheet) {
    const list = times || Array.from({ length: 9 }, (_, i) => +(((i + 0.5) / 9) * duration).toFixed(2));
    const cols = Number(opt.cols || (list.length <= 4 ? 2 : 3));
    const cw = Number(opt.cell || 640), ch = Math.round((cw * height) / width);
    await evaluate('window.__cells = []');
    for (const t of list) {
      const s = Date.now();
      await evaluate(`${stillExpr(t, width, height)}.then((u) => { window.__cells.push(u); return 1; })`);
      console.log(`  t=${t}s rendered in ${((Date.now() - s) / 1000).toFixed(1)}s`);
    }
    const sheet = await evaluate(`(async () => {
      const cols = ${cols}, cw = ${cw}, ch = ${ch}, labels = ${JSON.stringify(list.map((t) => `t=${t}s`))};
      const rows = Math.ceil(window.__cells.length / cols);
      const c = document.createElement('canvas'); c.width = cols * cw + (cols - 1) * 4; c.height = rows * ch + (rows - 1) * 4;
      const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
      for (let i = 0; i < window.__cells.length; i++){
        const im = new Image(); im.src = window.__cells[i]; await im.decode();
        const x = (i % cols) * (cw + 4), y = Math.floor(i / cols) * (ch + 4);
        g.drawImage(im, x, y, cw, ch);
        g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + 6, y + 6, 74, 20);
        g.fillStyle = '#fff'; g.font = '13px Menlo'; g.fillText(labels[i], x + 12, y + 20);
      }
      return c.toDataURL('image/png');
    })()`);
    writeDataURL(sheet, path.resolve(opt.sheet === true ? path.join(outDir, `${effect}-sheet.png`) : opt.sheet));
  }

  if (times && !opt.sheet && !opt.video && !opt.bench) {
    for (const t of times) {
      const s = Date.now();
      const data = await evaluate(stillExpr(t, width, height, opt.jpg ? 0.95 : 0));
      writeDataURL(data, path.join(outDir, `${opt.name || effect}-t${t.toFixed(2)}.${opt.jpg ? 'jpg' : 'png'}`));
      const used = await evaluate('FXCapture.runner.lastSamples');
      if (typeof opt.peek === 'string') console.log('peek', t, JSON.stringify(await evaluate(opt.peek)));
      console.log(`  t=${t}s took ${((Date.now() - s) / 1000).toFixed(1)}s${used > samples ? ` (${used} samples)` : ''}`);
    }
  }

  if (opt.video) {
    const fps = Number(opt.fps || VIDEO_FPS), from = Number(opt.from || 0), to = Number(opt.to || duration);
    const file = path.resolve(opt.video === true ? path.join(outDir, `${effect}.mp4`) : opt.video);
    mkdirSync(path.dirname(file), { recursive: true });
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(opt.crf || 18), '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-movflags', '+faststart', file],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((resolve, reject) => ff.on('close', (c) => (c === 0 ? resolve() : reject(new Error('ffmpeg exit ' + c)))));
    const n = Math.round((to - from) * fps);
    const videoSamples = Number(opt.samples || VIDEO_SAMPLES[effect] || Math.max(16, info.videoSamples || 0, info.lens ? 24 : 16));
    const seam = from === 0 && Math.abs(to - duration) < 1e-6 ? Math.min(Math.round((LOOP_SEAM[effect] || 0) * fps), n) : 0;
    const s = Date.now();
    let warm = s;
    let most = videoSamples, rendered = 0;
    const render = async (i, jpeg, then) => {
      const data = await evaluate(frameExpr(from + i / fps, width, height, jpeg, videoSamples, fps) + (then ? `.then(${then})` : ''));
      if (!rendered++) warm = Date.now();
      most = Math.max(most, await evaluate('FXCapture.runner.lastSamples'));
      if (rendered % 30 === 0) console.log(`  video ${rendered}/${n + seam} frames, ${((Date.now() - s) / rendered).toFixed(0)} ms/frame`);
      return data;
    };
    const pipe = async (data) => {
      if (!ff.stdin.write(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    };
    if (seam) {
      await evaluate('window.__held = []');
      for (let i = 0; i < seam; i++) await render(i, 0.97, `(u) => { window.__held[${i}] = u; return 1; }`);
    }
    for (let i = seam; i < n; i++) await pipe(await render(i, 0.97));
    for (let i = 0; i < seam; i++) {
      const k = (i + 1) / (seam + 1);
      await pipe(await render(n + i, 0, `async (u) => {
        const a = new Image(), b = new Image();
        a.src = u; b.src = window.__held[${i}];
        await Promise.all([a.decode(), b.decode()]);
        const c = document.createElement('canvas'); c.width = a.width; c.height = a.height;
        const g = c.getContext('2d'); g.drawImage(a, 0, 0); g.globalAlpha = ${(k * k * (3 - 2 * k)).toFixed(4)}; g.drawImage(b, 0, 0);
        return c.toDataURL('image/jpeg', 0.97);
      }`));
    }
    ff.stdin.end();
    await done;
    console.log(`  ${n} frames at ${fps} fps, ${videoSamples} samples${most > videoSamples ? ` (up to ${most} in fast moments)` : ''}${seam ? `, looped over ${seam} frames` : ''}, ${((Date.now() - warm) / Math.max(1, rendered - 1)).toFixed(0)} ms/frame after a ${((warm - s) / 1000).toFixed(1)} s first frame`);
    console.log('saved ' + file);
  }

  if (opt.bench) {
    const t = times ? times[0] : duration * 0.4;
    console.log('bench', JSON.stringify(await evaluate(`FXCapture.bench({t: ${t}, width: ${width}, height: ${height}})`)));
    let free = '?';
    try { free = execFileSync('/usr/bin/memory_pressure', ['-Q']).toString().match(/free percentage:\s*(\d+)%/)?.[1] ?? '?'; } catch {}
    console.log(`bench machine: load ${os.loadavg().map((l) => l.toFixed(1)).join(' ')} on ${os.cpus().length} cpus, memory free ${free}%`);
  }

  const inPage = await evaluate('window.FXErrors || []');
  for (const e of inPage) logs.push({ level: 'error', text: e });
}

let code = 0;
try {
  await main();
} catch (e) {
  console.error('FAILED: ' + (e.stack || e.message));
  code = 1;
}
const bad = logs.filter((l) => l.level !== 'log');
const chatter = logs.filter((l) => l.level === 'log').slice(0, 20);
for (const l of chatter) console.log('console.log:', l.text);
if (bad.length) {
  const seen = new Map();
  for (const l of bad) seen.set(l.level + ': ' + l.text, (seen.get(l.level + ': ' + l.text) || 0) + 1);
  console.log(`---- ${bad.length} browser warnings/errors ----`);
  for (const [text, n] of [...seen].slice(0, 12)) console.log((n > 1 ? `(x${n}) ` : '') + text);
  if (bad.some((l) => l.level === 'error')) code = code || 2;
} else console.log('no browser errors');
close();
process.exit(code);
