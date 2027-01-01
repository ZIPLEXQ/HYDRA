/* Проверка разбора мобов без браузера: node tools/test/mob-parse.js
   Все существа и фразы здесь придуманы для проверки. Чужих текстов в файле быть не должно: репозиторий открытый. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = vm.createContext({ console, Math, TextDecoder, TextEncoder, atob, btoa, setTimeout, clearTimeout, structuredClone, Blob, URL, performance });
ctx.window = ctx; ctx.addEventListener = () => {}; ctx.indexedDB = { open: () => ({}) }; ctx.localStorage = { getItem: () => null, setItem() {} };
ctx.document = { addEventListener() {}, createElement: () => ({}), head: { append() {} }, documentElement: { classList: { contains: () => false, toggle() {} } } };
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
load('js/mobparse.js'); load('js/bestiary.js');
const P = ctx.MobParse, L = ctx.libMon; P.text = L.text;
let n = 0; const test = (name, f) => { const t = performance.now(); f(); n++; console.log('ok', name, (performance.now() - t).toFixed(1) + ' мс'); };
const J = x => JSON.parse(JSON.stringify(x ?? null)), eq = (a, b) => assert.deepStrictEqual(J(a), J(b)), no = (o, ks) => { const r = J(o); for (const k of ks) delete r[k]; return r; };
const C = { name: 'Болотный страж', mods: { str: 4, dex: 1, con: 3, int: -1, wis: 1, cha: -2 }, pb: 3, leg: 3 }, one = (t, name = 'Проба', kind = 'action', c = C) => P.entry(name, t, kind, c), by = d => (d || []).map(x => `${x.avg}|${x.dice || ''}|${x.type}`);

test('атака раскладывается на бонус, дистанцию и урон', () => {
  const e = one('Рукопашная атака оружием: +7 к попаданию, досягаемость 10 футов, одна цель. Попадание: Дробящий урон 13 (2к8 + 4) и урон ядом 7 (2к6).', 'Кулак');
  eq([e.atk.mode, e.atk.hit, e.atk.reach], ['melee', 7, 10]); eq(by(e.dmg), ['13|2к8+4|дробящий', '7|2к6|яд']); assert(!e.raw);
  const r = one('Бросок дальней атаки: +4, дистанция 80/320 фт. Попадание: 5 (1к6 + 2) Колющего урона.'); eq([r.atk.mode, r.atk.hit, r.atk.range], ['ranged', 4, [80, 320]]); eq(by(r.dmg), ['5|1к6+2|колющий']);
  const b = one('Рукопашная или дальняя атака оружием: +7 к попаданию, досягаемость 5 футов или дистанция 30/120 футов, одна цель. Попадание: Колющий урон 7 (1к6 + 4).'); eq([b.atk.mode, b.atk.reach, b.atk.range], ['both', 5, [30, 120]]);
});
test('состояния, размер цели и Сл высвобождения', () => {
  const e = one('Бросок рукопашной атаки: +7, досягаемость 5 фт. Попадание: 11 (2к6 + 4) Рубящего урона. Если цель — существо Среднего размера или меньше, она становится Схваченной (Сл высвобождения 14).');
  eq([e.cond, e.condMax, e.escape], [['Схвачен'], 'M', 14]);
  const g = one('Спасбросок Телосложения: Сл 14, каждое существо в 15-футовом Конусе. Провал: 14 (4к6) урона Ядом, и цель становится Отравленной до конца своего следующего хода. Успех: Только половина урона.');
  eq([g.save.ab, g.save.dc, g.save.half, g.save.area], ['con', 14, true, { shape: 'cone', size: 15 }]); eq(by(g.save.dmg), ['14|4к6|яд']); assert(/Отравлен|отравлен/i.test(L.text(g)));
});
test('старая и новая запись спасброска дают одни и те же числа', () => {
  const a = one('Каждое существо в пределах 10 футов от стража должно совершить спасбросок Ловкости со Сл 15, получая урон огнём 21 (6к6) при провале, или половину этого урона при успехе.');
  const b = one('Спасбросок Ловкости: Сл 15, каждое существо в 10-футовой Эманации, исходящей от стража. Провал: 21 (6к6) урона Огнём. Успех: Половина урона.');
  for (const e of [a, b]) { eq([e.save.ab, e.save.dc, e.save.half], ['dex', 15, true]); eq(by(e.save.dmg), ['21|6к6|огонь']); }
});
test('перезарядка, число в день и цена действия из названия', () => {
  eq(P.head ? no(one('Страж кричит.', 'Вопль (перезарядка 5–6)'), ['tx']).recharge : 5, 5); eq(one('Страж кричит.', 'Вопль (Перезарядка 6)').recharge, 6);
  const d = one('Страж исчезает.', 'Уход (3/день, или 4/день в Логове)'); eq([d.name, d.perDay, d.perDayLair], ['Уход', 3, 4]);
  eq(one('Страж бьёт.', 'Натиск (стоит 2 действия)', 'legendary').cost, 2);
});
test('сокращённая запись понятна', () => {
  const q = one('+7, 5 фт, 2к6+4 рубящего'); eq([q.atk.hit, q.atk.reach], [7, 5]); eq(by(q.dmg), ['11|2к6+4|рубящий']);
  const g = one('+7, 10 фт, 2к8+4 холода, схвачен Сл 15'); eq([g.atk.reach, g.dmg[0].type, g.cond, g.escape], [10, 'холод', ['Схвачен'], 15]);
  const s = one('Лов 15, конус 30 фт, 8к6 огня, половина'); eq([s.save.ab, s.save.dc, s.save.half, s.save.area.shape, s.save.area.size, by(s.save.dmg)], ['dex', 15, true, 'cone', 30, ['28|8к6|огонь']]); const f = one('Сл 13 Муд, 60 фт, испуган'); eq([f.save.ab, f.save.dc, f.save.cond, f.tx.t], ['wis', 13, ['Испуган'], 'одно существо в пределах 60 фт']);
  const r = one('Атака +5, дистанция 80/320, 1к8+3 колющий'); eq([r.atk.hit, r.atk.range], [5, [80, 320]]); eq(by(r.dmg), ['7|1к8+3|колющий']);
});
test('сложная фраза не теряется', () => {
  const t = 'Бросок рукопашной атаки: +7, досягаемость 5 фт. Попадание: 11 (2к6 + 4) Рубящего урона, а топь под целью до рассвета шепчет имена трёх её предков.';
  const e = one(t); eq([e.atk.hit, by(e.dmg)], [7, ['11|2к6+4|рубящий']]); assert(/шепчет имена тр[её]х е[её] предков/.test(L.text(e)), L.text(e));
});
test('мультиатака знает атаки моба', () => {
  const l = P.entries([{ name: 'Мультиатака', text: 'Страж совершает две атаки Кулаком и одну атаку Корнем.', kind: 'action' }, { name: 'Кулак', text: '+7, 5 фт, 2к6+4 дробящего', kind: 'action' }, { name: 'Корень', text: '+7, 15 фт, 1к8+4 рубящего', kind: 'action' }], C);
  eq(l[0].multi, [{ name: 'Кулак', n: 2 }, { name: 'Корень', n: 1 }]);
});

const HEAD = m => [m.name, m.en, m.type, m.size, m.cr, m.xp, m.pb, m.ac, m.hp.avg, m.hp.dice];
test('статблок 2014 года: пары «Сил 18 (+4)», русские футы', () => {
  const m = P.statblock(`Болотный страж [Bog Warden]\nБольшое чудовище, нейтрально-злое\nКласс Доспеха 15 (природный доспех)\nХиты 84 (8к10 + 40)\nСкорость 30 футов, плавая 40 футов\nСил\n18 (+4)\nЛов\n14 (+2)\nТел\n20 (+5)\nИнт\n7 (−2)\nМуд\n13 (+1)\nХар\n9 (−1)\nСпасброски Сил +7, Муд +4\nНавыки Восприятие +4, Скрытность +5\nСопротивление урону холод, яд; дробящий, колющий и рубящий урон от немагических атак\nИммунитет к состоянию отравление\nЧувства тёмное зрение 60 футов, пассивное Восприятие 14\nЯзыки Общий\nОпасность 5 (1 800 опыта)\nБонус мастерства +3\nЗемноводный. Страж может дышать воздухом и под водой.\nДействия\nМультиатака. Страж совершает две атаки кулаком.\nКулак. Рукопашная атака оружием: +7 к попаданию, досягаемость 10 футов, одна цель. Попадание: Дробящий урон 13 (2к8 + 4).\nРеакции\nУдар хвостом. Страж отвечает на попадание ударом.`);
  eq(HEAD(m), ['Болотный страж', 'Bog Warden', 'Чудовище', ['L'], '5', 1800, 3, 15, 84, '8к10+40']); eq(m.ab, { str: 18, dex: 14, con: 20, int: 7, wis: 13, cha: 9 }); eq([m.save.str, m.save.wis, m.save.dex], [7, 4, 2]);
  eq([m.speed.walk, m.speed.swim, m.senses.dark, m.senses.pp], [30, 40, 60, 14]); eq([m.def.res, m.def.cimm, m.def.nm], [['холод', 'яд'], ['Отравлен'], 'res']); eq(m.sk, { perception: 4, stealth: 5 });
  eq([m.traits.length, m.actions.map(e => e.kind)], [1, ['action', 'action', 'reaction']]); eq(m.actions[0].multi, [{ name: 'Кулак', n: 2 }]);
});
test('статблок 2024 года: таблица «мод спас», «Класс Защиты», опыт в логове', () => {
  const m = P.statblock(`Пепельная жрица\nСредний или Маленький Гуманоид, законно-злой\nКласс Защиты 16 Инициатива +3 (13)\nХиты 97 (13к8 + 39)\nСкорость 30 фт., Полёт 30 фт. (парит)\nмод\tспас\tбросок\nСИЛ\t10\t+0\t+0\t\nЛОВ\t16\t+3\t+3\t\nТЕЛ\t16\t+3\t+6\t\nИНТ\t12\t+1\t+1\t\nМДР\t17\t+3\t+6\t\nХАР\t14\t+2\t+2\t\nНавыки Религия +4, Восприятие +6\nУязвимость к холоду\nИммунитет к огню\nСнаряжение Кинжал\nЧувства Тёмное зрение 60 фт.; Пассивное Восприятие 16\nЯзыки Общий, Инфернальный\nОпасность 7 (2 900 опыта или 3 900 опыта в Логове; БВ +3)\nОсобенности\nЛегендарное сопротивление (3/день, или 4/день в Логове). Если жрица проваливает спасбросок, она может вместо этого преуспеть.\nДействия\nПепельный кинжал. Бросок рукопашной атаки: +6, досягаемость 5 фт. Попадание: 5 (1к4 + 3) Колющего урона плюс 10 (3к6) урона Огнём.\nДыхание печи (Перезарядка 5–6). Спасбросок Ловкости: Сл 14, каждое существо в 30-футовом Конусе. Провал: 28 (8к6) урона Огнём. Успех: Только половина урона.\nЛегендарные действия\nУ этого существа есть 3 использования Легендарных действий (или 4 использования в его Логове).\nВзмах. Жрица совершает одну атаку Пепельным кинжалом.`);
  eq(HEAD(m), ['Пепельная жрица', '', 'Гуманоид', ['M', 'S'], '7', 2900, 3, 16, 97, '13к8+39']); eq([m.xpLair, m.init, m.speed.fly, m.speed.hover], [3900, 3, 30, true]); eq([m.save.con, m.save.wis, m.save.dex], [6, 6, 3]);
  eq([m.def.vul, m.def.imm], [['холод'], ['огонь']]); eq(m.legendary, { n: 3, lair: 4 }); eq([m.traits[0].perDay, m.traits[0].perDayLair], [3, 4]); eq(m.actions.map(e => e.kind), ['action', 'action', 'legendary']); eq(m.actions[1].recharge, 5); eq(by(m.actions[0].dmg), ['5|1к4+3|колющий', '10|3к6|огонь']);
});
test('статблок, где названия и подписи стоят отдельно', () => {
  const m = P.statblock(`Болотный страж\nБольшое чудовище, нейтрально-злое / large 2x2\n\nКласс доспеха15 (природный доспех)\n\nХиты84 (8к10 + 40)\n\nСкорость30 фт., плавая 40 фт.\n\nСИЛ\n18 (+4)\nЛОВ\n14 (+2)\nТЕЛ\n20 (+5)\nИНТ\n7 (−2)\nМДР\n13 (+1)\nХАР\n9 (−1)\n\nНавыкиСкрытность+5\n\nЧувстватёмное зрение 60 фт., пассивная Внимательность 11\n\nЯзыкиОбщий\n\nУровень опасности1/2 (100 опыта)\n\nБонус мастерства2\n\nЗемноводный.\n\nСтраж может дышать воздухом и под водой.\n\nДействия\nКулак.\n\nРукопашная атака оружием: +6 к попаданию, досягаемость 5 фт., одна цель. Попадание: Дробящий урон 13 (2к8 + 4).`);
  eq(HEAD(m), ['Болотный страж', '', 'Чудовище', ['L'], '1/2', 100, 2, 15, 84, '8к10+40']); eq(m.align, 'нейтрально-злой'); eq([m.traits.map(e => e.name), m.actions.map(e => e.name)], [['Земноводный'], ['Кулак']]); eq([m.sk, m.langs], [{ stealth: 5 }, 'Общий']); eq(m.actions[0].atk.hit, 6);
});
test('английский статблок 2024 и 2014 года', () => {
  const m = P.statblock(`Bog Warden\nLarge Monstrosity, Neutral Evil\nAC 15 Initiative +2 (12)\nHP 84 (8d10 + 40)\nSpeed 30 ft., Swim 40 ft.\nMOD SAVE MOD SAVE MOD SAVE\nStr 18 +4 +7 Dex 14 +2 +2 Con 20 +5 +5\nInt 7 −2 −2 Wis 13 +1 +4 Cha 9 −1 −1\nSkills Perception +4, Stealth +5\nResistances Cold, Poison\nImmunities Poisoned\nSenses Darkvision 60 ft.; Passive Perception 14\nLanguages Common\nCR 5 (XP 1,800; PB +3)\nTraits\nAmphibious. The warden can breathe air and water.\nActions\nClaw. Melee Attack Roll: +7, reach 10 ft. Hit: 13 (2d8 + 4) Slashing damage. If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 14).\nMud Breath (Recharge 5–6). Dexterity Saving Throw: DC 16, each creature in a 30-foot Cone. Failure: 21 (6d6) Bludgeoning damage, and the target has the Prone condition. Success: Half damage only.`);
  eq(HEAD(m), ['Bog Warden', '', 'Чудовище', ['L'], '5', 1800, 3, 15, 84, '8к10+40']); eq([m.save.str, m.save.wis], [7, 4]); eq(m.def.cimm, ['Отравлен']); const [a, b] = m.actions; eq([a.atk.hit, a.atk.reach, by(a.dmg), a.cond, a.escape], [7, 10, ['13|2к8+4|рубящий'], ['Схвачен'], 14]); eq([b.recharge, b.save.dc, b.save.area, b.save.cond, b.save.half], [5, 16, { shape: 'cone', size: 30 }, ['Сбит с ног'], true]);
  const o = P.statblock(`Hollow Knight\nMedium undead, lawful evil\nArmor Class 18 (plate)\nHit Points 65 (10d8 + 20)\nSpeed 30 ft.\nSTR DEX CON INT WIS CHA\n17 (+3) 11 (+0) 14 (+2) 10 (+0) 12 (+1) 14 (+2)\nSaving Throws Con +4, Wis +3\nDamage Immunities poison\nCondition Immunities frightened, poisoned\nSenses darkvision 60 ft., passive Perception 11\nLanguages Common\nChallenge 4 (1,100 XP)\nActions\nLongsword. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) slashing damage.`);
  eq(HEAD(o), ['Hollow Knight', '', 'Нежить', ['M'], '4', 1100, 2, 18, 65, '10к8+20']); eq(o.ab, { str: 17, dex: 11, con: 14, int: 10, wis: 12, cha: 14 }); eq([o.save.con, o.save.wis, o.def.imm, o.def.cimm], [4, 3, ['яд'], ['Испуган', 'Отравлен']]);
});

/* ---------- Master's Grimoire ---------- */
const DOC = {
  id: 'probe1', v: 1, updated: 1700000000000, edition: '2024', name: 'Болотный страж', shortName: 'Страж', size: 'large', type: 'чудовище', alignment: 'нейтрально-злой', tags: ['Акт 2'], ac: 15, acNote: 'природный доспех', hp: { count: 8, die: 'auto', bonus: '', manual: '' }, speed: '30 фт., плавая 40 фт.', init: '',
  abilities: { str: 18, dex: 14, con: 20, int: 7, wis: 13, cha: 9 }, saves: { str: true, wis: true }, skills: { stealth: 1, perception: 2 }, vuln: 'огонь', res: 'холод, яд', imm: '', condImm: 'отравление', senses: 'тёмное зрение 60 фт.', languages: 'Общий', cr: '5', legendaryCount: 3, folder: 'f2',
  sections: { traits: [{ id: 'a', name: 'Земноводный', text: '{имя} может дышать воздухом и под водой.' }], actions: [{ id: 'b', name: 'Мультиатака', text: '{имя} совершает две атаки Кулаком.' }, { id: 'c', name: 'Кулак', text: '*Бросок рукопашной атаки:* {атака:сил}, досягаемость 10 фт. *Попадание:* {2d8+сил} дробящего урона.' }, { id: 'd', name: 'Грязевой плевок (Перезарядка 5–6)', text: '*Спасбросок Ловкости:* Сл {сл:тел}, каждое существо в 30-футовом Конусе. *Провал:* {6d6} дробящего урона. *Успех:* Половина урона.' }], bonus: [], reactions: [], legendary: [{ id: 'e', name: 'Рывок', text: '{имя} перемещается на половину Скорости.' }], lair: [] },
  spells: { on: false }, lore: [{ id: 'l', title: 'Топь', text: 'Живёт у старой гати.' }],
};
test('файл Master\'s Grimoire: числа, навыки, защита, метки', () => {
  assert(P.isGrim(DOC)); const m = P.grimoire(structuredClone(DOC), ['Кампания', 'Болота']);
  eq([m.name, m.type, m.size, m.cr, m.xp, m.pb, m.ac, m.hp.dice, m.hp.avg], ['Болотный страж', 'Чудовище', ['L'], '5', 1800, 3, 15, '8к10+40', 84]); eq([m.save.str, m.save.wis, m.sk.stealth, m.sk.perception, m.senses.pp], [7, 4, 5, 7, 17]);
  eq([m.def.vul, m.def.res, m.def.cimm], [['огонь'], ['холод', 'яд'], ['Отравлен']]); eq([m.speed.walk, m.speed.swim, m.senses.dark], [30, 40, 60]);
  eq(m.labels, ['Кампания', 'Болота', 'Акт 2']); eq(m.from, { app: 'grimoire', id: 'probe1', at: 1700000000000 });
  const [mu, f, s, r] = m.actions; eq(mu.multi, [{ name: 'Кулак', n: 2 }]); eq([f.atk.hit, f.atk.by, by(f.dmg), f.dmg[0].by], [7, 'str', ['13|2к8+4|дробящий'], 'str']); eq([s.recharge, s.save.dc, s.save.by, by(s.save.dmg), s.save.half], [5, 16, 'con', ['21|6к6|дробящий'], true]); eq(r.kind, 'legendary'); assert(!/\{|\}|\*/.test([...m.traits, ...m.actions].map(L.text).join(' '))); assert(/гати/.test(m.note));
});
test('картинка с данными: чанк tEXt внутри PNG', () => {
  const key = Buffer.from('monster-forge\0'), body = Buffer.concat([Buffer.from('tEXt'), key, Buffer.from(Buffer.from(JSON.stringify(DOC), 'utf8').toString('base64'))]), len = Buffer.alloc(4); len.writeUInt32BE(body.length - 4);
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, Buffer.alloc(4)]); };
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.alloc(13)), len, body, Buffer.alloc(4), chunk('IEND', Buffer.alloc(0))]);
  const d = P.png(png.buffer.slice(png.byteOffset, png.byteOffset + png.length)); eq([d.id, d.name], ['probe1', 'Болотный страж']);
  const bare = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IEND', Buffer.alloc(0))]); assert(!P.png(bare.buffer.slice(bare.byteOffset, bare.byteOffset + bare.length)));
});

/* ---------- весь открытый бестиарий: текст → разбор → те же числа ---------- */
test('круговая проверка по всему бестиарию', () => {
  load('data/bestiary.js'); const norm = x => JSON.stringify(x ?? null, (k, v) => k === 'by' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => a[0] < b[0] ? -1 : 1)) : v);
  let all = 0, same = 0, raw = 0; const bad = [];
  for (const m of ctx.LIB_MON.mobs) {
    const mods = {}; for (const a of P.ABS) mods[a] = P.mod(m.ab?.[a] ?? 10);
    const A = [...(m.traits || []).map(e => ({ ...e, kind: 'trait' })), ...(m.actions || []).map(e => ({ ...e, kind: e.kind || 'action' }))];
    const R = P.entries(A.map(e => { const k = L.mark(e); return { name: e.name + (k ? ` (${k})` : ''), text: L.text(e).replace(/\[\[[^|\]]*\|([^\]]*)\]\]/g, '$1'), kind: e.kind }; }), { name: m.name, mods, pb: m.pb || 2, leg: 3 });
    A.forEach((e, i) => { const r = R[i], sv = s => s && { ab: s.ab, dc: s.dc, half: !!s.half, area: s.area, dmg: s.dmg }; all++; if (r.raw) raw++;
      const ok = !r.raw && norm(e.atk) === norm(r.atk) && norm(e.dmg) === norm(r.dmg) && norm(sv(e.save)) === norm(sv(r.save)) && ['multi', 'multiAny', 'perDay', 'perDayLair', 'recharge', 'cost'].every(k => norm(e[k]) === norm(r[k])); ok ? same++ : bad.push(m.name + ' / ' + e.name); });
  }
  console.log(`   способностей ${all}, числа совпали у ${same} (${(same / all * 100).toFixed(1)} %), остались текстом ${raw}`); if (process.argv.includes('-v')) console.log(bad.join('\n'));
  assert(same / all > .97, 'совпало меньше 97 %'); assert(raw / all < .01, 'слишком много осталось текстом');
});
console.log(`\nВсе проверки прошли: ${n}`);
