/* Прицел: кого бьём, куда ложится область и «точно бить?». Работает у того, кто бьёт; считает и записывает ведущий (fight.js).
     A = { t: ид фишки, ref, d: запись deed.js, d1: первый удар мультиатаки, o: выбор { lvl, free, type, force, adv, sneak, ask: спросить в любом случае, plain: годится и то, где считать нечего }, kind: 'one' | 'split' | 'many' | 'area' | 'self',
           n: сколько целей, tg: [ид], rows: [{ ref, id, man }] — удары мультиатаки или лучи, у каждого своя цель, at: какую строку выбираем, edit: ждём кнопку «Ударить», cand: [{ id, L, no }] — в кого можно целиться, p: { x, y, dir } — область, zone: [ид в области], own: Map — кого включили и исключили руками, slots, ask: открыт вопрос }
   Цель выбирает тот, кто бьёт: щелчком по карте или по списку в окне над панелью. Заранее стоит только отмеченная на карте (X), а если включено в настройках, то прошлая или единственная рядом; вопрос перед ударом тогда будет всегда. */
'use strict';
VT.aim = {
  A: null, last: new Map(), prev: 'arrow',
  kind: d => d.area && !d.multi ? 'area' : d.self ? 'self' : d.multi || d.any || d.rays > 1 ? 'split' : d.n > 1 ? 'many' : 'one',
  // помощь, а не удар: такие действия целятся в своих
  help: d => !!(d.heal || d.tmp) || (!d.std && !d.hit && !d.save && !d.dmg.length && !d.cond.length && !d.multi && !d.any),
  counts: d => VT.deed.acts(d) || !!VT.fxs.tpl(d),
  // действие по ссылке. plain — и то, где считать нечего: тогда оно только объявляется и тратит своё
  get(t, ref, { c, R, lvl, plain } = {}) { const d = VT.deed.of(t, ref, { c, R, lvl, any: plain }); if (d && plain && !this.counts(d)) { d.plain = 1; d.self = true; d.area = null; } return d; },
  // фишка открытого героя на этой сцене
  tok() { const id = VT.hero.id, L = Object.values(VT.s?.tokens || {}).filter(t => id && t.actor === id && VT.owns(t)); return L.find(t => VT.stage.sel.has(t.id)) || L.find(t => VT.turn.on(t)) || L[0] || null; },

  /* ---------- с какой кнопки пришли ---------- */
  // кнопка листа → { t, ref } или null, если считать нечего и лист справится сам
  read(b) {
    if (!VT.on || !VT.s || !window.MobParse || !VT.hero.c || App.cur !== VT.hero.c) return null; const k = b.dataset.act, v = b.dataset.v, P = { atk: 'atk:', spell: 'sp:', feat: 'ft:', item: 'it:' };
    const ref = k === 'roll-hit' ? 'atk:' + v : k === 'cast' ? 'sp:' + v : k === 'feat-roll' ? 'ft:' + v : k === 'drink' ? 'it:' + v : k === 'do' && P[b.dataset.k] ? P[b.dataset.k] + b.dataset.id : ''; if (!ref) return null; const t = this.tok(), d = t && VT.deed.of(t, ref, { c: VT.hero.c, R: App.R }); return d && this.counts(d) && (VT.cfg('auto') !== 'off' || VT.fxs.lit(d)) ? { t, ref } : null;
  },
  sheet(b) { const q = this.read(b); if (!q) return false; const e = CHK_EV || {}; closePop(); return this.start(q.t, q.ref, b.dataset.act === 'roll-hit' ? { adv: e.shiftKey ? 'adv' : e.ctrlKey || e.altKey ? 'dis' : '' } : {}); },

  /* ---------- начало ---------- */
  start(t, ref, o = {}) {
    if (!VT.on || !VT.s || !t) return false; const live = VT.hero.c; if (live) VT.hero.push(); const c = VT.deed.hero(t), R = c ? (c === live ? App.R : calc(c)) : null; let d = this.get(t, ref, { c, R, ...o }); if (!d || !(d.plain || this.counts(d)) || (VT.cfg('auto') === 'off' && !VT.fxs.lit(d))) return false;
    o = { ...o }; if (!o.more) { const q = { ...o }, L = VT.limits(VT.fight.costs(new VT.Tx(VT.sid), t, d, q)); if (L.length && !o.sure) { if (!L.some(z => VT.mode(z[0]) === 'stop') && VT.hero.shown) VT.hero.close(); const a = VT.s.tokens[t.id]; if (a) this.near(a); VT.may(L, { name: d.name, at: a }).then(ok => { if (ok && VT.s?.tokens[t.id]) this.start(VT.s.tokens[t.id], ref, { ...o, sure: 1 }); }); return true; } Object.assign(o, q); }
    const s = d.src === 'spell' && d.l0 ? byId(c.spells, d.id) : null; if (o.lvl && o.lvl !== d.lvl) d = this.get(t, ref, { c, R, ...o }); if (o.only) d = VT.deed.strip({ ...d, hand: '' });
    const a = VT.s.tokens[t.id], P = d.multi || d.any ? o.parts || VT.deed.parts(a, d, 5) : null, d1 = (P && VT.deed.of(a, P[0], {})) || d, A = { t: t.id, ref, d, d1, o, c, R, s, slots: s ? VT.deed.slots(c, R, s) : [], tg: [], own: new Map(), p: null, zone: [], kind: this.kind(d), n: o.left || d.rays || P?.length || d.n || 1, cand: [], at: null };
    if (A.kind === 'split') { A.multi = !!P; A.rows = this.lines(A, P); A.edit = P ? VT.pref.multi === 'pick' || !!d.any?.loose || !P.length : this.asks(); }
    $('#dice-tray')?.classList.remove('on'); VT.die.hide(); if (VT.hero.shown) VT.hero.close(); VT.ui.closeMenu(); this.prev = VT.tools.cur === 'aim' ? this.prev : VT.tools.cur; VT.tools.set('aim'); this.A = A; this.scan(); VT.ui.now('aim'); if (VT.stage.viewAs === 'gm' || !VT.host) this.near(a);
    if (o.ask) A.must = 1; if (A.kind === 'self') { A.tg = [a.id]; this.ready(); } else if (A.kind === 'area') { A.aura = d.area.shape === 'emanation' || (d.area.self && /sphere|cylinder/.test(d.area.shape)); if (A.aura) { A.p = { x: a.x, y: a.y, dir: 0 }; this.spread(); A.must = 1; this.ready(); } else if (VT.tools.mv) this.hover(VT.tools.mv); }
    else if (!o.more) { const L = this.guess(A, a); if (L.length) { A.must = 1; if (A.rows) { A.rows.forEach((r, i) => { r.id = L[i] || L.at(-1); }); this.sum(); if (!A.edit) this.ready(); } else { A.tg = L; this.ready(); } } }
    VT.draw('aim', 'hint', 'bar', 'ask'); VT.stage.kick(); return true;
  },
  // остались удары, а цель упала: дальше по другой
  more(o) { const t = o.sid === VT.sid && VT.s?.tokens[o.tok]; if (t) this.start(t, o.ref, { more: o.id, left: o.n, parts: o.parts, only: o.only }); },
  // своя фишка должна быть на экране
  near(a, now) { const S = VT.stage, X = S.sx(a.x), Y = S.sy(a.y), f = S.free(); if (X < f.l || X > S.W - f.r || Y < f.t || Y > S.H - f.b) S.look({ x: a.x, y: a.y }, now); },
  // видна ли фишка тому, кто целится
  seen: id => { const r = VT.stage.rt.get(id); return !!r && r.va >= .5; },
  fit(A, q) { const a = VT.s.tokens[A.t], F = VT.fight; if (!q || !this.seen(q.id) || (A.o.only && !A.o.only.includes(q.id))) return false; const same = q.id === a.id, foe = F.foes(a, q); return this.help(A.d) ? !foe && (!F.out(q) || !!A.d.heal) : !same && !F.out(q) && (foe || a.side === 'neutral' || q.side === 'neutral'); },
  guess(A, a) {
    const s = VT.s, ok = id => this.fit(A, s.tokens[id]) && !this.stop(this.look(id, A)); if (A.d.src === 'item' && !Object.values(s.tokens).some(q => q.id !== a.id && ok(q.id) && VT.rules.dist(VT.grid(), a, q) <= 5.5)) return [a.id];   // рядом никого: зелье себе
    const E = [...VT.stage.targets].filter(ok), one = A.kind === 'one', h = A.d1.hit; if (one ? E.length === 1 : E.length && E.length <= A.n) return E; if (E.length || A.kind === 'many' || this.help(A.d)) return [];
    if (!VT.pref.aimPre) return []; const m = this.last.get(a.id); if (m && ok(m)) return [m]; if ( (h ? h.kind === 'ranged' : A.d1.rng !== 5)) return []; const lim = h ? h.reach : 5, N = Object.values(s.tokens).filter(q => VT.fight.foes(a, q) && ok(q.id) && VT.rules.dist(VT.grid(), a, q) <= lim + .5); return N.length === 1 ? [N[0].id] : [];
  },

  /* ---------- расчёт под курсором ---------- */
  look(id, A = this.A, d = A.d1) { const a = VT.s.tokens[A.t], q = VT.s.tokens[id]; return a && q ? VT.fight.look(VT.s, a, q, d, { old: A.c?.edition === '2014' }) : null; },
  // почему не достать. stop — то же, но когда это запрет, а не вопрос
  bad: L => !L || VT.mode('reach') === 'off' ? '' : L.out ? `Не достать: до цели ${VT.fmtFt(L.ds)} фт, удар бьёт на ${VT.fmtFt(L.lim)}` : L.cov === 9 ? 'Цель целиком за укрытием' : '',
  stop(L) { return VT.mode('reach') === 'stop' ? this.bad(L) : ''; },
  // что мешает выбранному: [причины]
  reasons() { const A = this.A, L = A.kind === 'area' ? [VT.mode('reach') === 'off' ? '' : A.bad] : A.kind === 'self' ? [] : A.rows?.some(r => r.id) ? A.rows.map(r => r.id ? this.bad(this.look(r.id, A, this.dOf(r))) : '') : A.tg.map(id => this.bad(this.look(id))); return [...new Set(L.filter(Boolean))]; },
  // в кого можно целиться: сначала те, до кого достаёт хоть один удар
  scan() {
    const A = this.A, s = VT.s, a = A && s?.tokens[A.t]; if (!a) return; if (A.kind === 'area' || A.kind === 'self') { A.cand = []; return; } const N = A.rows && A.multi ? [...new Map(A.rows.map(r => [r.ref, this.dOf(r)])).values()].filter(Boolean) : [A.d1]; if (!N.length) N.push(A.d1);
    A.cand = Object.values(s.tokens).filter(q => this.fit(A, q)).map(q => { const L = N.map(d => [this.look(q.id, A, d), d]), ok = L.find(z => !this.bad(z[0])) || L[0]; return { id: q.id, L: ok[0], d: ok[1], no: this.bad(ok[0]) }; }).sort((x, y) => !!x.no - !!y.no || x.L.ds - y.L.ds).slice(0, 40);
  },

  /* ---------- удары мультиатаки и лучи ---------- */
  dOf(r) { const A = this.A, a = VT.s.tokens[A.t]; if (!A.multi) return A.d1; A.dm ||= new Map(); let d = A.dm.get(r.ref); if (!d) A.dm.set(r.ref, d = VT.deed.of(a, r.ref, {})); return d || A.d1; },
  lines: (A, P) => Array.from({ length: P ? P.length : A.n }, (_, i) => ({ ref: P ? P[i] : A.ref, id: '', man: 0 })),
  // чем ещё можно ударить: действия моба, кроме областей и самой мультиатаки
  kinds(a) { return VT.bar.deeds(a).filter(q => q.at[0] === 'a' && q.e.kind === 'action' && !q.e.cast && !q.d.multi && !q.d.any && !q.d.area && !q.d.self && !q.d.opts && VT.deed.acts(q.d)); },
  sum() { const A = this.A; A.tg = A.rows.map(r => r.id).filter(Boolean); if (A.multi && A.rows.length) { A.n = A.rows.length; A.d1 = this.dOf(A.rows[A.at ?? 0] || A.rows[0]); } this.scan(); this.step(); },
  full() { const R = this.A?.rows; return !!R?.length && R.every(r => r.id); },
  // щелчок по цели: в выбранную строку, в пустые, а если пустых нет — во все. С Shift — по одному
  give(id, one) {
    const A = this.A, L = A.rows, a = VT.s.tokens[A.t], E = L.filter(r => !r.id); let to = E.length ? E : L; if (A.at != null && L[A.at]) { to = [L[A.at]]; A.at = null; } else if (one) { if (E.length) to = [E[0]]; else { A.cy = ((A.cy ?? -1) + 1) % L.length; to = [L[A.cy]]; } }
    for (const r of to) { r.id = id; if (A.d.any && !r.man) { const q = VT.deed.parts(a, A.d, VT.rules.dist(VT.grid(), a, VT.s.tokens[id]))[0]; if (q) r.ref = q; } } this.sum();
  },
  strike() { const A = this.A; if (!A || A.ask) return; if (!A.rows.length) return toast('Добавьте хотя бы один удар'); if (!this.full()) return toast('Выберите цель для каждого удара'); A.o.sure = 1; this.fire(); },
  why(L, A = this.A, d = A.d1) { const W = [...L.why, ...(d.hit?.why || [])]; if (A.o.adv || A.mod) W.push([A.mod || A.o.adv, 'решение за столом']); return W; },
  adv(L, A = this.A, d = A.d1) { return A.o.force ? (A.o.force === 'none' ? '' : A.o.force) : VT.rules.mix(this.why(L, A, d).map(q => q[0])); },
  // шанс попасть: ведущему всегда, игроку — если КД не скрыт
  chance(id, L, d = this.A.d1) { const A = this.A, q = VT.s.tokens[id], h = d.hit, ac = VT.host ? VT.fight.ac(new VT.Tx(VT.sid), id) : q?.ac; if (!h || ac == null) return null; const P = clamp((21 - (ac + (L.cov || 0) - h.mod - VT.rules.avg(h.dice))) / 20, .05, .95), v = this.adv(L, A, d); return { ac, p: Math.round((v === 'adv' ? 1 - (1 - P) ** 2 : v === 'dis' ? P * P : P) * 100) }; },
  // кого накрыло: помощь ищет своих, «на выбор» — чужих, прочее задевает всех
  spread() {
    const A = this.A, a = VT.s.tokens[A.t], F = VT.fight; A.zone = F.zone(VT.s, a, A.d, A.p).filter(this.seen); const help = this.help(A.d) || VT.fxs.tpl(A.d)?.good; A.tg = A.zone.filter(id => A.own.has(id) ? A.own.get(id) : help ? !F.foes(a, VT.s.tokens[id]) : A.d.pick ? !F.same(a, VT.s.tokens[id]) : true); if (VT.fxs.bare(A.d)) A.tg = A.zone = []; if (A.d.heal) A.tg = A.tg.slice(0, Math.max(1, A.d.n));
    const Z = F.shape(VT.s, a, A.d.area, A.p), G = VT.grid(); A.Z = Z; A.cells = []; if (!Z || G.t === 'none' || Z.k === 'aura') return; const clear = F.clear(VT.s), R = Math.max(Z.r || 0, Z.len || 0, (Z.h || 0) * 1.5) + G.s, [i0, j0] = G.cell(Z.x - R, Z.y - R), [i1, j1] = G.cell(Z.x + R, Z.y + R); if ((i1 - i0) * (j1 - j0) > 4000) return;
    for (let i = i0 - 1; i <= i1 + 1; i++) for (let j = j0 - 1; j <= j1 + 1; j++) { const [x, y] = G.center(i, j); if (x > 0 && y > 0 && x < VT.s.w && y < VT.s.h && Z.in(x, y) && clear(Z.x, Z.y, x, y)) A.cells.push([i, j]); }
  },
  place(p) {
    const A = this.A, a = VT.s.tokens[A.t], ar = A.d.area, G = VT.grid(); if (ar.self) { let g = Math.atan2(p.y - a.y, p.x - a.x); if (p.shift) g = Math.round(g / (Math.PI / 4)) * Math.PI / 4; A.p = { x: a.x, y: a.y, dir: Math.round(g * 200) / 200 }; A.bad = ''; }
    else { const [x, y] = p.shift ? [p.x, p.y] : G.snapPt(p.x, p.y, 2), ds = VT.rules.toPt(G, a, x, y); A.p = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }; A.ds = ds; A.bad = ds > A.d.rng + .5 && A.d.rng !== Infinity ? `Точка дальше ${VT.fmtFt(A.d.rng)} фт` : !VT.fight.clear(VT.s)(a.x, a.y, x, y) ? 'Точка за стеной' : ''; }
    const k = Object.values(A.p).join(); if (k !== A.pk) { A.pk = k; this.spread(); }
  },
  hover(p) {
    const A = this.A, S = VT.stage; if (!A || A.ask || !VT.s.tokens[A.t]) return; A.mod = p.alt ? 'adv' : p.ctrl ? 'dis' : ''; A.m = [p.x, p.y]; if (A.kind === 'area') { if (!A.aura) this.place(p); return S.kick(); }
    const q = VT.hit(p.x, p.y), id = q && (q.id !== A.t || this.help(A.d) || VT.fxs.lone(A.d)) ? q.id : ''; if (id !== A.hot) { A.hot = id; A.L = id ? this.look(id) : null; } S.hover = id || null; S.kick();
  },
  click(p) {
    const A = this.A; if (!A || A.ask) return; A.hot = null; this.hover(p); if (A.mod) A.o.adv = A.mod; if (A.kind === 'area') { if (A.bad && VT.mode('reach') === 'stop') return toast(A.bad); return this.ready(p); }
    this.take(A.hot, p); },
  take(id, p) {
    const A = this.A; if (!A || A.ask || !id) return; const no = A.edit && A.multi ? '' : this.stop(this.look(id)); if (no) return toast(no); if (A.kind === 'one') A.tg = [id]; else if (A.rows) { this.give(id, p?.shift); if (A.edit || !this.full()) return; } else { const i = A.tg.indexOf(id); i < 0 ? A.tg.push(id) : A.tg.splice(i, 1); if (A.tg.length < A.n) return this.step(); } this.ready(p);
  },
  step() { VT.draw('aim', 'hint'); VT.stage.kick(); },
  done() { const A = this.A; if (!A || A.ask) return; if (A.rows && A.edit) return this.strike(); if (A.kind === 'area' ? A.p : A.tg.length) this.ready(); },

  /* ---------- вопрос перед ударом ---------- */
  asks: () => !!(VT.host ? VT.pref.gmAsk : VT.pref.confirm),
  // спрашиваем, если так настроено или есть из чего выбирать
  async ready(p) {
    const A = this.A; if (this.asks() || A.must || A.slots.length > 1 || A.d.dmg.some(q => q.or)) return this.ask(p); const L = this.reasons(); if (!L.length) return this.fire();
    A.ask = 1; VT.draw('aim', 'hint'); const ok = await VT.may(L.map(t => ['reach', t]), { name: A.d.name, at: VT.s.tokens[A.tg.at(-1)] || A.p, ok: 'Всё равно' }); if (this.A !== A) return; A.ask = 0; if (ok) { A.o.sure = 1; return this.fire(); } A.tg = []; A.rows?.forEach(r => { r.id = ''; }); this.step();
  },
  ask(p) {
    const A = this.A, S = VT.stage, r = S.cv.getBoundingClientRect(), q = A.kind !== 'area' && VT.s.tokens[A.tg.at(-1)], a = VT.s.tokens[A.t], c = q || (A.kind === 'area' && !A.d.area.self && A.p ? { ...A.p, n: 0 } : a), box = this.box(A, c, r), e = this.box({}, a, r), more = { l: Math.min(box.l, e.l), r: Math.max(box.r, e.r), t: Math.min(box.t, e.t), b: Math.max(box.b, e.b) }, f = S.free(), free = { l: r.left + f.l, r: r.left + S.W - f.r, t: r.top + f.t, b: r.top + S.H - f.b }; A.ask = 1; if (A.sneak === undefined) A.sneak = null;
    VT.ui.menu(0, 0, () => this.form(), {
      go: () => { A.ask = 0; A.o.sure = 1; this.fire(); }, no: () => { A.ask = 0; this.off(); }, other: () => { A.ask = 0; A.tg = []; A.rows?.forEach(r => { r.id = ''; }); A.must = 0; VT.ui.closeMenu(); this.step(); return 'keep'; },
      tgl: b => { const id = b.dataset.v; A.own.set(id, !A.tg.includes(id)); this.spread(); S.kick(); VT.ui.menuEl?._ctl.draw(); return 'keep'; },
    }, { cls: 'aim-m', w: 268, box, more, free, close: () => { if (this.A === A && A.ask) { A.ask = 0; this.off(); } }, set(k, v) { VT.aim.set(k, v); this.draw(); } }); VT.draw('aim', 'hint'); S.kick();
  },
  // что окошко не должно закрывать: цель или фигура области на экране
  box(A, c, r) {
    const S = VT.stage, z = S.cam.z, Z = A.kind === 'area' && A.Z, P = []; if (Z?.r || Z?.h) { const q = Z.r || Z.h; P.push([Z.x - q, Z.y - q], [Z.x + q, Z.y + q]); } else if (Z) { const a = VT.s.tokens[A.t], e = S.size(a) / 2; P.push([a.x - e, a.y - e], [a.x + e, a.y + e]); const n = Math.cos(Z.dir), m = Math.sin(Z.dir), w = Z.k === 'cone' ? Z.len / 2 : Z.w; P.push([Z.x, Z.y], [Z.x + n * Z.len - m * w, Z.y + m * Z.len + n * w], [Z.x + n * Z.len + m * w, Z.y + m * Z.len - n * w]); } else { const q = S.size(c) / 2 || 20; P.push([c.x - q, c.y - q], [c.x + q, c.y + q]); }
    const X = P.map(p => S.sx(p[0])), Y = P.map(p => S.sy(p[1])); return { l: r.left + Math.min(...X), r: r.left + Math.max(...X), t: r.top + Math.min(...Y), b: r.top + Math.max(...Y) };
  },
  set(k, v) {
    const A = this.A; if (!A) return; if (k === 'force') A.o.force = v; else if (k === 'type') A.o.type = v; else if (k === 'sneak') A.sneak = !!v; else if (k === 'slot') { const [l, f] = v.split(':'); A.o.lvl = +l; A.o.free = f === '1'; A.d = A.d1 = this.get(VT.s.tokens[A.t], A.ref, { c: A.c, R: A.R, lvl: +l, plain: A.o.plain }); A.n = A.d.rays || A.d.n || 1; if (A.rows) { const was = A.rows; A.rows = this.lines(A); A.rows.forEach((r, i) => { r.id = was[i]?.id || was.at(-1)?.id || ''; }); this.sum(); } if (A.kind === 'area') this.spread(); VT.stage.kick(); }
  },
  name: q => q ? VT.fight.anon(q) ? 'Противник' : q.name || 'Без имени' : '',
  form() {
    const A = this.A, a = VT.s?.tokens[A?.t]; if (!A || !a) return ''; const d = A.d, U = VT.ui, area = A.kind === 'area', T = area ? A.zone : [...new Set(A.tg)], one = T.length === 1 && !area ? VT.s.tokens[T[0]] : null, sf = one && one.id === A.t && VT.fxs.lone(d), L = one && A.kind !== 'self' && !sf ? this.look(one.id) : null, h = !sf && A.d1.hit, W = L && h ? this.why(L) : [], v = L && h ? this.adv(L) : '', ch = L && this.chance(one.id, L), or = d.dmg.find(q => q.or), sn = h && A.c && this.sneaky(one, v), hp = this.help(d), no = this.reasons();
    const pic = (id, on) => { const q = VT.s.tokens[id], n = A.tg.filter(z => z === id).length; return `<button class="am-t${on ? ' on' : ''}"${area ? ` data-a="tgl" data-v="${id}"` : ' disabled'} style="--c:${VT.stage.ringOf(q)}" data-tip="${esc(this.name(q))}"${area ? ` data-sub="${on ? 'Щелчок: не задевать' : 'Щелчок: задеть'}"` : ''}>${VT.assets.tag(VT.imgOf(q))}${n > 1 ? `<b>×${n}</b>` : ''}</button>`; };
    const facts = L ? [`${VT.fmtFt(L.ds)} фт`, L.cov && VT.rules.COVER[L.cov] + (L.by ? ': ' + L.by : ''), ch && (VT.host || VT.cfg('showAc')) && `КД ${ch.ac + (L.cov === 9 ? 0 : L.cov)}, шанс ${ch.p}%`].filter(Boolean).join(', ') : '', sl = o => `${o.l}:${o.free ? 1 : 0}`;
    return `<div class="vm-p am"><h5>${esc(d.name)}${d.hand ? `<small>${d.hand === 'nick' ? 'второй рукой' : 'бонусным действием'}</small>` : A.o.only ? '<small>второй рядом</small>' : A.o.left ? `<small>осталось ${A.o.left}</small>` : d.lvl ? `<small>${d.lvl} круг</small>` : ''}</h5>
      ${one && A.kind !== 'self' ? `<div class="am-o">${pic(one.id, true)}<div><b>${esc(this.name(one))}</b><small>${esc(facts)}</small></div>${A.o.more ? '' : `<button class="vi" data-a="other" data-tip="Другая цель" aria-label="Другая цель">${VT.i('target')}</button>`}</div>` : T.length && A.kind !== 'self' ? `<div class="am-l">${T.slice(0, 24).map(id => pic(id, A.tg.includes(id))).join('')}</div>` : area && !VT.fxs.bare(d) ? '<small class="am-0">В области никого не видно</small>' : ''}
      ${no.map(t => `<p class="am-no">${VT.i('ban')}<span>${esc(t)}</span></p>`).join('')}
      ${W.length ? `<p class="am-w">${W.map(q => `<i class="${q[0] === 'adv' ? 'up' : 'dn'}"></i>${esc(q[1])}`).join('<br>')}</p>` : ''}
      ${h ? U.seg('force', [['dis', 'Помеха'], ['none', 'Обычно'], ['adv', 'Преим.']], v || 'none') : ''}
      ${A.slots.length > 1 ? `<h6>Ячейка</h6>${U.seg('slot', A.slots.map(o => [sl(o), o.free ? 'Без ячейки' : o.l + ' кр.']), sl({ l: A.o.lvl, free: A.o.free }))}` : ''}
      ${or ? `<h6>Вид урона</h6><div class="am-d">${or.or.map(t => `<button class="${(A.o.type || or.or[0]) === t ? 'on' : ''}" style="--dc:${DMG[t]?.col || '#c9c5bd'}" data-a="_seg" data-k="type" data-v="${esc(t)}">${esc(DMG[t]?.s || t)}</button>`).join('')}</div>` : ''}
      ${sn ? U.sw('sneak', A.sneak ?? sn.on, `${sn.n} ${sn.dice}`, sn.on ? '' : 'Сейчас условий для неё нет') : ''}
      ${(q => q ? `<small class="am-b">${esc(q)}</small>` : '')(sf ? 'Только свет, без удара' : d.std && !d.save && !d.check ? d.note : VT.deed.brief({ ...d, area: null }))}
      <div class="vrow"><button class="vb sm" data-a="no">Отмена</button><button class="vb sm pri" data-a="go" data-auto>${no.length && VT.mode('reach') === 'ask' ? 'Всё равно ' + (!hp && !sf && (d.hit || d.multi || d.any) ? 'ударить' : d.src === 'spell' ? 'сотворить' : 'применить') : !hp && !sf && (d.hit || d.multi || d.any) ? 'Ударить' : d.src === 'spell' ? 'Сотворить' : 'Применить'}</button></div></div>`;
  },
  // скрытая атака: можно ли и сработает ли сама
  sneaky(q, v) { const A = this.A; if (!q || A.d.src !== 'atk') return null; const P = VT.deed.plus(A.c, A.R)[0]; if (!P || !(A.d.fin || A.d.hit.kind !== 'melee')) return null; const a = VT.s.tokens[A.t]; let on = false; try { on = !!VT.fight.sneak(new VT.Tx(VT.sid), { tok: A.t }, { id: q.id, adv: v }, A.d, a); } catch { } return { ...P, on }; },

  /* ---------- удар ---------- */
  fire() {
    const A = this.A; if (!A) return; const d = A.d, one = [...new Set(A.tg)], o = A.o; if (one.length === 1 && A.kind !== 'area' && A.kind !== 'self') this.last.set(A.t, one[0]); this.off();
    VT.act('atk', { tok: A.t, ref: A.ref, tg: A.rows && one.length > 1 ? A.rows.map(r => r.id) : A.tg, ...(A.multi && A.edit ? { parts: A.rows.map(r => r.ref), tg: A.rows.map(r => r.id) } : {}), ...(o.sure ? { sure: 1 } : {}), ...(d.plain ? { plain: 1 } : {}), ...(A.kind === 'area' ? { area: A.p, no: A.zone.filter(id => !A.tg.includes(id)) } : {}), ...(o.lvl ? { lvl: o.lvl, free: !!o.free } : {}), ...(o.type ? { type: o.type } : {}), ...(o.force ? { force: o.force } : {}), ...(o.adv ? { adv: o.adv } : {}), ...(A.sneak != null ? { plus: A.sneak ? ['sneak'] : [] } : {}), ...(o.more ? { more: o.more } : {}), ms: Anim.diceT });
  },
  off() { if (VT.tools.cur === 'aim') VT.tools.set(this.prev === 'aim' ? 'arrow' : this.prev); else this.gone(); },
  gone() { const A = this.A; this.A = null; if (A?.ask) { A.ask = 0; VT.ui.closeMenu(); } VT.stage.hover = null; VT.stage.kick(); VT.ui.now('aim'); VT.draw('hint', 'bar', 'ask'); },

  /* ---------- рисунок ---------- */
  under(x) {
    const A = this.A, S = VT.stage, a = A && VT.s.tokens[A.t]; if (a && A.cand.length) this.reach(x, A, a); if (!a || A.kind !== 'area' || !A.Z) return; const Z = A.Z, z = S.cam.z, col = A.bad ? '#8d8796' : DMG[A.o.type || A.d.dmg[0]?.type]?.col || (this.help(A.d) ? '#6ee7a0' : VT.look.orn), X = S.sx(Z.x), Y = S.sy(Z.y);
    if (A.cells?.length && A.cells.length < 1500) { x.fillStyle = VT.rgba(col, .16); for (const c of A.cells) { S.cellPath(x, c, .94); x.fill(); } }
    x.beginPath(); if (Z.k === 'aura') { const q = Z.r * z; if (VT.grid().t === 'sq' && VT.grid().diag === '5') x.roundRect(X - q, Y - q, q * 2, q * 2, Math.min(q * .3, 26)); else x.arc(X, Y, q, 0, 7); } else if (Z.k === 'sphere') x.arc(X, Y, Z.r * z, 0, 7); else if (Z.k === 'cube') x.rect(X - Z.h * z, Y - Z.h * z, Z.h * 2 * z, Z.h * 2 * z);
    else { const c = Math.cos(Z.dir), n = Math.sin(Z.dir), at = (u, v) => [X + (c * u - n * v) * z, Y + (n * u + c * v) * z], P = Z.k === 'cone' ? [at(0, 0), at(Z.len, Z.len / 2), at(Z.len, -Z.len / 2)] : [at(0, Z.w), at(Z.len, Z.w), at(Z.len, -Z.w), at(0, -Z.w)]; P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); }
    x.fillStyle = VT.rgba(col, .1); x.fill(); x.strokeStyle = VT.rgba(col, .95); x.lineWidth = 2; x.lineJoin = 'round'; x.stroke();
  },
  // докуда достаёт
  reach(x, A, a) {
    const S = VT.stage, G = VT.grid(), z = S.cam.z, r = S.rt.get(a.id) || a, N = A.rows && A.multi ? A.rows.map(q => this.dOf(q)) : [A.d1], ft = Math.max(0, ...N.map(d => d.hit ? d.hit.kind !== 'ranged' ? d.hit.reach || 5 : d.hit.range?.[0] || 0 : isFinite(d.rng) ? d.rng || 5 : 0)), q = (S.size(a) / 2 + ft / (VT.s.grid.dist || 5) * G.s) * z; if (!ft || q > 2600) return;
    const X = S.sx(r.x), Y = S.sy(r.y), col = this.help(A.d) ? '#6ee7a0' : VT.look.orn; x.beginPath(); if (G.t === 'sq' && G.diag === '5') x.roundRect(X - q, Y - q, q * 2, q * 2, Math.min(q * .3, 26)); else x.arc(X, Y, q, 0, 7); x.fillStyle = VT.rgba(col, .07); x.fill(); x.strokeStyle = VT.rgba(col, .6); x.lineWidth = 1.5; x.setLineDash([7, 6]); x.stroke(); x.setLineDash([]);
  },
  // прицел вокруг фишки: четыре дуги. Кого не достать — серые и неподвижные
  sight(x, c, col) {
    const S = VT.stage, r = S.rt.get(c.id), q = VT.s.tokens[c.id]; if (!r || !q) return; const t = VT.motion ? performance.now() / 1000 : 0, k = c.no || !VT.motion ? 0 : .5 + .5 * Math.sin(t * 4), R = S.size(q) * S.cam.z / 2 + 6 + k * 3, X = S.sx(r.x), Y = S.sy(r.y), g = c.no ? 0 : t * .5;
    for (const [w, cl] of [[5, 'rgba(8,6,5,.5)'], [c.no ? 1.6 : 2.6, c.no ? 'rgba(200,196,188,.55)' : VT.rgba(col, .7 + .3 * k)]]) { x.strokeStyle = cl; x.lineWidth = w; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(X, Y, R, g + i * Math.PI / 2 + .25, g + (i + 1) * Math.PI / 2 - .25); x.stroke(); } }
  },
  over(x) {
    const A = this.A, S = VT.stage, a = A && VT.s.tokens[A.t]; if (!a) return; const z = S.cam.z, ra = S.rt.get(a.id) || a, X0 = S.sx(ra.x), Y0 = S.sy(ra.y), ring = (id, col, w = 2.4) => { const q = VT.s.tokens[id], r = S.rt.get(id); if (!q || !r) return; x.beginPath(); x.arc(S.sx(r.x), S.sy(r.y), S.size(q) * z / 2 + 5, 0, 7); x.strokeStyle = col; x.lineWidth = w; x.stroke(); };
    const line = (x1, y1, col, r1 = 0) => { const g = Math.atan2(y1 - Y0, x1 - X0), D = Math.hypot(x1 - X0, y1 - Y0), r0 = S.size(a) * z / 2 + 4; if (D < r0 + r1 + 8) return; x.beginPath(); x.moveTo(X0 + Math.cos(g) * r0, Y0 + Math.sin(g) * r0); x.lineTo(x1 - Math.cos(g) * r1, y1 - Math.sin(g) * r1); x.strokeStyle = 'rgba(8,6,5,.55)'; x.lineWidth = 5; x.lineCap = 'round'; x.stroke(); x.strokeStyle = col; x.lineWidth = 2; x.setLineDash([9, 6]); x.stroke(); x.setLineDash([]); };
    const good = this.help(A.d) ? '#6ee7a0' : VT.look.orn;
    if (A.kind === 'area') { for (const id of A.zone) { const on = A.tg.includes(id), al = on && !this.help(A.d) && !VT.fight.foes(a, VT.s.tokens[id]) && id !== a.id; ring(id, on ? al ? '#ffb057' : '#ff6a5c' : 'rgba(200,196,188,.5)', on ? 2.6 : 1.4); } if (A.p && !A.d.area.self) { line(S.sx(A.p.x), S.sy(A.p.y), A.bad ? '#8d8796' : good); if (!A.ask) S.plate(x, S.sx(A.p.x), S.sy(A.p.y) - (A.Z?.r || A.Z?.h || 20) * z - 18, A.bad || `${VT.fmtFt(A.ds)} фт`, { col: A.bad ? '#8d8796' : good, sub: A.tg.length ? `целей: ${A.tg.length}` : '' }); } return; }
    const N = new Map(); for (const id of A.tg) N.set(id, (N.get(id) || 0) + 1); for (const [id, n] of N) { ring(id, this.help(A.d) ? '#6ee7a0' : '#ff6a5c', 2.8); const r = S.rt.get(id), q = VT.s.tokens[id]; if (r && q) { line(S.sx(r.x), S.sy(r.y), this.help(A.d) ? '#6ee7a0' : '#ff6a5c', S.size(q) * z / 2 + 7); if (n > 1) S.plate(x, S.sx(r.x), S.sy(r.y) + S.size(q) * z / 2 + 14, '×' + n, { size: 12, col: '#ff6a5c' }); } }
    if (A.ask) return; for (const c of A.cand) if (c.id !== A.hot && !N.has(c.id)) this.sight(x, c, good); if (A.hot && A.L) {
      const q = VT.s.tokens[A.hot], r = S.rt.get(A.hot), L = A.L; if (!q || !r) return; const no = L.out || L.cov === 9, v = A.d1.hit ? this.adv(L) : '', col = no ? '#8d8796' : v === 'dis' ? '#ffb057' : good, ch = this.chance(A.hot, L), W = A.d1.hit ? this.why(L).filter(w => !v || w[0] === v).map(w => w[1]) : []; line(S.sx(r.x), S.sy(r.y), col, S.size(q) * z / 2 + 7); ring(A.hot, col);
      const t = [`${VT.fmtFt(L.ds)} фт`, ch && ch.p + '%'].filter(Boolean).join(', '), sub = [L.out ? 'не достать' : '', L.cov ? VT.rules.COVER[L.cov] + (L.by ? ': ' + L.by : '') : '', v ? (v === 'adv' ? 'преимущество: ' : 'помеха: ') + W.slice(0, 2).join(', ') : ''].filter(Boolean).join(', '); S.plate(x, S.sx(r.x), S.sy(r.y) - S.size(q) * z / 2 - 20, t, { icon: A.d1.hit ? 'swords' : 'target', col, sub });
    } else if (A.m) line(S.sx(A.m[0]), S.sy(A.m[1]), 'rgba(232,220,192,.55)');
  },
  /* ---------- окно над панелью ---------- */
  state() {
    const A = this.A, ar = A.d.area; if (A.kind === 'area') return ar.self ? 'укажите направление на карте' : 'укажите точку на карте'; if (A.rows) { const n = A.rows.filter(r => !r.id).length; return !A.rows.length ? 'добавьте удар' : A.at != null ? `цель для строки ${A.at + 1}` : !n ? 'всё готово' : A.o.left ? `осталось ${A.o.left}, выберите новую цель` : n < A.rows.length ? `без цели: ${n}` : 'выберите цель'; }
    return A.kind === 'many' ? `до ${A.n} ${VT.plural(A.n, 'цели', 'целей', 'целей')}, выбрано ${A.tg.length}` : this.help(A.d) ? 'кому?' : VT.fxs.lone(A.d) ? 'выберите цель или себя, если нужен только свет' : 'выберите цель';
  },
  facts(id, L, d) { const ch = this.chance(id, L, d); return [`${VT.fmtFt(L.ds)} фт`, L.out || L.cov === 9 ? '' : ch && ch.p + '%', this.bad(L) ? L.out ? 'не достать' : 'за укрытием' : L.cov ? 'укрытие' : ''].filter(Boolean).join(', '); },
  pic: q => `<i class="ac-i" style="--c:${VT.stage.ringOf(q)}">${VT.assets.tag(VT.imgOf(q))}</i>`,
  html() {
    const A = this.A, a = A && VT.s?.tokens[A.t]; if (!a || A.ask || A.kind === 'self') return ''; const I = VT.i, E = A.rows && A.edit, many = A.kind === 'many', tx = E && A.multi && !A.o.left ? VT.deed.text(a, A.ref, A.c).split('\n\n')[0] : '', N = new Map(); for (const id of A.tg) N.set(id, (N.get(id) || 0) + 1);
    const K = E && A.multi ? this.kinds(a) : [], hits = A.d.any ? (A.d.any.loose ? K.filter(q => q.d.hit) : K.filter(q => A.d.any.of.some(n => VT.deed.low(n) === VT.deed.low(q.d.name)))) : [], bad = E && this.reasons().length > 0 && VT.mode('reach') === 'ask';
    const row = (r, i) => { const d = this.dOf(r), q = r.id && VT.s.tokens[r.id], L = q && this.look(r.id, A, d), no = this.bad(L), s = VT.bar.short(d); return `<div class="ac-r${A.at === i ? ' on' : ''}${no ? ' no' : ''}">${A.multi ? `<button class="ac-k" data-a="aimKind" data-v="${i}" data-tip="Сменить удар" data-menu>${VT.bar.pic(d)}<span><b>${esc(d.name)}</b><small>${esc(s)}</small></span>${I('down')}</button>` : `<span class="ac-k">${VT.bar.pic(d)}<span><b>${d.hit ? 'Луч' : 'Снаряд'} ${i + 1}</b><small>${esc(d.dmg.map(z => z.dice).join('+'))}</small></span></span>`}<button class="ac-q" data-a="aimRow" data-v="${i}"${q ? ' data-tip="Другая цель"' : ''}>${q ? `${this.pic(q)}<span><b>${esc(this.name(q))}</b><small>${esc(this.facts(r.id, L, d))}</small></span>` : `${I('target')}<span>${A.at === i ? 'Щёлкните цель' : 'Выберите цель'}</span>`}</button>${A.multi && A.rows.length > 1 ? `<button class="vi" data-a="aimDel" data-v="${i}" data-tip="Убрать удар" aria-label="Убрать удар">${I('x')}</button>` : ''}</div>`; };
    const sl = o => `${o.l}:${o.free ? 1 : 0}`;
    return `<div class="ac vp${E ? ' wide' : ''}"><header>${this.pic(a)}<h5>${esc(A.d.name)}<small>${esc(this.state())}</small></h5><button class="vi" data-a="aimX" data-tip="Отмена" data-key="Escape" aria-label="Отмена">${I('x')}</button></header>
      ${tx ? `<p class="ac-x">${esc(tx)}</p>` : ''}
      ${E ? `<div class="ac-l" data-sc="ac">${A.rows.map(row).join('')}</div>` : ''}
      ${E && A.multi && hits.length > 1 && hits.length < 5 ? `<div class="ac-t"><small>Все удары:</small>${hits.map(q => `<button class="vb sm${A.rows.every(r => r.ref === q.ref) ? ' on' : ''}" data-a="aimAll" data-v="${esc(q.ref)}">${esc(q.d.name)}</button>`).join('')}</div>` : ''}
      ${E && A.slots.length > 1 ? VT.ui.seg('slot', A.slots.map(o => [sl(o), o.free ? 'Без ячейки' : o.l + ' кр.']), sl({ l: A.o.lvl, free: A.o.free })) : ''}
      ${A.cand.length ? `<div class="ac-c" data-sc="acc">${A.cand.map(c => { const q = VT.s.tokens[c.id], n = N.get(c.id); return q ? `<button class="${c.no ? 'no' : ''}${n ? ' on' : ''}" data-a="aimAt" data-v="${c.id}">${this.pic(q)}<span><b>${esc(this.name(q))}</b><small>${esc(this.facts(c.id, c.L, c.d))}</small></span>${n > 1 ? `<em>×${n}</em>` : n ? I('check') : ''}</button>` : ''; }).join('')}</div>` : A.kind === 'area' ? '' : '<p class="ac-0">Подходящих целей не видно. Можно щёлкнуть любую фишку на карте</p>'}
      ${E ? `<div class="ac-f${A.multi ? ' k3' : ''}">${A.multi ? `<button class="vb" data-a="aimAdd" data-tip="Добавить удар">${I('plus')}Удар</button>` : ''}${A.multi || A.d.hit ? VT.ui.seg('adv', [['dis', 'Помеха'], ['', 'Как есть'], ['adv', 'Преим.']], A.o.force || '') : ''}<button class="vb pri" data-a="aimOk"${this.full() ? '' : ' disabled'}>${((w, k) => bad ? k : w)(...(A.d.src === 'spell' ? ['Сотворить', 'Всё равно сотворить'] : ['Ударить', 'Всё равно ударить']))}</button></div>` : many && A.tg.length ? '<div class="ac-f"><button class="vb pri" data-a="aimOk">Готово</button></div>' : ''}${(h => h ? `<p class="ac-h">${h}</p>` : '')(this.hint())}</div>`;
  },
  hint() { const A = this.A, k = (a, b) => `<span><kbd>${a}</kbd>${b}</span>`; if (!A || A.ask) return ''; return A.kind === 'area' ? k('щелчок', 'сюда') + k('Shift', A.d.area.self ? 'ровно' : 'без клеток') : A.rows ? k('щелчок', 'все удары в цель') + k('Shift', 'по одному') + (A.edit ? k('Enter', A.d.src === 'spell' ? 'сотворить' : 'ударить') : '') : (A.d1.hit ? k('Alt', 'преимущество') + k('Ctrl', 'помеха') : '') + (A.kind === 'many' ? k('Enter', 'готово') : ''); },
};
VT.tools.list.aim = {
  n: 'Прицел', i: 'target', alt: true, hover(p) { VT.aim.hover(p); }, move(p) { VT.aim.hover(p); }, down() { }, up(p) { if (p) VT.aim.click(p); }, menu() { VT.aim.off(); return true; }, esc() { VT.aim.off(); return true; }, off() { VT.aim.gone(); }, under(x) { VT.aim.under(x); }, over(x) { VT.aim.over(x); },
  key(k) { if (k === 'Enter' || k === 'NumEnter') { VT.aim.done(); return true; } return false; },
};
VT.ui.D.aim = () => VT.aim.html();
VT.ui.after.aim = p => { const H = document.documentElement, on = !p.hidden; H.classList.toggle('vt-aim-on', on); VT.aim.ph = on ? p.offsetHeight + (H.classList.contains('vt-bar-on') ? 80 : 12) : 0; H.style.setProperty('--ac', VT.aim.ph + 'px'); };
VT.ui.setters.aim = (k, v) => { const A = VT.aim.A; if (!A) return; if (k === 'adv') A.o.force = v; else VT.aim.set(k, v); VT.aim.step(); };
Object.assign(VT.ui.A, {
  aimX() { VT.aim.off(); }, aimOk() { VT.aim.done(); },
  aimAt(b, e) { const M = VT.aim, A = M.A, t = VT.s?.tokens[b.dataset.v]; if (!A || A.ask || !t) return; A.hot = null; M.near(t, true); if (e.altKey) A.o.adv = 'adv'; else if (e.ctrlKey) A.o.adv = 'dis'; M.take(t.id, { shift: e.shiftKey }); },
  aimRow(b) { const A = VT.aim.A, i = +b.dataset.v; if (!A) return; A.at = A.at === i ? null : i; VT.aim.sum(); },
  aimDel(b) { const A = VT.aim.A; if (!A) return; A.rows.splice(+b.dataset.v, 1); A.at = null; VT.aim.sum(); },
  aimAdd() { const M = VT.aim, A = M.A, r = A?.rows.at(-1); if (!A) return; if (A.rows.length > 11) return toast('Больше двенадцати ударов не бывает'); const k = M.kinds(VT.s.tokens[A.t]); if (!r && !k.length) return toast('В статблоке нет отдельных ударов'); A.rows.push({ ref: r?.ref || (k.find(q => q.d.hit) || k[0]).ref, id: r?.id || '', man: 1 }); M.sum(); },
  aimAll(b) { const A = VT.aim.A; if (!A) return; for (const r of A.rows) { r.ref = b.dataset.v; r.man = 1; } VT.aim.sum(); },
  aimKind(b) {
    const M = VT.aim, A = M.A, i = +b.dataset.v, B = VT.bar, a = VT.s.tokens[A?.t]; if (!a) return; VT.ui.drop(b, () => `<div class="vm-l br-pl">${M.kinds(a).map(q => { const off = VT.fight.used(a, q.d); return B.row({ ref: q.ref, d: q.d, n: q.d.name, off }, { sub: [off, VT.deed.brief(q.d)].filter(Boolean).join('. ') }); }).join('')}</div>`, { go(z) { const r = M.A === A && A.rows[i]; if (r) { r.ref = z.dataset.v; r.man = 1; M.sum(); } } }, { up: true, w: 320, cls: 'br-m' });
  },
});
// навели на цель в списке — видно, кто это на карте
document.addEventListener('pointerover', e => { const M = VT.aim, A = M.A; if (!A || A.ask) return; const b = e.target.closest?.('.ac-c button'), id = b?.dataset.v; if (id ? A.hot !== id : A.chip) { A.chip = !!id; A.hot = id || null; A.L = id ? M.look(id) : null; VT.stage.hover = id || null; VT.stage.kick(); } });
VT.sub('scene', () => { VT.aim.last.clear(); if (VT.aim.A) VT.aim.off(); });
VT.sub('patch', ({ paths }) => { const A = VT.aim.A; if (A && VT.s && paths.some(p => p.includes('/tokens/'))) { if (!VT.s.tokens[A.t]) return VT.aim.off(); A.L = A.hot ? VT.aim.look(A.hot) : null; A.tg = A.tg.filter(id => VT.s.tokens[id]); if (A.rows && !A.ask) { for (const r of A.rows) if (r.id && !VT.s.tokens[r.id]) r.id = ''; VT.aim.sum(); } else if (!A.ask) { VT.aim.scan(); VT.draw('aim'); } } for (const id of VT.stage.targets) if (!VT.s?.tokens[id] || VT.fight.out(VT.s.tokens[id])) { VT.stage.targets.delete(id); VT.stage.kick(); } });

/* ================= кнопки листа за столом ================= */
for (const k of ['roll-hit', 'cast', 'feat-roll', 'drink', 'do']) { const f = ACTS[k]; ACTS[k] = function (b, ...a) { return VT.aim.sheet(b) ? 'keep' : f.call(this, b, ...a); }; }
{ const f = VT.hero.sure; VT.hero.sure = b => VT.aim.read(b) ? null : f(b); }
// клавиши Shift и Ctrl у кнопок панели: лист узнаёт о них через CHK_EV
VT.deed.ready();
