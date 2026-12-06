// Infraestrutura dos testes do Ensaio: servidor estático, Chrome (via DevTools Protocol)
// e os helpers que rodam dentro da página (objeto T). Sem dependências: só Node 22+ e Chrome.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const TYPES = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.png':'image/png',
  '.webp':'image/webp', '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml' };

/* Servidor estático da pasta do app. O sw.js pode ser servido com outra VERSION, para testar a atualização. */
export function startServer(){
  let swVersion = null;
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    if (p === '/sw.js') {
      let src = fs.readFileSync(f, 'utf8');
      if (swVersion) src = src.replace(/var VERSION = '[^']*'/, "var VERSION = '" + swVersion + "'");
      res.writeHead(200, { 'content-type':'text/javascript', 'cache-control':'no-cache' }); res.end(src); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({
    origin: 'http://127.0.0.1:' + server.address().port,
    setSwVersion(v){ swVersion = v; },
    close(){ return new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); }); }
  })));
}

export function findChrome(){
  if (process.env.CHROME) return process.env.CHROME;
  const c = process.platform === 'win32' ? [
    path.join(process.env['PROGRAMFILES'] || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['PROGRAMFILES'] || 'C:/Program Files', 'Microsoft/Edge/Application/msedge.exe') ]
  : process.platform === 'darwin' ? [ '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium' ]
  : [ '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser' ];
  const hit = c.find(p => p && fs.existsSync(p));
  if (!hit) throw new Error('Chrome não encontrado. Defina a variável CHROME com o caminho do executável.');
  return hit;
}

/* Abre um Chrome novo, com perfil limpo numa pasta de caminho curto
   (o Windows trava o cache do service worker com caminhos de mais de 260 caracteres). */
export async function launchChrome({ headed = false } = {}){
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ens-'));
  const args = ['--remote-debugging-port=0', '--user-data-dir=' + profile, '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'];
  if (!headed) args.unshift('--headless=new');
  if (process.env.CI) args.push('--no-sandbox');
  args.push('about:blank');
  const proc = spawn(findChrome(), args, { stdio:'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = null;
  for (let i = 0; i < 150 && !port; i++) {
    await sleep(100);
    try { port = +fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch(e){}
  }
  if (!port) { proc.kill(); throw new Error('O Chrome não abriu a porta de depuração'); }
  let target = null;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(t => t.type === 'page'); } catch(e){}
    if (!target) await sleep(100);
  }
  if (!target) { proc.kill(); throw new Error('O Chrome não abriu uma aba'); }
  return { proc, profile, wsUrl: target.webSocketDebuggerUrl };
}

export async function closeChrome(chrome){
  if (!chrome) return;
  await new Promise(r => { if (chrome.proc.exitCode != null) return r(); chrome.proc.once('exit', r); chrome.proc.kill(); setTimeout(r, 5000); });
  for (let i = 0; i < 10; i++) { try { fs.rmSync(chrome.profile, { recursive:true, force:true }); break; } catch(e){ await sleep(300); } }
}

/* Página controlada pelo DevTools Protocol */
export class Page {
  constructor(wsUrl){ this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.errors = []; }
  async open(){
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', rej); });
    this.ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; this.errors.push(d.exception?.description || d.text); }
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
    });
    await this.cdp('Page.enable'); await this.cdp('Runtime.enable'); await this.cdp('Network.enable');
    await this.cdp('Page.setInterceptFileChooserDialog', { enabled:true });
    await this.cdp('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HELPERS });
    await this.mobile();
  }
  cdp(method, params = {}){
    return new Promise((res, rej) => {
      const i = ++this.id;
      const t = setTimeout(() => { this.pending.delete(i); rej(new Error('CDP sem resposta: ' + method)); }, 120000);
      this.pending.set(i, m => { clearTimeout(t); res(m); });
      this.ws.send(JSON.stringify({ id:i, method, params }));
    });
  }
  /* Avalia uma expressão na página (pode ser uma Promise) e devolve o valor */
  async ev(expr){
    const r = await this.cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  }
  /* Navega e espera a página ficar pronta: no app, até o cabeçalho ser desenhado (o IndexedDB pode demorar) */
  async go(url, wait = 1200){
    await this.cdp('Page.navigate', { url });
    await sleep(Math.min(wait, 400));
    const t0 = Date.now();
    while (Date.now() - t0 < 10000) {
      try { if (await this.ev(`document.readyState === 'complete' && (!document.querySelector('#hdr') || document.querySelector('#hdr').children.length > 0)`)) break; } catch(e){}
      await sleep(150);
    }
    await sleep(Math.max(0, wait - 400));
  }
  async mobile(width = 390, height = 844){ await this.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:2, mobile:true }); }
  async offline(on){ await this.cdp('Network.emulateNetworkConditions', { offline:on, latency:0, downloadThroughput:-1, uploadThroughput:-1 }); }
  async shot(file, format = 'png', quality){
    const r = await this.cdp('Page.captureScreenshot', quality ? { format, quality } : { format });
    fs.mkdirSync(path.dirname(file), { recursive:true });
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  }
  close(){ try { this.ws.close(); } catch(e){} }
}

/* Roda dentro da página antes do app: guarda o player (o primeiro Audio) e cria o objeto T */
export const PAGE_HELPERS = `
(function(){
  const _A = window.Audio;
  window.__as = [];
  window.Audio = function(...a){ const x = new _A(...a); if (!window.__a) window.__a = x; window.__as.push(x); return x; };
  window.__blobs = [];
  const _c = URL.createObjectURL;
  URL.createObjectURL = function(b){ if (b && b.type && /json|zip/.test(b.type)) window.__blobs.push(b); return _c.call(URL, b); };
  const T = window.T = {
    sleep: ms => new Promise(r => setTimeout(r, ms)),
    $: s => document.querySelector(s),
    click(s){ (typeof s === 'string' ? document.querySelector(s) : s).click(); },
    toast: () => document.querySelector('#toast').textContent,
    /* WAV de silêncio (8 kHz, 8 bits): o tamanho e a duração dependem dos segundos */
    wav(name, secs = 20){
      const rate = 8000, n = Math.round(rate * secs), b = new ArrayBuffer(44 + n), v = new DataView(b);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0,'RIFF'); v.setUint32(4, 36 + n, true); w(8,'WAVE'); w(12,'fmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
      v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32,1,true); v.setUint16(34,8,true); w(36,'data'); v.setUint32(40, n, true);
      new Uint8Array(b, 44).fill(128);
      return new File([b], name, { type:'audio/wav' });
    },
    /* WAV com bipes curtos (80 ms) nos segundos dados, como notas de um instrumento; o resto é silêncio */
    beeps(name, secs, times, freq = 440){
      const f = T.wav(name, secs);
      return f.arrayBuffer().then(b => {
        const rate = 8000, u = new Uint8Array(b, 44);
        times.forEach(t => { const i0 = Math.round(t * rate); for (let i = 0; i < 0.08 * rate && i0 + i < u.length; i++) u[i0 + i] = 128 + Math.round(90 * Math.sin(2 * Math.PI * freq * i / rate) * (1 - i / (0.08 * rate))); });
        return new File([b], name, { type:'audio/wav' });
      });
    },
    /* Coloca arquivos num input type=file e dispara o change */
    async give(sel, files, wait = 900){
      const dt = new DataTransfer(); [].concat(files).forEach(f => dt.items.add(f));
      const i = document.querySelector(sel); i.files = dt.files; i.dispatchEvent(new Event('change')); await T.sleep(wait);
    },
    async addFiles(list, wait = 2500){ await T.give('#file', list.map(x => typeof x === 'string' ? T.wav(x) : T.wav(x[0], x[1])), wait); },
    jsonFile: (obj, name = 'dados.json') => new File([JSON.stringify(obj)], name, { type:'application/json' }),
    idb(fn){ return new Promise((res, rej) => { const r = indexedDB.open('ensaio'); r.onsuccess = () => { const d = r.result; Promise.resolve(fn(d)).then(v => { d.close(); res(v); }, e => { d.close(); rej(e); }); }; r.onerror = () => rej(r.error); }); },
    getAll: (d, store) => new Promise(res => { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result); }),
    putAll: (d, store, items) => new Promise(res => { const t = d.transaction(store, 'readwrite'); items.forEach(x => t.objectStore(store).put(x)); t.oncomplete = res; }),
    async db(){ return T.idb(async d => { const out = { stores:[...d.objectStoreNames] }; for (const n of out.stores) if (n !== 'audio') out[n] = await T.getAll(d, n); return out; }); },
    audioKeys: () => T.idb(d => new Promise(res => { const q = d.transaction('audio').objectStore('audio').getAllKeys(); q.onsuccess = () => res(q.result); })),
    song: async t => (await T.db()).songs.find(s => s.title === t),
    /* Toca num item de um actionSheet pelo começo do texto */
    act(label){
      const all = [...document.querySelectorAll('#sheet .act')], b = all.find(x => x.textContent.trim().startsWith(label));
      if (!b) throw new Error('item "' + label + '" não encontrado em: ' + all.map(x => x.textContent.trim()).join(' | '));
      b.click();
    },
    /* Segura o dedo sobre um elemento por 0,7 s */
    async hold(el, wait = 600){
      if (typeof el === 'string') el = document.querySelector(el);
      const r = el.getBoundingClientRect(), o = { bubbles:true, clientX:r.x + 12, clientY:r.y + 8, pointerId:1 };
      el.dispatchEvent(new PointerEvent('pointerdown', o)); await T.sleep(700); el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); await T.sleep(wait);
    },
    line: i => document.querySelector('#lyrics .line[data-i="' + i + '"]'),
    async key(k, opts, wait = 350){
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key:k, bubbles:true, cancelable:true }, opts || {}))); await T.sleep(wait);
    },
    pos: () => +window.__a.currentTime.toFixed(1),
    playing: () => !window.__a.paused,
    title: () => document.querySelector('#pTitle').textContent,
    async openSong(t){
      if (document.querySelector('#player.open')) { T.click('#pClose'); await T.sleep(400); }
      T.click('[data-v=library]'); await T.sleep(300);
      let b = null;
      for (let i = 0; i < 40 && !b; i++) { b = [...document.querySelectorAll('#libList .row-main')].find(x => x.querySelector('.t').textContent === t); if (!b) await T.sleep(150); }
      if (!b) throw new Error('música "' + t + '" não está na lista');
      b.click(); await T.sleep(1300);
      if (!document.querySelector('#player.open')) { T.click('.mini-open'); await T.sleep(700); }
    },
    async setLyrics(text){
      T.click('#pEdit'); await T.sleep(550);
      T.act(document.querySelector('#sheet .act').textContent.trim().slice(0, 6)); await T.sleep(550);
      document.querySelector('#lyrTxt').value = text; T.click('#sheet [data-m=ok]'); await T.sleep(600);
    },
    lastBlob: re => window.__blobs.filter(b => re.test(b.type)).pop(),
    async b64(blob){ const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); },
    fromB64(b64, name, type){ const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], name, { type }); }
  };
})();`;

/* Comparação usada pelas verificações */
export function same(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
