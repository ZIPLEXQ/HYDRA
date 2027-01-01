/* Бой: очередь хода. Кто в бою, какая у кого инициатива, какой раунд и чей сейчас ход.
     w.combat = { on, sid: сцена, round: 0 — собираем инициативу, 1… — бой идёт, turn: номер в списке,
                  list: [{ id, tok: фишка, name, img, side, ini: число | null, mod: им решается ничья, hid: в очереди у игроков не видно }] }
   Решает ведущий: VT.acts.ini — состав и порядок, VT.acts.turn — чей ход. Любой шаг отменяется через Ctrl+Z.
   Игроку уходит только то, что ему можно знать (net.js, fight).
   Другие модули добавляют своё в начало и конец хода: VT.turn.start.push((x, фишка, запись, бой) => …), VT.turn.end.push(…). */
'use strict';

/* ================= правка сразу многих фишек и листов =================
   Меняем копии, а в мир уходит одна запись истории: одна отмена возвращает всё.
     const x = new VT.Tx(сцена); x.hp(id, { cur, max, tmp }); x.tok(id).mv = 0; x.char(id).turn.action = true; x.done('атака') */
VT.Tx = class {
  constructor(sid = VT.sid) { this.sid = sid; this.s = VT.w.scenes[sid]; this.T = new Map(); this.C = new Map(); this.L = []; this.says = []; }
  static snap(o) { return new Map(Object.entries(o).filter(([k]) => k !== 'portrait').map(([k, v]) => [k, JSON.stringify(v)])); }
  tok(id) { let o = this.T.get(id); if (!o) { const t = this.s?.tokens[id]; if (!t) return null; this.T.set(id, o = { t: VT.clone(t), was: VT.Tx.snap(t) }); } return o.t; }
  actor(id) { const a = VT.w.actors[this.s?.tokens[id]?.actor]; return a?.kind === 'pc' && a.char ? a : null; }
  // лист героя этой фишки (копия) или null, если это моб
  char(id) { const a = this.actor(id); return a ? this.sheet(a.id) : null; }
  sheet(aid) { let o = this.C.get(aid); if (!o) { const a = VT.w.actors[aid]; if (!a?.char) return null; const c = normalize(VT.clone(a.char)); this.C.set(aid, o = { c, was: VT.Tx.snap(c) }); } return o.c; }
  calc(id) { const c = this.char(id); return c ? calc(c) : null; }
  // хиты: у героя они в листе, у остальных на фишке. Со вторым доводом — записать
  hp(id, h) {
    const t = this.tok(id), c = this.char(id); if (!t) return null;
    if (!c) { if (h) { t.hp = { ...t.hp, ...h }; for (const k of ['lost', 'over']) delete t.hp[k]; } return t.hp ? { tmp: 0, ...t.hp } : null; }
    const max = num(calc(c).val.hpmax) || 0; if (h) { if (h.cur != null) c.hp.cur = h.cur >= max ? null : Math.max(0, h.cur); if (h.tmp != null) c.hp.temp = h.tmp || (c.hp.temp === '' ? '' : 0); if (h.cur > 0) c.death = { s: 0, f: 0 }; }
    const n = num(c.hp.cur); return { cur: isNaN(n) ? max : clamp(n, 0, max), max, tmp: num(c.hp.temp) || 0 };
  }
  cond(id, L) { const t = this.tok(id), c = this.char(id); if (L) { if (c) c.conditions = L; else t.cond = L; } return c ? [...new Set([...c.conditions, ...Object.keys(calc(c).conds)])] : t?.cond || []; }
  put(path, v) { this.L.push([path, v]); }
  say(s) { if (s) this.says.push(s); }
  list() {
    const L = [...this.L], diff = (o, was, path) => { for (const k of new Set([...was.keys(), ...Object.keys(o)])) if (k !== 'portrait' && k !== 'updated' && JSON.stringify(o[k]) !== was.get(k)) L.push([path(k), o[k]]); };
    for (const [id, o] of this.T) diff(o.t, o.was, k => VT.sp(this.sid, 'tokens', id, k)); for (const [id, o] of this.C) diff(o.c, o.was, k => `actors/${id}/char/${k}`); return L;
  }
  /* отметка и разница с ней: [[путь, было, стало]]. По ней действие отменяют, не трогая того, что случилось позже */
  mark() { return new Map([...[...this.T].map(([k, o]) => ['t' + k, VT.Tx.snap(o.t)]), ...[...this.C].map(([k, o]) => ['c' + k, VT.Tx.snap(o.c)])]); }
  since(M = new Map()) {
    const L = [], val = s => s === undefined ? undefined : JSON.parse(s), diff = (o, was, path) => { for (const k of new Set([...was.keys(), ...Object.keys(o)])) if (k !== 'portrait' && k !== 'updated') { const j = JSON.stringify(o[k]), w = was.get(k); if (j !== w) L.push([path(k), val(w), val(j)]); } };
    for (const [id, o] of this.T) diff(o.t, M.get('t' + id) || o.was, k => VT.sp(this.sid, 'tokens', id, k)); for (const [id, o] of this.C) diff(o.c, M.get('c' + id) || o.was, k => `actors/${id}/char/${k}`); return L;
  }
  done(undo, opt = {}) { const L = this.list(); return L.length ? VT.patch(L, { undo, ...opt }) : false; }
};

VT.turn = {
  PER: ['dash', 'acted', 'react', 'bonus', 'leg'],   // пометки фишки, которые живут один ход
  start: [], end: [], known: new Set(), was: '', endAt: 0,
  /* ---------- кто и когда ---------- */
  get c() { const c = VT.w?.combat; return c?.on ? c : null; },
  here(sid = VT.sid) { const c = this.c; return !!c && (!c.sid || c.sid === sid); },
  cur() { const c = this.c; return c && c.round > 0 ? c.list[c.turn] || null : null; },
  of(id) { return this.c?.list.find(e => e.tok === id) || null; },
  tok(e) { const c = this.c; return (e && c && VT.w.scenes[c.sid || VT.sid]?.tokens[e.tok]) || null; },
  // расстояние и действия этой фишки считаются по ходам: она в бою, и бой уже идёт
  counts(t) { return !!t && this.c?.round > 0 && !!this.of(t.id); },
  on(t) { return !!t && this.cur()?.tok === t.id; },
  online: t => { const a = VT.actorOf(t); return !!(a?.char && a.owner && VT.w.users[a.owner]?.on && VT.net.on); },
  mine() { const t = this.tok(this.cur()); return !!t && (VT.host ? !this.online(t) : VT.owns(t)); },
  fallen: t => t.side !== 'pc' && !!t.hp && t.hp.max > 0 && t.hp.cur <= 0,
  skip(e) { const t = this.tok(e); return !t || (VT.cfg('skipDead') && this.fallen(t)); },
  sort(L) { const k = e => e.ini ?? -1e9; return L.map((e, i) => [e, i]).sort(([a, i], [b, j]) => k(b) - k(a) || (b.mod || 0) - (a.mod || 0) || (b.side === 'pc') - (a.side === 'pc') || i - j).map(x => x[0]); },
  entry: t => ({ id: uid(), tok: t.id, name: t.name, img: t.img, side: t.side, ini: null, mod: 0 }),
  // противники были, и все повержены
  won() { const T = (this.c?.list || []).map(e => this.tok(e)).filter(t => t?.side === 'foe'); return T.length > 0 && T.every(t => this.fallen(t)); },
  // действие потрачено: пора передавать ход
  spent(t) { const a = VT.actorOf(t); return a?.char ? !!(a.char.turn?.action && !(a.char.turn.atkLeft > 0)) : !!t?.acted; },
  // игрок видит в очереди только тех, кого уже встречал в этом бою
  seen(e) { const t = this.tok(e); if (!t) return false; if (VT.host || t.side === 'pc' || t.side === 'ally' || VT.owns(t) || this.known.has(e.id)) return true; if (VT.stage.canSee(t)) { this.known.add(e.id); return true; } return false; },

  /* ---------- кто войдёт в бой ---------- */
  // выделены двое и больше — они и герои, иначе герои и все, кого они сейчас видят
  who() {
    const T = VT.stage.tokens(), ok = t => (t.hp || t.actor) && !this.fallen(t), sel = VT.stage.sel, my = T.filter(t => t.side === 'pc' && ok(t)); if (sel.size > 1) return [...new Set([...my, ...T.filter(t => sel.has(t.id) && ok(t))])];
    return [...new Set([...my, ...VT.stage.partySees().filter(t => !t.hid && ok(t))])];
  },
  // прибавка к инициативе у мобов берётся из бестиария
  async need(L) { if (L.some(t => VT.actorOf(t)?.m) && libMon.stub) await VT.mob.load().catch(() => { }); },
  async begin() { const L = this.who(); if (!L.length) return toast('Некому драться: поставьте фишки на карту'); await this.need(L); VT.act('ini', { op: 'start', ids: L.map(t => t.id) }); },
  /* бросок ведущего; одинаковые мобы при такой настройке бросают один раз на всех */
  roll(L, sid, adv = '') {
    const s = VT.w.scenes[sid], one = VT.cfg('iniMob') === 'group', G = new Map();
    for (const e of L) {
      const t = s.tokens[e.tok]; if (!t) continue; const a = VT.w.actors[t.actor], g = VT.bonus.of(t), mod = g ? g('init') || 0 : 0, st = t.cond || [], k = one && a && !a.char ? a.id : e.id; let r = G.get(k);
      if (!r) { const own = a?.char ? fxAdv(calc(normalize(VT.clone(a.char))), 'init') : ''; G.set(k, r = VT.rules.d20(0, VT.rules.mix([adv, own, st.includes('Невидим') && 'adv', VT.rules.helpless(st) && 'dis'])).r); }
      e.ini = r + mod; e.mod = mod;
    }
  },
  // герой уже бросил инициативу перед боем: берём этот бросок
  early(t) { const r = VT.chat.log().findLast(r => r.label === 'Инициатива' && !r.kind && r.a === t.actor); return r && r.at > this.endAt && Date.now() - r.at < 18e4 ? +r.total : null; },

  /* ---------- смена хода; бой меняется в копии c, остальное в x ---------- */
  enter(x, e, c) {
    const t = x.tok(e?.tok); if (!t) return; t.mv = 0; for (const k of VT.turn.PER) delete t[k]; const h = x.char(t.id);
    if (h) { h.turn = { action: false, bonus: false, reaction: false, atkLeft: 0, crit: '', round: c.round }; const g = fxTick(h); if (g.length) x.say(`${t.name}: закончилось ${g.join(', ')}`); } for (const f of this.start) f(x, t, e, c);
  },
  leave(x, e, c) { const t = x.tok(e?.tok); if (t) for (const f of this.end) f(x, t, e, c); },
  go(x, c, i, r, dir) { if (dir > 0 && c.round > 0) this.leave(x, c.list[c.turn], c); if (dir > 0 && c.round > 0 && r > c.round) VT.sky.round(x); c.turn = i; c.round = r; if (dir > 0) this.enter(x, c.list[i], c); x.put('combat', c); },
  step(c, dir) { let i = c.turn, r = c.round; for (let k = 0; k < c.list.length; k++) { i += dir; if (i >= c.list.length) { i = 0; r++; } if (i < 0) { if (r <= 1) return null; i = c.list.length - 1; r--; } if (!this.skip(c.list[i])) return [i, r]; } return null; },
  // список поменялся, а ходит всё тот же
  keep(c, f) { const e = c.list[c.turn]; f(); if (!c.round) { c.turn = 0; return; } const i = c.list.indexOf(e); c.turn = i < 0 ? Math.min(c.turn, Math.max(0, c.list.length - 1)) : i; },

  /* ---------- игрок бросает за своего героя ---------- */
  need1() { const c = this.c; if (!c || VT.host || !VT.hero.c) return null; return c.list.find(e => e.ini == null && this.tok(e)?.actor === VT.hero.id) || null; },
  rollMine() { const e = this.need1(); if (!e || this.sent === e.id) return; this.sent = e.id; ACTS.chk({ dataset: { k: 'init', n: 'Инициатива' } }); VT.draw('turn'); },
  // итог боя ведущему: сколько шёл, кто пал, сколько опыта
  score(c) {
    const s = VT.w.scenes[c.sid], T = c.list.map(e => s?.tokens[e.tok]).filter(Boolean), dead = T.filter(t => t.side === 'foe' && this.fallen(t)), pc = T.filter(t => t.side === 'pc').length, xp = dead.reduce((a, t) => a + (num(VT.actorOf(t)?.m?.xp) || 0), 0); if (!c.round) return;
    VT.chat.gm(`Бой окончен за ${c.round} ${VT.plural(c.round, 'раунд', 'раунда', 'раундов')}.${dead.length ? ` Повержено: ${dead.length}.` : ''}${xp ? ` Опыт: ${xp.toLocaleString('ru')}${pc > 1 ? `, по ${Math.floor(xp / pc).toLocaleString('ru')} на героя` : ''}.` : ''}`);
  },
};

/* ================= действия ведущего ================= */
// → [новый бой или null, подпись для истории, начать ли ход текущего]
VT.turn.ops = {
  start(c, { ids }) {
    const T = VT.turn, s = VT.s, L = (ids || []).map(i => s.tokens[i]).filter(Boolean).map(T.entry), wait = []; if (!L.length) return;
    for (const e of L) { const t = s.tokens[e.tok], r = t.side === 'pc' ? T.early(t) : null; if (r != null) { e.ini = r; e.mod = VT.bonus.of(t)?.('init') || 0; } else if (VT.cfg('iniPc') === 'ask' && T.online(t)) wait.push(e); }
    T.roll(L.filter(e => e.ini == null && !wait.includes(e)), s.id); return [{ on: true, sid: s.id, round: 0, turn: 0, list: T.sort(L) }, 'бой начат'];
  },
  add(c, { ids }) { const T = VT.turn, s = VT.w.scenes[c.sid], L = (ids || []).filter(i => s.tokens[i] && !T.of(i)).map(i => T.entry(s.tokens[i])); if (!L.length) return; T.roll(L, c.sid); T.keep(c, () => { c.list = T.sort([...c.list, ...L]); }); return [c, 'в бой: ' + L.map(e => e.name).slice(0, 3).join(', ')]; },
  roll(c, { ids, adv }) { const T = VT.turn, L = c.list.filter(e => ids ? ids.includes(e.id) : e.ini == null); if (!L.length) return; T.roll(L, c.sid, adv); T.keep(c, () => { c.list = T.sort(c.list); }); return [c, 'инициатива']; },
  set(c, { id, v, mod }) { const T = VT.turn, e = c.list.find(x => x.id === id); if (!e || !isFinite(v)) return; e.ini = clamp(Math.round(v * 10) / 10, -50, 99); if (mod != null) e.mod = mod; T.keep(c, () => { c.list = T.sort(c.list); }); return [c, 'инициатива: ' + e.name]; },
  move(c, { id, d }) { const i = c.list.findIndex(x => x.id === id), o = c.list[i + d]; if (i < 0 || !o) return; VT.turn.keep(c, () => { const [e] = c.list.splice(i, 1); c.list.splice(i + d, 0, e); if (o.ini != null) { e.ini = o.ini; e.mod = (o.mod || 0) - d * .01; } }); return [c, 'порядок хода']; },
  hide(c, { id }) { const e = c.list.find(x => x.id === id); if (!e) return; e.hid = !e.hid; return [c, e.hid ? 'скрыт в очереди' : 'виден в очереди']; },
  del(c, { ids }) { const T = VT.turn, cur = c.list[c.turn], out = c.round > 0 && ids.includes(cur?.id); if (out) { const L = c.list; for (let k = 1; k <= L.length; k++) { const j = (c.turn + k) % L.length; if (!ids.includes(L[j].id) && !T.skip(L[j])) { if (j < c.turn) c.round++; c.turn = j; break; } } } T.keep(c, () => { c.list = c.list.filter(e => !ids.includes(e.id)); }); return c.list.length ? [c, 'вне боя', out] : [null, 'бой окончен']; },
  end: () => [null, 'бой окончен'],
};
VT.acts.ini = function (p, by) {
  if (!VT.isGm(by)) return; const T = VT.turn, was = T.c, f = T.ops[p.op]; if (!f || !was === (p.op !== 'start')) return; const r = f(was && VT.clone(was), p); if (!r) return; const [c, label, fresh] = r, x = new VT.Tx((c || was).sid);
  if (!c) { for (const e of was.list) { const t = x.tok(e.tok); if (t) { t.mv = 0; for (const k of VT.turn.PER) delete t[k]; } } VT.fxs.rest(x); x.put('combat', null); }
  else if (!c.round && c.list.every(e => e.ini != null)) { const i = c.list.findIndex(e => { const t = x.s.tokens[e.tok]; return t && !T.fallen(t); }); T.go(x, c, Math.max(0, i), 1, 1); }
  else { if (fresh) T.enter(x, c.list[c.turn], c); x.put('combat', c); }
  x.done(label); if (!c) { T.score(was); T.endAt = Date.now(); T.known.clear(); } x.says.forEach(s => VT.chat.gm(s));
};
/* чей ход: дальше, назад или сразу к нужному. id — чей ход закрывают, чтобы двойной щелчок не пропустил следующего */
VT.acts.turn = function ({ to = 'next', id, at }, by) {
  const T = VT.turn, w = T.c; if (!w?.round) return; const e = w.list[w.turn], t = T.tok(e); if (id && e?.id !== id) return; if (!VT.isGm(by) && (to !== 'next' || !t || !VT.owns(t, by))) return VT.no(by, 'Сейчас не ваш ход');
  const c = VT.clone(w), x = new VT.Tx(c.sid), i = to === 'at' ? c.list.findIndex(q => q.id === at) : 0, n = to === 'at' ? i >= 0 && [i, c.round] : T.step(c, to === 'prev' ? -1 : 1); if (!n) return to === 'next' ? VT.no(by, 'Ходить больше некому') : undefined;
  T.go(x, c, n[0], n[1], to === 'prev' ? -1 : 1); x.done(`ход: ${c.list[n[0]].name || 'следующий'}`, { by }); x.says.forEach(s => VT.chat.gm(s));
};

/* броски инициативы игроков приходят в общей ленте: кнопкой сверху или прямо из листа */
VT.sub('log', o => {
  const r = o.r; if (!VT.on || !VT.host || !VT.turn.c || o.t !== 'roll' || !r || r.kind || r.label !== 'Инициатива') return; const a = VT.w.actors[r.a]; if (!a?.char || (a.owner !== r.pid && r.pid !== VT.me)) return;
  setTimeout(() => { const T = VT.turn, e = T.c?.list.find(x => x.ini == null && T.tok(x)?.actor === a.id); if (e) VT.act('ini', { op: 'set', id: e.id, v: +r.total || 0, mod: VT.bonus.of(T.tok(e))?.('init') || 0 }); }, 500);
});

/* ================= скорость в бою ================= */
// сколько фишка уже прошла в этот ход и сколько может всего: Рывок добавляет ещё одну скорость
VT.walked = t => VT.turn.counts(t) ? t.mv || 0 : 0;
VT.budget = t => VT.speedOf(t) * (1 + (VT.turn.counts(t) ? t.dash || 0 : 0));

/* ================= лента хода сверху ================= */
VT.tnArt = {
  top: '<svg class="tn-o" viewBox="0 0 420 46" aria-hidden="true">' + [1, -1].map(s => `<g transform="translate(210 0) scale(${s} 1)"><path d="M31 25C48 25 52 12 68 12c11 0 15 12 5 14-6 1-9-6-4-8M44 27c16 8 30 0 44-1 22-2 30-9 47-7 9 1 11 10 3 11-5 1-7-5-3-6"/><path class="f" d="M138 27h38M92 20c8-7 17-7 24-3-8 5-16 6-24 3ZM72 31c8 6 16 5 22 1-7-3-15-4-22-1Z"/><path class="s" d="M184 27l5-5 5 5-5 5ZM84 8l3-3 3 3-3 3Z"/></g>`).join('') + '<path class="b" d="M210 1l11 6 13 1 1 13 6 7-6 6-3 8-13 1-9 3-9-3-13-1-3-8-6-6 6-7 1-13 13-1Z"/><path class="f" d="M210 5l9 5 11 1 1 11 5 6-5 5-3 7-11 0-7 3-7-3-11 0-3-7-5-5 5-6 1-11 11-1Z"/></svg>',
  low: '<svg class="tn-o2" viewBox="0 0 180 14" aria-hidden="true"><path class="s" d="M90 1l6 6-6 6-6-6Z"/><path d="M78 7C62 7 62 2 52 2c-7 0-8 8-2 8 3 0 4-3 2-4M102 7c16 0 16-5 26-5 7 0 8 8 2 8-3 0-4-3-2-4"/><path class="f" d="M44 7H8M136 7h36"/></svg>',
  ring: '<svg class="tn-f" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="37.500"/><circle class="f" cx="42" cy="42" r="33.500"/><path class="s" d="M42 0l5 5-5 5-5-5ZM84 42l-5 5-5-5 5-5ZM42 84l-5-5 5-5 5 5ZM0 42l5-5 5 5-5 5Z"/><path d="M66 11l6 1 1 6M73 66l-1 6-6 1M18 73l-6-1-1-6M11 18l1-6 6-1"/></svg>',
};
VT.ui.D.turn = () => {
  const T = VT.turn, c = T.c, on = !!VT.s && !!c && T.here() && c.list.length > 0; document.documentElement.classList.toggle('vt-fight', on); if (!on) return '';
  const gm = VT.host, cur = T.cur(), ct = T.tok(cur), L = c.list.filter(e => T.tok(e) && T.seen(e)), my = T.mine(), need = T.need1(), wait = c.list.filter(e => e.ini == null), nm = t => esc(t?.name || 'Без имени');
  const one = (e, i) => { const t = T.tok(e), p = T.tok(L[i - 1]), same = p && L[i - 1] !== cur && e !== cur && t.actor && p.actor === t.actor && t.side !== 'pc'; return `<button class="tn-p${e === cur ? ' on' : ''}${T.fallen(t) ? ' dead' : ''}${e.hid || t.hid ? ' hid' : ''}${same ? ' gr' : ''}${e.ini == null ? ' wt' : ''}" data-a="tnTok"${gm ? ' data-r="tnMenu"' : ''} data-v="${e.id}" style="--c:${VT.stage.ringOf(t)}" data-tip="${nm(t)}"${e.ini != null ? ` data-sub="Инициатива ${VT.fmtFt(e.ini)}"` : ''} aria-label="${nm(t)}"><span class="tn-a">${VT.assets.tag(VT.imgOf(t))}</span>${e === cur ? VT.tnArt.ring : ''}${e.ini != null && !same ? `<em>${VT.fmtFt(e.ini)}</em>` : ''}</button>`; };
  let txt, act = '';
  if (!c.round) {
    txt = `<b>${need ? 'Начинается бой' : 'Инициатива'}</b>${need ? '' : `<small>ждём: ${wait.slice(0, 2).map(e => nm(T.tok(e))).join(', ')}${wait.length > 2 ? ` и ещё ${wait.length - 2}` : ''}</small>`}`;
    if (need && T.sent !== need.id) act = `<button class="vb pri" data-a="tnRoll">${VT.i('d20')}Инициатива ${sg(num(rollVal(App.R, 'init')) || 0)}</button>`; else if (gm) act = `<button class="vb" data-a="tnMiss" data-tip="Бросить за тех, кого ждём">${VT.i('d20')}Бросить за них</button>`;
  } else {
    const who = !gm && my ? 'Ваш ход' : ct && T.seen(cur) ? nm(ct) : 'Ходит ведущий', go = my && T.spent(ct);
    txt = `<b>${who}</b>${ct && (gm || my) ? `<small>осталось ${VT.fmtFt(Math.max(0, VT.budget(ct) - VT.walked(ct)))} фт</small>` : ''}`;
    if (gm && T.won()) act = `<button class="vb pri" data-a="fgEnd">${VT.i('check')}Закончить бой</button>`; if (my || gm) act += `<button class="vb${my && !act ? ' pri' : ''}${go ? ' go' : ''}" data-a="tnNext" data-v="${cur?.id || ''}" data-tip="${my ? 'Закончить ход' : 'Закончить ход за игрока'}" data-key="${VT.keyOf('next')}">${gm ? 'Дальше' : 'Конец хода'}${VT.i('chev')}</button>`;
  }
  return `<div class="tn vp${my && !gm ? ' my' : ''}">${gm && c.round ? `<button class="vi" data-a="tnPrev" data-tip="Вернуть прошлый ход" aria-label="Вернуть прошлый ход">${VT.i('chev', 'flip')}</button>` : ''}<div class="tn-r" data-tip="${c.round ? 'Раунд ' + c.round : 'Бой вот-вот начнётся'}">${VT.tnArt.top}${c.round ? `<b>${c.round}</b>` : VT.i('swords')}</div>${VT.tnArt.low}<div class="tn-l" data-sc="tn">${L.map(one).join('')}</div><div class="tn-w">${txt}</div>${act}</div>`;
};
VT.ui.after.turn = p => {
  const T = VT.turn, el = $('.tn', p), was = T.vis || ''; if (!el) { T.vis = ''; return; } const b = $('.tn-p.on', p), l = $('.tn-l', p), now = b?.dataset.v || '-'; l.scrollLeft = T.sl || 0; l.onscroll = () => { T.sl = l.scrollLeft; }; T.vis = now;
  if (b && l.scrollWidth > l.clientWidth + 2) l.scrollTo({ left: b.offsetLeft - l.offsetLeft - l.clientWidth / 2 + b.offsetWidth / 2, behavior: VT.motion && was && was !== now ? 'smooth' : 'auto' });
  if (!VT.motion) return; if (!was) el.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); else if (b && was !== now) b.animate([{ transform: 'scale(.7)' }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.3,1.5,.5,1)' });
};
Object.assign(VT.ui.A, {
  tnNext(b) { VT.act('turn', { to: 'next', id: b?.dataset.v || VT.turn.cur()?.id }); },
  tnPrev() { const h = VT.hist.undo.at(-1); if (h && /^ход: /.test(h.label) && h.inv.some(x => x[0] === 'combat')) VT.undo(); else VT.act('turn', { to: 'prev' }); },
  tnRoll() { VT.turn.rollMine(); }, tnMiss() { VT.act('ini', { op: 'roll' }); },
  tnTok(b) { const T = VT.turn, t = T.tok(T.c?.list.find(e => e.id === b.dataset.v)); if (!t) return; if (VT.host && T.c.sid !== VT.sid) VT.go(T.c.sid); if (VT.host || VT.owns(t)) VT.select([t.id]); if (VT.host || VT.stage.canSee(t)) VT.stage.look({ x: t.x, y: t.y }); },
  tnMenu(b) {
    const T = VT.turn, id = b.dataset.v, x = T.c?.list.find(q => q.id === id); if (!x) return; const r = b.getBoundingClientRect(), go = (op, o) => () => VT.act('ini', { op, id, ids: [id], ...o });
    VT.ui.menu(r.left, r.bottom + 6, () => VT.ui.items([T.tok(x)?.name || x.name, ...(T.c.round && T.cur()?.id !== id ? [['play', 'Ходит сейчас', 'at']] : []), ['d20', 'Перебросить', 'roll'], ['d20', 'Перебросить с помехой', 'dis', { sub: 'Застигнут врасплох' }], ['up', 'Выше', 'up'], ['down', 'Ниже', 'dn'], [x.hid ? 'reveal' : 'hide', x.hid ? 'Показать в очереди' : 'Скрыть в очереди', 'hide', { sub: x.hid ? '' : 'Игроки не увидят его портрет' }], '-', ['x', 'Убрать из боя', 'del']]), { at: () => VT.act('turn', { to: 'at', at: id }), roll: go('roll'), dis: go('roll', { adv: 'dis' }), up: go('move', { d: -1 }), dn: go('move', { d: 1 }), hide: go('hide'), del: go('del') }, { w: 250 });
  },
  fgStart() { VT.turn.begin(); }, fgEnd() { VT.act('ini', { op: 'end' }); toast('Бой окончен'); }, fgSet() { VT.prefs.open('fight'); },
  fgAdd() { const L = VT.sels().filter(t => !VT.turn.of(t.id)); if (!L.length) return toast('Выберите фишки, которых ещё нет в бою'); VT.turn.need(L).then(() => VT.act('ini', { op: 'add', ids: L.map(t => t.id) })); },
});
VT.I.up ||= '<path d="M6 15l6-6 6 6"/>';

/* ================= раздел «Бой» у ведущего ================= */
VT.panels ||= {};
VT.panels.fight = {
  n: 'Бой', i: 'swords', o: 1.2, gm: true, badge: () => VT.turn.c?.round || '',
  head: () => `<button class="vi" data-a="fgSet" data-tip="Настройки боя" aria-label="Настройки боя">${VT.i('gear')}</button>`,
  draw() {
    const T = VT.turn, c = T.c, U = VT.ui, av = t => `<span class="fg-av" style="--c:${VT.stage.ringOf(t)}">${VT.assets.tag(VT.imgOf(t))}</span>`; if (!VT.s) return `<div class="vs-b">${U.empty('swords', 'Откройте сцену с фишками.')}</div>`;
    if (!c) { const W = T.who(), many = VT.stage.sel.size > 1; return `<div class="vs-b">${W.length ? `<div class="fg-w">${W.slice(0, 28).map(av).join('')}${W.length > 28 ? `<b>+${W.length - 28}</b>` : ''}</div><p class="vhint">${many ? 'В бой войдут выбранные фишки и герои.' : 'В бой войдут герои и все, кого они видят. Чтобы решить самому, выделите фишки рамкой.'}</p>` : U.empty('swords', 'Поставьте на карту героев и противников.')}</div><div class="vs-f"><button class="vb pri" data-a="fgStart"${W.length ? '' : ' disabled'}>${VT.i('swords')}Начать бой</button></div>`; }
    const cur = T.cur(), row = e => {
      const t = T.tok(e), h = t?.hp, p = h?.max ? clamp(h.cur / h.max, 0, 1) : 0; if (!t) return '';
      return `<div class="fg-r${e === cur ? ' on' : ''}${T.fallen(t) ? ' dead' : ''}${e.hid || t.hid ? ' hid' : ''}${VT.stage.sel.has(t.id) ? ' sel' : ''}"><input class="vf fg-i" data-num data-set="ini" data-k="${e.id}" data-f="ini${e.id}" inputmode="numeric" value="${e.ini == null ? '' : VT.fmtFt(e.ini)}" placeholder="…" aria-label="Инициатива: ${esc(t.name || '')}"><button class="fg-b" data-a="tnTok" data-r="tnMenu" data-v="${e.id}">${av(t)}<span class="fg-n"><b>${esc(t.name || 'Без имени')}</b>${h ? `<i data-lv="${p > .5 ? 'hi' : p > .25 ? 'mid' : 'low'}"><i style="width:${p * 100}%"></i></i>` : ''}</span>${(t.cond || []).slice(0, 3).map(n => `<em style="--c:${VT.CI[n]?.[1] || '#e8dcc0'}" data-tip="${esc(n)}">${VT.i(VT.CI[n]?.[0] || 'star')}</em>`).join('')}${h ? `<span class="fg-hp">${h.cur}<small>/${h.max}</small></span>` : ''}</button><button class="vi" data-a="tnMenu" data-v="${e.id}" data-menu aria-label="Ещё">${VT.i('dots')}</button></div>`;
    };
    return `<div class="vs-b fg-l" data-sc="fight" data-of="fight">${c.list.map(row).join('')}</div><div class="vs-f"><button class="vb" data-a="fgAdd" data-tip="Добавить выбранные фишки">${VT.i('plus')}Добавить</button><button class="vb bad" data-a="fgEnd">${VT.i('check')}Закончить бой</button></div>`;
  },
};
VT.ui.setters.fight = (k, v, live, t) => { if (k === 'ini' && v != null && !live) VT.act('ini', { op: 'set', id: t.dataset.k, v }); };

/* ================= ход перешёл ================= */
VT.turn.changed = () => {
  const T = VT.turn, c = T.c, e = T.cur(), k = c ? `${c.round}|${e?.id || (c.turn < 0 ? '?' : '')}` : '', was = T.was; if (k === was) return; T.was = k; if (!c) { T.sent = ''; return; } if (!T.here()) return;
  if (!c.round) { if (!was && !VT.host) { if (VT.hero.shown && T.need1()) toast('Начинается бой', { label: 'Бросить инициативу', run: () => T.rollMine() }); else T.banner('К бою!'); } return; }
  VT.stage.targets.clear(); VT.stage.kick(); const t = T.tok(e); if (!t) return; const mine = T.mine(), S = VT.stage; if (!VT.host && mine) { if (VT.hero.shown) toast('Ваш ход'); else T.banner('Ваш ход'); VT.emit('myturn', t); } if (VT.host && VT.pref.turnSel && mine) VT.select([t.id]);
  const cam = VT.pref.turnCam, f = S.free(), X = S.sx(t.x), Y = S.sy(t.y), m = 70; if (cam === 'off' || (cam === 'mine' && !mine) || !(VT.host || S.canSee(t))) return; if (X < f.l + m || Y < f.t + m || X > S.W - f.r - m || Y > S.H - f.b - m) S.look({ x: t.x, y: t.y });
};
// крупная надпись на секунду
VT.turn.banner = s => { if (!VT.pref.turnBan) return; $('.tn-ban')?.remove(); const b = document.createElement('div'); b.className = 'tn-ban'; b.innerHTML = `<b>${esc(s)}</b>`; VT.ui.el.appendChild(b); setTimeout(() => b.remove(), 1600); };
{
  const side = () => { if (VT.host && VT.pref.sideOpen && VT.side.cur === 'fight') VT.draw('side'); }, when = f => a => { if (VT.on && VT.w) f(a); };
  VT.sub('patch', when(({ paths }) => { if (!paths.some(p => /^(combat|cfg|users|actors\/[^/]+(\/(d|char|owner|name|img).*)?$|scenes\/[^/]+(\/tokens.*)?$)/.test(p))) return; VT.turn.changed(); VT.draw('turn'); side(); }));
  VT.sub('world', when(() => { VT.turn.was = ''; VT.turn.known.clear(); VT.turn.changed(); VT.draw('turn'); })); VT.sub('scene', when(() => { VT.turn.was = ''; VT.turn.changed(); VT.draw('turn'); side(); }));
  VT.sub('seen', when(() => { if (VT.turn.c) VT.draw('turn'); })); VT.sub('sel', when(side)); VT.sub('pref', when(k => { if (k === 'keys') VT.draw('turn'); }));
}
Object.assign(VT.keys, {
  next: { n: 'Конец хода', k: 'N', f: () => { const T = VT.turn, c = T.c; if (!c) { if (VT.host) VT.side.open('fight'); return; } if (!c.round) return VT.host ? VT.ui.A.tnMiss() : T.rollMine(); if (VT.host || T.mine()) VT.ui.A.tnNext(); } },
  fight: { n: 'Раздел «Бой»', k: 'B', gm: 1, f: () => { if (VT.side.cur === 'fight' && VT.pref.sideOpen) VT.side.toggle(false); else VT.side.open('fight'); } },
});
VT.mapKeys();
