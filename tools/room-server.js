#!/usr/bin/env node
/* Player's Grimoire — сервер комнаты партии.
   Без зависимостей: только Node.js 18+.
   Запуск:  node room-server.js [--port 7777] [--code ABCD] [--gm KEY]
   Затем туннель:  cloudflared tunnel --url http://localhost:7777
              или: ngrok http 7777
   Игроки вставляют в лист адрес туннеля и код комнаты. */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rnd = (n) => Array.from(crypto.randomBytes(n), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const PORT = +arg('port', process.env.PORT || 7777);
const CODE = (arg('code', rnd(5)) + '').toUpperCase();
const GMKEY = (arg('gm', rnd(6)) + '').toUpperCase();
const LOGFILE = arg('log', path.join(__dirname, 'room-log.json'));
const LOG_MAX = 300, MAX_MSG = 8 * 1024 * 1024; // снимок листа с портретом и вид стола могут быть крупными
const ASSETS = arg('assets', path.join(os.tmpdir(), 'hydra-room', CODE)); // картинки виртуального стола

/* ---------- состояние комнаты ---------- */
const members = new Map(); // pid -> {pid,name,role,char,online,sock,seen}
let log = [], table = null;   // table — состояние стола ведущего (инициатива), видят все
try { log = JSON.parse(fs.readFileSync(LOGFILE, 'utf8')).slice(-LOG_MAX); } catch {}
let saveT = 0;
const saveLog = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(LOGFILE, JSON.stringify(log), () => {}), 1500); };

const pub = (m) => ({ pid: m.pid, name: m.name, role: m.role, online: m.online, char: m.char || null });
const send = (m, o) => { if (m.sock && m.online) wsSend(m.sock, JSON.stringify(o)); };
const all = (o, filter) => { const s = JSON.stringify(o); for (const m of members.values()) if (m.online && (!filter || filter(m))) wsSend(m.sock, s); };
const canSee = (m, r) => !r.priv || m.role === 'gm' || m.pid === r.pid || (Array.isArray(r.to) && r.to.includes(m.pid));   // to — кому шепчут

function onMsg(sock, ctx, raw) {
  let o; try { o = JSON.parse(raw); } catch { return; }
  if (!ctx.m) {
    if (o.t !== 'hello') return;
    const code = String(o.code || '').toUpperCase().trim();
    const isGm = code === GMKEY || code === CODE + '-' + GMKEY;
    if (code !== CODE && !isGm) { wsSend(sock, JSON.stringify({ t: 'error', msg: 'Неверный код комнаты' })); return wsClose(sock); }
    const pid = String(o.pid || '').slice(0, 64) || rnd(10);
    const old = members.get(pid);
    if (old && old.online && old.sock !== sock) { wsSend(old.sock, JSON.stringify({ t: 'error', msg: 'Вы зашли с другого окна' })); wsClose(old.sock); }
    const m = old || { pid };
    Object.assign(m, { name: String(o.name || 'Игрок').slice(0, 60), role: isGm ? 'gm' : 'player', char: isGm ? null : (o.char || m.char || null), online: true, sock, seen: Date.now() });
    members.set(pid, m); ctx.m = m;
    send(m, { t: 'welcome', you: pid, role: m.role, members: [...members.values()].map(pub), log: log.filter((r) => canSee(m, r)), table, v: 1 });
    all({ t: 'member', m: pub(m) }, (x) => x !== m);
    console.log(`+ ${m.name} (${m.role})`);
    return;
  }
  const m = ctx.m; m.seen = Date.now();
  switch (o.t) {
    case 'char': m.char = m.role === 'gm' ? null : (o.char || null); all({ t: 'member', m: pub(m) }); break;
    case 'roll': {
      const r = Object.assign({}, o.roll || {}, { id: rnd(8), pid: m.pid, who: m.name, at: Date.now(), priv: !!(o.roll && o.roll.priv) });
      if (JSON.stringify(r).length > 9000) break;   // запись ленты короткая, остальное — ошибка
      log.push(r); if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX); saveLog();
      all({ t: 'roll', r }, (x) => canSee(x, r));
      break;
    }
    case 'table': if (m.role === 'gm') { table = o.table || null; all({ t: 'table', table }); } break;
    case 'clear': if (m.role === 'gm') { log = []; saveLog(); all({ t: 'cleared' }); } break;
    // виртуальный стол: только передаём. Ведущий — кому угодно, игрок — ведущему, а всем лишь мимолётное (пинг, линейка)
    case 'v': {
      const s = JSON.stringify({ t: 'v', from: m.pid, d: o.d }), to = o.to, any = to === '*', pass = m.role === 'gm' ? (x) => any || x.pid === to || (Array.isArray(to) && to.includes(x.pid)) : any && s.length < 6000 && EPH.includes(o.d && o.d.k) ? () => true : (x) => x.role === 'gm';
      for (const x of members.values()) if (x.online && x !== m && pass(x)) wsSend(x.sock, s);
      break;
    }
    case 'kick': if (m.role === 'gm' && members.has(o.pid)) { const k = members.get(o.pid); if (k.online) { wsSend(k.sock, JSON.stringify({ t: 'error', msg: 'Ведущий убрал вас из комнаты' })); wsClose(k.sock); } members.delete(o.pid); all({ t: 'gone', pid: o.pid, removed: true }); } break;
    case 'ping': send(m, { t: 'pong' }); break;
  }
}
function onClose(ctx) {
  const m = ctx.m; if (!m || ctx.closed) return; ctx.closed = true;
  if (m.sock !== ctx.sock) return; // уже переподключился
  m.online = false; m.sock = null;
  all({ t: 'member', m: pub(m) });
  console.log(`- ${m.name}`);
}

/* ---------- картинки виртуального стола ----------
   POST /asset/have {ids} → {need}, PUT /asset?id&i&n&size — кусок файла (нужен код ведущего), GET /asset?id */
const EPH = ['ping', 'ruler', 'locked'];
const okId = (id) => /^[0-9a-f]{24}$/.test(id || '');
const body = (req, max) => new Promise((ok, no) => { const L = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { no(new Error('слишком большой кусок')); req.destroy(); } else L.push(d); }); req.on('end', () => ok(Buffer.concat(L))); req.on('error', no); });
async function asset(req, res, u) {
  const out = (code, o, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...h }); res.end(Buffer.isBuffer(o) ? o : JSON.stringify(o)); };
  if (roomCode(u.searchParams.get('code')) !== CODE) return out(404, { error: 'нет такой комнаты' });
  const id = u.searchParams.get('id'), file = path.join(ASSETS, String(id));
  if (req.method === 'GET') {
    if (!okId(id) || !fs.existsSync(file + '.json')) return out(404, { error: 'нет картинки' });
    const m = JSON.parse(fs.readFileSync(file + '.json', 'utf8'));
    return out(200, fs.readFileSync(file), { 'Content-Type': m.type, 'Cache-Control': 'public, max-age=31536000, immutable' });
  }
  if (String(req.headers['x-room-key'] || '').toUpperCase() !== GMKEY) return out(403, { error: 'нужен код ведущего' });
  fs.mkdirSync(ASSETS, { recursive: true });
  if (u.pathname === '/asset/have') { const { ids = [] } = JSON.parse((await body(req, 65536)).toString('utf8')); return out(200, { need: ids.filter((x) => okId(x) && !fs.existsSync(path.join(ASSETS, x + '.json'))) }); }
  if (req.method !== 'PUT' || !okId(id)) return out(400, { error: 'неверный запрос' });
  const i = +u.searchParams.get('i') || 0, n = +u.searchParams.get('n') || 1, size = +u.searchParams.get('size') || 0, data = await body(req, 4 << 20);
  if (size > 60 << 20) return out(413, { error: 'файл больше 60 МБ' });
  if (i === 0) fs.writeFileSync(file, data); else fs.appendFileSync(file, data);
  if (i === n - 1) { const got = fs.statSync(file).size; if (got !== size) { fs.unlinkSync(file); return out(409, { error: 'файл дошёл не целиком' }); } fs.writeFileSync(file + '.json', JSON.stringify({ type: String(req.headers['content-type'] || 'image/webp').slice(0, 60), size })); }
  return out(200, { ok: true });
}
const roomCode = (c) => String(c || '').toUpperCase().trim().split('-')[0];

/* ---------- HTTP + WebSocket (RFC 6455, минимально) ---------- */
const srv = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, PUT, POST', 'Access-Control-Allow-Headers': 'content-type, x-room-key', 'Access-Control-Max-Age': '86400' }); return res.end(); }
  if (u.pathname.startsWith('/asset')) return asset(req, res, u).catch((e) => { try { res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: e.message })); } catch {} });
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`Player's Grimoire: комната работает. Игроков в сети: ${[...members.values()].filter((m) => m.online).length}\n`);
});
srv.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') return sock.destroy();
  const acc = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  sock.setNoDelay(true);
  const ctx = { sock, m: null, buf: Buffer.alloc(0), frag: [] };
  sock.on('data', (d) => { ctx.buf = Buffer.concat([ctx.buf, d]); if (ctx.buf.length > MAX_MSG + 16) return sock.destroy(); parse(ctx); });
  sock.on('close', () => onClose(ctx));
  sock.on('error', () => onClose(ctx));
});
function parse(ctx) {
  for (;;) {
    const b = ctx.buf; if (b.length < 2) return;
    const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > MAX_MSG) return ctx.sock.destroy();
    const need = off + (masked ? 4 : 0) + len; if (b.length < need) return;
    let data = b.subarray(off + (masked ? 4 : 0), need);
    if (masked) { const k = b.subarray(off, off + 4); data = Buffer.from(data); for (let i = 0; i < data.length; i++) data[i] ^= k[i & 3]; }
    ctx.buf = b.subarray(need);
    if (op === 8) return wsClose(ctx.sock);
    if (op === 9) { wsFrame(ctx.sock, 10, data); continue; }
    if (op === 10) { if (ctx.m) ctx.m.seen = Date.now(); continue; } // молчит, но жив
    if (op === 1 || op === 0) { ctx.frag.push(data); if (fin) { const txt = Buffer.concat(ctx.frag).toString('utf8'); ctx.frag = []; onMsg(ctx.sock, ctx, txt); } }
  }
}
function wsFrame(sock, op, payload) {
  if (sock.destroyed) return;
  const n = payload.length; let h;
  if (n < 126) h = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  sock.write(Buffer.concat([h, payload]));
}
const wsSend = (sock, s) => wsFrame(sock, 1, Buffer.from(s, 'utf8'));
const wsClose = (sock) => { try { wsFrame(sock, 8, Buffer.alloc(0)); sock.end(); } catch {} };

// держим туннель живым и выкидываем «мёртвые» соединения
setInterval(() => { const now = Date.now(); for (const m of members.values()) if (m.online) { if (now - m.seen > 70000) m.sock.destroy(); else wsFrame(m.sock, 9, Buffer.alloc(0)); } }, 25000);

srv.listen(PORT, () => {
  console.log(`\n  Комната Player's Grimoire запущена на порту ${PORT}`);
  console.log(`  Код для игроков:   ${CODE}`);
  console.log(`  Код ведущего:      ${CODE}-${GMKEY}   (не показывайте игрокам)`);
  console.log(`\n  Теперь откройте туннель в другом окне:`);
  console.log(`    cloudflared tunnel --url http://localhost:${PORT}`);
  console.log(`    или  ngrok http ${PORT}\n`);
});
