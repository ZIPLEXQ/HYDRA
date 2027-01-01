/* Ловушки, порталы и поверхности (их виды и рисунок — в ground.js): место на карте, который срабатывает, когда в него зашли.
   Запись s.traps[ид] = { id, k: вид, n: имя, x, y, w, h — место в точках карты, on: взведена, seen: видна игрокам, st: уже срабатывала, re: остаётся опасной и после этого,
     who: на кого — 'pc' | 'all', all: достаётся каждому внутри, lv: 0–3 — строка чисел по уровню, ab, dc, half — спасбросок, dmg: [{ dice, type }], cnt: сколько раз брать кубы,
     cond: состояние, left: на сколько раундов, esc: сложность вырваться, rub: остаётся завал, turn: и в начале хода,
     spot: с какой Внимательности заметна, dis: сложность обезвредить (0 — без броска, null — нельзя), to: { x, y } — куда ведёт портал, back: и обратно }
   Урон, спасброски, карточка в ленте и отмена — из боя (fight.js): у такого действия просто нет бьющего. Игроку уходит только то, что он видит (pub). */
'use strict';
Object.assign(VT.I, {
  trap: '<path d="M4.500 15.500a7.500 7.500 0 0 1 15 0M2.500 15.500h19M5 15.500l1.800-3.600 2.400 3.600 2.800-4.600 2.800 4.600 2.400-3.600 1.800 3.600M12 15.500V19M8.500 19.500h7"/>',
  pit: '<path d="M3 7h18l-3.500 12h-11zM3 7l3.500-2.500h11L21 7M8 10.500l1 5.500M16 10.500l-1 5.500"/>', pitsp: '<path d="M3 6h18M3 6l2.500 14h13L21 6M7.500 20l1.500-7 1.500 7M10.800 20l1.500-9 1.500 9M14 20l1.400-7 1.600 7"/>',
  darts: '<path d="M3 6h11M11 3.500 14.500 6 11 8.500M3 4.300v3.400M9.500 12H20M17 9.500l3.500 2.500-3.500 2.500M9.500 10.300v3.400M3 18h11M11 15.500l3.500 2.500-3.500 2.500M3 16.300v3.400"/>',
  rocks: '<path d="M3 20l2-5 4-1.500 3 2.500 3.500-2L20 16l1 4zM6 9.500l2-3 3 .5.500 3-2.500 1.500zM14.500 7l1.500-3 3 1 .5 3-2.500 1.500z"/>',
  netk: '<path d="M4 4h16v10c0 3.500-3.500 6-8 6s-8-2.500-8-6zM4 9h16M4.500 14.500h15M9.300 4v15.500M14.700 4v15.500"/>', needle: '<path d="M20 4 9 15M20 4l-3.500 1L9 12.500M5.500 18.500a2.300 2.300 0 1 0 3-3L9 15M14.500 15.500c1.800 2.200 2.500 3.200 2.500 4.200a2 2 0 0 1-4 0c0-1 .5-2 1.500-4.200z"/>',
  boulder: '<circle cx="13" cy="13" r="7.500"/><path d="M10 8.500l2.500 2-1 3 3 1.500M16.500 9.500l1 2.500M2.500 9h2.500M2 13h2M2.500 17h2.500"/>',
  portal: '<ellipse cx="12" cy="12" rx="6.500" ry="9"/><path d="M12 7c2.500 0 3.500 2.300 3.500 5s-1.500 4.500-3.300 4.500S9.500 15 9.500 12.800 10.600 10 12 10s1.700 1 1.700 2.200"/>',
});
VT.traps = {
  // имя, значок, картинка в ленте, цвет, размер в клетках; числа — открытые правила 2024 года, четыре ступени по уровню героев
  K: {
    pit: { n: 'Яма', b: 'Яма', i: 'pit', im: 'cave', c: '#d8b27a', z: [1, 1], dmg: [['дробящий', '1к6', '3к6', '6к6', '12к6']], cond: 'Сбит с ног', spot: 15, dis: null, re: 1, s: ['creak', 'down'] },
    spikes: { n: 'Яма с кольями', b: 'Колья', i: 'pitsp', im: 'spear', c: '#d8b27a', z: [1, 1], dmg: [['дробящий', '1к6', '3к6', '6к6', '12к6'], ['колющий', '2к8', '3к8', '8к8', '13к8']], cond: 'Сбит с ног', spot: 15, dis: null, re: 1, s: ['creak', 'down'] },
    darts: { n: 'Отравленные дротики', b: 'Дротики', i: 'darts', im: 'crossed-arrows', c: '#8fd06a', z: [1, 1], ab: 'dex', dc: 13, dmg: [['яд', '1к6', '2к6', '4к6', '7к6']], cnt: '1к3', spot: 15, dis: 15, re: 1, s: ['locked', 'miss'] },
    fire: { n: 'Огненная статуя', b: 'Пламя', i: 't-fire', im: 'fire', c: '#ff8a4a', z: [3, 3], ab: 'dex', dc: 15, half: 1, dmg: [['огонь', '2к10', '4к10', '10к10', '18к10']], all: 1, mg: 1, spot: 15, dis: 15, re: 1, s: ['ignite', 'fire'] },
    roof: { n: 'Обвал', b: 'Обвал', i: 'rocks', im: 'mountains', c: '#c8b9a0', z: [2, 2], ab: 'dex', dc: [13, 15, 17, 19], half: 1, dmg: [['дробящий', '2к10', '4к10', '10к10', '18к10']], all: 1, rub: 1, spot: 11, dis: 0, s: ['stone', 'boom'] },
    net: { n: 'Сеть', b: 'Сеть', i: 'netk', im: 'spider', c: '#d9c9a2', z: [2, 2], ab: 'dex', dc: [10, 12, 14, 16], cond: 'Опутан', esc: [10, 12, 14, 16], max: 'L', spot: 11, dis: 0, s: ['miss'] },
    needle: { n: 'Отравленная игла', b: 'Игла', i: 'needle', im: 'chest', c: '#b9e06a', z: [1, 1], ab: 'con', dc: [11, 13, 15, 17], half: 1, dmg: [['яд', '1к10', '2к10', '4к10', '10к10']], cond: 'Отравлен', left: 600, hand: 1, spot: 15, dis: 15, s: ['locked'] },
    stone: { n: 'Катящийся камень', b: 'Камень', i: 'boulder', im: 'earth', c: '#c8b9a0', z: [6, 2], ab: 'dex', dc: 15, dmg: [['дробящий', '2к10', '4к10', '10к10', '18к10']], cond: 'Сбит с ног', all: 1, spot: 15, dis: null, s: ['stone', 'stone'] },
    port: { n: 'Портал', b: 'Портал', i: 'portal', im: 'vortex', c: '#b48cff', z: [1, 1], seen: 1, who: 'all', re: 1, mg: 1, dis: null, s: [] },
    zone: { n: 'Своя поверхность', b: 'Своя', i: 't-drop', im: 'poison', c: '#ff8a4a', z: [2, 2], dmg: [['излучение', '1к10', '2к10', '4к10', '10к10']], turn: 1, s: [] },
  },
  LV: ['1–4', '5–10', '11–16', '17–20'],
  told: new Set(), hot: new Map(), busy: new Map(), fl: [],
  // поверхности лежат под ловушками
  all: (s = VT.s) => Object.values(s?.traps || {}), surf(T) { return !!this.k(T).surf; }, word(T) { return this.surf(T) ? 'поверхность: ' : 'ловушка: '; },
  // стелется просто так: ни урона, ни состояния. Игроку вместо чисел приходит hz
  idle(T) { return this.surf(T) && !T.hz && !T.cond && !(T.dmg || []).some(q => /\d/.test(q.dice || '')); },
   of: id => VT.s?.traps?.[id] || null, k(T) { return this.K[T.k] || this.K.zone; },
  col(T) { return T.k === 'zone' ? DMG[T.dmg?.[0]?.type]?.col || this.K.zone.c : this.k(T).c; },
  // ступень чисел по средней ступени героев за столом
  tier() { const L = Object.values(VT.w?.actors || {}).filter(a => a.kind === 'pc' && a.char).map(a => num(a.char.level) || 1), v = L.length ? L.reduce((a, b) => a + b, 0) / L.length : 1; return v < 5 ? 0 : v < 11 ? 1 : v < 17 ? 2 : 3; },
  at(k, lv) { const K = this.K[k], v = a => Array.isArray(a) ? a[lv] : a; return { lv, dc: v(K.dc) || 0, dmg: (K.dmg || []).map(([type, ...d]) => ({ dice: d[lv], type })), ...(K.esc ? { esc: v(K.esc) } : {}) }; },
  fresh(k, lv) { const K = this.K[k], o = { k, n: K.n, on: true, seen: !!K.seen, st: 0, re: !!K.re, who: K.who || 'pc', all: !!K.all, ab: K.ab || '', half: !!K.half, cond: K.cond || '', spot: K.spot || 0, dis: K.dis ?? null, ...this.at(k, lv) }; for (const q of ['cnt', 'left', 'rub', 'turn', 'end', 'terr', 'glow', 'max']) if (K[q]) o[q] = K[q]; return o; },
  // что уходит игроку: скрытой ловушки у него нет совсем
  pub(T) { if (!T?.seen) return; const o = { seen: true, who: 'all' }; for (const k of ['id', 'k', 'n', 'x', 'y', 'w', 'h', 'on', 'st']) o[k] = T[k]; if (T.dis != null) o.dis = 1; if (this.surf(T)) { for (const k of ['sh', 'm', 'c', 'u', 'terr', 'glow', 'ent']) if (T[k] != null) o[k] = T[k]; if (!this.idle(T)) o.hz = 1; if (T.k === 'zone') o.dmg = [{ type: T.dmg?.[0]?.type || '' }]; } if (T.back && T.to && T.st) { o.to = T.to; o.back = 1; } return o; },

  /* ================= место ================= */
  in(r, x, y) { if (!(x > r.x - 1 && y > r.y - 1 && x < r.x + r.w + 1 && y < r.y + r.h + 1)) return false; if (r.m) return r.m[clamp(Math.floor((y - r.y) / r.u), 0, r.m.length / r.c - 1) * r.c + clamp(Math.floor((x - r.x) / r.u), 0, r.c - 1)] === '1'; return r.sh !== 'o' || ((x - r.x - r.w / 2) * 2 / r.w) ** 2 + ((y - r.y - r.h / 2) * 2 / r.h) ** 2 <= 1.02; },
  hit(G, r, x, y, n) { return G.t === 'none' ? this.in(r, x, y) : VT.rules.cells(G, { x, y, n }).some(c => this.in(r, ...G.center(...c))); },
  cells(G, r) { const out = []; if (G.t === 'none') return out; const [i0, j0] = G.cell(r.x - G.s, r.y - G.s), [i1, j1] = G.cell(r.x + r.w + G.s, r.y + r.h + G.s), e = G.hex ? Math.ceil((r.w + r.h) / G.s / 2) + 2 : 0; if ((i1 - i0) * (j1 - j0) > 6000) return out; for (let i = Math.min(i0, i1) - e; i <= Math.max(i0, i1) + e; i++) for (let j = Math.min(j0, j1) - e; j <= Math.max(j0, j1) + e; j++) if (this.in(r, ...G.center(i, j))) out.push([i, j]); return out; },
  exit: T => ({ x: T.to.x - T.w / 2, y: T.to.y - T.h / 2, w: T.w, h: T.h }),
  inside(s, T) { const G = VT.fight.grid(s); return Object.values(s.tokens).filter(t => !VT.fight.out(t) && this.hit(G, T, t.x, t.y, t.n || 1)).map(t => t.id); },
  // путь по клеткам: [x, y, номер отрезка]
  walk(G, pts, n) {
    const out = []; if (G.t === 'none') { for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k - 1], [c, d] = pts[k], m = clamp(Math.ceil(Math.hypot(c - a, d - b) / (G.s / 4)), 1, 400); for (let q = 1; q <= m; q++) out.push([a + (c - a) * q / m, b + (d - b) * q / m, k]); } return out; }
    let at = G.tokCell(...pts[0], n); for (let k = 1; k < pts.length; k++) { const to = G.tokCell(...pts[k], n), L = G.line(at, to); L.forEach((c, i) => out.push([...(i === L.length - 1 ? pts[k] : G.tokCenter(c, n)), k])); at = to; } return out;
  },
  /* на что наступит фишка t, пройдя по pts. Летящих и тех, кто уже внутри, не трогает → [{ T, back, x, y, k }] */
  cross(s, t, pts) {
    if (t.el > 0 || VT.fight.out(t) || pts.length < 2) return []; const pc = t.side === 'pc' || t.side === 'ally', G = VT.fight.grid(s), n = t.n || 1, L = this.all(s).filter(T => T.on && T.ent !== false && !this.k(T).hand && !this.idle(T) && (T.who === 'all' || pc)).flatMap(T => [{ T, r: T }, ...(T.k === 'port' && T.back && T.to ? [{ T, r: this.exit(T), back: 1 }] : [])]); if (!L.length) return [];
    const was = new Set(L.filter(q => this.hit(G, q.r, ...pts[0], n))), out = []; let be = [...pts[0], 1]; for (const [x, y, k] of this.walk(G, pts, n)) { for (const q of L) { if (!this.hit(G, q.r, x, y, n)) was.delete(q); else if (!was.has(q)) { was.add(q); if (!out.some(z => z.T === q.T)) out.push({ ...q, x, y, k, be }); } } be = [x, y, k]; } return out;
  },
  // игрок дальше ловушки не уйдёт: путь кончается на первой же. Поверхность держит, только если может сбить или опутать. Если герой замечает её сам, останавливается перед ней
  cut(H, pts, t) {
    const i = H.findIndex(h => !this.surf(h.T) || (h.T.cond && !this.spent(h.T.id, t.id, 1))); if (i < 0) return pts; const h = H[i], a = VT.actorOf(t), see = !h.T.seen && h.T.spot > 0 && a?.char && VT.cfg('trapSee') !== 'off' && !this.told.has(h.T.id + '>' + t.id) && (num(calc(a.char).val.pp) || 0) >= h.T.spot, [x, y, k] = see ? h.be : [h.x, h.y, h.k]; H.length = see ? i : i + 1; H.saw = see; return [...pts.slice(0, k), [x, y]];
  },

  /* ================= срабатывание ================= */
  // фишки дошли: L = [{ id, H }]. За столом у ведущего — кнопка, у игрока — как в настройках
  stepped(sid, L, by, ms) {
    L = L.filter(q => q.H.length); if (!L.length) return; const ask = VT.isGm(by) || VT.cfg('traps') === 'ask', F = VT.fight; for (const q of L) this.busy.set(q.id, Date.now() + ms + (ask ? 0 : 400));
    setTimeout(async () => {
      const s = VT.w?.scenes[sid], J = []; if (!s) return; for (const q of L) for (const h of q.H) if (s.tokens[q.id] && s.traps[h.T.id]?.on && !(this.surf(h.T) && this.spent(h.T.id, q.id, ask))) J.push({ id: h.T.id, n: h.T.n, k: h.T.k, tok: q.id, back: h.back }); if (!J.length) return;
      const run = async () => { for (const q of J) { if (ask && this.surf(q)) this.spent(q.id, q.tok); await this.fire(sid, q.id, [q.tok], { back: q.back }); } }; if (!ask) return run(); const nm = q => VT.mob.alias(s.tokens[q.tok]) || 'Фишка';
      this.say(J.length > 1 ? `На пути: ${[...new Set(J.map(q => q.n))].slice(0, 3).join(', ')}` : `${nm(J[0])}: на пути «${J[0].n}»`, J.length > 1 ? 'Сработать всем' : J[0].k === 'port' ? 'Перенести' : 'Сработать', run);
    }, ms);
  },
  // поверхность действует раз за ход. look — только посмотреть
  spent(id, tok, look) { const now = VT.fight.now(), k = id + '>' + tok; if (!now) return false; if (this.hot.get(k) === now) return true; if (!look) this.hot.set(k, now); return false; },
  say(text, label, run) { toast(text, { label, run }); clearTimeout(toast.tm); toast.tm = setTimeout(() => $('#toast').classList.remove('on'), 14000); },
  deed(T) {
    const K = this.k(T), c = T.cond ? [T.cond] : [], n = T.cnt ? Math.max(1, rollDice(T.cnt).total) : 1, D = (T.dmg || []).filter(q => /\d/.test(q.dice || '')).map(q => ({ dice: n > 1 ? VT.deed.add('', q.dice, n) : q.dice, type: q.type || '' }));
    return { ref: 'trap', src: 'trap', name: T.n, hit: null, save: T.ab ? { ab: T.ab, dc: num(T.dc) || 10, half: !!T.half, cond: c, nocov: 1, ...(T.max ? { condMax: T.max } : {}), ...(T.esc ? { escape: T.esc } : {}) } : null, dmg: D, cond: T.ab ? [] : c, more: [], magic: !!K.mg, weapon: false, mat: '', time: 'free', rng: 0, n: 1, note: '', dur: T.left ? { left: T.left, who: 'tgt', end: 'start' } : null, ...(T.esc ? { escape: T.esc } : {}), ...(T.max ? { condMax: T.max } : {}), cnt: n };
  },
  /* toks — кто наступил. Без них (кнопка ведущего) достанется тем, кто внутри, а игле и пустой яме — выбранной или ближайшей фишке героя */
  async fire(sid, id, toks = [], o = {}) {
    const w = VT.w, F = VT.fight; if (!w?.scenes[sid]?.traps[id]) return; await VT.deed.ready(); if (libMon.stub && Object.values(w.scenes[sid].tokens).some(t => VT.actorOf(t)?.m)) await VT.mob.load().catch(() => { });
    const s = VT.w === w && w.scenes[sid], T = s && s.traps[id]; if (!T) return; const K = this.k(T); let tg = toks.filter(i => s.tokens[i]); if (!tg.length) tg = this.inside(s, T); if (T.k === 'port') return this.port(s, T, tg, o.back);
    if (T.all) tg = [...new Set([...toks.filter(i => s.tokens[i]), ...this.inside(s, T)])]; else if (K.surf) { if (!tg.length) return toast(`«${T.n}»: никто не стоит`); } else if (!toks.length) { if (!tg.length) { const G = F.grid(s), p = { x: T.x + T.w / 2, y: T.y + T.h / 2 }, near = Object.values(s.tokens).filter(t => !F.out(t) && VT.rules.toPt(G, t, p.x, p.y) <= 5.5), sel = near.find(t => VT.stage.sel.has(t.id)) || near.find(t => t.side === 'pc'); if (sel) tg = [sel.id]; } tg = tg.slice(0, 1); }
    const x = new VT.Tx(sid), pay = [], P = (path, was, v) => { if (was !== v) { x.put(path, v); pay.push([path, was, v]); } }, p = f => VT.sp(sid, 'traps', id, f), d = this.deed(T); P(p('st'), T.st, 1); P(p('seen'), T.seen, true); if (!T.re) P(p('on'), T.on, false); if (T.rub) for (const c of this.cells(F.grid(s), T)) { const k = c.join(); if (!((s.terr[k] || 1) >= 2)) P(VT.sp(sid, 'terr', k), s.terr[k], 2); }
    const wd = K.surf ? 'Поверхность' : 'Ловушка', sub = d.cnt > 1 ? `${d.cnt} ${VT.plural(d.cnt, 'дротик', 'дротика', 'дротиков')}` : ''; if (K.surf) for (const i of tg.slice(0, 6)) { const t = s.tokens[i], r = (t.n || 1) * s.grid.size; this.flash(sid, { ...T, x: t.x - r / 2, y: t.y - r / 2, w: r, h: r }, [i]); } else this.flash(sid, T, tg);
    if (VT.cfg('auto') === 'off') { x.done(this.word(T) + T.n); VT.chat.from = { name: wd, img: `i:${K.im}:${this.col(T)}` }; try { VT.chat.card({ label: T.n, sub: [d.save && `спасбросок ${VT.deed.ABN[d.save.ab]}, Сл ${d.save.dc}`, T.cond].filter(Boolean).join(', ') }); } finally { VT.chat.from = null; } for (const q of d.dmg) { const z = VT.dice.parse(q.dice); if (z) VT.mob.throw({ name: wd }, T.n + ': урон', z, { note: q.type, col: DMG[q.type]?.col }); await new Promise(ok => setTimeout(ok, F.step(3, Anim.diceT))); } return; }
    const A = { id: uid(), at: Date.now(), sid, tok: '', aid: '', by: VT.me, name: wd, img: `i:${K.im}:${this.col(T)}`, side: 'foe', title: T.n, sub, ds: [d], type: '', dmg: [], rows: [], pay, log: [], st: 'roll', lib: '', pc: false, hid: false, cf: F.now() };
    if (d.dmg.length && tg.length) A.dmg[0] = F.roll(d.dmg, {}); tg.slice(0, 40).forEach((i, n) => { const t = F.view(x, i); A.rows.push({ i: n, id: i, n: t.name || 'Без имени', im: VT.imgOf(t), sd: t.side, k: 0, x: 1, got: [], ...(d.save ? { sv: F.save(x, i, d.save, { magic: d.magic }) } : {}) }); });
    F.acts.set(A.id, A); if (F.acts.size > 80) F.acts.delete(F.acts.keys().next().value); F.commit(x, A, this.word(T) + F.label(A), null); const L = F.throws(A), ms = Math.max(F.time(L, Anim.diceT), VT.motion ? 420 : 0); F.show(L); if (ms) await new Promise(ok => setTimeout(ok, ms)); if (VT.w !== w || F.acts.get(A.id) !== A) return;
    if (w.cfg.auto === 'ask') { A.st = 'ask'; return F.sync(A); } F.apply(A);
  },
  // каждой фишке своё свободное место возле точки → [[id, x, y]]
  land(s, to, toks) {
    const G = VT.fight.grid(s), S = VT.sightOf(s), g = G.s, go = new Set(toks), put = [];
    const free = (x, y, t) => x >= 0 && y >= 0 && x <= s.w && y <= s.h && !S.wall(to.x, to.y, x, y) && ![...Object.values(s.tokens).filter(q => !go.has(q.id) && !VT.fight.out(q)), ...put].some(q => { const r = ((q.n || 1) + (t.n || 1)) * g * .5 - g * .2; return Math.abs(q.x - x) < r && Math.abs(q.y - y) < r; });
    return toks.map(id => { const t = s.tokens[id]; let b = null; for (let r = 0; r < 6 && !b; r++) for (let i = -r; i <= r && !b; i++) for (let j = -r; j <= r && !b; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const q = G.snap(to.x + i * g, to.y + j * g, t.n || 1); if (free(...q, t)) b = q; } b ||= G.snap(to.x, to.y, t.n || 1); put.push({ x: b[0], y: b[1], n: t.n }); return [id, b[0], b[1]]; });
  },
  port(s, T, toks, back) {
    if (!T.to) return toast('У портала нет выхода: укажите, куда он ведёт'); if (!toks.length) return toast('В портале никого нет'); const to = back ? { x: T.x + T.w / 2, y: T.y + T.h / 2 } : T.to, L = this.land(s, to, toks), out = L.flatMap(([id, x, y]) => [[VT.sp(s.id, 'tokens', id, 'x'), x], [VT.sp(s.id, 'tokens', id, 'y'), y]]);
    VT.vfx.hop(s.id, L.map(([id, x, y]) => ({ id, a: [s.tokens[id].x, s.tokens[id].y], b: [x, y] })));
    if (!T.st) out.push([VT.sp(s.id, 'traps', T.id, 'st'), 1]); if (!T.seen) out.push([VT.sp(s.id, 'traps', T.id, 'seen'), true]); if (!T.re) out.push([VT.sp(s.id, 'traps', T.id, 'on'), false]); VT.patch(out, { undo: `${T.n}: ${toks.map(i => s.tokens[i].name).slice(0, 2).join(', ')}`, jump: 1 }); this.flash(s.id, T, toks, to);
  },

  /* ================= заметить и обезвредить ================= */
  name: L => L.map(T => `«${T.n}»`).slice(0, 3).join(', '),
  show(sid, L) { VT.patch(L.map(T => [VT.sp(sid, 'traps', T.id, 'seen'), true]), { undo: 'показать: ' + this.name(L) }); },
  // скрытые ловушки, которые видно с места фишки
  near(s, t, ft) { const G = VT.fight.grid(s), clear = VT.fight.clear(s); return this.all(s).filter(T => T.on && !T.seen && T.spot > 0).filter(T => { const x = clamp(t.x, T.x + 2, T.x + T.w - 2), y = clamp(t.y, T.y + 2, T.y + T.h - 2); return VT.rules.toPt(G, t, x, y) <= ft + .5 && clear(t.x, t.y, x, y); }); },
  found(sid, L, who, by, why) { if (!L.length) return; if (VT.cfg('trapSee') === 'auto') { this.show(sid, L); if (by && by !== VT.me) VT.tell(by, `${who} замечает: ${this.name(L)}`); return toast(`${who} замечает: ${this.name(L)}`); } this.say(`${who} может заметить ${this.name(L)}: ${why}`, 'Показать', () => this.show(sid, L.filter(T => VT.w?.scenes[sid]?.traps[T.id]))); },
  // герой прошёл мимо: пассивная Внимательность, один раз на каждую ловушку
  notice(sid, ids) {
    const s = VT.w?.scenes[sid]; if (!s || VT.cfg('trapSee') === 'off' || !this.all(s).some(T => T.on && !T.seen && T.spot > 0)) return; for (const id of ids) {
      const t = s.tokens[id], a = t && VT.actorOf(t); if (!a?.char || VT.fight.out(t)) continue; const pp = num(calc(a.char).val.pp) || 0, L = this.near(s, t, 30).filter(T => T.spot <= pp && !this.told.has(T.id + '>' + id)); if (!L.length) continue; L.forEach(T => this.told.add(T.id + '>' + id)); this.found(sid, L, a.name, a.owner, `пассивная Внимательность ${pp} против ${Math.max(...L.map(T => T.spot))}`); return;
    }
  },
  // бросок игрока: поиск ловушек и обезвреживание
  rolled(r) {
    const m = /^trap:([\w-]+):([\w-]+)$/.exec(r.re || ''), n = +r.total || 0; if (m) return this.undo(m[1], m[2], n, r.pid); if (r.kind || VT.cfg('trapSee') === 'off' || !/внимательность|анализ/i.test(r.label || '')) return; const sid = VT.net.sceneOf?.(r.pid) || VT.sid, s = VT.w.scenes[sid]; if (!s) return;
    for (const t of Object.values(s.tokens)) { const a = VT.actorOf(t); if (!a?.char || a.owner !== r.pid) continue; const L = this.near(s, t, 60).filter(T => T.spot <= n); if (L.length) return this.found(sid, L, a.name, r.pid, `бросок ${n} против ${Math.max(...L.map(T => T.spot))}`); }
  },
  undo(id, tok, n, pid) {
    const sid = VT.net.sceneOf?.(pid) || VT.sid, s = VT.w.scenes[sid], T = s?.traps[id], t = s?.tokens[tok]; if (!T?.on || !T.seen || T.dis == null || !t || !VT.owns(t, pid)) return; if (VT.rules.toPt(VT.fight.grid(s), t, clamp(t.x, T.x + 2, T.x + T.w - 2), clamp(t.y, T.y + 2, T.y + T.h - 2)) > 5.5) return VT.no(pid, 'Подойдите к ловушке ближе');
    if (n >= T.dis) { VT.patch([[VT.sp(sid, 'traps', id, 'on'), false]], { undo: 'обезврежено: ' + T.n }); VT.tell(pid, `«${T.n}» обезврежена`); return toast(`${t.name} обезвреживает «${T.n}»${T.dis ? `: ${n} против ${T.dis}` : ''}`); }
    VT.tell(pid, 'Не вышло'); if (T.k === 'needle') return this.fire(sid, id, [tok]); this.say(`${t.name}: обезвредить «${T.n}» не вышло, ${n} против ${T.dis}`, 'Сработать', () => this.fire(sid, id, [tok]));
  },
};

/* ================= рисунок ================= */
Object.assign(VT.traps, {
  gm: () => VT.host && VT.stage.viewAs === 'gm',
  // что лежит на полу под фишками: провал, колья, завал, лужа, портал. Закрытую яму выдаёт только метка
  sprites(time = 0) {
    const S = VT.stage, gm = this.gm(), out = [], g = VT.s.grid.size, L = this.all(), put = (k, x, y, w, h, o = {}) => out.push({ t: this.tex(k, w / g, h / g, o.c), x, y, w, h, rot: o.rot || 0, a: o.a ?? 1 });
    for (const T of L) if (this.surf(T) && (gm || T.seen) && S.sx(T.x + T.w) > -40 && S.sy(T.y + T.h) > -40 && S.sx(T.x) < S.W + 40 && S.sy(T.y) < S.H + 40) VT.ground.sprites(VT.tools.list.traps.ghost(T) || T, time, out, (T.on ? 1 : .6) * (T.seen ? 1 : .6));
    for (const T of L) {
      if (this.surf(T) || (!gm && !T.seen)) continue; const X = T.x + T.w / 2, Y = T.y + T.h / 2, a = T.on ? 1 : .4; if (S.sx(T.x + T.w) < -40 || S.sy(T.y + T.h) < -40 || S.sx(T.x) > S.W + 40 || S.sy(T.y) > S.H + 40) { if (T.k !== 'port') continue; }
      if ((T.k === 'pit' || T.k === 'spikes') && T.st) put(T.k, X, Y, T.w, T.h); else if (T.k === 'roof' && T.st) put('roof', X, Y, T.w, T.h);
      else if (T.k === 'stone' && T.st && !this.fl.some(f => f.t === 'stone' && f.x === T.x && f.y === T.y)) { const q = Math.min(T.w, T.h) * .92, L = T.w >= T.h; put('ball', L ? T.x + T.w - q / 2 : X, L ? Y : T.y + T.h - q / 2, q, q); }
      else if (T.k === 'port' && (T.on || gm)) { const q = Math.min(T.w, T.h) * 1.08, rot = time * .5 % 6.2832; put('port', X, Y, q, q, { a, rot }); if (T.back && T.to) put('port', T.to.x, T.to.y, q, q, { a, rot: -rot }); }
    }
    return out;
  },
  spin() { const gm = this.gm(); return this.all().some(T => this.surf(T) ? (gm || T.seen) && VT.ground.live(T) : T.k === 'port' && (T.on ? gm || T.seen : gm)); },
  // цвета лужи по виду урона: дно, середина, блики
  POOL: { огонь: ['#3a0d04', '#d8470f', '#ffb43a'], холод: ['#1c4a63', '#7fc6e8', '#effbff'], электричество: ['#141d3f', '#3f6fd8', '#d5ecff'], звук: ['#2b2340', '#7f6bb8', '#e5d9ff'], кислота: ['#1d3309', '#6fa51f', '#e2ff7a'], яд: ['#16281a', '#3f7a3a', '#a9dd6c'], некротический: ['#120c1c', '#4b2f6d', '#b48cf0'], излучение: ['#5a4310', '#d9ab35', '#fff3c0'], психический: ['#2e1230', '#9a4588', '#ffc2ee'], 'силовое поле': ['#1f1742', '#6a55c8', '#d8ccff'] },
  tex(k, w, h, c = '') {
    const W = Math.max(1, Math.round(w * 2) / 2), H = Math.max(1, Math.round(h * 2) / 2), key = `trap:${k}:${W}:${H}:${c}`, r = VT.stage.gl.tex.get(key); if (r?.t) return r.t; const cv = document.createElement('canvas'), q = Math.min(112, 896 / Math.max(W, H)), A = cv.width = Math.round(W * q), B = cv.height = Math.round(H * q), x = cv.getContext('2d'); let s = 11 + A + B * 3; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, R = (a, b) => a + (b - a) * rnd();
    // неровный край: прямоугольник со сбитыми углами
    const edge = (m, j, n = 9) => { const P = [], side = (x1, y1, x2, y2) => { const N = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) / q * n)); for (let i = 0; i < N; i++) { const t = i / N; P.push([x1 + (x2 - x1) * t + R(-j, j), y1 + (y2 - y1) * t + R(-j, j)]); } }; side(m, m, A - m, m); side(A - m, m, A - m, B - m); side(A - m, B - m, m, B - m); side(m, B - m, m, m); x.beginPath(); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); };
    const rock = (X, Y, z, l = R(.75, 1.15)) => { const n = 7 + Math.floor(rnd() * 3), a0 = R(0, 6), P = Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 6.283, d = z * R(.78, 1.08); return [X + Math.cos(a) * d, Y + Math.sin(a) * d * .86]; }), path = (dx = 0, dy = 0, m = 1) => { x.beginPath(); P.forEach(([a, b], i) => { const u = X + (a - X) * m + dx, v = Y + (b - Y) * m + dy; i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.closePath(); }; path(z * .14, z * .22, 1.06); x.fillStyle = 'rgba(0,0,0,.45)'; x.fill(); path(); const g = x.createLinearGradient(X - z, Y - z, X + z, Y + z), f = v => `rgb(${[132, 122, 106].map(c => Math.round(c * v * l)).join()})`; g.addColorStop(0, f(1.12)); g.addColorStop(.55, f(.8)); g.addColorStop(1, f(.44)); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(20,15,10,.7)'; x.lineWidth = 1.5; x.stroke(); path(-z * .12, -z * .14, .55); x.fillStyle = 'rgba(255,244,220,.13)'; x.fill(); };
    if (k === 'pit' || k === 'spikes') {
      const m = q * .07; edge(m * .5, q * .025); x.fillStyle = '#2c241b'; x.fill(); edge(m, q * .02); x.save(); x.clip(); x.fillStyle = '#0a0705'; x.fillRect(0, 0, A, B);
      // стенки уходят вниз: сверху светлее, дно тонет в темноте
      const d = Math.min(A, B) * .26, wall = (P, a, b, x1, y1, x2, y2) => { const g = x.createLinearGradient(x1, y1, x2, y2); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.beginPath(); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill(); };
      wall([[0, 0], [A, 0], [A - d, d * 1.25], [d, d * 1.25]], '#6b5b47', '#1a130d', 0, 0, 0, d * 1.25); wall([[0, 0], [d, d * 1.25], [d, B - d * .7], [0, B]], '#4c4033', '#130e09', 0, 0, d, 0); wall([[A, 0], [A - d, d * 1.25], [A - d, B - d * .7], [A, B]], '#3a3026', '#0f0b07', A, 0, A - d, 0); wall([[0, B], [d, B - d * .7], [A - d, B - d * .7], [A, B]], '#241c14', '#0b0805', 0, B, 0, B - d * .7);
      x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1.5; for (let i = 1; i < 4; i++) { const t = i / 4; x.strokeRect(d * t, d * 1.25 * t, A - 2 * d * t, B - d * 1.95 * t); } const g = x.createRadialGradient(A / 2, B / 2, 0, A / 2, B / 2, Math.max(A, B) * .42); g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, A, B);
      if (k === 'spikes') { const st = q * .2; for (let Y = d * 1.35 + st * .9; Y < B - d * .55; Y += st) for (let X = d * .9 + (Math.round(Y / st) % 2) * st * .5; X < A - d * .75; X += st) { const a = X + R(-3, 3), b = Y + R(-3, 3), h = q * R(.2, .27), w = q * .034, g = x.createLinearGradient(a - w, 0, a + w, 0); g.addColorStop(0, '#d5cbb8'); g.addColorStop(.5, '#9d927f'); g.addColorStop(1, '#3d362c'); x.fillStyle = g; x.beginPath(); x.moveTo(a - w, b); x.lineTo(a, b - h); x.lineTo(a + w, b); x.closePath(); x.fill(); } }
      x.restore(); edge(m, q * .02); x.strokeStyle = 'rgba(12,8,5,.9)'; x.lineWidth = q * .035; x.stroke(); for (let i = 0; i < (W + H) * 5; i++) { const t = rnd(), e = Math.floor(rnd() * 4), X = e < 2 ? t * A : e === 2 ? R(0, m * 1.6) : A - R(0, m * 1.6), Y = e < 2 ? (e ? B - R(0, m * 1.6) : R(0, m * 1.6)) : t * B; rock(X, Y, q * R(.02, .05)); }
    } else if (k === 'roof') { for (let i = 0; i < W * H * 16; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '34,28,22' : '150,138,118'},${R(.1, .3)})`; x.beginPath(); x.ellipse(R(0, A), R(0, B), q * R(.04, .2), q * R(.03, .14), R(0, 3), 0, 7); x.fill(); } const L = Array.from({ length: Math.round(W * H * 11) }, () => [R(q * .12, A - q * .12), R(q * .12, B - q * .12), q * R(.05, .22)]).sort((a, b) => a[1] - b[1]); for (const p of L) rock(...p); }
    else if (k === 'ball') { const X = A / 2, Y = B / 2, z = A * .43, g = x.createRadialGradient(X - z * .35, Y - z * .4, z * .1, X, Y, z); x.beginPath(); x.ellipse(X + z * .1, Y + z * .15, z, z * .97, 0, 0, 7); x.fillStyle = 'rgba(0,0,0,.45)'; x.fill(); g.addColorStop(0, '#b5a88f'); g.addColorStop(.6, '#766b5a'); g.addColorStop(1, '#332c23'); x.beginPath(); x.arc(X, Y, z, 0, 7); x.fillStyle = g; x.fill(); x.save(); x.clip(); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${rnd() < .6 ? '20,15,10' : '235,222,196'},${R(.06, .18)})`; x.beginPath(); x.ellipse(R(0, A), R(0, B), z * R(.05, .25), z * R(.04, .16), R(0, 3), 0, 7); x.fill(); } x.strokeStyle = 'rgba(16,12,8,.6)'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { let a = X + R(-z, z) * .6, b = Y + R(-z, z) * .6; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 4; j++) x.lineTo(a += R(-.3, .3) * z, b += R(-.1, .35) * z); x.stroke(); } x.restore(); }
    else if (k === 'port') { const X = A / 2, Y = B / 2, z = A * .48; let g = x.createRadialGradient(X, Y, 0, X, Y, z); g.addColorStop(0, 'rgba(10,4,26,.98)'); g.addColorStop(.5, 'rgba(58,30,120,.94)'); g.addColorStop(.8, 'rgba(150,104,255,.8)'); g.addColorStop(.9, 'rgba(214,190,255,.65)'); g.addColorStop(1, 'rgba(150,104,255,0)'); x.fillStyle = g; x.fillRect(0, 0, A, B); x.lineCap = 'round'; for (let a = 0; a < 5; a++) for (let j = 0; j < 46; j++) { const t = j / 46, w = a * 1.2566 + t * 4.4, d = z * (.1 + t * .76); x.beginPath(); x.arc(X, Y, d, w, w + .17); x.strokeStyle = `rgba(226,208,255,${.5 * Math.sin(t * 3.1416)})`; x.lineWidth = q * .05 * (1 - t * .6); x.stroke(); } for (let i = 0; i < 26; i++) { const a = R(0, 6.28), d = z * R(.3, .9); x.fillStyle = `rgba(255,246,255,${R(.3, .9)})`; x.beginPath(); x.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d, q * R(.006, .016), 0, 7); x.fill(); } }
    if (k === 'ball') this.ball = cv; return VT.stage.gl.canvas(key, cv).t;
  },

  /* ---------- метки поверх карты ---------- */
  seen(T) { const S = VT.stage; return this.gm() || (T.seen && (S.ptSeen(T.x + T.w / 2, T.y + T.h / 2) || [[2, 2], [T.w - 2, 2], [2, T.h - 2], [T.w - 2, T.h - 2]].some(([a, b]) => S.ptSeen(T.x + a, T.y + b)))); },
  // игроку метка нужна, пока с ловушкой можно что-то сделать или её не видно на полу
  mark(T) { return this.gm() || (T.on && !this.surf(T) && T.k !== 'port' && !(T.st && /pit|spikes/.test(T.k))); },
  spot(T, q) { const S = VT.stage, i = T.m ? T.m.indexOf('1') : -1; return i >= 0 ? [S.sx(T.x + (i % T.c) * T.u) + q / 2 + 1, S.sy(T.y + Math.floor(i / T.c) * T.u) + q / 2 + 1] : T.sh === 'o' ? [S.sx(T.x + T.w / 2), S.sy(T.y) + q / 2 + 3] : [S.sx(T.x) + q / 2 + 1, S.sy(T.y) + q / 2 + 1]; },
  iconAt(px, py) { const q = VT.s && VT.stage.doorSize(); if (!q || VT.tools.cur !== 'arrow') return null; return this.all().findLast(T => { if (!this.mark(T) || !this.seen(T)) return false; const [X, Y] = this.spot(T, q); return Math.abs(px - X) < q / 2 + 2 && Math.abs(py - Y) < q / 2 + 2; }) || null; },
  hotId: '',
  draw(x) {
    const S = VT.stage, gm = this.gm(), L = this.all(); if (!L.length) return; const q = S.doorSize(), tool = VT.tools.cur === 'traps', G = VT.grid(), M = VT.tools.list.traps; if (q < 9 && !tool) return;
    for (const T0 of L) {
      if (!this.mark(T0) || !this.seen(T0)) continue; const T = tool && M.ghost(T0) || T0, c = T.on ? this.col(T) : '#a39b8c', X = S.sx(T.x), Y = S.sy(T.y), w = T.w * S.cam.z, h = T.h * S.cam.z; if (X + w < 0 || Y + h < 0 || X > S.W || Y > S.H) continue; const on = tool && M.sel === T.id, hot = this.hotId === T.id || on;
      const sf = this.surf(T); if (!sf || tool || hot) { if (sf) VT.ground.outline(x, T); else { x.beginPath(); if (G.hex) for (const k of this.cells(G, T)) G.poly(...k).forEach((p, i) => i ? x.lineTo(S.sx(p[0]), S.sy(p[1])) : x.moveTo(S.sx(p[0]), S.sy(p[1]))); else x.roundRect(X + 1.5, Y + 1.5, w - 3, h - 3, 4); } if (T.on) { x.fillStyle = VT.rgba(c, hot ? .17 : .08); x.fill(); } x.setLineDash(T.seen ? [] : [6, 5]); x.strokeStyle = 'rgba(8,6,5,.6)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = VT.rgba(c, T.on ? .95 : .55); x.lineWidth = hot ? 2.2 : 1.5; x.stroke(); x.setLineDash([]); }
      const [ia, ib] = this.spot(T, q); if (q >= 9 && !VT.hit(S.wx(ia), S.wy(ib))) { const a = ia, b = ib, z = hot ? q * 1.12 : q; x.beginPath(); x.roundRect(a - z / 2, b - z / 2, z, z, z * .26); x.fillStyle = hot ? 'rgba(30,24,18,.95)' : 'rgba(16,12,10,.84)'; x.fill(); x.strokeStyle = VT.rgba(c, hot ? 1 : .6); x.lineWidth = 1.2; x.stroke(); S.icon(x, this.icon(T), a, b, z * .74, c, 1.9); if (!T.on) { x.beginPath(); x.moveTo(a - z * .3, b + z * .3); x.lineTo(a + z * .3, b - z * .3); x.strokeStyle = '#e9e1d0'; x.lineWidth = 1.6; x.stroke(); } }
      if (gm && T.k === 'port' && T.to) this.link(x, T, T.to, hot);
    }
  },
  icon(T) { return T.k === 'zone' ? VT.bar.TYPE[T.dmg?.[0]?.type] || 't-drop' : this.k(T).i; },
  link(x, T, to, hot) { const S = VT.stage, c = this.col(T), a = [S.sx(T.x + T.w / 2), S.sy(T.y + T.h / 2)], b = [S.sx(to.x), S.sy(to.y)]; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.setLineDash([3, 7]); x.strokeStyle = VT.rgba(c, hot ? .9 : .45); x.lineWidth = 2; x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(...b, 9, 0, 7); x.fillStyle = 'rgba(14,11,9,.85)'; x.fill(); x.strokeStyle = c; x.lineWidth = 1.8; x.stroke(); x.beginPath(); x.arc(...b, 3, 0, 7); x.fillStyle = c; x.fill(); },

  /* ---------- вспышка: видят все, у кого это место на экране ---------- */
  MS: { pit: 620, spikes: 620, darts: 620, fire: 1000, roof: 1050, net: 950, needle: 420, stone: 1100, port: 950 },
  flash(sid, T, tg = [], to = null) {
    const o = { k: 'trap', sid, t: T.k, x: T.x, y: T.y, w: T.w, h: T.h, c: this.col(T), tg: tg.slice(0, 12), ...(to ? { to } : {}) }; if (sid === VT.sid) this.boom(o); if (VT.net.on) for (const [pid, sh] of VT.net.sh) if (sh.sid === sid) VT.net.to(pid, o);
  },
  boom(o) {
    const K = this.K[o.t]; if (!K) return; const X = o.x + o.w / 2, Y = o.y + o.h / 2, s = VT.snd; if (s?.ok('hit')) K.s.forEach((id, i) => s.at(id, X, Y, { v: i ? .8 : 1, at: i * .16, key: 'tr' + i })); if (o.to && VT.s) { const my = VT.host ? null : o.tg.map(i => VT.s.tokens[i]).find(t => t && VT.owns(t)); if (my) setTimeout(() => VT.stage.look({ x: o.to.x, y: o.to.y }), VT.motion ? 420 : 0); }
    if (!VT.motion) return; let s0 = 1 + Math.round(o.x + o.y * 7); const r = () => (s0 = s0 * 16807 % 2147483647) / 2147483647; this.fl.push({ ...o, at: performance.now(), ms: this.MS[o.t] || 700, p: Array.from({ length: 46 }, () => [r(), r(), r(), r()]) }); VT.stage.kick();
  },
  anim(x, now) {
    if (!this.fl.length) return false; const S = VT.stage, z = S.cam.z, g = VT.s.grid.size * z; this.fl = this.fl.filter(f => now - f.at < f.ms); x.save();
    for (const f of this.fl) {
      const k = clamp((now - f.at) / f.ms, 0, 1), X = S.sx(f.x), Y = S.sy(f.y), W = f.w * z, H = f.h * z, cx = X + W / 2, cy = Y + H / 2, out = 1 - k, ease = 1 - (1 - k) ** 3, dot = (a, b, r, c, al) => { x.globalAlpha = clamp(al, 0, 1); x.fillStyle = c; x.beginPath(); x.arc(a, b, Math.max(.1, r), 0, 7); x.fill(); };
      const sf = this.K[f.t].surf; if (f.t === 'pit' || f.t === 'spikes' || sf) for (const [a, b, c, d] of f.p) { const w = a * 6.283, l = (.25 + .5 * ease * (.5 + b)); dot(cx + Math.cos(w) * W * l, cy + Math.sin(w) * H * l - (sf ? k * g * .5 * c : 0), g * (.05 + .1 * c) * (.5 + ease), sf ? f.c : d < .5 ? '#8a7a64' : '#c9bba0', out * .6); }
      else if (f.t === 'darts') { x.lineCap = 'round'; f.p.slice(0, 9).forEach(([a, b, c], i) => { const q = clamp(k * 1.7 - i * .06, 0, 1); if (!q || q === 1) return; const y = Y + H * (.15 + .7 * b), x0 = X - g * 2.2, x1 = cx + W * .2 * (c - .5), u = x0 + (x1 - x0) * q; x.globalAlpha = 1; x.strokeStyle = 'rgba(8,6,5,.6)'; x.lineWidth = Math.max(3, g * .06); x.beginPath(); x.moveTo(u - g * .36, y); x.lineTo(u, y); x.stroke(); x.strokeStyle = '#e8dcc0'; x.lineWidth = Math.max(1.4, g * .028); x.stroke(); dot(u, y, g * .035, f.c, 1); }); }
      else if (f.t === 'fire') { x.globalCompositeOperation = 'lighter'; for (const [a, b, c, d] of f.p) { const q = clamp(k * 1.5 - d * .4, 0, 1); if (q <= 0 || q >= 1) continue; const w = a * 6.283, l = Math.sqrt(b) * .56 * (.5 + .6 * q); dot(cx + Math.cos(w) * W * l, cy + Math.sin(w) * H * l - q * g * .6, g * (.18 + .3 * c) * Math.sin(q * 3.14), ['#ff5a14', '#ff8a2a', '#ffc64a'][Math.floor(c * 3)], .55 * (1 - q)); } x.globalCompositeOperation = 'source-over'; }
      else if (f.t === 'roof') for (const [a, b, c, d] of f.p) { const q = clamp(k * 1.9 - d * .8, 0, 1); if (q <= 0) continue; const y = Y + H * b, u = X + W * a, r = g * (.07 + .15 * c); if (q < 1) { dot(u, y, r * .8, '#000', .3 * q); dot(u, y - (1 - q * q) * g * 2.4, r * (1.5 - q * .5), '#6f6555', 1); dot(u - r * .2, y - (1 - q * q) * g * 2.4 - r * .25, r * .6, '#a1947d', .8); } else dot(u, y, r * (1.3 + k), '#a89a82', out * .55); }
      else if (f.t === 'net') { const q = k < .45 ? 1.7 - .7 * (k / .45) : 1, al = k < .6 ? .95 : out / .4 * .95, w = W * .54 * q, h = H * .54 * q; x.globalAlpha = al; for (const [c, l] of [['rgba(8,6,5,.6)', Math.max(3, g * .05)], ['#dccba0', Math.max(1.3, g * .022)]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); for (let i = -4; i <= 4; i++) { const u = i / 4, n = 1 - .1 * Math.abs(u); x.moveTo(cx + w * u, cy - h * n); x.quadraticCurveTo(cx + w * u * .9, cy, cx + w * u, cy + h * n); x.moveTo(cx - w * n, cy + h * u); x.quadraticCurveTo(cx, cy + h * u * .9, cx + w * n, cy + h * u); } x.stroke(); } }
      else if (f.t === 'needle') { x.globalAlpha = out; x.strokeStyle = f.c; x.lineCap = 'round'; x.lineWidth = Math.max(1.5, g * .035); for (let i = 0; i < 6; i++) { const a = i * 1.047 + .5, r = g * (.12 + .3 * ease); x.beginPath(); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx + Math.cos(a) * (r + g * .14 * out), cy + Math.sin(a) * (r + g * .14 * out)); x.stroke(); } }
      else if (f.t === 'stone') { const L = W >= H, r = Math.min(W, H) * .43, u = L ? X + r + (W - 2 * r) * k : cx, v = L ? cy : Y + r + (H - 2 * r) * k, an = k * (L ? W : H) / r; for (const [a, b, c, d] of f.p) if (a < k) dot(L ? X + W * a : cx + (b - .5) * W, L ? cy + (b - .5) * H : Y + H * a, g * (.06 + .12 * c), '#a89a82', clamp(1 - (k - a) * 2.5, 0, .45)); if (!this.ball) this.tex('ball', 1, 1); x.globalAlpha = 1; x.save(); x.translate(u, v); x.rotate(an); const q = r * 2.14; x.drawImage(this.ball, -q / 2, -q / 2, q, q); x.restore(); }
    }
    x.restore(); return this.fl.length > 0;
  },
});
VT.net.P.trap = d => { if (!VT.s || d.sid !== VT.sid || !VT.traps.K[d.t] || ![d.x, d.y, d.w, d.h].every(isFinite)) return; const S = VT.stage, my = (d.tg || []).some(i => VT.s.tokens[i] && VT.owns(VT.s.tokens[i])); if (my || S.ptSeen(d.x + d.w / 2, d.y + d.h / 2)) VT.traps.boom({ ...d, tg: d.tg || [], c: /^#[0-9a-f]{6}$/i.test(d.c) ? d.c : '#d8b27a' }); };

/* ================= инструмент ================= */
VT.tools.list.traps = {
  n: 'Поверхности и ловушки', i: 'surf', k: 'traps', gm: 1, get alt() { return this.br.on(); }, get nohold() { return this.br.on(); }, sel: null, pick: '', d: null, off() { this.sel = null; this.pick = ''; this.d = null; }, lv: () => VT.tools.opt.trapLv ?? VT.traps.tier(),
  // прямоугольник в w × h клеток вокруг точки
  box(x, y, w, h) { const G = VT.grid(), g = G.s; if (G.t === 'sq') return { x: G.ox + Math.round((x - G.ox) / g - w / 2) * g, y: G.oy + Math.round((y - G.oy) / g - h / 2) * g, w: w * g, h: h * g }; const [a, b] = G.snap(x, y, 1); return { x: a - w * g / 2, y: b - h * g / 2, w: w * g, h: h * g }; },
  span(a, b) { const G = VT.grid(), g = G.s; let x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y); if (G.t === 'sq') { x0 = G.ox + Math.floor((x0 - G.ox) / g) * g; y0 = G.oy + Math.floor((y0 - G.oy) / g) * g; x1 = G.ox + Math.ceil((x1 - G.ox) / g) * g; y1 = G.oy + Math.ceil((y1 - G.oy) / g) * g; } return { x: x0, y: y0, w: Math.max(g * .5, x1 - x0), h: Math.max(g * .5, y1 - y0) }; },
  near(p) { const A = VT.traps, L = A.all().filter(T => A.in(T, p.x, p.y)); return L.sort((a, b) => A.surf(a) - A.surf(b) || (b.id === this.sel) - (a.id === this.sel) || a.w * a.h - b.w * b.h)[0] || null; },
  grip(p) { const S = VT.stage, near = (x, y, r) => Math.hypot(S.sx(x) - p.sx, S.sy(y) - p.sy) < r; const T = VT.traps.of(this.sel); if (T && !T.m && near(T.x + T.w, T.y + T.h, 11)) return { T, how: 'size' }; const to = VT.traps.all().find(q => q.k === 'port' && q.to && near(q.to.x, q.to.y, 13)); if (to) return { T: to, how: 'to' }; const q = this.near(p); return q ? { T: q, how: 'move' } : null; },
  // как ловушка выглядит, пока её тащат
  ghost(T) { const d = this.d; return d?.T?.id === T.id && d.to ? { ...T, ...d.to } : null; },
  make(r, o = {}) { const k = VT.tools.opt.trap, T = { id: uid(), ...VT.ground.preset(k, this.lv()), ...r, ...o }; VT.patch([[VT.P('traps', T.id), T]], { undo: VT.traps.word(T) + T.n }); this.sel = T.id; if (k === 'port') { this.pick = T.id; VT.draw('hint'); } return T; },
  down(p) {
    if (this.pick) return; if (this.br.on()) return this.br.down(p); let q = this.grip(p);
    // невыбранная поверхность не мешает: поверх неё можно тянуть новое, щелчок её выберет
    if (q && q.how === 'move' && VT.traps.surf(q.T) && q.T.id !== this.sel) { this.d = { p, on: VT.traps.K[VT.tools.opt.trap].surf ? q.T.id : '' }; return; } this.d = q ? { ...q, p } : { p }; this.sel = q ? q.T.id : null;
  },
  move(p) {
    if (this.br.s) return this.br.move(p); const d = this.d; if (!d) return; d.q = p; const T = d.T, G = VT.grid(), g = G.s; if (T && d.how === 'size') { const r = this.span(T, { x: Math.max(T.x + g * .5, p.x), y: Math.max(T.y + g * .5, p.y) }); d.to = { w: r.w, h: r.h }; }
    else if (T && d.how === 'to') { const [x, y] = p.shift ? [p.x, p.y] : G.snap(p.x, p.y, 1); d.to = { to: { x, y } }; } else if (T) { const b = this.box(T.x + T.w / 2 + p.x - d.p.x, T.y + T.h / 2 + p.y - d.p.y, T.w / g, T.h / g); d.to = { x: b.x, y: b.y }; } VT.stage.kick();
  },
  up(p, still) {
    if (this.br.s) return this.br.up(p); const d = this.d; this.d = null; if (!p) return; if (this.pick) { const T = VT.traps.of(this.pick), [x, y] = p.shift ? [p.x, p.y] : VT.grid().snap(p.x, p.y, 1); this.pick = ''; VT.draw('hint'); if (T) VT.patch([[VT.P('traps', T.id, 'to'), { x, y }]], { undo: 'куда ведёт портал' }); return; } if (!d) return;
    if (d.T) { if (d.to && VT.traps.of(d.T.id)) VT.patch(Object.entries(d.to).map(([k, v]) => [VT.P('traps', d.T.id, k), v]), { undo: 'сдвиг: ' + d.T.n }); return; } if (still && d.on) { this.sel = d.on; return VT.stage.kick(); } this.make(still || !d.q ? this.box(p.x, p.y, ...VT.traps.K[VT.tools.opt.trap].z) : this.span(d.p, p), this.sh());
  },
  sh: () => VT.traps.K[VT.tools.opt.trap].surf && VT.tools.opt.gsh === 'oval' ? { sh: 'o' } : {}, br: null,
  hover(p) { this.h = p; if (this.pick || this.br.on()) VT.stage.kick(); }, wheel(p, e) { if (!e.ctrlKey || !this.br.on()) return false; this.br.size(e.deltaY < 0 ? 1 : -1); return true; }, menu(p) { if (this.pick) { this.pick = ''; VT.draw('hint'); VT.stage.kick(); return true; } const T = this.near(p); if (T) { this.sel = T.id; VT.traps.menu(T.id, p.e.clientX + 16, p.e.clientY - 20); } return true; },
  dbl(p) { const T = this.near(p); if (T && !this.pick && !VT.traps.surf(T)) VT.patch([[VT.P('traps', T.id, 'on'), !T.on]], { undo: 'ловушка: ' + T.n }); },
  key(k) { if ((k === 'BracketLeft' || k === 'BracketRight') && this.br.on()) { this.br.size(k === 'BracketRight' ? 1 : -1); return true; } if ((k === 'Delete' || k === 'Backspace') && this.sel) { const T = VT.traps.of(this.sel); if (T) VT.patch([[VT.P('traps', T.id), undefined]], { undo: 'удаление: ' + T.n }); this.sel = null; return true; } return false; },
  esc() { if (this.br.s) { this.br.s = null; VT.stage.kick(); return true; } if (this.pick || this.sel) { this.pick = ''; this.sel = null; VT.draw('hint'); VT.stage.kick(); return true; } return false; },
  over(x) {
    const S = VT.stage, d = this.d, A = VT.traps, T = A.of(this.sel), box = (r, c) => { if (this.sh().sh) VT.ground.outline(x, { ...r, sh: 'o' }); else { x.beginPath(); x.roundRect(S.sx(r.x) + 1, S.sy(r.y) + 1, r.w * S.cam.z - 2, r.h * S.cam.z - 2, 4); } x.fillStyle = VT.rgba(c, .16); x.fill(); x.strokeStyle = c; x.lineWidth = 2; x.stroke(); };
    if (this.br.on()) return this.br.over(x); if (T && !T.m) { const q = this.ghost(T) || T, X = S.sx(q.x + q.w), Y = S.sy(q.y + q.h); x.beginPath(); x.arc(X, Y, 6, 0, 7); x.fillStyle = '#14100d'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); if (d?.how === 'size' && d.to) S.plate(x, X, Y + 22, `${VT.fmtFt(Math.round(q.w / VT.s.grid.size * 2) / 2)} × ${VT.fmtFt(Math.round(q.h / VT.s.grid.size * 2) / 2)}`, { size: 12, col: A.col(T) }); }
    if (d && !d.T && d.q) { const r = this.span(d.p, d.q); box(r, A.K[VT.tools.opt.trap].c); S.plate(x, S.sx(r.x + r.w / 2), S.sy(r.y) - 16, `${VT.fmtFt(Math.round(r.w / VT.s.grid.size * 2) / 2)} × ${VT.fmtFt(Math.round(r.h / VT.s.grid.size * 2) / 2)}`, { size: 12, icon: A.K[VT.tools.opt.trap].i, col: A.K[VT.tools.opt.trap].c }); }
    const P = A.of(this.pick); if (P && this.h) { const [a, b] = VT.grid().snap(this.h.x, this.h.y, 1); A.link(x, P, { x: a, y: b }, 1); S.plate(x, S.sx(a), S.sy(b) - 24, 'Куда ведёт', { icon: 'portal', size: 12, col: A.K.port.c }); }
  },
};
{ const f = VT.tools.setOpt; VT.tools.setOpt = function (k, v) { return f.call(this, k, k === 'trapLv' ? +v : v); }; }

/* ================= меню ловушки ================= */
// что делает, одной строкой
VT.traps.text = T => { const D = (T.dmg || []).filter(q => q.dice).map(q => `${q.dice} ${DMG[q.type]?.s || q.type || 'урона'}`).join(' + '), one = [T.ab && `${VT.deed.ABS[T.ab]} ${T.dc}`, D && D + (T.cnt ? ` × ${T.cnt}` : ''), T.ab && T.half && D && 'при успехе половина', T.cond && VT.deed.low(T.cond), T.k === 'port' && (T.to || !T.id ? 'переносит к выходу' : 'выход не указан'), T.terr && 'труднопроходимо', VT.traps.K[T.k].hand && 'срабатывает по кнопке или при неудачном обезвреживании'].filter(Boolean).join(', '); return one ? one[0].toUpperCase() + one.slice(1) : VT.traps.surf(T) ? 'Просто лежит, ничего не делает' : 'Срабатывает без урона'; };
// кубы из поля: «2д6» → «2к6», непонятное → null
VT.traps.dice = v => { const q = String(v).trim().replace(/\s+/g, '').replace(/[dкkд]/gi, 'к'); if (!q || /^(\d*к\d+|\d+)([+−-](\d*к\d+|\d+))*$/.test(q)) return q; toast('Запишите кубы вида 2к6 или 4к10+2'); return null; };
VT.traps.menu = function (id, X, Y) {
  const A = this, U = VT.ui, sid = VT.sid, set = (L, undo, grp) => VT.patch(L.map(([k, v]) => [VT.P('traps', id, k), v]), { undo, grp }), of = () => A.of(id); let open = false;
  U.menu(X, Y, () => {
    const T = of(); if (!T) return ''; const K = A.k(T), D = [0, 1].map(i => T.dmg?.[i] || { dice: '', type: '' }), lv = (K.dmg || Array.isArray(K.dc)), port = T.k === 'port', sf = A.surf(T), dr = i => i && !D[0].dice ? '' : `<div class="vrow"><label class="vnm"><span>${i ? 'Ещё урон' : 'Урон'}</span><input class="vf" data-set="dice${i}" value="${esc(D[i].dice)}" placeholder="2к6" maxlength="20"></label>${U.sel('type' + i, types, D[i].type, 'Вид')}</div>`, types = [['', '—'], ...Object.keys(DMG).map(t => [t, t])];
    const more = open ? `<div class="tr-x" data-sc="tr">${port ? '' : `<div class="vrow">${U.sel('ab', [['', 'Нет'], ...Object.entries(VT.deed.ABS)], T.ab, 'Спасбросок')}${T.ab ? U.num('dc', T.dc, 'Сложность') : ''}</div>${sf ? '' : dr(0)}${dr(1)}${T.ab && D[0].dice ? U.sw('half', T.half, 'При успехе половина урона') : ''}${U.sel('cond', [['', 'Нет'], ...CONDITIONS.map(c => [c, c])], T.cond, 'Состояние')}`}
      ${U.sel('who', [['pc', 'Героев'], ['all', 'Всех']], T.who, sf ? 'Действует на' : 'Ловит')}${sf ? U.sw('terr', !!T.terr, 'Труднопроходимо') + U.sw('glow', !!T.glow, 'Светится') : port ? U.sw('back', !!T.back, 'Ведёт и обратно') : U.sw('all', T.all, 'Достаётся всем внутри')}${sf || K.hand ? '' : U.sw('re', T.re, 'Срабатывает снова')}<div class="vrow">${U.num('spot', T.spot || null, 'Заметить, Сл', '', { ph: 'нельзя' })}${sf ? '' : U.num('dis', T.dis, 'Обезвредить, Сл', '', { ph: 'нельзя' })}</div></div>` : '';
    return `<div class="vm-p tr-m"><h5>${VT.i(A.icon(T))}<input class="vf" data-set="n" value="${esc(T.n)}" maxlength="60" aria-label="Название"></h5><p class="vhint">${esc(A.text(T))}</p>${sf ? dr(0) : ''}${sf && !A.idle(T) ? `<h6>Когда действует</h6><div class="gr-w">${[['ent', 'Вошёл', T.ent !== false], ['turn', 'Начало хода', !!T.turn], ['end', 'Конец хода', !!T.end]].map(([k, n, on]) => `<button class="vb sm${on ? ' on' : ''}" data-a="when" data-v="${k}">${n}</button>`).join('')}</div>` : ''}${U.sw('on', T.on, sf ? 'Действует' : 'Взведена')}${U.sw('seen', T.seen, 'Видна игрокам')}${lv ? '<h6>Уровень героев</h6>' + U.seg('lv', A.LV.map((n, i) => [i, n]), T.lv ?? '') : ''}${port ? `<button class="vb sm" data-a="to">${VT.i('portal')}${T.to ? 'Сменить выход' : 'Указать выход'}</button>` : ''}<button class="vm-i tr-o${open ? ' on' : ''}" data-a="more">${VT.i('gear')}<span>Настроить</span>${VT.i('down')}</button>${more}<div class="vrow tr-b"><button class="vb sm pri" data-a="go"${sf && A.idle(T) ? ' disabled' : ''}>${port ? 'Перенести' : sf ? 'Задеть всех внутри' : 'Сработать'}</button><button class="vi" data-a="dup" data-tip="Копия" aria-label="Копия">${VT.i('copy')}</button><button class="vi" data-a="del" data-tip="Удалить" aria-label="Удалить">${VT.i('trash')}</button></div></div>`;
  }, {
    more() { open = !open; U.menuEl?._ctl.draw(); return 'keep'; }, when(b) { const T = of(), k = b.dataset.v; set([[k, k === 'ent' ? T.ent === false ? undefined : false : T[k] ? undefined : 1]], 'настройка: ' + T.n); U.menuEl?._ctl.draw(); return 'keep'; }, go: () => { A.fire(sid, id, [], {}); }, del: () => VT.patch([[VT.P('traps', id), undefined]], { undo: 'удаление: ' + of().n }), to: () => { VT.tools.set('traps'); VT.tools.list.traps.pick = id; VT.tools.list.traps.sel = id; VT.draw('hint'); },
    dup: () => { const T = { ...VT.clone(of()), id: uid(), st: 0 }; T.x += T.w; VT.patch([[VT.P('traps', T.id), T]], { undo: 'копия: ' + T.n }); },
  }, { w: 286, set(k, v, live) {
    const T = of(); if (!T) return; const g = 'tr' + id + k, m = /^(dice|type)([01])$/.exec(k), L = [];
    if (m) { const D = [0, 1].map(i => ({ dice: '', type: '', ...T.dmg?.[i] })); const q = m[1] === 'dice' ? A.dice(v) : v; if (q == null) return this.draw(); D[m[2]][m[1]] = q; L.push(['dmg', D.filter((z, i) => z.dice || (i === 0 && D[1].dice))]); }
    else if (k === 'lv') L.push(...Object.entries(A.at(T.k, +v))); else if (k === 'on') { L.push(['on', v]); if (v && T.st) L.push(['st', 0]); } else if (k === 'dc') L.push(['dc', clamp(Math.round(v) || 10, 1, 40)]); else if (k === 'spot') L.push(['spot', clamp(Math.round(v) || 0, 0, 40)]); else if (k === 'dis') L.push(['dis', v == null ? null : clamp(Math.round(v) || 0, 0, 40)]); else if (k === 'n') L.push(['n', String(v).trim() || A.k(T).n]); else if (k === 'ab') L.push(['ab', v], ...(v && !T.dc ? [['dc', 13]] : [])); else if (k === 'cond') L.push(['cond', v], ...(v !== T.cond ? [['left', undefined], ['esc', undefined], ['max', undefined]] : [])); else L.push([k, v]);
    set(L, 'настройка: ' + T.n, g); if (!live) this.draw();
  } });
};
VT.traps.open = function (T, X, Y) { VT.host ? this.menu(T.id, X, Y) : this.touch(T, X, Y); };
// игрок щёлкнул по метке: попробовать обезвредить
VT.traps.touch = function (T, X, Y) {
  const G = VT.grid(), t = VT.selTok(), me = t && VT.owns(t) ? t : VT.myToks()[0], far = !me || VT.rules.toPt(G, me, clamp(me.x, T.x + 2, T.x + T.w - 2), clamp(me.y, T.y + 2, T.y + T.h - 2)) > 5.5, c = VT.hero.c, no = T.dis == null ? 'Её можно только обойти' : far ? 'Подойдите вплотную' : !c ? 'Проверку сделает ведущий' : '';
  VT.ui.menu(X, Y, () => `${VT.ui.items([T.n, ['needle', 'Обезвредить', 'go', { dis: !!no, sub: no || `Ловкость рук ${sg(num(rollVal(App.R, 'sk_sleight')) || 0)}` }]])}`, { go: () => { const C = VT.chat; C.re = `trap:${T.id}:${me.id}`; try { ACTS.chk({ dataset: { k: 'sk_sleight', n: 'Обезвредить: ' + T.n } }); } finally { C.re = ''; } } }, { w: 236 });
};

/* ================= связи ================= */
VT.keys.traps = { n: 'Поверхности и ловушки', k: 'J', gm: 1, f: () => VT.tools.set('traps') }; VT.mapKeys();
VT.sub('log', o => { if (VT.on && VT.host && VT.w && o.t === 'roll' && o.r && o.r.pid !== VT.me) VT.traps.rolled(o.r); });
// чей-то ход начался или кончился на поверхности. Задела ли она уже на этом ходу, смотрим сразу: через миг ход будет чужой
VT.traps.tick = function (x, t, f) { const A = this, s = x.s, G = VT.fight.grid(s), ask = VT.cfg('traps') === 'ask'; if (VT.fight.out(t) || t.el > 0) return; for (const T of A.all(s)) if (T.on && T[f] && !A.idle(T) && (T.who === 'all' || t.side === 'pc' || t.side === 'ally') && A.hit(G, T, t.x, t.y, t.n || 1)) { if (f === 'end' && A.spent(T.id, t.id, ask)) continue; setTimeout(() => { if (!VT.w?.scenes[s.id]?.traps[T.id]?.on || (f === 'turn' && A.spent(T.id, t.id, ask))) return; const go = () => { if (f === 'turn') A.spent(T.id, t.id); A.fire(s.id, T.id, [t.id]); }; ask ? A.say(`${VT.mob.alias(t)} ${f === 'turn' ? 'начинает' : 'заканчивает'} ход: «${T.n}»`, 'Сработать', go) : A.fire(s.id, T.id, [t.id]); }, 60); } };
VT.turn.start.push((x, t) => VT.traps.tick(x, t, 'turn')); VT.turn.end.push((x, t) => VT.traps.tick(x, t, 'end'));
VT.sub('world', () => { const A = VT.traps; A.told.clear(); A.hot.clear(); A.busy.clear(); A.fl = []; });
