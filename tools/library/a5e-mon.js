/* Разбор статблоков A5E SRD (EN Publishing, CC-BY-4.0) в те же числа, что srd-mon.js.
   node tools/library/a5e-mon.js <папка с a5e_srd_*.txt> <out.json> [todo.txt] [--all]
   Тексты: pdftotext -enc UTF-8 a5e_srd_191_monsters_A-F.pdf и остальные три файла с a5esrd.com.
   Берутся только существа, которых нет в SRD 5.2.1 (список в a5e-mon-ru.js), и варианты из a5e-var.js: они собираются из базового статблока и абзаца «Variant: …». */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ALL = process.argv.includes('--all'), [DIR, OUT, TODO] = process.argv.slice(2).filter(x => x !== '--all');
const FILES = ['a5e_srd_191_monsters_A-F', 'a5e_srd_192_monsters_G-Z', 'a5e_srd_20_beasts_creatures', 'a5e_srd_21_nonplayer_characters'];
const SIZES = { tiny: 'T', small: 'S', medium: 'M', large: 'L', huge: 'H', gargantuan: 'G', titanic: 'G' }, SZ = Object.keys(SIZES).join('|');
const DMG = { acid: 'кислота', cold: 'холод', fire: 'огонь', lightning: 'электричество', thunder: 'звук', poison: 'яд', necrotic: 'некротический', radiant: 'излучение', psychic: 'психический', force: 'силовое поле', bludgeoning: 'дробящий', piercing: 'колющий', slashing: 'рубящий' }, DT = Object.keys(DMG).join('|');
const COND = { blinded: 'Ослеплён', charmed: 'Очарован', deafened: 'Оглох', frightened: 'Испуган', grappled: 'Схвачен', incapacitated: 'Недееспособен', invisible: 'Невидим', paralyzed: 'Парализован', petrified: 'Окаменел', poisoned: 'Отравлен', prone: 'Сбит с ног', restrained: 'Опутан', stunned: 'Ошеломлён', unconscious: 'Без сознания' }, CT = Object.keys(COND).join('|');
const SKILL = { Athletics: 'athletics', Acrobatics: 'acrobatics', 'Sleight of Hand': 'sleight', Stealth: 'stealth', Investigation: 'investigation', History: 'history', Arcana: 'arcana', Nature: 'nature', Religion: 'religion', Perception: 'perception', Survival: 'survival', Medicine: 'medicine', Insight: 'insight', 'Animal Handling': 'animal', Performance: 'performance', Intimidation: 'intimidation', Deception: 'deception', Persuasion: 'persuasion' };
const ABIL = { Strength: 'str', Dexterity: 'dex', Constitution: 'con', Intelligence: 'int', Wisdom: 'wis', Charisma: 'cha' }, AT = Object.keys(ABIL).join('|');
const XP = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
const SECT = { ACTIONS: 'action', 'BONUS ACTIONS': 'bonus', REACTIONS: 'reaction', 'LEGENDARY ACTIONS': 'legendary' };
const NUM = { a: 1, an: 1, one: 1, once: 1, two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 }, NW = Object.keys(NUM).filter(x => x.length > 2).join('|');
const KEYS = /^(Proficiency|Saving Throws|Skills|Damage Vulnerabilities|Damage Resistances|Damage Immunities|Condition Immunities|Senses|Languages)\s/;
const SMALL = /^(of|the|and|with|in|or|to|a|an|from|by|for|at|on|into|vs)$/;
let RU = {}; try { RU = require('./a5e-mon-ru.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }

const w = {}; w.window = w; vm.runInContext(fs.readFileSync(path.join(__dirname, '../../data/lib24.js'), 'utf8'), vm.createContext(w));
const lowEn = s => s.toLowerCase().replace(/\u2019/g, "'").trim(), SPELLS = new Map(w.LIB24.spells.map(s => [lowEn(s.en), s.id]));
const spellId = en => SPELLS.get(lowEn(en)) || [...SPELLS].find(([k]) => k.endsWith("'s " + lowEn(en)))?.[1];
const warn = [], odd = [], ends = new Map();
const int = s => parseInt(String(s).replace(/,/g, ''), 10);
const norm = s => s.replace(/[\u00ad\ufeff]/g, '').replace(/[\u2212\u2013]/g, '-').replace(/\u2019|\u2018/g, "'").replace(/\u201c|\u201d/g, '"').replace(/\s+/g, ' ').trim();
const title = s => s.split(/\s+/).every((x, i) => /^["(]?[A-Z0-9]/.test(x) || (i && SMALL.test(x)));
const avgOf = d => { const m = /^(\d+)d(\d+)(?: ?([+-]) ?(\d+))?$/.exec(d); return m ? Math.floor(m[1] * (+m[2] + 1) / 2) + (m[3] ? (m[3] === '-' ? -1 : 1) * m[4] : 0) : NaN; };
const ruDice = d => d.replace(/\s+/g, '').replace('d', 'к');
const slug = s => lowEn(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const glue = (a, b) => !a ? b : /[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? (/(foot|feet|long|high|radius|half|limited|unlimited|non)-$/.test(a) ? a + b : a.slice(0, -1) + b) : /\/$/.test(a) ? a + b : a + ' ' + b;
const nameOf = s => s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And) /g, x => x.toLowerCase());

/* ---------- числа записи ---------- */
function damage(s, W) {   // «22 (4d8 + 4) slashing damage plus 7 (2d6) fire damage»
  const main = [], extra = [], re = new RegExp(`(\\d+)(?: \\((\\d+d\\d+(?: ?[+-] ?\\d+)?)\\))? (?:magical )?(${DT})((?:,? (?:or )?(?:${DT}))*) damage`, 'g'); let m, last = -1;
  while ((m = re.exec(s))) {
    const d = { avg: +m[1], type: DMG[m[3]] };
    if (m[2]) { d.dice = ruDice(m[2]); if (avgOf(m[2]) !== d.avg) W(`урон ${m[0]}: по костям ${avgOf(m[2])}`); }
    if (m[4]) d.or = m[4].match(new RegExp(DT, 'g')).map(x => DMG[x]);
    const gap = last < 0 ? '' : s.slice(last, m.index), on = last < 0 ? m.index < 60 && !/[.;]/.test(s.slice(0, m.index)) : /^\s*(plus|and)( an additional)?\s*$/.test(gap);
    (on ? main : extra).push(d); last = on ? re.lastIndex : Infinity;
  }
  return { main, extra };
}
function condOf(s) {
  const now = new Set(), iff = new Set(); let max = '';
  for (const q of s.split(/(?<=\.)\s+/)) {
    const c = [...q.matchAll(new RegExp(`\\b(?:is|are|and|falls?|knocked|or|becomes?) (?:also |both |instead |magically |knocked |then )*(${CT})\\b`, 'g'))].map(x => COND[x[1]]);
    const hard = /^(If|While|When|Until|A creature|Each|At the)\b/.test(q) || /\bif\b/.test(q); if (!c.length) continue;
    c.forEach(x => (hard ? iff : now).add(x)); const z = new RegExp(`\\b(${SZ}) or smaller`, 'i').exec(q); if (z) max = SIZES[z[1].toLowerCase()];
  }
  return { now: [...now], iff: [...iff].filter(x => !now.has(x)), max };
}
const putCond = (o, c) => { if (c.now.length) o.cond = c.now; if (c.iff.length) o.condIf = c.iff; if (c.max) o.condMax = c.max; };
function mech(e, W) {
  const t = e.txt; let r;
  if ((r = /Recharge (\d)/.exec(e.note))) e.recharge = +r[1];
  if (/Recharges? after/.test(e.note)) e.rechargeRest = true;
  if ((r = /(\d+)\/Day/i.exec(e.note))) e.perDay = +r[1];
  if ((r = /Costs? (\d) Actions/i.exec(e.note))) e.cost = +r[1];
  if (/While Bloodied/i.test(e.note)) e.when = 'bloodied'; if (/While (Not Bloodied|Unbloodied)/i.test(e.note)) e.when = 'healthy';
  const sv = new RegExp(`DC (\\d+) (${AT}) (?:saving throw|save)`).exec(t);
  if ((r = /(Melee or Ranged|Melee|Ranged) (Weapon|Spell) Attack: \+?(-?\d+) to hit/.exec(t))) {
    const h = t.indexOf('Hit:', r.index), head = t.slice(r.index, h < 0 ? undefined : h), re = /reach (\d+) (?:ft|feet)/.exec(head), rg = /range (\d+)(?:\/(\d+))? (?:ft|feet)/.exec(head);
    e.atk = { mode: { Melee: 'melee', Ranged: 'ranged', 'Melee or Ranged': 'both' }[r[1]], hit: +r[3] }; if (re) e.atk.reach = +re[1]; if (rg) e.atk.range = [+rg[1], +(rg[2] || rg[1])];
    if (r[2] === 'Spell') e.spellAtk = true;
    if (!re && !rg) W(`${e.name}: нет досягаемости и дальности`);
    e.tgt = head.replace(/^.*?(?:ft\.|feet),? ?/, '').replace(/\.\s*$/, '').trim();
    const cut = sv && sv.index > h ? t.lastIndexOf('. ', sv.index) + 1 || sv.index : undefined, seg = h < 0 ? '' : t.slice(h, cut && cut > h ? cut : undefined), d = damage(seg.replace(/^Hit: ?/, ''), W), c = condOf(seg);
    if (d.main.length) e.dmg = d.main; if (d.extra.length) e.dmgExtra = d.extra; putCond(e, c);
    if ((r = /escape DC (\d+)/.exec(seg))) e.escape = +r[1];
  }
  if (sv) {
    e.save = { ab: ABIL[sv[2]], dc: +sv[1], half: /half (?:the |as much )?damage|half as much|or half/i.test(t.slice(sv.index)) };
    const rest = t.slice(sv.index + sv[0].length), ok = rest.search(/On a success|on a successful|or half|and half/i);
    const f = rest.replace(/^[,. ]*(?:taking|or (?:take|be)|On a failure, (?:it|the target|the creature|a creature|they|the attacker) (?:takes|take|is|are)?|On a failure,)? ?/i, x => /(is|are)\s*$/.test(x) ? 'is ' : ''), fail = ok > 0 ? f.slice(0, Math.max(0, f.length - (rest.length - ok))) : f;
    const d = damage(fail, W), c = condOf(fail);
    if (d.main.length) e.save.dmg = d.main; if (d.extra.length) e.save.dmgExtra = d.extra; putCond(e.save, c);
    if (!e.escape && (r = /escape DC (\d+)/.exec(fail))) e.save.escape = +r[1];
    if ((r = /(\d+)-foot[- ]cone/.exec(t))) e.save.area = { shape: 'cone', size: +r[1] };
    else if ((r = /(\d+)-foot[- ]long,? (\d+)-foot[- ]wide line/.exec(t)) || (r = /(\d+)-foot[- ]long line (?:that is |of )?(\d+) feet wide/.exec(t))) e.save.area = { shape: 'line', size: +r[1], width: +r[2] };
    else if ((r = /(\d+)-foot[- ]radius,? (\d+)-foot[- ](?:high|tall) cylinder/.exec(t))) e.save.area = { shape: 'cylinder', size: +r[1], height: +r[2] };
    else if ((r = /(\d+)-foot[- ]cube/.exec(t))) e.save.area = { shape: 'cube', size: +r[1] };
    else if ((r = /(\d+)-foot[- ]?radius/.exec(t))) e.save.area = { shape: 'sphere', size: +r[1] };
    else if ((r = new RegExp(`(?:Each|each) (?:non-\\w+ |hostile |other )?(?:creature|humanoid|enemy)[^.]{0,40}? within (\\d+) feet (?:of (?:it|the)|that)`).exec(t))) e.save.area = { shape: 'emanation', size: +r[1] };
  } else if (/saving throw/i.test(t) && /DC \d+/.test(t)) e.savePlain = true;
}
function castOf(e, W) {
  const t = e.txt.replace(/\bl ightning\b/g, 'lightning'), c = {}; let r;   // «l ightning»: опечатка оригинала
  if ((r = new RegExp(`spellcasting ability is (${AT})`).exec(t)) || (r = new RegExp(`using (${AT})`).exec(t))) c.ab = ABIL[r[1]]; else W(`${e.name}: нет характеристики`);
  if ((r = /save DC (\d+)/.exec(t))) c.dc = +r[1]; if ((r = /\+(\d+) to hit with spell/.exec(t))) c.hit = +r[1];
  if ((r = /requir\w+ (no|only) (.*?)components/.exec(t))) c.comp = (r[1] + ' ' + r[2]).trim();
  c.list = [];
  const re = /(At will|Cantrips(?: \(at will\))?|(\d)\/day(?: each)?|(\d)(?:st|nd|rd|th)-level(?: \((\d) slots?\))?):\s*(.*?)(?=\s(?:At will|Cantrips(?: \(at will\))?|\d\/day(?: each)?|\d(?:st|nd|rd|th)-level(?: \(\d slots?\))?):|$)/gi;
  for (const x of t.matchAll(re)) for (const s of x[5].replace(/\.$/, '').split(/, (?![^(]*\))/)) {
    const nt = /\(([^)]*)\)/.exec(s), en = s.replace(/\s*\([^)]*\)/g, '').trim(); if (!en) continue; const o = { id: spellId(en), en: en.replace(/(^|[\s/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And|From|To|With|Without|Or) /g, z => z.toLowerCase()), n: x[2] ? +x[2] : 0 };
    if (x[3]) { o.lv = +x[3]; (c.slots ||= {})[x[3]] = +x[4] || 0; } if (nt) o.note = nt[1]; if (!o.id) W('заклинание: ' + en); c.list.push(o);
  }
  if (c.list.length) e.cast = c; else W(`${e.name}: нет списка заклинаний`);
}
// мультиатака: «attacks twice with its claws and once with its bite», «makes two claw attacks»
function multiOf(m, e) {
  const names = [...new Set(m.entries.filter(x => x !== e).map(x => x.name))], low = s => s.toLowerCase(), hit = s => { s = low(s).replace(/^(its|their|his|her|the|a|an) /, '').trim(); return names.find(n => low(n) === s) || names.find(n => low(n) === s.replace(/s$/, '')) || names.find(n => low(n) + 's' === s) || names.find(n => low(n).endsWith(' ' + s.replace(/s$/, ''))); };
  const first = e.txt.split(/\.\s/)[0].replace(/\.$/, ''), out = []; let r;
  const body = first.replace(/^.*?\b(attacks|makes)\b/, '$1');
  if ((r = new RegExp(`^makes (${NW}) (?:melee |ranged |weapon )*attacks?$`).exec(body))) { const a = m.entries.filter(x => x.atk && x.kind === 'action'); if (a.length === 1) out.push({ name: a[0].name, n: NUM[r[1]] }); }
  else if ((r = new RegExp(`^makes (${NW}) (.+?) attacks?(?: and (${NW}) (.+?) attacks?)?$`).exec(body))) { const a = hit(r[2]), b = r[4] && hit(r[4]); if (a) out.push({ name: a, n: NUM[r[1]] }); if (r[4] && b) out.push({ name: b, n: NUM[r[3]] }); if (!a || (r[4] && !b)) out.length = 0; }
  else if (/^attacks /.test(body)) {
    let ok = true; for (const p of body.replace(/^attacks /, '').split(/,? and (?=(?:once|twice|\w+ times))|, (?=(?:once|twice|\w+ times))/)) { r = /^(once|twice|(\w+) times) with (.+)$/.exec(p); const n = r && hit(r[3]); if (!n) { ok = false; break; } out.push({ name: n, n: NUM[r[2] || r[1]] }); } if (!ok) out.length = 0;
  } else if ((r = new RegExp(`^makes (${NW}) attacks?: (.+)$`).exec(body))) {
    let ok = true; for (const p of r[2].split(/,? and |, /)) { const q = new RegExp(`^(${NW}) with (.+)$`).exec(p), n = q && hit(q[2]); if (!n) { ok = false; break; } out.push({ name: n, n: NUM[q[1]] }); } if (!ok) out.length = 0;
  }
  if (out.length) e.multi = out;
}

/* ---------- статблоки ---------- */
const HEADX = /^(Combat|Variants?\b.*|.+ Variants?: .*|Legends and Lore|Encounters?|Signs?|Behaviou?r|Treasure|Names?)$/;
const mobs = [], PARTS = [];
for (const f of FILES) {
  const L = fs.readFileSync(path.join(DIR, f + '.txt'), 'utf8').split(/\r?\n|\f/).map(norm).filter(s => s && s !== 'A5E System Reference Document').filter((s, i, a) => !/^\d{1,3}$/.test(s) || /CHALLENGE$/.test(a[i - 1]));
  PARTS.push(L); const heads = []; L.forEach((s, i) => {
    if (!/^AC \d+/.test(s)) return; let j = i - 1; while (j > 0 && i - j < 8 && !/CHALLENGE/.test(L[j])) j--; if (!/CHALLENGE/.test(L[j])) return;
    while (/^[A-Z][A-Z'(),\- ]+$/.test(L[j - 1]) && !SECT[L[j - 1]]) j--; heads.push({ s: j, ac: i });
  });
  heads.forEach((h, k) => {
    const hd = L.slice(h.s, h.ac).join(' '), cr = (/CHALLENGE (\d+(?:\/\d+)?)/.exec(hd) || [])[1], xp = int((/([\d,]+) XP/.exec(hd) || [])[1]);
    const cl = hd.replace(/CHALLENGE (\d+(?:\/\d+)?)/, '').replace(/[\d,]+ XP/, '').replace(/\s+/g, ' ').trim();
    const ty = new RegExp(`^(.+?) (?:(ELITE) )?(?:(LEGENDARY) )?(${SZ}) (?:(GROUP|SWARM) OF (${SZ}) )?([A-Z]+)(?: ?\\(?([^)]*)\\)?)?$`, 'i').exec(cl);
    if (!ty) { warn.push(`${f}: заголовок ${hd}`); return; }
    const en = nameOf(ty[1]);
    const m = { id: 'a5e-mon-' + slug(en), en }, W = t => warn.push(`${en}: ${t}`); let r;
    m.size = [SIZES[ty[4].toLowerCase()]]; if (ty[5]) { m[/swarm/i.test(ty[5]) ? 'swarm' : 'group'] = true; m.swarmOf = SIZES[ty[6].toLowerCase()]; }
    m.type = nameOf(ty[7]).replace(/ies$/, 'y').replace(/s$/, '').replace(/^Undea$/, 'Undead'); m.tags = ty[8] ? ty[8].split(/, /).map(x => x.trim().split(/ or /i).map(nameOf).join(' or ')).filter(Boolean) : []; if (ty[2]) m.elite = true; m.cr = cr; m.xp = XP[cr];
    if (cr !== '0' && XP[cr] !== xp) W(`опыт ${xp} при ПО ${cr}, беру ${XP[cr]}`);
    let end = k + 1 < heads.length ? heads[k + 1].s : L.length; const F = {}; let cur = 'top', i = h.ac, e = null, sec = 'trait', prev = '';
    m.entries = []; const st = s => { const q = /^([A-Z"][^.:]{0,70}?)(?: \(([^)]*)\))?\.(?:\s|$)/.exec(s); return q && title(q[1]) && !/^(Hit|DC)\b/.test(q[1]) && !/spell save/.test(q[2] || '') ? { name: q[1], note: q[2] || '', len: q[0].length } : null; };
    for (; i < end; i++) {
      let s = L[i]; if (SECT[s]) break; const q = KEYS.exec(s);
      if (cur === 'Languages' && !q) { let z = s; if (!st(z) && /\([^)]*$/.test(z)) z = glue(z, L[i + 1] || ''); if (st(z)) break; }
      if (q) { cur = q[1]; s = s.slice(q[0].length); } F[cur] = glue(F[cur] || '', s);
    }
    if ((r = /AC (\d+)(?: \(([^)]*)\))?/.exec(F.top))) { m.ac = +r[1]; if (r[2]) m.acNote = r[2]; }
    if ((r = /HP (\d+) \(([^;)]+); ?bloodied (\d+)\)/.exec(F.top))) { m.hp = { avg: +r[1], dice: ruDice(r[2]) }; if (Math.max(1, avgOf(r[2].trim())) !== m.hp.avg) W(`хиты ${r[1]} (${r[2]}): по костям ${avgOf(r[2].trim())}`); } else W('нет хитов: ' + F.top.slice(0, 90));
    const sp = (/Speed (.*?)(?= STR DEX|$)/.exec(F.top) || [])[1] || ''; m.speed = { walk: int((/^(\d+) ft/.exec(sp) || [])[1]) };
    for (const x of ['fly', 'swim', 'climb', 'burrow']) if ((r = new RegExp(x + '(?: \\(hover\\))? (\\d+) ft').exec(sp))) m.speed[x] = +r[1]; if (/hover/i.test(sp)) m.speed.hover = true; if (/\((?!hover)/.test(sp)) m.speedNote = sp; if (Number.isNaN(m.speed.walk)) { W('скорость: ' + sp); m.speed.walk = 0; }
    const ab = [...(F.top.split('STR DEX CON INT WIS CHA')[1] || '').matchAll(/(\d+) ?\(([+-]\d+)\)/g)], AB = ['str', 'dex', 'con', 'int', 'wis', 'cha']; m.ab = {}; m.save = {};
    if (ab.length !== 6) W('характеристик: ' + ab.length); ab.slice(0, 6).forEach((x, n) => { const md = Math.floor((x[1] - 10) / 2); if (md !== +x[2]) W(`модификатор ${AB[n]} ${x[0]}`); m.ab[AB[n]] = +x[1]; m.save[AB[n]] = md; });
    if ((r = /\+(\d+)(?:; Maneuver DC (\d+))?/.exec(F.Proficiency || ''))) { m.pb = +r[1]; m.mdc = +r[2]; } else W('нет бонуса мастерства');
    for (const x of (F['Saving Throws'] || '').matchAll(/(Str|Dex|Con|Int|Wis|Cha) ([+-]\d+)/g)) m.save[x[1].toLowerCase()] = +x[2];
    m.init = m.ab.dex == null ? 0 : Math.floor((m.ab.dex - 10) / 2); m.sk = {};
    for (const x of (F.Skills || '').split(/, (?![^(]*\))/).filter(Boolean)) { const q = /^(.+?) ([+-]\d+)(?: \((.*)\))?$/.exec(x.replace(/([+-]) (?=\d)/, '$1')); if (q && SKILL[q[1]]) m.sk[SKILL[q[1]]] = +q[2]; else (m.skNote ||= []).push(x); if (q && q[3]) (m.skNote ||= []).push(x); }
    m.def = { res: [], imm: [], vul: [], cimm: [] };
    for (const [fl, key] of [['Damage Resistances', 'res'], ['Damage Immunities', 'imm'], ['Damage Vulnerabilities', 'vul'], ['Condition Immunities', 'cimm']]) for (const x of (F[fl] || '').split(/[,;] ?(?:and )?|(?<=\w) and /).map(y => y.trim()).filter(Boolean)) {
      const b = x.toLowerCase(); if (key === 'cimm' && COND[b]) m.def.cimm.push(COND[b]); else if (key !== 'cimm' && DMG[b]) m.def[key].push(DMG[b]); else (m.defNote ||= []).push(`${key}: ${x}`);
    }
    const se = F.Senses || ''; m.senses = {}; for (const [x, key] of [['darkvision', 'dark'], ['blindsight', 'blind'], ['tremorsense', 'tremor'], ['truesight', 'true']]) if ((r = new RegExp(x + ' (\\d+) ft').exec(se))) m.senses[key] = +r[1];
    if ((r = /passive Perception (\d+)/i.exec(se))) m.senses.pp = +r[1]; else W('нет пассивной внимательности'); if (/\(/.test(se)) m.senseNote = se; m.langs = F.Languages || '';
    for (; i < end; i++) {
      let s = L[i]; if (SECT[s]) { sec = SECT[s]; e = null; prev = s; continue; }
      if (HEADX.test(s) && /[.)!?:"]$/.test(prev)) { ends.set(s, (ends.get(s) || 0) + 1); break; }
      if (!st(s) && /^[A-Z][^.]*\([^)]*$/.test(s) && /^[^(]*\)\./.test(L[i + 1] || '')) { s = glue(s, L[++i]); }
      const q = st(s), list = e && /Spellcasting/.test(e.name) && /(At will|\/day|slots?\)|Cantrips)[^:]*:/i.test(e.txt), good = !prev || SECT[prev] || /[.!?:)"]$/.test(prev) || list;
      if (!q && title(s) && !/[.,:]/.test(s) && s.split(' ').length < 8 && good && !list) { ends.set('?' + s + ' @ ' + en, 1); break; }
      if (q && !good) odd.push(`${en}: …${prev.slice(-22)} / ${s.slice(0, 26)}`); prev = s;
      if (q && good) { e = { kind: sec, name: q.name, note: q.note, txt: s.slice(q.len) }; m.entries.push(e); } else if (e) e.txt = glue(e.txt, s); else (m.intro ||= {})[sec] = glue(m.intro[sec] || '', s);
    }
    if ((r = /can take (\d) legendary/.exec(m.intro?.legendary || ''))) m.legendary = { n: +r[1] };
    for (const x of m.entries) { mech(x, W); if (/^Multiattack/.test(x.name)) multiOf(m, x); if (/Spellcasting/.test(x.name)) castOf(x, W); }
    if (!m.entries.length) W('нет ни одной записи'); mobs.push(m);
  });
}
/* ---------- варианты ---------- */
const SKA = { athletics: 'str', acrobatics: 'dex', sleight: 'dex', stealth: 'dex', investigation: 'int', history: 'int', arcana: 'int', nature: 'int', religion: 'int', perception: 'wis', survival: 'wis', medicine: 'wis', insight: 'wis', animal: 'wis', performance: 'cha', intimidation: 'cha', deception: 'cha', persuasion: 'cha' };
const LET = { t: 'trait', a: 'action', b: 'bonus', r: 'reaction', l: 'legendary' }, mod = v => Math.floor((v - 10) / 2), rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// абзац варианта: до следующего заголовка, статблока или варианта
function block(at) {
  for (const L of PARTS) {
    const i = L.findIndex(s => s.startsWith(at)); if (i < 0) continue; const out = []; let prev = '.';
    for (let j = i + 1; j < L.length; j++) { const s = L[j]; if (/Variants?:/.test(s) || /CHALLENGE/.test(s)) break; if (SECT[s]) { prev = '.'; continue; } if (out.length && title(s) && !/[.,:(]/.test(s) && s.split(' ').length < 8 && /[.!?:)"]$/.test(prev)) break; out.push(s); prev = s; }
    return out.reduce(glue, '');
  }
  return '';
}
function variant(d) {
  const b = mobs.find(m => m.en === d.base), W = t => warn.push(`${d.en}: ${t}`); if (!b) return void W('нет базы ' + d.base);
  const m = structuredClone(b), S = d.set || {}; Object.assign(m, { id: 'a5e-mon-' + slug(d.en), en: d.en, ru: d.ru, base: d.base }); if (d.aka) m.aka = d.aka; if (d.base.startsWith('Ancient')) delete m.elite;
  let T = block(d.at), r; if (!T) return void W('нет абзаца ' + d.at); const cutAt = x => { const i = T.indexOf(x); if (i < 0) W('нет в абзаце: ' + x); return i; };
  if (d.from && (r = cutAt(d.from)) >= 0) T = T.slice(r + d.from.length).trim(); if (d.to && (r = cutAt(d.to)) >= 0) T = T.slice(0, r).trim(); m.vtext = T;
  // новые записи: от своего имени до следующего известного имени
  const list = Object.entries(d.add || {}).flatMap(([k, a]) => a.map(x => { const [n, as] = Array.isArray(x) ? x : [x, x], q = ['(?:^|[.:)] )', '[a-z] '].map(z => new RegExp(`${z}(${rx(n)}(?: \\(([^)]*)\\))?\\.)(?= |$)`).exec(T)).find(Boolean); if (!q) { W('нет записи ' + n); return null; } const s = q.index + q[0].length - q[1].length; return { kind: LET[k], name: as, note: q[2] || '', at: s, from: s + q[1].length, hurt: (d.hurt || '').includes(k) }; })).filter(Boolean);
  const stops = [...list.map(x => x.at), ...(d.cut || []).map(cutAt).filter(x => x >= 0), T.length]; const intro = T.slice(0, Math.min(...stops));
  // ПО, опыт, хиты
  if ((r = /CR (\d+(?:\/\d+)?)\b(?:[^.]*?\(([\d,]+) ?XP\))?/.exec(intro))) { m.cr = r[1]; m.xp = r[2] ? int(r[2]) : XP[r[1]]; if (/elite monster/i.test(intro)) { m.elite = true; if (m.xp !== XP[m.cr] * 2) W(`опыт элитного ${m.xp}, дважды ${XP[m.cr]}`); } else if (m.xp !== XP[m.cr]) W(`опыт ${m.xp} при ПО ${m.cr}`); }
  if (d.cr) { m.cr = d.cr; m.xp = XP[d.cr]; }
  if ((r = /(\d+) \((\d+d\d+(?: ?[+-] ?\d+)?)(?:[;,] bloodied (\d+))?\)\s*hit points/.exec(intro))) { m.hp = { avg: +r[1], dice: ruDice(r[2]) }; if (avgOf(r[2]) !== +r[1]) W(`хиты ${r[1]} (${r[2]}): по костям ${avgOf(r[2])}`); } else if (/hit points/.test(intro)) W('хиты не прочитаны: ' + intro.slice(0, 160));
  // правки из описания
  for (const k of ['size', 'type', 'tags', 'langs', 'legendary', 'ac', 'langNote']) if (S[k] != null) m[k] = S[k]; if (S.acNote) m.acNote = S.acNote[0] === '+' ? [m.acNote, S.acNote.slice(1)].filter(Boolean).join(', ') : S.acNote;
  for (const [k, v] of Object.entries(S.ab || {})) { m.save[k] += mod(v) - mod(m.ab[k]); m.ab[k] = v; }
  if (d.swim) { m.speed.swim = m.speed.fly; delete m.speed.fly; delete m.speed.hover; } for (const [k, v] of Object.entries(S.speed || {})) { if (v || k === 'walk') m.speed[k] = v; else { delete m.speed[k]; if (k === 'fly') delete m.speed.hover; } } if (S.speed || d.swim) delete m.speedNote;
  const sk0 = k => m.sk[k] ?? mod(m.ab[SKA[k]]); Object.assign(m.sk, S.sk || {}); for (const k of S.skPb || []) m.sk[k] = mod(m.ab[SKA[k]]) + m.pb;
  for (const x of S.skDie || []) { const [n, q] = x.split(' '), k = SKILL[n]; m.sk[k] = sk0(k); m.skNote = [...(m.skNote || []).filter(y => !y.startsWith(n + ' ')), `${n} +${m.sk[k]} (+1d${q})`]; }
  if (m.sk.perception !== b.sk.perception) m.senses.pp += m.sk.perception - (b.sk.perception ?? mod(b.ab.wis)); else if (S.ab?.wis) m.senses.pp += mod(S.ab.wis) - mod(b.ab.wis); if (S.ab?.wis && m.sk.perception != null && m.sk.perception === b.sk.perception) m.sk.perception += mod(S.ab.wis) - mod(b.ab.wis);
  Object.assign(m.senses, S.senses || {}); for (const k of ['res', 'imm', 'vul', 'cimm']) for (const x of S[k] || []) { if (!m.def[k].includes(x)) m.def[k].push(x); if (k === 'imm') m.def.res = m.def.res.filter(y => y !== x); } if (S.defNote) m.defNote = [...(m.defNote || []).filter(x => !/nonmagical/.test(x)), ...S.defNote];
  for (const [from, to] of Object.entries(d.spells || {})) { const c = m.entries.map(e => e.cast?.list.find(s => lowEn(s.en) === lowEn(from))).find(Boolean); if (!c) { W('в списке нет заклинания ' + from); continue; } c.en = to; c.id = spellId(to); if (!c.id) W('заклинание: ' + to); }
  const swapIn = (a, z) => { for (const e of m.entries) if (e.multi) for (const x of e.multi) if (x.name === a) x.name = z; };
  for (const [a, [z, dt]] of Object.entries(d.rename || {})) { const e = m.entries.find(x => x.name === a); if (!e) { W('нечего переименовать: ' + a); continue; } e.name = z; swapIn(a, z); for (const q of [...(e.dmg || []), ...(e.dmgExtra || [])]) if (dt?.[q.type]) q.type = dt[q.type]; }
  for (const x of d.drop || []) { const [k, n] = /^[tabrl]:/.test(x) ? [LET[x[0]], x.slice(2)] : ['', x], c = m.entries.length; m.entries = m.entries.filter(e => !(e.name === n && (!k || e.kind === k))); if (m.entries.length === c) W('нечего убрать: ' + x); }
  for (const [a, z] of Object.entries(d.swap || {})) swapIn(a, z);
  for (const x of list) {
    const to = Math.min(...stops.filter(s => s > x.at)), e = { kind: x.kind, name: x.name, note: x.note, txt: T.slice(x.from, to).trim(), fresh: true };
    e.txt = e.txt.replace(/ (?:The|It|They|Instead of) [^.:]{0,120}(?:has|have|gains?) the following[^.:]{0,140}[.:]$/i, '').trim();   // вводная фраза следующей группы
    mech(e, t => W(t)); if (/Spellcasting|Deep \w+ Magic/.test(e.name) && /At will|\/day|slots?\)/i.test(e.txt)) castOf(e, W); if (x.hurt) e.when = 'bloodied';
    const i = m.entries.findIndex(y => y.name === e.name && y.kind === e.kind); if (i >= 0) m.entries[i] = e; else { const last = m.entries.findLastIndex(y => y.kind === e.kind); m.entries.splice(last < 0 ? (e.kind === 'trait' ? 0 : m.entries.length) : e.name === 'Multiattack' ? m.entries.findIndex(y => y.kind === 'action') : last + 1, 0, e); }
  }
  for (const e of m.entries) if (e.fresh && /^Multiattack/.test(e.name)) multiOf(m, e);
  if (d.say) m.say = d.say;
  if (d.fx) d.fx(m, (n, k) => m.entries.find(e => e.name === n && (!k || e.kind[0] === k)) || (W('fx: нет записи ' + n), {}));
  return m;
}
const vars = ALL ? [] : require('./a5e-var.js').map(variant).filter(Boolean), pick = ALL ? mobs : [...mobs.filter(m => (RU.NAME || {})[m.en]), ...vars], own = new Set(pick.map(m => m.en));
fs.writeFileSync(OUT, JSON.stringify(pick, null, 1));
const nd = a => (a || []).map(d => `${d.avg}${d.dice ? '(' + d.dice + ')' : ''} ${d.type}${d.or ? '/' + d.or.join('/') : ''}`).join('+');
const sum = e => [e.atk ? `${e.atk.mode[0]}${e.atk.hit}${e.atk.reach ? ' r' + e.atk.reach : ''}${e.atk.range ? ' d' + e.atk.range.join('/') : ''}${/^one (target|creature)$/.test(e.tgt) ? '' : ' ЦЕЛЬ:' + e.tgt} ${nd(e.dmg)}${e.dmgExtra ? ' ЕЩЁ ' + nd(e.dmgExtra) : ''}` : '', e.cond ? '!' + e.cond : '', e.condIf ? '?' + e.condIf : '', e.condMax ? '<=' + e.condMax : '', e.escape ? 'esc' + e.escape : '',
  e.save ? `СБ ${e.save.ab}${e.save.dc}${e.save.half ? ' 1/2' : ''}${e.save.area ? ' ' + Object.values(e.save.area).join('-') : ''} ${nd(e.save.dmg)}${e.save.dmgExtra ? ' ЕЩЁ ' + nd(e.save.dmgExtra) : ''}${e.save.cond ? ' !' + e.save.cond : ''}${e.save.condIf ? ' ?' + e.save.condIf : ''}${e.save.condMax ? ' <=' + e.save.condMax : ''}${e.save.escape ? ' esc' + e.save.escape : ''}` : '',
  e.multi ? 'МУЛЬТИ ' + e.multi.map(x => x.name + '×' + x.n).join('+') : '', e.cast ? 'ЗАКЛ ' + e.cast.list.length : ''].filter(Boolean).join(' ');
if (TODO) fs.writeFileSync(TODO, pick.map(m => `=== ${m.en} [${m.type}${m.tags.length ? ' (' + m.tags.join(', ') + ')' : ''}, ПО ${m.cr}]${m.defNote ? ' ЗАЩИТА ' + m.defNote.join('; ') : ''}${m.skNote ? ' НАВЫКИ ' + m.skNote.join('; ') : ''}${m.speedNote ? ' СКОРОСТЬ ' + m.speedNote : ''} ЯЗЫКИ ${m.langs}\n`
  + m.entries.map(e => `${e.kind[0]}|${e.name}${e.note ? ` (${e.note})` : ''}| {${sum(e)}} ${e.txt}`).join('\n')).join('\n\n'));
console.log(`статблоков ${pick.length} (вариантов ${vars.length}), записей ${pick.reduce((s, m) => s + m.entries.length, 0)}, разных id ${new Set(pick.map(m => m.id)).size}`);
if (ALL) { console.log('чем кончились:', [...ends].map(([a, b]) => `${a}${b > 1 ? ' ×' + b : ''}`).join(' | ')); console.log(`не приняты за начало (${odd.length}):\n  ` + odd.join('\n  ')); }
const say = warn.filter(x => ALL || own.has(x.split(': ')[0]) || !mobs.some(m => m.en === x.split(': ')[0])); console.log(`замечаний ${say.length}:\n  ` + say.join('\n  '));
