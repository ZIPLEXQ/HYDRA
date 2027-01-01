/* Собирает data/magic.js: магические предметы SRD 5.2.1 (CC-BY-4.0).
   Запуск: node tools/library/magic.js <текст страниц 204–253 от pdftotext> [--check]
   Из SRD берутся английское имя, тип, редкость и настройка, русский текст — из srd-mag-ru.js.
   --check сверяет числа русского описания с английским и ссылки на заклинания с data/lib24.js. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { R, DMG10 } = require('./srd-mag-ru.js');
const ROOT = path.join(__dirname, '..', '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* ---------- SRD → [{en, head, text}] ---------- */
function parse(raw) {
  let L = raw.split(/\r?\n/); L = L.slice(L.indexOf('Magic Items A–Z') + 1);
  const out = [];
  for (let i = 0; i < L.length; i++) { if (/^\s*(\d{3} )?System Reference Document 5\.2\.1/.test(L[i])) { if (/^\d{3}$/.test((L[i + 1] || '').trim())) i++; continue; } out.push(L[i].replace(/\s*System Reference Document 5\.2\.1.*$/, '')); }
  L = out;
  const TY = /^(Armor|Weapon|Wondrous Item|Potion|Ring|Rod|Staff|Wand|Scroll)( \([^)]*\)?)?,? ?/, RAR = /(Common|Uncommon|Rare|Legendary|Artifact|Varies)/, heads = [];
  const open = t => (t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length;
  for (let i = 1; i < L.length; i++) {
    if (!TY.test(L[i])) continue;
    let t = L[i], k = i;
    while (k < i + 4 && (!RAR.test(t) || open(t) || /(,|\bor|\band|Very)$/.test(t.trim()) || /^(\((Requires|\+\d|Bronze)|Rare \(\+)/.test(L[k + 1] || ''))) { k++; t += ' ' + (L[k] || ''); }
    if (!/^(Armor|Weapon|Wondrous Item|Potion|Ring|Rod|Staff|Wand|Scroll)( \(.*?\))?, (Common|Uncommon|Rare|Very Rare|Legendary|Artifact|Rarity Varies)/.test(t) || t.length > 240) continue;
    let en = L[i - 1].trim(), s = i - 1;
    if (/^(and|or|of) /.test(en)) { s--; en = L[s].trim() + ' ' + en; }
    if (!/^[A-Z+]/.test(en) || /[.;:]$/.test(en)) continue;
    heads.push({ i: s, k, en, head: t.replace(/- /g, '').replace(/\s+/g, ' ').trim() });
  }
  return heads.map((h, n) => ({ en: h.en, head: h.head, text: L.slice(h.k + 1, n + 1 < heads.length ? heads[n + 1].i : L.length).join('\n').replace(/([a-zé])-\n([a-z])/g, '$1$2').replace(/\n/g, ' ').trim() }));
}

/* ---------- поля ---------- */
const TYPE = { Armor: 'armor', Weapon: 'weapon', 'Wondrous Item': 'wondrous', Potion: 'potion', Ring: 'ring', Rod: 'rod', Staff: 'staff', Wand: 'wand', Scroll: 'scroll' };
const RAR = { Common: 'c', Uncommon: 'u', Rare: 'r', 'Very Rare': 'v', Legendary: 'l', Artifact: 'a' }, RORD = 'curvla';
const box = { console }; box.window = box; vm.createContext(box); for (const f of ['data/items.js', 'data/lib24.js']) vm.runInContext(rd(f), box);
const BASE = box.LIB.items, SPELL = Object.fromEntries(box.LIB24.spells.map(s => [s.en.toLowerCase().replace(/^\S+’s (?=tiny hut|private sanctum|resilient sphere)/, ''), s]));
const tail = i => i.id.replace(/^item-[a-z]+-/, '');
const err = [];

// основа: какие обычные предметы подходят
function bases(s, en) {
  if (!s) return undefined;
  const [k, l] = [s[0], s.slice(2).split(',')], cat = { A: 'armor', W: 'weapon', M: 'gear' }[k], out = new Set();
  for (const t of l) {
    const del = t[0] === '-', x = del ? t.slice(1) : t;
    const f = BASE.filter(i => i.cat === cat && (x === 'any' ? tail(i) !== 'сеть' : x === 'melee' ? i.range === 'melee' : ['light', 'medium', 'heavy', 'shield'].includes(x) ? i.kind === x : tail(i) === x));
    if (!f.length) err.push(en + ': нет основы ' + x);
    f.forEach(i => (del ? out.delete(i.id) : out.add(i.id)));
  }
  return [...out];
}
// «ac +1; adv sk_stealth; res яд» → изменения для js/effects.js
const COND = ['Ослеплён', 'Очарован', 'Оглох', 'Испуган', 'Схвачен', 'Недееспособен', 'Невидим', 'Парализован', 'Окаменел', 'Отравлен', 'Сбит с ног', 'Опутан', 'Ошеломлён', 'Без сознания'], DMG = [...DMG10.map(x => x[0]), 'колющий', 'рубящий', 'дробящий'];
function mods(s, en) {
  return s && s.split(/;\s*/).map(x => {
    const m = /^(\S+)\s+(.+?)(?:\s+\?(\w+))?$/.exec(x); if (!m) { err.push(en + ': не разобран эффект ' + x); return null; }
    const [, k, v, when] = m, o = k === 'adv' || k === 'dis' ? { k, v: '', t: v } : k === 'hover' ? { k, v: '' } : { k, v };
    if (['res', 'imm', 'vul'].includes(k) && !DMG.includes(v)) err.push(en + ': вид урона ' + v);
    if (['cond', 'cimm'].includes(k) && !COND.includes(v)) err.push(en + ': состояние ' + v);
    if (when) o.if = when;
    return o;
  });
}
const casts = (s, en) => s && s.split(/,\s*/).map(x => { const m = /^(.+?)(?: (\d+)(?:-(\d))?)?(?: (\d) круг)?$/.exec(x), p = SPELL[m[1].toLowerCase()]; if (!p) err.push(en + ': нет заклинания ' + m[1]); return { en: p ? p.en : m[1], name: p ? p.name : m[1], ...(m[2] ? { n: +m[2] } : {}), ...(m[3] ? { up: +m[3] } : {}), ...(m[4] ? { lvl: +m[4] } : {}) }; });
const xdmg = (s, sw) => { if (!s) return; const m = /^(\d+к\d+) (.+?)(?: @(.+))?$/.exec(s); return { dice: m[1], type: m[2], ...(m[3] ? { vs: m[3].split(',') } : {}), ...(sw ? { sw } : {}) }; };
function icon(n, type, base) {
  if (type === 'armor') return base && base.length === 1 && base[0].endsWith('щит') ? 'shield' : 'armor';
  if (type !== 'wondrous') return type;
  const T = [['belt', /пояс/], ['boots', /сапог|туфли|подков/], ['cloak', /плащ|мантия|крылья/], ['gloves', /перчат|рукавиц|наруч/], ['head', /шлем|шляп|повязк|обруч/], ['eyes', /линз|очки/], ['neck', /амулет|кулон|ожерель|медальон|брошь|скарабей|талисман/], ['book', /руководств|том /], ['bag', /сумк|мешок|рюкзак|колчан|дыра|колодец/], ['bottle', /бутыл|графин|фляга|растворитель|клей|чаша|кадило|жаровн|краски/], ['music', /рог |свирель|колокольчик/], ['cards', /колода/], ['dust', /порошок/], ['light', /фонарь|свеча/], ['fly', /ков[её]р|метла|лодка|веер/], ['orb', /сфера|шар|бусина/], ['gem', /самоцвет|камень|камни|жемчужина/], ['cube', /куб/], ['figure', /статуэтка|крепость|аппарат/], ['rope', /вер[её]вк|кандалы|путы/], ['mirror', /зеркало/], ['feather', /перо/]];
  const f = T.find(([, r]) => r.test(n.toLowerCase())); if (!f) err.push('значок не подобран: ' + n); return f ? f[0] : 'wondrous';
}
const slug = s => s.toLowerCase().replace(/\+/g, 'plus').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const charges = a => a && { max: /к/.test(a[0]) ? a[0].match(/\d+/g).slice(0, 2).reduce((x, y) => x * y) + +(a[0].split('+')[1] || 0) : a[0], roll: /к/.test(a[0]) ? a[0] : undefined, regain: a[1], reset: a[2] || 'dawn' };
const clean = o => { for (const k in o) if (o[k] === undefined || o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; };

function build(src) {
  const seen = new Set(), list = [];
  for (const x of src) {
    const r = R[x.en]; if (!r) { err.push('нет перевода: ' + x.en); continue; } seen.add(x.en);
    const [, ty, , rest] = /^(.*?)( \(.*?\))?, ((?:Common|Uncommon|Rare|Very Rare|Legendary|Artifact|Rarity Varies).*)$/.exec(x.head), type = TYPE[ty];
    const rar = RAR[/^(Common|Uncommon|Rare|Very Rare|Legendary|Artifact)/.exec(rest)?.[0]], attune = /Requires Attunement/.test(x.head);
    if (r.at && !attune) err.push(x.en + ': в заголовке нет настройки');
    if (/Requires Attunement by/.test(x.head) !== !!r.by) err.push(x.en + ': кто настраивается, проверьте by');
    const base = bases(r.base, x.en), one = r.one || type === 'potion' || type === 'scroll';
    const vars = r.vars && r.vars.map(([n, vr, o = {}]) => clean({ name: n, rarity: vr || rar, ...o, d: undefined, d2: undefined, desc: o.d || o.d2, fx: mods(o.fx, x.en), cast: casts(o.cast, x.en), ch: charges(o.ch) }));
    const rr = vars ? [...new Set(vars.map(v => v.rarity))].sort((a, b) => RORD.indexOf(a) - RORD.indexOf(b)) : [rar];
    if (rr.includes(undefined)) err.push(x.en + ': редкость');
    list.push(clean({ id: 'mi-' + slug(x.en), name: r.n, en: x.en, aka: r.aka, type, ic: icon(r.n, type, base), rarity: rr.length > 1 ? rr.join('') : rr[0], attune: attune || undefined, by: r.by, curse: r.curse, one: one ? 1 : undefined,
      w: r.w, sum: r.s, desc: r.d, base, as: r.as && bases('W:' + r.as, x.en)[0], bonus: r.b, x: xdmg(r.x, r.xs), dt: r.dt, fin: r.fin, dist: r.dist, light: r.light,
      ch: charges(r.ch), act: r.act, cast: casts(r.cast, x.en), dc: r.dc, hit: r.hit, fx: mods(r.fx, x.en), dur: r.dur, use: r.use && { mods: mods(r.use, x.en), dur: r.udur }, up: r.up, thp: r.thp, vars }));
  }
  for (const k in R) if (!seen.has(k)) err.push('лишний перевод: ' + k);
  return list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/* ---------- сверка чисел ---------- */
const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, thirteen: 13, 'twenty-two': 22, 'twenty-five': 25, fifty: 50, twenty: 20 };
const RW = [[/двадцать пять/g, 25], [/двадцать дв/g, 22], [/тринадцат/g, 13], [/двенадцат/g, 12], [/пятьдесят/g, 50], [/двадцат/g, 20], [/десят/g, 10], [/девят/g, 9], [/восемь|восьм/g, 8], [/семь|сем[иью]/g, 7], [/шест[иь]/g, 6], [/пят[иь]/g, 5], [/четыр[её]/g, 4], [/тр[её][хм]|три(?![а-я])/g, 3], [/дв[ауе]х?(?![а-я])|вдвое|двумя/g, 2], [/(?<![а-я])(один|одн[аоуй]+|одного)(?![а-я])/g, 1]];
function numbers(s, ru) {
  s = ' ' + s.replace(/[−–]/g, '-').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/(\d)[ ,](\d{3})(?!\d)/g, '$1$2') + ' ';
  const a = [];
  s = s.replace(/(\d+)[dк](\d+)(?: ?([+×-]) ?(\d+))?/g, (m, n, d, o, p) => { a.push(n + 'd' + d); if (p) a.push(p); return ' '; });
  (s.match(/\d+/g) || []).forEach(x => a.push(String(+x)));
  return new Set(a);
}
function words(s, ru) { const o = new Set(); s = s.toLowerCase(); if (ru) RW.forEach(([r, n]) => r.test(s) && o.add(String(n))); else for (const k in WORD) if (new RegExp('\\b' + k + '\\b').test(s)) o.add(String(WORD[k])); return o; }
function check(src, list) {
  let bad = 0;
  for (const x of src) {
    const m = list.find(i => i.en === x.en); if (!m) continue;
    const ruT = [m.desc, ...(m.vars || []).map(v => [v.name, v.desc, m.desc.includes('|' + v.name) ? '' : ''].join(' '))].join(' ');
    const E = numbers(x.text), U = numbers(ruT), ew = words(x.text), uw = words(ruT, 1);
    const less = [...E].filter(n => !U.has(n) && !uw.has(n)), more = [...U].filter(n => !E.has(n) && !ew.has(n));
    if (less.length || more.length) { bad++; console.log(`${m.name} [${x.en}]` + (less.length ? '\n   нет в русском: ' + less.join(', ') : '') + (more.length ? '\n   лишнее: ' + more.join(', ') : '')); }
    for (const k of ruT.matchAll(/\[\[([^\]|]+)\|([^\]]+)\]\]/g)) if (!SPELL[k[1].toLowerCase()] && !box.LIB24.spells.some(s => s.en === k[1])) console.log('   нет заклинания: ' + k[1]);
  }
  console.log('расхождений в числах: ' + bad + ' из ' + src.length);
}

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('node tools/library/magic.js <mag-raw.txt> [--check]'); process.exit(1); }
const src = parse(fs.readFileSync(file, 'utf8')), list = build(src);
if (flag) check(src, list);
if (err.length) console.log('ЗАМЕЧАНИЯ:\n' + err.join('\n'));
const lists = [], short = list.map(x => { if (!x.base) return x; const k = x.base.join(); let i = lists.findIndex(y => y.join() === k); if (i < 0) i = lists.push(x.base) - 1; return { ...x, base: i }; });
const js = `/* Магические предметы: SRD 5.2.1, © Wizards of the Coast LLC, CC-BY-4.0. Русский текст HYDRA. Файл собирает tools/library/magic.js, руками не править. */\nwindow.LIB_MAGIC = { bases: ${JSON.stringify(lists)}, items: [\n${short.map(x => JSON.stringify(x)).join(',\n')}\n] };\n`;
fs.writeFileSync(path.join(ROOT, 'data/magic.js'), js);
const zlib = require('zlib');
console.log(`предметов ${list.length}, ${(Buffer.byteLength(js) / 1024).toFixed(0)} КБ, gzip ${(zlib.gzipSync(js).length / 1024).toFixed(0)} КБ`);
