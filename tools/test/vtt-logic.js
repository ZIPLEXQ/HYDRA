/* Проверка расчётов стола без браузера: node tools/test/vtt-logic.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = vm.createContext({ clamp: (v, a, b) => Math.min(b, Math.max(a, v)), console, Math, performance, setTimeout, clearTimeout, crypto: globalThis.crypto, Store: { load: (k, d) => d, save() { return true; } }, structuredClone });
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^const VT = /m, 'globalThis.VT = '), ctx, { filename: f });
for (const f of ['base', 'grid', 'sight']) load(`js/vtt/${f}.js`);
const VT = ctx.VT, rnd = (a, b) => a + Math.random() * (b - a);
let n = 0; const test = (name, f) => { const t = performance.now(); f(); n++; console.log('ok', name, (performance.now() - t).toFixed(1) + ' мс'); };

test('клетка и центр совпадают на всех сетках', () => {
  for (const type of ['sq', 'hexR', 'hexC']) {
    const g = new VT.Grid({ type, size: 87, ox: 13, oy: -7 });
    for (let i = -6; i < 7; i++) for (let j = -6; j < 7; j++) { const c = g.cell(...g.center(i, j)); assert.deepEqual([...c].map(x => x + 0), [i, j].map(x => x + 0), type); }
    for (let k = 0; k < 500; k++) { const x = rnd(-500, 500), y = rnd(-500, 500), c = g.center(...g.cell(x, y)); let ok = Math.hypot(c[0] - x, c[1] - y); for (const nb of g.neighbors(g.cell(x, y))) { const q = g.center(...nb); if (type !== 'sq') assert(Math.hypot(q[0] - x, q[1] - y) >= ok - 1e-6, 'ближайший гекс'); } }
  }
});
test('привязка фишек разного размера', () => {
  const g = new VT.Grid({ size: 100 });
  assert.deepEqual([...g.snap(130, 270, 1)], [150, 250]); assert.deepEqual([...g.snap(130, 270, 2)], [100, 300]);
  assert.deepEqual([...g.snap(130, 270, 3)], [150, 250]); assert.deepEqual([...g.snap(130, 270, .5)], [125, 275]);
  assert.deepEqual([...g.tokCell(...g.tokCenter([4, 5], 3), 3)], [4, 5]); assert.deepEqual([...g.tokCell(...g.tokCenter([4, 5], 2), 2)], [4, 5]);
});
test('расстояния по правилам диагоналей', () => {
  const p = [[50, 50], [350, 450]];   // 3 по горизонтали, 4 по вертикали
  assert.equal(new VT.Grid({ size: 100 }).measure(p).ft, 20);
  assert.equal(new VT.Grid({ size: 100, diag: '5105' }).measure(p).ft, 5 + 5 + 10 + 5 + (0));   // 3 диагонали (5+10+5) и одна прямая
  assert.equal(new VT.Grid({ size: 100, diag: 'man' }).measure(p).ft, 35);
  assert.equal(new VT.Grid({ size: 100 }).measure(p, 1, (i, j) => j >= 2 ? 2 : 1).ft, 5 + 10 + 10 + 10);
  assert.equal(new VT.Grid({ type: 'hexR', size: 100 }).measure([[50, 57], [450, 57]]).ft, 20);
  assert.equal(new VT.Grid({ type: 'none', size: 100 }).measure([[0, 0], [300, 400]]).ft, 25);
});
// случайные стены и сверка с прямым перебором
const brute = (segs, box, x, y, th) => {
  const cx = Math.cos(th), cy = Math.sin(th); let b = Infinity;
  const all = [...segs, [box[0] - 60, box[1] - 60, box[2] + 60, box[1] - 60], [box[2] + 60, box[1] - 60, box[2] + 60, box[3] + 60], [box[2] + 60, box[3] + 60, box[0] - 60, box[3] + 60], [box[0] - 60, box[3] + 60, box[0] - 60, box[1] - 60]];
  for (const [x1, y1, x2, y2] of all) { const sx = x2 - x1, sy = y2 - y1, d = cx * sy - cy * sx; if (Math.abs(d) < 1e-12) continue; const t = ((x1 - x) * sy - (y1 - y) * sx) / d, u = ((x1 - x) * cy - (y1 - y) * cx) / d; if (t > 1e-9 && u >= 0 && u <= 1 && t < b) b = t; }
  return b;
};
const polyRay = (S, th) => { const cx = Math.cos(th), cy = Math.sin(th), P = S.p, m = P.length / 2; let b = Infinity; for (let i = 0; i < m; i++) { const j = (i + 1) % m, x1 = P[2 * i], y1 = P[2 * i + 1], sx = P[2 * j] - x1, sy = P[2 * j + 1] - y1, d = cx * sy - cy * sx; if (Math.abs(d) < 1e-9) continue; const t = ((x1 - S.x) * sy - (y1 - S.y) * sx) / d, u = ((x1 - S.x) * cy - (y1 - S.y) * cx) / d; if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < b) b = t; } return b; };
test('обзор совпадает с прямым перебором (случайные пересекающиеся стены)', () => {
  let bad = 0, all = 0;
  for (let q = 0; q < 60; q++) {
    const box = [0, 0, 2000, 1500], walls = [];
    for (let i = 0; i < 40; i++) { const x = rnd(0, 2000), y = rnd(0, 1500), a = rnd(0, 6.283), l = rnd(60, 500); walls.push({ id: i, x1: x, y1: y, x2: x + Math.cos(a) * l, y2: y + Math.sin(a) * l, k: 'wall' }); }
    const S = new VT.Sight(walls, box), x = rnd(50, 1950), y = rnd(50, 1450), P = S.poly(x, y), segs = walls.map(w => [w.x1, w.y1, w.x2, w.y2]);
    for (let i = 0; i < 300; i++) { const th = rnd(-Math.PI, Math.PI), a = brute(segs, box, x, y, th), b = polyRay(P, th); all++; if (Math.abs(a - b) > .5 + a * .002) bad++; }
  }
  console.log('   расхождений', bad, 'из', all); assert(bad / all < .002);
});
test('стены по клеткам: общие углы без щелей', () => {
  // комната 10×8 клеток с дверью и колонной
  const w = [], L = (x1, y1, x2, y2, k = 'wall', st = 0) => w.push({ id: w.length, x1, y1, x2, y2, k, st });
  L(100, 100, 1100, 100); L(1100, 100, 1100, 900); L(1100, 900, 100, 900); L(100, 900, 100, 600); L(100, 600, 100, 500, 'door', 0); L(100, 500, 100, 100);
  L(500, 400, 600, 400); L(600, 400, 600, 500); L(600, 500, 500, 500); L(500, 500, 500, 400);
  const area = P => { let s = 0; const p = P.p, m = p.length / 2; for (let i = 0; i < m; i++) { const j = (i + 1) % m; s += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } return Math.abs(s / 2); };
  const S = new VT.Sight(w, [0, 0, 2000, 1500]);
  for (let i = 0; i < 400; i++) { const x = rnd(110, 490), y = rnd(110, 890), P = S.poly(x, y); assert(area(P) < 1000 * 800 + 1, 'свет вытек: ' + x + ' ' + y + ' ' + area(P)); for (let k = 0; k < P.p.length; k += 2) assert(P.p[k] > 99 && P.p[k] < 1101 && P.p[k + 1] > 99 && P.p[k + 1] < 901); }
  // центры клеток и углы сетки
  for (let i = 1; i < 10; i++) for (let j = 1; j < 8; j++) { const x = 100 + i * 100, y = 100 + j * 100; if (x >= 500 && x <= 600 && y >= 400 && y <= 500) continue; const P = S.poly(x, y); assert(area(P) < 800001, `угол ${x},${y} ${area(P)}`); }
  assert(S.wall(150, 550, 50, 550)); w[4].st = 1; const O = new VT.Sight(w, [0, 0, 2000, 1500]); assert(!O.wall(150, 550, 50, 550)); assert(area(O.poly(300, 550)) > area(S.poly(300, 550)) + 1000);
});
test('точка в многоугольнике = линия обзора', () => {
  let bad = 0, all = 0;
  for (let q = 0; q < 40; q++) {
    const walls = []; for (let i = 0; i < 25; i++) { const x = Math.round(rnd(0, 20)) * 100, y = Math.round(rnd(0, 15)) * 100, h = Math.random() < .5; walls.push({ id: i, x1: x, y1: y, x2: x + (h ? 300 : 0), y2: y + (h ? 0 : 300), k: 'wall' }); }
    const S = new VT.Sight(walls, [0, 0, 2000, 1500]), x = rnd(20, 1980), y = rnd(20, 1480), P = S.poly(x, y);
    for (let i = 0; i < 200; i++) { const a = rnd(0, 2000), b = rnd(0, 1500); all++; if (VT.inPoly(P, a, b) !== S.clear(x, y, a, b)) bad++; }
  }
  console.log('   расхождений', bad, 'из', all); assert(bad / all < .003);
});
test('обход стен', () => {
  const g = new VT.Grid({ size: 100 }), w = []; for (let j = 0; j < 9; j++) w.push({ x1: 500, y1: j * 100, x2: 500, y2: j * 100 + 100, k: 'wall' });
  const S = new VT.Sight(w, [0, 0, 1500, 1200]), blk = (a, b, c, d) => S.wall(a, b, c, d) || c < 0 || d < 0 || c > 1500 || d > 1200;
  const r = g.route(450, 50, 550, 50, 1, blk); assert(r && r.length >= 3); for (let i = 1; i < r.length; i++) assert(!S.wall(...r[i - 1], ...r[i]));
  assert.equal(g.measure(r).ft >= 90, true);
  const t = performance.now(); g.route(50, 50, 1450, 1150, 1, blk); console.log('   путь через всю карту', (performance.now() - t).toFixed(1), 'мс');
  const box = [[0, 0, 100, 0], [100, 0, 100, 100], [100, 100, 0, 100], [0, 100, 0, 0]].map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, k: 'wall' }));
  assert.equal(g.route(50, 50, 550, 50, 1, (a, b, c, d) => new VT.Sight(box, [0, 0, 1500, 1200]).wall(a, b, c, d), null, 400), null);
});
test('скорость: 1000 стен', () => {
  const w = []; for (let i = 0; i < 1000; i++) { const x = Math.round(rnd(0, 80)) * 50, y = Math.round(rnd(0, 60)) * 50, h = Math.random() < .5; w.push({ x1: x, y1: y, x2: x + (h ? 100 : 0), y2: y + (h ? 0 : 100), k: 'wall' }); }
  let t = performance.now(); const S = new VT.Sight(w, [0, 0, 4000, 3000]); console.log('   подготовка', (performance.now() - t).toFixed(1), 'мс');
  t = performance.now(); for (let i = 0; i < 100; i++) S.poly(rnd(0, 4000), rnd(0, 3000)); console.log('   обзор', ((performance.now() - t) / 100).toFixed(2), 'мс');
  t = performance.now(); for (let i = 0; i < 100; i++) S.poly(rnd(0, 4000), rnd(0, 3000), 600); console.log('   свет 30 фт', ((performance.now() - t) / 100).toFixed(2), 'мс');
});
// небо и свет: те же правила, по которым стол решает, кого видно
VT.cfg = k => ({ burn: true, moon: false, clock: true }[k]); VT.ui = { A: {} }; VT.acts = {}; VT.LUM = { torch: { b: 20, d: 40, c: '#ff9a4a', an: 'torch' }, lantern: { b: 30, d: 60, c: '#ffd9a0', an: 'candle' } }; VT.w = { time: 720 }; let clear = () => true; VT.sightOf = () => ({ clear: (...a) => clear(...a) }); load('js/vtt/sky.js');
const K = VT.sky, scene = (o = {}) => ({ grid: { size: 100, dist: 5 }, light: { sky: '', dark: .9 }, lights: {}, tokens: {}, ...o }), who = (x, y, o = {}) => ({ id: 'a' + x, x, y, n: 1, vis: { dark: 0, blind: 0, true: 0 }, ...o });
test('часы: сутки, части дня, плавное небо', () => {
  assert.equal(K.clock(1439).txt, '23:59'); assert.equal(K.clock(1440).day, 2); assert.equal(K.clock(1445).txt, '0:05'); assert.equal(K.part(1380)[0], 'Ночь'); assert.equal(K.part(720)[0], 'День');
  assert.equal(K.at(720, false).dark, 0); assert(K.at(1380, false).dark > K.DARK); assert(K.at(1380, true).dark < K.DARK); for (let m = 0; m < 1440; m += 5) { const a = K.at(m, false), b = K.at((m + 5) % 1440, false); assert(Math.abs(a.dark - b.dark) < .06, 'скачок в ' + m); a.li.forEach((v, i) => assert(Math.abs(v - b.li[i]) < .06, 'скачок цвета в ' + m)); }
});
test('сцена: под небом и в помещении', () => {
  VT.w.time = 1380; assert.equal(K.lit(scene({ light: { sky: '1', dark: 0 } })), 0); assert.equal(K.lit(scene({ light: { sky: '', dark: 0 } })), 1); VT.w.time = 720; assert.equal(K.lit(scene({ light: { sky: '1', dark: 0 } })), 1); assert.equal(K.lit(scene({ light: { sky: '1', dark: .4 } })), .5); assert.equal(K.lit(scene()), 0);
});
test('кого видно: темнота, факел, луч, стена', () => {
  const s = scene(), a = who(0, 0), t = who(600, 0); assert.equal(K.sees(s, a, t, 30), false); assert.equal(K.sees(s, who(0, 0, { vis: { dark: 60 } }), t, 30), true); assert.equal(K.sees(s, who(0, 0, { vis: undefined }), t, 30), null);
  s.lights.l = { id: 'l', x: 700, y: 0, b: 10, d: 20 }; assert.equal(K.sees(s, a, t, 30), true); clear = () => false; assert.equal(K.sees(s, a, t, 30), false); clear = () => true; s.lights.l.on = false; assert.equal(K.sees(s, a, t, 30), false);
  s.lights.l = { id: 'l', x: 0, y: 0, b: 30, d: 60, w: 60, r: 0 }; assert.equal(K.sees(s, a, t, 30), true); s.lights.l.r = 90; assert.equal(K.sees(s, a, t, 30), false); assert.equal(K.light(s, 0, 300), 2); assert.equal(K.light(s, 0, 900), 1); assert.equal(K.light(s, 0, 1300), 0);
});
test('тьма и туман: сквозь них, изнутри, особые чувства', () => {
  const s = scene({ light: { sky: '', dark: 0 } }), a = who(0, 0), t = who(1000, 0), v = (o, d = 50) => K.sees(s, who(0, 0, { vis: { dark: 0, blind: 0, true: 0, ...o } }), t, d); assert.equal(v({}), true); s.lights.q = { id: 'q', x: 500, y: 0, d: 15, veil: 'dark' };
  assert.equal(v({}), false); assert.equal(v({ dark: 120 }), false); assert.equal(v({ true: 60 }), true); assert.equal(v({ blind: 60 }), true); s.lights.q.veil = 'mist'; assert.equal(v({ true: 60 }), false); assert.equal(v({ blind: 60 }), true); s.lights.q.y = 400; assert.equal(v({}), true); s.lights.q.x = 0; s.lights.q.y = 0; assert.equal(v({}), false);
});
test('факел: горит, гаснет, помнит остаток', () => {
  VT.w.time = 700; let t = { lum: K.lamp({}, true, 'torch') }; assert.equal(t.lum.till, 760); VT.w.time = 720; t.lum = K.lamp(t, false); assert.equal(t.lum.left, 40); assert.equal(t.lum.till, undefined); VT.w.time = 900; t.lum = K.lamp(t, true); assert.equal(t.lum.till, 940); t.lum = K.lamp(t, true, 'lantern'); assert.equal(t.lum.till, 1260); assert.equal(K.kind(t.lum), 'lantern');
});
/* ---------- звук ---------- */
Object.assign(ctx, { window: ctx, addEventListener() { }, Anim: { dice() { } }, document: {} }); ctx.uid = () => Math.random().toString(36).slice(2); VT.PREF ||= {}; VT.keys ||= {}; for (const f of ['tones', 'sound']) load(`js/vtt/${f}.js`);
const song = (id, o) => ({ id, s: 'a:' + id.repeat(24).slice(0, 24), n: 'Тайна ' + id, d: 60, g: 1, ...o }), WS = () => ({ cfg: {}, scenes: {}, snd: { lists: { l: { id: 'l', n: 'Секрет', vol: .5, mode: 'all', tr: ['1', '2', '3', '4'].map(i => song(i)) } }, play: { l: 'l', i: '1', at: 1000, p: 5, st: 1, c: 1, nx: '2' }, own: { q: song('7', { id: 'q', g: .5, loop: 1 }) } } });
test('игроку уходит только то, что играет', () => {
  const w = VT.w, host = VT.host, cfg = VT.cfg; VT.w = WS(); VT.host = true; VT.cfg = k => VT.w.cfg[k]; let o = VT.snd.pub(); assert.equal(o.m.s, song('1').s); assert.equal(o.m.v, .5); assert.equal(o.nx, song('2').s); assert(!/Тайна|Секрет/.test(JSON.stringify(o)), 'названия не видны'); VT.w.cfg.sndName = true; assert.equal(VT.snd.pub().m.n, 'Тайна 1');
  assert.deepEqual({ ...VT.snd.pubAmb({ amb: { rain: .6, 'o:q': .4, 'o:нет': 1, wind: 0 } }) }, { rain: .6, [song('7').s]: .2 }); assert.equal(VT.snd.pubPt({ id: 'e', s: 'fire', on: false }), undefined); assert.equal(VT.snd.pubPt({ id: 'e', s: 'o:q', v: 1, x: 1, y: 2, r: 30 }).s, song('7').s); VT.w = w; VT.host = host; VT.cfg = cfg;
});
test('место в треке и порядок вперемешку', () => {
  const w = VT.w, host = VT.host, now = VT.snd.now; VT.w = WS(); VT.host = true; VT.snd.now = () => 11000; assert.equal(VT.snd.pos({ st: 1, at: 1000, p: 5 }), 15); assert.equal(VT.snd.pos({ st: 0, at: 1000, p: 5 }), 5); assert.equal(VT.snd.pos({ st: 1, at: 1000, p: 55, d: 60, lp: 1 }), 5); VT.snd.now = now;
  const L = VT.w.snd.lists.l; let i = '1'; const seq = []; for (let k = 0; k < 4; k++) { i = VT.dj.next(L, i); seq.push(i); } assert.deepEqual(seq, ['2', '3', '4', '1']); L.mode = 'mix'; VT.dj.bag = []; i = '1'; for (let r = 0; r < 20; r++) { const was = i; i = VT.dj.next(L, i); assert.notEqual(i, was, 'не повторяет тот же трек'); } const S = new Set(); VT.dj.bag = []; i = '1'; for (let k = 0; k < 3; k++) { i = VT.dj.next(L, i); S.add(i); } assert.equal(S.size, 3, 'прозвучали все остальные'); VT.w = w; VT.host = host;
});
console.log(n, 'проверок пройдено');
