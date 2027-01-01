/* Разбор статблоков SRD 5.2.1 (CC-BY-4.0) в числа для авторасчёта боя.
   node tools/library/srd-mon.js <mon-raw.txt> <out.json> [todo.txt]
   mon-raw.txt: pdftotext -raw -enc UTF-8 -f 258 -l 364 SRD_CC_v5.2.1.pdf mon-raw.txt
   Поле txt (английский текст) нужно только для проверки и русских описаний, в приложение оно не идёт.
   todo.txt: какие особенности нужно описать по-русски; остальное собирается из чисел. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const [, , IN, OUT, TODO] = process.argv;
const SIZES = { Tiny: 'T', Small: 'S', Medium: 'M', Large: 'L', Huge: 'H', Gargantuan: 'G' };
const SZ = Object.keys(SIZES).join('|');
const DMG = { Acid: 'кислота', Cold: 'холод', Fire: 'огонь', Lightning: 'электричество', Thunder: 'звук', Poison: 'яд', Necrotic: 'некротический', Radiant: 'излучение', Psychic: 'психический', Force: 'силовое поле', Piercing: 'колющий', Slashing: 'рубящий', Bludgeoning: 'дробящий' };
const COND = { Blinded: 'Ослеплён', Charmed: 'Очарован', Deafened: 'Оглох', Frightened: 'Испуган', Grappled: 'Схвачен', Incapacitated: 'Недееспособен', Invisible: 'Невидим', Paralyzed: 'Парализован', Petrified: 'Окаменел', Poisoned: 'Отравлен', Prone: 'Сбит с ног', Restrained: 'Опутан', Stunned: 'Ошеломлён', Unconscious: 'Без сознания', Exhaustion: 'Истощение' };
const SKILL = { Athletics: 'athletics', Acrobatics: 'acrobatics', 'Sleight of Hand': 'sleight', Stealth: 'stealth', Investigation: 'investigation', History: 'history', Arcana: 'arcana', Nature: 'nature', Religion: 'religion', Perception: 'perception', Survival: 'survival', Medicine: 'medicine', Insight: 'insight', 'Animal Handling': 'animal', Performance: 'performance', Intimidation: 'intimidation', Deception: 'deception', Persuasion: 'persuasion' };
const ABIL = { Strength: 'str', Dexterity: 'dex', Constitution: 'con', Intelligence: 'int', Wisdom: 'wis', Charisma: 'cha' };
const XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
const SECT = { Traits: 'trait', Actions: 'action', 'Bonus Actions': 'bonus', Reactions: 'reaction', 'Legendary Actions': 'legendary' };
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, NW = Object.keys(NUM).join('|');
const KEYS = /^(Skills|Vulnerabilities|Resistances|Immunities|Gear|Senses|Languages|CR)\s/;
const SMALL = /^(of|the|and|with|in|or|to|a|an|from|by|for|at|on|into)$/;
const DT = Object.keys(DMG).join('|'), CT = Object.keys(COND).join('|'), AT = Object.keys(ABIL).join('|');

const w = {}; w.window = w;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../data/lib24.js'), 'utf8'), vm.createContext(w));
const lowEn = s => s.toLowerCase().replace(/\u2019/g, "'").trim();
const SPELLS = new Map(w.LIB24.spells.map(s => [lowEn(s.en), s.id]));
const spellId = en => SPELLS.get(lowEn(en)) || [...SPELLS].find(([k]) => k.endsWith("'s " + lowEn(en)))?.[1];

const warn = [], dropped = new Set(), odd = [];
const int = s => parseInt(String(s).replace(/,/g, ''), 10);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = s => s.replace(/\u00ad/g, '').replace(/(^|[\s(])[\u2212\u2013](?=\s?\d)/g, '$1-').replace(/\u2212/g, '-');
const title = s => s.split(/\s+/).every(x => /^[("]?[A-Z]/.test(x) || SMALL.test(x));
const avgOf = d => { const m = /^(\d+)d(\d+)(?: ?([+-]) ?(\d+))?$/.exec(d); return m ? Math.floor(m[1] * (+m[2] + 1) / 2) + (m[3] ? (m[3] === '-' ? -1 : 1) * m[4] : 0) : NaN; };
const ruDice = d => d.replace(/\s+/g, '').replace('d', 'к');
const slug = s => lowEn(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// перенос слова склеивается, дефис в «5-foot-wide» остаётся
const glue = (a, b) => !a ? b : /[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? (/(foot|feet|long|high|radius)-$/.test(a) ? a + b : a.slice(0, -1) + b) : /\/$/.test(a) ? a + b : a + ' ' + b;

const L = norm(fs.readFileSync(IN, 'utf8')).split(/\r?\n|\f/).map(s => s.trim())
  .filter(s => s && !/^(\d+\s+)?System Reference Document 5\.2\.1(\s+\d+)?$/.test(s) && !/^\d{3}$/.test(s));

const heads = [];
L.forEach((s, i) => {
  if (!/^AC \d+/.test(s)) return;
  for (let k = 1; k <= 4; k++) if (new RegExp(`^(${SZ})\\b`).test(L[i - k] || '')) return heads.push({ ac: i, ty: i - k, nm: i - k - 1 });
  warn.push(`строка ${i}: не найден тип существа`);
});

// начало записи: «Название (пометка). Текст». Строка посреди фразы («…to cast / Fear. The dragon…») началом не считается
function start(s, prev, e, who) {
  const m = /^([A-Z][^.:]{0,60}?)(?: \(([^)]*)\))?\.(?:\s|$)/.exec(s);
  if (!m || !title(m[1]) || /^level \d/.test(m[2] || '')) return null;
  const list = e && /^Spellcasting/.test(e.name) && /(At Will|\/Day)/.test(e.txt) && !/,$/.test(prev);
  if (prev && !SECT[prev] && !/[.!?:)\u201d]$/.test(prev) && !list) { odd.push(`${who}: …${prev.slice(-22)} / ${s.slice(0, 26)}`); return null; }
  return { name: m[1], note: m[2] || '', len: m[0].length };
}
function damage(s, W) {
  const main = [], extra = [], re = new RegExp(`(\\d+)(?: \\((\\d+d\\d+(?: ?[+-] ?\\d+)?)\\))? (${DT})((?:,? (?:or )?(?:${DT}))*) damage`, 'g');
  // «—or 12 … damage if …—plus 4 …»: вариант в тире условный, а то, что после «plus», входит в удар
  const alt = []; s = s.replace(/\u2014or ([^\u2014]*)\u2014/, (_, a) => { alt.push(a); return ' '; }).trim();
  let m, last = -1;
  while ((m = re.exec(s))) {
    const d = { avg: +m[1], type: DMG[m[3]] };
    if (m[2]) { d.dice = ruDice(m[2]); if (avgOf(m[2]) !== d.avg) W(`урон ${m[0]}: по костям выходит ${avgOf(m[2])}`); }
    if (m[4]) d.or = m[4].match(new RegExp(DT, 'g')).map(x => DMG[x]);
    const on = last < 0 ? !m.index : /^\s*plus\s*$/.test(s.slice(last, m.index));   // сразу действует только урон, с которого начинается фраза
    (on ? main : extra).push(d); last = on ? re.lastIndex : Infinity;
  }
  if (alt.length) extra.push(...damage(alt[0], W).main);
  return { main, extra };
}
// состояния: now действуют сразу, iff только при условии (разбег, 0 хитов, преимущество), max = предельный размер цели
function condOf(s) {
  const now = new Set(), iff = new Set(); let max = '', was = false;
  for (const q of s.split(/(?<=\.)\s+/)) {
    const c = [...q.matchAll(new RegExp(`(${CT})(?: and (${CT}))? conditions?`, 'g'))].flatMap(x => [x[1], x[2]]).filter(Boolean).map(x => COND[x]);
    const hard = /moved \d+\+ feet|to 0 Hit Points|had Advantage|Hit Points or fewer/.test(q) || (/^While /.test(q) && was); was = hard; if (!c.length) continue;
    c.forEach(x => (hard ? iff : now).add(x));
    const z = new RegExp(`(${SZ}) or smaller`).exec(q); if (z && !hard) max = SIZES[z[1]];
  }
  return { now: [...now], iff: [...iff].filter(x => !now.has(x)), max };
}
const putCond = (o, c) => { if (c.now.length) o.cond = c.now; if (c.iff.length) o.condIf = c.iff; if (c.max) o.condMax = c.max; };
function mech(e, W) {
  const t = e.txt; let r;
  if ((r = /Recharge (\d)/.exec(e.note))) e.recharge = +r[1];
  if (/Recharge after/.test(e.note)) e.rechargeRest = true;
  if ((r = /(\d+)\/Day(?:, or (\d+)\/Day in Lair)?/.exec(e.note))) { e.perDay = +r[1]; if (r[2]) e.perDayLair = +r[2]; }
  const sv = new RegExp(`(${AT}) Saving Throw: DC (\\d+)(?:,? (.*?))?(?:\\. |: |$)`).exec(t);
  if ((r = /(Melee or Ranged|Melee|Ranged) Attack Roll: ([+-]\d+)/.exec(t))) {
    const h = t.indexOf('Hit:', r.index), head = t.slice(r.index, h < 0 ? undefined : h);
    const re = /reach (\d+) (?:ft|feet)/.exec(head), rg = /range (\d+)(?:\/(\d+))? (?:ft|feet)/.exec(head);
    e.atk = { mode: { Melee: 'melee', Ranged: 'ranged', 'Melee or Ranged': 'both' }[r[1]], hit: +r[2] };
    if (re) e.atk.reach = +re[1]; if (rg) e.atk.range = [+rg[1], +(rg[2] || rg[1])];
    if (!re && !rg) W(`${e.name}: нет досягаемости и дальности`);
    const seg = h < 0 ? '' : t.slice(h, sv && sv.index > h ? sv.index : undefined).split(/\bMiss:/)[0], d = damage(seg.replace(/^Hit:/, ''), W), c = condOf(seg);
    if (d.main.length) e.dmg = d.main; if (d.extra.length) e.dmgExtra = d.extra; putCond(e, c);
    if ((r = /escape DC (\d+)/.exec(seg))) e.escape = +r[1];
  }
  if (sv) {
    const rest = t.slice(sv.index), parts = rest.split(/((?:First |Second |Subsequent )?Failures?(?: by \d or More| or Success)?:|\bSuccess:)/);
    const fi = parts.findIndex(x => /^(First )?Failure:$/.test(x)), f = fi < 0 ? '' : parts[fi + 1], d = damage(f, W), c = condOf(f);
    const next = condOf(parts.filter((x, k) => /^(Second|Subsequent) |by \d or More/.test(parts[k - 1] || '')).join(' ')).now.filter(x => !c.now.includes(x));
    e.save = { ab: ABIL[sv[1]], dc: +sv[2], half: /Success: Half damage/i.test(rest) };
    if (d.main.length) e.save.dmg = d.main; if (d.extra.length) e.save.dmgExtra = d.extra; putCond(e.save, c); if (next.length) e.save.condNext = next;
    if ((r = /escape DC (\d+)/.exec(f))) e.save.escape = +r[1];
    const a = /(\d+)-foot(?:-(?:long|radius|high|wide))?(?:, (\d+)-foot-(wide|high))? (Cone|Line|Emanation|Cube|Sphere|Cylinder)/.exec(t);
    if (a) { e.save.area = { shape: a[4].toLowerCase(), size: +a[1] }; if (a[2]) e.save.area[a[3] === 'wide' ? 'width' : 'height'] = +a[2]; }
  } else if (/Saving Throw: DC/.test(t)) W(`${e.name}: спасбросок не разобран`);
}
// мультиатака: multi, если состав однозначен; multiAny, если моб сам выбирает из двух атак; multiOpt, если часть можно заменить
function multiOf(m, e) {
  const N = [...new Set(m.entries.map(x => x.name))].filter(x => x !== 'Multiattack').sort((a, b) => b.length - a.length).map(reEsc).join('|'); if (!N) return;
  const first = e.txt.split(/\.\s/)[0].replace(/\.$/, ''), q = s => new RegExp(s).exec(first); let r;
  if ((r = q(`makes (${NW}) attacks, using (${N}) (?:or|and) (${N}) in any combination$`)) || (r = q(`makes (${NW}) (${N}) or (${N}) attacks?$`))) e.multiAny = { n: NUM[r[1]], of: [r[2], r[3]] };
  else {
    const out = []; for (const p of ((/ makes (.*)$/.exec(first) || [])[1] || '').split(new RegExp(`,? and (?=(?:${NW}|uses|can use) )|, (?=(?:${NW}) )`))) {
      if ((r = new RegExp(`^(${NW}) (${N}) attacks?$`).exec(p))) out.push({ name: r[2], n: NUM[r[1]] });
      else if ((r = new RegExp(`^uses (${N})$`).exec(p))) out.push({ name: r[1], n: 1 }); else return;
    }
    e.multi = out;
  }
  if (/can replace/.test(e.txt)) e.multiOpt = true;
}
function castOf(e, W) {
  const t = e.txt, r = new RegExp(`using (${AT}) as the spellcasting ability`).exec(t), c = { ab: r ? ABIL[r[1]] : '' };
  const dc = /spell save DC (\d+)/.exec(t), hit = /([+-]\d+) to hit with spell attacks/.exec(t); if (dc) c.dc = +dc[1]; if (hit) c.hit = +hit[1];
  const no = /requiring no (.+?) components/.exec(t); if (no) c.no = no[1];
  c.list = [];
  for (const x of t.matchAll(/(At Will|(\d)\/Day(?: Each)?): (.*?)(?= At Will:| \d\/Day(?: Each)?:|$)/g)) for (const s of x[3].replace(/\.$/, '').split(/, (?![^(]*\))/)) {
    const lv = /\(level (\d)/.exec(s), nt = /\((?!level \d)([^)]*)\)/.exec(s), en = s.replace(/\s*\([^)]*\)/g, '').trim(), id = spellId(en);
    if (!id) W('заклинание: ' + en); c.list.push({ id, en, n: x[2] ? +x[2] : 0, ...(lv ? { lvl: +lv[1] } : {}), ...(nt ? { note: nt[1] } : {}) });
  }
  if (c.list.length) e.cast = c; else W(`${e.name}: нет списка заклинаний`);
}

const mobs = heads.map((h, k) => {
  let end = k + 1 < heads.length ? heads[k + 1].nm : L.length;
  const an = L.indexOf('Animals', h.ac); if (an > 0 && an < end) end = an;
  while (end - 1 > h.ac && !SECT[L[end - 1]] && /^[A-Z][A-Za-z\u2019' -]+$/.test(L[end - 1]) && L[end - 1].split(' ').length <= 5 && title(L[end - 1])) dropped.add(L[--end]);
  const m = { id: 'srd24-mon-' + slug(L[h.nm]), en: L[h.nm] }, W = t => warn.push(`${m.en}: ${t}`);
  const ty = L.slice(h.ty, h.ac).reduce(glue, '');
  const t = new RegExp(`^(${SZ})(?: or (${SZ}))? (?:Swarm of (${SZ}) )?([A-Z][a-z]+)(?: \\(([^)]+)\\))?, (.+)$`).exec(ty);
  if (!t) W('тип: ' + ty); else {
    m.size = [t[1], t[2]].filter(Boolean).map(x => SIZES[x]); if (t[3]) { m.swarm = true; m.swarmOf = SIZES[t[3]]; }
    m.type = t[3] ? t[4].replace(/ies$/, 'y').replace(/s$/, '') : t[4]; m.tags = t[5] ? t[5].split(/, /) : []; m.align = t[6];
  }
  const F = {}; let cur = 'top', i = h.ac;
  for (; i < end; i++) { const s = L[i]; if (SECT[s]) break; const q = KEYS.exec(s); if (q) cur = q[1]; F[cur] = glue(F[cur] || '', q ? s.slice(q[0].length) : s); }
  let r;
  if ((r = /AC (\d+).*?Initiative ([+-]\d+)/.exec(F.top))) { m.ac = +r[1]; m.init = +r[2]; } else W('нет КД или инициативы');
  if ((r = /HP (\d+) \(([^)]+)\)/.exec(F.top))) { m.hp = { avg: +r[1], dice: ruDice(r[2]) }; if (Math.max(1, avgOf(r[2])) !== m.hp.avg) W(`хиты ${r[1]} (${r[2]}): по костям ${avgOf(r[2])}`); } else W('нет хитов');
  const sp = (/Speed (.*?)(?= MOD SAVE|$)/.exec(F.top) || [])[1] || '';
  m.speed = { walk: int((/^(\d+) ft/.exec(sp) || [])[1]) };
  for (const x of ['Fly', 'Swim', 'Climb', 'Burrow']) if ((r = new RegExp(x + ' (\\d+) ft').exec(sp))) m.speed[x.toLowerCase()] = +r[1];
  if (/hover/i.test(sp)) m.speed.hover = true;
  if (/\((?!hover)/i.test(sp)) m.speedNote = sp;
  if (Number.isNaN(m.speed.walk)) W('скорость: ' + sp);
  m.ab = {}; m.save = {};
  for (const x of F.top.matchAll(/\b(Str|Dex|Con|Int|Wis|Cha) (\d+) ([+-]\d+) ([+-]?\d+)/g)) {
    const a = x[1].toLowerCase(), md = Math.floor((x[2] - 10) / 2); if (md !== +x[3]) W(`модификатор ${x[1]}`);
    m.ab[a] = +x[2]; m.save[a] = /^[+-]/.test(x[4]) ? +x[4] : md;   // у молодого белого дракона в SRD потерян минус
  }
  if (Object.keys(m.ab).length !== 6) W('характеристик: ' + Object.keys(m.ab).length);
  m.sk = {}; for (const x of (F.Skills || '').split(/, /).filter(Boolean)) { const q = /^(.+) ([+-]\d+)$/.exec(x); if (q && SKILL[q[1]]) m.sk[SKILL[q[1]]] = +q[2]; else W('навык: ' + x); }
  m.def = { res: [], imm: [], vul: [], cimm: [] };
  for (const [f, key] of [['Resistances', 'res'], ['Immunities', 'imm'], ['Vulnerabilities', 'vul']]) for (const x of (F[f] || '').split(/[,;] ?/).map(y => y.trim()).filter(Boolean)) {
    const b = x.replace(/ \([^)]*\)$/, ''); if (b !== x || (!DMG[b] && !COND[b])) (m.defNote ||= []).push(`${key}: ${x}`);
    if (DMG[b]) m.def[key].push(DMG[b]); else if (COND[b] && key === 'imm') m.def.cimm.push(COND[b]);
  }
  const se = F.Senses || ''; m.senses = {};
  for (const [x, key] of [['Darkvision', 'dark'], ['Blindsight', 'blind'], ['Tremorsense', 'tremor'], ['Truesight', 'true']]) if ((r = new RegExp(x + ' (\\d+) ft').exec(se))) m.senses[key] = +r[1];
  if ((r = /Passive Perception (\d+)/.exec(se))) m.senses.pp = +r[1]; else W('нет пассивной внимательности');
  m.langs = F.Languages || ''; m.gear = F.Gear || '';
  if ((r = /^([\d/]+) \((?:XP ([\d,]+)|([\d,]+) XP)(?:,? or ([\d,]+)( in lair)?)?; PB \+(\d+)\)/.exec(F.CR || ''))) {
    const v = int(r[2] || r[3]); m.cr = r[1]; m.xp = r[4] && !r[5] ? int(r[4]) : v; if (r[5]) m.xpLair = int(r[4]); m.pb = +r[6];
    if (m.cr !== '0' && XP[m.cr] !== m.xp) { W(`опыт ${m.xp} при ПО ${m.cr}, беру ${XP[m.cr]} по таблице`); m.xp = XP[m.cr]; }
    const c = m.cr.includes('/') ? 0 : +m.cr; if (2 + Math.floor((Math.max(c, 1) - 1) / 4) !== m.pb) W('бонус мастерства ' + m.pb);
  } else W('ПО: ' + F.CR);
  const wis = m.sk.perception ?? Math.floor((m.ab.wis - 10) / 2); if (m.senses.pp !== 10 + wis) W(`пассивная внимательность ${m.senses.pp}, ожидалось ${10 + wis}`);
  m.entries = []; let sec = '', e = null, prev = '';
  for (; i < end; i++) {
    const s = L[i];
    if (SECT[s]) { sec = SECT[s]; e = null; prev = s; continue; }
    const st = start(s, prev, e, m.en); prev = s;
    if (st) { e = { kind: sec, name: st.name, note: st.note, txt: s.slice(st.len) }; m.entries.push(e); }
    else if (e) e.txt = glue(e.txt, s); else (m.intro ||= {})[sec] = glue(m.intro[sec] || '', s);
  }
  if ((r = /Uses: (\d)(?: \((\d) in Lair\))?/.exec(m.intro?.legendary || ''))) m.legendary = { n: +r[1], ...(r[2] ? { lair: +r[2] } : {}) };
  for (const x of m.entries) { mech(x, W); if (x.name === 'Multiattack') multiOf(m, x); if (/^Spellcasting/.test(x.name)) castOf(x, W); }
  if (!m.entries.length) W('нет ни одной записи');
  return m;
});

/* ---------- что описывать руками: запись, в которой после чисел остаётся смысл ---------- */
const bare = t => t.replace(/^(Melee or Ranged|Melee|Ranged) Attack Roll: [+-]\d+,? ?(reach \d+ (ft\.?|feet))?( or )?(range [\d/]+ (ft\.?|feet))?\.? ?Hit: /, '')
  .replace(new RegExp(`(${AT}) Saving Throw: DC \\d+, each creature in an? \\d+-foot(-[a-z]+)?(, \\d+-foot-wide)? (Cone|Line|Cube|Sphere)( [a-z ]+)?\\.`), '')
  .replace(new RegExp(`\\d+( \\([^)]*\\))? (${DT}) damage`, 'g'), '').replace(/Failure:|Success: Half damage|\bplus\b/g, '')
  .replace(new RegExp(`If the target is an? (${SZ}) or smaller creature, it has the (Prone|Grappled) condition( \\(escape DC \\d+\\))?`), '').replace(/[.,\s]/g, '');
const G = new Map(); let own = 0;
for (const m of mobs) for (const e of m.entries) {
  if (e.name === 'Multiattack' || e.cast || !bare(e.txt)) { own++; continue; }
  const words = new Set(lowEn(m.en).split(/[^a-z]+/).filter(x => x.length > 2)), key = e.name + '|' + e.txt.toLowerCase().replace(/[a-z]+/g, x => words.has(x) ? '@' : x).replace(/\d+/g, '#');
  (G.get(key) || G.set(key, []).get(key)).push({ m, e });
}
if (TODO) fs.writeFileSync(TODO, [...G.values()].map((g, i) => {
  const nums = g.map(x => x.e.txt.match(/\d+/g) || []); let j = -1;
  return `#${i} [${g[0].e.kind}] ${g[0].e.name} ×${g.length}: ${g.slice(0, 4).map(x => x.m.en).join(', ')}\n${g[0].e.txt.replace(/\d+/g, x => { j++; const v = [...new Set(nums.map(a => a[j]))]; return v.length > 1 ? `{${j}:${v.slice(0, 4).join('/')}}` : x; })}`;
}).join('\n\n'));

// ключ описания: вид/название/первый моб с таким текстом (по нему берётся строка из srd-mon-text.json)
for (const g of G.values()) for (const x of g) x.e.tkey = `${g[0].e.kind}/${g[0].e.name}/${g[0].m.en}`;
fs.writeFileSync(OUT, JSON.stringify(mobs, null, 1));

const bad = new Set(warn.map(x => x.split(':')[0])), all = mobs.flatMap(m => m.entries), cnt = f => all.filter(f).length;
console.log(`мобов ${mobs.length}, без замечаний ${mobs.filter(m => !bad.has(m.en)).length}, разных id ${new Set(mobs.map(m => m.id)).size}`);
console.log(`записей ${all.length}: атак ${cnt(e => e.atk)}, спасбросков ${cnt(e => e.save)}, с областью ${cnt(e => e.save?.area)}, с перезарядкой ${cnt(e => e.recharge)}, легендарных ${mobs.filter(m => m.legendary).length}`);
console.log(`мультиатак ${cnt(e => e.name === 'Multiattack')}: состав ${cnt(e => e.multi)}, на выбор ${cnt(e => e.multiAny)}, только текстом ${cnt(e => e.name === 'Multiattack' && !e.multi && !e.multiAny)}; заклинаний ${all.reduce((s, e) => s + (e.cast?.list.length || 0), 0)} у ${cnt(e => e.cast)} мобов`);
console.log(`описания: из чисел ${own}, руками ${G.size} разных на ${[...G.values()].reduce((s, g) => s + g.length, 0)} записей, слов ${[...G.values()].reduce((s, g) => s + g[0].e.txt.split(/\s+/).length, 0)}; разных названий ${new Set(all.map(e => e.name)).size}`);
console.log(`особые защиты: ${mobs.filter(m => m.defNote).map(m => m.en + ' (' + m.defNote.join('; ') + ')').join(' | ')}`);
console.log(`атаки без урона: ${mobs.flatMap(m => m.entries.filter(e => e.atk && !e.dmg).map(e => m.en + '/' + e.name)).join(', ')}`);
console.log(`не приняты за начало записи (${odd.length}):`); odd.slice(0, 30).forEach(x => console.log('  ', x));
console.log(`замечаний ${warn.length}:`); warn.slice(0, 40).forEach(x => console.log(' -', x));
