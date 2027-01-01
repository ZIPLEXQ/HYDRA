/* Сборка data/bestiary.js: числа (srd-mon.js) + русские названия (srd-mon-ru.js) + описания (srd-mon-text.json).
   node tools/library/bestiary.js <mon.json> [--a5e <a5e.json>] [--check] [--out <файл>]
   --a5e: добавить мобов A5E SRD (числа a5e-mon.js, сборка a5e.js). --check: сверить числа русского текста с английским оригиналом и показать расхождения.
   --out: собрать черновик в другой файл, data/bestiary.js не трогать. --all 1: показать все замечания, а не первые 40. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const MON = process.argv[2], ARGS = process.argv.slice(3), CHECK = ARGS.includes('--check'), opt = k => ARGS.includes(k) ? ARGS[ARGS.indexOf(k) + 1] : '', A5E = opt('--a5e'), ROOT = path.join(__dirname, '../..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const RU = require('./srd-mon-ru.js'), TX = JSON.parse(rd('tools/library/srd-mon-text.json')), K = RU.key, { token, nameOf: iconName } = require('./tokens.js');
const box = { document: { addEventListener() {} } }; box.window = box; vm.createContext(box); vm.runInContext(rd('data/lib24.js'), box); vm.runInContext(rd('js/bestiary.js'), box);
const libMon = box.libMon, SP = new Map(box.LIB24.spells.map(s => [K(s.en).toLowerCase(), s]));
const spell = en => SP.get(K(en).toLowerCase()) || [...SP].find(([k]) => k.endsWith("'s " + K(en).toLowerCase()))?.[1];
const bad = [], W = (m, t) => bad.push(`${m.en}: ${t}`);

/* ---------- мультиатаки, которые не раскладываются на «столько-то таких-то» ---------- */
const MULTI = {
  'Aboleth': 'Совершает две атаки «{Tentacle}» и применяет «{Consume Memories}» или «{Dominate Mind}», если что-то из них доступно.',
  'Barbed Devil': 'Совершает одну атаку «{Claws}» и одну атаку «{Tail}» либо две атаки «{Hurl Flame}».',
  'Clay Golem': 'Совершает две атаки «{Slam}» или три, если в этот ход применил «{Hasten}».',
  'Doppelganger': 'Совершает две атаки «{Slam}» и применяет «{Unsettling Visage}», если доступно.',
  'Dryad': 'Совершает одну атаку «{Vine Lash}» или «{Thorn Burst}» и может через «{Spellcasting}» сотворить [[Charm Monster]].',
  'Erinyes': 'Совершает три атаки «{Withering Sword}» и может применить «{Entangling Rope}».',
  'Glabrezu': 'Совершает две атаки «{Pincer}» и применяет «{Pummel}» или «{Spellcasting}».',
  'Hydra': 'Совершает столько атак «{Bite}», сколько у неё голов.',
  'Kraken': 'Совершает две атаки «{Tentacle}» и применяет «{Fling}», «{Lightning Strike}» или «{Swallow}».',
  'Medusa': 'Совершает две атаки «{Claw}» и одну атаку «{Snake Hair}» либо три атаки «{Poison Ray}».',
  'Merrow': 'Совершает две атаки «{Bite}», «{Claw}» или «{Harpoon}» в любом сочетании.',
  'Mummy Lord': 'Совершает одну атаку «{Rotting Fist}» или «{Channel Negative Energy}» и применяет «{Dreadful Glare}».',
  'Planetar': 'Совершает три атаки «{Radiant Sword}» или дважды применяет «{Holy Burst}».',
  'Roper': 'Совершает две атаки «{Tentacle}», применяет «{Reel}» и совершает две атаки «{Bite}».',
  'Rust Monster': 'Совершает одну атаку «{Bite}» и дважды применяет «{Antennae}».',
  'Succubus': 'Совершает одну атаку «{Fiendish Touch}» и применяет «{Charm}» или «{Draining Kiss}».',
  'Tarrasque': 'Совершает одну атаку «{Bite}» и ещё три атаки «{Claw}» или «{Tail}» в любом сочетании.',
};
const MSET = { 'Merrow': { multiAny: { n: 2, of: ['Bite', 'Claw', 'Harpoon'] } }, 'Roper': { multi: [['Tentacle', 2], ['Reel', 1], ['Bite', 2]] }, 'Rust Monster': { multi: [['Bite', 1], ['Antennae', 2]] } };
const SPNOTE = {
  'Beast or Humanoid form only, no Temporary Hit Points gained from the spell, and no Concentration or Temporary Hit Points required to maintain the spell': 'только облик зверя или гуманоида, без временных хитов и концентрации',
  'can create wine instead of water': 'вместо воды может создать вино', 'lasts 24 hours; ends early if the dryad casts the spell again': 'длится 24 часа или пока дриада не сотворит его снова',
  '24-hour duration': 'длится 24 часа', 'self only, and the hag leaves no tracks while Invisible': 'только на себя, невидимая карга не оставляет следов', 'can appear as a Large or Medium biped': 'облик Среднего или Большого двуногого',
  'included in AC': 'учтено в КД', 'cast before combat': 'сотворено до боя', 'self only': 'только на себя',
};
const NOCOMP = { Material: 'материальных', spell: 'каких-либо', 'Somatic or Material': 'соматических и материальных' };
const SPEED = { 'Werebear': 'в облике медведя 40 фт и лазание 30 фт', 'Wereboar': 'в облике кабана 40 фт', 'Weretiger': 'в облике тигра 40 фт', 'Werewolf': 'в облике волка 40 фт', 'Swarm of Insects': 'лазание или полёт 20 фт на выбор ведущего' };
const DEF = { 'Half-Dragon': 'сопротивление урону вида из «Драконьего происхождения»', 'Archmage': 'невосприимчивость к очарованию даёт [[Mind Blank]]', 'Rakshasa': 'уязвимость к колющему урону от оружия существ под действием [[Bless]]', 'Vampire Familiar': 'хозяин-вампир может очаровать его' };

/* ---------- короткие пометки в описаниях ---------- */
const CODE = {
  '%r': () => 'Снова доступно с начала следующего хода моба.',
  '%e': () => 'Цель повторяет спасбросок в конце каждого своего хода, успех прекращает эффект. Через 1 минуту она преуспевает автоматически.',
  '%i': () => 'Цель на 24 часа невосприимчива к этому эффекту моба.',
  '%g': () => 'Снаряжение не меняется.',
  '%u': () => 'Через «Использование заклинаний» творит',
  '%k': (e, m) => { const r = /moved (\d+)\+ feet/.exec(e.txt); if (!r) W(m, `${e.name}: нет разбега`); return `Если перед ударом моб прошёл к цели ${r && r[1]} фт или больше по прямой,`; },
};
function links(s, m) { return s.replace(/\[\[([^\]|]+)\]\]/g, (_, en) => { const x = spell(en); if (!x) W(m, 'заклинание ' + en); return `[[${en}|${x ? x.name : en}]]`; }); }
function parts(raw, e, m) {
  const nums = e.txt.match(/\d+/g) || [];
  let s = raw.replace(/\{(\d+)\}/g, (_, i) => nums[i] ?? (W(m, `${e.name}: нет числа ${i}`), '?')).replace(/%[a-z]/g, c => CODE[c] ? CODE[c](e, m) : (W(m, 'код ' + c), c));
  s = links(s, m);
  if (!/(^|\s)@[ptfsah] /.test(s)) return s;
  const o = {}; for (const x of s.split(/(?:^|\s)(?=@[ptfsah] )/)) { const r = /^@([ptfsah]) ([\s\S]+)$/.exec(x.trim()); if (r) o[r[1]] = r[2].trim(); else if (x.trim()) W(m, `${e.name}: лишний кусок «${x}»`); }
  return o;
}
const ruName = (n, m) => RU.ENTRY[K(n)] || (W(m, 'название ' + n), n);
function swap(e, m) {   // «может заменить одну атаку на …»
  const r = /It can replace (one attack|two attacks|any attack|the ([A-Z][\w' -]+?) attack) with (.+?)( if available)?\.\s*$/.exec(K(e.txt)); if (!r) return '';
  const what = { 'one attack': 'Одну атаку', 'two attacks': 'Две атаки', 'any attack': 'Любую атаку' }[r[1]] || `Атаку «${ruName(r[2], m)}»`;
  const to = r[3].replace(/^a use of \(A\) /, 'a use of ').split(/ or \(B\) /).map((x, i) => {
    x = x.replace(/^a use of /, ''); let q;
    if ((q = /^Spellcasting to cast (.+?)(?: \(level (\d) version\))?$/.exec(x))) return `на заклинание [[${q[1]}]]${q[2] ? ` (${q[2]}-й круг)` : ''}`;
    if ((q = /^an? (.+) attack$/.exec(x))) return `атакой «${ruName(q[1], m)}»`;
    return `на «${ruName(x, m)}»`;
  });
  return `${what} можно заменить ${to.join(' или ')}${r[4] ? ', если это доступно' : ''}.`;
}

function entry(e, m) {
  const o = { name: ruName(e.name, m), en: e.name, kind: e.kind };
  for (const k of ['recharge', 'rechargeRest', 'perDay', 'perDayLair', 'atk', 'dmg', 'dmgExtra', 'cond', 'condIf', 'condMax', 'escape', 'save']) if (e[k] != null) o[k] = e[k];
  if (e.note) { const n = RU.NOTE[K(e.note)]; if (n) { const x = n.split(', ').filter(y => !/^(перезарядка|\d\/день)/.test(y)).join(', '); if (x) o.only = x; } else if (!/^(Recharge \d(.\d)?|\d\/Day(, or \d\/Day in Lair)?)$/.test(e.note)) W(m, 'пометка ' + e.note); }
  if (e.name === 'Multiattack') {
    const has = n => m.entries.find(x => x.name === n), put = (n, c) => ({ name: ruName(n, m), n: c, ...(has(n) && !has(n).atk ? { use: true } : {}) }), z = MSET[m.en] || {};
    if (e.multi || z.multi) o.multi = (z.multi || e.multi.map(x => [x.name, x.n])).map(x => put(...x));
    const any = z.multiAny || e.multiAny; if (any) o.multiAny = { n: any.n, of: any.of.map(n => ruName(n, m)) };
    if (e.multiOpt) o.multiOpt = true;
    const own = MULTI[m.en] && links(MULTI[m.en].replace(/\{([^}]+)\}/g, (_, n) => ruName(n, m)), m), sw = links(swap(e, m), m);
    if (e.multiOpt && !sw) W(m, 'замена в мультиатаке: ' + e.txt);
    if (!own && !o.multi && !o.multiAny) W(m, 'мультиатака без текста');
    if (own || sw) o.tx = { ...(own ? { m: own } : {}), ...(sw ? { a: sw } : {}) };
  } else if (e.cast) {
    const c = e.cast; o.cast = { ab: c.ab, ...(c.dc ? { dc: c.dc } : {}), ...(c.hit != null ? { hit: c.hit } : {}), ...(c.no ? { no: NOCOMP[c.no] || W(m, 'компоненты ' + c.no) } : {}),
      list: c.list.map(s => ({ id: s.id, en: s.en, name: spell(s.en)?.name, n: s.n, ...(s.lvl ? { lvl: s.lvl } : {}), ...(s.note ? { note: SPNOTE[s.note] || (W(m, 'пометка заклинания ' + s.note), s.note) } : {}) })) };
  } else if (e.tkey) { const raw = TX[e.tkey]; if (raw == null) W(m, 'нет описания ' + e.tkey); else if (raw) o.tx = parts(raw, e, m); }
  return o;
}
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)));
const src = JSON.parse(fs.readFileSync(MON, 'utf8')), pairs = [];
const mobs = src.map(m => {
  const name = RU.NAME[K(m.en)] || (W(m, 'имя'), m.en), E = m.entries.map(e => { const o = entry(e, m); pairs.push([m, e, o]); return o; });
  return clean({
    id: m.id, name, en: m.en, ed: '2024', src: 'SRD 5.2.1', size: m.size, swarm: m.swarm, swarmOf: m.swarmOf, type: RU.TYPE[m.type] || W(m, 'тип ' + m.type),
    tags: m.tags.map(t => RU.TAG[t] || W(m, 'метка ' + t)), align: RU.ALIGN[m.align] || W(m, 'мировоззрение ' + m.align), cr: m.cr, xp: m.xp, xpLair: m.xpLair, pb: m.pb, ac: m.ac, init: m.init, hp: m.hp,
    speed: m.speed, speedNote: m.speedNote && (SPEED[m.en] || W(m, 'скорость')), ab: m.ab, save: m.save, sk: m.sk, def: clean(m.def), defNote: m.defNote && links(DEF[m.en] || (W(m, 'защита'), ''), m), senses: m.senses,
    langs: RU.lang(m.langs), gear: RU.gear(m.gear), legendary: m.legendary, traits: E.filter(x => x.kind === 'trait'), actions: E.filter(x => x.kind !== 'trait'), token: (t => ({ icon: iconName(t.icon), color: t.color }))(token(m.en, m.type)),
  });
});
if (A5E) { const r = require('./a5e.js').build(JSON.parse(fs.readFileSync(A5E, 'utf8')), { spell, links, Wm: W }); mobs.push(...r.mobs); pairs.push(...r.pairs); }
mobs.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
for (const f of ['id', 'name']) { const c = {}; for (const m of mobs) (c[m[f]] ||= []).push(m.en); for (const [k, v] of Object.entries(c)) if (v.length > 1) bad.push(`${f} повторяется: ${k} (${v.join(', ')})`); }

/* ---------- проверки ---------- */
const latin = [];
for (const [m, e, o] of pairs) { const t = libMon.text(o); if (!t) W(m, `${e.name}: пустой текст`); if (/[A-Za-z@%{}]|undefined|null|NaN/.test(t.replace(/\[\[[^\]|]+\|/g, ''))) latin.push(`${m.en}/${e.name}: ${t.slice(0, 160)}`); }
if (CHECK) {
  const tok = s => (s.replace(/(\d+)d(\d+)(?: ?([+-]) ?(\d+))?/g, (_, a, b, c, d) => a + 'к' + b + (c ? c + d : '')).match(/\d+к\d+(?:[+-]\d+)?|\d+/g) || []), seen = new Set(), more = [], less = [];
  for (const [m, e, o] of pairs) {
    const key = e.tkey || m.en + e.kind + e.name; if (seen.has(key) || e.added) continue; seen.add(key);
    const en = tok(e.txt.replace(/\u2212/g, '-')), ru = tok(libMon.text(o)), E = new Set(en), R = new Set(ru), a = [...R].filter(x => !E.has(x)), b = [...E].filter(x => !R.has(x));
    if (a.length) more.push(`${m.en}/${e.name}: в русском есть ${a.join(', ')}\n     EN ${e.txt}\n     RU ${libMon.text(o)}`);
    if (b.length) less.push(`${m.en}/${e.name}: в русском нет ${b.join(', ')}\n     EN ${e.txt}\n     RU ${libMon.text(o)}`);
  }
  fs.writeFileSync(MON.replace(/\.json$/, '-numbers.txt'), `ЛИШНИЕ ЧИСЛА (${more.length})\n\n${more.join('\n')}\n\nПОТЕРЯННЫЕ ЧИСЛА (${less.length})\n\n${less.join('\n')}`);
  console.log(`сверка чисел по ${seen.size} записям: лишние у ${more.length}, потерянные у ${less.length}`);
}
const HEAD = `/* Бестиарий HYDRA. Собран скриптом tools/library/bestiary.js, руками не править.
   This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at
   https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License,
   available at https://creativecommons.org/licenses/by/4.0/legalcode.
   Mobs with ed "a5e": this work includes material taken from the A5E System Reference Document (A5ESRD) by EN Publishing and available at A5ESRD.com,
   based on Level Up: Advanced 5th Edition, available at www.levelup5e.com. The A5ESRD is licensed under the Creative Commons Attribution 4.0
   International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
   Изменения: названия и описания переведены и пересказаны по-русски, статблоки разложены на числа. */\n`;
const js = `${HEAD}window.LIB_MON={"mobs":[\n${mobs.map(m => JSON.stringify(m)).join(',\n')}\n]};\n`;
fs.writeFileSync(opt('--out') || path.join(ROOT, 'data/bestiary.js'), js);
console.log(`мобов ${mobs.length}, записей ${pairs.length}, размер ${(Buffer.byteLength(js) / 1024).toFixed(0)} КБ, сжато ${(require('zlib').gzipSync(js).length / 1024).toFixed(0)} КБ`);
console.log(`латиница или пустые места в тексте: ${latin.length}`); latin.slice(0, opt('--all') ? 1e9 : 20).forEach(x => console.log('  ', x));
console.log(`замечаний: ${bad.length}`); bad.slice(0, opt('--all') ? 1e9 : 40).forEach(x => console.log('  ', x));
