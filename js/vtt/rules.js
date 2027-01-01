/* Правила боя: только расчёт, без экрана, сети и хранения. Проверяется в tools/test/vtt-logic.js.
   Основа — редакция 2024; отличия 2014 года там, где они есть, включает o.old.
   G — сетка (grid.js), a и t — фишки { x, y, n, el, cond, fx }. */
'use strict';
VT.rules = {
  HELPLESS: ['Недееспособен', 'Ошеломлён', 'Парализован', 'Окаменел', 'Без сознания'],
  PHYS: ['дробящий', 'колющий', 'рубящий'],
  helpless(L) { return (L || []).some(c => this.HELPLESS.includes(c)); },
  // преимущество и помеха гасят друг друга, сколько бы их ни было
  mix(L) { const a = L.includes('adv'), d = L.includes('dis'); return a && !d ? 'adv' : d && !a ? 'dis' : ''; },

  /* ---------- место ---------- */
  cells: (G, t) => G.foot(G.tokCell(t.x, t.y, t.n || 1), t.n || 1),
  // расстояние между фишками по ближним клеткам: соседние — 5 фт. Высота идёт как ещё одна сторона
  dist(G, a, b) {
    let d = Infinity; const dz = Math.abs((a.el || 0) - (b.el || 0));
    if (G.t === 'none') d = Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) / G.s - ((a.n || 1) + (b.n || 1)) / 2) * G.ft;
    else { const B = this.cells(G, b).map(c => G.center(...c)); for (const c of this.cells(G, a)) { const [x, y] = G.center(...c); for (const q of B) d = Math.min(d, G.dist(x, y, q[0], q[1])); } }
    return Math.round(Math.max(d, dz) * 10) / 10;
  },
  // от фишки до точки карты
  toPt(G, a, x, y) { if (G.t === 'none') return Math.max(0, Math.hypot(a.x - x, a.y - y) / G.s - (a.n || 1) / 2) * G.ft; return Math.min(...this.cells(G, a).map(c => G.dist(...G.center(...c), x, y))); },
  // точки, по которым проверяется прямая линия: чуть внутри границ, чтобы стена по краю клетки не мешала
  pts(G, t) {
    const n = t.n || 1, k = .44; if (G.t === 'sq') { const h = n * G.s / 2, q = h - G.s * (.5 - k); return [[t.x - q, t.y - q], [t.x + q, t.y - q], [t.x + q, t.y + q], [t.x - q, t.y + q]]; }
    const r = n * G.s * k, o = []; for (let i = 0; i < 6; i++) o.push([t.x + Math.cos(i * Math.PI / 3) * r, t.y + Math.sin(i * Math.PI / 3) * r]); return o;
  },
  /* укрытие по линиям от одного угла атакующего к углам одной клетки цели: берём лучший для атакующего случай.
     clear(x1, y1, x2, y2) — свободна ли линия. → 0 | 2 — наполовину | 5 — на три четверти | 9 — целиком */
  cover(G, clear, a, t) {
    const A = this.pts(G, a), T = G.t === 'sq' ? this.cells(G, t).slice(0, 16).map(c => { const [x, y] = G.center(...c); return this.pts(G, { x, y, n: 1 }); }) : [this.pts(G, t)]; let best = 1;
    for (const p of A) for (const C of T) { const b = C.filter(q => !clear(p[0], p[1], q[0], q[1])).length / C.length; if (b < best) best = b; if (!best) return 0; }
    return best >= 1 ? 9 : best > .5 ? 5 : 2;
  },
  COVER: { 0: '', 2: 'укрытие наполовину', 5: 'укрытие на три четверти', 9: 'полное укрытие' },

  /* ---------- преимущество и помеха атаке ----------
     → [['adv' | 'dis', причина], …]. it, me — видит ли бьющий цель и цель бьющего (false — нет). d — расстояние, ranged — дальняя атака, far — дальше обычной дистанции, near — кто из врагов рядом */
  why({ a, t, d = 5, ranged, far, near, aid, tid, old, type = '', it, me }) {
    const A = a.cond || [], T = t.cond || [], o = [], sees = (a.vis?.blind || a.vis?.true) && d <= Math.max(a.vis.blind || 0, a.vis.true || 0), seen = (t.vis?.blind || t.vis?.true) && d <= Math.max(t.vis.blind || 0, t.vis.true || 0);
    for (const c of ['Ослеплён', 'Испуган', 'Отравлен', 'Сбит с ног', 'Опутан']) if (A.includes(c) && !(c === 'Ослеплён' && sees)) o.push(['dis', 'сам: ' + c]);
    if (!old && A.includes('Схвачен')) { const g = (a.fx || []).find(f => f.cond === 'Схвачен' && f.src); if (g && g.src !== tid) o.push(['dis', 'сам: Схвачен']); }
    if (A.includes('Невидим') && !seen) o.push(['adv', 'сам: Невидим']);
    for (const c of ['Ослеплён', 'Опутан', 'Ошеломлён', 'Парализован', 'Окаменел', 'Без сознания']) if (T.includes(c)) o.push(['adv', 'цель: ' + c]);
    if (T.includes('Невидим') && !sees) o.push(['dis', 'цель: Невидим']);
    if (T.includes('Сбит с ног')) o.push(d <= 5.5 ? ['adv', 'цель: Сбит с ног'] : ['dis', 'цель лежит далеко']);
    if (it === false && !T.includes('Невидим') && !A.includes('Ослеплён')) o.push(['dis', 'цели не видно']); if (me === false && !A.includes('Невидим') && !T.includes('Ослеплён')) o.push(['adv', 'цель не видит удара']);
    if (ranged && far) o.push(['dis', 'дальше обычной дистанции']);
    if (ranged && near) o.push(['dis', `рядом враг: ${near}`]);
    for (const f of a.fx || []) if (f.my) o.push([f.my, f.name]);
    for (const f of t.fx || []) if (f.on && (!f.by || f.by === aid) && (!f.from || f.from.includes(type.toLowerCase())) && !(f.k === 'dodge' && this.helpless(T))) o.push([f.on, f.name]);
    return o;
  },
  // попадание рядом с беспомощной целью всегда критическое
  sure(T, d) { return d <= 5.5 && (T || []).some(c => c === 'Парализован' || c === 'Без сознания'); },
  // состояния, которые сами проваливают спасброски Силы и Ловкости
  fails(ab, T) { return (ab === 'str' || ab === 'dex') && (T || []).some(c => ['Парализован', 'Окаменел', 'Ошеломлён', 'Без сознания'].includes(c)); },
  saveWhy(ab, t) { const o = []; if (ab === 'dex' && (t.cond || []).includes('Опутан')) o.push(['dis', 'Опутан']); for (const f of t.fx || []) if (f.k === 'dodge' && ab === 'dex' && !this.helpless(t.cond)) o.push(['adv', f.name]); return o; },

  /* ---------- кубы ---------- */
  d: f => 1 + Math.floor(Math.random() * f),
  // к20 с преимуществом или помехой; cf — с какого числа крит
  d20(mod, adv = '', bonus = '', cf = 20) {
    const R = adv ? [this.d(20), this.d(20)] : [this.d(20)], r = adv === 'adv' ? Math.max(...R) : adv === 'dis' ? Math.min(...R) : R[0], x = bonus ? rollDice(bonus) : { dice: [], total: 0 };
    return { r, n: r + mod + x.total, mod, adv, crit: r >= cf, fail: r === 1, dice: [{ f: 20, r }, ...(adv ? [{ f: 20, r: R[0] === r ? R[1] : R[0], x: 1 }] : []), ...x.dice.map(d => ({ f: d.f, r: d.r, c: '#7dd3fc' }))] };
  },
  // кости урона при крите: dbl — кубов вдвое больше, max — к броску прибавить максимум, all — удвоить весь урон
  dmg(expr, crit, how = 'dbl') {
    const s = String(expr || '0'), re = /(\d*)([кkdд])(\d+)/gi, r = rollDice(crit && how === 'dbl' ? s.replace(re, (m, n, k, f) => 2 * (+n || 1) + 'к' + f) : s); let t = r.total;
    if (crit && how === 'max') for (const m of s.matchAll(re)) t += (+m[1] || 1) * +m[3]; if (crit && how === 'all') t *= 2; return { n: Math.max(0, t), mod: r.mod, dice: r.dice.map(d => ({ f: d.f, r: d.r })) };
  },
  avg(expr) { let t = 0; for (const m of String(expr || '').replace(/−/g, '-').matchAll(/([+-]?)\s*(?:(\d*)[кkdд](\d+)|(\d+))/gi)) t += (m[1] === '-' ? -1 : 1) * (m[3] ? (+m[2] || 1) * (+m[3] + 1) / 2 : +m[4]); return Math.floor(t); },

  /* ---------- урон ----------
     def: { res, imm, vul, nm: 'res' | 'imm', nmBut }, o: { weapon — удар оружием, magic, mat: серебро или адамантин, all — сопротивление всему } */
  soak(n, type, def = {}, o = {}) {
    const has = k => (def[k] || []).includes(type), nm = this.PHYS.includes(type) && o.weapon && !o.magic && !(def.nmBut && def.nmBut === o.mat), any = k => (def[k] || []).includes('немагическое оружие');
    if (has('imm') || (nm && (def.nm === 'imm' || any('imm')))) return { n: 0, k: 'imm' };
    const r = has('res') || o.all || (nm && (def.nm === 'res' || any('res'))), v = has('vul') || (nm && any('vul')); if (r) n = Math.floor(n / 2); if (v) n *= 2; return { n, k: r && v ? '' : r ? 'res' : v ? 'vul' : '' };
  },
  // части урона → итог: по видам, со спасброском наполовину, сопротивлениями и множителем ведущего
  take(parts, def, o = {}) {
    const by = new Map(); for (const p of parts) by.set(p.type || '', (by.get(p.type || '') || 0) + p.n); const list = []; let sum = 0;
    for (const [type, n] of by) { const q = o.half ? Math.floor(n / 2) : n, s = this.soak(q, type, def, o); list.push({ type, was: n, n: s.n, k: s.k }); sum += s.n; }
    return { n: Math.floor(sum * (o.x ?? 1)), list };
  },
  // хиты после урона: сначала временные. over — сколько осталось сверх нуля
  hurt(h, n) { const tmp = h.tmp || 0, a = Math.min(tmp, n), cur = h.cur - (n - a); return { ...h, tmp: tmp - a, cur: Math.max(0, cur), lost: a + Math.min(h.cur, n - a), over: Math.max(0, -cur) }; },
  heal(h, n) { const cur = Math.min(h.max, h.cur + n); return { ...h, cur, lost: -(cur - h.cur) }; },
  concDc: n => clamp(Math.floor(n / 2), 10, 30),

  /* ---------- размер ---------- */
  SIZES: { T: .5, S: 1, M: 1, L: 2, H: 3, G: 4 }, SIZE: { M: 'Средний', L: 'Большой', H: 'Огромный' },
  fits(t, max) { return !max || (t.n || 1) <= (this.SIZES[max] || 9) + .01; },

  /* ---------- сколько действует ----------
     Из текста способности → { left, who: 'src' | 'tgt' — чьи ходы считаем, end: 'start' | 'end', next: «следующего хода», save: повторяет спасбросок } или null */
  dur(s) {
    s = String(s || '').toLowerCase().replace(/ё/g, 'е').split(/(?<=[.;!])\s+/).filter(q => !/иммун[^.]{0,80}(?:24 час|следующ\S* (?:24|сут))|24 час[^.]{0,80}иммун/.test(q)).join(' '); let o = null; const m = s.match(/до (начала|конца) (?:(своего|его|ее|их) )?следующего (?:своего )?хода( цели)?/), t = s.match(/(?:на|длится|в течение|держится) (\d+ )?(минут|час|раунд)/), now = /до конца (?:этого|текущего|своего|его) хода/.test(s);
    if (m) o = { left: 1, who: m[2] || m[3] ? 'tgt' : 'src', end: m[1] === 'начала' ? 'start' : 'end', next: 1 }; else if (t) { const n = parseInt(t[1]) || 1; o = { left: n * (t[2] === 'час' ? 600 : t[2] === 'минут' ? 10 : 1), who: 'src', end: 'start' }; } else if (now) o = { left: 1, who: 'now', end: 'end' };
    if (/спасброс[^.]{0,70}в конце (?:каждого |всех )?(?:своего |своих |его |ее )?ход|в конце (?:каждого |всех )?(?:своего |своих |его |ее )?ход[^.]{0,70}спасброс/.test(s)) o = { left: 10, who: 'src', end: 'start', ...o, save: 1 };
    return o;
  },
  // длительность заклинания: «Концентрация, вплоть до 1 минуты» → раунды
  rounds(s) { const n = typeof concRounds === 'function' ? concRounds(s) : null; return n && n <= 14400 ? n : null; },
};
