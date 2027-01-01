/* Мобы A5E SRD (Level Up, EN Publishing, CC-BY-4.0): числа (a5e-mon.js) + названия (a5e-mon-ru.js) + описания (a5e-mon-text.txt).
   Подключается из bestiary.js: build(список, { spell, links, W }) возвращает мобов в общем формате и пары [источник, запись, результат] для сверки. */
'use strict';
const fs = require('fs'), path = require('path');
const A = require('./a5e-mon-ru.js'), RU = require('./srd-mon-ru.js'), { token, nameOf: iconName } = require('./tokens.js');
const LET = { a: 'action', b: 'bonus', r: 'reaction', l: 'legendary', t: 'trait' };

/* ---------- файл описаний ---------- */
function read(file) {
  const secs = []; let cur = null;
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (!l.trim() || l[0] === '#') return; let r;
    if ((r = /^== (.+)$/.exec(l))) { const n = r[1].trim(); return void secs.push(cur = { name: n, rank: n === '*' ? 2 : n[0] === '~' ? 1 : 0, re: n[0] === '~' ? new RegExp(n.slice(1)) : null, rows: [] }); }
    r = /^(?:(\+?[abrlt]):)?([^|]+)\|([^|]*)\|(.*?)(?:\|(\{".*\}))?$/.exec(l); if (!r) throw new Error(`${path.basename(file)}:${i + 1} не читается: ${l.slice(0, 80)}`);
    let fix = null; if (r[5]) try { fix = JSON.parse(r[5]); } catch (e) { throw new Error(`${path.basename(file)}:${i + 1} плохая правка: ${e.message}`); }
    cur.rows.push({ line: i + 1, add: (r[1] || '')[0] === '+', kind: r[1] ? LET[r[1].replace('+', '')] : '', en: r[2].trim(), ru: r[3].trim(), tx: r[4].trim(), fix, used: 0 });
  });
  return secs;
}
// строки для записи: сначала сам моб, потом группа, потом общие
function rowsFor(secs, m, e, base) {
  const ok = s => s.name === m.en || (base && s.name === base) || (s.re && s.re.test(m.en)) || s.name === '*', out = [];
  for (const rank of [0, 1, 2]) for (const s of secs) if (s.rank === rank && ok(s)) {
    const a = s.rows.filter(r => r.en === e.name && (!r.kind || r.kind === e.kind)); a.sort((x, y) => !!y.kind - !!x.kind);
    if (a.length) out.push([a[0], s.name === m.en ? 0 : s.name === base ? .5 : rank, secs.indexOf(s)]);
  }
  return out.sort((x, y) => x[1] - y[1] || y[2] - x[2]).map(x => x[0]);   // узкая группа ниже по файлу важнее общей
}

/* ---------- готовые фразы ---------- */
const SZ = { T: 'Крошечный', S: 'Маленький', M: 'Средний', L: 'Большой', H: 'Огромный', G: 'Громадный' };
const CODE = {
  '%b': () => 'Эффект, который действует только на одну цель, наносит урон, но больше ничего не делает. Может делить пространство с существами и предметами размера Средний и меньше и проходит, не протискиваясь, там, где пройдёт одно существо Среднего размера.',
  '%d': () => '1 уровень разлада: с 1-го уровня помеха проверкам Интеллекта, Мудрости и Харизмы, со 2-го ещё и проверкам концентрации, на 3-м за ход доступно либо действие, либо бонусное действие. Долгий отдых снимает 1 уровень.',
  '%g': () => 'Снаряжение не меняется.',
  '%i': () => 'Цель на 24 часа невосприимчива к этому эффекту моба.',
  '%m': () => 'Эффект длится 1 минуту, цель повторяет спасбросок в конце каждого своего хода, успех прекращает эффект.',
  '%n': () => 'После успеха или конца эффекта цель на 24 часа невосприимчива к нему.',
  '%w': (e, W) => { const r = /instead of dealing piercing damage.*?\(escape DC (\d+)\).*?an? (\w+) or smaller/i.exec(e.txt); if (!r) { W(`${e.name}: нет захвата в укусе`); return ''; } return `Вместо колющего урона дракон может схватить цель (Сл ${r[1]}). Цель размера ${{ Medium: SZ.M, Large: SZ.L, Huge: SZ.H, Gargantuan: SZ.G }[r[2]]} и меньше, схваченная так, опутана.`; },
};

/* ---------- пометки, языки, доспехи ---------- */
const NOTE = {
  'True Form Only': 'только в истинном облике', 'Corporeal Form Only': 'только в телесном облике', 'Hybrid Form Only': 'только в облике гибрида', 'Human or Hybrid Form Only': 'только в облике человека или гибрида', 'Jackal or Hybrid Form Only': 'только в облике шакала или гибрида',
  'Mounted Only': 'только верхом', 'Gaze': 'взгляд', '50+ Years Old Only': 'с 50 лет', 'Ethereal or Material Plane': 'на Эфирном и Материальном планах', 'Ethereal Plane Only': 'только на Эфирном плане', '1/Turn': 'раз в ход', '1/Round': 'раз в раунд', ...A.NOTE,
};
const LANG = {
  '--': '', 'Common, unlimited-range telepathy with aboleth': 'Общий, телепатия с аболетом на любом расстоянии', 'the languages it spoke in life': 'известные при жизни', 'the languages it knew in life': 'известные при жизни', Boggard: 'язык боггардов', 'Boggard, Common': 'Общий, язык боггардов',
  "understands the languages it knew in life but doesn't speak": 'понимает языки, известные при жизни, но не говорит', "understands the languages it knew in life but can't speak": 'понимает языки, известные при жизни, но не говорит', 'Abyssal, telepathy 120 ft.': 'язык Бездны, телепатия 120 фт', "understands Infernal but can't speak": 'понимает Инфернальный, но не говорит',
  'Common, Draconic, one more': 'Общий, Драконий и ещё один язык', 'Common, Deep Speech, Draconic, Undercommon, telepathy 120 ft.': 'Глубинная речь, Драконий, Общий, Подземный, телепатия 120 фт', 'Deep Speech, Draconic, Undercommon, telepathy 120 ft.': 'Глубинная речь, Драконий, Подземный, телепатия 120 фт', 'Common, Elvish, Sylvan, two more': 'Общий, Сильван, Эльфийский и ещё два языка',
  'Draconic, Sylvan, telepathy 60 ft. (with other dragons only)': 'Драконий, Сильван, телепатия 60 фт (только с драконами)', "understands Common and Undercommon but can't speak, telepathy 60 ft.": 'понимает Общий и Подземный, но не говорит, телепатия 60 фт', All: 'все языки', 'Abyssal, Gnoll': 'язык Бездны, язык гноллов',
  "understands the languages of its creator but can't speak": 'понимает языки создателя, но не говорит', 'Draconic plus any two': 'Драконий и ещё два языка', "understands Deep Speech but can't speak, telepathy 120 ft.": 'понимает Глубинную речь, но не говорит, телепатия 120 фт', "Common (can't speak in jackal form)": 'Общий (в облике шакала не говорит)',
  'Abyssal, Celestial, Infernal, Khalkos (scent-based), telepathy 120 ft.': 'Инфернальный, Небесный, язык Бездны, язык халкосов (запахами), телепатия 120 фт', 'Khalkos (scent-based), telepathy 120 ft.': 'язык халкосов (запахами), телепатия 120 фт', "understands Common and Sylvan but can't speak": 'понимает Общий и Сильван, но не говорит', "understands Ignan but can't speak": 'понимает Игнан, но не говорит',
  'Common, Scorpionfolk': 'Общий, язык скорпионолюдов', 'Celestial, Common, six more': 'Небесный, Общий и ещё шесть языков', Yeti: 'язык йети', "understands Common and Draconic but can't speak": 'понимает Драконий и Общий, но не говорит', "understands one language but can't speak": 'понимает один язык, но не говорит', 'understands Common but cannot speak': 'понимает Общий, но не говорит',
  'any one': 'один любой язык', 'any two': 'два любых языка', 'any three': 'три любых языка', 'any four': 'четыре любых языка', 'any six': 'шесть любых языков', ...A.LANG,
};
const MORE = { one: 'один язык', two: 'два языка', three: 'три языка', four: 'четыре языка', five: 'пять языков', six: 'шесть языков' };
const lang = s => {
  const t = LANG[s] ?? RU.lang(s.replace(/^all\b/, 'All').replace(/cannot speak/, "can't speak").replace(/, (?=telepathy )/g, '; ')).replace(/(?:,| plus any) (one|two|three|four|five|six)(?: more)?\b/g, (_, n) => ' и ещё ' + MORE[n]).replace(/; (?=телепатия)/g, ', ');
  return t.replace(/^./, x => x.toUpperCase());
};
const ARM = { 'buckler shield': 'баклер', 'spiked buckler shield': 'шипастый баклер', 'light shield': 'лёгкий щит', 'medium shield': 'средний щит', 'heavy shield': 'тяжёлый щит', 'leather brigandine': 'кожаная бригантина', 'brigandine leather': 'кожаная бригантина', 'scale mail': 'чешуйчатый доспех', scale: 'чешуйчатый доспех', 'mithral scale': 'мифриловая чешуя', 'full plate': 'полные латы', 'hide armor': 'шкурный доспех', hauberk: 'кольчуга-хауберк', 'sharkskin leather': 'доспех из акульей кожи', 'armor scraps': 'обрывки доспехов', breastplate: 'кираса', cloth: 'плотная одежда', leather: 'кожаный доспех', 'chain shirt': 'кольчужная рубаха', ...A.ARMOR };
const TAG = { Boggard: 'боггард', Goblinoid: 'гоблиноид', Demon: 'демон', Demons: 'демоны', Devil: 'дьявол', Devils: 'дьяволы', Dragon: 'дракон', Fey: 'фея', Fiend: 'исчадие', Gnoll: 'гнолл', Shapechanger: 'перевёртыш', Humanoid: 'гуманоид', Lizardfolk: 'ящеролюд', Celestial: 'небожитель', Merfolk: 'мерфолк', Giant: 'великан', Sahuagin: 'сахуагин', Undead: 'нежить', Titan: 'титан', ...A.TAG };
const SPNOTE = { 'self only': 'только на себя', 'can assume Medium or Large form': 'облик Среднего или Большого размера', 'earth elemental only': 'только земляной элементаль', 'water elemental only': 'только водяной элементаль', 'air elemental only': 'только воздушный элементаль', 'fire elemental only': 'только огненный элементаль', 'to Elemental Plane of Earth only': 'только на Стихийный план Земли', 'to Elemental Plane of Water only': 'только на Стихийный план Воды', 'to Elemental Plane of Air only': 'только на Стихийный план Воздуха', 'to Elemental Plane of Fire only': 'только на Стихийный план Огня', 'ice only': 'только сквозь лёд', 'extreme cold': 'только сильный мороз', "self only, can't travel to or from the Material Plane": 'только на себя, но не на Материальный план и не с него', ...A.SPNOTE };
const COMP = { 'no material': 'материальных', no: 'каких-либо' };
const SKILL = { Athletics: 'athletics', Acrobatics: 'acrobatics', 'Sleight of Hand': 'sleight', Stealth: 'stealth', Investigation: 'investigation', History: 'history', Arcana: 'arcana', Nature: 'nature', Religion: 'religion', Perception: 'perception', Survival: 'survival', Medicine: 'medicine', Insight: 'insight', 'Animal Handling': 'animal', Performance: 'performance', Intimidation: 'intimidation', Deception: 'deception', Persuasion: 'persuasion' };

const PLAIN = /^(Melee|Ranged|Melee or Ranged) (Weapon|Spell) Attack: \+\d+ to hit, (?:reach \d+ ft\.|range \d+(?:\/\d+)? ft\.|reach \d+ ft\. or range \d+\/\d+ ft\.), one (?:target|creature)\. Hit: \d+ \([^)]*\) \w+ damage(?: plus \d+ \([^)]*\) \w+ damage)*\.$/;
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)));

function build(src, { spell, links, Wm }) {
  const said = new Set(), secs = read(path.join(__dirname, 'a5e-mon-text.txt')), pairs = [], names = new Set(src.flatMap(m => [m.en, m.base]));
  for (const s of secs) if (!s.rank && !names.has(s.name)) Wm({ en: s.name }, 'описание есть, а моба нет');
  const mobs = src.map(m => {
    // записи, которых в оригинале нет отдельной строкой (например, таблица внутри особенности): «+a:Имя|…|…|{числа}»
    const own = secs.find(s => s.name === m.en), add = (own?.rows || []).filter(r => r.add).map(r => ({ kind: r.kind, name: r.en, note: r.fix?.note || '', txt: '', added: true, ...r.fix })); if (add.length) m = { ...m, entries: [...m.entries, ...add] };
    const W = t => Wm(m, t), rows = new Map(m.entries.map(e => [e, rowsFor(secs, m, e, m.base)]));
    const spName = e => spell(e.name)?.name;
    const ruName = e => { for (const r of rows.get(e) || []) { if (r.ru === '~') return spName(e) || (W('нет такого заклинания: ' + e.name), e.name); if (r.ru) return r.ru; } return RU.ENTRY[e.name] || (W('название ' + e.name), e.name); };
    const byEn = (n, kind) => m.entries.find(e => e.name === n && (!kind || e.kind === kind)) || m.entries.find(e => e.name === n);
    const nameOf = n => { const e = byEn(n); return e ? ruName(e) : (W('нет записи ' + n), n); };
    function parts(raw, e) {
      const nums = e.txt.replace(/\u2212/g, '-').match(/\d+/g) || [];
      let s = raw.replace(/\{(\d+)\}/g, (_, i) => nums[i] ?? (W(`${e.name}: нет числа ${i}`), '?')).replace(/\{([A-Z][^}]+)\}/g, (_, n) => nameOf(n)).replace(/%[a-z]/g, c => CODE[c] ? CODE[c](e, W) : (W('код ' + c), c));
      s = links(s, m).replace(/ {2,}/g, ' ').trim();
      if (!/(^|\s)@[ptfsahm] /.test(s)) return s;
      const o = {}; for (const x of s.split(/(?:^|\s)(?=@[ptfsahm] )/)) { const r = /^@([ptfsahm]) ([\s\S]+)$/.exec(x.trim()); if (r) o[r[1]] = r[2].trim(); else if (x.trim()) W(`${e.name}: лишний кусок «${x}»`); }
      return o;
    }
    const entry = e0 => {
      const e = structuredClone(e0), rs = rows.get(e0), row = rs[0]; rs.forEach(r => r.used++);
      if (!row && !PLAIN.test(e.txt)) W(`нет описания: ${e.kind}/${e.name}`);   // обычной атаке хватает чисел
      // «ещё N урона» в тексте, которое разбор чисел не посчитал уроном попадания
      let r; if (e.atk && !e.dmgExtra && (r = /(?:an extra|an additional) (\d+) \((\d+)d(\d+)\)(?: (\w+))? damage/.exec(e.txt))) e.dmgExtra = [{ avg: +r[1], dice: `${r[2]}к${r[3]}`, type: { bludgeoning: 'дробящий', piercing: 'колющий', slashing: 'рубящий', radiant: 'излучение', fire: 'огонь', poison: 'яд', cold: 'холод', necrotic: 'некротический', lightning: 'электричество' }[r[4]] || e.dmg?.[0]?.type }];
      if (/%w/.test(row?.tx || '')) { e.cond = null; e.condIf = ['Схвачен', 'Опутан']; }
      for (const [k, v] of Object.entries(row?.fix || {})) { if (k === 'save' && v) { e.save = { ...(e.save || {}), ...v }; for (const x of Object.keys(e.save)) if (e.save[x] == null) delete e.save[x]; } else if (v == null) delete e[k]; else e[k] = v; }
      const o = { name: ruName(e0), en: e.name, kind: e.kind };
      const cost = e.cost || 0, only = [];
      for (const n of (e.note || '').split(/; |, (?=(?:\d|While|Costs|Gaze|Hybrid|True|Ethereal|Concentration))/)) {
        if (!n || /^(Recharge|\d\/day|While (Not )?Bloodied|When Bloodied|Bloodied Only|Costs? \d)/i.test(n)) { if (/When Bloodied|Bloodied Only/.test(n)) e.when = 'bloodied'; continue; }
        let q; if ((q = /^(\d)(?:st|nd|rd|th)-level(?:: V.*)?$/i.exec(n))) { o.lvl = +q[1]; continue; } if (n === 'Cantrip') { o.lvl = 0; continue; } if (/^V|^S(,|$)/.test(n)) { if (/Concentration/.test(e.note)) o.conc = true; continue; } if (n === 'Concentration') { o.conc = true; continue; }
        if (NOTE[n]) only.push(NOTE[n]); else W('пометка ' + n);
      }
      if (cost > 1) o.cost = cost; if (e.when) o.when = e.when; if (only.length) o.only = only.join(', ');
      for (const k of ['recharge', 'rechargeRest', 'perDay', 'atk', 'dmg', 'dmgExtra', 'cond', 'condIf', 'condMax', 'escape', 'save']) if (e[k] != null) o[k] = e[k];
      if (o.save) delete o.save.escapeText;
      if (e.multi || e.multiAny) {
        const has = n => byEn(n, 'action'), put = (n, c) => ({ name: nameOf(n), n: c, ...(has(n) && !has(n).atk ? { use: true } : {}) });
        if (e.multiAny) o.multiAny = { n: e.multiAny.n, of: e.multiAny.of.map(nameOf) }; else o.multi = e.multi.map(x => Array.isArray(x) ? put(...x) : put(x.name, x.n));
      }
      if (e.multiOpt) o.multiOpt = true;
      if (e.cast) {
        const c = e.cast; o.cast = { ab: c.ab, ...(c.dc ? { dc: c.dc } : {}), ...(c.hit != null ? { hit: c.hit } : {}), ...((c.comp || c.no) ? { no: COMP[c.comp || c.no] || (c.no ? 'материальных' : (W('компоненты ' + c.comp), '')) } : {}), ...(c.slots ? { slots: c.slots } : {}),
          list: c.list.map(s => { const x = spell(s.en); if (!x) W('заклинание ' + s.en); return { ...(x ? { id: x.id } : { plain: true }), en: x ? x.en : s.en, name: x ? x.name : (A.SPELL?.[s.en] || (W('перевод заклинания ' + s.en), s.en)), n: s.n || 0, ...(s.lv ? { lv: s.lv } : {}), ...(s.note ? { note: SPNOTE[s.note] || (/^(с|до) \d+ лет$/.test(s.note) ? s.note : (W('пометка заклинания ' + s.note), s.note)) } : {}) }; }) };
      }
      if (row?.tx) { let tx = row.tx; for (const [a, b] of Object.entries(m.say || {})) if (tx.includes(a)) { tx = tx.split(a).join(b); said.add(m.en + a); } const t = parts(tx, e); o.tx = typeof t === 'object' && t.m && (o.multi || o.multiAny) ? t : t; }
      pairs.push([m, e0, o]); return o;
    };
    const E = m.entries.map(entry);
    // защита: немагическое оружие отдельным полем, чтобы бой считал урон сам
    const def = structuredClone(m.def || {}), dn = m.defNote || []; let defNote = '';
    for (const k of ['res', 'imm', 'vul', 'cimm']) def[k] ||= [];
    if (dn.some(x => /^cimm: fatigue/.test(x))) def.cimm.push('Истощение');
    const w = dn.filter(x => /^(res|imm): /.test(x)).join('; ');
    if (w) {
      const im = /^imm/.test(w), but = /non-adamantine/.test(w) ? 'adamantine' : /non-silvered/.test(w) ? 'silver' : ''; def.nm = im ? 'imm' : 'res'; if (but) def.nmBut = but;
      defNote = `${im ? 'невосприимчивость' : 'сопротивление'} урону от немагического ${but === 'silver' ? 'непосеребрённого ' : but === 'adamantine' ? 'неадамантинового ' : ''}оружия`; if (im) defNote = defNote.replace('невосприимчивость урону', 'невосприимчивость к урону');
      if (/Damage Immunity poison/.test(w) && !def.imm.includes('яд')) def.imm.push('яд');
    }
    const rest = dn.filter(x => !/^cimm: fatigue|nonmagical|non-silvered|non-adamantine/.test(x)); if (rest.length) W('защита ' + rest.join('; '));
    if (/with barkskin/.test(m.acNote || '')) defNote = [defNote, links(`КД ${/(\d+) with barkskin/.exec(m.acNote)[1]} под действием [[Barkskin]]`, m)].filter(Boolean).join('; ');
    if (/mage armor/.test(m.acNote || '')) defNote = [defNote, links(`КД ${/\d+/.exec(m.acNote)[0]} под действием [[Mage Armor]]`, m)].filter(Boolean).join('; ');
    const gear = (m.acNote || '').split(', ').filter(x => x && !/natural armor|Wisdom|mage armor|barkskin|Constitution/i.test(x)).map(x => ARM[x] || (W('доспех ' + x), x)).join(', ');
    const die = {}; let skNote = ''; for (const x of m.skNote || []) { const r = /^(.+?) [+-]?\d+ \(\+1d(\d+)\)$/.exec(x); if (r && SKILL[r[1]]) die[SKILL[r[1]]] = '1к' + r[2]; else if (/any one skill/i.test(x)) skNote = 'один навык на выбор'; else if (/^Engineering [+-]\d+$/.test(x)) skNote = x.replace('Engineering', 'Инженерное дело'); else if (!/see Three Heads/.test(x)) W('навык ' + x); }
    const sn = m.senseNote || '', senseNote = /blind beyond/.test(sn) ? (/or (\d+) ft\. while deafened/.test(sn) ? `если оглох, слепое зрение ${/or (\d+) ft/.exec(sn)[1]} фт; ` : '') + 'дальше слепого зрения не видит' : /only detects vibrations in water/.test(sn) ? 'вибрацию чувствует только в воде' : /wolf or hybrid form only/.test(sn) ? 'тёмное зрение только в облике волка или гибрида' : sn ? (W('чувства ' + sn), '') : '';
    const speedNote = m.speedNote ? (/maximum elevation 10/.test(m.speedNote) ? 'летает не выше 10 фт' : A.SPEED?.[m.en] || (W('скорость ' + m.speedNote), '')) : '';
    return clean({
      id: m.id, name: m.ru || A.NAME[m.en] || (W('имя'), m.en), en: m.en, aka: m.aka, ed: 'a5e', src: 'A5E SRD', size: m.size, swarm: m.swarm, group: m.group, swarmOf: m.swarmOf, type: RU.TYPE[m.type] || (W('тип ' + m.type), m.type), tags: (m.tags || []).map(x => x.split(' or ').map(t => TAG[t] || RU.TAG[t] || (W('метка ' + t), t)).join(' или ')),
      elite: m.elite, cr: m.cr, xp: m.xp, pb: m.pb, ac: m.ac, init: m.init, hp: m.hp, speed: m.speed, speedNote, ab: m.ab, save: m.save, sk: m.sk, skDie: die, skNote, def: clean(def), defNote, senses: m.senses, senseNote, langs: [lang(m.langs || '--'), m.langNote].filter(Boolean).join(', ').replace(/^./, x => x.toUpperCase()), gear, legendary: m.legendary,
      traits: E.filter(x => x.kind === 'trait'), actions: E.filter(x => x.kind !== 'trait'), token: (t => ({ icon: iconName(t.icon), color: t.color }))(token(m.en, m.type, m.base)),
    });
  });
  for (const s of secs) for (const r of s.rows) if (!r.used && !(s.rank === 2)) Wm({ en: s.name }, `строка ${r.line} не пригодилась: ${r.en}`);
  for (const m of src) for (const a of Object.keys(m.say || {})) if (!said.has(m.en + a)) Wm(m, 'нечего заменить: ' + a);
  return { mobs, pairs };
}
module.exports = { build };
