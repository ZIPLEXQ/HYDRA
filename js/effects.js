/* Эффекты на себя: временно меняют числа листа, дают преимущество, скорости, зрение, состояния и защиту.
   c.effects = [{ id, name, mods: [{ id, k, v, t }], left: раунды | null, until: 'rest' | 'long' | '', conc }]
   Шаблон эффекта у заклинания или способности: x.fx = { mods, dur } (концентрация — от заклинания).
   Изменение: k — что меняет, v — значение или формула («+2», «СИЛ», «БМ», «1к4», «=10+ЛОВ+ТЕЛ», «×2»),
   t — цель для подмены характеристики и преимущества/помехи.
   Особенность, которая действует всегда (вид или черта: зрение, сопротивления, хиты): f.perm = [изменения], m.if: armor — только в доспехе.
   Магический предмет хранит то же самое: i.fx — пока надет (у зелья — когда выпито), i.mg.fx — когда применили.
   m.if — условие предмета: nobody (без доспеха), noarmor (без доспеха и щита). */
'use strict';

/* ---------- что можно менять ---------- */
const FX_GROUPS = [
  ['Общее', [['check', 'Все проверки'], ['save', 'Все спасброски'], ['atk', 'Все атаки'], ['dmg', 'Урон оружием'], ['ac', 'Класс защиты'], ['init', 'Инициатива'], ['hpmax', 'Максимум хитов'], ['speed', 'Скорость'], ['pb', 'Бонус мастерства'], ['satk', 'Атака заклинанием'], ['sdc', 'Сложность заклинаний']]],
  ['Броски', [['sub', 'Подмена характеристики'], ['adv', 'Преимущество'], ['dis', 'Помеха']]],
  ['Значения характеристик', ABILS.map(a => ['ab_' + a.k, a.n + ': значение'])],
  ['Проверки характеристик', ABILS.map(a => ['chk_' + a.k, 'Проверки: ' + a.n])],
  ['Спасброски', ABILS.map(a => ['sv_' + a.k, 'Спасбросок: ' + a.n])],
  ['Навыки', SKILLS.map(s => ['sk_' + s.k, s.n])],
  ['Пассивные чувства', [['pp', 'Пассивная Внимательность'], ['pi', 'Пассивная Проницательность'], ['pv', 'Пассивный Анализ']]],
  ['Атаки и урон', ABILS.flatMap(a => [['atk_' + a.k, 'Атака: ' + a.n], ['dmg_' + a.k, 'Урон: ' + a.n]])],
  ['Скорости', [['spd_fly', 'Полёт'], ['hover', 'Парение'], ['spd_swim', 'Плавание'], ['spd_climb', 'Лазание'], ['spd_burrow', 'Копание']]],
  ['Зрение', [['vis_dark', 'Тёмное зрение'], ['vis_blind', 'Слепое зрение'], ['vis_tremor', 'Чувство вибраций'], ['vis_true', 'Истинное зрение']]],
  ['Состояния и защита', [['cond', 'Состояние'], ['res', 'Сопротивление урону'], ['imm', 'Иммунитет к урону'], ['vul', 'Уязвимость к урону'], ['cimm', 'Иммунитет к состоянию']]],
  ['Прочее', [['note', 'Заметка']]],
];
// цели для подмены характеристики и преимущества
const FX_TGT_GROUPS = [
  ['Общее', [['check', 'Все проверки'], ['save', 'Все спасброски'], ['atk', 'Все атаки'], ['init', 'Инициатива'], ['spell', 'Заклинания (атака и Сл)']]],
  ['Проверки характеристик', ABILS.map(a => ['chk_' + a.k, 'Проверки: ' + a.n])],
  ['Спасброски', ABILS.map(a => ['sv_' + a.k, 'Спасбросок: ' + a.n])],
  ['Навыки', SKILLS.map(s => ['sk_' + s.k, s.n])],
  ['Атаки', ABILS.map(a => ['atk_' + a.k, 'Атака: ' + a.n])],
];
const FX_KINDS = FX_GROUPS.flatMap(g => g[1]);
const FX_KIND = Object.fromEntries([...FX_KINDS, ...FX_TGT_GROUPS.flatMap(g => g[1]), ['note', 'Заметка']]);
// короткие подписи для значков эффекта
const FX_SHORT = { check: 'Проверки', save: 'Спасброски', atk: 'Атаки', dmg: 'Урон', ac: 'КД', init: 'Инициатива', hpmax: 'Макс. хиты', speed: 'Скорость', pb: 'БМ', satk: 'Атака закл.', sdc: 'Сл закл.', pp: 'Пасс. Внимат.', pi: 'Пасс. Проницат.', pv: 'Пасс. Анализ', spell: 'Заклинания',
  ...Object.fromEntries(ABILS.flatMap(a => [['ab_' + a.k, a.s], ['chk_' + a.k, 'Проверки ' + a.s], ['sv_' + a.k, 'Спас. ' + a.s], ['atk_' + a.k, 'Атака ' + a.s], ['dmg_' + a.k, 'Урон ' + a.s]])),
  ...Object.fromEntries(SKILLS.map(s => ['sk_' + s.k, s.n])) };
const FX_DUR = [['1', '1 раунд'], ['10', '1 минута'], ['100', '10 минут'], ['600', '1 час'], ['4800', '8 часов'], ['rest', 'До любого отдыха'], ['long', 'До долгого отдыха'], ['', 'Пока не уберу']];

// вид значения у изменения
const fxType = k => k === 'sub' ? 'sub' : k === 'adv' || k === 'dis' ? 'adv' : /^(spd_|vis_)/.test(k) ? 'ft' : k === 'hover' ? 'flag'
  : k === 'cond' || k === 'cimm' ? 'cond' : ['res', 'imm', 'vul'].includes(k) ? 'dmgt' : k === 'note' ? 'note' : 'num';
// изменение заполнено настолько, что его можно применить
const fxValid = m => { const T = fxType(m.k || ''); return !!m.k && (T === 'flag' || T === 'adv' ? !!m.t : T === 'sub' ? !!(m.t && m.v) : String(m.v ?? '').trim() !== ''); };

/* ---------- формулы: «+2», «СИЛ», «БМ+1», «УР/2», «1к4», «=10+ЛОВ+ТЕЛ», «×2» ---------- */
const FX_TOK = { СИЛ: 'str', ЛОВ: 'dex', ЛВК: 'dex', ТЕЛ: 'con', ИНТ: 'int', МДР: 'wis', МУД: 'wis', ХАР: 'cha', STR: 'str', DEX: 'dex', CON: 'con', INT: 'int', WIS: 'wis', CHA: 'cha' };
const FX_HELP = 'Число или формула: +2, −1, СИЛ, БМ, УР/2, 1к4, СИЛ+БМ.\nСИЛ ЛОВ ТЕЛ ИНТ МДР ХАР — модификаторы, БМ — бонус мастерства, УР — уровень, ЗАКЛ — мод. заклинаний, СКОР — скорость, ЩИТ — бонус надетого щита.\n«=» — не меньше формулы (КД =10+ЛОВ+ТЕЛ), «×2» — умножить, «+2≤20» — прибавить, но не выше 20.';
function fxCtx(c, val, lvl) {
  const sh = (c.items || []).find(i => i.eq && i.cat === 'armor' && i.ar?.kind === 'shield');
  const x = { БМ: num(val.pb) || 0, PB: num(val.pb) || 0, УР: lvl, LVL: lvl, ЗАКЛ: num(val['mod_' + c.spellAb]) || 0, СКОР: num(c.speed) || 0, ЩИТ: sh ? (num(sh.ar.ac) || 2) + ((sh.mg?.on && num(sh.mg.bonus)) || 0) : 0 };
  for (const [t, a] of Object.entries(FX_TOK)) x[t] = num(val['mod_' + a]) || 0;
  return x;
}
// → { op: '+' | '=' | '×', n, dice: ['+1к4'] } или null, если не разобрать
function fxEval(v, ctx) {
  let s = String(v ?? '').trim().replace(/−/g, '-').replace(/,/g, '.');
  if (!s) return null;
  let op = '+', cap = null; s = s.replace(/\s*≤\s*(\d+)$/, (m, n) => { cap = +n; return ''; });
  if (s[0] === '=') { op = '='; s = s.slice(1); } else if (/^[x×*х]\s*\d/i.test(s)) { op = '×'; s = s.slice(1); }
  const toks = s.toUpperCase().match(/\d*[КKDД]\d+|\d+(?:\.\d+)?|[А-ЯЁA-Z]+|[-+*/()]/g) || [];
  if (toks.join('') !== s.toUpperCase().replace(/\s/g, '')) return null;
  let i = 0, bad = false;
  const peek = () => toks[i], next = () => toks[i++];
  const factor = () => {
    const t = next();
    if (t == null) { bad = true; return { n: 0, dice: [] }; }
    if (t === '-') { const f = factor(); return { n: -f.n, dice: f.dice.map(d => d[0] === '-' ? '+' + d.slice(1) : '-' + d.slice(1)) }; }
    if (t === '+') return factor();
    if (t === '(') { const e = expr(); if (next() !== ')') bad = true; return e; }
    if (/^\d*[КKDД]\d+$/.test(t)) return { n: 0, dice: ['+' + t.replace(/[KDД]/, 'к').replace('К', 'к')] };
    if (/^\d/.test(t)) return { n: +t, dice: [] };
    if (t in ctx) return { n: ctx[t], dice: [] };
    bad = true; return { n: 0, dice: [] };
  };
  const term = () => {
    let a = factor();
    while (peek() === '*' || peek() === '/') { const o = next(), b = factor(); a = { n: o === '*' ? a.n * b.n : (b.n ? Math.floor(a.n / b.n) : 0), dice: [...a.dice, ...b.dice] }; }
    return a;
  };
  const expr = () => {
    let a = term();
    while (peek() === '+' || peek() === '-') { const o = next(), b = term(); a = { n: o === '+' ? a.n + b.n : a.n - b.n, dice: [...a.dice, ...(o === '+' ? b.dice : b.dice.map(d => (d[0] === '-' ? '+' : '-') + d.slice(1)))] }; }
    return a;
  };
  const r = expr();
  if (bad || i < toks.length || isNaN(r.n)) return null;
  return { op, n: Math.trunc(r.n), dice: r.dice, ...(cap == null ? {} : { cap }) };
}
const fxDiceText = ds => ds.join('').replace(/^\+/, '+').replace(/-/g, '−');
// как формула выглядит на этом персонаже: «+5», «+1к4», «≥ 16», «×2»
function fxPreview(c, v, ft) {
  const R = App.R, r = R && fxEval(v, fxCtx(c, R.val, R.lvl));
  if (!r) return String(v ?? '').trim() ? '?' : '';
  if (r.op === '=') return '≥ ' + r.n;
  if (r.op === '×') return '×' + r.n;
  if (ft) return '= ' + r.n;
  return [r.n || !r.dice.length ? sg(r.n) : '', fxDiceText(r.dice)].filter(Boolean).join('').replace(/^\+0(?=[+−])/, '') + (r.cap ? ` до ${r.cap}` : '');
}

/* ---------- куда попадает изменение ---------- */
function fxKeys(c, k) {
  const ab = k.slice(-3), byAb = (pre, a) => c.attacks.filter(x => x.ab === a).map(x => pre + x.id);
  if (k === 'check') return [...ABILS.map(a => 'mod_' + a.k), ...SKILLS.map(s => 'sk_' + s.k), 'init'];
  if (k === 'save') return ABILS.map(a => 'save_' + a.k);
  if (k === 'atk') return c.attacks.map(x => 'hit_' + x.id);
  if (k === 'dmg') return c.attacks.map(x => 'dmg_' + x.id);
  if (/^chk_/.test(k)) return ['mod_' + ab, ...SKILLS.filter(s => s.a === ab).map(s => 'sk_' + s.k), ...(ab === 'dex' ? ['init'] : [])];
  if (/^sv_/.test(k)) return ['save_' + ab];
  if (/^sk_/.test(k)) return [k];
  if (/^atk_/.test(k)) return byAb('hit_', ab);
  if (/^dmg_/.test(k)) return byAb('dmg_', ab);
  if (['ac', 'hpmax', 'speed', 'satk', 'sdc', 'init', 'pp', 'pi', 'pv'].includes(k)) return [k];
  return [];
}
// от какой характеристики сейчас бросок
function fxOrigAb(c, key) {
  if (/^(mod|save)_/.test(key)) return key.slice(-3);
  if (key.startsWith('sk_')) return SKILLS.find(s => 'sk_' + s.k === key)?.a;
  if (key === 'init') return 'dex';
  if (/^(hit|dmg)_/.test(key)) return c.attacks.find(a => a.id === key.slice(4))?.ab;
  return '';
}
// надетые магические предметы меняют числа так же, как эффекты; зелье действует, только когда выпито
const FX_IF = { nobody: 'без доспеха', noarmor: 'без доспеха и щита', armor: 'в доспехе' };
const fxBody = c => (c.items || []).some(i => i.eq && i.cat === 'armor' && i.ar && i.ar.kind !== 'shield');
function fxWorn(c) {
  const L = (c.items || []).filter(i => i.eq), ar = L.filter(i => i.cat === 'armor' && i.ar), body = fxBody(c);
  return L.filter(i => i.mg?.on && i.cat !== 'potion' && i.fx?.mods?.length).map(i => ({ name: i.name || 'Предмет', mods: i.fx.mods.filter(m => !m.if || !(body || (m.if === 'noarmor' && ar.length))) }));
}
const fxPerm = c => (c.features || []).filter(f => f.perm?.length).map(f => ({ name: f.name || 'Особенность', mods: f.perm.filter(m => m.if !== 'armor' || fxBody(c)) }));
// игроку словами, а не формулой: «+УР*2» → «+2 за каждый уровень»
const fxPermText = m => fxModText(m).replace(/\+УР(?:\*(\d+))?$/, (x, n) => `+${n || 1} за каждый уровень`).replace(/\+БМ$/, '+ бонус мастерства') + (m.if ? ' ' + FX_IF[m.if] : '');
const fxAllMods = c => [...(c.effects || []), ...fxWorn(c), ...fxPerm(c)].flatMap(e => (e.mods || []).filter(fxValid).map(m => ({ ...m, e })));

// значения характеристик: считаются раньше модификаторов
function fxAbil(c, lvl) {
  const out = {}, mods = fxAllMods(c).filter(m => /^ab_/.test(m.k));
  if (!mods.length) return out;
  const base = {}; for (const a of ABILS) base['mod_' + a.k] = Math.floor(((num(c.ab[a.k]) || 0) - 10) / 2);
  base.pb = Math.ceil(lvl / 4) + 1;
  const ctx = fxCtx(c, base, lvl);
  for (const a of ABILS) {
    const ms = mods.filter(m => m.k === 'ab_' + a.k); if (!ms.length) continue;
    let v = num(c.ab[a.k]) || 0, add = 0;
    for (const m of ms) { const r = fxEval(m.v, ctx); if (!r) continue; if (r.op === '=') v = Math.max(v, r.n); else if (r.op === '×') v = Math.floor(v * r.n); else if (r.cap) v = Math.max(v, Math.min(r.cap, v + r.n)); else add += r.n; }
    out[a.k] = v + add;
  }
  return out;
}

// бонус мастерства от эффектов: тоже раньше остального, от него зависят навыки, спасброски и атаки
function fxPb(c, pb, lvl) {
  let v = pb; const ms = fxAllMods(c).filter(m => m.k === 'pb'); if (!ms.length) return pb;
  const ctx = { ...fxCtx(c, { pb }, lvl) };
  for (const m of ms) { const r = fxEval(m.v, ctx); if (r) v = r.op === '=' ? Math.max(v, r.n) : r.op === '×' ? Math.floor(v * r.n) : v + r.n; }
  return v;
}

// всё остальное — поверх формул и ручных значений
const FX_STAT = ['ac', 'hpmax', 'speed', 'satk', 'sdc'];
function fxCalc(c, R) {
  const { val, fx } = R;
  Object.assign(R, { fxd: {}, fxs: {}, adv: {}, dis: {}, spd: {}, vis: {}, conds: {}, def: { res: [], imm: [], vul: [], cimm: [] }, fxBy: {} });
  const mods = fxAllMods(c);
  if (!mods.length) return;
  const ctx = fxCtx(c, val, R.lvl), acc = {}, gain = {};
  const by = (key, n) => (R.fxBy[key] ||= []).includes(n) || R.fxBy[key].push(n);
  const A = key => acc[key] ||= { add: 0, set: -Infinity, mul: 1, dice: [] };
  for (const m of mods) {
    const T = fxType(m.k), nm = m.e.name;
    if (T === 'num') {
      if (/^ab_/.test(m.k)) continue;
      const r = fxEval(m.v, ctx); if (!r) continue;
      for (const key of fxKeys(c, m.k)) {
        const a = A(key); by(key, nm);
        if (r.op === '=') a.set = Math.max(a.set, r.n); else if (r.op === '×') a.mul *= r.n || 1; else { a.add += r.n; a.dice.push(...r.dice); }
      }
    } else if (T === 'sub') {
      const nv = num(val['mod_' + m.v]) || 0;
      if (m.t === 'spell') { const g = nv - (num(val['mod_' + c.spellAb]) || 0); for (const k of ['satk', 'sdc']) { if (g > (gain[k] || 0)) { gain[k] = g; by(k, nm); } } continue; }
      for (const key of fxKeys(c, m.t)) {
        const keys = key.startsWith('hit_') && c.attacks.find(a => 'hit_' + a.id === key)?.addMod !== false ? [key, 'dmg_' + key.slice(4)] : [key];
        for (const k of keys) { const g = nv - (num(val['mod_' + fxOrigAb(c, k)]) || 0); if (g > (gain[k] || 0)) { gain[k] = g; by(k, nm); } }
      }
    } else if (T === 'adv') {
      for (const key of fxKeys(c, m.t)) (R[m.k][key] ||= []).push(nm);
    } else if (T === 'ft') {
      const r = fxEval(m.v, ctx); if (!r) continue;
      const [g, k] = m.k.split('_'), box = g === 'spd' ? R.spd : R.vis;
      if (r.n > (box[k] || 0)) box[k] = r.n;
    } else if (T === 'flag') R.spd.hover = true;
    else if (T === 'cond' && m.k === 'cond') R.conds[m.v] = nm;
    else if (T === 'cond' || T === 'dmgt') { const l = R.def[m.k]; if (!l.includes(m.v)) l.push(m.v); }
  }
  for (const key of new Set([...Object.keys(acc), ...Object.keys(gain)])) {
    const a = acc[key] || { add: 0, set: -Infinity, mul: 1, dice: [] }, g = gain[key] || 0;
    if (key.startsWith('dmg_')) {
      const n = a.add + g, base = String(val[key] || '');
      if (!base || (!n && !a.dice.length)) continue;
      const sfx = (n ? sg(n) : '') + fxDiceText(a.dice);
      R.fxs[key] = sfx; val[key] = base + sfx;
      continue;
    }
    const base = num(val[key]) || 0, nb = Math.floor(Math.max(base, a.set) * a.mul) + a.add + g, d = nb - base;
    if (FX_STAT.includes(key)) { val[key] = nb; fx[key] = d; } else fx[key] = (fx[key] || 0) + d;
    if (a.dice.length) R.fxd[key] = a.dice;
  }
  // пассивные чувства идут за своими навыками
  for (const [p, s] of [['pp', 'perception'], ['pi', 'insight'], ['pv', 'investigation']]) if (fx['sk_' + s]) { fx[p] = (fx[p] || 0) + fx['sk_' + s]; (R.fxBy['sk_' + s] || []).forEach(n => by(p, n)); }
}
// преимущество/помеха от эффектов для броска k: 'adv' | 'dis' | ''
const fxAdv = (R, k) => { const a = !!R?.adv?.[k]?.length, d = !!R?.dis?.[k]?.length; return a && !d ? 'adv' : d && !a ? 'dis' : ''; };
// дополнительные кости от эффектов (Благословение и т.п.) → { dice, sum, text }
function fxRollDice(R, k) {
  const ds = R?.fxd?.[k] || [];
  if (!ds.length) return { dice: [], sum: 0, text: '' };
  const r = rollDice(ds.join(''));
  return { dice: r.dice.map(d => ({ ...d, col: '#7dd3fc' })), sum: r.total, text: fxDiceText(ds) + ' = ' + sg(r.total) };
}

// остаток: до 100 раундов — в раундах (ходах), дольше — временем
const fxDurText = e => e.left != null ? (e.left > 100 ? (e.left >= 600 ? Math.round(e.left / 600 * 10) / 10 + ' ч' : Math.round(e.left / 10) + ' мин') : e.left + ' р.') : e.until === 'rest' ? 'до отдыха' : e.until === 'long' ? 'до долгого отдыха' : '';
function fxModText(m) {
  const T = fxType(m.k || ''), L = FX_SHORT[m.k] || FX_KIND[m.k] || m.k, tg = FX_SHORT[m.t] || FX_KIND[m.t] || m.t || '';
  if (T === 'note') return m.v;
  if (T === 'sub') return `${tg} от ${ABN[m.v]?.s || m.v}`;
  if (T === 'adv') return `${m.k === 'adv' ? 'Преим.' : 'Помеха'}: ${tg}`;
  if (T === 'ft') return /^=?\s*\d+$/.test(String(m.v).trim()) ? `${FX_KIND[m.k]} ${String(m.v).replace(/^=\s*/, '')} фт` : /^=?\s*скор$/i.test(String(m.v).trim()) ? `${FX_KIND[m.k]} со скоростью ходьбы` : `${FX_KIND[m.k]}: ${m.v}`;
  if (T === 'flag') return FX_KIND[m.k];
  if (m.k === 'cond') return m.v;
  if (m.k === 'cimm') return `Иммун. к: ${m.v}`;
  if (T === 'dmgt') return `${{ res: 'Сопр.', imm: 'Иммун.', vul: 'Уязв.' }[m.k]} ${m.v}`;
  return `${L} ${String(m.v).replace(/\s*≤\s*(\d+)$/, ' (до $1)')}`;
}

const FX_PRESETS = [
  { name: 'Щит', dur: '1', mods: [['ac', '+5']] },
  { name: 'Щит веры', dur: '100', conc: true, mods: [['ac', '+2']] },
  { name: 'Ускорение', dur: '10', conc: true, mods: [['ac', '+2'], ['speed', '×2'], ['adv', '', 'sv_dex'], ['note', 'Доп. действие']] },
  { name: 'Благословение', dur: '10', conc: true, mods: [['atk', '+1к4'], ['save', '+1к4']] },
  { name: 'Длинный шаг', dur: '600', mods: [['speed', '+10']] },
  { name: 'Помощь', dur: '4800', mods: [['hpmax', '+5']] },
  { name: 'Ярость', dur: '100', mods: [['dmg_str', '+2'], ['adv', '', 'chk_str'], ['adv', '', 'sv_str'], ['res', 'дробящий'], ['res', 'колющий'], ['res', 'рубящий']] },
  { name: 'Героизм', dur: '10', conc: true, mods: [['note', 'Иммунитет к испугу, временные хиты каждый ход']] },
  { name: 'Невидимость', dur: '600', conc: true, mods: [['cond', 'Невидим'], ['note', 'До атаки или заклинания']] },
  { name: 'Полёт', dur: '100', conc: true, mods: [['spd_fly', '60']] },
  { name: 'Тёмное зрение', dur: '4800', mods: [['vis_dark', '150']] },
  { name: 'Доспехи мага', dur: '4800', mods: [['ac', '=13+ЛОВ']] },
  { name: 'Защита от энергии', dur: '600', conc: true, mods: [['note', 'Сопротивление выбранному виду урона']] },
];

// добавить эффект из шаблона (заклинание, способность, готовый пример)
function fxAdd(c, name, fx, conc, sid) {
  if (sid) c.effects = c.effects.filter(e => e.sid !== sid);   // повторно — счёт заново
  const mods = (fx.mods || []).filter(fxValid);
  if (!mods.length) return '';
  let note = '';
  if (conc) {
    const old = c.effects.filter(e => e.conc);
    if (old.length) { old.forEach(e => fxRemove(c, e.id, true)); note = ` (концентрация на «${old.map(e => e.name).join(', ')}» прервана)`; }
  }
  const d = fx.dur ?? '';
  const e = { id: uid(), name: name || 'Эффект', mods: mods.map(m => ({ id: uid(), k: m.k, v: String(m.v ?? ''), ...(m.t ? { t: m.t } : {}) })), left: /^\d+$/.test(d) ? +d : null, until: d === 'rest' || d === 'long' ? d : '', conc: !!conc, ...(sid ? { sid } : {}) };
  const before = calc(c).fx.hpmax;
  c.effects.push(e);
  // «Помощь» и похожие: рост максимума сразу добавляет столько же текущих хитов
  const up = calc(c).fx.hpmax - before;
  if (up > 0 && c.hp.cur != null) c.hp.cur += up;
  return `${e.name}: ${e.mods.map(fxModText).join(', ')}${fxDurText(e) ? ' · ' + fxDurText(e) : ''}${note}`;
}
function fxRemove(c, id, quiet) {
  c.effects = c.effects.filter(e => e.id !== id);
  const max = calc(c).val.hpmax;
  if (c.hp.cur != null && c.hp.cur > max) c.hp.cur = max;
  if (c.hp.cur != null && c.hp.cur >= max) c.hp.cur = null;
}
// новый раунд: длительность −1, закончившиеся снимаются
function fxTick(c) {
  const cn = concTick(c);
  const gone = [];
  c.effects.forEach(e => { if (e.left != null) { e.left--; if (e.left <= 0) gone.push(e); } });
  gone.forEach(e => fxRemove(c, e.id, true));
  return [...(cn ? [cn] : []), ...gone.map(e => e.name)];
}
// отдых: короткий снимает всё до часа и «до любого отдыха», долгий — всё, кроме «пока не уберу»
function fxRest(c, kind) {
  concRest(c, kind);
  const gone = c.effects.filter(e => e.until === 'rest' || (e.until === 'long' && kind === 'long') || (e.left != null && (kind === 'long' || e.left <= 600)));
  gone.forEach(e => fxRemove(c, e.id, true));
}

/* ---------- полоска эффектов в «Бою» ---------- */
function fxStripHtml(c) {
  return `<div class="fx-strip">
    <span class="lbl">${ic('sparkles')} Эффекты</span>
    ${fxChips(c)}
    <button class="ph-add fx-addb" data-act="fx-add">${ic('plus')}Эффект</button>
  </div>`;
}
function fxChips(c) {
  return `${c.effects.map(e => `<span class="fx-chip${e.conc ? ' conc' : ''}" title="${esc(e.mods.map(fxModText).join('\n'))}">
      <b>${esc(e.name)}</b><span>${esc(e.mods.filter(m => m.k !== 'note').map(fxModText).join(' · ') || e.mods.map(fxModText).join(' · '))}</span>
      ${fxDurText(e) ? `<em>${fxDurText(e)}</em>` : ''}${e.conc ? '<i title="Концентрация">К</i>' : ''}
      <button class="icon" data-act="fx-del" data-v="${e.id}" title="Снять эффект">${ic('x')}</button></span>`).join('')}`;
}

/* ---------- редактор эффекта у заклинания / способности ---------- */
// worn — предмет: действует, пока надет, срока нет; title — своё название раздела
function fxFields(p, x, { worn, title } = {}) {
  const fx = x.fx || { mods: [], dur: '10' }, ms = fx.mods || [];
  return `<div class="wide fx-ed">
    <div class="fx-h"><span class="lbl">${ic('sparkles')} ${title || 'Эффект на себя'}</span>
      ${ms.length && !worn ? `<label class="fx-dur"><span>Длится</span>${sel(p + 'fx.dur', fx.dur ?? '10', FX_DUR)}</label>` : ''}
      <button class="ph-add" data-act="fx-mod-add" data-v="${p}" title="Бонусы, преимущество, подмена характеристики, скорости, зрение, состояния">${ic('plus')}Изменение</button></div>
    ${ms.length ? `<div class="fx-list">${ms.map(m => fxModRow(p, m)).join('')}</div>` : ''}
  </div>`;
}
const fxKindBtn = (p, m, w) => { const v = m[w], n = v === 'sub' ? 'Подмена' : FX_KIND[v]; return `<button type="button" class="fx-kb${n ? '' : ' none'}" data-act="fx-kind" data-v="${p}" data-n="${m.id}" data-w="${w}" title="${esc(n ? FX_KIND[v] : w === 'k' ? 'Что меняет' : 'На какие броски')}"><span>${esc(n || (w === 'k' ? 'Что меняет' : 'Какие броски'))}</span>${ic('down')}</button>`; };
const fxIn = (path, v, cls, ph, title) => fld(path, v, cls, ph).replace('<input ', `<input title="${esc(title)}" `);
function fxModRow(p, m) {
  const q = p + 'fx.mods.' + m.id + '.', T = fxType(m.k || '');
  let body = '';
  if (!m.k) body = '';
  else if (T === 'num') body = `${fxIn(q + 'v', m.v, 'fx-v', /^ab_/.test(m.k) ? '+2 или =19' : m.k === 'ac' ? '+2 или =13+ЛОВ' : '+2', FX_HELP)}<b class="fx-pv" data-fxpv="${q}v"></b>`;
  else if (T === 'sub') body = `${fxKindBtn(p, m, 't')}<span class="fx-w">от</span>${sel(q + 'v', m.v || 'str', ABILS.map(a => [a.k, a.n]))}`;
  else if (T === 'adv') body = fxKindBtn(p, m, 't');
  else if (T === 'ft') body = `${fxIn(q + 'v', m.v, 'fx-v fx-ft', m.k === 'spd_fly' ? '60, СКОР' : '60', 'В футах: число или формула (СКОР — равна скорости ходьбы)')}<b class="fx-pv" data-fxpv="${q}v"></b><span class="fx-w">фт</span>`;
  else if (T === 'cond') body = sel(q + 'v', m.v || CONDITIONS[0], CONDITIONS.map(x => [x, x]));
  else if (T === 'dmgt') body = sel(q + 'v', m.v || 'огонь', (typeof DEF_DMG !== 'undefined' ? DEF_DMG : DMG_TYPES).map(x => [x[0], x[0]]));
  else if (T === 'note') body = fxIn(q + 'v', m.v, 'fx-note', 'Что даёт', 'Текст для подсказки, на числа не влияет');
  return `<div class="fx-row${T === 'note' ? ' wide' : ''}" data-ty="${T}">${fxKindBtn(p, m, 'k')}${body}${m.if ? `<span class="fx-w">${FX_IF[m.if] || ''}</span>` : ''}<button type="button" class="icon fx-x" data-act="fx-mod-del" data-v="${p}" data-n="${m.id}" title="Убрать изменение">${ic('x')}</button></div>`;
}
// значения по умолчанию при смене вида изменения
function fxKindSet(m, k) {
  const was = m.k ? fxType(m.k) : '', T = fxType(k);
  m.k = k;
  if (T === was && T !== 'cond' && T !== 'dmgt') return;
  if (T === 'sub') { m.t ||= 'check'; m.v = ABN[m.v] ? m.v : 'str'; }
  else if (T === 'adv') { m.t ||= 'check'; m.v = ''; }
  else if (T === 'cond') m.v = CONDITIONS.includes(m.v) ? m.v : k === 'cimm' ? 'Испуган' : 'Невидим';
  else if (T === 'dmgt') m.v = DMG[m.v] || m.v === 'немагическое оружие' ? m.v : 'огонь';
  else m.v = '';
  if (T !== 'sub' && T !== 'adv') delete m.t;
}
// выбор «что меняет» / «какие броски»: группы и поиск
function fxKindPicker(b) {
  const x = pathObj(b.dataset.v), m = x?.fx?.mods.find(y => y.id === b.dataset.n), w = b.dataset.w;
  if (!m) return;
  const groups = w === 't' ? (m.k === 'sub' ? FX_TGT_GROUPS : FX_TGT_GROUPS.map(([g, l]) => [g, l.filter(([k]) => k !== 'spell')])) : FX_GROUPS;
  const { p } = popover(b, 'pk fxkp', () => `<div class="pk-h fxk-h">${ic('search')}<input class="fxk-q" placeholder="${w === 't' ? 'Какие броски…' : 'Найти: Сила, КД, полёт…'}" autocomplete="off"></div>
    <div class="pk-body">${groups.map(([g, l]) => `<div class="fxk-g"><div class="stk-g">${g}</div>${l.map(([k, n]) => `<button class="fxk-o${m[w] === k ? ' on' : ''}" data-fk="${k}"><span>${esc(n)}</span>${m[w] === k ? ic('check') : ''}</button>`).join('')}</div>`).join('')}</div>`,
  (e, pp) => {
    const o = e.target.closest('[data-fk]'); if (!o) return;
    if (w === 'k') fxKindSet(m, o.dataset.fk); else m.t = o.dataset.fk;
    const T = fxType(m.k);
    if (w === 'k' && ['num', 'ft', 'note'].includes(T)) App.focusNew = b.dataset.v + 'fx.mods.' + m.id + '.v';
    pp.close(); App.touch(); App.render();
  });
  const q = $('.fxk-q', p); q.focus();
  p.oninput = () => {
    const t = q.value.trim().toLowerCase();
    for (const g of $$('.fxk-g', p)) {
      const hit = g.querySelector('.stk-g').textContent.toLowerCase().includes(t);
      let any = false;
      for (const o of $$('.fxk-o', g)) { const on = !t || hit || o.textContent.toLowerCase().includes(t); o.hidden = !on; any ||= on; }
      g.hidden = !any;
    }
  };
  p.onkeydown = e => { if (e.key === 'Enter') { const o = $$('.fxk-o', p).find(y => !y.hidden && !y.closest('[hidden]')); o?.click(); } };
}

/* ---------- обновление без перерисовки: подсказки формул, преимущество, характеристики, состояния ---------- */
function fxRefresh(c, R, root) {
  for (const el of $$('[data-fxpv]', root)) {
    const v = $(`[data-k="${el.dataset.fxpv}"]`, root)?.value ?? '', t = String(v).trim(), pv = fxPreview(c, v, el.closest('[data-ty="ft"]'));
    el.textContent = /^[+\-−]?\d+$/.test(t) ? '' : pv;   // простое число подсказки не требует
    el.classList.toggle('bad', pv === '?'); el.title = pv === '?' ? 'Не разобрать формулу.\n' + FX_HELP : pv ? 'Сейчас на персонаже: ' + pv : '';
  }
  for (const el of $$('[data-rv]', root)) {
    const k = el.dataset.rv, a = fxAdv(R, k), ds = R.fxd?.[k];
    el.classList.toggle('fx-adv', a === 'adv'); el.classList.toggle('fx-dis', a === 'dis'); el.classList.toggle('fx-dice', !!ds);
    const tip = [a && `${a === 'adv' ? 'Преимущество' : 'Помеха'}: ${(R[a][k] || []).join(', ')}`, ds && `Добавляется ${fxDiceText(ds)}`, R.fxBy?.[k] && `Изменено: ${R.fxBy[k].join(', ')}`].filter(Boolean).join('\n');
    el.title = tip;
  }
  for (const a of ABILS) {
    const el = $(`[data-k="ab.${a.k}"]`, root), e = R.abE?.[a.k], own = num(c.ab[a.k]) || 0;
    if (!el || document.activeElement === el) continue;
    const on = e != null && e !== own;
    el.classList.toggle('fxon', on); el.classList.toggle('fxdn', on && e < own);
    el.value = on ? e : (c.ab[a.k] ?? '');
    el.title = on ? `С эффектами: ${e} (своё ${own}). Щёлкните, чтобы изменить своё` : '';
  }
  for (const b of $$('.cond', root)) {
    const src = R.conds?.[b.dataset.v];
    b.classList.toggle('fxc', !!src);
    if (src) b.title = `От эффекта «${src}»`; else if (b.title.startsWith('От эффекта')) b.title = '';
  }
}
// правка значения характеристики под эффектом: в поле — своё значение
document.addEventListener('focusin', e => {
  const el = e.target, k = el.dataset?.k;
  if (k && /^ab\.\w+$/.test(k) && el.classList.contains('fxon')) { el.value = App.cur.ab[k.slice(3)] ?? ''; el.classList.remove('fxon', 'fxdn'); el.title = ''; }
});

const pathObj = p => { const ps = p.replace(/\.$/, '').split('.'); let o = App.cur; for (const k of ps) o = Array.isArray(o) ? o.find(x => x.id === k) : o[k]; return o; };

const fxSelGroups = (id, v) => `<select id="${id}">${FX_GROUPS.map(([g, l]) => { const xs = l.filter(([k]) => ['num', 'ft', 'note'].includes(fxType(k))); return xs.length ? `<optgroup label="${esc(g)}">${xs.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
/* ---------- окно «+ Эффект»: готовые примеры и свой ---------- */
function fxPicker(anchor) {
  const c = App.cur, st = { k: 'ac', dur: '10' };
  popover(anchor, 'pk fxp', () => `
    <div class="pk-h">Эффект на себя</div>
    <div class="pk-body">
      <div class="stk-g">Готовые</div>
      ${FX_PRESETS.map((x, i) => `<button class="tm-opt" data-fxp="${i}"><b>${esc(x.name)}${x.conc ? ' <span class="tag">К</span>' : ''}</b><small>${esc(x.mods.map(([k, v, t]) => fxModText({ k, v, t })).join(' · '))} · ${FX_DUR.find(d => d[0] === x.dur)?.[1] || ''}</small></button>`).join('')}
      <div class="stk-g">Свой</div>
      <div class="fxp-own">
        <input id="fxp-n" placeholder="Название" autocomplete="off">
        <div class="cc-row">${fxSelGroups('fxp-k', st.k)}<input id="fxp-v" class="sm" placeholder="+2" autocomplete="off"></div>
        <div class="cc-row">${sel('', st.dur, FX_DUR).replace('<select ', '<select id="fxp-d" ')}<label class="chk"><input type="checkbox" id="fxp-c"><span>Концентрация</span></label></div>
        <button class="primary" data-fxown="1">${ic('plus')}Добавить</button>
      </div>
    </div>`, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    let msg = '';
    if (b.dataset.fxp != null) { const x = FX_PRESETS[+b.dataset.fxp]; App.snap(''); msg = fxAdd(c, x.name, { dur: x.dur, mods: x.mods.map(([k, v, t]) => ({ k, v, t })) }, x.conc); }
    if (b.dataset.fxown) {
      const v = $('#fxp-v').value.trim(); if (!v) { $('#fxp-v').focus(); return; }
      App.snap(''); msg = fxAdd(c, $('#fxp-n').value.trim() || 'Эффект', { dur: $('#fxp-d').value, mods: [{ k: $('#fxp-k').value, v }] }, $('#fxp-c').checked);
    }
    if (!msg) return;
    App._undo.msg = 'Эффект: ' + msg;
    p.close(); App.touch(); App.render();
  });
}

Object.assign(ACTS, {
  'fx-add'(b) { fxPicker(b); return 'keep'; },
  'fx-del'(b) { const e = App.cur.effects.find(x => x.id === b.dataset.v); App.snap(`Эффект «${e?.name || ''}» снят`); fxRemove(App.cur, b.dataset.v); if (e?.conc) App.cur.conc = null; },
  'fx-mod-add'(b) {
    const x = pathObj(b.dataset.v); if (!x) return;
    x.fx ||= { mods: [], dur: '10' }; const m = { id: uid(), k: '', v: '' }; x.fx.mods.push(m);
    App.touch(); App.render();
    const kb = $(`#sheet [data-act="fx-kind"][data-n="${m.id}"][data-w="k"]`); if (kb) fxKindPicker(kb);
    return 'keep';
  },
  'fx-kind'(b) { fxKindPicker(b); return 'keep'; },
  'fx-mod-del'(b) { const x = pathObj(b.dataset.v); if (x?.fx) x.fx.mods = x.fx.mods.filter(m => m.id !== b.dataset.n); },
});
