/* Player's Grimoire — облачные комнаты партии (Cloudflare Workers + Durable Objects).
   Тот же протокол, что у tools/room-server.js, только комнат много и адрес постоянный.
   GET  /new            → { code, gm }  новая комната: код игроков и код ведущего (CODE-СЕКРЕТ)
   WS   /ws?code=XXXXX  → подключение (дальше hello с тем же кодом)
   Комната — один Durable Object, имя = код игроков. Соединения «спят» между сообщениями (бесплатно).
   Виртуальный стол (js/vtt/net.js) ходит через ту же комнату:
     сообщения { t: 'v', to, d } только передаются, в хранилище не пишутся;
     картинки карт и фишек лежат здесь же кусками до 4 МБ: PUT/GET /asset, POST /asset/have.
     Кладёт только ведущий (заголовок X-Room-Key), неиспользуемые месяц удаляются сами. */

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ABC[b % 31]).join('');
const LOG_MAX = 300;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
const EPH = ['ping', 'ruler', 'locked'];                       // что игрок может послать сразу всем
const DAY = 864e5, KEEP = 30 * DAY, CHUNK = 4 << 20, FILE = 60 << 20, TOTAL = 600 << 20;   // картинки стола
const okId = id => /^[0-9a-f]{24}$/.test(id || '');
const roomOf = code => String(code || '').toUpperCase().trim().split('-')[0].replace(/[^A-Z0-9]/g, '').slice(0, 12);

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, PUT, POST', 'Access-Control-Allow-Headers': 'content-type, x-room-key', 'Access-Control-Max-Age': '86400' } });
    if (u.pathname === '/new') {
      for (let i = 0; i < 5; i++) {
        const code = rnd(6), stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const r = await stub.fetch('https://room/init', { method: 'POST' });
        if (r.ok) { const { gm } = await r.json(); return json({ code, gm: code + '-' + gm }); }
      }
      return json({ error: 'Не удалось создать комнату' }, 500);
    }
    if (u.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Нужен WebSocket', { status: 426, headers: CORS });
      const room = roomOf(u.searchParams.get('code'));
      if (room.length < 4) return new Response('Нет кода', { status: 400, headers: CORS });
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
    }
    if (u.pathname === '/asset' || u.pathname === '/asset/have') {
      const room = roomOf(u.searchParams.get('code')); if (room.length < 4) return json({ error: 'Нет кода' }, 400);
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
    }
    return new Response("Player's Grimoire: облачные комнаты работают.\n", { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS } });
  },
};

export class Room {
  constructor(state) { this.state = state; this.st = state.storage; this.meta = null; }

  async load() { if (!this.meta) this.meta = await this.st.get('meta') || null; return this.meta; }

  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/init') {
      if (await this.load()) return new Response('busy', { status: 409 });
      this.meta = { gm: rnd(5), created: Date.now() };
      await this.st.put('meta', this.meta);
      return Response.json({ gm: this.meta.gm });
    }
    if (u.pathname.startsWith('/asset')) return this.asset(req, u);
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  sockets() { return this.state.getWebSockets(); }
  who(ws) { return ws.deserializeAttachment() || null; }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch {} }
  all(o, filter) { const s = typeof o === 'string' ? o : JSON.stringify(o); for (const ws of this.sockets()) { const m = this.who(ws); if (m && (!filter || filter(m, ws))) this.send(ws, s); } }
  canSee(m, r) { return !r.priv || m.role === 'gm' || m.pid === r.pid || (Array.isArray(r.to) && r.to.includes(m.pid)); }   // to — кому шепчут

  async members() {
    const map = await this.st.list({ prefix: 'm:' }), on = new Set(this.sockets().map(ws => this.who(ws)?.pid).filter(Boolean));
    return [...map.values()].map(m => ({ ...m, online: on.has(m.pid) }));
  }
  async pub(pid) { const m = await this.st.get('m:' + pid); if (!m) return null; return { ...m, online: this.sockets().some(ws => this.who(ws)?.pid === pid) }; }

  async webSocketMessage(ws, raw) {
    let o; try { o = JSON.parse(raw); } catch { return; }
    const me = this.who(ws);
    if (!me) {
      if (o.t !== 'hello') return;
      const meta = await this.load();
      if (!meta) { this.send(ws, { t: 'error', msg: 'Комната не найдена. Проверьте код.' }); return ws.close(4004, 'no room'); }
      const code = String(o.code || '').toUpperCase().trim(), parts = code.split('-');
      const role = parts[1] ? (parts[1] === meta.gm ? 'gm' : null) : 'player';
      if (!role) { this.send(ws, { t: 'error', msg: 'Неверный код ведущего' }); return ws.close(4003, 'bad gm'); }
      const pid = String(o.pid || '').slice(0, 64) || rnd(10);
      for (const old of this.sockets()) if (old !== ws && this.who(old)?.pid === pid) { this.send(old, { t: 'error', msg: 'Вы зашли с другого окна' }); old.serializeAttachment(null); try { old.close(4001, 'replaced'); } catch {} }
      const prev = await this.st.get('m:' + pid);
      const m = { pid, name: String(o.name || 'Игрок').slice(0, 60), role, char: role === 'gm' ? null : (o.char || prev?.char || null) };
      await this.st.put('m:' + pid, m);
      ws.serializeAttachment({ pid, name: m.name, role });
      const log = (await this.st.get('log')) || [];
      this.send(ws, { t: 'welcome', you: pid, role, members: await this.members(), log: log.filter(r => this.canSee(m, r)), table: (await this.st.get('table')) || null, v: 1 });
      this.all({ t: 'member', m: { ...m, online: true } }, x => x.pid !== pid);
      return;
    }
    switch (o.t) {
      case 'char': {
        const m = (await this.st.get('m:' + me.pid)) || { pid: me.pid, name: me.name, role: me.role };
        m.char = me.role === 'gm' ? null : (o.char || null); await this.st.put('m:' + me.pid, m);
        this.all({ t: 'member', m: { ...m, online: true } });
        break;
      }
      case 'roll': {
        const r = Object.assign({}, o.roll || {}, { id: rnd(8), pid: me.pid, who: me.name, at: Date.now(), priv: !!(o.roll && o.roll.priv) });
        if (JSON.stringify(r).length > 9000) break;   // запись ленты короткая, остальное — ошибка
        const log = (await this.st.get('log')) || []; log.push(r); if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
        await this.st.put('log', log);
        this.all({ t: 'roll', r }, x => this.canSee(x, r));
        break;
      }
      case 'table': if (me.role === 'gm') { const table = o.table || null; await this.st.put('table', table); this.all({ t: 'table', table }); } break;
      case 'clear': if (me.role === 'gm') { await this.st.put('log', []); this.all({ t: 'cleared' }); } break;
      // виртуальный стол: ведущий — кому угодно, игрок — ведущему, а всем лишь мимолётное (пинг, линейка)
      case 'v': {
        const s = JSON.stringify({ t: 'v', from: me.pid, d: o.d }), to = o.to, any = to === '*';
        const pass = me.role === 'gm' ? m => any || m.pid === to || (Array.isArray(to) && to.includes(m.pid)) : any && s.length < 6000 && EPH.includes(o.d?.k) ? () => true : m => m.role === 'gm';
        this.all(s, m => m.pid !== me.pid && pass(m));
        break;
      }
      case 'kick': if (me.role === 'gm' && o.pid) {
        for (const s of this.sockets()) if (this.who(s)?.pid === o.pid) { this.send(s, { t: 'error', msg: 'Ведущий убрал вас из комнаты' }); s.serializeAttachment(null); try { s.close(4002, 'kicked'); } catch {} }
        await this.st.delete('m:' + o.pid); this.all({ t: 'gone', pid: o.pid, removed: true });
        break;
      }
      case 'ping': this.send(ws, { t: 'pong' }); break;
    }
  }

  /* ---------- картинки стола ---------- */
  sql(q, ...a) {
    const S = this.st.sql;
    if (!this.tab) { S.exec('CREATE TABLE IF NOT EXISTS asset (id TEXT PRIMARY KEY, n INTEGER, size INTEGER, type TEXT, at INTEGER)'); S.exec('CREATE TABLE IF NOT EXISTS chunk (k TEXT PRIMARY KEY, data BLOB)'); this.tab = true; }
    return S.exec(q, ...a);
  }
  drop(id) { this.sql('DELETE FROM chunk WHERE k >= ? AND k < ?', id + ':', id + ';'); this.sql('DELETE FROM asset WHERE id = ?', id); }
  async asset(req, u) {
    const meta = await this.load(); if (!meta) return json({ error: 'Комната не найдена' }, 404);
    const id = u.searchParams.get('id'), now = Date.now();
    if (req.method === 'GET') {
      const a = okId(id) && this.sql('SELECT n, size, type FROM asset WHERE id = ?', id).toArray()[0]; if (!a) return json({ error: 'Нет картинки' }, 404);
      const part = i => this.sql('SELECT data FROM chunk WHERE k = ?', id + ':' + String(i).padStart(3, '0')).toArray()[0]?.data; let i = 0;
      const body = a.n === 1 ? part(0) : new ReadableStream({ pull(c) { if (i >= a.n) return c.close(); const d = part(i++); if (!d) return c.error(new Error('нет куска')); c.enqueue(new Uint8Array(d)); } });
      return new Response(body, { headers: { ...CORS, 'Content-Type': a.type, 'Content-Length': String(a.size), 'Cache-Control': 'public, max-age=31536000, immutable' } });
    }
    if ((req.headers.get('X-Room-Key') || '').toUpperCase() !== meta.gm) return json({ error: 'Нужен код ведущего' }, 403);
    if (u.pathname === '/asset/have') {
      const ids = ((await req.json().catch(() => ({}))).ids || []).filter(okId).slice(0, 90); if (!ids.length) return json({ need: [] });
      const got = this.sql(`SELECT id, at FROM asset WHERE id IN (${ids.map(() => '?').join()})`, ...ids).toArray(), have = new Set(got.map(r => r.id));
      // картинкой пользуются — отодвигаем срок удаления, но не чаще раза в неделю
      for (const r of got) if (now - r.at > 7 * DAY) this.sql('UPDATE asset SET at = ? WHERE id = ?', now, r.id);
      return json({ need: ids.filter(x => !have.has(x)) });
    }
    if (req.method !== 'PUT' || !okId(id)) return json({ error: 'Неверный запрос' }, 400);
    const q = k => +u.searchParams.get(k) || 0, i = q('i'), n = q('n') || 1, size = q('size'), data = await req.arrayBuffer();
    if (size > FILE || n > 200 || i >= n) return json({ error: 'Файл больше 60 МБ' }, 413); if (data.byteLength > CHUNK) return json({ error: 'Слишком большой кусок' }, 413);
    if (i === 0) {
      // место в комнате ограничено: сначала уходят картинки, которых дольше всего не касались
      let sum = this.sql('SELECT COALESCE(SUM(size), 0) AS s FROM asset').one().s;
      if (sum + size > TOTAL) for (const r of this.sql('SELECT id, size FROM asset WHERE at < ? ORDER BY at', now - DAY).toArray()) { if (sum + size <= TOTAL) break; this.drop(r.id); sum -= r.size; }
      if (sum + size > TOTAL) return json({ error: 'В комнате закончилось место для картинок' }, 507);
    }
    this.sql('INSERT OR REPLACE INTO chunk (k, data) VALUES (?, ?)', id + ':' + String(i).padStart(3, '0'), data);
    if (i === n - 1) {
      const c = this.sql('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS s FROM chunk WHERE k >= ? AND k < ?', id + ':', id + ';').one();
      if (c.n !== n || c.s !== size) { this.drop(id); return json({ error: 'Файл дошёл не целиком' }, 409); }
      this.sql('INSERT OR REPLACE INTO asset (id, n, size, type, at) VALUES (?, ?, ?, ?, ?)', id, n, size, (req.headers.get('Content-Type') || 'image/webp').slice(0, 60), now);
      if (!await this.st.getAlarm()) await this.st.setAlarm(now + 3 * DAY);
    }
    return json({ ok: true });
  }
  // раз в три дня: удалить картинки, которыми месяц не пользовались, и недокачанные куски
  async alarm() {
    const old = Date.now() - KEEP; for (const r of this.sql('SELECT id FROM asset WHERE at < ?', old).toArray()) this.drop(r.id);
    this.sql('DELETE FROM chunk WHERE substr(k, 1, 24) NOT IN (SELECT id FROM asset)');
    if (this.sql('SELECT COUNT(*) AS n FROM asset').one().n) await this.st.setAlarm(Date.now() + 3 * DAY);
  }

  // отвечаем на закрытие сами: без ответа браузер игрока ждёт его ещё десять секунд
  async webSocketClose(ws, code) { try { ws.close(code >= 3000 && code < 5000 ? code : 1000, 'bye'); } catch {} await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const me = this.who(ws); if (!me) return;
    ws.serializeAttachment(null);
    const m = await this.pub(me.pid); if (m) this.all({ t: 'member', m });
  }
}
