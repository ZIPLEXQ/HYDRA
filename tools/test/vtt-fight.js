/* Проверка расчётов боя без браузера: node tools/test/vtt-fight.js
   Тексты способностей здесь придуманы для проверки: чужих в файле быть не должно, репозиторий открытый. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..'), el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [] });
const ctx = vm.createContext({ console, Math, performance, setTimeout, clearTimeout, structuredClone, crypto: globalThis.crypto, TextDecoder, TextEncoder, atob, btoa, Blob, URL, navigator: { userAgent: '' }, location: { href: '', hash: '' } });
ctx.window = ctx; ctx.addEventListener = () => {}; ctx.matchMedia = () => ({ matches: false, addEventListener() {} }); ctx.indexedDB = { open: () => ({}) }; ctx.localStorage = { getItem: () => null, setItem() {} }; ctx.document = { ...el(), createElement: el, head: el(), body: el(), documentElement: el() };
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^const VT = /m, 'globalThis.VT = '), ctx, { filename: f });
for (const f of ['js/core.js', 'js/sheet.js', 'js/conc.js', 'js/mobparse.js', 'js/bestiary.js', 'data/lib24.js', 'js/vtt/base.js', 'js/vtt/grid.js', 'js/vtt/rules.js']) load(f);
const VT = ctx.VT, R = VT.rules; VT.turn = { start: [], end: [], cur: () => null }; VT.acts = {}; VT.CFG ||= {}; load('js/vtt/deed.js');
const D = VT.deed, L = vm.runInContext('libMon', ctx); ctx.MobParse.text = L.text;
let n = 0; const test = (name, f) => { const t = performance.now(); f(); n++; console.log('ok', name, (performance.now() - t).toFixed(1) + ' мс'); };
const J = x => JSON.parse(JSON.stringify(x ?? null)), eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m), G = new VT.Grid({ size: 100 }), tk = (i, j, o = {}) => ({ x: i * 100 + 50, y: j * 100 + 50, n: 1, cond: [], fx: [], ...o });
// подмена кубов: к20 по порядку из списка
const dice = (Q, f) => { const d = R.d; R.d = () => Q.shift(); try { return f(); } finally { R.d = d; } };

test('расстояние между фишками: соседи, большие, высота', () => {
  eq(R.dist(G, tk(0, 0), tk(1, 1)), 5); eq(R.dist(G, tk(0, 0), tk(4, 2)), 20); eq(R.dist(G, tk(0, 0), { x: 400, y: 100, n: 2 }), 15); eq(R.dist(G, tk(0, 0), tk(1, 0, { el: 30 })), 30); eq(R.dist(G, tk(3, 3), tk(3, 3)), 0);
  const F = new VT.Grid({ type: 'none', size: 100 }); eq(R.dist(F, { x: 0, y: 0, n: 1 }, { x: 300, y: 0, n: 1 }), 10);
});
test('укрытие по линиям', () => {
  const wall = (x, y1, y2) => (ax, ay, bx, by) => { if ((ax - x) * (bx - x) > 0) return true; const y = ay + (by - ay) * (x - ax) / (bx - ax); return !(y >= y1 && y <= y2); };
  eq(R.cover(G, () => true, tk(0, 0), tk(3, 0)), 0); eq(R.cover(G, wall(200, -500, 500), tk(0, 0), tk(3, 0)), 9); assert([2, 5].includes(R.cover(G, wall(290, 40, 500), tk(0, 0), tk(3, 0)))); eq(R.cover(G, wall(200, 200, 500), tk(0, 0), tk(3, 0)), 0);
});
test('преимущество и помеха', () => {
  const W = (a, t, o = {}) => R.mix(R.why({ a: tk(0, 0, a), t: tk(1, 0, t), ...o }).map(q => q[0]));
  eq(W({}, {}), ''); eq(W({}, {}, { it: false }), 'dis'); eq(W({}, {}, { me: false }), 'adv'); eq(W({}, {}, { it: false, me: false }), ''); eq(W({}, {}, { it: null, me: true }), ''); eq(W({ cond: ['Отравлен'] }, {}), 'dis'); eq(W({}, { cond: ['Парализован'] }), 'adv'); eq(W({ cond: ['Отравлен'] }, { cond: ['Парализован'] }), ''); eq(W({}, { cond: ['Сбит с ног'] }, { d: 5 }), 'adv'); eq(W({}, { cond: ['Сбит с ног'] }, { d: 30 }), 'dis');
  eq(W({ cond: ['Невидим'] }, {}), 'adv'); eq(W({ cond: ['Невидим'] }, { vis: { true: 60 } }), ''); eq(W({}, { cond: ['Невидим'] }), 'dis'); eq(W({}, {}, { ranged: 1, far: 1 }), 'dis'); eq(W({}, {}, { ranged: 1, near: 'Волк' }), 'dis');
  eq(W({ cond: ['Схвачен'], fx: [{ cond: 'Схвачен', src: 'x' }] }, {}, { tid: 'y' }), 'dis'); eq(W({ cond: ['Схвачен'], fx: [{ cond: 'Схвачен', src: 'y' }] }, {}, { tid: 'y' }), ''); eq(W({ cond: ['Схвачен'], fx: [{ cond: 'Схвачен', src: 'x' }] }, {}, { tid: 'y', old: 1 }), '');
  eq(W({}, { fx: [{ k: 'dodge', on: 'dis', name: 'Уклонение' }] }), 'dis'); eq(W({}, { cond: ['Парализован'], fx: [{ k: 'dodge', on: 'dis', name: 'Уклонение' }] }), 'adv'); eq(W({}, { fx: [{ on: 'adv', by: 'z', name: 'Отвлечение' }] }, { aid: 'q' }), '');
});
test('к20: преимущество, помеха, прибавка, с какого числа крит', () => {
  const a = dice([7, 15], () => R.d20(5, 'adv')); eq([a.r, a.n, a.dice.length], [15, 20, 2]); const b = dice([7, 15], () => R.d20(5, 'dis')); eq([b.r, b.n], [7, 12]); eq(dice([19], () => R.d20(0, '', '', 19)).crit, true); eq(dice([19], () => R.d20(0)).crit, false); eq(dice([1], () => R.d20(9)).fail, true);
});
test('крит: три правила, среднее', () => {
  for (let i = 0; i < 300; i++) { const a = R.dmg('2к6+3', 1, 'dbl'); assert(a.dice.length === 4 && a.n >= 7 && a.n <= 27); const b = R.dmg('2к6+3', 1, 'max'); assert(b.dice.length === 2 && b.n >= 17 && b.n <= 27); const c = R.dmg('2к6+3', 1, 'all'); assert(c.n % 2 === 0 && c.n >= 10 && c.n <= 30); }
  eq(R.avg('2к6+3'), 10); eq(R.avg('1к4−1'), 1); eq(R.avg(''), 0);
});
test('сопротивления, уязвимость, иммунитет, половина', () => {
  const T = (P, d, o) => R.take(P, d, o).n; eq(T([{ type: 'огонь', n: 11 }], { res: ['огонь'] }), 5); eq(T([{ type: 'огонь', n: 11 }], { vul: ['огонь'] }), 22); eq(T([{ type: 'огонь', n: 11 }], { imm: ['огонь'] }), 0); eq(T([{ type: 'огонь', n: 11 }], { res: ['огонь'], vul: ['огонь'] }), 10); eq(T([{ type: 'огонь', n: 11 }, { type: 'холод', n: 7 }], { res: ['огонь'] }, { half: 1 }), 5);
  eq(T([{ type: 'рубящий', n: 10 }], { nm: 'res' }, { weapon: 1 }), 5); eq(T([{ type: 'рубящий', n: 10 }], { nm: 'res' }, { weapon: 1, magic: 1 }), 10); eq(T([{ type: 'рубящий', n: 10 }], { nm: 'imm', nmBut: 'silver' }, { weapon: 1, mat: 'silver' }), 10); eq(T([{ type: 'яд', n: 10 }], {}, { all: 1 }), 5); eq(T([{ type: 'яд', n: 9 }], {}, { x: .5 }), 4);
});
test('хиты: временные, ноль, лечение, концентрация, размер', () => {
  eq(R.hurt({ cur: 10, max: 20, tmp: 4 }, 9), { cur: 5, max: 20, tmp: 0, lost: 9, over: 0 }); eq(R.hurt({ cur: 10, max: 20 }, 25), { cur: 0, max: 20, tmp: 0, lost: 10, over: 15 }); eq(R.heal({ cur: 18, max: 20 }, 9).cur, 20); eq([R.concDc(5), R.concDc(25), R.concDc(90)], [10, 12, 30]); eq([R.fits({ n: 2 }, 'L'), R.fits({ n: 3 }, 'L'), R.fits({ n: 9 }, '')], [true, false, true]);
});
test('срок из текста', () => {
  eq(R.dur('Цель отравлена до конца своего следующего хода.'), { left: 1, who: 'tgt', end: 'end', next: 1 }); eq(R.dur('Цель испугана до начала следующего хода моба.'), { left: 1, who: 'src', end: 'start', next: 1 }); eq(R.dur('Цель ослеплена на 1 минуту и повторяет спасбросок в конце каждого своего хода.'), { left: 10, who: 'src', end: 'start', save: 1 }); eq(R.dur('Цель сбита с ног.'), null);
});
const M = { name: 'Болотный маг', cr: '5', pb: 3, ab: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 }, traits: [], actions: [{ name: 'Чары', kind: 'action', cast: { ab: 'int', dc: 15, hit: 7, list: [{ en: 'Fireball', name: 'Огненный шар', n: 1, note: '' }, { en: 'Scorching Ray', name: 'Палящий луч', n: 0, note: '' }] } }] };
const E = (e, i) => D.entry({ ...M, actions: [...M.actions, e] }, { kind: 'action', ...e }, 'mob:a1', i);
test('способность моба: удар, спасбросок с областью, лечение', () => {
  const a = E({ name: 'Клык', atk: { mode: 'melee', hit: 6, reach: 10 }, dmg: [{ avg: 9, dice: '2к6+2', type: 'колющий' }] }); eq([a.hit.mod, a.hit.reach, a.dmg[0].dice, a.time], [6, 10, '2к6+2', 'action']);
  const b = E({ name: 'Вздох', recharge: 5, save: { ab: 'con', dc: 14, half: 1, area: { shape: 'cone', size: 30 }, dmg: [{ avg: 21, dice: '6к6', type: 'яд' }] } }); eq([b.save.dc, b.area.shape, b.area.self, b.dmg[0].dice, b.use.kind, b.use.n], [14, 'cone', true, '6к6', 'recharge', 5]);
  const h = E({ name: 'Тёплая тина', kind: 'bonus', desc: 'Союзник в пределах 30 фт восстанавливает 7 (2к4+2) хитов.' }); eq([h.heal, h.rng, !!h.self, h.time], ['2к4+2', 30, false, 'bonus']); const s = E({ name: 'Корка', desc: 'Маг получает 12 (2к8+3) временных хитов.' }); eq([s.tmp, s.self], ['2к8+3', true]);
});
test('действие моба творит заклинание', () => {
  const a = E({ name: 'Искры', kind: 'legendary', desc: 'Творит [[Scorching Ray|Палящий луч]] на 3-м круге.' }); eq([a.via, a.name, a.time, a.hit.mod, a.rays, a.lvl, a.use.kind], ['Палящий луч', 'Искры', 'leg', 7, 4, 3, 'leg']);
  const o = { name: 'Помощь топи', kind: 'bonus', perDay: 2, desc: 'Творит [[Fireball|Огненный шар]] или [[Shield|Щит]].' }; eq(E(o).opts, ['Огненный шар', 'Щит']); const f = E(o, 0), g = E(o, 1); eq([f.ref, f.save.dc, f.area.shape, f.dmg[0].dice, f.use.key], ['mob:a1:0', 15, 'sphere', '8к6', 'mob:a1']); eq([g.en, g.time, g.use.n], ['shield', 'bonus', 2]);
  const d = E({ name: 'Шёпот', desc: 'Творит [[Command|Приказ]] без компонентов (Харизма, Сл 17).' }); eq(d.save.dc, 17); assert(!E({ name: 'Рассказ', desc: 'Помнит, как кто-то сотворил [[Fireball|Огненный шар]].' }).via);
});
test('парирование и «Щит» моба', () => {
  const p = E({ name: 'Корягой', kind: 'reaction', desc: 'Триггер: по магу попали рукопашной атакой. Он добавляет 3 к КД против этой атаки, и она может промахнуться.' }); eq([p.parry, p.long || 0, p.self], [3, 0, true]);
  eq(E({ name: 'Панцирь', kind: 'reaction', desc: 'Триггер: попали атакой. До начала своего следующего хода добавляет 2 к КД, в том числе против этой атаки.' }).long, 1); eq(E({ name: 'Щит', kind: 'reaction', desc: 'Триггер: попали или нацелили [[Magic Missile|Волшебная стрела]]. До начала своего следующего хода добавляет 5 к КД.' }).en, 'shield');
});
test('заклинание из библиотеки по кругам', () => {
  const c = (n, k = {}) => D.cast({ name: n }, { dc: 15, atk: 7, mod: 4, pl: 5, ref: 'x', ...k }); eq([c('Огненный шар').dmg[0].dice, c('Огненный шар', { lvl: 5 }).dmg[0].dice], ['8к6', '10к6']); eq([c('Мистический заряд').rays, c('Мистический заряд', { pl: 11 }).rays], [2, 3]); eq([c('Волшебная стрела').rays, c('Волшебная стрела', { lvl: 3 }).rays], [3, 5]); eq(c('Огненный снаряд').dmg[0].dice, '2к10');
  eq([c('Благословение').n, c('Благословение', { lvl: 3 }).n], [3, 5]); const t = c('Телепортация'); eq(t.dmg.length, 0);
});
console.log(n, 'проверок пройдено');
