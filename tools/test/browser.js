/* Проверка в настоящем браузере без сторонних библиотек: запускает Chrome или Edge без окна и управляет им по CDP.
   const B = require('./browser'); const b = await B.launch({ scale: 2 }); const p = await b.page(url, { w: 1600, h: 900 }); await p.eval('1+1'); await p.shot('a.png'); await b.close(); */
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const BIN = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f => f && fs.existsSync(f));
const wait = ms => new Promise(r => setTimeout(r, ms));
class Page {
  constructor(b, sid, tid) { this.b = b; this.sid = sid; this.tid = tid; this.log = []; }
  cmd(m, p = {}) { return this.b.cmd(m, p, this.sid); }
  async eval(js) { const r = await this.cmd('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, replMode: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  в: ' + js.slice(0, 160)); return r.result.value; }
  async until(js, ms = 15000, what = js) { const t = Date.now(); for (;;) { if (await this.eval(js).catch(() => false)) return true; if (Date.now() - t > ms) throw new Error('не дождался: ' + what); await wait(60); } }
  async go(url) { await this.cmd('Page.navigate', { url }); await wait(150); await this.until("document.readyState==='complete'"); }
  async size(w, h, scale = 1, mobile = false) { await this.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile }); }
  mouse(type, x, y, o = {}) { return this.cmd('Input.dispatchMouseEvent', { type, x, y, button: o.b || 'none', buttons: o.buttons ?? 0, clickCount: o.n || 0, modifiers: o.mod || 0, deltaX: o.dx, deltaY: o.dy }); }
  async click(x, y, o = {}) { const b = o.b || 'left', bt = b === 'right' ? 2 : 1; await this.mouse('mouseMoved', x, y, { mod: o.mod }); for (let n = 1; n <= (o.n || 1); n++) { await this.mouse('mousePressed', x, y, { b, buttons: bt, n, mod: o.mod }); await this.mouse('mouseReleased', x, y, { b, n, mod: o.mod }); } await wait(o.wait ?? 60); }
  async drag(a, z, o = {}) { const b = o.b || 'left', bt = b === 'right' ? 2 : 1, N = o.steps || 8; await this.mouse('mouseMoved', ...a); await this.mouse('mousePressed', ...a, { b, buttons: bt, n: 1, mod: o.mod }); for (let i = 1; i <= N; i++) { await this.mouse('mouseMoved', a[0] + (z[0] - a[0]) * i / N, a[1] + (z[1] - a[1]) * i / N, { b, buttons: bt, mod: o.mod }); await wait(16); } if (o.hold) return; await this.mouse('mouseReleased', ...z, { b, n: 1, mod: o.mod }); await wait(o.wait ?? 60); }
  async key(code, o = {}) { const K = { Escape: 27, Enter: 13, Tab: 9, Space: 32, Delete: 46, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8 }, vk = K[code] || (/^Key(.)$/.exec(code)?.[1] || /^Digit(.)$/.exec(code)?.[1] || ' ').charCodeAt(0), key = code === 'Space' ? ' ' : /^Key/.test(code) ? code[3].toLowerCase() : /^Digit/.test(code) ? code[5] : code, p = { code, key, windowsVirtualKeyCode: vk, modifiers: o.mod || 0 }; await this.cmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p }); if (key.length === 1 && !o.mod) await this.cmd('Input.dispatchKeyEvent', { type: 'char', text: key, ...p }); await this.cmd('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await wait(o.wait ?? 60); }
  type(text) { return this.cmd('Input.insertText', { text }); }
  // нажать на элемент страницы настоящим щелчком
  async press(sel, o = {}) { const find = () => this.eval(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.getClientRects().length&&(!${JSON.stringify(o.text || '')}||e.textContent.includes(${JSON.stringify(o.text || '')})));if(!e)return null;e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=document.elementFromPoint(x,y);return [x,y,!t||e.contains(t)||(t.contains(e)&&t!==document.body&&t!==document.documentElement)?'':t.tagName+'.'+t.className]})()`); let r = await find(); for (let i = 0; (!r || r[2]) && i < 40; i++) { await wait(75); r = await find(); } if (r?.[2]) console.log('  перекрыто:', sel, '←', r[2]); if (!r) throw new Error('нет элемента ' + sel + (o.text ? ' «' + o.text + '»' : '')); await this.click(r[0], r[1], o); return r; }
  async shot(file, o = {}) { const r = await this.cmd('Page.captureScreenshot', { format: /\.jpe?g$/.test(file) ? 'jpeg' : 'png', quality: /\.jpe?g$/.test(file) ? o.q || 90 : undefined, clip: o.clip && { ...o.clip, scale: 1 } }); fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; }
  get errors() { return this.log.filter(l => l.bad).map(l => l.text); }
  close() { return this.b.cmd('Target.closeTarget', { targetId: this.tid }); }
}
module.exports = {
  wait, BIN, Page,
  async launch(o = {}) {
    if (!BIN) throw new Error('Не нашёл Chrome или Edge');
    const dir = o.profile || fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-test-'));
    const pr = spawn(BIN, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(o.args || []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const ws = await new Promise((ok, no) => { let s = ''; const t = setTimeout(() => no(new Error('браузер не ответил: ' + s.slice(0, 400))), 20000); pr.stderr.on('data', d => { s += d; const m = /DevTools listening on (ws:\S+)/.exec(s); if (m) { clearTimeout(t); ok(m[1]); } }); pr.on('exit', c => no(new Error('браузер закрылся ' + c))); });
    const so = new WebSocket(ws); await new Promise((ok, no) => { so.onopen = ok; so.onerror = no; });
    const b = { n: 0, q: new Map(), pages: new Map(), pr, dir,
      cmd(method, params = {}, sessionId) { return new Promise((ok, no) => { const id = ++this.n; this.q.set(id, { ok, no, method }); so.send(JSON.stringify({ id, method, params, sessionId })); }); },
      // ctx: true — отдельный игрок со своей памятью (как другой компьютер)
      async page(url, o = {}) {
        const browserContextId = o.ctx ? (await this.cmd('Target.createBrowserContext')).browserContextId : undefined, { targetId } = await this.cmd('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: !!o.ctx }), { sessionId } = await this.cmd('Target.attachToTarget', { targetId, flatten: true }), p = new Page(this, sessionId, targetId); this.pages.set(sessionId, p);
        await p.cmd('Page.enable'); await p.cmd('Runtime.enable'); await p.cmd('Log.enable'); await p.cmd('Emulation.setFocusEmulationEnabled', { enabled: true }); if (o.offline) await p.cmd('Network.enable'); await p.size(o.w || 1600, o.h || 900, o.scale || 1, o.mobile); if (o.init) await p.cmd('Page.addScriptToEvaluateOnNewDocument', { source: o.init }); if (url) await p.go(url); return p;
      },
      async close() { try { await this.cmd('Browser.close'); } catch { } so.close(); await wait(400); if (!pr.killed) pr.kill(); if (!o.profile) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { } } };
    so.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const r = b.q.get(m.id); b.q.delete(m.id); if (m.error) r?.no(new Error(r.method + ': ' + m.error.message)); else r?.ok(m.result); return; } const p = b.pages.get(m.sessionId); if (!p) return; if (m.method === 'Runtime.exceptionThrown') p.log.push({ bad: true, text: m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text }); else if (m.method === 'Runtime.consoleAPICalled') p.log.push({ bad: m.params.type === 'error', text: m.params.args.map(a => a.value ?? a.description ?? '').join(' ') }); else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') p.log.push({ bad: true, text: m.params.entry.text + ' ' + (m.params.entry.url || '') }); };
    return b;
  },
};
