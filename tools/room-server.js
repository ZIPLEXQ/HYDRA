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

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rnd = (n) => Array.from(crypto.randomBytes(n), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const PORT = +arg('port', process.env.PORT || 7777);
const CODE = (arg('code', rnd(5)) + '').toUpperCase();
const GMKEY = (arg('gm', rnd(6)) + '').toUpperCase();
const LOGFILE = arg('log', path.join(__dirname, 'room-log.json'));
const LOG_MAX = 300, MAX_MSG = 2 * 1024 * 1024; // снимок листа с портретом может быть крупным

/* ---------- состояние комнаты ---------- */
const members = new Map(); // pid -> {pid,name,role,char,online,sock,seen}
let log = [], table = null;   // table — состояние стола ведущего (инициатива), видят все
try { log = JSON.parse(fs.readFileSync(LOGFILE, 'utf8')).slice(-LOG_MAX); } catch {}
let saveT = 0;
const saveLog = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(LOGFILE, JSON.stringify(log), () => {}), 1500); };

const pub = (m) => ({ pid: m.pid, name: m.name, role: m.role, online: m.online, char: m.char || null });
const send = (m, o) => { if (m.sock && m.online) wsSend(m.sock, JSON.stringify(o)); };
const all = (o, filter) => { const s = JSON.stringify(o); for (const m of members.values()) if (m.online && (!filter || filter(m))) wsSend(m.sock, s); };
const canSee = (m, r) => !r.priv || m.role === 'gm' || m.pid === r.pid;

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
    send(m, { t: 'welcome', you: pid, role: m.role, members: [...members.values()].map(pub), log: log.filter((r) => canSee(m, r)), table });
    all({ t: 'member', m: pub(m) }, (x) => x !== m);
    console.log(`+ ${m.name} (${m.role})`);
    return;
  }
  const m = ctx.m; m.seen = Date.now();
  switch (o.t) {
    case 'char': m.char = m.role === 'gm' ? null : (o.char || null); all({ t: 'member', m: pub(m) }); break;
    case 'roll': {
      const r = Object.assign({}, o.roll || {}, { id: rnd(8), pid: m.pid, who: m.name, at: Date.now(), priv: !!(o.roll && o.roll.priv) });
      log.push(r); if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX); saveLog();
      all({ t: 'roll', r }, (x) => canSee(x, r));
      break;
    }
    case 'table': if (m.role === 'gm') { table = o.table || null; all({ t: 'table', table }); } break;
    case 'clear': if (m.role === 'gm') { log = []; saveLog(); all({ t: 'cleared' }); } break;
    case 'kick': if (m.role === 'gm' && members.has(o.pid)) { const k = members.get(o.pid); if (k.online) wsClose(k.sock); members.delete(o.pid); all({ t: 'gone', pid: o.pid, removed: true }); } break;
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

/* ---------- HTTP + WebSocket (RFC 6455, минимально) ---------- */
const srv = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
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
    if (op === 10) continue;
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
