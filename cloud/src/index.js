/* Player's Grimoire — облачные комнаты партии (Cloudflare Workers + Durable Objects).
   Тот же протокол, что у tools/room-server.js, только комнат много и адрес постоянный.
   GET  /new            → { code, gm }  новая комната: код игроков и код ведущего (CODE-СЕКРЕТ)
   WS   /ws?code=XXXXX  → подключение (дальше hello с тем же кодом)
   Комната — один Durable Object, имя = код игроков. Соединения «спят» между сообщениями (бесплатно). */

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ABC[b % 31]).join('');
const LOG_MAX = 300;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
const roomOf = code => String(code || '').toUpperCase().trim().split('-')[0].replace(/[^A-Z0-9]/g, '').slice(0, 12);

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': '*' } });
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
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  sockets() { return this.state.getWebSockets(); }
  who(ws) { return ws.deserializeAttachment() || null; }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch {} }
  all(o, filter) { const s = JSON.stringify(o); for (const ws of this.sockets()) { const m = this.who(ws); if (m && (!filter || filter(m, ws))) this.send(ws, s); } }
  canSee(m, r) { return !r.priv || m.role === 'gm' || m.pid === r.pid; }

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
      this.send(ws, { t: 'welcome', you: pid, role, members: await this.members(), log: log.filter(r => this.canSee(m, r)), table: (await this.st.get('table')) || null });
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
        const log = (await this.st.get('log')) || []; log.push(r); if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
        await this.st.put('log', log);
        this.all({ t: 'roll', r }, x => this.canSee(x, r));
        break;
      }
      case 'table': if (me.role === 'gm') { const table = o.table || null; await this.st.put('table', table); this.all({ t: 'table', table }); } break;
      case 'clear': if (me.role === 'gm') { await this.st.put('log', []); this.all({ t: 'cleared' }); } break;
      case 'kick': if (me.role === 'gm' && o.pid) {
        for (const s of this.sockets()) if (this.who(s)?.pid === o.pid) { s.serializeAttachment(null); try { s.close(4002, 'kicked'); } catch {} }
        await this.st.delete('m:' + o.pid); this.all({ t: 'gone', pid: o.pid, removed: true });
        break;
      }
      case 'ping': this.send(ws, { t: 'pong' }); break;
    }
  }

  async webSocketClose(ws) { await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const me = this.who(ws); if (!me) return;
    ws.serializeAttachment(null);
    const m = await this.pub(me.pid); if (m) this.all({ t: 'member', m });
  }
}
