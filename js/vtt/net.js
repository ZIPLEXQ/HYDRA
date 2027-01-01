/* Связь ведущего и игроков. Идёт через ту же комнату, что и «Комната партии» (js/room.js): один код, одно соединение.
   Решает всегда ведущий: игрок присылает намерение («хочу сюда»), ведущий проверяет и рассылает итог.
   Каждому игроку уходит только то, что ему можно видеть: скрытые фишки не уходят вовсе, тайная дверь уходит стеной,
   запертая — закрытой, хиты врагов — словами. Для этого у ведущего на каждого игрока есть «тень» — что тот уже получил.
     сервер:  { t: 'v', to: '*' | pid | [pid], d } → { t: 'v', from, d }; ничего не хранит, только передаёт
     ведущий → игроку:  open — стол открыт, view — весь стол, d — изменения, no — отказ, bye — стол закрыт, up — картинка готова
     игрок → ведущему:  hi — я за столом, act — действие, pick — выбор героя, char — правка листа, bye
     всем сразу:  ping, ruler, locked, fx
   Картинки идут отдельно по HTTP: ведущий кладёт их в облако комнаты, игроки забирают по отпечатку и хранят у себя. */
'use strict';
VT.net = {
  on: false, gm: '', prev: null, sh: new Map(), box: null, last: 0, wait: '', ses: '', away: false,
  ACT: ['move', 'hop', 'door', 'tok', 'hp', 'turn', 'atk', 'eco', 'unconc', 'dmg'],
  COL: ['#4fd1a5', '#6fb4ff', '#f0c96a', '#ff8f7a', '#c9a6ff', '#7fe3ff', '#ffb37a', '#b8e06a', '#ff9ecb', '#9fb2ff'],

  /* ================= вход ================= */
  keep() { this.prev ||= { cfg: { ...Room.cfg }, on: Room.st !== 'off', pid: Room.pid }; },
  dial(cfg) { Object.assign(Room.cfg, cfg, { auto: true }); this.old = false; Room._retry = 0; Room._err = ''; clearTimeout(this.tm); Room.dial(); },
  same(a, b) { return String(a || '').split('-')[0] === String(b || '').split('-')[0]; },

  // ведущий: открыть стол для игроков. Без room — новая комната в облаке
  async host(room) {
    if (!VT.host || !VT.w) return; this.keep(); const w = VT.w;
    if (!room) {
      VT.busy('Открываю стол…');
      try { const r = await fetch(Room.httpUrl(Room.cloud()) + '/new'), o = await r.json(); if (!r.ok || !o.code) throw new Error(o.error || 'сервер не ответил'); room = { mode: 'cloud', url: '', code: o.code, gm: o.gm }; }
      catch (e) { toast('Не получилось открыть стол: ' + (e.message === 'Failed to fetch' ? 'нет связи с облаком' : e.message)); return; } finally { VT.busy(); }
      if (VT.w !== w) return;
    }
    room = { mode: room.mode || 'cloud', url: room.url || '', code: room.code, gm: room.gm }; if (JSON.stringify(w.room) !== JSON.stringify(room)) VT.patch([['room', room]]);
    Store.save('pg.vtt.gm', [room.code, ...Store.load('pg.vtt.gm', []).filter(c => c !== room.code)].slice(0, 20));
    if (Room.st === 'on' && Room.role === 'gm' && Room.cfg.code === room.gm) return this.up({ v: 1 });
    this.dial({ mode: room.mode, url: room.url, code: room.gm, gm: room.gm });
  },
  // игрок: сесть за стол по коду. room: true — комната уже подключена
  join({ code = '', name = '', url = '', room } = {}) {
    VT.host = false; VT.w = null; VT.sid = ''; this.keep(); this.wait = 'Подключаюсь…'; this.ses = ''; VT.home.err = ''; VT.home.on = true; VT.draw('home');
    if (room && Room.st === 'on') return this.up({ v: 1 });
    code = code.toUpperCase().replace(/[^A-Z0-9-]/g, '').split('-')[0]; const j = { code, url, name: name || Store.load('pg.vtt.join', {}).name || Room.cfg.name || '' }; Store.save('pg.vtt.join', j); if (j.name) Room.cfg.name = j.name;
    // ведущий смотрит на стол игроком во втором окне: другой id, иначе сервер закроет первое
    VT.me = Room.pid = Store.load('pg.vtt.gm', []).includes(code) || this.same(Room.cfg.gm, code) ? this.prev.pid + 'p' : this.prev.pid;
    this.dial({ mode: url ? 'own' : 'cloud', url, code }); this.tm = setTimeout(() => { if (VT.on && !VT.w && Room.st !== 'on') this.fail('Нет связи с сервером комнат. Проверьте интернет'); }, 15000);
  },
  fail(msg) { this.wait = ''; Room.cfg.auto = false; VT.home.show(msg); },
  // вернуть комнату в то состояние, в каком она была до стола
  async leave() {
    if (!this.prev) return; clearTimeout(this.tm); if (this.on) { if (VT.host) this.to('*', { k: 'bye' }); else this.send({ k: 'bye' }); }
    const p = this.prev, stay = p.on && Room.st === 'on' && p.cfg.code === Room.cfg.code && p.pid === Room.pid; this.prev = null; this.on = this.away = false; this.gm = this.wait = this.ses = ''; this.sh.clear(); this.box = null; this.q.length = 0; this.have.clear(); this.asked.clear(); Room.pid = p.pid;
    if (stay) { Room.cfg = p.cfg; return; }
    clearTimeout(Room._rt); const ws = Room.ws; Room.ws = null; try { ws?.close(); } catch { } Room.members.clear(); Room.log = []; Room.table = null; Room.role = 'player'; Room.st = 'off'; Room.cfg = p.cfg; Store.save('pg.room', Room.cfg);
    if (p.on) Room.dial(); else Room.draw();
  },

  /* ================= события комнаты ================= */
  // комната сообщила о себе: вошли, кто-то пришёл, бросок
  room(o) {
    if (!this.prev) return;
    if (o.t === 'welcome') this.up(o);
    else if (o.t === 'member' || o.t === 'gone') this.people();
    else if (o.t === 'error') { if (VT.host) toast(o.msg); else this.fail(o.msg); }
    if (['welcome', 'roll', 'cleared'].includes(o.t)) VT.emit('log', o);
  },
  state() { const on = Room.st === 'on' && !!this.prev; if (on !== this.on) { this.on = on; VT.draw('top', 'note'); if (!on) { this.sh.clear(); this.box = null; } } },
  up(o) {
    this.on = Room.st === 'on'; clearTimeout(this.tm); if (!this.on) return; VT.draw('top', 'note'); if (o && !o.v) this.old = true;
    if (VT.host) { if (!VT.w) return; if (Room.role !== 'gm') return toast('Это код игрока. Чтобы открыть стол, нужен код ведущего'); this.have.clear(); this.sh.clear(); this.ses = uid(); this.asked = new Set([...Room.members.keys()]); this.call('*'); this.people(); if (this.old) toast('Облако комнат ещё старой версии: игроки увидят стол после его обновления'); }
    else { VT.me = Room.you; this.hi(); this.idle(); }
  },
  asked: new Set(), call(pid) { this.to(pid, { k: 'open', name: VT.w.name, s: this.ses }); },
  hi() { this.send({ k: 'hi', name: Room.cfg.name || App.cur?.name || 'Игрок', v: 1 }); },
  // ведущего нет или он ещё не открыл стол
  idle() { if (VT.w) return VT.draw('note'); const g = [...Room.members.values()].some(m => m.role === 'gm' && m.online); this.wait = g ? 'Ведущий в комнате, но стол ещё не открыл. Впущу сразу, как откроет' : 'Ведущего пока нет. Впущу сразу, как он придёт'; clearTimeout(this.it); this.it = setTimeout(() => VT.draw('home'), 700); },
  people() {
    if (!VT.host) { const g = Room.members.get(this.gm); this.away = !!(VT.w && g && !g.online); if (!VT.w) this.idle(); return VT.draw('note', 'top'); }
    if (!VT.w || !this.on) return; const L = [];
    for (const m of Room.members.values()) { if (m.role === 'gm') continue; const u = VT.w.users[m.pid]; if (!m.online) { this.sh.delete(m.pid); this.asked.delete(m.pid); if (u?.on) L.push([`users/${m.pid}/on`, false]); } else if (!this.asked.has(m.pid)) { this.asked.add(m.pid); setTimeout(() => { if (VT.on && this.on && !this.sh.has(m.pid)) this.call(m.pid); }, 1200); } }
    for (const [id, u] of Object.entries(VT.w.users)) if (u.on && !Room.members.get(id)?.online) L.push([`users/${id}/on`, false]); if (L.length) VT.patch(L);
  },

  /* ================= отправка ================= */
  raw(s) { if (Room.ws?.readyState === 1) { Room.ws.send(s); return true; } return false; },
  to(pid, d) { return this.on && this.raw(JSON.stringify({ t: 'v', to: pid, d })); },
  send(d) { return this.raw(JSON.stringify({ t: 'v', d })); },
  // мимолётное: линейка и пинг. Скрытую фишку ведущего не выдаём
  eph(o) {
    if (!this.on) return; if (o.k === 'ruler') { if (!VT.cfg('rulers') || (VT.host && VT.sid !== VT.w.active)) return; if (o.tok && VT.host && VT.s.tokens[o.tok]?.hid) return; o.sid = VT.sid; return this.ruler(o); }
    this.to('*', { ...o, sid: o.sid || VT.sid });
  },
  ruler: null,
  // урон и лечение над фишкой. Если хиты скрыты настройкой, число не выдаём, только вспышку
  fx(sid, id, d) { if (!this.on || !VT.host) return; const t = VT.w.scenes[sid]?.tokens[id], c = VT.w.cfg, all = t && (t.side === 'pc' ? c.hpPc : t.side === 'ally' ? c.hpAlly : c.hpFoe) === 'all'; for (const [pid, sh] of this.sh) if (sh.has(`scenes/${sid}/tokens/${id}`)) this.to(pid, { k: 'fx', sid, id, d: all || VT.owns(t, pid) ? d : 0, h: d < 0 }); },
  resend() { if (!this.on || !VT.host) return; for (const pid of [...this.sh.keys()]) this.seat(pid); },

  /* ================= приём ================= */
  msg(o) {
    const d = o.d || {}, by = o.from; if (!this.prev || !d.k) return;
    if (['ping', 'ruler', 'locked', 'fx', 'vfx'].includes(d.k)) { if (VT.w) this.live(d, by); return; }
    if (VT.host) { const f = this.G[d.k]; if (f && VT.w && this.on) f.call(this, d, by); return; }
    const m = Room.members.get(by); if (m && m.role !== 'gm') return; this.gm = by; this.P[d.k]?.call(this, d);
  },
  live(d, by) {
    const S = VT.stage; if (d.sid !== VT.sid) return; const from = VT.w.users[by], gm = by === this.gm || Room.members.get(by)?.role === 'gm';
    if (d.k === 'ping') { if (!gm && !VT.cfg('pings')) return; S.ping({ x: d.x, y: d.y, color: VT.color(by), name: gm ? 'Ведущий' : from?.name || '', focus: d.focus && gm && VT.cfg('focus') }); VT.emit('pinged'); }
    else if (d.k === 'ruler') { if (!d.pts || !VT.cfg('rulers')) { S.rulers.delete(by); return S.kick(); } if (d.tok) { const r = S.rt.get(d.tok); if (!r || r.va < .5) return; } S.rulers.set(by, { pts: d.pts, n: d.n || 1, t: performance.now(), col: VT.color(by), tok: d.tok, name: gm ? '' : from?.name || '' }); S.kick(); }
    else if (d.k === 'vfx') VT.vfx.got(d, gm);
    else if (d.k === 'locked') VT.emit('locked', VT.s.walls[d.id]);
    else if (d.k === 'fx' && gm) { if (d.s) S.float(d.id, String(d.s).slice(0, 20), '#efe6d2'); else if (d.d) S.float(d.id, d.d < 0 ? '−' + -d.d : '+' + d.d, d.d < 0 ? '#ff6a5c' : '#6ee7a0'); else if (d.h) { const r = S.rt.get(d.id); if (r) r.hurt = 1; S.kick(); } }
  },

  /* ---------- что присылают ведущему ---------- */
  G: {
    hi(d, by) { const w = VT.w, was = w.users[by], n = Object.keys(w.users).length, used = Object.values(w.users).map(u => u.color); VT.patch([['users/' + by, { ...was, name: String(d.name || 'Игрок').slice(0, 40), color: was?.color || this.COL.find(c => !used.includes(c)) || this.COL[n % this.COL.length], on: true, last: Date.now() }]]); this.seat(by); if (!was?.on) VT.emit('came', by); },
    bye(d, by) { this.sh.delete(by); if (VT.w.users[by]?.on) VT.patch([[`users/${by}/on`, false]]); },
    again(d, by) { this.seat(by); },
    act(d, by) {
      const p = d.p || {}, sid = this.sceneOf(by); if (!this.sh.has(by) || !this.ACT.includes(d.n) || (p.sid && p.sid !== sid)) return; p.sid = sid; VT.acts[d.n](p, by);
      // игрок уже передвинул фишку у себя, поэтому отвечаем всегда: либо новым местом, либо прежним
      if (d.n === 'move') for (const m of p.list || []) { const k = `scenes/${sid}/tokens/${m.id}`; this.sh.get(by)?.delete(k); this.mark([k]); }
    },
    pick(d, by) { VT.hero?.picked?.(d, by); },
    char(d, by) { VT.hero?.edited?.(d, by); },
    ask(d, by) { VT.emit('ask', { d, by }); },
  },
  /* ---------- что присылают игроку ---------- */
  P: {
    open(d) { if (d.s !== this.ses) this.hi(); },
    view(d) {
      VT.snd.clock(d.T, 1); this.ses = d.s; const w = VT.newWorld(''); w.scenes = d.a ? { [d.a]: VT.newScene('', { id: d.a }) } : {}; w.order = d.a ? [d.a] : []; const was = VT.w; VT.w = w; for (const [p, v] of d.l) this.put(p, v); w.active = d.a; this.last = d.n; this.wait = ''; this.away = false; clearTimeout(this.it);
      if (was && was.id === w.id && VT.sid === d.a) { VT.stage.sync(); if (VT.s) VT.stage.changed(['scenes/' + d.a], {}); VT.draw('top', 'side', 'card', 'sub', 'hint', 'note'); }
      else { VT.home.hide(); sessionStorage.setItem('pg.vtt.on', Room.cfg.code.split('-')[0] + (Room.cfg.mode === 'own' ? '|' + Room.cfg.url : '')); VT.draw('tools', 'side', 'top'); VT.go(d.a); if (!was) VT.titleCard(VT.s); }
      VT.emit('world'); VT.hero?.seat?.();
    },
    d(d) {
      if (!VT.w) return; VT.snd.clock(d.T); if (d.n !== this.last + 1) return this.send({ k: 'again' }); this.last = d.n; const go = d.a != null && d.a !== VT.w.active;
      if (go) { const old = VT.w.active; if (d.a) VT.w.scenes[d.a] = VT.newScene('', { id: d.a }); for (const [p, v] of d.l) this.put(p, v); VT.w.active = d.a; VT.w.order = d.a ? [d.a] : []; VT.go(d.a); VT.titleCard(VT.s); if (old !== d.a) delete VT.w.scenes[old]; return VT.emit('patch', { paths: ['active', 'cfg'], opt: {} }); }
      VT.patch(d.l.map(([p, v]) => [p, v === undefined || v === null ? undefined : v]), { path: d.p, jump: d.j });
    },
    no(d) { toast(d.text); VT.emit('no', d); },
    bye() { if (!VT.w) return; VT.fog?.keep(); VT.hero?.off?.(); VT.w = null; VT.sid = this.ses = ''; VT.stage.rt.clear(); VT.stage.sel.clear(); VT.snd.sync(); this.wait = 'Ведущий закрыл стол. Можно подождать здесь или вернуться к листу'; for (const x of [...VT.ui.wins.values()]) x.close(true); VT.home.on = true; VT.draw('home', 'top', 'tools', 'sub', 'side', 'card', 'hint', 'note', 'turn'); VT.stage.kick(); },
    up(d) { this.ready.get(d.id)?.(); VT.snd.came(d.id); },
    ok(d) { VT.hero.ok(d.i); },
    say(d) { if (d.text) toast(d.text); }, dice(d) { if (Array.isArray(d.l)) VT.fight.show(d.l); }, more(d) { VT.aim.more(d); }, opp(d) { VT.fight.offer([d]); }, fate(d) { VT.die.fate(d.q, d.o); }, owe(d) { VT.fight.owe(d); }, ext(d) { VT.fight.extend(d); }, snd(d) { VT.snd.got1(d); },
  },
  put(p, v) { const ks = p.split('/'), last = ks.pop(); let o = VT.w; for (const k of ks) o = o[k] ??= {}; if (v == null) delete o[last]; else o[last] = v; },

  /* ================= что видит игрок ================= */
  SCENE: ['img', 'w', 'h', 'ox', 'oy', 'k', 'iw', 'ih', 'color', 'grid', 'light', 'fog', 'reset', 'terr', 'amb'],
  sceneOf(pid) { const w = VT.w, s = w.users[pid]?.scene; return s && w.scenes[s] ? s : w.active; },
  // ведущий рассылает общий вид, если сам смотрит на другую сцену, игрокам это не видно
  tok(t, pid) {
    if (!t) return; const w = VT.w, c = w.cfg, own = VT.owns(t, pid), pc = t.side === 'pc', dead = VT.stage.isDead(t), ally = pc || t.side === 'ally', o = {}; if (t.hid && !own) return;
    for (const k of ['id', 'img', 'x', 'y', 'n', 'rot', 'el', 'z', 'side', 'shape', 'cond', 'lum', 'ring']) if (t[k] !== undefined) o[k] = t[k];
    o.name = t.name; if (!own && !ally && (!c.nameFoe || t.anon)) { o.name = ''; o.anon = true; if (!t.img) o.img = VT.letter({ ...t, name: '?' }); } if (pc || own) o.actor = t.actor; if (own) { o.own = [pid]; for (const k of ['ac', 'spd', 'lock', 'mv', 'mob', 'hp', 'conc', 'hid', 'dash', 'acted', 'react', 'bonus', 'use', 'leg', 'cov']) if (t[k] != null) o[k] = t[k]; } if (ally && t.conc) o.conc = t.conc; if (c.showAc && t.ac != null && !own) o.ac = t.ac;
    if (t.fx?.length) o.fx = t.fx.map(f => own ? f : Object.fromEntries(['id', 'name', 'cond', 'left', 'at', 'end', 'my', 'on', 'by', 'from', 'k', 'bad', 'note', 'src', 'lum'].filter(k => f[k] !== undefined).map(k => [k, f[k]])));
    if (own || (c.share && t.vis?.on && (pc || t.own?.length || w.actors[t.actor]?.owner))) o.vis = t.vis; if (dead) o.dead = true;
    if (!own && t.hp?.max && !dead) { const m = pc ? c.hpPc : ally ? c.hpAlly : c.hpFoe, p = clamp(t.hp.cur / t.hp.max, 0, 1); if (m === 'all') { if (pc) o.hp = t.hp; else o.hpp = Math.ceil(p * 20) / 20; } else if (m === 'words') o.hpw = VT.hpWord(p); }
    return o;
  },
  wall(w) { if (!w) return; if (w.k === 'secret' && w.st !== 1) { const { id, x1, y1, x2, y2 } = w; return { id, k: 'wall', x1, y1, x2, y2 }; } return w.st === 2 ? { ...w, st: 0 } : w; },
  actor(a, k, x, pid) { if (!a) return; const own = a.owner === pid; if (k === 'char') return own ? a.char?.[x] : undefined; if (['id', 'kind', 'name', 'img', 'owner', 'sub'].includes(k)) return a.kind === 'pc' ? a[k] : own ? a[k] : undefined; if (k === 'free') return a.kind === 'pc' && a.free && !a.owner ? true : undefined; return own ? a[k] : undefined; },
  fight(pid) {
    const c = VT.w.combat, s = VT.w.scenes[this.sceneOf(pid)]; if (!c?.on || (c.sid && c.sid !== s?.id)) return null; const L = c.list.filter(e => { if (e.hid) return false; const t = s?.tokens[e.tok]; return !t || !t.hid || VT.owns(t, pid); }), cur = c.list[c.turn];
    return { on: true, sid: c.sid, round: c.round, turn: c.round ? L.indexOf(cur) : 0, list: L.map(e => { const t = s?.tokens[e.tok], v = t && this.tok(t, pid); return { id: e.id, tok: e.tok, ini: e.ini, side: e.side, name: v ? v.name : e.name, img: v ? v.img : e.img }; }) };
  },
  unit(p, pid) {
    const k = p.split('/'), w = VT.w, sid = this.sceneOf(pid);
    if (k[0] === 'scenes') { const s = w.scenes[k[1]]; if (!s || k[1] !== sid) return; if (k[2] === 'tokens') return this.tok(s.tokens[k[3]], pid); if (k[2] === 'walls') return this.wall(s.walls[k[3]]); if (k[2] === 'lights') { const l = s.lights[k[3]]; return l && l.on !== false ? l : undefined; } if (k[2] === 'shapes') return s.shapes[k[3]]; if (k[2] === 'traps') return VT.traps.pub(s.traps[k[3]]); if (k[2] === 'sounds') return VT.snd.pubPt(s.sounds[k[3]]); if (k[2] === 'amb') return VT.snd.pubAmb(s); if (k[2] === 'name') return s.title || s.name; return this.SCENE.includes(k[2]) ? s[k[2]] : undefined; }
    if (k[0] === 'actors') return this.actor(w.actors[k[1]], k[2], k[3], pid);
    if (k[0] === 'users') return Object.fromEntries(Object.entries(w.users).map(([i, u]) => [i, { name: u.name, color: u.color, on: !!u.on }]));
    if (k[0] === 'combat') return this.fight(pid); if (k[0] === 'cfg') return w.cfg; if (k[0] === 'snd') return VT.snd.pub(); if (k[0] === 'id' || k[0] === 'name' || k[0] === 'time') return w[k[0]];
  },
  // все части, из которых складывается стол этого игрока
  *all(pid) {
    const w = VT.w, sid = this.sceneOf(pid), s = w.scenes[sid]; yield 'id'; yield 'name'; yield 'time'; yield 'cfg'; yield 'users'; yield 'combat'; yield 'snd';
    for (const [id, a] of Object.entries(w.actors)) { for (const k of Object.keys(a)) if (k !== 'char') yield `actors/${id}/${k}`; if (a.owner === pid && a.char) for (const k of Object.keys(a.char)) yield `actors/${id}/char/${k}`; }
    if (s) { yield `scenes/${sid}/name`; for (const k of this.SCENE) yield `scenes/${sid}/${k}`; for (const c of ['walls', 'lights', 'shapes', 'sounds', 'traps', 'tokens']) for (const id of Object.keys(s[c])) yield `scenes/${sid}/${c}/${id}`; }
  },
  /* ---------- рассылка изменений ---------- */
  // полный стол одному игроку
  seat(pid) { const sh = new Map(), L = []; for (const p of this.all(pid)) { const j = JSON.stringify(this.unit(p, pid)); if (j === undefined) continue; sh.set(p, j); L.push(`[${JSON.stringify(p)},${j}]`); } sh.n = 1; sh.sid = this.sceneOf(pid); this.sh.set(pid, sh); this.raw(`{"t":"v","to":${JSON.stringify(pid)},"d":{"k":"view","n":1,"T":${Date.now()},"s":${JSON.stringify(this.ses)},"a":${JSON.stringify(sh.sid)},"l":[${L.join()}]}}`); this.want(sh.values()); },
  // путь правки → какие части пересчитать
  mark(paths, opt = {}) {
    if (!this.on || !VT.host || !this.sh.size) return; const b = this.box ||= { u: new Set(), all: false, p: {}, j: false };
    for (const p of paths) { const k = p.split('/'); if (k[0] === 'cfg' || k[0] === 'active' || k[0] === 'order' || (k[0] === 'snd' && (k.length < 2 || k[1] === 'own')) || (k[0] === 'users' && k[2] === 'scene') || (k[0] === 'actors' && (k.length < 3 || k[2] === 'owner' || (k[2] === 'char' && k.length < 4)))) b.all = true; else if (k[0] === 'scenes') { if (k.length < 3 || (['tokens', 'walls', 'lights', 'shapes', 'sounds', 'traps'].includes(k[2]) && k.length < 4)) b.all = true; else b.u.add(k.slice(0, ['tokens', 'walls', 'lights', 'shapes', 'sounds', 'traps'].includes(k[2]) ? 4 : 3).join('/').replace(/\/title$/, '/name')); if (k[2] === 'tokens') b.fight = true; } else if (k[0] === 'actors') b.u.add(k.slice(0, k[2] === 'char' ? 4 : 3).join('/')); else if (k[0] !== 'room' && k[0] !== 'notes' && k[0] !== 'folders') b.u.add(k[0]); }
    if (opt.path) Object.assign(b.p, opt.path); if (opt.jump) b.j = true; this.later ||= setTimeout(() => this.flush(), 24);
  },
  flush() {
    clearTimeout(this.later); this.later = 0; const b = this.box; this.box = null; if (!b || !this.on || !VT.w) return; if (b.fight && VT.w.combat?.on) b.u.add('combat');
    for (const [pid, sh] of this.sh) {
      const sid = this.sceneOf(pid), go = sid !== sh.sid, out = [], P = {}; let pp = false;
      const one = p => { const j = JSON.stringify(this.unit(p, pid)), was = sh.get(p); if (j === was) return; if (j === undefined) { if (was !== undefined) { sh.delete(p); out.push(`[${JSON.stringify(p)}]`); } return; } sh.set(p, j); out.push(`[${JSON.stringify(p)},${j}]`); const t = /^scenes\/[^/]+\/tokens\/(.+)$/.exec(p); if (t && b.p[t[1]]) { P[t[1]] = b.p[t[1]]; pp = true; } };
      if (b.all || go) { if (go) { for (const p of [...sh.keys()]) if (p.startsWith('scenes/')) sh.delete(p); sh.sid = sid; } const seen = new Set(this.all(pid)); for (const p of seen) one(p); for (const p of [...sh.keys()]) if (!seen.has(p)) { sh.delete(p); out.push(`[${JSON.stringify(p)}]`); } } else for (const p of b.u) one(p);
      if (!out.length && !go) continue; sh.n++; this.raw(`{"t":"v","to":${JSON.stringify(pid)},"d":{"k":"d","n":${sh.n},"T":${Date.now()},"l":[${out.join()}]${go ? `,"a":${JSON.stringify(sid)}` : ''}${pp ? `,"p":${JSON.stringify(P)}` : ''}${b.j ? ',"j":1' : ''}}}`); this.want(out);
    }
  },

  /* ================= картинки ================= */
  q: [], have: new Set(), busy: false, ready: new Map(), CH: 2 << 20,
  http(p) { return Room.httpUrl(Room.base()) + p + (p.includes('?') ? '&' : '?') + 'code=' + encodeURIComponent(Room.cfg.code.split('-')[0]); },
  // какие картинки понадобятся игрокам: отправим недостающие в облако комнаты
  want(L) { if (!VT.host) return; for (const s of L) for (const m of s.matchAll(/a:([0-9a-f]{24})/g)) if (!this.have.has(m[1]) && !this.q.includes(m[1])) this.q.push(m[1]); this.pump(); },
  async pump() {
    if (this.busy || !this.on || !this.q.length) return; this.busy = true; const key = Room.cfg.code.split('-')[1] || ''; let bad = false;
    try {
      while (this.q.length && this.on) {
        const ids = this.q.slice(0, 80), r = await fetch(this.http('/asset/have'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Room-Key': key }, body: JSON.stringify({ ids }) }); if (!r.ok) throw new Error('have ' + r.status); const { need } = await r.json();
        for (const id of ids) if (!need.includes(id)) { this.have.add(id); this.q = this.q.filter(x => x !== id); }
        for (const id of need) { if (!this.on) return; const a = await VT.db.get('assets', id); if (a?.blob) await this.put1(id, a.blob, key); this.have.add(id); this.q = this.q.filter(x => x !== id); this.to('*', { k: 'up', id }); }
      }
      this.sent = null; this.fails = 0;
    } catch (e) { console.warn('VT.net: картинки', e.message); bad = true; this.fails = (this.fails || 0) + 1; } finally { this.busy = false; VT.draw('top'); if (bad && this.on) setTimeout(() => this.pump(), Math.min(60000, 3000 * 2 ** this.fails)); }
  },
  // то же, но сразу и без оповещения всех: для картинок чата
  async share(ids) { ids = ids.filter(i => !this.have.has(i)); if (!ids.length) return; const key = Room.cfg.code.split('-')[1] || '', r = await fetch(this.http('/asset/have'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Room-Key': key }, body: JSON.stringify({ ids }) }); if (!r.ok) throw new Error('облако не отвечает'); const { need } = await r.json(); try { for (const id of ids) { if (need.includes(id)) { const a = await VT.db.get('assets', id); if (!a?.blob) throw new Error('файл пропал'); await this.put1(id, a.blob, key); } this.have.add(id); } } finally { this.sent = null; VT.draw('top'); } },
  async put1(id, blob, key) { const n = Math.max(1, Math.ceil(blob.size / this.CH)); for (let i = 0; i < n; i++) { this.sent = { id, p: i / n }; if (n > 1) VT.draw('top'); const r = await fetch(this.http(`/asset?id=${id}&i=${i}&n=${n}&size=${blob.size}`), { method: 'PUT', headers: { 'Content-Type': blob.type || 'image/webp', 'X-Room-Key': key }, body: blob.slice(i * this.CH, (i + 1) * this.CH) }); if (!r.ok) throw new Error('put ' + r.status + ' ' + (await r.text()).slice(0, 80)); } },
  // игроку нужна картинка, которой у него нет. Ведущий мог ещё не дослать — ждём и пробуем снова
  async fetchAsset(id) {
    if (!this.prev) return null;
    for (let k = 0; k < 9 && VT.on; k++) { try { const r = await fetch(this.http('/asset?id=' + id)); if (r.ok) return await r.blob(); if (r.status !== 404) console.warn('VT.net: картинка', id, r.status); } catch { } if (VT.host) return null; await new Promise(ok => { const t = setTimeout(ok, Math.min(20000, 1200 * 1.7 ** k)); this.ready.set(id, () => { clearTimeout(t); ok(); }); }); this.ready.delete(id); }
    return null;
  },
};
VT.net.ruler = VT.thr(90, o => { if (o) VT.net.to('*', o); });
VT.sub('patch', ({ paths, opt }) => { if (VT.host) VT.net.mark(paths, opt); });

/* ---------- игрок: свой ход показываем сразу, не дожидаясь ответа ---------- */
VT.act = (name, p = {}) => {
  p.sid ??= VT.sid; if (name === 'atk') p.dm ??= VT.fight.wish(); if (VT.host) return VT.acts[name](p, VT.me); if (!VT.net.on || VT.net.away) return toast('Нет связи с ведущим, подождите');
  VT.net.send({ k: 'act', n: name, p }); if (name === 'move' && !VT.cfg('pause')) { const L = [], path = {}; for (const m of p.list) { L.push([VT.P('tokens', m.id, 'x'), m.x], [VT.P('tokens', m.id, 'y'), m.y]); path[m.id] = m.path; } VT.patch(L, { path }); }
};

/* ---------- кнопки: позвать игроков, код, ссылка ---------- */
VT.link = () => { const r = VT.w?.room, base = /^https?:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : 'https://ziplexq.github.io/HYDRA/'; return base + '#t=' + r.code + (r.mode === 'own' ? '&u=' + encodeURIComponent(r.url) : ''); };
Object.assign(VT.ui.A, {
  host(b) {
    const c = Room.cfg, gm = c.code?.includes('-') ? c.code : c.gm, was = VT.w.room, one = (r, sub) => ({ n: r.code, r, sub }), L = []; if (was) L.push(one(was, 'Прежний код этого мира')); if (gm && gm.split('-')[0] !== was?.code) L.push(one({ mode: c.mode, url: c.url, code: gm.split('-')[0], gm }, 'Ваша комната партии, код у игроков уже есть'));
    VT.ui.drop(b, () => VT.ui.items([...L.map((x, i) => ['users', 'Открыть с кодом ' + x.n, 'same', { v: i, sub: x.sub }]), ['plus', 'Открыть с новым кодом', 'fresh', { sub: 'Через облако, адрес не нужен' }], '-', ['gear', 'Через свой сервер…', 'own', { sub: 'tools\\room.cmd и туннель' }]]), { same: x => VT.net.host(L[+x.dataset.v].r), fresh: () => VT.net.host(), own: () => VT.ownWin() }, { right: true });
  },
  invite(b) {
    const w = VT.w, U = VT.ui; let ok = '';
    const m = U.drop(b, () => { const r = w.room; if (!r) return ''; const L = Object.entries(w.users).sort((a, c) => !!c[1].on - !!a[1].on), n = VT.net; return `<div class="vm-p iv"><h5>Стол для игроков</h5><div class="iv-c"><b>${esc(r.code)}</b><button class="vb sm" data-a="cc">${VT.i(ok === 'c' ? 'check' : 'copy')}Код</button><button class="vb sm" data-a="cl">${VT.i(ok === 'l' ? 'check' : 'link')}Ссылка</button></div><p class="vhint">В программе: «Стол», затем «Войти к ведущему». В браузере хватит ссылки.</p>${n.sent ? `<p class="iv-s">${VT.i('export')}Отправляю картинки игрокам: ${Math.round(n.sent.p * 100)}%, ещё ${n.q.length}</p>` : ''}${L.length ? `<h6>Игроки</h6>${L.map(([id, u]) => { const s = u.scene && w.scenes[u.scene]; return `<div class="iv-u${u.on ? '' : ' off'}"><span class="tp-u" style="--c:${VT.color(id)}">${esc((u.name || '?')[0].toUpperCase())}</span><span><b>${esc(u.name)}</b><small>${u.on ? (s ? 'на сцене «' + esc(s.name) + '»' : 'за столом') : 'не в сети'}</small></span><button class="vi" data-a="uk" data-v="${id}" data-tip="Убрать из списка" aria-label="Убрать">${VT.i('x')}</button></div>`; }).join('')}` : ''}<hr><div class="sb-a"><button class="vb sm" data-a="pz">${VT.i(w.cfg.pause ? 'play' : 'lock')}${w.cfg.pause ? 'Снять паузу' : 'Пауза'}</button><button class="vb sm bad" data-a="off">${VT.i('exit')}Закрыть для игроков</button></div></div>`; }, {
      cc() { Room.copy(w.room.code); ok = 'c'; return 'keep'; }, cl() { Room.copy(VT.link()); ok = 'l'; return 'keep'; }, pz() { VT.ui.A.pause(); return 'keep'; },
      uk(x) { const id = x.dataset.v; if (w.users[id]?.on) Room.send({ t: 'kick', pid: id }); VT.net.sh.delete(id); VT.patch([['users/' + id, undefined]]); return 'keep'; },
      async off() { await VT.net.leave(); VT.patch([['room/off', true]]); for (const u of Object.values(w.users)) u.on = false; VT.draw('top'); toast('Стол закрыт для игроков. Мир остался на вашем ПК'); },
    }, { right: true, w: 300 }); if (m) m.el._live = true;
  },
});
VT.sub('patch', () => { const m = VT.ui.menuEl; if (m?._live) m._ctl.draw(); });
// свой сервер комнаты вместо облака
VT.ownWin = () => VT.ui.win('own', { title: 'Свой сервер', icon: 'link', w: 400, draw: () => `<p class="vhint">Запустите <b>tools\\room.cmd</b> в папке HYDRA. В одном окне появится код ведущего, в другом адрес туннеля.</p><label class="vnm wide"><span>Адрес сервера</span><input class="vf" name="url" data-f="u" data-enter="ok" value="${esc(Room.cfg.url || '')}" placeholder="https://….trycloudflare.com" spellcheck="false" data-auto></label><label class="vnm wide"><span>Код ведущего</span><input class="vf" name="gm" data-f="g" data-enter="ok" placeholder="ABCDE-FGHJKM" spellcheck="false"></label><div class="vw-f"><button class="vb pri" data-a="ok">Открыть стол</button></div>`, act: { ok() { const v = n => $(`[name=${n}]`, this.el).value.trim(), url = v('url'), gm = v('gm').toUpperCase(); if (!url || !/^[A-Z0-9]+-[A-Z0-9]+$/.test(gm)) { toast('Нужны адрес и код ведущего вида ABCDE-FGHJKM'); return 'stay'; } this.close(); VT.net.host({ mode: 'own', url, code: gm.split('-')[0], gm }); return 'stay'; } } });
