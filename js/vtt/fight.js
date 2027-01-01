/* Полуавтоматический бой: нажали удар — бросок сравнён с КД, урон посчитан с сопротивлениями и записан в хиты, в ленте карточка итога.
   Считает и пишет всегда ведущий (VT.acts.atk). Игрок присылает намерение и видит итог.
     намерение p = { tok: кто, ref: чем (deed.js), plain: считать нечего, tg: [цели; одна и та же дважды — два луча], lvl, free: без ячейки, type: вид урона, plus: ['sneak'], adv: добавить,
                     force: 'adv' | 'dis' | 'none' — решить самому, area: { x, y, dir }, no: [кого не задевать], more: действие, от которого остались удары }
     действие A = { id, at, sid, tok, aid, by, name, img, side, title, sub, ds: [записи deed.js], dmg: [урон, общий для всех целей], heal, rows, left, st: 'roll' | 'ask' | 'wait' | 'done' | 'off',
                    pay, log: [[путь, было, стало]] — что потрачено и что изменилось }
     строка r = { i, id: цель, n: имя, sd, k: номер действия в ds, dist, cov, adv, why, hit: бросок, ac, res: 'hit' | 'crit' | 'miss' | 'fail', parts: урон от попадания,
                  sv: { ab, dc, n, ok, wait } — спасбросок, sp: урон под ним, x: множитель, took: { n, list }, hl, got: [что получил], cc: концентрация, dn: упал, done }
   История помнит действие до и после (h.act), поэтому Ctrl+Z возвращает и карточку. */
'use strict';
VT.fight = {
  acts: new Map(), upd: new Map(), walls: new Map(),
  RES: { hit: 'попал', crit: 'крит', miss: 'мимо', fail: 'промах' }, res(k, ck) { return ck ? k === 'hit' ? 'вышло' : 'не вышло' : this.RES[k]; },
  good: r => !r.hit || r.res === 'hit' || r.res === 'crit',
  out: t => !!t && (t.dead || (!!t.hp && t.hp.max > 0 && t.hp.cur <= 0)),
  foes: (a, b) => a.side !== 'neutral' && b.side !== 'neutral' && (a.side === 'foe') !== (b.side === 'foe'),
  same: (a, b) => a.id === b.id || (a.side !== 'neutral' && b.side !== 'neutral' && (a.side === 'foe') === (b.side === 'foe')),
  anon: t => !VT.host ? !!t.anon : t.anon || (t.side !== 'pc' && t.side !== 'ally' && !VT.cfg('nameFoe')),

  /* ================= место ================= */
  grid: s => s.id === VT.sid ? VT.grid() : new VT.Grid(s.grid),
  // что закрывает от удара: стены, окна и закрытые двери. Решётка и занавес не мешают
  clear(s) {
    const L = Object.values(s.walls).filter(w => w.k === 'wall' || w.k === 'window' || ((w.k === 'door' || w.k === 'secret') && w.st !== 1)), k = L.map(w => [w.x1, w.y1, w.x2, w.y2].join()).join(';'); let c = this.walls.get(s.id);
    if (!c || c.k !== k) this.walls.set(s.id, c = { k, S: new VT.Sight(L.map(w => ({ ...w, k: 'wall', st: 0 })), [0, 0, s.w, s.h]) }); return (x1, y1, x2, y2) => c.S.clear(x1, y1, x2, y2);
  },
  // враг вплотную мешает стрелять
  near(s, a) { const G = this.grid(s), R = VT.rules; return Object.values(s.tokens).find(q => q.id !== a.id && !q.hid && this.foes(a, q) && !this.out(q) && !R.helpless(q.cond) && R.dist(G, a, q) <= 5.5) || null; },
  // кто стоит на пути от a к t: чужое тело укрывает наполовину. Мелочь большого не закрывает
  between(s, a, t) {
    const g = this.grid(s).s, dx = t.x - a.x, dy = t.y - a.y, l = Math.hypot(dx, dy) || 1; return Object.values(s.tokens).find(q => {
      if (q.id === a.id || q.id === t.id || q.hid || this.out(q) || (q.n || 1) < Math.min(1, t.n || 1) || (q.cond || []).includes('Сбит с ног')) return false; const n = (q.n || 1) * g * .5, u = ((q.x - a.x) * dx + (q.y - a.y) * dy) / l, v = Math.abs((q.y - a.y) * dx - (q.x - a.x) * dy) / l; return u > g * .5 && u < l - g * .5 && v < n * .62;
    }) || null;
  },
  kind: t => { const a = VT.actorOf(t); return a?.kind === 'pc' ? 'Гуманоид' : a?.m?.type || ''; },
  /* удар фишки a по фишке t действием d: расстояние, укрытие, причины преимущества и помехи */
  look(s, a, t, d, o = {}) {
    const G = this.grid(s), R = VT.rules, h = d.hit, ds = R.dist(G, a, t), L = { ds, lim: Infinity, out: false, ranged: false, far: false, cov: 0, why: [] };
    if (h) { if (h.kind !== 'ranged' && (ds <= h.reach + .5 || !h.range)) L.lim = h.reach; else { L.ranged = true; L.lim = h.range[1]; L.far = ds > h.range[0] + .5; } } else if (!d.area && !d.self) L.lim = d.rng || 5;
    L.out = ds > L.lim + .5; if (a.id !== t.id && VT.cfg('cover') && (h || d.save || !d.area)) { L.cov = R.cover(G, this.clear(s), a, t); if (!L.cov && ds > 5.5 && VT.cfg('coverTok')) { const b = this.between(s, a, t); if (b) { L.cov = 2; L.by = b.name || 'фишка'; } } }
    if (h && VT.cfg('condAdv')) { const n = L.ranged && this.near(s, a); L.why = R.why({ a, t, d: ds, ranged: L.ranged, far: L.far, near: n ? (this.anon(n) ? 'противник' : n.name) : '', aid: a.id, tid: t.id, old: o.old, type: this.kind(a), ...this.dim(s, a, t, ds) }); } return L;
  },
  // видят ли они друг друга: темнота, тьма, туман
  dim(s, a, t, ds) { if (!VT.cfg('unseen') || a.id === t.id) return {}; const S = VT.sky, L = S.list(s); return S.lit(s) > 0 && !L.some(q => q.l.veil) ? {} : { it: S.sees(s, a, t, ds, L), me: S.sees(s, t, a, ds, L) }; },
  /* кого накрывает область: p = { x, y } — точка, { dir } — направление от фишки. → [ид] */
  zone(s, a, d, p = {}) {
    const A = d.area, Z = this.shape(s, a, A, p), G = this.grid(s), R = VT.rules, clear = this.clear(s), any = VT.cfg('areaRule') === 'any', out = []; if (!Z) return out;
    for (const t of Object.values(s.tokens)) {
      if (this.out(t) || (t.id === a.id && A.self)) continue; if (Z.k === 'aura') { if (R.dist(G, a, t) <= A.size + .5 && R.cover(G, clear, a, t) < 9) out.push(t.id); continue; }
      const C = G.t === 'none' ? [[t.x, t.y]] : R.cells(G, t).map(c => G.center(...c)), h = G.s * .46, P = any ? C.flatMap(([x, y]) => [[x, y], [x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]) : C; if (P.some(([x, y]) => Z.in(x, y) && clear(Z.x, Z.y, x, y))) out.push(t.id);
    }
    return out;
  },
  // фигура области в точках карты: проверка «внутри» и всё, что нужно для рисования
  shape(s, a, A, p) {
    const G = this.grid(s), K = G.s / G.ft, S = A.size * K, r = (a.n || 1) * G.s / 2; if (A.shape === 'emanation' || (A.self && /sphere|cylinder/.test(A.shape))) return { k: 'aura', x: a.x, y: a.y, r: r + S };
    if (A.shape === 'cone' || A.shape === 'line') { const dir = p.dir || 0, c = Math.cos(dir), n = Math.sin(dir), sq = G.t === 'sq' ? r / Math.max(Math.abs(c), Math.abs(n)) : r, x = a.x + c * sq, y = a.y + n * sq, w = (A.width || 5) * K / 2, tol = G.s * .25; return { k: A.shape, x, y, dir, len: S, w, in: A.shape === 'cone' ? (X, Y) => { const u = (X - x) * c + (Y - y) * n, v = Math.abs((Y - y) * c - (X - x) * n); return u > 0 && u <= S + 1 && v <= u / 2 + tol; } : (X, Y) => { const u = (X - x) * c + (Y - y) * n, v = Math.abs((Y - y) * c - (X - x) * n); return u > 0 && u <= S + 1 && v <= w + 1; } }; }
    if (A.shape === 'cube') { let x = p.x, y = p.y; if (A.self) { const dir = p.dir || 0, c = Math.cos(dir), n = Math.sin(dir), m = Math.max(Math.abs(c), Math.abs(n)), R = r + S / 2; x = a.x + c / m * R; y = a.y + n / m * R; if (Math.abs(c) > .92) y = a.y; if (Math.abs(n) > .92) x = a.x; } const q = S / 2 + 1; return { k: 'cube', x, y, h: S / 2, in: (X, Y) => Math.abs(X - x) <= q && Math.abs(Y - y) <= q }; }
    return { k: 'sphere', x: p.x, y: p.y, r: S, in: (X, Y) => Math.hypot(X - p.x, Y - p.y) <= S + 1 };
  },

  /* ================= числа цели ================= */
  view: (x, id) => { const t = x.tok(id); return t && { ...t, cond: x.cond(id) }; },
  ac(x, id) { const t = x.tok(id), c = x.char(id); if (c) return num(calc(c).val.ac) || 10; const F = t.fx || []; return Math.max(t.ac ?? 10, ...F.map(f => f.acs || 0)) + F.reduce((n, f) => n + (f.ac || 0), 0); },
  def(x, id) {
    const t = x.tok(id), c = x.char(id), o = { res: [], imm: [], vul: [], cimm: [] }, add = d => { for (const k in o) if (Array.isArray(d?.[k])) o[k].push(...d[k]); }, N = L => (L || []).some(f => /^(увертлив|ускользани|уклонение$)/.test(VT.deed.low(f.name)));
    if (c) { add(defOf(c)); add(calc(c).def); o.type = 'Гуманоид'; o.ev = N(c.features); } else { const m = VT.mob.of(t); add(m?.def); o.nm = m?.def?.nm; o.nmBut = m?.def?.nmBut; o.type = m?.type || ''; o.ev = N(m?.traits); o.mr = (m?.traits || []).some(f => /^сопротивление магии/.test(VT.deed.low(f.name))); }
    for (const f of t.fx || []) { add(f); if (f.nh) o.nh = f.name; } o.all = x.cond(id).includes('Окаменел'); return o;
  },
  // спасбросок цели: чем прибавляется и с чем бросается. S: { ab, dc, nocov }, o: { cov, magic }
  odds(x, id, S, o = {}) {
    const t = this.view(x, id), c = x.char(id), W = VT.rules.saveWhy(S.ab, t), cov = S.ab === 'dex' && !S.nocov && o.cov && o.cov < 9 ? o.cov : 0; let mod = 0, dice = '';
    if (c) { const R = calc(c), k = 'save_' + S.ab; mod = num(rollVal(R, k)) || 0; dice = (R.fxd?.[k] || []).join(''); W.push(...VT.deed.auto(c, R, k)); } else { const g = VT.bonus.of(t); mod = g ? g('save_' + S.ab) || 0 : 0; if (o.magic && this.def(x, id).mr) W.push(['adv', 'сопротивление магии']); }
    for (const f of t.fx || []) { if (!c) { if (f.save) dice += f.save; if (f.sab?.[S.ab]) dice += f.sab[S.ab]; } const a = f.sadv?.[S.ab] || f.sadv?.['*']; if (a) W.push([a, f.name]); }
    return { mod: mod + cov, cov, dice, why: W, adv: VT.rules.mix(W.map(q => q[0])), auto: VT.rules.fails(S.ab, t.cond) };
  },
  /* бросить за цель или попросить игрока. force — бросить в любом случае */
  save(x, id, S, o = {}, force) {
    const t = x.tok(id), q = this.odds(x, id, S, o), r = { ab: S.ab, dc: S.dc, mod: q.mod, adv: q.adv, cov: q.cov, why: q.why }; if (q.auto) return { ...r, n: 0, ok: false, auto: 1 };
    if (!force && VT.cfg(o.conc ? 'concAsk' : 'saveHero') === 'ask' && VT.turn.online(t)) return { ...r, wait: 1, n: null, ok: null };
    const d = VT.rules.d20(q.mod, q.adv, q.dice); return { ...r, n: d.n, r: d.r, dice: d.dice, ok: d.n >= S.dc };
  },
  // «Силы или Ловкости»: цель берёт то, что у неё выше
  best(x, id, S, o) { if (!S.alt) return S; const w = { adv: 3.5, dis: -3.5 }, v = ab => { const q = this.odds(x, id, { ...S, ab }, o); return q.auto ? -99 : q.mod + VT.rules.avg(q.dice) + (w[q.adv] || 0); }, { alt, ...B } = S; return v(alt) > v(S.ab) ? { ...B, ab: alt } : B; },

  /* ================= броски ================= */
  judge(r) { const h = r.hit; if (r.ck) return r.res = h.n >= r.ac ? 'hit' : 'miss'; r.res = h.r === 20 ? 'crit' : h.r === 1 ? 'fail' : h.n >= r.ac ? (h.crit || r.sure ? 'crit' : 'hit') : 'miss'; return r.res; },
  // кости урона этого действия → [{ type, n, mod, dice }]. to: тип существа, hurt: цель ранена
  roll(D, { crit, to = '', hurt, type } = {}) {
    return (D || []).filter(q => q.to ? (to ? q.to.includes(to) : !q.off) : !q.off).map(q => { const v = VT.rules.dmg(hurt && q.hurt ? q.hurt : q.dice, crit, VT.cfg('crit')); return { type: q.or?.includes(type) ? type : q.type, ...v, ...(q.n ? { nm: q.n } : {}), x: q.hurt && hurt ? q.hurt : q.dice }; });
  },
  // урон от попадания: сам удар, метки на цели, прибавки бьющего, скрытая атака
  hitDmg(x, A, r) {
    const d = A.ds[r.k], a = x.tok(A.tok), t = x.tok(r.id), crit = r.res === 'crit', h = x.hp(r.id), o = { crit, to: this.kind(t), hurt: h && h.cur < h.max, type: A.type }, L = [...d.dmg];
    for (const f of t.fx || []) if (f.mark && f.by === A.tok) L.push({ dice: f.mark, type: f.type || '', n: f.name }); if (d.weapon) for (const f of a.fx || []) if (f.add) L.push({ dice: f.add, type: f.type || d.dmg[0]?.type || '', n: f.name });
    for (const q of r.plus || []) L.push({ dice: q.dice, type: d.dmg[0]?.type || '', n: q.n }); return this.roll(L, o);
  },
  // скрытая атака: раз за ход, подходящим оружием, с преимуществом или когда рядом с целью союзник
  sneak(x, A, r, d, a) {
    const c = x.char(A.tok); if (!c || d.src !== 'atk' || !(d.fin || d.hit.kind !== 'melee') || r.adv === 'dis') return null; const P = VT.deed.plus(c, calc(c))[0]; if (!P) return null; const k = VT.turn.c?.round ? VT.turn.c.round + ':' + VT.turn.c.turn : ''; if (k && c.turn.sneak === k) return null;
    if (r.adv !== 'adv') { const G = this.grid(x.s), t = x.tok(r.id); if (!Object.values(x.s.tokens).some(q => q.id !== A.tok && q.id !== r.id && this.foes(q, t) && !this.out(q) && !VT.rules.helpless(q.cond) && VT.rules.dist(G, q, t) <= 5.5)) return null; } return { ...P, k };
  },

  /* ================= провоцированная атака ================= */
  slips: new Map(),   // 'кто>кого' → { k: ход, x, y: последняя точка, где ещё доставал }
  now: () => { const c = VT.turn.c; return c?.round ? c.round + ':' + c.turn : ''; },
  // чем фишка ударит реакцией, по порядку: самая длинная досягаемость, из равных самый сильный удар
  melee(x, q) {
    const c = x.char(q.id), R = c && calc(c), L = c ? c.attacks.filter(a => a.active !== false && a.name?.trim()).map(a => 'atk:' + a.id) : (VT.mob.of(q)?.actions || []).flatMap((e, i) => e.kind === 'action' && e.atk ? ['mob:a' + i] : []), p = d => d.dmg.reduce((n, z) => n + VT.rules.avg(z.dice), 0);
    return L.map(ref => VT.deed.of(q, ref, { c, R })).filter(d => d?.hit && d.hit.kind !== 'ranged' && d.hit.reach > 0).sort((a, b) => b.hit.reach - a.hit.reach || p(b) - p(a));
  },
  // повод ударить, вопрос и черты — в react.js

  /* ================= чем платим ================= */
  // почему нельзя. Герою отказываем, за мобов и за себя решает ведущий: ему только подсказка
  cost(x, a, d, p) { return VT.limits(this.costs(x, a, d, p))[0]?.[1] || ''; },
  // что мешает: [[настройка, текст]]. Заодно подбирает ячейку в p
  costs(x, a, d, p) {
    const T = VT.turn, c = x.char(a.id), on = T.counts(a), own = T.on(a), L = [], no = (t, k = 'acts') => { L.push([k, t]); }, bad = d.time !== 'free' && x.cond(a.id).find(n => VT.rules.HELPLESS.includes(n)), W = { action: 'Действие уже потрачено', bonus: 'Бонусное действие уже потрачено', reaction: 'Реакция уже потрачена' };
    if (bad) no(`${bad}: действовать нельзя`); if (d.std === 'stand' && on) { if (x.cond(a.id).some(n => /^(Схвачен|Опутан)$/.test(n))) no('Сначала нужно вырваться', 'speed'); else if (VT.walked(a) + Math.floor(VT.speedOf(a) / 2) > VT.budget(a)) no('Не хватает движения, чтобы встать', 'speed'); }
    if (!c) {
      const u = d.use; if (on && d.time !== 'leg' && d.time !== 'free') { if (own) { const k = ['bonus', 'reaction'].includes(d.time) ? d.time : 'action'; if (k === 'action' ? a.acted : k === 'bonus' ? a.bonus : a.react) no(W[k]); } else if (a.react) no(W.reaction); else if (d.time !== 'reaction' && (!d.hit || d.multi || d.any)) no('Сейчас не его ход', 'order'); }
      if (u?.kind === 'leg') { if ((a.leg || 0) + u.n > (VT.mob.of(a)?.legendary?.n || 3)) no('Легендарные действия на этот раунд кончились'); } else if (this.used(a, d)) no(this.used(a, d)); return L;
    }
    if (on) {
      if (d.src === 'atk') { if (!own) { if (c.turn.reaction) no(W.reaction); } else if (atkBlocked(c) && !d.hand) no(W.action); }
      else if (['action', 'bonus', 'reaction'].includes(d.time)) { if (!own && d.time !== 'reaction') no('Сейчас не ваш ход', 'order'); if (c.turn[d.time]) no(W[d.time]); }
    }
    if (d.src === 'spell' && d.l0) { const s = byId(c.spells, d.id), S = VT.deed.slots(c, calc(c), s), q = S.find(z => p.free ? z.free : !z.free && z.l === p.lvl) || (p.lvl || p.free ? null : S[0]); if (!q) no(S.length ? `Ячейки ${p.lvl} круга потрачены` : spellNoSlotText(c, s)); else { p.lvl = q.l; p.free = q.free; } }
    if (d.src === 'feat' && d.use && d.use.n <= 0) no(`${d.name}: заряды кончились`); if (d.src === 'item' && d.use.n <= 0) no(`${d.name}: больше нет`); return L;
  },
  // ограниченное число раз: отметить и узнать, осталось ли
  wear(a, d) { const u = d.use; if (u && u.kind !== 'leg') a.use = { ...a.use, [u.key]: { n: d.name, c: (a.use?.[u.key]?.c || 0) + 1, ...(u.kind === 'recharge' ? { r: u.n } : {}) } }; },
  used(a, d) { const u = d.use, v = u && u.kind !== 'leg' && a.use?.[u.key]; return v && (u.kind === 'day' ? v.c >= u.n : 1) ? u.kind === 'recharge' ? `«${d.name}» ещё не перезарядилось` : `«${d.name}»: больше нельзя до отдыха` : ''; },
  pay(x, A, d, p) {
    const T = VT.turn, a = x.tok(A.tok), c = x.char(A.tok), on = T.counts(a), own = T.on(a), three = k => ['action', 'bonus', 'reaction'].includes(k);
    if (c) {
      if (on) { if (d.src === 'atk') { if (!own) c.turn.reaction = true; else if (d.hand) { const nick = d.hand === 'nick'; if (nick) c.turn.off = true; else { c.turn.bonus = true; if (!d.twin && !d.fist) c.turn.off = true; } A.sub = nick ? 'второй рукой' : 'бонусным действием'; } else { if (d.mast?.k === 'nick') c.turn.nick = true; const n = atkSpend(c); if (/из/.test(n)) A.sub = n; } } else if (three(d.time)) c.turn[d.time] = true; }
      if (d.src === 'spell') {
        const s = byId(c.spells, d.id); if (d.l0) { const z = c.slots[p.lvl - 1]; if (p.free) s.free.used = (num(s.free.used) || 0) + 1; else if (z && z.used < z.max) z.used++; } const n = on ? edCastNote(c, s, p.free) : ''; if (n) VT.tell(A.by, n.replace(/^ · /, '').replace(/^./, q => q.toUpperCase()));
        c.effects = c.effects.filter(e => e.sid !== s.id); if (d.conc) { VT.fxs.drop(x, A.tok); concStart(c, s); }
      } else if (d.src === 'feat') { const f = byId(c.features, d.id); if (num(f.max)) f.used = Math.min(num(f.max), (num(f.used) || 0) + 1); } else if (d.src === 'item') { const i = byId(c.items, d.id); i.qty = Math.max(0, (num(i.qty) || 1) - 1); }
    } else {
      if (on) { if (d.time === 'leg') a.leg = (a.leg || 0) + (d.use?.n || 1); else if (!own) a.react = 1; else if (d.time === 'bonus') a.bonus = 1; else if (d.time === 'reaction') a.react = 1; else if (d.time !== 'free') a.acted = 1; } else if (d.time === 'leg' && T.c) a.leg = (a.leg || 0) + (d.use?.n || 1);
      this.wear(a, d); if (d.conc) { VT.fxs.drop(x, A.tok); a.conc = d.name; }
    }
  },
  // «Невидимость» и «Засада» кончаются с ударом или заклинанием: бросок ещё с преимуществом, следующий уже нет
  loud(x, A, d) {
    if (d.check || !(d.hit || d.save || d.dmg.length || d.multi || d.any || d.spell || d.src === 'spell')) return; const a = x.tok(A.tok), c = x.char(A.tok); for (const f of [...(a.fx || [])]) if (f.cond === 'Невидим' && /^(невидимость|засада)$/i.test(f.name)) VT.fxs.off(x, A.tok, f.id); if (c) for (const e of c.effects.filter(e => /^невидимость$/i.test(e.name) && e.name !== d.name)) { fxRemove(c, e.id, true); if (e.conc) concDrop(c); }
  },

  /* ================= удар ================= */
  // удары мультиатаки, как их разложил бьющий: [[ссылка, цель]]. Игроку больше положенного нельзя
  strikes(a, d, p, rest, gm, see) { const m = VT.mob.of(a), n = gm ? 12 : Math.max(1, (rest?.parts || VT.deed.parts(a, d, 5)).length || d.any?.n || 1); return p.parts.map((r, k) => [String(r), (p.tg || [])[k]]).filter(([r, id]) => { const e = /^mob:a\d+$/.test(r) && m?.actions?.[+r.slice(5)]; return e && e.kind === 'action' && !e.multi && !e.multiAny && see(id) && VT.deed.of(a, r, {}); }).slice(0, n); },
  async go(p, by) {
    const w = VT.w, sid = p.sid, gm = VT.isGm(by), R = VT.rules; if (!w.scenes[sid]?.tokens[p.tok] || !VT.owns(w.scenes[sid].tokens[p.tok], by)) return; if (!gm && w.cfg.pause) return VT.no(by, 'Пауза: ведущий остановил игру');
    await VT.deed.ready(); if (libMon.stub && Object.values(w.scenes[sid].tokens).some(t => VT.actorOf(t)?.m)) await VT.mob.load().catch(() => { });
    const s = VT.w === w && w.scenes[sid], x = s && new VT.Tx(sid), a = x?.tok(p.tok); if (!a) return; const M0 = x.mark(), c = x.char(a.id), sheet = c && calc(c), from = p.more && this.acts.get(p.more), rest = from?.left;
    if (p.more && (!rest || from.tok !== a.id)) return; let d = VT.aim.get(a, rest ? rest.ref : p.ref, { c, R: sheet, lvl: p.lvl, plain: p.plain }); if (rest?.only && d) { if (rest.now !== this.now()) return VT.no(by, 'Поздно: ход уже сменился'); p.tg = (p.tg || []).filter(id => rest.only.includes(id)).slice(0, 1); d = VT.deed.strip({ ...d, hand: '' }); } if (!d || d.opts) return VT.no(by, 'Это действие не прочиталось, бросьте кубы вручную');
    /* кого бьём */
    const see = id => { const t = s.tokens[id]; return t && (gm || (VT.net.sh.get(by)?.has(`scenes/${sid}/tokens/${id}`) ?? true)); }; let tg = (p.tg || []).filter(see), D = [d], plan = [], lost = [], fell = new Set(); const own = (d.multi || d.any) && Array.isArray(p.parts) && p.parts.length ? this.strikes(a, d, p, rest, gm, see) : null; if (own) tg = own.map(q => q[1]);
    if (d.area && !d.multi) { tg = this.zone(s, this.view(x, a.id), d, p.area || {}).filter(id => see(id) && !(p.no || []).includes(id)); if (d.heal) tg = tg.slice(0, Math.max(1, d.n)); if (VT.fxs.bare(d)) tg = []; } else if (d.self) tg = [a.id]; if (!tg.length && !d.area) return VT.no(by, 'Цели уже нет на карте');
    if (!rest) { const L = this.costs(x, a, d, p), no = !gm && VT.denied(L, p, by); if (no) return VT.no(by, no); const z = !gm && VT.limits(L, by)[0]; if (z) toast(`${a.name}: ${z[1][0].toLowerCase() + z[1].slice(1)}`); }
    if (p.lvl && p.lvl !== d.lvl && d.src === 'spell') D = [VT.aim.get(a, p.ref, { c, R: sheet, lvl: p.lvl, plain: p.plain })]; if (d.multi || d.any) { const P = own ? own.map(q => q[0]) : rest?.parts || VT.deed.parts(a, d, R.dist(this.grid(s), a, s.tokens[tg[0]])); D = P.map(q => VT.deed.of(a, q, {})).filter(Boolean); if (!D.length) return VT.no(by, 'Не нашёл удары из мультиатаки: бейте ими по одному'); }
    if (!rest && tg.length === 1 && tg[0] === a.id && VT.fxs.lone(D[0])) { D = [VT.fxs.lone(D[0])]; tg = []; }
    const z = p.opp && tg.length === 1 && D.length === 1 && d.hit && this.slips.get(a.id + '>' + tg[0]); p.at = z && z.k === this.now() ? { x: z.x, y: z.y } : null; const halt = p.at && z.halt ? z : null; if (p.opp) { this.slips.delete(a.id + '>' + tg[0]); if (!p.at) return VT.no(by, 'Поздно: ход уже сменился'); if (c ? c.turn.reaction : a.react) return VT.no(by, 'Реакция уже потрачена'); }
    const d0 = D[0], far = id => { if (p.at) return ''; const L = this.look(s, this.view(x, a.id), this.view(x, id), d0); return L.out ? `Не достать: до цели ${VT.fmtFt(L.ds)} фт, удар бьёт на ${VT.fmtFt(L.lim)}` : L.cov === 9 ? 'Цель целиком за укрытием' : ''; };
    if (!gm && !d0.area && !d0.self) for (const id of new Set(tg)) { const no = VT.denied([['reach', far(id)]], p, by); if (no) return VT.no(by, no); }
    if (D.length > 1 || rest?.parts) plan = D.map((q, k) => [k, tg[k] || tg.at(-1)]); else if (d0.rays && d0.hit) { const n = rest?.rays || d0.rays; plan = Array.from({ length: n }, (_, i) => [0, tg[i] || tg.at(-1)]); } else if (d0.rays) { for (const id of new Set(tg)) plan.push([0, id, tg.filter(q => q === id).length]); const n = d0.rays - tg.length; if (n > 0) plan.at(-1)[2] += n; } else plan = [...new Set(tg)].slice(0, d0.area ? 60 : Math.max(1, d0.n)).map(id => [0, id]);
    /* сам удар */
    const act = VT.actorOf(a), A = { id: uid(), at: Date.now(), sid, tok: a.id, aid: c ? act.id : '', by, name: c ? act.name : VT.mob.alias(a), img: VT.imgOf(a), side: a.side, title: d.name, sub: d.src === 'spell' || d.spell ? [d.via, d.via && !(d.lvl > d.l0) ? '' : d.lvl || p.lvl ? (p.lvl || d.lvl) + ' круг' : 'заговор'].filter(Boolean).join(', ') : p.opp ? 'реакцией' : d.src === 'std' && d.time === 'bonus' ? 'бонусным действием' : '', ds: D, type: p.type || '', dmg: [], rows: [], pay: [], log: [], st: 'roll', lib: d.lib || '', pc: !!c, hid: !!a.hid, ...(halt ? { halt } : {}), ...(d.self ? { text: VT.deed.text(a, p.ref, c) } : {}), cf: VT.turn.c?.round ? VT.turn.c.round + ':' + VT.turn.c.turn : '' };
    if (!rest) { this.pay(x, A, d, p); if (!c) for (const q of new Set(D)) if (q !== d && (d.multi || d.any)) this.wear(a, q); VT.fxs.spot(x, A, D[0], p); } else { from.left = null; A.sub = rest.only ? 'прорубающее' : 'ещё удары'; if (rest.only) { A.cleft = 1; if (c) c.turn.cleave = this.now(); } } const sim = new Map(), hp = id => { if (!sim.has(id)) sim.set(id, x.hp(id)); return sim.get(id); };
    D.forEach((q, k) => { if (!q.hit && q.dmg.length && !q.rays) A.dmg[k] = this.roll(q.dmg, { type: A.type, crit: q.rng === Infinity && this.crited(A, tg[0]), hurt: (h => h && h.cur < h.max)(hp(plan.find(z => z[0] === k)?.[1])) }); if (q.heal) A.heal = R.dmg(q.heal); if (q.tmp) A.tmp = R.dmg(q.tmp); });
    for (let i = 0; i < plan.length; i++) {
      const [k, id, n] = plan[i], q = D[k], h = hp(id); if (fell.has(id) && (D.length > 1 || q.rays)) { lost.push(k); continue; }
      const r = this.one(x, A, q, k, id, p, n); A.rows.push(r); if (q.hit) this.loud(x, A, q); if (!h || (r.sv?.wait && !q.hit)) continue; const t = this.take(x, A, r); if (t.n) { const z = R.hurt(h, t.n); sim.set(id, z); if (z.cur <= 0 && !x.char(id)) fell.add(id); }
    }
    if (lost.length) A.left = D.length > 1 ? { ref: d.ref, parts: lost.map(k => D[k].ref) } : { ref: d.ref, rays: lost.length };
    this.loud(x, A, d); A.pay = x.since(M0); this.acts.set(A.id, A); if (this.acts.size > 80) this.acts.delete(this.acts.keys().next().value); this.commit(x, A, this.label(A), null);
    /* кубы: игрок видит свои, ведущий свои. Итог появится, когда они остановятся */
    const owes = this.owes(A), dm = by === VT.me ? p.dm ?? this.wish() : clamp(Number.isFinite(+p.dm) ? +p.dm : -1, -1, 6000), T = gm ? Anim.diceT : p.ms; if (!await this.fly(A, this.throws(A, owes ? 1 : 0, gm), T, by)) return; if (!owes) return this.end(A);
    // попал: показываем это всем, а урон ждёт кнопки или паузы
    A.st = 'hit'; A.dm = dm; this.sync(A); if (dm < 0) return; if (dm) await new Promise(ok => setTimeout(ok, dm)); if (VT.w === w && this.acts.get(A.id) === A && A.st === 'hit') await this.deal(A, by, T);
  },
  // кубы летят у того, кто бросает. Ложь — пока летели, удар отменили
  async fly(A, L, T, by) { const w = VT.w, ms = this.time(L, T); if (VT.isGm(by)) this.show(L); else VT.net.to(by, { k: 'dice', l: L }); if (ms) await new Promise(ok => setTimeout(ok, ms)); return VT.w === w && this.acts.get(A.id) === A && A.st !== 'off'; },
  end(A) { if (VT.w.cfg.auto === 'ask' && !VT.fxs.lit(A.ds[0])) { A.st = 'ask'; return this.sync(A); } this.apply(A); },
  // урон после попадания: −1 — по кнопке, иначе пауза в миллисекундах
  wish: () => VT.pref.dmg === 'auto' ? Math.max(0, +VT.pref.dmgT || 0) : -1,
  owes(A) { return A.rows.some(r => r.hit && !r.ck && this.good(r) && (r.parts?.length || r.sp?.length)); },
  // бросок урона: кубы тому, кто нажал
  async deal(A, by, T) { if (A.st !== 'hit') return; A.st = 'roll'; this.owing(A); if (await this.fly(A, this.throws(A, 2, VT.isGm(by)), T, by) && A.st === 'roll') this.end(A); },
  /* «Бросить урон» посреди экрана, на месте броска. У ведущего живёт тут же, игроку приходит сообщением */
  owed: [],
  owe(o) { this.owed = this.owed.filter(q => q.id !== o.id); if (!o.off) this.owed.push(o); VT.draw('ask'); },
  owing(A) {
    const on = A.st === 'hit' && A.dm < 0, me = A.by === VT.me || VT.isGm(A.by); if (!on && !A.ow) return; const H = A.rows.filter(r => r.hit), h = H[0], V = this.pub(A, VT.isGm(A.by)).r, v = V.find(q => q.h), o = on ? { k: 'owe', id: A.id, n: A.title, s: H.length === 1 ? `${v?.n || ''}: ${this.res(h.res)}, ${h.hit.n}${v?.ac != null ? ' против КД ' + v.ac : ''}` : `попало ${H.filter(r => this.good(r)).length} из ${H.length}`, d: this.dice(A), c: H.length === 1 && h.res === 'crit' ? 1 : 0, ...(H.length === 1 ? v?.d ? { die: { dice: v.d.map(q => ({ f: q.f, r: q.r, ...(q.x ? { x: 1 } : {}), k: h.res })), mod: v.m, total: v.t, out: { k: h.res, ...(h.ck ? { t: 'Успех' } : {}), vs: v.ac != null ? (h.ck ? 'Сл ' : 'КД ') + v.ac : '' } } } : {} : { die: { dice: [], total: '', out: { k: 'hit', t: `Попало ${H.filter(r => this.good(r)).length} из ${H.length}` } } }) } : { k: 'owe', id: A.id, off: 1 };
    A.ow = on ? 1 : 0; if (me) this.owe(o); else VT.net.to(A.by, o);
  },
  // что полетит: 2к6+1к8+4
  dice(A) { const P = A.rows.filter(r => r.hit && this.good(r)).flatMap(r => [...(r.parts || []), ...(r.sp || [])]), N = {}, m = P.reduce((a, p) => a + (p.mod || 0), 0); for (const d of P.flatMap(p => p.dice || [])) if (!d.x) N[d.f] = (N[d.f] || 0) + 1; return Object.entries(N).sort((a, b) => b[0] - a[0]).map(([f, n]) => n + 'к' + f).join('+') + (m ? sg(m) : ''); },
  owedHtml() {
    const o = this.owed.at(-1), n = this.owed.length - 1; if (!o) return ''; const D = o.die || {}, one = Array.isArray(D.dice) && D.dice.length, foot = `<button class="vb pri" data-a="dqGo">${o.c ? 'Урон с критом' : 'Бросить урон'}${o.d ? ` <b>${esc(o.d)}</b>` : ''}<kbd>Enter</kbd></button><div class="dq-l"><button data-a="dqX" data-tip="${o.run ? 'Урона нет' : 'Кнопка останется в ленте'}">${o.run ? 'Мимо' : 'Позже'}</button>${o.run ? '' : '<button data-a="dqAuto" data-tip="Урон будет бросаться сам" data-sub="Вернуть: настройки, раздел «Бой»">Больше не спрашивать</button>'}</div>${n ? `<small class="vd-n">в очереди ещё ${n}</small>` : ''}`;
    return VT.die.html({ label: o.n, dice: one ? D.dice : [], mod: +D.mod || 0, total: D.total ?? '', note: one ? String(o.s).split(':')[0] : D.out ? '' : o.s, out: D.out }, foot).replace('class="vd vp', 'class="vd vp dq land still');
  },
  owedGo() { const o = this.owed.at(-1); if (!o) return false; this.owe({ id: o.id, off: 1 }); if (o.run) o.run(); else VT.act('dmg', { act: o.id, ms: Anim.diceT }); return true; },
  // последний удар этой фишки по той же цели в этот ход был критом
  crited(A, id) { const L = [...this.acts.values()].reverse().find(q => q.tok === A.tok && q.st !== 'off' && q.cf === A.cf && A.at - q.at < 9e4 && q.rows.some(r => r.hit && r.id === id)); return !!L?.rows.some(r => r.id === id && r.res === 'crit'); },
  // одна цель: бросок попадания, КД, спасбросок, урон
  one(x, A, d, k, id, p, n) {
    const a = this.view(x, A.tok), t = this.view(x, id), r = { i: A.rows.length, id, n: t.name || 'Без имени', im: VT.imgOf(t), sd: t.side, k, x: 1, got: [], ...(n > 1 ? { cnt: n } : {}) }, L = id === A.tok && (d.area || d.self) ? { ds: 0, cov: 0, why: [] } : this.look(x.s, a, p.at ? { ...t, ...p.at } : t, d, { old: x.char(A.tok)?.edition === '2014' });
    r.dist = L.ds; r.cov = p.cov ?? (L.cov === 9 ? 5 : L.cov); if (L.by && r.cov === 2) r.by = L.by; if (L.out) r.far = L.lim; if (d.area && !d.area.self && p.area) { const G = this.grid(x.s); r.cov = VT.cfg('cover') ? Math.min(5, VT.rules.cover(G, this.clear(x.s), { x: p.area.x, y: p.area.y, n: .2 }, t)) : 0; }
    if (d.hit) {
      const W = [...L.why, ...(d.hit.why || [])]; if (p.adv) W.push([p.adv, 'решение за столом']); r.why = W; r.adv = p.force ? (p.force === 'none' ? '' : p.force) : VT.rules.mix(W.map(q => q[0])); let dice = d.hit.dice || ''; if (!x.char(A.tok)) for (const f of a.fx || []) if (f.atk) dice += f.atk; for (const f of t.fx || []) if (f.vs) dice += f.vs;
      r.hit = VT.rules.d20(d.hit.mod, r.adv, dice, d.hit.cf); if (d.check) { r.ck = 1; r.ac = d.check.dc; } else { r.ac = this.ac(x, id) + r.cov; if (VT.rules.sure(t.cond, L.ds)) r.sure = 1; } this.judge(r);
      if (!d.check) { VT.fxs.use(x, A.tok, f => f.my); VT.fxs.use(x, id, f => f.on && (!f.by || f.by === A.tok)); }
      if (this.good(r)) { const S = (p.plus ? p.plus.includes('sneak') : 1) && this.sneak(x, A, r, d, a); if (S) { r.plus = [{ dice: S.dice, n: S.n }]; if (S.k) x.char(A.tok).turn.sneak = S.k; } } this.fill(x, A, r);
    } else { if (d.save && !VT.fxs.tpl(d)?.good) r.sv = this.save(x, id, this.best(x, id, d.save, { cov: r.cov, magic: d.magic }), { cov: r.cov, magic: d.magic }); if (d.rays && d.dmg.length) r.parts = this.roll(d.dmg.map(q => ({ ...q, dice: VT.deed.add('', q.dice, n || 1) })), { type: A.type }); }
    return r;
  },
  // попадание случилось (или его поставил ведущий): докидываем урон, спасбросок от удара и приём оружия
  fill(x, A, r) {
    const d = A.ds[r.k]; if (!this.good(r)) return; if (!r.parts || r.pk !== r.res) { r.parts = this.hitDmg(x, A, r); r.pk = r.res; } if (d.save && !r.sv) r.sv = this.save(x, r.id, d.save, { cov: 0, magic: d.magic }); if (d.save?.dmg?.length && !r.sp) r.sp = this.roll(d.save.dmg, {});
    if (d.mast?.k === 'topple' && !r.mt) r.mt = this.save(x, r.id, { ab: 'con', dc: d.mast.dc }, {}, true);
  },
  // урон по строке с сопротивлениями цели
  take(x, A, r) {
    const d = A.ds[r.k], R = VT.rules, def = this.def(x, r.id), ok = r.sv?.ok, good = this.good(r), o = { weapon: d.weapon, magic: d.magic, mat: d.mat, all: def.all }, out = []; let n = 0; const put = (P, q) => { const t = R.take(P, def, { ...o, ...q }); n += t.n; out.push(...t.list); };
    if (d.hit) { if (good) put([...(r.parts || []), ...(r.add || [])], {}); else if (d.mast?.k === 'graze' && d.mast.mod > 0) put([{ n: d.mast.mod, type: d.mast.type }], {}); } else if (r.parts?.length || r.add?.length) put([...(r.parts || []), ...(r.add || [])], {});
    const S = d.hit ? (good && !r.sv?.wait && r.sp) || [] : A.dmg[r.k] || []; if (S.length) { const ev = def.ev && d.save?.ab === 'dex' && d.save.half, half = ev ? !ok : ok && d.save?.half, zero = ev ? ok : ok && !d.save?.half; if (!r.sv || !zero) put(S, { half: r.sv && half, weapon: false, magic: true }); else out.push(...S.map(q => ({ type: q.type, was: q.n, n: 0, k: '' }))); }
    return { n: Math.floor(n * (r.x ?? 1)), list: out };
  },

  /* ================= запись итога ================= */
  land(x, A, r) {
    const d = A.ds[r.k], t = x.tok(r.id), wait = !!r.sv?.wait, two = r.part, had = two ? r.took?.n || 0 : 0; if (!two) { r.got = []; r.did = { fx: [], cond: [], lost: 0 }; r.hl = r.tp = 0; delete r.dn; } r.part = wait ? 1 : 0; r.done = wait ? 0 : 1; r.now = 0; if (!t) return;
    if (r.again === 'conc') { const n = r.sv.ok ? '' : VT.fxs.drop(x, r.id, r.did); r.got.push(r.sv.ok ? 'концентрация держится' : 'концентрация прервана' + (n ? ': ' + n : '')); return; }
    if (r.again) { if (r.sv.ok) { const f = VT.fxs.off(x, r.id, r.again); if (f) r.got.push('снято: ' + (f.cond || f.name)); } else r.got.push('держится: ' + A.title); return; }
    const good = this.good(r), def = this.def(x, r.id), open = good && !(d.save && r.sv?.ok); r.took = this.take(x, A, r); r.now = r.took.n - had; if (r.now > 0) this.hurt(x, A, r, r.now, r.took.n); else if (!r.took.n) delete r.cc; if (wait) return;
    if (!two && A.heal && d.heal && r.x) { if (def.nh) r.got.push('не лечится: ' + def.nh); else { const h = x.hp(r.id); if (h) { const q = VT.rules.heal(h, Math.floor(A.heal.n * r.x)); r.hl = -q.lost; x.hp(r.id, { cur: q.cur }); if (h.cur <= 0 && q.cur > 0) this.wake(x, r.id); } } } if (!two && A.tmp && d.tmp && r.x) { const h = x.hp(r.id); if (h && A.tmp.n > h.tmp) { r.tp = A.tmp.n; x.hp(r.id, { tmp: A.tmp.n }); } }
    if (!good) return; const fallen = r.dn && !x.char(r.id); if (A.halt && d.hit && !r.dn) this.halt(x, A, r); const C = [...new Set([...(d.cond || []), ...(open ? d.save?.cond || [] : [])])]; if (r.sv && !r.sv.ok && r.sv.n != null && d.save?.next?.length && r.sv.n <= d.save.dc - 5) C.push(...d.save.next.filter(n => typeof n === 'string' && VT.CI[n])); if (fallen) return;
    for (const n of C) { if (def.cimm.includes(n)) r.got.push('не берёт: ' + n); else if (!VT.rules.fits(t, d.condMax || d.save?.condMax)) r.got.push(`великоват для «${n}»`); else VT.fxs.cond(x, A, r, n, d); }
    if (open || VT.fxs.tpl(d)?.good) VT.fxs.put(x, A, r, d); if (d.hit && d.mast) this.mast(x, A, r, d); if (d.std === 'dash') t.dash = (t.dash || 0) + 1; if (d.parry && !d.long) r.got.push(`+${d.parry} к КД против удара`);
    if (d.std === 'stand') { VT.fxs.conds(x, r.id, x.cond(r.id).filter(n => n !== 'Сбит с ног')); if (VT.turn.counts(t)) t.mv = (t.mv || 0) + Math.floor(VT.speedOf(t) / 2); } if (d.free) { const f = VT.fxs.off(x, r.id, d.free); if (f) r.got.push('снято: ' + f.cond); }
  },
  // приёмы оружия 2024 года
  mast(x, A, r, d) {
    const t = x.tok(r.id), F = (n, o, u) => { r.did.fx.push(VT.fxs.give(x, r.id, { name: n, src: A.tok, aid: A.id, bad: 1, ...o, ...VT.fxs.clock({ left: 1, who: 'src', ...u }, A.tok, r.id) })); r.got.push(n); }, k = d.mast.k;
    if (k === 'vex') F('Отвлечение', { on: 'adv', by: A.tok, once: 1 }, { end: 'end', next: 1 }); else if (k === 'sap') F('Ослабление', { my: 'dis', once: 1 }, { end: 'start', next: 1 }); else if (k === 'slow' && r.took.n > 0) F('Замедление', { spd: -10 }, { end: 'start', next: 1 });
    else if (k === 'topple' && r.mt && !r.mt.ok && VT.rules.fits(t, '')) VT.fxs.cond(x, A, r, 'Сбит с ног', { name: d.name, cond: [] }); else if (k === 'push' && VT.rules.fits(t, 'L')) A.ext = { k, id: r.id, n: r.n };
    else if (k === 'cleave' && !A.cleft) { const L = this.beside(x, A, r, d), c = x.char(A.tok); if (L.length && !(this.now() && c?.turn.cleave === this.now())) A.ext = { k, L }; }
  },
  // «Прорубающее»: кто ещё стоит вплотную к цели и до кого достаёт оружие
  beside(x, A, r, d) { const s = x.s, G = this.grid(s), R = VT.rules, a = x.tok(A.tok), t = x.tok(r.id), sh = !VT.isGm(A.by) && VT.net.sh.get(A.by); return Object.values(s.tokens).filter(q => q.id !== a.id && q.id !== t.id && !q.hid && this.foes(a, q) && !this.out(q) && R.dist(G, t, q) <= 5.5 && !this.look(s, a, q, d).out && (!sh || sh.has(`scenes/${A.sid}/tokens/${q.id}`))).map(q => q.id); },
  // продолжение приёма предлагаем кнопкой тому, кто бил
  ext(A) {
    const e = A.ext; if (!e || A.st !== 'done') return 0; delete A.ext; const o = { k: 'ext', sid: A.sid, tok: A.tok, id: A.id, m: e.k, ref: A.ds[0].ref }; if (e.k === 'cleave') { A.left = { ref: o.ref, parts: [o.ref], only: e.L, now: this.now() }; o.L = e.L; } else { A.push = { id: e.id, now: this.now() }; o.n = e.n; }
    if (VT.isGm(A.by)) this.extend(o); else VT.net.to(A.by, o); return 1;
  },
  extend(o) {
    const t = o.sid === VT.sid && VT.s?.tokens[o.tok]; if (!t) return; const q = o.m === 'cleave' && o.L.length === 1 && VT.s.tokens[o.L[0]];
    const who = q && (VT.host ? VT.mob.alias(q) : q.name), z = o.m === 'push' ? Object.values(VT.s.tokens).find(k => k.name === o.n) : q;
    VT.asks.put({ id: 'ext' + o.id, sid: o.sid, kind: 'ext', h: o.m === 'push' ? 'Отталкивающее' : 'Прорубающее', s: o.m === 'push' ? `${o.n}: можно оттолкнуть на 10 фт` : who ? `Можно задеть ещё одного: ${who}` : 'Можно задеть ещё одного рядом с целью', by: 'Приём оружия', im: z ? [VT.imgOf(z), VT.stage.ringOf(z)] : null, no: 'Не надо', yes: o.m === 'push' ? 'Оттолкнуть' : 'Ударить', run: () => { if (o.m === 'push') VT.act('atk', { sid: o.sid, tok: o.tok, push: o.id }); else if (q) VT.act('atk', { sid: o.sid, tok: o.tok, ref: o.ref, tg: o.L, more: o.id, ms: Anim.diceT }); else VT.aim.more({ ...o, n: 1, parts: [o.ref], only: o.L }); } });
  },
  // «Отталкивающее»: прямо от бьющего, до стены, края карты или другой фишки
  shove(p, by) {
    const A = this.acts.get(p.push), o = A?.push, s = A && VT.w.scenes[A.sid], a = s?.tokens[A.tok], t = s?.tokens[o?.id]; if (!o || !a || !t || p.tok !== A.tok || !VT.owns(a, by)) return; delete A.push; if (o.now !== this.now()) return VT.no(by, 'Поздно: ход уже сменился');
    const G = this.grid(s), S = VT.sightOf(s), g = G.s, ft = s.grid.dist || 5, n = Math.max(1, Math.round(10 / ft)); let dx = t.x - a.x, dy = t.y - a.y; const m = G.t === 'sq' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.hypot(dx, dy); if (!m) return; dx /= m; dy /= m;
    for (let k = n; k > 0; k--) {
      const [x, y] = G.snap(t.x + dx * g * k, t.y + dy * g * k, t.n || 1); if (x < 0 || y < 0 || x > s.w || y > s.h || (x === t.x && y === t.y) || S.wall(t.x, t.y, x, y)) continue; const w = q => ((q.n || 1) + (t.n || 1)) * g * .5 - g * .2; if (Object.values(s.tokens).some(q => q.id !== t.id && !this.out(q) && Math.abs(q.x - x) < w(q) && Math.abs(q.y - y) < w(q))) continue;
      return VT.patch([[VT.sp(A.sid, 'tokens', t.id, 'x'), x], [VT.sp(A.sid, 'tokens', t.id, 'y'), y]], { undo: 'толчок: ' + t.name, path: { [t.id]: [[t.x, t.y], [x, y]] }, by });
    }
    VT.no(by, 'Отталкивать некуда');
  },
  hurt(x, A, r, n, all = n) {
    const id = r.id, h = x.hp(id), c = x.char(id), t = x.tok(id); if (!h || !h.max) return;
    if (c && h.cur <= 0) { const k = r.res === 'crit' ? 2 : 1; c.death = { s: c.death?.s || 0, f: n >= h.max ? 3 : Math.min(3, (c.death?.f || 0) + k) }; r.got.push(c.death.f >= 3 ? 'погибает' : 'провал спасброска от смерти'); return; }
    const q = VT.rules.hurt(h, n); x.hp(id, { cur: q.cur, tmp: q.tmp }); r.did.lost = q.lost; const conc = c ? c.conc?.name : t.conc;
    if (q.cur <= 0) { r.dn = 1; if (c) { if (q.over >= h.max) { c.death = { s: 0, f: 3 }; r.got.push('погибает сразу'); } if (VT.cfg('zero') && !x.cond(id).includes('Без сознания')) x.cond(id, [...c.conditions, 'Без сознания']); } if (conc) { VT.fxs.drop(x, id, r.did); r.got.push('концентрация прервана: ' + conc); } this.fall(x, id); delete r.cc; return; }
    if (!conc || VT.cfg('concAsk') === 'off') { delete r.cc; return; } const dc = VT.rules.concDc(all); if (r.cc?.name === conc && r.cc.n != null) { r.cc.dc = dc; r.cc.ok = r.cc.n >= dc; } else if (!(r.cc?.wait && r.cc.dc === dc)) r.cc = { ...this.save(x, id, { ab: 'con', dc }, { conc: 1 }), name: conc }; if (r.cc.ok === false) { VT.fxs.drop(x, id, r.did); r.got.push('концентрация прервана: ' + conc); }
  },
  // упавший больше никого не держит
  fall(x, id) { for (const q of Object.values(x.s.tokens)) for (const f of (x.T.get(q.id)?.t || q).fx || []) if (f.src === id && f.cond === 'Схвачен') VT.fxs.off(x, q.id, f.id); },
  wake(x, id) { const c = x.char(id); if (c && c.conditions.includes('Без сознания')) VT.fxs.conds(x, id, x.cond(id).filter(n => n !== 'Без сознания')); },

  // записать всё, что уже известно; кто ждёт спасброска игрока, останется в карточке
  apply(A) {
    const s = VT.w.scenes[A.sid]; if (!s || A.st === 'off') return; const was = this.snap(A), x = new VT.Tx(A.sid), L = A.rows.filter(r => !r.done && (!r.sv?.wait || (A.ds[r.k].hit && !r.part))); for (const r of L) this.land(x, A, r); A.log.push(...x.since()); A.st = A.rows.some(r => !r.done) ? 'wait' : 'done';
    const ok = (L.length > 0 || !A.rows.length) && this.commit(x, A, this.label(A), was); this.words(A, L, ok); this.sync(A); for (const r of A.rows) { if (r.sv?.wait && !r.asked) this.ask(A, r); if (r.cc?.wait && !r.asked2) this.ask(A, r, 1); } if (A.st === 'done' && (A.ds[0].en === 'shield' || A.ds[0].parry)) this.parry(A, A.ds[0].long ? 0 : A.ds[0].parry); A.late = this.ext(A); if (A.st === 'done' && !A.gu) { A.gu = 1; if (this.guard(A)) A.late = 1; } this.after(A);
  },
  after(A) {
    const a = VT.w.scenes[A.sid]?.tokens[A.tok], T = VT.turn; if (!a || A.rows.some(r => !r.done || r.cc?.wait)) return; if (A.left && !A.left.only && A.st === 'done') { const o = { k: 'more', id: A.id, tok: A.tok, ref: A.left.ref, n: A.left.parts?.length || A.left.rays, parts: A.left.parts, sid: A.sid }; if (VT.isGm(A.by)) VT.aim.more(o); else VT.net.to(A.by, o); return; }
    if (T.on(a) && T.spent(a) && VT.cfg(a.side === 'pc' ? 'endPc' : 'endMob') === 'auto') { const id = T.cur().id; setTimeout(() => { if (T.cur()?.id === id && this.acts.get(A.id)?.st === 'done') VT.act('turn', { to: 'next', id, sid: A.sid }); }, A.late ? 9000 : 1500); }
  },
  // «Щит» и «Парирование» действуют на тот удар, на который ими ответили. add — прибавка только против него
  parry(A, add = 0) {
    const L = [...this.acts.values()].reverse().find(q => q !== A && q.sid === A.sid && q.st !== 'off' && A.at - q.at < 18e4 && q.rows.some(r => r.id === A.tok && (r.res === 'hit' || r.res === 'crit' || q.ds[r.k].en === 'magic missile'))); if (!L) return; const ac = this.ac(new VT.Tx(A.sid), A.tok) + (add || 0), my = r => r.id === A.tok && r.x !== 0;
    if (A.ds[0].parry && L.rows.some(r => my(r) && r.hit && (r.hit.r === 20 || r.hit.n >= ac + r.cov))) VT.tell(A.by, L.rows.some(r => my(r) && r.hit?.r === 20) ? 'Крит не отбить' : `Не помогло: ${Math.max(...L.rows.filter(my).map(r => r.hit?.n || 0))} против КД ${ac}`);
    if (L.rows.some(r => my(r) && (L.ds[r.k].en === 'magic missile' || (r.hit && r.hit.r !== 20 && r.hit.n < ac + r.cov)))) this.edit(L, () => { for (const r of L.rows) if (my(r)) { if (L.ds[r.k].en === 'magic missile') r.x = 0; else if (r.hit && r.hit.r !== 20) { r.ac = ac + r.cov; if (r.hit.n < r.ac) r.res = 'miss'; } } });
  },
  label: A => `${A.title}: ${[...new Set(A.rows.map(r => r.n))].slice(0, 2).join(', ')}${new Set(A.rows.map(r => r.id)).size > 2 ? ' и другие' : ''}`.replace(/: $/, ''),
  snap: A => JSON.stringify(A),
  commit(x, A, label, was) { if (!A.h) was = null; const h0 = A.h; A.h = 1; const now = this.snap(A), ok = x.done(label, { by: A.by, grp: 'act' + A.id, act: { id: A.id, was, now } }); if (!ok) A.h = h0; if (!ok) { const h = VT.hist.undo.at(-1); if (h?.act?.id === A.id) h.act.now = now; } x.says.forEach(q => VT.chat.gm(q)); return ok; },
  // слова и числа над фишками
  words(A, L, ok) { VT.snd?.strike(A, L, ok); for (const r of L) { if (r.now > 0 && ok && !VT.w.actors[VT.w.scenes[A.sid].tokens[r.id]?.actor]?.char) VT.fx(A.sid, r.id, -r.now); else if (r.hl && !VT.w.actors[VT.w.scenes[A.sid].tokens[r.id]?.actor]?.char) VT.fx(A.sid, r.id, r.hl); else if (!r.took?.n && r.hit && !this.good(r)) this.word(A.sid, r.id, r.ck ? 'не вышло' : 'мимо'); else if (!r.took?.n && r.sv?.ok) this.word(A.sid, r.id, 'спасся'); } },
  word(sid, id, s) { if (sid === VT.sid) VT.stage.float(id, s, '#efe6d2'); if (VT.net.on) for (const [pid, sh] of VT.net.sh) if (sh.has(`scenes/${sid}/tokens/${id}`)) VT.net.to(pid, { k: 'fx', sid, id, s }); },

  /* ================= отмена и правка ================= */
  // вернуть значение к прежнему, сохранив то, что поменялось уже после: числа — на разницу, списки — по именам и ид
  back(cur, was, now) {
    const J = JSON.stringify, key = q => q && typeof q === 'object' ? q.id : q; if (J(cur) === J(now)) return VT.clone(was); if (typeof cur === 'number' && typeof now === 'number') return cur + ((was ?? 0) - now);
    if (Array.isArray(now) || Array.isArray(was)) {
      const C = cur || [], N = now || [], W = was || []; if ([...C, ...N, ...W].some(q => q && typeof q === 'object' && q.id == null)) return C.map((q, i) => i in N || i in W ? this.back(q, W[i], N[i]) : q);
      const has = (L, q) => L.find(z => key(z) === key(q)), out = C.filter(q => has(W, q) || !has(N, q)).map(q => { const a = has(W, q), b = has(N, q); return a && b && typeof q === 'object' ? this.back(q, a, b) : q; }); for (const q of W) if (!has(N, q) && !has(out, q)) out.push(VT.clone(q)); return out;
    }
    if (cur && now && typeof cur === 'object' && typeof now === 'object') { const o = { ...cur }; for (const k of new Set([...Object.keys(now), ...Object.keys(was || {})])) { const v = this.back(cur[k], was?.[k], now[k]); if (v === undefined) delete o[k]; else o[k] = v; } return o; } return cur;
  },
  revert(x, L) {
    for (const [path, was, now] of [...L].reverse()) {
      const k = path.split('/'), pc = k[0] === 'actors', o = pc ? x.sheet(k[1]) : x.tok(k[3]), f = pc ? k[3] : k[4]; if (!o) continue;
      if (f === 'hp') { const max = pc ? num(calc(o).val.hpmax) || 0 : (o.hp?.max ?? 0), N = h => h && { ...h, cur: isNaN(num(h.cur)) ? max : num(h.cur), ...(pc ? { temp: num(h.temp) || 0 } : {}) }, v = this.back(N(o.hp), N(was), N(now)); if (!v) continue; v.cur = clamp(v.cur, 0, max); if (pc) { if (v.cur >= max) v.cur = null; v.temp = Math.max(0, v.temp); } else v.tmp = Math.max(0, v.tmp || 0); o.hp = v; continue; }
      const v = this.back(o[f], was, now); if (v === undefined) delete o[f]; else o[f] = v;
    }
  },
  cancel(id) {
    const A = this.acts.get(id); if (!A || A.st === 'off') return; const top = VT.hist.undo.at(-1); if (top?.act?.id === id && top.act.was === null) return VT.undo();
    const was = this.snap(A), x = new VT.Tx(A.sid); this.revert(x, A.log); this.revert(x, A.pay); A.log = []; A.pay = []; A.st = 'off'; x.done('отмена: ' + A.title, { act: { id, was, now: this.snap(A) } }); this.sync(A); toast('Отменено: ' + A.title);
  },
  // правка ведущего: возвращаем сделанное, меняем строку и записываем заново
  edit(A, f) {
    if (!A || A.st === 'off') return; const was = this.snap(A), x = new VT.Tx(A.sid), hp = r => x.hp(r.id)?.cur, old = A.rows.map(r => VT.w.scenes[A.sid].tokens[r.id]?.hp?.cur); this.revert(x, A.log); const M = x.mark(); f(x); for (const r of A.rows) if (r.done || r.part) { r.part = 0; this.land(x, A, r); } A.log = x.since(M);
    x.done('правка: ' + this.label(A), { act: { id: A.id, was, now: this.snap(A) } }); A.rows.forEach((r, i) => { const d = hp(r) - old[i]; if (d && !x.char(r.id) && A.rows.findIndex(q => q.id === r.id) === i) VT.fx(A.sid, r.id, d); }); this.sync(A); for (const r of A.rows) if (r.cc?.wait && !r.asked2) this.ask(A, r, 1); if (A.st === 'hit' && !this.owes(A)) this.end(A);   // «Щит» или ведущий превратили попадание в промах: урона нет
  },
  // Ctrl+Z и Ctrl+Y: карточка идёт вслед за историей
  restore({ id, was, now }, redo) { const q = redo ? now : was, A = JSON.parse(q || now), old = this.acts.get(id); if (!q) A.st = 'off'; else if (A.st === 'roll') A.st = 'ask'; if (A.st === 'hit') A.dm = -1; if (old) { A.ow = old.ow; A.sent = old.sent; A.to = old.to; A.rows.forEach((r, i) => { for (const k of ['asked', 'asked2']) if (old.rows[i]?.[k]) r[k] = 1; }); } this.acts.set(id, A); this.sync(A); },

  /* ================= спасброски игроков ================= */
  ask(A, r, conc) {
    const t = VT.w.scenes[A.sid]?.tokens[r.id], a = VT.actorOf(t), z = conc ? r.cc : r.sv; if (!a?.owner) return; r[conc ? 'asked2' : 'asked'] = 1;
    VT.chat.send({ kind: 'ask', act: A.id, q: `${A.id}:${r.i}${conc ? 'c' : ''}`, k: 'save_' + z.ab, label: conc ? 'Удержать концентрацию' : `Спасбросок ${VT.deed.ABN[z.ab]}`, sub: conc ? z.name : A.hid && A.sd !== 'pc' ? this.DARK : A.sub && A.rows[r.i].again ? A.title + ', ' + A.sub : A.title, adv: VT.rules.mix(VT.rules.saveWhy(z.ab, t).map(q => q[0])), plus: z.cov || 0, to: [a.owner] });
  },
  // ждут ли ещё этот бросок: удар могли отменить или отбить
  due(r) {
    const m = /^(\w+):(\d+)(c?)$/.exec(r.q || ''); if (!m) return true; if (VT.host) { const q = this.acts.get(m[1])?.rows[+m[2]]; return !!(m[3] ? q?.cc : q?.sv)?.wait; }
    const v = this.upd.get(m[1]) || Room.log.find(z => z.kind === 'act' && z.q === m[1])?.v, q = v?.r?.find(z => z.i === +m[2]); return v?.c ? false : !q || !!(m[3] ? q.cc : q.sv)?.w;
  },
  // игрок бросает
  answer(r) {
    const C = VT.chat, c = VT.hero.c, R = App.R, k = r.k; if (!this.due(r)) return C.unpop(r.q); if (!c || C.log().some(q => q.re === r.q && q.pid === VT.me)) return; const W = VT.deed.auto(c, R, k).map(q => q[0]); if (r.adv) W.push(r.adv); const q = VT.rules.d20((num(rollVal(R, k)) || 0) + (+r.plus || 0), VT.rules.mix(W), (R.fxd?.[k] || []).join(''));
    C.re = r.q; try { Anim.dice(r.label, this.tray(q.dice), q.mod, q.n, [r.sub, q.adv && (q.adv === 'adv' ? 'преимущество' : 'помеха')].filter(Boolean).join(', ')); } finally { C.re = ''; } C.unpop(r.q); VT.draw('side');
  },
  // ответ пришёл ведущему
  got(r) { const m = /^(\w+):(\d+)(c?)$/.exec(r.re || ''), A = m && this.acts.get(m[1]), q = A?.rows[+m[2]], z = q && (m[3] ? q.cc : q.sv), t = A && VT.w.scenes[A.sid]?.tokens[q?.id]; if (!z?.wait || A.st === 'off' || !t || !VT.owns(t, r.pid)) return; const D = (r.dice || []).find(d => +d.f === 20 && !d.x); this.fate(A, q, !!m[3], { n: +r.total || 0, r: +D?.r || 0, dice: r.dice }); },
  fate(A, r, conc, v) {
    const z = conc ? r.cc : r.sv; Object.assign(z, v, { wait: 0 }); z.ok = z.n >= z.dc; if (!conc) return this.apply(A); const was = this.snap(A), x = new VT.Tx(A.sid); if (!z.ok) { r.did ||= { fx: [], cond: [] }; VT.fxs.drop(x, r.id, r.did); r.got.push('концентрация прервана: ' + z.name); A.log.push(...x.since()); } this.commit(x, A, 'концентрация: ' + r.n, was); this.sync(A); this.after(A);
  },
  // игрок отошёл от стола: ведущий бросает за него
  forHim(A, r, conc) { const x = new VT.Tx(A.sid), z = conc ? r.cc : r.sv, v = this.save(x, r.id, z, { cov: z.cov }, true); this.fate(A, r, conc, { n: v.n, r: v.r, dice: v.dice }); },
  // повторный спасбросок в конце хода
  again(x, id) { const L = (x.tok(id)?.fx || []).filter(f => f.sv).map(f => f.id), sid = x.sid; if (L.length) setTimeout(() => this.repeat(sid, id, L), 0); },
  repeat(sid, id, L) {
    const s = VT.w?.scenes[sid]; for (const f of (s?.tokens[id]?.fx || []).filter(q => L.includes(q.id))) {
      this.solo(sid, id, { title: f.cond || f.name, sub: 'спасбросок в конце хода', again: f.id, S: f.sv });
    }
  },
  solo(sid, id, { title, sub, again, S, o }) {
    const x = new VT.Tx(sid), t = x.tok(id); if (!t) return; const a = VT.actorOf(t), A = { id: uid(), at: Date.now(), sid, tok: id, aid: a?.char ? t.actor : '', by: VT.me, name: a?.char ? a.name : VT.mob.alias(t), img: VT.imgOf(t), side: t.side, title, sub, ds: [{ dmg: [], cond: [], more: [], name: title }], dmg: [], pay: [], log: [], st: 'roll', pc: !!a?.char, hid: !!t.hid, rows: [{ i: 0, id, n: t.name, im: VT.imgOf(t), sd: t.side, k: 0, x: 1, got: [], again, sv: this.save(x, id, S, o) }] }; this.acts.set(A.id, A); this.apply(A);
  },
  /* хиты изменили руками: падение и концентрация считаются так же, как от удара. C — кого потом спросить */
  struck(x, id, n, C) { const h = x.hp(id), c = x.char(id), conc = c ? c.conc?.name : x.tok(id).conc; if (h.cur <= 0) { if (c && VT.cfg('zero') && !x.cond(id).includes('Без сознания')) x.cond(id, [...c.conditions, 'Без сознания']); if (conc) VT.fxs.drop(x, id); this.fall(x, id); } else if (conc && VT.cfg('concAsk') !== 'off') C.push([id, n, conc]); },
  conc(sid, id, n, name) { this.solo(sid, id, { title: 'Концентрация: ' + name, sub: 'урон ' + n, again: 'conc', S: { ab: 'con', dc: VT.rules.concDc(n) }, o: { conc: 1 } }); },

  /* ================= кубы на экране ================= */
  tray: L => L.map(d => ({ f: d.f, r: d.r, ...(d.x ? { col: '#55525c' } : d.c ? { col: d.c } : {}), ...(d.k ? { k: d.k } : {}) })),
  // ph: 1 — только попадание, 2 — только урон, иначе всё
  throws(A, ph, gm = true) {
    const L = [], H = A.rows.filter(r => r.hit), one = H.length === 1, nm = A.title, P = [...A.rows.filter(r => this.good(r)).flatMap(r => [...(r.parts || []), ...(r.sp || [])]), ...A.dmg.flat().filter(Boolean)], sum = Q => Q.reduce((a, p) => a + p.n, 0), col = p => p.dice.map(d => ({ ...d, c: DMG[p.type]?.col || '' }));
    if (H.length && ph !== 2) L.push({ label: H[0].ck ? `${nm}: ${A.ds[0].check.n}` : nm + ': попадание', dice: H.flatMap(r => r.hit.dice.map(q => ({ ...q, k: r.res }))), mod: one ? H[0].hit.mod : 0, total: H.slice(0, 5).map(r => r.hit.n).join(', '), note: one && H[0].id !== A.tok ? this.pub(A, gm).r[0]?.n || '' : '', out: one ? { k: H[0].res, ...(H[0].ck ? { t: this.good(H[0]) ? 'Успех' : 'Провал' } : {}), vs: H[0].ck ? 'Сл ' + H[0].ac : (v => v != null ? 'КД ' + v : '')(this.pub(A, gm).r[0]?.ac) } : { k: H.some(this.good) ? 'hit' : 'miss', t: H.some(this.good) ? `Попало ${H.filter(this.good).length} из ${H.length}` : 'Все мимо' } }); const S = A.rows.length === 1 && ph !== 1 && A.rows[0], z = S && !S.hit && S.sv && !S.sv.wait && !S.sv.auto && S.sv.dice?.length && this.pub(A, gm).r[0];
    if (z?.sv?.d) L.push({ label: `${z.n}: спасбросок ${VT.deed.ABN[z.sv.ab] || ''}`, dice: S.sv.dice, mod: S.sv.mod, total: S.sv.n, note: '', out: { k: z.sv.ok ? 'hit' : 'miss', t: z.sv.ok ? 'Спасся' : 'Не спасся', vs: z.sv.dc ? 'Сл ' + z.sv.dc : '' } }); if (ph === 1) return L; if (P.length) L.push({ label: nm + ': урон', dice: P.flatMap(col), mod: P.reduce((a, p) => a + p.mod, 0), total: sum(P), note: [...new Set(P.map(p => p.type).filter(Boolean))].join(', ') });
    for (const [q, n] of [[A.heal, 'лечение'], [A.tmp, 'временные хиты']]) if (q) L.push({ label: nm + ': ' + n, dice: q.dice, mod: q.mod, total: q.n, note: '' }); return L;
  },
  step: (n, [d, g] = [0, 0]) => d ? d + g * Math.min(8, n) + 420 : 0,
  time(L, t) { t = Array.isArray(t) ? [clamp(+t[0] || 0, 0, 1500), clamp(+t[1] || 0, 0, 200)] : [0, 0]; return Math.min(6000, L.reduce((a, q) => a + this.step(q.dice.length, t), 0)); },
  async show(L) { for (const q of (L || []).slice(0, 4)) { VT.chat.mute = true; try { Anim.dice(String(q.label), this.tray(q.dice.slice(0, 60)), +q.mod || 0, /^[\d, −-]+$/.test(q.total) ? q.total : '', String(q.note || ''), q.out); } finally { VT.chat.mute = false; } const ms = this.step(q.dice.length, Anim.diceT); if (ms) await new Promise(ok => setTimeout(ok, ms)); if (!VT.on) return; } },

  /* ================= карточка ================= */
  /* что видно в ленте. full — ведущему: всё; игрокам — по настройкам, чужие секреты не уходят */
  pub(A, full) {
    const C = VT.w.cfg, s = VT.w.scenes[A.sid], foe = A.side === 'foe' || A.side === 'neutral', see = full || !foe || C.mobRoll === 'all', num0 = h => ({ t: h.n, m: h.mod, d: (h.dice || []).slice(0, 6) }), v = { n: A.title, s: A.sub || '', ...(A.lib ? { l: A.lib } : {}), ...(A.st === 'off' ? { c: 1 } : A.st === 'ask' ? { q: 1 } : A.st === 'hit' && A.dm < 0 ? { hq: A.by } : {}), ...(!A.rows.length && A.ds[0] && VT.fxs.bare(A.ds[0]) ? { z: 1 } : {}), r: [] };
    for (const r of A.rows.slice(0, 40)) {
      const t = s?.tokens[r.id] || {}, d = A.ds[r.k] || {}, bad = r.sd === 'foe' || r.sd === 'neutral', info = full || !bad || C.showAc; if (!full && t.hid) continue; const q = { i: r.i, n: full || !this.anon({ ...t, side: r.sd }) ? r.n : 'Противник', im: t.id ? VT.imgOf(t) : r.im || '', sd: r.sd };
      if (!full && q.n === 'Противник' && !t.img) q.im = VT.letter({ ...t, name: '?' }); if (A.ds.length > 1) q.w = d.name; if (r.cnt) q.cnt = r.cnt; if (r.hit) { q.h = r.res; if (r.ck) q.ck = 1; if (see) Object.assign(q, num0(r.hit)); if (r.adv) q.a = r.adv; if (info) q.ac = r.ac; }
      if (r.sv) q.sv = { ab: r.sv.ab, w: r.sv.wait ? 1 : 0, ok: r.sv.ok ? 1 : 0, ...(r.sv.auto ? { au: 1 } : {}), ...(full || !foe ? { dc: r.sv.dc } : {}), ...(!r.sv.wait && (full || !bad || C.mobRoll === 'all') ? { t: r.sv.n, d: (r.sv.dice || []).slice(0, 4), m: r.sv.mod } : {}) };
      const own = r.hit || r.parts?.length || r.add?.length; if (r.done || r.part) { const P = [...(r.hit && !this.good(r) ? [] : [...(r.parts || []), ...(r.sp || []), ...(r.add || [])]), ...(r.hit ? [] : A.dmg[r.k] || [])]; if (r.took?.n || P.length) { q.dm = info || C.hpFoe === 'all' ? r.took?.n || 0 : Math.floor(P.reduce((a, p) => a + p.n, 0) * (!r.hit && r.sv?.ok ? .5 : 1) * (r.x ?? 1)); q.dt = (r.took?.list || []).map(z => [z.type, info ? z.n : z.was, info ? z.k : '']); if (see && own && P.length) q.dd = P.flatMap(p => (p.dice || []).map(z => ({ ...z, c: DMG[p.type]?.col || '' }))).slice(0, 14); } if (r.hl) q.hl = r.hl; if (r.tp) q.tp = r.tp; if (r.got?.length) q.g = r.got.slice(0, 6); if (r.dn) q.dn = 1; }
      if (r.cc && !r.dn) q.cc = { n: r.cc.name, w: r.cc.wait ? 1 : 0, ok: r.cc.ok ? 1 : 0, ...(full || !bad ? { t: r.cc.n, dc: r.cc.dc } : {}) };
      if (full) { const W = [...(r.why || []), ...(r.sv?.why || [])].map(z => [z[0], z[1]]); if (r.cov) W.push(['', VT.rules.COVER[r.cov] + (r.by && r.cov === 2 ? ': ' + r.by : '')]); if (r.far) W.push(['', `дальше предела: ${VT.fmtFt(r.dist)} из ${VT.fmtFt(r.far)} фт`]); if (r.x !== 1) W.push(['', 'урон ×' + ({ .5: '½' }[r.x] || r.x)]); if (W.length) q.y = W; if (t.hid) q.hi = 1; } v.r.push(q);
    }
    // действие без итога по целям: Рывок, заклинание «для истории», ярость. Одна строка вместо карточки
    const d0 = A.ds[0], q0 = v.r[0]; if (A.ds.length === 1 && d0.self && v.r.length === 1 && !q0.h && !q0.sv && q0.dm == null && !q0.hl && !q0.tp && (q0.g || []).every(g => g === d0.name)) { v.p = 1; v.r = []; const t = d0.std ? d0.note : full || !foe ? A.text : ''; if (t) v.x = String(t).slice(0, full ? 4000 : 1200); }
    const all = A.dmg.flat().filter(Boolean); if (see && all.length) { v.dd = all.flatMap(p => (p.dice || []).map(z => ({ ...z, c: DMG[p.type]?.col || '' }))).slice(0, 24); v.ds = all.map(p => [p.n, p.type]); } if (see && A.heal?.dice?.length && v.r.length > 1) v.dd = A.heal.dice.slice(0, 24);
    if (full && A.left && !A.left.only && !/^(hit|roll)$/.test(A.st)) v.left = A.left.parts?.length || A.left.rays; return v;
  },
  DARK: 'Нападение',
  felt: A => A.rows.some(r => r.sd === 'pc' && (r.took?.n || r.sv || r.got?.length || r.res === 'hit' || r.res === 'crit')),
  dark(A, v) { if (!A.hid) return v; const { dd, ds, l, x, p, ...o } = v; return { ...o, n: this.DARK, s: '', r: v.r.map(({ w, t, m, d, a, dd, dt, g, ...q }) => ({ ...q, ...(g ? { g: g.filter(s => VT.CI[s]) } : {}) })) }; },
  fit(v) { const big = () => JSON.stringify(v).length > 7600; if (big() && v.x) v.x = v.x.slice(0, 400); if (big()) delete v.dd; if (big()) for (const r of v.r) { delete r.d; delete r.dd; if (r.sv) delete r.sv.d; } if (big()) for (const r of v.r) delete r.dt; while (v.r.length > 4 && big()) { v.r.pop(); v.mo = (v.mo || 0) + 1; } return v; },
  // положить карточку в ленту или обновить ту, что уже там
  sync(A) {
    this.owing(A);
    const v = this.fit(this.dark(A, this.pub(A))), j = JSON.stringify(v); if (A.st === 'roll' || (A.sent && A.sent === j)) return VT.draw('side', 'pops'); const C = VT.chat, first = !A.sent; A.sent = j;
    if (!first) { const q = C.loc.find(r => r.q === A.id && r.kind === 'act'); if (q) q.v = v; else if (VT.net.on) Room.send({ t: 'roll', roll: { kind: 'upd', q: A.id, v, char: '', ...(A.to ? { priv: true, to: [] } : {}) } }); return VT.draw('side', 'pops'); }
    const to = C.to, mob = !A.pc; A.to = (mob && (to === 'gm' || VT.cfg('mobRoll') === 'none')) || (A.hid && !this.felt(A)) ? 'gm' : ''; C.to = A.to; C.from = A.hid && !A.to ? { name: 'Неизвестный' } : { name: A.name, img: A.img, a: A.aid, by: A.by }; try { C.send({ kind: 'act', q: A.id, v, label: v.n, note: this.line(v) }); } finally { C.to = to; C.from = null; }
  },
  // короткая строка для всплывающей плашки
  line(v) {
    const L = v.r || [], sum = L.reduce((a, r) => a + (r.dm || 0), 0), w = L.filter(r => r.sv?.w).length; if (v.c) return 'Отменено'; if (v.p) return v.s ? v.s[0].toUpperCase() + v.s.slice(1) : ''; if (L.length === 1) { const r = L[0]; return `${r.n}: ${[r.sv?.w ? 'ждём спасбросок' : r.h ? this.res(r.h, r.ck) : r.sv ? r.sv.ok ? 'спасся' : 'не спасся' : '', r.dm && r.dm + ' урона', r.hl && 'лечение ' + r.hl, r.tp && r.tp + ' временных', ...(r.g || []).slice(0, 2), r.dn && 'падает'].filter(Boolean).join(', ') || 'готово'}`; }
    return !L.length ? 'никого не задело' : `целей: ${L.length}${sum ? `, урона ${sum}` : ''}${w ? `, ждём ${w}` : ''}`;
  },
  of(r) { const A = VT.host ? this.acts.get(r.q) : null; return { A, v: A ? this.pub(A, true) : this.upd.get(r.q) || r.v || { r: [] } }; },
  html(r) {
    const { A, v } = this.of(r), R = VT.chat.R, L = v.r || [], few = L.length < 4, die = D => (D || []).map(R.die).join(''), sgn = n => n ? `<span>${n > 0 ? '+' : '−'}${Math.abs(n)}</span>` : '', mark = a => `<i class="${a === 'adv' ? 'up' : 'dn'}" data-tip="${a === 'adv' ? 'Преимущество' : 'Помеха'}"></i>`, on = OPEN.has('fa' + r.q), lib = v.l && VT.deed.lib({ id: v.l, name: v.n }), K = { res: 'сопротивление', vul: 'уязвимость', imm: 'иммунитет' };
    const row = q => {
      const h = this.RES[q.h] ? q.h : '', sv = q.sv, my = sv?.w || q.cc?.w ? VT.chat.log().find(z => z.kind === 'ask' && z.q === `${r.q}:${q.i}${q.cc?.w ? 'c' : ''}` && VT.chat.mineAsk(z)) : null, chip = h ? `<em class="${h}">${this.res(h, q.ck)}</em>` : sv ? sv.w ? '<em class="wait">ждём</em>' : `<em class="${sv.ok ? 'miss' : 'hit'}">${sv.ok ? 'спасся' : 'не спасся'}</em>` : '', amt = q.dm != null && (q.dm || !h || h === 'hit' || h === 'crit') ? `<strong>−${+q.dm || 0}</strong>` : q.hl ? `<strong class="hl">+${+q.hl}</strong>` : q.tp ? `<strong class="tp">+${+q.tp}</strong>` : '';
      const txt = [q.w, h && q.t != null && (q.ac != null ? `${R.n(q.t)} против ${q.ck ? 'Сл' : 'КД'} ${+q.ac}` : `${q.ck ? 'бросок' : 'попадание'} ${R.n(q.t)}`), h && q.t == null && q.ac != null && !q.ck && `КД ${+q.ac}`, sv && !sv.w && (sv.au ? 'проваливает сам' : sv.t != null && `${VT.deed.ABS[sv.ab] || ''} ${R.n(sv.t)}${sv.dc ? ' против Сл ' + +sv.dc : ''}`), sv?.w && `спасбросок ${VT.deed.ABN[sv.ab] || ''}${sv.dc ? ', Сл ' + +sv.dc : ''}`, ...(q.dt || []).filter(z => z[2]).map(z => `${K[z[2]] || ''}: ${z[0]}`), ...(q.g || []), q.cc && (q.cc.w ? `ждём: концентрация «${q.cc.n}»` : q.cc.ok ? `концентрация держится${q.cc.t != null ? ` (${q.cc.t})` : ''}` : ''), q.dn && 'падает'].filter(Boolean);
      const dice = few && (q.d?.length || q.dd?.length || sv?.d?.length) ? `<div class="ch-d">${die(q.d)}${sgn(+q.m || 0)}${q.d?.length && q.dd?.length ? '<i class="fa-s"></i>' : ''}${die(q.dd)}${!q.d?.length && !q.dd?.length ? die(sv.d) + sgn(+sv.m || 0) : ''}</div>` : '';
      return `<div class="fa-r${q.hi ? ' hid' : ''}"${A && A.st !== 'off' ? ` data-a="faRow" data-v="${esc(r.q)}" data-n="${+q.i}" data-menu` : ''}><span class="fa-i" style="--c:${VT.SIDES[q.sd]?.[1] || '#e8dcc0'}">${R.IMG.test(q.im || '') ? VT.assets.tag(q.im) : VT.i('token')}</span><b>${esc(q.n)}${q.cnt ? ` ×${+q.cnt}` : ''}</b>${chip}${amt}<div>${dice}${txt.length ? `<p>${q.a && !(few && q.y?.some(z => z[0])) ? mark(q.a) : ''}${esc(txt.join(', '))}</p>` : ''}${q.y && few ? `<p class="y">${q.y.map(z => `<span>${z[0] ? mark(z[0]) : ''}${esc(z[1])}</span>`).join('')}</p>` : ''}${my ? `<button class="vb sm pri" data-a="chAns" data-v="${esc(my.id)}">${VT.i('d20')}Бросить ${sg(num(rollVal(App.R, my.k)) || 0)}</button>` : A && (sv?.w || q.cc?.w) ? `<button class="vb sm" data-a="faHim" data-v="${esc(r.q)}" data-n="${+q.i}"${sv?.w ? '' : ' data-c="1"'}>${VT.i('d20')}Бросить за игрока</button>` : ''}</div></div>`;
    };
    if (v.c) return `<div class="fa off"><header><b>${esc(v.n)}</b><small>отменено${L.length ? ': ' + esc([...new Set(L.map(q => q.n))].slice(0, 2).join(', ')) : ''}</small></header></div>`;
    const tx = lib?.desc || v.x; return `<div class="fa${v.p ? ' one' : ''}"><header>${tx ? `<button data-a="faText" data-v="${esc(r.q)}">${esc(v.n)}${VT.i('down')}</button>` : `<b>${esc(v.n)}</b>`}${v.s ? `<small>${esc(v.s)}</small>` : ''}${A ? `<button class="vi" data-a="faOff" data-v="${esc(r.q)}" data-tip="Отменить удар" data-sub="Вернёт хиты, состояния и потраченное" aria-label="Отменить удар">${VT.i('undo')}</button>` : ''}</header>${on && tx ? `<p class="fa-t">${esc(tx)}</p>` : ''}${v.dd?.length ? `<div class="ch-d fa-d">${die(v.dd)}${v.ds ? `<span>${esc(v.ds.map(q => `${+q[0]} ${DMG[q[1]]?.s || q[1] || ''}`).join(' + '))}</span>` : ''}</div>` : ''}${L.map(row).join('') || (v.p || v.z ? '' : '<p class="fa-0">Никого не задело</p>')}${v.mo ? `<p class="fa-0">и ещё ${+v.mo}</p>` : ''}${v.q && A ? `<button class="vb pri" data-a="faDo" data-v="${esc(r.q)}">${VT.i('check')}Применить</button>` : v.q ? '<p class="fa-0">Ведущий проверяет итог</p>' : ''}${v.hq && (A || v.hq === VT.me) ? `<button class="vb pri" data-a="faDmg" data-v="${esc(r.q)}">${VT.i('d20')}${A && !VT.isGm(v.hq) ? 'Бросить урон за игрока' : 'Бросить урон'}</button>` : ''}${v.left ? `<button class="vb sm" data-a="faMore" data-v="${esc(r.q)}">${VT.i('target')}Ещё ${+v.left} ${VT.plural(+v.left, 'удар', 'удара', 'ударов')}: выбрать цель</button>` : ''}</div>`;
  },
};
VT.acts.atk = (p, by) => { if (p.push) return VT.fight.shove(p, by); VT.fight.go(p, by).catch(e => { console.error(e); VT.no(by, 'Удар не посчитался, бросьте кубы вручную'); }); };
VT.acts.dmg = ({ act, ms }, by) => { const A = VT.fight.acts.get(act); if (A?.st === 'hit' && (A.by === by || VT.isGm(by))) VT.fight.deal(A, by, ms).catch(e => { console.error(e); VT.no(by, 'Урон не посчитался, бросьте кубы вручную'); }); };

/* меню строки у ведущего: что было не так */
Object.assign(VT.ui.A, {
  faOff(b) { VT.fight.cancel(b.dataset.v); }, faDo(b) { const A = VT.fight.acts.get(b.dataset.v); if (A?.st === 'ask') VT.fight.apply(A); }, faDmg(b) { VT.act('dmg', { act: b.dataset.v, ms: Anim.diceT }); }, dqGo() { VT.fight.owedGo(); }, dqX() { const o = VT.fight.owed.at(-1); if (o) VT.fight.owe({ id: o.id, off: 1 }); }, faText(b) { const k = 'fa' + b.dataset.v; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); VT.draw('side'); }, faMore(b) { const A = VT.fight.acts.get(b.dataset.v); if (A) VT.fight.after(A); },
  faHim(b) { const A = VT.fight.acts.get(b.dataset.v), r = A?.rows[+b.dataset.n]; if (r) VT.fight.forHim(A, r, !!b.dataset.c); },
  faRow(b) {
    const F = VT.fight, id = b.dataset.v, i = +b.dataset.n, get = () => { const A = F.acts.get(id); return [A, A?.rows[i]]; }, [A0, r0] = get(); if (!r0 || A0.st === 'off') return; const U = VT.ui, ch = f => { const [A, r] = get(); if (r) F.edit(A, x => f(r, x, A)); };
    U.menu(b.getBoundingClientRect().left + 30, b.getBoundingClientRect().bottom + 4, () => {
      const [A, r] = get(); if (!r) return ''; const d = A.ds[r.k], more = (d.more || []).filter(q => q.dice), dm = r.took && (r.parts?.length || r.sp?.length || A.dmg[r.k]?.length || A.heal);
      return `<div class="vm-p fa-m"><h5>${esc(r.n)}</h5>${r.hit ? U.seg('res', r.ck ? [['miss', 'Не вышло'], ['hit', 'Вышло']] : [['miss', 'Мимо'], ['hit', 'Попал'], ['crit', 'Крит']], r.res === 'fail' ? 'miss' : r.res) : ''}${r.sv && !r.sv.wait ? U.seg('sv', [['0', 'Не спасся'], ['1', 'Спасся']], r.sv.ok ? '1' : '0') : ''}${dm ? `<h6>${A.heal ? 'Лечение' : 'Урон'}</h6>${U.seg('x', [['0', '0'], ['0.5', '½'], ['1', '×1'], ['2', '×2']], String(r.x ?? 1))}` : ''}${more.length ? `<h6>Добавить урон</h6>` + more.map((q, n) => `<button class="vm-i${(r.add || []).some(z => z.j === n) ? ' on' : ''}" data-a="add" data-v="${n}">${VT.i('plus')}<span>${esc(q.dice)} ${esc(DMG[q.type]?.s || q.type || '')}${q.n ? `<small>${esc(q.n)}</small>` : ''}</span></button>`).join('') : ''}</div>${U.items([...(r.hit ? [['d20', r.ck ? 'Перебросить проверку' : 'Перебросить попадание', 're']] : []), ...(r.sv && !r.sv.wait ? [['d20', 'Перебросить спасбросок', 'rs']] : []), ...(dm ? [['d20', 'Перебросить урон', 'rd', { sub: !r.hit && A.rows.length > 1 ? 'Сразу для всех целей' : '' }]] : []), '-', ['undo', 'Отменить весь удар', 'off']])}`;
    }, {
      add(q) { ch((r, x, A) => { const n = +q.dataset.v, z = A.ds[r.k].more[n]; r.add = (r.add || []).some(y => y.j === n) ? r.add.filter(y => y.j !== n) : [...(r.add || []), { ...F.roll([z], { crit: r.res === 'crit' })[0], j: n }]; }); return 'keep'; },
      re() { ch((r, x, A) => { const d = A.ds[r.k]; r.hit = VT.rules.d20(d.hit.mod, r.adv, d.hit.dice, d.hit.cf); F.judge(r); F.fill(x, A, r); }); return 'keep'; }, rs() { ch((r, x, A) => { const z = F.save(x, r.id, { ...(A.ds[r.k].save || r.sv), ab: r.sv.ab }, { cov: r.sv.cov, magic: A.ds[r.k].magic }, true); r.sv = z; }); return 'keep'; },
      rd() { ch((r, x, A) => { if (r.hit) r.parts = F.hitDmg(x, A, r); else if (A.dmg[r.k]) A.dmg[r.k] = F.roll(A.ds[r.k].dmg, { type: A.type }); else if (A.heal) A.heal = VT.rules.dmg(A.ds[r.k].heal); }); return 'keep'; }, off() { F.cancel(id); },
    }, { w: 250, set(k, v) { ch((r, x, A) => { if (k === 'x') r.x = +v; else if (k === 'sv') r.sv.ok = +v === 1; else { r.res = v; F.fill(x, A, r); } }); this.draw(); } });
  },
});

/* ответы игроков и правки карточек приходят общей лентой */
VT.sub('log', o => {
  if (!VT.on || !VT.w) return; const F = VT.fight; if (o.t === 'cleared') F.upd.clear(); if (o.t === 'welcome') { F.upd.clear(); for (const r of Room.log) if (r.kind === 'upd' && r.v) F.upd.set(r.q, r.v); }
  const r = o.r; if (o.t !== 'roll' || !r) return; if (r.kind === 'upd' && r.pid === VT.gmId() && r.v) { F.upd.set(r.q, r.v); VT.die.seek(r.q, r.v); VT.draw('side', 'pops'); } else if (VT.host && r.re && !r.kind) setTimeout(() => F.got(r), 350);
});
VT.sub('world', () => { const F = VT.fight; if (F.wid !== VT.w?.id) { F.wid = VT.w?.id; F.acts.clear(); F.walls.clear(); F.upd.clear(); F.owed = []; if (!VT.host) for (const r of Room.log) if (r.kind === 'upd' && r.v) F.upd.set(r.q, r.v); } });
// регенерация напоминает о себе: вернуть хиты или нет, решает ведущий
VT.turn.start.push((x, t) => {
  const m = VT.mob.of(t), i = (m?.traits || []).findIndex(f => /^регенерац/.test(VT.deed.low(f.name))), h = x.hp(t.id); if (i < 0 || x.char(t.id) || !h || h.cur >= h.max || h.cur <= 0) return; const tx = VT.deed.text(t, 'mob:t' + i), n = +(tx.match(/(\d+)(?: \([^)]*\))? хит/)?.[1] || 0), sid = x.sid; if (!n) return;
  setTimeout(() => toast(`${t.name}: регенерация, ${n} хитов${/не получал|урон\S* (?:огн|кисл|излуч)/.test(tx) ? '. Есть условие, оно в статблоке' : ''}`, { label: 'Вернуть', run: () => VT.acts.hp({ sid, list: [{ id: t.id, d: n }], undo: 'регенерация: ' + t.name }, VT.me) }), 60);
});
// начало хода моба: d6 на перезарядку
VT.turn.start.push((x, t) => { for (const [k, u] of Object.entries(t.use || {})) if (u.r) { const n = VT.rules.d(6); if (n >= u.r) { t.use = { ...t.use }; delete t.use[k]; x.say(`${t.name}: «${u.n}» снова готово (к6: ${n})`); } } });
