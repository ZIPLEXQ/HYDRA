/* =========================================================================
   Разбор мобов: текст способности → числа, вставленный статблок → моб, файл Master's Grimoire → моб.
   Главное правило: ничего не терять молча. Фраза раскладывается на поля, только если из полей собирается
   тот же смысл (lost). Иначе текст остаётся как написан (raw), а числа для бросков ложатся рядом.
   Экрана здесь нет, правила проверяются тестом tools/test/mob-parse.js. Грузится вместе с js/mobedit.js.
   ========================================================================= */
window.MobParse = (() => {
  'use strict';
  /* ---------- слова ---------- */
  const ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const AB = [['str', /^(?:сил|str)/i], ['dex', /^(?:ловк|лов(?![а-яё])|лвк|dex)/i], ['con', /^(?:тел|con)/i], ['int', /^(?:инт|int)/i], ['wis', /^(?:муд|мдр|wis)/i], ['cha', /^(?:хар|cha)/i]];
  const abOf = w => AB.find(x => x[1].test(String(w || '').trim()))?.[0] || '';
  const ABW = 'сил[а-яё]*|ловк[а-яё]*|тел[а-яё]*|инт[а-яё]*|муд[а-яё]*|мдр|хар[а-яё]*';
  const DT = [['огонь', 'огонь|огн[а-яё]*|fire'], ['холод', 'холод[а-яё]*|cold'], ['электричество', 'электр[а-яё]*|молни[а-яё]*|lightning'], ['звук', 'звук[а-яё]*|гром[а-яё]*|thunder'], ['кислота', 'кислот[а-яё]*|acid'], ['яд', 'яд[а-яё]*|poison'],
    ['некротический', 'некрот[а-яё]*(?:\\s+энерги[а-яё]*)?|necrotic'], ['излучение', 'излуч[а-яё]*|сияни[а-яё]*|светом|radiant'], ['психический', 'психич[а-яё]*(?:\\s+энерги[а-яё]*)?|psychic'], ['силовое поле', 'силов(?:ое|ым|ого|ой|ому|ым)(?:\\s+пол[а-яё]*)?|force'],
    ['колющий', 'колющ[а-яё]*|piercing'], ['рубящий', 'рубящ[а-яё]*|slashing'], ['дробящий', 'дробящ[а-яё]*|bludgeoning']].map(([k, r]) => [k, r, new RegExp('^(?:' + r + ')$', 'i')]);
  const DW = DT.map(x => x[1]).join('|'), dtOf = w => DT.find(x => x[2].test(String(w || '').trim()))?.[0] || '';
  const CND = [['Ослеплён', 'ослепл[а-яё]*|blinded'], ['Очарован', 'очаров[а-яё]*|charmed'], ['Оглох', 'оглох[а-яё]*|deafened'], ['Испуган', 'испуг[а-яё]*|напуган[а-яё]*|frightened'], ['Схвачен', 'схвач[а-яё]*|grappled'], ['Недееспособен', 'недееспособ[а-яё]*|incapacitated'], ['Невидим', 'невидим[а-яё]*|invisible'],
    ['Парализован', 'парализ[а-яё]*|paralyzed'], ['Окаменел', 'окамене[а-яё]*|petrified'], ['Отравлен', 'отравл[а-яё]*|poisoned'], ['Сбит с ног', 'сб[иь][а-яё]*\\s+с\\s+ног|ничком|prone'], ['Опутан', 'опута[а-яё]*|restrained'], ['Ошеломлён', 'ошеломл[а-яё]*|оглуш[а-яё]*|stunned'], ['Без сознания', 'без\\s+сознания|бессозн[а-яё]*|unconscious'], ['Истощение', 'истощ[а-яё]*|exhaustion']].map(([k, r]) => [k, r, new RegExp('^(?:' + r + ')$', 'i')]);
  const CW = CND.map(x => x[1]).join('|'), cndOf = w => CND.find(x => x[2].test(String(w || '').replace(/[«»"]/g, '').trim()))?.[0] || '';
  const SK = [['acrobatics', 'акробат|acrob'], ['investigation', 'анализ|расслед|invest'], ['athletics', 'атлет|athlet'], ['perception', 'внимат|воспр|percep'], ['survival', 'выжив|surviv'], ['performance', 'выступ|исполн|perform'], ['intimidation', 'запуг|устраш|intimid'], ['history', 'истор|histor'], ['sleight', 'ловкость рук|sleight'], ['arcana', 'маги|аркан|тайн|arcan'],
    ['medicine', 'медиц|medic'], ['deception', 'обман|decep'], ['nature', 'природ|natur'], ['insight', 'прониц|insight'], ['religion', 'религ|relig'], ['stealth', 'скрыт|stealth'], ['persuasion', 'убежд|persua'], ['animal', 'уход|животн|дресс|animal']].map(([k, r]) => [k, new RegExp('^(?:' + r + ')', 'i')]);
  const SKA = { athletics: 'str', acrobatics: 'dex', sleight: 'dex', stealth: 'dex', investigation: 'int', history: 'int', arcana: 'int', nature: 'int', religion: 'int', perception: 'wis', survival: 'wis', medicine: 'wis', insight: 'wis', animal: 'wis', performance: 'cha', intimidation: 'cha', deception: 'cha', persuasion: 'cha' };
  const skOf = w => SK.find(x => x[1].test(String(w || '').trim()))?.[0] || '';
  const SZ = [['T', 'крош|tiny'], ['S', 'малень|малый|small'], ['M', 'средн|medium'], ['L', 'больш|large'], ['H', 'огром|huge'], ['G', 'громад|гигант|исполин|garg']], szOf = w => SZ.find(x => new RegExp('^(?:' + x[1] + ')', 'i').test(String(w || '').trim()))?.[0] || '', SZW = 'крош[а-яё]*|малень[а-яё]*|средн[а-яё]*|больш[а-яё]*|огром[а-яё]*|громад[а-яё]*|гигант[а-яё]*|исполин[а-яё]*|tiny|small|medium|large|huge|gargantuan';
  const DIE = { T: 4, S: 6, M: 8, L: 10, H: 12, G: 20 };
  const TY = [['Аберрация', 'аберрац|aberration'], ['Великан', 'великан|гигант|giant'], ['Гуманоид', 'гуманоид|humanoid'], ['Дракон', 'дракон|dragon'], ['Зверь', 'звер|beast'], ['Исчадие', 'исчади|изверг|fiend'], ['Конструкт', 'конструкт|construct'], ['Небожитель', 'небожит|celestial'], ['Нежить', 'нежит|undead'], ['Растение', 'растени|plant'], ['Слизь', 'слиз|тин[аы]|ooze'], ['Фея', 'фе[яийе]|фей|fey'], ['Чудовище', 'чудовищ|чудищ|монстр|monstrosity'], ['Элементаль', 'элементал|elemental']];
  const TYW = TY.map(x => x[1] + '').join('|'), tyOf = w => TY.find(x => new RegExp('(?:^|[^а-яёa-z])(?:' + x[1] + ')', 'i').test(' ' + String(w || '')))?.[0] || '';
  const WN = { 'один': 1, 'одну': 1, 'одна': 1, 'одно': 1, 'одного': 1, 'две': 2, 'два': 2, 'дважды': 2, 'двух': 2, 'три': 3, 'трижды': 3, 'трёх': 3, 'трех': 3, 'четырёх': 4, 'четырех': 4, 'пяти': 5, 'шести': 6, 'четыре': 4, 'четырежды': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, once: 1, twice: 2 };
  const CRS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))], crv = c => ({ '1/8': .125, '1/4': .25, '1/2': .5 })[c] ?? +c;
  const XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
  const pbOf = cr => 2 + Math.max(0, Math.floor((Math.max(1, crv(cr)) - 1) / 4)), mod = v => Math.floor(((+v || 0) - 10) / 2);
  const cap = s => s ? s.replace(/^(\s*)(\S)/, (_, a, b) => a + b.toUpperCase()) : '', low1 = s => s && !/^[А-ЯЁA-Z]{2}/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
  const avg = d => { const m = /^(\d+)к(\d+)([+-]\d+)?$/.exec(d); return m ? Math.max(1, Math.floor(+m[1] * (+m[2] + 1) / 2) + (+m[3] || 0)) : 0; };

  /* ---------- метки характеристики: «+5» из {атака:сил} помнит, что посчитано от Силы ---------- */
  const MK = '\uE000\uE001\uE002\uE003\uE004\uE005', mk = a => a ? MK[ABS.indexOf(a)] || '' : '', unmk = s => String(s || '').replace(/[\uE000-\uE005]/g, ''), byOf = ch => ch ? ABS[MK.indexOf(ch)] || '' : '', M1 = '([\\uE000-\\uE005]?)';
  // {имя}, {N}, {бм}, {атака:сил+1}, {сл:тел}, {мод:сил}, {2d8+сил} из Master's Grimoire
  function tokens(s, c = {}) {
    const M = c.mods || {}, pb = c.pb || 2, sg = n => (n < 0 ? '-' : '+') + Math.abs(n);
    const sum = t => { let n = 0, by = ''; for (const x of String(t || '').matchAll(/([+\-−–])\s*(\d+|[A-Za-zА-Яа-яЁё]+)/g)) { const a = /\d/.test(x[2]) ? '' : abOf(x[2]), v = a ? M[a] : +x[2]; if (v == null || isNaN(v)) return null; if (a && x[1] === '+') by = a; n += x[1] === '+' ? v : -v; } return [n, by]; };
    return String(s || '').replace(/\{([^{}]+)\}/g, (all, t) => {
      const x = t.trim(); let r;
      if (/^(имя|name)$/i.test(x)) return c.short || c.name || 'Существо'; if (/^n$/i.test(x)) return String(c.leg ?? 3); if ((r = x.match(/^n\s*\+\s*(\d+)$/i))) return String((c.leg ?? 3) + +r[1]); if (/^(бм|pb|prof)$/i.test(x)) return sg(pb);
      if ((r = x.match(/^(?:атака|atk|att?ack|hit)\s*:\s*([A-Za-zА-Яа-яЁё]+)\s*((?:[+\-−]\s*\d+\s*)*)$/i))) { const a = abOf(r[1]), q = sum(r[2]); if (a && q) return sg(M[a] + pb + q[0]) + (q[0] ? '' : mk(a)); }
      if ((r = x.match(/^(?:сл|dc|save)\s*:\s*(\S+)$/i))) { const a = abOf(r[1]); if (a) return 8 + pb + M[a] + mk(a); }
      if ((r = x.match(/^(?:мод|mod)\s*:\s*(\S+)$/i))) { const a = abOf(r[1]); if (a) return sg(M[a]); }
      if ((r = x.match(/^(\d+)\s*[dдкk]\s*(\d+)\s*((?:[+\-−]\s*(?:\d+|[A-Za-zА-Яа-яЁё]+)\s*)*)$/i))) { const q = sum(r[3]); if (q) { const d = `${r[1]}к${r[2]}${q[0] ? sg(q[0]) : ''}`; return `${avg(d)} (${d}${mk(q[1])})`; } }
      return all;
    });
  }

  /* ---------- единый вид текста: «к» вместо d, «фт» без точки, без разметки ---------- */
  function tidy(s) {
    return en(String(s || '').replace(/\r/g, '').replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/_([^_\n]+)_/g, '$1')
      .replace(/(^|[^\d])[−–](?=\d)/g, '$1-').replace(/(\d)\s*[dдк]\s?(\d)/gi, '$1к$2').replace(/(^|[^\dа-яёa-z])[dдк](\d)/gi, '$1к$2').replace(/(\d+к\d+)\s*([+\-−–])\s*(\d+)/g, (_, d, z, n) => d + (z === '+' ? '+' : '-') + n))
      .replace(/(\d)\s*(?:футов|футах|футам|футами|фута|фут)(?![а-яё])/gi, '$1 фт').replace(/(\d)\s*фт\.(?=\s*(?:[а-яёa-z\d(/]|[,;:)]))/g, '$1 фт').replace(/(\d)\s*фт(?![а-яё])/g, '$1 фт')
      .replace(/(?<![А-Яа-яё])КЗ(?![А-Яа-яё])/g, 'КД').replace(/(^|\n)\s*[-•▪]\s+/g, '$1• ').replace(/(^|\n)\s*>\s*/g, '$1').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').replace(/\s+([,.;:])/g, '$1').trim();
  }
  // английские обороты правил переводятся, остальной английский текст остаётся
  const ENAB = { strength: 'Силы', dexterity: 'Ловкости', constitution: 'Телосложения', intelligence: 'Интеллекта', wisdom: 'Мудрости', charisma: 'Харизмы' };
  const ENC = { blinded: 'Ослеплённый', charmed: 'Очарованный', deafened: 'Оглохший', frightened: 'Испуганный', grappled: 'Схваченный', incapacitated: 'Недееспособный', invisible: 'Невидимый', paralyzed: 'Парализованный', petrified: 'Окаменевший', poisoned: 'Отравленный', prone: 'Сбитый с ног', restrained: 'Опутанный', stunned: 'Ошеломлённый', unconscious: 'Бессознательный' }, ENZ = { tiny: 'Крошечного', small: 'Маленького', medium: 'Среднего', large: 'Большого', huge: 'Огромного', gargantuan: 'Громадного' };
  const ENDT = { acid: 'урона кислотой', bludgeoning: 'дробящего урона', cold: 'урона холодом', fire: 'урона огнём', force: 'урона силовым полем', lightning: 'урона электричеством', necrotic: 'некротического урона', piercing: 'колющего урона', poison: 'урона ядом', psychic: 'психического урона', radiant: 'урона излучением', slashing: 'рубящего урона', thunder: 'урона звуком' };
  function en(t) {
    if (!/\b(?:attack|hit|damage|saving throw|DC|ft|feet|day|failure|success)\b/i.test(t)) return t; const AN = Object.keys(ENAB).join('|'), DN = Object.keys(ENDT).join('|'), CN = Object.keys(ENC).join('|'), cs = s => s.split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map(x => `«${ENC[x.toLowerCase()]}»`).join(' и ');
    return t.replace(new RegExp(`(?:(\\b(?:and )?(?:the target|the creature|it)|\\band) )?(?:has|gains) the ((?:${CN})(?:(?:, (?:and )?| and )(?:${CN}))*) conditions?`, 'gi'), (_, w, l) => `${/^and\b/i.test(w || '') ? 'и ' : ''}${/^and$/i.test(w || '') ? '' : /\bit$/i.test(w || '') ? 'она ' : 'цель '}получает состояние ${cs(l)}`).replace(/\bIf the target is an? (tiny|small|medium|large|huge|gargantuan) or smaller creature, (?:it|the target)?/gi, (_, z) => `Если цель — существо ${ENZ[z.toLowerCase()]} размера или меньше, она`).replace(/она\s*она\s+/g, 'она ').replace(/\bIf the target is a creature, it\b/gi, 'Если цель — существо, она')
      .replace(new RegExp(`\\bthe target is (${CN})\\b`, 'gi'), (_, k) => `цель получает состояние «${ENC[k.toLowerCase()]}»`).replace(/\b(?:and )?(?:be|is|are) knocked prone\b/gi, 'и получит состояние «Сбитый с ног»').replace(/\b(\d+)\s*(?:-\s*)?(?:ft\b\.?|feet\b|foot\b)/gi, '$1 фт').replace(/\b(melee or ranged|melee|ranged) (?:weapon |spell )?attack(?: roll)?s?\s*:/gi, (_, m) => ({ melee: 'Рукопашная атака:', ranged: 'Дальнобойная атака:' })[m.toLowerCase()] || 'Рукопашная или дальнобойная атака:')
      .replace(/([+-]\d+) to hit\b/gi, '$1 к попаданию').replace(/\breach (\d+)/gi, 'досягаемость $1').replace(/\brange (\d+)/gi, 'дистанция $1').replace(/фт\.? or дистанция/g, 'фт или дистанция').replace(/\bone (?:target|creature)\b/gi, 'одна цель').replace(/\bHit:/g, 'Попадание:').replace(/\bHit or Miss:/gi, 'Попадание или промах:').replace(/\bMiss:/g, 'Промах:')
      .replace(new RegExp(`((?:\\d+\\s*\\(\\d+к\\d+(?:[+-]\\d+)?\\)|\\d+к\\d+(?:[+-]\\d+)?|\\b\\d+))\\s+(${DN}) damage`, 'gi'), (_, n, d) => `${n} ${ENDT[d.toLowerCase()]}`).replace(/\)?\s*(?:,\s*)?\bplus (?=\d)/gi, x => (x.includes(')') ? ')' : '') + ' плюс ').replace(/урона( [а-яё]+)? and (?=\d)/g, 'урона$1 и ')
      .replace(new RegExp(`\\b(${AN}) saving throw\\s*:\\s*DC (\\d+)`, 'gi'), (_, a, n) => `Спасбросок ${ENAB[a.toLowerCase()]} Сл ${n}`).replace(new RegExp(`must (?:succeed on|make) an? DC (\\d+) (${AN}) (?:saving throw|save)`, 'gi'), (_, n, a) => `должна совершить спасбросок ${ENAB[a.toLowerCase()]} Сл ${n}`)
      .replace(/(спасбросок [А-Яа-я]+ Сл \d+),? or /g, '$1, иначе ').replace(/иначе take (?=\d)/g, 'иначе получит ').replace(/\beach creature within (\d+) фт(?: of (?:it|the [a-z -]+?))?(?=,|\.| (?:должна|must|that))/gi, 'каждое существо в пределах $1 фт').replace(/, taking (.+?) on a failed save,? or half as much(?: damage)? on a successful one/gi, ', получая $1 при провале или половину этого урона при успехе').replace(/\beach creature in an? (\d+) фт[- ]cone\b/gi, 'каждое существо в конусе $1 фт').replace(/\beach creature in an? (\d+) фт[- ]long, (\d+) фт[- ]wide line\b/gi, 'каждое существо на линии длиной $1 фт и шириной $2 фт').replace(/\beach creature in an? (\d+) фт[- ]emanation\b[^.]*/gi, 'каждое существо в эманации $1 фт').replace(/\beach creature in an? (\d+) фт[- ]radius sphere\b/gi, 'каждое существо в сфере радиусом $1 фт').replace(/\beach creature in an? (\d+) фт[- ]cube\b/gi, 'каждое существо в кубе $1 фт')
      .replace(/\b(?:first )?failure:/gi, 'Провал:').replace(/\bfailure or success:/gi, 'Провал или успех:').replace(/\bsuccess:/gi, 'Успех:').replace(/Успех:\s*half damage(?: only)?\.?/gi, 'Успех: половина урона.').replace(/\bDC (\d+)/g, 'Сл $1').replace(/\bescape Сл/gi, 'Сл высвобождения');
  }
  const sents = t => t.split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z«•\d])/).filter(Boolean);
  const trimP = s => s.replace(/^[\s.,;:]+/, '').replace(/[\s,;:]+$/, '');

  /* ---------- урон ---------- */
  const NUM = `(?:(\\d+)\\s*\\(\\s*(\\d+к\\d+(?:[+-]\\d+)?)${M1}\\s*\\)|(\\d+к\\d+(?:[+-]\\d+)?)${M1}|(\\d+))`, EOW = '(?![а-яёa-z])';
  const RD1 = new RegExp(`^${NUM}\\s*(?:(${DW})(?:\\s+(?:урон[а-яё]*|damage))?|урон[а-яё]*(?:\\s+(${DW}))?)${EOW}`, 'i'), RD2 = new RegExp(`^(?:(${DW})\\s+урон|урон(?:\\s+(${DW}))?)\\s*:?\\s*${NUM}${EOW}`, 'i'), RDC = new RegExp(`^${NUM}\\s*урон[а-яё]*\\s+на\\s+выбор:\\s*((?:(?:${DW})(?:,\\s*)?)+)`, 'i');
  const ROR = new RegExp(`^(?:,\\s*(?:${DW}))*\\s+или\\s+(?:${DW})(?:\\s+урон[а-яё]*)?${EOW}(?:\\s*\\(?на\\s+выбор[^.,;)]*\\)?)?`, 'i');
  const JOIN = /^\s*,?\s*(?:плюс|и ещё|и|а также|\+)\s+(?:ещё\s+|дополнительно\s+)?/i, IF = /^\s*,?\s*(?:только\s+)?(?:если|когда|if|when)(?![а-яёa-z])/i;
  const mkD = (a, d1, b1, d2, b2, n, type) => { const d = d1 || d2, by = byOf(b1 || b2); return { avg: d ? (a ? +a : avg(d)) : +n, type, ...(d ? { dice: d } : {}), ...(by ? { by } : {}) }; };
  // урон в самом начале строки → [запись, остаток]
  function dmgAt(s) {
    let m = s.match(RDC); if (m) { const L = m[7].split(',').map(x => dtOf(x)).filter(Boolean); return [{ ...mkD(...m.slice(1, 7), L[0]), ...(L.length > 1 ? { or: L.slice(1) } : {}) }, s.slice(m[0].length)]; }
    m = s.match(RD1); if (m) {
      const type = dtOf(m[7] || m[8] || ''); let r = s.slice(m[0].length); if (!m[7] && !/урон/i.test(m[0])) return null; if (!type && !/^\s*(?:$|[.,;:)]|(?:и|плюс|или|если|при)(?![а-яё]))/i.test(r)) return null;
      const o = r.match(ROR); if (o) { const L = o[0].replace(/\(?на\s+выбор.*$/i, '').split(/,|\s+или\s+/).map(x => dtOf(x.replace(/\s*урон[а-яё]*/i, ''))).filter(Boolean); return [{ ...mkD(...m.slice(1, 7), type), or: L }, r.slice(o[0].length)]; }
      return [mkD(...m.slice(1, 7), type), r];
    }
    m = s.match(RD2); if (m) { let r = s.slice(m[0].length), ty = dtOf(m[1] || m[2] || ''); const q = !ty && r.match(new RegExp(`^\\s+(${DW})${EOW}`, 'i')); if (q) { ty = dtOf(q[1]); r = r.slice(q[0].length); } return [mkD(...m.slice(3, 9), ty), r]; } return null;
  }
  // список уронов в начале: «9 (1к12+3) рубящего урона и 7 (2к6) урона огнём»
  function takeDmg(s) {
    const L = []; let r = String(s || '').replace(/^\s+/, '');
    for (;;) { let q = r; if (L.length) { const j = r.match(JOIN); if (!j) break; q = r.slice(j[0].length); } const d = dmgAt(q); if (!d || (L.length && IF.test(d[1]))) break; L.push(d[0]); r = d[1]; } return [L, r];
  }
  // все уроны внутри текста: для бросков, когда решает ведущий
  function scanDmg(t) { const L = [], rx = new RegExp(`(?<![\\dа-яёa-z(/+-])(?:${NUM})`, 'gi'); for (const m of t.matchAll(rx)) { const d = dmgAt(t.slice(m.index)); if (d && d[0].dice) L.push(d[0]); } for (const m of t.matchAll(new RegExp(`(?:${DW})\\s+урон\\s+\\d|урон\\s+(?:${DW})\\s+\\d`, 'gi'))) { const d = dmgAt(t.slice(m.index)); if (d && d[0].dice) L.push(d[0]); } return L; }

  /* ---------- состояния ---------- */
  const ESC = '(?:\\s+(?:высвобождения|освобождения(?:\\s+от\\s+захвата)?|побега))?', COND1 = `«?(?:${CW})»?`, CLIST = `${COND1}(?:\\s*\\((?:Сл${ESC}|escape Сл)\\s*\\d+${M1}\\))?(?:(?:\\s*,\\s*|\\s+и\\s+)${COND1}(?:\\s*\\(Сл${ESC}\\s*\\d+[\\uE000-\\uE005]?\\))?)*`;
  const RC1 = new RegExp(`(?:получа[а-яё]*|получит|накладыва[а-яё]*|наступа[а-яё]*)\\s+(?:также\\s+|ещё\\s+)?состояни[а-яё]*\\s+(${CLIST})`, 'gi'), RC2 = new RegExp(`(?:станов[а-яё]*|станет|станут|будет|будут|оказыва[а-яё]*|остаётся|падает|has the|gains the|is|be|becomes|falls)\\s+(?:также\\s+|knocked\\s+)?(${CLIST})`, 'gi');
  const RC3 = new RegExp(`(?:^|[\\s,(])(?:цель(?:-существо)?|она|он|оно|они|существо|и|тоже|также|:)(?:\\s+размера\\s+[А-Яа-яё]+\\s+(?:и|или)\\s+меньше)?(?:\\s+(?:на|до)\\s+[^,.;:]{2,45}?)?\\s+(?:тоже\\s+|также\\s+)?(${CLIST})${EOW}`, 'gi'), RC4 = /(сбива[а-яё]*\s+с\s+ног|сбит[аоы]?\s+с\s+ног)/gi, SHORT = /(?:а|о|ен|ён|ан|ена|ена|на|ны|ет|ела|ело|ног|сознания|ничком)$/i;
  const RSZ = new RegExp(`(?:(${SZW})\\s+размера\\s+(?:и|или)\\s+(?:меньше|меньшего)|размера\\s+(${SZW})\\s+(?:и|или)\\s+меньше|размер[а-яё]*\\s+не\\s+больше\\s+(${SZW}))`, 'i');
  function conds(t) {
    const yes = new Set(), may = new Set(); let max = '', esc = 0;
    for (const s of sents(unmk(t))) {
      const size = s.match(RSZ), z = size && szOf(size[1] || size[2] || size[3]), only = /^(?:если|когда)\s+(?:цель|она|оно|это|попадание|атака)\s*(?:[—–-]|это)?\s*(?:существо|гуманоид)?[^,]*,/i.exec(s), held = yes.has('Схвачен') && /^(?:пока|до\s+(?:конца|окончания))[^,]*(?:держ|схва|захват)[^,]*,/i.exec(s);
      const plain = (held || !/^(?:если|когда|пока|до тех|проглоч|схвачен)/i.test(s) || (only && (size || /^если\s+(?:цель|она)\s*[—–-]?\s*(?:это\s+)?существо\s*,/i.test(s)))) && !/(?:^|[^а-яё])проверк[уа]\s|[^,.;]\s*,?\s+если\s+(?!цель\s*[—–-])/i.test(only ? s.slice(only[0].length) : s.slice(1));
      const w = s.replace(only ? only[0] : held ? held[0] : '\u0000', ' ').replace(/(^|[,.;(]\s*|\s)(?:пока|если|когда|кроме|чтобы|while|until|if)\s[^,.;)]*/gi, '$1 '), hit = [];
      for (const rx of [RC1, RC2, RC3]) for (const m of w.matchAll(rx)) for (const x of m[1].split(/\s*,\s*|\s+и\s+/)) { const k = cndOf(x.replace(/\(.*$/, '')); if (k && (rx !== RC3 || SHORT.test(x.replace(/\(.*$/, '').replace(/[«»\s]+$/, '')))) hit.push(k); }
      for (const m of w.matchAll(RC4)) if (m) hit.push('Сбит с ног'); if (!hit.length) continue; for (const k of hit) (plain ? yes : may).add(k); if (z && plain) max = z;
      const e = new RegExp(`(?:схвач[а-яё]*|grappled)[^.]*?\\(\\s*(?:Сл${ESC})\\s*(\\d+)`, 'i').exec(s); if (e) esc = +e[1];
    }
    for (const k of yes) may.delete(k); return { ...(yes.size ? { cond: [...yes] } : {}), ...(may.size ? { condIf: [...may] } : {}), ...(max && max !== 'G' ? { condMax: max } : {}), ...(esc ? { escape: esc } : {}) };
  }
  // вся фраза только о состоянии: свои слова не нужны, её соберёт бестиарий
  const RSIMPLE = new RegExp(`^(?:если\\s+(?:цель|она)\\s*[—–-]?\\s*(?:это\\s+)?существо(?:\\s+(?:${SZW})\\s+размера\\s+или\\s+(?:меньше|меньшего))?\\s*,?\\s*(?:то\\s+)?)?(?:цель(?:-существо)?|она|оно|он|существо)?(?:\\s+размера\\s+(?:${SZW})\\s+и\\s+меньше)?\\s*(?:получа[а-яё]*\\s+состояни[а-яё]*|получит\\s+состояни[а-яё]*|станов[а-яё]*|станет|будет|оказыва[а-яё]*|падает)?\\s*(?:${CLIST}|сбивается\\s+с\\s+ног)\\s*\\.?$`, 'i');

  /* ---------- область ---------- */
  function areaOf(t) {
    let m; const N = '(\\d+)', F = '(?:\\s*фт|-?\\s*фут[а-яё]*)?', at = (r, f) => { m = t.match(new RegExp(r, 'i')); return m ? { a: f(m), i: m.index, n: m[0].length } : null; };
    const around = /окружа|вокруг\s+(?:себя|не(?:го|ё|е)|моба|существа)/i.test(t) ? 'emanation' : 'sphere';
    return at(`конус[а-яё]*\\s+(?:длиной\\s+|в\\s+|размером\\s+)?${N}${F}`, m => ({ shape: 'cone', size: +m[1] })) || at(`${N}-?\\s*фут[а-яё]*\\s+конус[а-яё]*`, m => ({ shape: 'cone', size: +m[1] }))
      || at(`лини[а-яё]*\\s+(?:длиной\\s+)?${N}${F}(?:\\s*(?:и|,)?\\s*шириной\\s+${N}${F})?`, m => ({ shape: 'line', size: +m[1], ...(m[2] ? { width: +m[2] } : {}) })) || at(`${N}-?\\s*фут[а-яё]*\\s+лини[а-яё]*(?:\\s+шириной\\s+${N}${F})?`, m => ({ shape: 'line', size: +m[1], ...(m[2] ? { width: +m[2] } : {}) }))
      || at(`высот[а-яё]*\\s+${N}${F}\\s*(?:и|,)?\\s*радиус[а-яё]*\\s+${N}${F}`, m => ({ shape: 'cylinder', size: +m[2], height: +m[1] })) || at(`цилиндр[а-яё]*\\s+(?:с\\s+)?радиус[а-яё]*\\s+${N}${F}(?:\\s*(?:и|,)?\\s*высотой\\s+${N}${F})?`, m => ({ shape: 'cylinder', size: +m[1], ...(m[2] ? { height: +m[2] } : {}) })) || at(`куб[а-яё]*\\s+(?:с\\s+(?:длиной\\s+)?ребр[а-яё]*\\s+|со\\s+сторон[а-яё]*\\s+)?${N}${F}`, m => ({ shape: 'cube', size: +m[1] })) || at(`${N}-?\\s*фут[а-яё]*\\s+куб[а-яё]*`, m => ({ shape: 'cube', size: +m[1] }))
      || at(`эманаци[а-яё]*\\s+(?:радиусом\\s+)?${N}${F}`, m => ({ shape: 'emanation', size: +m[1] })) || at(`${N}-?\\s*фут[а-яё]*\\s+эманаци[а-яё]*`, m => ({ shape: 'emanation', size: +m[1] })) || at(`сфер[а-яё]*\\s+(?:с\\s+)?радиус[а-яё]*\\s+${N}${F}`, m => ({ shape: 'sphere', size: +m[1] })) || at(`${N}-?\\s*фут[а-яё]*\\s+(?:сфер[а-яё]*|радиус[а-яё]*)`, m => ({ shape: around, size: +m[1] })) || at(`радиус[а-яё]*\\s+${N}${F}`, m => ({ shape: around, size: +m[1] }))
      || at(`(?:кажд[а-яё]*|все|любое)\\s+(?:[а-яё]+\\s+)?(?:сущест|враг|противник)[а-яё]*(?:\\s*,?\\s*находящ[а-яё]*)?(?:\\s+(?:на|по|кроме)\\s+[^.,:;]{3,40}?)?(?:\\s*,?\\s*находящ[а-яё]*)?\\s+в\\s+пределах\\s+${N}\\s*фт(?:\\s+от\\s+(?!не(?:го|ё|е)|себя)([а-яё]+))?`, m => ({ shape: m[2] && /^(?:точк|узор|голов|мест|цел|взрыв|центр|котор)/i.test(m[2]) ? 'sphere' : 'emanation', size: +m[1] }));
  }
  const INAREA = /(?:этой|эту|данной|той)\s+област|(?:входит|вошло|зашло)\s+в\s|внутри|на\s+этом\s+месте|начинает\s+(?:в|на)\s+н|эти[хй]\s+сфер|окружа/i;   // цель названа через область из предыдущей фразы
  // цель, которая ничего не добавляет к области: «каждое существо в 30-футовом конусе»
  const plainWho = (w, a, c) => { const names = [c.short, c.name].filter(Boolean).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '\u0000'; return !!a && new RegExp(`^(?:кажд[а-яё]*|все|любое|любые)\\s+сущест[а-яё]*(?:\\s*,?\\s*находящ[а-яё]*)?(?:\\s+(?:в|на)\\s+(?:этой\\s+област[а-яё]*|этом\\s+конусе|этой\\s+линии|пределах\\s+\\d+\\s*фт(?:\\s+от\\s+(?:него|неё|себя|существа|${names}))?|(?:\\d+-?\\s*фут[а-яё]*\\s+)?(?:конус|лини|сфер|куб|цилиндр|эманаци|радиус)[а-яё]*(?:\\s+(?:длиной|шириной|высотой|радиусом|с|и|в|ребром|стороной|фт|\\d+))*))?$`, 'i').test(w.trim()); };

  /* ---------- атака и спасбросок ---------- */
  const RA = new RegExp(`(?:бросок\\s+)?(рукопашн[а-яё]*\\s+или\\s+даль[а-яё]*|даль[а-яё]*\\s+или\\s+рукопашн[а-яё]*|рукопашн[а-яё]*|даль[а-яё]*)\\s+атак[а-яё]*(?:\\s+(?:оружием|заклинанием|природным оружием))?\\s*:?\\s*([+-]\\d+)${M1}(?:\\s*к\\s+(?:попаданию|броск[а-яё]*(?:\\s+(?:атаки|на попадание))?))?`, 'i');
  const MODE = { melee: 'Рукопашная атака', ranged: 'Дальняя атака', both: 'Рукопашная или дальняя атака' };
  const RS = new RegExp(`(?:^|(?<=[.!?:—–]\\s?)|(?<=\\n))[Сс]пасбросок\\s+(${ABW})\\s*[:,]?\\s*(?:со?\\s+)?(?:Сл|КС)\\s*:?\\s*(\\d+)${M1}(?!\\s*\\+)\\s*[,:]?\\s*`, 'i');
  const RM = new RegExp(`(?<![а-яё])(должн[а-яё]*\\s+(?:также\\s+|немедленно\\s+)?(?:преуспеть\\s+в|совершить|пройти|выполнить|сделать)|(?:заставля|застави|вынужда|вынуди)[а-яё]*\\s+(?:[а-яё]+\\s+){0,2}?(?:совершить|пройти|сделать)|соверша[а-яё]*|проход[а-яё]*|(?:дела|кида|броса)(?:ет|ют))\\s+(?:успешн[а-яё]*\\s+)?(?:спасброс[а-яё]*|испытани[а-яё]*)\\s+(?:(?:со?\\s+)?(?:Сл|СЛ|КС)\\s*(\\d+)${M1}\\s+)?(${ABW})(?:\\s*,?\\s*\\(?(?:со?\\s+)?(?:Сл|СЛ|КС)\\s*(\\d+)${M1}\\)?)?(?!\\s*\\+)`, 'i');
  const HALF = /^(?:(?:цель|существо|она|оно)\s+(?:получает|получит)\s+)?(?:только\s+|лишь\s+)?половин[уа](?:\s+(?:этого|от\s+этого|этого\s+же|полученного))?(?:\s+урона)?(?:\s*,?\s*(?:и|но|без)\s+(?:никаких\s+)?(?:других|дополнительных)\s+эффектов)?\s*(?:\.\s*|$)/i, NONE = /^(?:ничего(?:\s+не\s+происходит)?|нет\s+эффекта|эффекта\s+нет|без\s+эффекта|никакого\s+эффекта)\s*\.?$/i;
  const GOT = new RegExp(`^(?:(?:цель|существо|она|оно|он|они)\\s+)?получ(?:ает|ит|ают|ат)\\s+(?=\\d|(?:${DW})\\s+урон|урон)`, 'i');
  // провал: урон в полях, остальное словами
  function failOf(t, s, x) {
    const [d, r0] = takeDmg(t.trim().replace(GOT, '')); if (d.length) s.dmg = d; let r = trimP(d.length ? r0 : t.trim()).replace(/^(?:и|а|при этом)\s+/i, '');
    if (r) { const c = conds(r); Object.assign(s, c); if (!(RSIMPLE.test(unmk(r)) && c.cond)) x.f = (d.length ? cap(r) : r).replace(/([^.!?»)])$/, '$1.'); const e = scanDmg(r); if (e.length) s.dmgExtra = e; }
  }
  const okOf = (t, s, x) => { let r = t.trim(); const h = HALF.exec(r); if (h) { s.half = true; r = r.slice(h[0].length).trim(); } if (r && !NONE.test(r)) x.s = cap(trimP(r)).replace(/([^.!?»)])$/, '$1.'); };
  const MARK = /(?:^|\s)((?:Первый|Второй)\s+провал|Провал\s+или\s+успех|Провал|Неудача|Успех|При\s+провале|При\s+успехе)\s*:\s*/g;
  function marked(t, s, x) {   // «Провал: … Успех: …»
    const P = [...t.matchAll(MARK)]; if (!P.length) return false; const pre = t.slice(0, P[0].index).trim(); if (pre) x.f0 = pre;
    P.forEach((m, i) => { const k = m[1].toLowerCase(), b = t.slice(m.index + m[0].length, i + 1 < P.length ? P[i + 1].index : t.length).trim(); if (/или/.test(k)) x.a = [x.a, 'Провал или успех: ' + b].filter(Boolean).join(' '); else if (/второй/.test(k)) { const c = conds(b); if (c.cond) s.condNext = c.cond; x.f = [x.f || (s.cond ? '' : ''), 'Второй провал: ' + b].filter(Boolean).join(' '); s.two = 1; } else if (/успех/.test(k)) okOf(b, s, x); else failOf(b, s, x); }); return true;
  }
  const who = (w, s, x, c, area) => { let v = trimP(w).replace(/[.]$/, ''); if (area && plainWho(v, area, c)) v = ''; if (v) x.t = low1(v); };
  // спасбросок в тексте; inHit: фраза стоит после «Попадание:»
  function saveIn(t, c, inHit) {
    let m = t.match(RS); const x = {}, s = {};
    if (m) {
      const pre = t.slice(0, m.index).trim(), r = t.slice(m.index + m[0].length); s.ab = abOf(m[1]); s.dc = +m[2]; if (m[3]) s.by = byOf(m[3]); s.half = false;
      const k = r.search(MARK), dot = k < 0 ? -1 : k, w = (dot < 0 ? r : r.slice(0, dot)).trim(), L = sents(w), A = areaOf(w) || (INAREA.test(w) && areaOf(pre)) || null; if (A) s.area = A.a; who(L[0] || '', s, x, c, A?.a); const more = L.slice(1).join(' '); if (pre) x[inHit ? 'h' : 'p'] = pre; if (dot >= 0) marked(r.slice(dot), s, x); if (more) x.a = [more, x.a].filter(Boolean).join(' '); delete x.f0; return { s, x };
    }
    m = t.match(RM); if (!m) return null; const dc = m[2] || m[5]; if (!dc) return null;
    const b = Math.max(0, ...[...t.slice(0, m.index).matchAll(/[.!?]\s+/g)].map(q => q.index + q[0].length)), pre = t.slice(0, b).trim(); let subj = t.slice(b, m.index).trim().replace(/^(?:и|а|но|затем|после этого)\s+/i, '').replace(/,$/, ''), r = t.slice(m.index + m[0].length);
    const force = /^(?:застав|вынуж|вынуд)/i.test(m[1]), self = !force && !/^(?:кажд|люб|все|цел|сущест|одно|враг|против)/i.test(subj) && [c.short, c.name].filter(Boolean).some(n => subj.toLowerCase().endsWith(n.toLowerCase())); if (self || /(?:^|\s)(?:моб|он сам)$/i.test(subj) || (/^(?:соверша|проход|дела|кида|броса)/i.test(m[1]) && !/цел|сущес|кажд|все|люб|противн|враг|она|оно|они/i.test(subj))) return null;
    s.ab = abOf(m[4]); s.dc = +dc; const by = byOf(m[3] || m[6]); if (by) s.by = by; s.half = false; let q, more = '';
    // «может заставить цель совершить спасбросок Силы Сл 15. Провал: …»: фраза остаётся как есть, бестиарий сам вставит в неё характеристику и Сл
    const keep = force || (/^соверша/i.test(m[1]) && /^\s*,/.test(r)), kt = keep && r.match(/^((?:\s*,[^.:]*)?)\s*\.\s*(?=(?:Первый\s+провал|Провал|Неудача|При\s+(?:провале|неудаче)))/i);
    if (kt) { const p = `${t.slice(b, m.index)}${m[1].replace(/(?:пройти|сделать)$/i, 'совершить').replace(/^проходит/i, 'совершает')} спасбросок.`; r = '.' + r.slice(kt[0].length).replace(/^При\s+(?:провале|неудаче)\s*,?\s*(?!:)/i, 'Провал: '); if (!marked(r.slice(1), s, x)) return null; delete x.f0; x[inHit ? 'h' : 'p'] = [pre, p].filter(Boolean).join(' '); x.t = 'цель попадания' + kt[1].trimEnd(); return { s, x }; }
    const cut = z => { const L = sents(z); more = L.slice(1).join(' '); return (L[0] || '').trim(); };
    if ((q = r.match(/^\s*,?\s*(?:иначе|в\s+противном\s+случае|или)\s+(?!половин)/i))) failOf(cut(r.slice(q[0].length)), s, x);
    else if ((q = r.match(/^\s*,?\s*(?:и\s+)?(?:получая|получив|при\s+(?:провале|неудаче)\s*,?\s*(?:(?:она|он|оно|цель|существо)\s+)?(?:получа[а-яё]*|получит))\s+/i))) {
      const z = cut(r.slice(q[0].length)), [d, r1] = takeDmg(z), h = r1.match(/^([^]*?),?\s*(?:при\s+(?:провале|неудаче|провал[а-яё]*\s+спасброск[а-яё]*|проваленном\s+спасброске)\s*,?\s*)?(?:или|либо|и|а|,)?\s*(?:только\s+|лишь\s+)?половин[уа]\s*(?:(?:этого|от\s+него|того|от\s+этого|же|урона)\s*)*(?:при\s+(?:успехе|успешном[а-яё\s]*))?\s*\.?$/i); if (!d.length) return null; s.dmg = d;
      if (h) { s.half = true; const v = trimP(h[1].replace(/\s*при\s+(?:провале|неудаче)\s*$/i, '')).replace(/^(?:и|а)\s+/i, ''); if (v) { Object.assign(s, conds(v)); x.f = cap(v) + '.'; } } else { const v = trimP(r1.replace(/\s*при\s+(?:провале|неудаче)\s*\.?$/i, '')).replace(/^(?:и|а)\s+/i, ''); if (v && v !== '.') { Object.assign(s, conds(v)); x.f = cap(v).replace(/([^.])$/, '$1.'); } }
    } else if (/^\s*\.?\s*(?:Провал|Первый\s+провал|При\s+провале)\s*:/.test(r)) marked(r.replace(/^\s*\./, ''), s, x);
    else if ((q = r.match(/^\s*\.\s*При\s+(?:провале|неудаче)\s*,?\s*/i))) { const z = cut(r.slice(q[0].length)), h = z.match(/^([^]*?)\s*,\s*(?:а\s+)?при\s+успехе\s*(?:[—–-]\s*)?([^]*)$/i); failOf(h ? h[1] : z, s, x); if (h) okOf(h[2], s, x); else { const o = more.match(/^При\s+успехе\s*,?\s*/i); if (o) { const L = sents(more.slice(o[0].length)); okOf(L[0] || '', s, x); more = L.slice(1).join(' '); } } }
    // конец фразы не разобран: текст остаётся как есть, а Сл, урон и состояния ложатся рядом для кнопок
    else { const z = sents(r)[0] || '', d = scanDmg(z), A = areaOf(subj) || areaOf(pre); if (d.length) s.dmg = d; s.half = /половин/i.test(r); Object.assign(s, conds(z)); if (A && !inHit) s.area = A.a; return { s, x: {}, raw: true }; }
    const A = areaOf(subj) || areaOf(pre); if (A && !inHit) s.area = A.a; let P = pre;
    if (inHit) { const pl = /^(?:все|они)/i.test(subj); x.h = [pre, `${cap(subj.replace(/^если\s+(?:цель|она)\s*[—–-]?\s*(?:это\s+)?существо\s*,\s*(?:то\s+)?(?:она|оно|он)$/i, 'цель-существо').replace(/^(?:она|оно|он)$/i, 'цель')) || 'Цель'} ${pl ? 'совершают' : 'совершает'} спасбросок.`].filter(Boolean).join(' '); x.t = 'цель попадания'; }
    else {
      const e = subj.match(/^если\s+(?:цель|она)\s*[—–-]?\s*(?:это\s+)?(существо[^,]*)\s*,\s*(?:то\s+)?(?:она|оно|он)$/i);
      // «Если дракон прошёл 20 фт и попал, цель должна…»: условие остаётся в той же фразе
      if (!e && !A && /^(?:если|когда|как\s+только|вс[яё]кий\s+раз|каждый\s+раз|при\s|в\s+(?:начале|конце)|пока|после)/i.test(subj) && /[,\s](?:цель|существо|она|оно|он|они|атакующ[а-яё]+|нападающ[а-яё]+)$/i.test(subj)) { x.p = [P, `${cap(subj)} ${/они$/i.test(subj) ? 'совершают' : 'совершает'} спасбросок.`].filter(Boolean).join(' '); x.t = 'цель попадания'; if (more) x.a = more; return { s, x }; }
      subj = e ? (/^существо$/i.test(e[1]) ? 'цель-существо' : 'цель, если это ' + e[1]) : subj;
      if (A && P && /(?:этой|данной)\s+област|этом\s+конусе|этой\s+линии/i.test(subj)) { const L = sents(P), z = L.at(-1), a = areaOf(z); if (a && plainWho(subj, A.a, c)) { const head = z.slice(0, a.i).replace(/\s*(?:в\s+виде|в|на|по)?\s*$/i, ''), tail = z.slice(a.i + a.n); if (/^\s*\.?$/.test(tail) && head.split(/\s+/).length > 1) { L[L.length - 1] = head + '.'; P = L.join(' '); } } }
      if (P) x.p = P; who(subj, s, x, c, A?.a);
    }
    if (more) x.a = more; return { s, x };
  }
  const RR = /досягаемост[а-яё]*\s*:?\s*(\d+)(?:\s*фт)?/i, RG = /(?:дистанци[а-яё]*|дальност[а-яё]*|дальнобойност[а-яё]*|дальность\s+дистанции)\s*:?\s*(\d+)(?:\s*(?:\/|-|–|и)\s*(\d+))?(?:\s*фт)?/i;
  // короткая запись: «+7, 5 фт, 2к6+4 рубящего», «Атака +5, дистанция 80/320, 1к8+3 колющий»
  const tail = z => { const o = {}; for (const w of z.replace(/урон[а-яё]*/gi, '').split(/\s*[,;.]\s*|\s+и\s+/)) { const x = w.trim(); if (!x) continue; const m = x.match(/^(.*?)(?:\s*\(?\s*(?:сл|dc)\s*(?:высвобождения\s*)?(\d+)\)?)?$/i), c = cndOf(m[1]); if (!c) return null; (o.cond ||= []).push(c); if (m[2]) o.escape = +m[2]; } return o; };
  function quick(t) {
    const m = t.length < 160 && t.match(/^(?:(?:атака|удар|бросок\s+атаки|попадание)\s*:?\s*)?([+-]\d+)(?:\s*(?:к|на)\s+(?:попадани[а-яё]*|атак[а-яё]*))?\s*[,;.]\s*/i); if (!m) return null; let r = t.slice(m[0].length); const rg = r.match(/(\d+)\s*\/\s*(\d+)\s*(?:фт)?/), q = r.match(RG), ft = r.match(/(\d+)\s*фт/); let far = null, rc = 0;
    if (rg) { far = [+rg[1], +rg[2]]; r = r.replace(rg[0], ' '); } else if (q) { far = [+q[1], +(q[2] || q[1])]; r = r.replace(q[0], ' '); } else if (ft) { rc = +ft[1]; r = r.replace(ft[0], ' '); }
    r = r.replace(/досягаемост[а-яё]*|дистанци[а-яё]*|дальност[а-яё]*|(?:одна\s+)?цель/gi, ' ').replace(/^[\s,.;]+/, '').replace(/\s+/g, ' '); const [d, z] = takeDmg(r.replace(/,\s*(?=\d+к\d)/g, ' и ')); const o = d.length && d[0].dice ? tail(z) : null; if (!o) return null; return { ...o, qk: 1, atk: { mode: far ? 'ranged' : 'melee', hit: +m[1], ...(far ? { range: far } : { reach: rc || 5 }) }, dmg: d };
  }
  // «Лов 15, конус 30 фт, 8к6 огня, половина», «Сл 13 Муд, 60 фт, испуган»
  function quickSave(t) {
    const m = t.length < 160 && t.match(/^(?:спас(?:бросок)?\s+)?(?:(?:сл|dc)\s*(\d+)\s*,?\s*)?([а-яёa-z]{3,13})\.?\s*(?:(?:сл|dc)?\s*(\d+))?\s*[,;:.]\s*/i), ab = m && abOf(m[2]), dc = m && +(m[1] || m[3]); if (!ab || !dc) return null; let r = t.slice(m[0].length), q; const s = { ab, dc }, x = {};
    if ((q = r.match(/(конус|лини|куб|сфер|радиус|цилиндр|вокруг|эманаци)[а-яё]*\s*(?:в\s+)?(\d+)(?:\s*(?:х|x|\*|на)\s*(\d+))?\s*(?:фт)?/i))) { const k = { 'конус': 'cone', 'лини': 'line', 'куб': 'cube', 'сфер': 'sphere', 'радиус': 'sphere', 'цилиндр': 'cylinder', 'вокруг': 'emanation', 'эманаци': 'emanation' }[q[1].toLowerCase()]; s.area = { shape: k, size: +q[2], ...(k === 'line' ? { width: +(q[3] || 5) } : k === 'cylinder' && q[3] ? { height: +q[3] } : {}) }; r = r.replace(q[0], ' '); }
    else { q = r.match(/(\d+)\s*фт/); x.t = `одно существо в пределах ${q ? q[1] : 30} фт`; if (q) r = r.replace(q[0], ' '); } const h = r.match(/(?:при\s+успехе\s+)?половин[а-яё]*(?:\s+(?:урона\s+)?при\s+успехе)?/i); if (h) { s.half = true; r = r.replace(h[0], ' '); }
    const [d, z] = takeDmg(r.replace(/^[\s,.;]+/, '').replace(/\s+/g, ' ').replace(/,\s*(?=\d+к\d)/g, ' и ')), o = tail(z); if (!o || (!d.length && !o.cond)) return null; if (d.length) s.dmg = d; if (o.cond) s.cond = o.cond; return { save: s, qk: 1, ...(o.escape ? { escape: o.escape } : {}), ...(x.t ? { tx: x } : {}) };
  }
  function atkIn(t, c) {
    const m = t.match(RA); if (!m) return quick(t); const pre = t.slice(0, m.index).trim(), h = t.slice(m.index + m[0].length), k = h.search(/(?:^|[\s.])(?:Попадание(?:\s+или\s+промах)?|Промах\s+или\s+попадание)\s*:/), L = k < 0 ? sents(h.replace(/^\s*[,.]\s*/, '')) : null, head = k < 0 ? L[0] || '' : h.slice(0, k), lab = k < 0 ? '' : h.slice(k).match(/^[\s.]*([^:]*):\s*/); let hit = k < 0 ? L.slice(1).join(' ') : h.slice(k + lab[0].length);
    const mode = /рукоп/i.test(m[1]) ? (/даль/i.test(m[1]) ? 'both' : 'melee') : 'ranged', rc = head.match(RR), rg = head.match(RG), e = { atk: { mode: mode === 'melee' && rc && rg ? 'both' : mode, hit: +m[2], ...(m[3] ? { by: byOf(m[3]) } : {}), ...(rc ? { reach: +rc[1] } : {}), ...(rg ? { range: [+rg[1], +(rg[2] || rg[1])] } : {}) } }, x = {};
    if (pre) x.p = pre; let aim = trimP(head.replace(RR, ' ').replace(RG, ' ').replace(/\s+/g, ' ')).replace(/^(?:или|и)(?:\s+|$)/i, '').replace(/^[\s,.]+|[\s,.]+$/g, ''); if (/^(?:одна\s+цель|одно\s+существо|одна\s+цель-существо|цель|)$/i.test(aim)) aim = ''; if (aim) x.p = [x.p, 'Цель: ' + aim + '.'].filter(Boolean).join(' ');
    if (lab && /промах/i.test(lab[1])) { x.a = `${cap(lab[1].toLowerCase())}: ${hit}`; hit = ''; }
    const ms = hit.match(/(?:^|\s)Промах\s*:\s*/); if (ms) { x.a = 'Промах: ' + hit.slice(ms.index + ms[0].length); hit = hit.slice(0, ms.index); }
    const [d, r0] = takeDmg(hit.replace(GOT, '')); if (d.length) e.dmg = d; const r = trimP(d.length ? r0 : hit).replace(/^(?:и|а|при этом)\s+/i, '');
    if (r) {
      const sv = saveIn(cap(r), c, true); if (sv?.raw) { e.save = sv.s; e.asis = true; } else if (sv) { e.save = sv.s; Object.assign(x, { ...sv.x, a: [sv.x.a, x.a].filter(Boolean).join(' ') || undefined }); const q = conds(sv.x.h || ''); if (q.cond) Object.assign(e, q); }
      else { const q = conds(cap(r)); Object.assign(e, q); if (!(RSIMPLE.test(unmk(r)) && q.cond)) { x.h = cap(r).replace(/([^.!?»)])$/, '$1.'); const z = scanDmg(r); if (z.length) e.dmgExtra = z; } }
    }
    for (const q in x) if (!x[q]) delete x[q]; if (Object.keys(x).length) e.tx = x; return e;
  }

  /* ---------- ничего не потерялось? ---------- */
  const END = /(?:ами|ями|ого|его|ому|ему|ыми|ими|ешь|ый|ий|ом|ем|ой|ей|ою|ею|ым|им|ых|их|ах|ях|ая|яя|ое|ее|ые|ие|ую|юю|ов|ев|а|я|ы|и|у|ю|о|е|ь|й)$/, st = w => { const l = w.toLowerCase().replace(/ё/g, 'е'); let r = l.replace(END, ''); if (r.length < 3) r = l; return r.slice(0, 5); };
  const words = t => (unmk(t).match(/[А-Яа-яЁёA-Za-z]{3,}/g) || []).map(st), nums = t => (unmk(t).replace(/[−–]/g, '-').match(/\d+(?:к\d+)?/g) || []);
  const STOP = new Set('бросок рукопашная рукопашной дальняя дальнобойная дальней атака атакой атаки оружием заклинанием природным попаданию попадание одна одно цель цели существо существа существом досягаемость дистанция дальность дальнобойность спасбросок спасброске провал провале неудача неудаче успех успехе успешный преуспеть должна должно должен должны совершить совершает пройти получая получает получит получить половину половина этого урона урон иначе противном случае становится станет будет оказывается падает состояние состояния высвобождения также дополнительно каждое каждый любое все всех этой области футовый футовом футовым конусе конусом линии линией при или она оно они него нее себя пределах если это размера меньше меньшего больше сбивается сбит сбита ног ничего нет эффекта эффектов других только ещё плюс находящееся находящиеся радиусом радиусе длиной шириной немедленно фут'.split(' ').map(st));
  const SAME = [...CND, ...DT].map(c => [new RegExp('^(?:' + c[1] + ')', 'i'), new RegExp(c[1], 'i')]);   // «Огненный урон» и «урона огнём» одно и то же
  const KEY = /(?<![а-яё])(?:пока|кроме|не|кажд[а-яё]*\s+ход[а-яё]*|до|минут[а-яё]*|час[а-яё]*|раунд[а-яё]*)(?![а-яё])/gi;
  function lost(a, b) {
    const W = new Set(words(b)), N = new Map(); for (const n of nums(b)) N.set(n, (N.get(n) || 0) + 1); const out = [];
    for (const w of new Set(words(a))) if (!STOP.has(w) && !W.has(w) && !SAME.some(c => c[0].test(w) && c[1].test(b))) out.push(w); for (const n of new Set(nums(a))) if (!N.has(n)) out.push(n);
    const k = t => (unmk(t).match(KEY) || []).length; if (k(b) < k(a)) out.push('условие'); return out;
  }

  /* ---------- название: перезарядка, число применений, цена ---------- */
  function head(name) {
    const e = {}; let n = unmk(name).replace(/[\u00a0\s]+/g, ' ').replace(/\*/g, '').trim().replace(/[.:]\s*$/, '');
    // одна пометка → поле; неизвестная остаётся в названии
    const one = x => {
      const y = x.toLowerCase().replace(/[–—−]/g, '-').trim(); let m;
      if ((m = y.match(/^(?:перезарядка|recharge)\s*(\d)(?:\s*-\s*6)?$/))) return e.recharge = +m[1]; if (/^(?:перезарядка|перезаряжается|recharge|восстанавливается).*(?:отдых|rest)|^\d+\s*\/\s*(?:короткий|продолжительный|длительный|долгий|короткий или (?:длительный|продолжительный|долгий))\s+отдых/.test(y)) return e.rechargeRest = 1;
      if ((m = y.match(/^(\d+)\s*(?:раза?\s*)?(?:\/|в\s|за\s|per\s)\s*(?:день|сутки|day)(?:\s*,?\s*(?:или\s+|or\s+)?(?:(\d+)\s*\/\s*(?:день|day)\s*(?:в\s+логове|in\s+lair)|в\s+логове\s+(\d+)\s*\/\s*день))?$/))) { if (m[2] || m[3]) e.perDayLair = +(m[2] || m[3]); return e.perDay = +m[1]; }
      if ((m = y.match(/^(?:стоит|costs)\s*(\d+)/))) return e.cost = +m[1]; if ((m = y.match(/^(\d)-й круг$/))) return e.lvl = +m[1]; if (y === 'заговор') { e.lvl = 0; return 1; } if (y === 'концентрация') return e.conc = true; if (/^(?:только\s+)?пока\s+(?:моб\s+)?ранен$|^(?:only\s+)?(?:while|when)\s+bloodied$/.test(y)) return e.when = 'bloodied'; if (/^(?:только\s+)?пока\s+не\s+ранен$/.test(y)) return e.when = 'healthy'; if (/^(?:только|only|в\s+облике|в\s+форме|пока)/.test(y)) return e.only = [e.only, x.trim()].filter(Boolean).join(', '); return 0;
    };
    n = n.replace(/\s*\(([^()]*)\)/g, (all, x) => { const L = x.split(/,\s*(?!\s*(?:или\s+|or\s+)?(?:в\s+логове|\d+\s*\/\s*(?:день|day)\s*(?:в\s+логове|in\s+lair)))/i).filter(s => !one(s)); return L.length ? ` (${L.join(', ').trim()})` : ''; });
    return { name: cap(n.trim()) || 'Без названия', e };
  }

  /* ---------- мультиатака: имена действий в любом падеже ---------- */
  const skel = s => s.toLowerCase().replace(/ё/g, 'е').split(/[\s-]+/).map(w => (w.replace(END, '') || w).replace(/[аеиоуыэюяьъй]/g, '')).join(' ');
  const noBr = s => s.replace(/\s*\([^)]*\)/g, '').trim();
  function multi(t, acts) {
    const src = unmk(t), out = []; if (/(?:^|[^а-яё])(?:либо|столько|сколько|если|может|из\s+них|то\s+есть|не\s+бол(?:ьше|ее)|кажд(?:ой|ым)\s+(?:голов|из))(?![а-яё]*\s*замен)/i.test(src)) return null; const W = [...src.matchAll(/[А-Яа-яЁёA-Za-z]+/g)].map(m => ({ w: m[0], i: m.index, k: skel(m[0]) })), used = new Set();
    for (const a of [...acts].sort((x, y) => y.name.length - x.name.length)) { const K = skel(a.name.replace(/\s*\([^)]*\)/g, '')).split(' '), n = K.length; for (let i = 0; i + n <= W.length; i++) { if ([...Array(n).keys()].some(j => used.has(i + j) || W[i + j].k !== K[j] || !K[j])) continue; if (n === 1 && W[i].w.length < 3) continue; out.push({ i, n, a }); for (let j = 0; j < n; j++) used.add(i + j); } }
    if (!out.length) return null; out.sort((x, y) => x.i - y.i); let prev = -1, first = 0; const rows = [];
    // «две атаки А или Б»: все действия соединены только союзом, иначе фраза сложная и остаётся словами
    const link = out.slice(1).map((o, i) => src.slice(W[out[i].i + out[i].n - 1].i + W[out[i].i + out[i].n - 1].w.length, W[o.i].i).replace(/[«»"\s]/g, '').toLowerCase()), or = /(?:^|[^а-яё])или(?![а-яё])/i.test(src); const cnts = new Set(W.map(w => WN[w.w.toLowerCase()]).filter(Boolean)), lk = link.map(x => cnts.size === 1 ? x.replace(/^(или|,)(?:одн[ау]|дв[еа]|три|четыре|пять|шесть)(?:атак[иу]?)?$/, '$1') : x); if (or && !(lk.includes('или') && lk.every(x => x === 'или' || x === ','))) return null;
    const any = or || (/сочетани|комбинаци/i.test(src) && out.length > 1);
    for (const o of out) { let n = 0; for (let i = o.i - 1; i > prev; i--) if (WN[W[i].w.toLowerCase()]) { n = WN[W[i].w.toLowerCase()]; break; } if (!first) for (let i = 0; i < o.i; i++) if (WN[W[i].w.toLowerCase()]) { first = WN[W[i].w.toLowerCase()]; break; } rows.push({ o, n }); prev = o.i + o.n - 1; }
    const total = first || 1; if (any) { const of = [...new Set(rows.map(r => noBr(r.o.a.name)))]; return of.length > 1 ? { multiAny: { n: total, of }, _w: W, _u: used } : { multi: [{ name: of[0], n: total }], _w: W, _u: used }; }
    const L = rows.map(r => ({ name: noBr(r.o.a.name), n: r.n || (rows.length === 1 ? total : 1), ...(r.o.a.atk ? {} : { use: true }) })), M = []; for (const x of L) { const y = M.find(z => z.name === x.name); y ? (y.n = Math.max(y.n, x.n)) : M.push(x); } return { multi: M, _w: W, _u: used };
  }
  const MSTOP = new Set('совершает совершить затем после этого потом она оно они него неё атаки атака атаку атак одну одна один раз раза две два три четыре пять шесть семь дважды трижды использует используя применяет своими своим свои своей помощью при этом любом порядке сочетании комбинации или и по с a the makes attacks attack with its one two three uses'.split(' ').map(st));
  function multiEntry(e, acts, c) {
    const t = unmk(e.t0 ?? e.raw ?? (typeof e.tx === 'string' ? e.tx : e.tx?.m) ?? ''); if (!t) return; const S = sents(t); let k = 1; while (k < S.length && /^(?:затем|после\s+этого|потом)(?![а-яё])/i.test(S[k])) k++;
    const q = multi(S.slice(0, k).join(' ') || t, acts.filter(a => a !== e)); delete e.raw; delete e.t0;
    if (!q) { e.tx = { m: t }; return; } const own = new Set([...String(c.short || '').split(/[\s-]+/), ...String(c.name || '').split(/[\s-]+/), 'существо', 'моб'].filter(Boolean).map(st)), rest = q._w.filter((w, i) => !q._u.has(i) && w.w.length > 2 && !MSTOP.has(st(w.w)) && !own.has(st(w.w)) && !WN[w.w.toLowerCase()]), more = S.slice(k).join(' ');
    if (q.multi) e.multi = q.multi; else e.multiAny = q.multiAny; if (rest.length) e.tx = { m: t }; else if (more) { e.tx = { a: more }; if (/замен/i.test(more)) e.multiOpt = true; } else delete e.tx;
  }

  /* ---------- заклинания: строки «3/день каждое: …», «1 уровень (4 ячейки): …» ---------- */
  const SPELLS = { find: null };   // MobParse.spells.find = имя → запись библиотеки или null
  function spellList(s) { return String(s || '').split(/,(?![^(]*\))|;/).map(x => x.replace(/[*.]/g, '').trim()).filter(Boolean).map(x => { let nt = ''; const n = x.replace(/\s*\(([^)]*)\)\s*$/, (_, y) => { nt = y; return ''; }).trim(), f = SPELLS.find?.(n), lv = nt.match(/^(\d)(?:-?(?:й|го))?\s*(?:круг|уров)/i); return { ...(f ? { id: f.id, en: f.en, name: f.name } : { name: cap(n), plain: true }), ...(lv ? { lvl: +lv[1] } : nt ? { note: nt } : {}) }; }); }
  const RF = /^(?:(неограниченно|по желанию|без ограничений|at will)|(\d+)\s*\/\s*(?:день|day)(?:\s+(?:каждое|each|для каждого))?|(?:заговоры|cantrips)(?:\s*\([^)]*\))?|(\d)(?:-?(?:й|го|ый))?\s*(?:уров[а-яё]*|круг[а-яё]*)(?:\s*\((\d+)\s*яч[а-яё]*\))?|(\d)(?:st|nd|rd|th)[- ]level(?:\s*\((\d+)\s*slots?\))?)\s*:\s*(.+)$/i;
  function castIn(t, c) {
    const L = t.replace(/\s+(?=(?:Неограниченно|По желанию|At will|Заговоры(?:\s*\([^)]*\))?|Cantrips(?:\s*\([^)]*\))?|\d+\s*\/\s*(?:день|day)(?:\s+(?:каждое|each))?|\d(?:-?й)?\s*(?:уровень|круг)(?:\s*\([^)]*\))?|\d(?:st|nd|rd|th)[- ]level\s*\([^)]*\))\s*:)/g, '\n').split('\n').map(x => x.trim()).filter(Boolean), rows = L.map(x => x.match(RF)); if (!rows.some(Boolean)) return null;
    const pre = L.filter((x, i) => !rows[i] && i < rows.findIndex(Boolean)).join(' '), post = L.filter((x, i) => !rows[i] && i > rows.findIndex(Boolean)).join(' '), k = { list: [] }, ab = pre.match(new RegExp(`(?:характеристик[а-яё]*[^.]*?|используя\\s+|using\\s+)(${ABW}|charisma|wisdom|intelligence)`, 'i')); k.ab = ab ? abOf(ab[1]) : ['int', 'wis', 'cha'].sort((a, b) => (c.mods?.[b] || 0) - (c.mods?.[a] || 0))[0];
    const dc = pre.match(/Сл[^\d]{0,40}(\d+)/), h = pre.match(/([+-]\d+)[^\d]{0,30}(?:к\s+(?:попаданию|броск)|to hit|атак)|атак[а-яё]*\s*([+-]\d+)/i); if (dc) k.dc = +dc[1]; if (h) k.hit = +(h[1] || h[2]); if (/не\s+(?:нуждаясь|требу)[^.]*материальн|без\s+материальн/i.test(pre)) k.no = 'материальных';
    for (const m of rows.filter(Boolean)) { const lv = m[3] || m[5], S = spellList(m[7]); if (lv) { (k.slots ||= {})[lv] = +(m[4] || m[6]) || 0; S.forEach(s => { s.n = 0; s.lv = +lv; }); } else S.forEach(s => { s.n = +m[2] || 0; }); k.list.push(...S); } return { cast: k, ...(post ? { tx: { a: post } } : {}) };
  }

  /* ---------- одна способность ---------- */
  const gen = e => (api.text || window.libMon?.text)(e);
  const strip = o => { if (typeof o === 'string') return unmk(o); if (Array.isArray(o)) return o.map(strip); if (o && typeof o === 'object') { const r = {}; for (const k in o) if (o[k] !== undefined) r[k] = strip(o[k]); return r; } return o; };
  function entry(name, text, kind = 'action', c = {}) {
    const h = head(name), t = tidy(tokens(text, c)), base = { name: h.name, kind, ...h.e }; if (!t) return { ...base, tx: '' };
    if (/мультиатак|multiattack/i.test(h.name)) return { ...base, t0: t };
    const k = /заклинани|колдовств|spellcasting/i.test(h.name) || /(?:неограниченно|по желанию|at will|\d\s*\/\s*(?:день|day)[^:\n]{0,20}):/i.test(t) ? castIn(t, c) : null; if (k) return strip({ ...base, ...k });
    let e = atkIn(t, c); if (!e) { const s = saveIn(t, c, false); if (s) { const x = s.x; for (const q in x) if (!x[q]) delete x[q]; e = { save: s.s, ...(Object.keys(x).length ? { tx: x } : {}), ...(s.raw ? { asis: true } : {}) }; } else e = quickSave(t); }
    if (e) { const { two, ...sv } = e.save || {}, asis = e.asis || two; if (e.save) e.save = sv; delete e.asis; const { qk } = e; delete e.qk; const r = strip({ ...base, ...e }), L = asis || qk ? [] : lost(t, gen(r)); if (!L.length && !asis) return r; return { ...r, tx: undefined, raw: flat(t), lost: L }; }
    return { ...base, tx: unmk(t) };
  }
  // текст как написан, но бросок атаки в общем виде, чтобы на нём работала кнопка
  const flat = t => unmk(t.replace(RA, (all, m, n) => `${MODE[/рукоп/i.test(m) ? (/даль/i.test(m) ? 'both' : 'melee') : 'ranged']} ${n.replace('-', '−')}`));
  // список способностей одного моба: мультиатака разбирается последней, когда известны имена действий
  function entries(L, c) {
    const E = L.map(x => entry(x.name, x.text, x.kind, c)), A = E.filter(e => e.kind !== 'trait'); for (const e of E) if (e.t0 != null) multiEntry(e, A.filter(a => a.t0 == null && !a.multi && !a.multiAny), c); for (const e of E) { if (e.tx === undefined) delete e.tx; if (!e.lost?.length) delete e.lost; } return E;
  }

  /* ---------- строки шапки ---------- */
  function speeds(t) {
    const s = {}, x = tidy(t).toLowerCase(), g = r => { const m = x.match(new RegExp('(?:' + r + ')[^\\d,;(]*(\\d+)')); return m ? +m[1] : 0; }, walk = x.match(/^(?:скорость\s*)?(?:ходьба\s*)?(\d+)/) || x.match(/(?:ходьб[а-яё]*|пешком|walk)\D*(\d+)/); s.walk = walk ? +walk[1] : 0;
    for (const [k, r] of [['fly', 'пол[её]т|лета[а-яё]*|fly'], ['swim', 'плава[а-яё]*|swim'], ['climb', 'лаза[а-яё]*|climb'], ['burrow', 'копа[а-яё]*|рыть[а-яё]*|burrow']]) { const n = g(r); if (n) s[k] = n; } if (s.fly && /пар(?:ит|ение|я)|hover/.test(x)) s.hover = true;
    const note = [...tidy(t).matchAll(/\(([^)]*)\)/g)].map(m => m[1]).filter(q => !/^(?:пар(?:ит|ение|я)|hover)$/i.test(q.trim())).join('; '); return { speed: s, note };
  }
  function senses(t) {
    const s = {}; let x = tidy(t); const g = (k, r) => { x = x.replace(new RegExp('(?:' + r + ')[^\\d,;]*(\\d+)\\s*(?:фт)?\\.?', 'i'), (_, n) => { s[k] = +n; return ''; }); };
    g('dark', 'т[её]мн[а-яё]*\\s+зрени[а-яё]*|darkvision'); g('blind', 'слеп[а-яё]*\\s+зрени[а-яё]*|blindsight'); g('tremor', 'чувств[а-яё]*\\s+вибраци[а-яё]*|вибраци[а-яё]*|tremorsense'); g('true', 'истинн[а-яё]*\\s+зрени[а-яё]*|truesight'); g('pp', 'пассивн[а-яё]*\\s+(?:внимательност|восприяти)[а-яё]*(?:\\s*\\([^)]*\\))?|passive perception');
    x = x.replace(/пассивн[а-яё]*\s+[а-яё]+[^\d,;]*\d+/gi, ''); return { senses: s, note: x.split(/[,;]/).map(q => q.trim()).filter(q => /[а-яёa-z]{3}/i.test(q)).join(', ') };
  }
  // «огонь, холод; дробящий, колющий и рубящий урон от немагических атак» → типы, состояния, остаток словами
  function defs(t) {
    const o = { dt: [], cn: [], nm: false, but: '', left: [] }; let x = tidy(t).replace(/^[—–-]$/, ''); if (!x) return o;
    x = x.replace(/[^,;]*(?:дробящ|колющ|рубящ|bludgeoning|piercing|slashing)[^;]*?(?:немагич|nonmagical|not made with)[^;]*/i, z => { o.nm = true; if (/серебр|silver/i.test(z)) o.but = 'silver'; else if (/адамант/i.test(z)) o.but = 'adamantine'; return ''; });
    for (const p of x.split(/[,;]|\s+и\s+|\s+and\s+/)) { const q = p.replace(/\s*(?:урон[а-яё]*|damage)\s*/i, ' ').replace(/\.$/, '').trim(); if (!q) continue; const d = dtOf(q), c = d ? '' : cndOf(q); if (d) o.dt.push(d); else if (c) o.cn.push(c); else o.left.push(q); } o.dt = [...new Set(o.dt)]; o.cn = [...new Set(o.cn)]; return o;
  }
  const ALG = [['любое мировоззрение', /люб|any/], ['без мировоззрения', /без|unaligned|нет/]];
  function align(t) { const s = String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/\s*\/.*$/, '').trim(); if (!s) return ''; for (const [n, r] of ALG) if (r.test(s)) return /зл|добр|хаот|закон|evil|good|chao|law/.test(s) && /люб|any/.test(s) ? s : n; const a = /закон|law/.test(s) ? 'законно' : /хаот|chao/.test(s) ? 'хаотично' : /нейтр|neutral/.test(s) ? 'нейтрально' : '', b = /добр|good/.test(s) ? 'добрый' : /зл|evil/.test(s) ? 'злой' : ''; return !a && !b ? s : b ? (a || 'нейтрально') + '-' + b : a === 'нейтрально' ? 'нейтральный' : a + '-нейтральный'; }
  // «Средний или Маленький гуманоид (эльф), хаотично-злой», «Средний рой Крошечных зверей»
  function meta(t) {
    const x = tidy(t), o = { size: [], tags: [] }, br = x.match(/\(([^)]*)\)/), noBr = x.replace(/\([^)]*\)/, ''), i = noBr.indexOf(','), left = i < 0 ? noBr : noBr.slice(0, i); if (i >= 0) o.align = align(noBr.slice(i + 1)); const sw = /(?:^|\s)(?:рой|swarm)(?=\s|$)/i.test(left), Z = [...left.matchAll(new RegExp(SZW, 'gi'))].map(m => szOf(m[0])).filter(Boolean);
    if (sw) { o.swarm = true; if (Z[1]) o.swarmOf = Z[1]; o.size = [Z[0] || 'M']; } else o.size = [...new Set(Z)]; o.type = tyOf(left.replace(new RegExp('^(?:' + SZW + ')', 'i'), '')); if (br) o.tags = br[1].split(',').map(s => s.trim()).filter(s => s && !(s.toLowerCase() === 'любой вида')); return o;
  }
  const hpOf = t => { const x = tidy(t), m = x.match(/(\d+)\s*(?:\(\s*(\d+к\d+(?:[+-]\d+)?)\s*\))?/), d = x.match(/^\s*(\d+к\d+(?:[+-]\d+)?)/); return d ? { avg: avg(d[1]), dice: d[1] } : m ? { avg: +m[1], ...(m[2] ? { dice: m[2] } : {}) } : null; };

  /* ---------- моб из файла Master's Grimoire ---------- */
  const GSZ = { tiny: 'T', small: 'S', medium: 'M', large: 'L', huge: 'H', gargantuan: 'G' }, GKIND = { traits: 'trait', actions: 'action', bonus: 'bonus', reactions: 'reaction', legendary: 'legendary', lair: 'lair' };
  const FULL = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
  const isGrim = d => !!d && typeof d === 'object' && !Array.isArray(d) && !!d.abilities && typeof d.abilities === 'object';
  function grimoire(d, folders = []) {
    const num = v => v === '' || v == null || isNaN(+v) ? null : +v, cr = CRS.includes(String(d.cr)) ? String(d.cr) : '1', pb = pbOf(cr), ab = {}, mods = {}; for (const a of ABS) { ab[a] = num(d.abilities[a]) ?? 10; mods[a] = mod(ab[a]); }
    const size = GSZ[d.size] || 'M', H = d.hp || {}, die = !H.die || H.die === 'auto' ? DIE[size] : +H.die || DIE[size], n = Math.max(0, num(H.count) || 0), bon = num(H.bonus) ?? n * mods.con, dice = n ? `${n}к${die}${bon ? (bon > 0 ? '+' : '-') + Math.abs(bon) : ''}` : '', man = String(H.manual || '').trim(), hp = (man && hpOf(man)) || (dice ? { avg: avg(dice), dice } : { avg: 1 });
    const c = { name: String(d.name || 'Без имени').trim(), short: String(d.shortName || '').trim(), mods, pb, leg: num(d.legendaryCount) ?? 3 }, left = [], T = meta(d.metaOverride ? d.metaOverride : `${{ T: 'Крошечный', S: 'Маленький', M: 'Средний', L: 'Большой', H: 'Огромный', G: 'Громадный' }[size]} ${d.type || 'гуманоид'}${d.alignment ? ', ' + d.alignment : ''}`);
    const m = { name: c.name, en: '', ed: d.edition === '2014' ? '2014' : '2024', size: T.size.length ? T.size : [size], type: T.type || 'Гуманоид', tags: T.tags, cr, xp: XP[cr] || 0, pb, ac: num(d.ac) ?? 10, init: num(d.init) ?? mods.dex, hp, ab, save: {}, sk: {}, traits: [], actions: [], token: {}, lang: undefined };
    delete m.lang; if (T.align) m.align = T.align; if (T.swarm) { m.swarm = true; m.swarmOf = T.swarmOf || 'T'; } if (!T.type && d.type) left.push('Тип: ' + d.type); if (d.acNote) m.gear = cap(String(d.acNote).trim());
    for (const a of ABS) m.save[a] = mods[a] + (d.saves?.[a] ? pb : 0); for (const k in d.skills || {}) if (SKA[k] && +d.skills[k]) m.sk[k] = mods[SKA[k]] + pb * (+d.skills[k] || 0);
    const sp = speeds(d.speed || '30 фт'); m.speed = sp.speed; if (sp.note) m.speedNote = sp.note; const sn = senses(d.senses || ''); m.senses = { ...sn.senses, pp: 10 + (m.sk.perception ?? mods.wis) }; if (sn.note) m.senseNote = sn.note; if (String(d.languages || '').trim()) m.langs = String(d.languages).trim();
    const V = defs(d.vuln), R = defs(d.res), I = defs(d.imm), C = defs(d.condImm); m.def = { res: R.dt, imm: I.dt, vul: V.dt, cimm: [...new Set([...C.cn, ...I.cn])] }; if (R.nm || I.nm) { m.def.nm = I.nm ? 'imm' : 'res'; const b = I.nm ? I.but : R.but; if (b) m.def.nmBut = b; } const dn = [['Сопротивление', R], ['Иммунитет', I], ['Уязвимость', V], ['Иммунитет к состояниям', C]].filter(x => x[1].left.length).map(x => `${x[0]}: ${x[1].left.join(', ')}`); if (dn.length) m.defNote = dn.join('; ');
    const L = []; for (const k in GKIND) for (const e of d.sections?.[k] || []) if (e && (String(e.name || '').trim() || String(e.text || '').trim())) L.push({ name: e.name || '', text: e.text || '', kind: GKIND[k] });
    const E = entries(L, c), S = grimSpells(d, c); if (S) { const at = d.spells.section || (d.edition === '2024' ? 'actions' : 'traits'), k = GKIND[at] || 'action'; S.kind = k; d.spells.pos === 'start' ? E.unshift(S) : E.push(S); }
    m.traits = E.filter(e => e.kind === 'trait'); m.actions = E.filter(e => e.kind !== 'trait'); if (m.actions.some(e => e.kind === 'legendary')) m.legendary = { n: c.leg, ...(d.edition === '2024' ? { lair: c.leg + 1 } : {}) };
    const plain = s => unmk(tidy(tokens(s, c))); if (String(d.legendaryIntro || '').trim()) left.push('Легендарные действия: ' + plain(d.legendaryIntro)); if (String(d.lairIntro || '').trim()) left.push('Логово: ' + plain(d.lairIntro)); for (const l of d.lore || []) { const t = [l.title, l.text].map(q => plain(q || '')).filter(Boolean).join('\n'); if (t) left.push(t); } if (left.length) m.note = left.join('\n\n');
    m.labels = [...new Set([...folders, ...(Array.isArray(d.tags) ? d.tags : String(d.tags || '').split(','))].map(s => String(s).trim()).filter(Boolean))]; if (!m.labels.length) delete m.labels;
    m.from = { app: 'grimoire', id: String(d.id || ''), at: +d.updated || 0 }; return m;
  }
  function grimSpells(d, c) {
    const s = d.spells; if (!s?.on) return null; const ab = ABS.includes(s.ab) ? s.ab : 'int', k = { ab, dc: 8 + c.pb + c.mods[ab], hit: c.pb + c.mods[ab], list: [] }; if (s.kind !== 'slots') k.no = 'материальных';
    if (s.kind === 'slots') { for (const r of [...(s.slotRows || [])].sort((a, b) => a.lvl - b.lvl)) { const L = spellList(r.spells); if (!L.length) continue; const lv = +r.lvl || 0; if (lv) { const n = r.slots !== '' && r.slots != null ? +r.slots : (FULL[Math.max(1, Math.min(20, +s.level || 1))] || [])[lv - 1] || 0; (k.slots ||= {})[lv] = n; } L.forEach(x => { x.n = 0; if (lv) x.lv = lv; }); k.list.push(...L); } k.slots ||= {}; }
    else for (const r of s.freqRows || []) { const n = +(String(r.freq || '').match(/^(\d+)/)?.[1] || 0), L = spellList(r.spells); L.forEach(x => { x.n = n; if (n && !/кажд/i.test(r.freq)) x.note = [x.note, /отдых/i.test(r.freq) ? 'после отдыха' : ''].filter(Boolean).join(', ') || undefined; if (!x.note) delete x.note; }); k.list.push(...L); }
    if (!k.list.length) return null; return { name: s.name || (s.kind === 'innate' ? 'Врождённое колдовство' : 'Использование заклинаний'), kind: 'action', cast: k, ...(String(s.note || '').trim() ? { tx: { a: unmk(tidy(tokens(s.note, c))) } } : {}) };
  }

  /* ---------- моб из вставленного текста статблока ---------- */
  const SEC = [['trait', /^(?:особенности|умения|способности|черты|traits)$/i], ['action', /^(?:действия|actions)$/i], ['bonus', /^(?:бонусные действия|bonus actions)$/i], ['reaction', /^(?:реакции|reactions)$/i], ['legendary', /^(?:легендарные действия|legendary actions)$/i], ['lair', /^(?:действия\s+(?:в\s+)?логов[аео]|lair actions)$/i], ['lore', /^(?:описание|мест[оа]\s+обитания|логово(?:\s+.{2,40})?|региональные\s+эффекты|эффекты\s+(?:логова|местности)|комментарии|lair|regional effects|description)$/i]];
  const secOf = l => SEC.find(x => x[1].test(l.replace(/[.:]\s*$/, '').trim()))?.[0] || '';
  const HD = { hab: '(?:местность|среда)\\s+обитания|сокровища|источник|habitat|treasure|source', ac: 'класс\\s+(?:доспеха|защиты|брони)|кд|кз|ac|armor\\s+class', init: 'инициатива|initiative', hp: 'хиты|пункты\\s+здоровья|пз|хп|hp|hit\\s+points', speed: 'скорость|speed', save: 'спасброски|saving\\s+throws?|saves', sk: 'навыки|skills', vul: 'уязвимост[ьи](?:\\s+ко?(?:\\s+урону)?)?|(?:damage\\s+)?vulnerabilit(?:y|ies)', res: 'сопротивлени[ея](?:\\s+(?:ко?\\s+)?урон[ау]|\\s+ко?)?|(?:damage\\s+)?resistances?', cimm: 'иммунитет[ы]?\\s+к\\s+состояни(?:ю|ям)|condition\\s+immunit(?:y|ies)', imm: 'иммунитет[ы]?(?:\\s+ко?(?:\\s+урону)?)?|(?:damage\\s+)?immunit(?:y|ies)', gear: 'снаряжение|gear', senses: 'чувства|senses', langs: 'языки|язык|languages', cr: 'опасность|уровень\\s+опасности|показатель\\s+опасности|по|уо|cr|challenge(?:\\s+rating)?', pb: 'бонус\\s+мастерства|бонус\\s+владения|мастерство|бм|proficiency\\s+bonus|pb' };
  const RH = Object.entries(HD).map(([k, r]) => [k, new RegExp(`^(?:${r})(?![а-яёa-z])\\s*[:.]?\\s*(.*)$`, 'i')]);
  const NOTNAME = /^(?:цель|если|кажд|существ|при\s|провал|успех|попадание|промах|пока|когда|затем|она|он|оно|они|за\s|в\s+(?:начале|конце|пределах)|после|до\s|на\s|это|эта|этот|рукопашн[а-яё]*\s+(?:или\s+дальн[а-яё]*\s+)?атак|дальн[а-яё]*\s+(?:или\s+рукопашн[а-яё]*\s+)?атак|бросок\s|спасбросок|триггер|условие|реакция|эффект(?:\s|$)|melee|ranged|trigger|response|failure|success|[а-я]+\s+saving|(?:strength|dexterity|constitution|intelligence|wisdom|charisma)\s+saving|hit|if|the|each|on\s+a|while|when|until)/i;
  // строки → способности; строка без названия продолжает предыдущую
  const RSOLO = /^([А-ЯЁA-Z0-9«][^.!?:]{1,60}?(?:\s*\([^)]*\))?)\.$/, soloOf = l => { const m = l.match(RSOLO); return m && !NOTNAME.test(m[1]) && m[1].replace(/\([^)]*\)/g, '').trim().split(/\s+/).length <= 6 ? m[1].trim() : ''; };
  function split(lines0, kind0 = 'action') {
    const lines = [], raw = lines0.map(l => l.trim()), RI = /^[А-ЯЁA-Z0-9«][^.!?:]{0,80}[.:]\s+\S/, nameAt = i => (!i || raw[i - 1] === GAP || !raw[i - 1] || secOf(raw[i - 1])) && soloOf(raw[i]), solo = raw.filter((l, i) => nameAt(i)).length > raw.filter(l => RI.test(l) && !NOTNAME.test(l)).length;
    // сайты, где название стоит отдельной строкой: склеиваем его с описанием
    for (let i = 0; i < raw.length; i++) { const n = solo && nameAt(i); if (!n) { lines.push(raw[i]); continue; } let j = i + 1; while (raw[j] === GAP || raw[j] === '') j++; if (j < raw.length && !secOf(raw[j]) && (j === i + 1 || !soloOf(raw[j]))) { lines.push(`${n}. ${raw[j]}`); i = j; } else lines.push(raw[i]); }
    const out = []; let kind = kind0, cur = null, gap = false; out.lore = []; for (const l0 of lines) {
      const l = l0.trim(); if (!l || l === GAP) { gap = true; continue; } const s = secOf(l), was = gap; gap = false; if (s) { kind = s; cur = null; if (/^комментарии$/i.test(l)) break; continue; } if (kind === 'lore') { out.lore.push(l); continue; }
      if (was && cur && /^[А-ЯЁA-Z][^.:;!?•]{2,60}$/.test(l) || /^[^а-яёa-z]{8,}$/.test(l) && /[А-ЯЁA-Z]{4}/.test(l)) { kind = 'lore'; out.lore.push(l); continue; }   // заголовок без точки после пустой строки: дальше рассказ о существе
      const m = l.match(/^((?:[А-ЯЁA-Z0-9«][^.!?:]{0,80}?)(?:\s*\([^)]*\))?)\s*[.:]\s+(\S.*)$/), nm = m && m[1].trim(), good = nm && !NOTNAME.test(nm) && nm.replace(/\([^)]*\)/g, '').trim().split(/\s+/).length <= 7 && !RF.test(l) && !/\d\s*фт/.test(nm);
      if (good && !(kind === 'lair' && cur?.lair)) { cur = { name: nm, text: m[2], kind }; out.push(cur); } else if (kind === 'lair' && !cur) out.push(cur = { name: 'В логове', text: l, kind, lair: true }); else if (cur) cur.text += '\n' + l; else if (kind === 'legendary') out.push({ intro: true, name: '', text: l, kind }); else if (kind === 'trait') out.lore.push(l); else out.push(cur = { name: '', text: l, kind });
    } return out;
  }
  const GAP = '\u0001', GLUE = /^(класс доспеха|класс защиты|хиты|скорость|инициатива|навыки|спасброски|чувства|языки|уровень опасности|опасность|бонус мастерства|снаряжение|(?:сопротивлени[ея]|иммунитет[ы]?|уязвимост[ьи]) к (?:урону|состояни(?:ю|ям)))(?=[^\s.,:;а-яё]|[а-яё]{4})/i;
  const LAB = new RegExp(GLUE.source.replace(/\(\?=\[\^.*$/, '$'), 'i'), glue = l => { const m = l.match(/^([А-ЯЁ][а-яё]+(?:\s[а-яё]+){0,3})(?=[А-ЯЁA-Z\d+−-])/); return m && LAB.test(m[1]) ? m[1] + ' ' + l.slice(m[0].length) : l.replace(GLUE, '$1 '); };
  function statblock(text) {
    // вопросительный знак после слова на сайтах остаётся от всплывающей подсказки
    const L = String(text || '').replace(/\r/g, '').replace(/[\u00a0\u2009]/g, ' ').replace(/([а-яёa-z»])\?(?=[ \t]+[а-яёa-z\d(«])/g, '$1').replace(/\n[ \t]*\n\s*/g, `\n${GAP}\n`).split('\n').map(s => s.replace(/\*\*|__/g, '').replace(/^#+\s*/, '').trim()).filter(Boolean).map(glue), F = {}, body = []; while (L[0] === GAP) L.shift(); if (!L.length) return null;
    let name = '', enName = '', T = null, i = 0; const isMeta = l => new RegExp(`^(?:${SZW})(?![а-яёa-z])`, 'i').test(l) && !!tyOf(l) && l.length < 160; let mi = L.findIndex((l, j) => j > 0 && j < 8 && isMeta(l)); if (mi < 0 && isMeta(L[0])) mi = 0;
    if (mi > 0) { name = L[0]; if (mi > 1 && /^[A-Za-z' -]+$/.test(L[1])) enName = L[1]; } else if (mi < 0 && !RH.some(([, r]) => r.test(L[0])) && !secOf(L[0]) && L[0].length < 60 && !/[.:]\s/.test(L[0])) name = L[0]; if (mi >= 0) { T = meta(L[mi].replace(/\?/g, '')); i = mi + 1; } else if (name) i = 1;
    const br = name.match(/\s*\[([^\]]+)\].*$/); if (br) { enName = br[1]; name = name.slice(0, br.index); } else { const sl = name.match(/^(.*[а-яё])\s*(?:\/|\()\s*([A-Za-z' -]+)\)?$/i); if (sl) { name = sl[1]; enName = sl[2]; } }
    // характеристики: ряд подписей и ряд чисел, пары «СИЛ 8 (-1)», таблица 2024 со спасбросками
    const J = L.slice(i).join('\n').replace(/[−–](?=\d)/g, '-'), AL = [...J.matchAll(/(?<![а-яёa-z])(сила?|ловкость|лов|телосложение|тел|интеллект|инт|мудрость|муд|мдр|харизма|хар|str|dex|con|int|wis|cha)(?![а-яёa-z])\.?/gi)], ab = {}, sv = {}; let abEnd = -1, abAt = -1;
    for (let q = 0; q + 5 < AL.length; q++) { const six = AL.slice(q, q + 6); if (six.map(x => abOf(x[1])).join() !== ABS.join()) continue; const row = six.slice(1).every((x, j) => !/\d/.test(J.slice(six[j].index + six[j][0].length, x.index))); if (row) { const z = J.slice(six[5].index + six[5][0].length), N = [...z.matchAll(/(\d+)\s*(?:\(\s*([+-]?\d+)\s*\))?/g)].slice(0, 6); if (N.length < 6) continue; ABS.forEach((a, j) => ab[a] = +N[j][1]); abAt = six[0].index; abEnd = six[5].index + six[5][0].length + N[5].index + N[5][0].length; break; }
      let ok = true; six.forEach((x, j) => { const z = J.slice(x.index + x[0].length, j < 5 ? six[j + 1].index : x.index + x[0].length + 40), n = z.match(/^[\s:]*(\d+)(?:\s*\(?\s*([+-]\d+)\s*\)?)?(?:\s*\(?\s*([+-]\d+)\s*\)?)?/); if (!n) { ok = false; return; } ab[ABS[j]] = +n[1]; if (n[3]) sv[ABS[j]] = +n[3]; if (j === 5) abEnd = x.index + x[0].length + n[0].length; }); if (ok) { abAt = six[0].index; break; } }
    const rest = abAt >= 0 ? J.slice(0, abAt) + '\n' + J.slice(abEnd) : J; let started = false, last = '';
    for (const l of rest.split('\n').map(x => x.trim()).filter(Boolean)) {
      if (l === GAP) { if (started) body.push(l); continue; } if (!started && secOf(l)) started = true; if (started) { body.push(l); continue; }
      const parts = l.split(/\s+(?=(?:инициатива|initiative)\s*[+-]?\d)/i); let got = false; for (const p of parts) { const h = RH.find(([k, r]) => r.test(p) && F[k] == null); if (h && !(h[0] === 'cr' && !/^\D{0,24}(?:\d|½|¼|⅛)/.test(p))) { F[h[0]] = p.match(h[1])[1].trim(); last = h[0]; got = true; } }
      if (got) continue; if (/^(?:(?:мод|спас|бросок|mod|save)\.?\s*)+$/i.test(l)) continue; if (/^[+-]?\d+$/.test(l)) { if (last && !F[last]) F[last] = l; continue; } if (last && !F[last]) { F[last] = l; continue; } if (/^\S.{0,80}?[.:]\s+\S/.test(l) || F.cr != null) { started = true; body.push(l); } else if (last) F[last] += ' ' + l;
    }
    for (const k in F) F[k] = F[k].replace(/\?/g, ''); const crm = String(F.cr || '').replace('½', '1/2').replace('¼', '1/4').replace('⅛', '1/8').match(/\d+(?:\/\d+)?/), cr = crm && CRS.includes(crm[0]) ? crm[0] : '1', pb = +(String(F.pb || '').match(/\d+/) || String(F.cr || '').match(/(?:БМ|БВ|PB)\s*\+?(\d+)/i)?.slice(1) || [pbOf(cr)])[0] || pbOf(cr), xp = +(String(F.cr || '').replace(/[\s,.](?=\d{3})/g, '').match(/(?:опыт[а-яё]*|xp)\s*:?\s*(\d+)|(\d+)\s*(?:опыт|xp)/i)?.slice(1).find(Boolean) || XP[cr]);
    const xl = +(String(F.cr || '').replace(/[\s,.](?=\d{3})/g, '').match(/(?:или|or)\s+(\d+)\s*(?:опыт[а-яё]*\s+|xp\s+)?(?:в\s+логове|in\s+lair)/i)?.[1] || 0);
    for (const a of ABS) ab[a] ??= 10; const mods = Object.fromEntries(ABS.map(a => [a, mod(ab[a])])), size = T?.size?.length ? T.size : ['M'], hp = hpOf(F.hp || '') || { avg: 1 }, c = { name: cap(name.trim()), mods, pb, leg: 3 };
    const m = { name: c.name || 'Без имени', en: enName.trim(), ed: '2024', size, type: T?.type || 'Гуманоид', tags: T?.tags || [], cr, xp, pb, ac: +(String(F.ac || '').match(/\d+/)?.[0] || 10), init: +(String(F.init || '').match(/[+-]?\d+/)?.[0] ?? mods.dex), hp, ab, save: {}, sk: {}, traits: [], actions: [], token: {} }; if (T?.align) m.align = T.align; if (T?.swarm) { m.swarm = true; m.swarmOf = T.swarmOf || 'T'; }
    if (xl) m.xpLair = xl; const an = String(F.ac || '').match(/\(([^)]*)\)/); if (F.gear || an) m.gear = cap(F.gear || an[1]); for (const a of ABS) m.save[a] = sv[a] ?? mods[a]; for (const x of String(F.save || '').matchAll(/([А-Яа-яёA-Za-z]+)\.?\s*([+-]\d+)/g)) { const a = abOf(x[1]); if (a) m.save[a] = +x[2]; } for (const x of String(F.sk || '').matchAll(/([А-Яа-яёA-Za-z][А-Яа-яёA-Za-z ]*?)\s*([+-]\d+)/g)) { const k = skOf(x[1]); if (k) m.sk[k] = +x[2]; }
    const sp = speeds(F.speed || '30 фт'); m.speed = sp.speed; if (sp.note) m.speedNote = sp.note; const sn = senses(F.senses || ''); m.senses = { ...sn.senses, pp: sn.senses.pp ?? 10 + (m.sk.perception ?? mods.wis) }; if (sn.note) m.senseNote = sn.note; const lg = String(F.langs || '').replace(/^[—–-]$/, '').trim(); if (lg) m.langs = lg;
    const V = defs(F.vul), R = defs(F.res), I = defs(F.imm), C = defs(F.cimm); m.def = { res: R.dt, imm: I.dt, vul: V.dt, cimm: [...new Set([...C.cn, ...I.cn])] }; if (R.nm || I.nm) { m.def.nm = I.nm ? 'imm' : 'res'; const b = I.nm ? I.but : R.but; if (b) m.def.nmBut = b; } const dn = [['Сопротивление', R], ['Иммунитет', I], ['Уязвимость', V], ['Иммунитет к состояниям', C]].filter(x => x[1].left.length).map(x => `${x[0]}: ${x[1].left.join(', ')}`); if (dn.length) m.defNote = dn.join('; ');
    const S = split(body, 'trait'), E = entries(S.filter(x => !x.intro), c); m.traits = E.filter(e => e.kind === 'trait'); m.actions = E.filter(e => e.kind !== 'trait'); if (m.actions.some(e => e.kind === 'legendary')) { const n = S.filter(x => x.intro && x.kind === 'legendary').map(x => x.text).join(' '), k = n.match(/(\d)\s*(?:использовани[а-яё]*\s+)?(?:легендарн|legendary)/i) || n.match(/(?:действий|совершить|uses|take)\D{0,30}(\d)/i), z = n.match(/(\d)\s*(?:использовани[а-яё]*\s+)?(?:в\s+(?:его\s+|её\s+|сво[её][мй]\s+)?логове|in\s+(?:its\s+)?lair)/i); m.legendary = { n: k ? +k[1] : 3, ...(z ? { lair: +z[1] } : {}) }; }
    const lore = S.lore.join('\n').trim(); if (lore) m.note = lore;
    if (/оружием:|weapon attack:/i.test(text)) m.ed = '2014'; m.found = { head: Object.keys(F).length + (abAt >= 0 ? 6 : 0), body: E.length }; return m;
  }

  /* ---------- файл PNG: данные лежат в текстовом куске monster-forge ---------- */
  function png(buf) {
    const u = new Uint8Array(buf), dv = new DataView(buf); if (u.length < 16 || dv.getUint32(0) !== 0x89504E47) return null;
    for (let i = 8; i + 12 <= u.length;) { const n = dv.getUint32(i), t = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]); if (t === 'tEXt') { const z = u.indexOf(0, i + 8); if (z > 0 && z < i + 8 + n) { const k = new TextDecoder('latin1').decode(u.subarray(i + 8, z)); if (k === 'monster-forge') { const s = atob(new TextDecoder('latin1').decode(u.subarray(z + 1, i + 8 + n))), b = Uint8Array.from(s, q => q.charCodeAt(0)); return JSON.parse(new TextDecoder().decode(b)); } } } if (t === 'IEND') break; i += 12 + n; } return null;
  }

  const api = { text: null, spells: SPELLS, ABS, AB, SKA, CRS, XP, DIE, pbOf, mod, avg, crv, abOf, dtOf, cndOf, skOf, tidy, tokens, unmk, entry, entries, multi, conds, areaOf, dmgAt, takeDmg, scanDmg, lost, head, split, statblock, grimoire, isGrim, png, speeds, senses, defs, align, meta, hpOf, spellList, DT: DT.map(x => x[0]), CND: CND.map(x => x[0]) };
  return api;
})();
