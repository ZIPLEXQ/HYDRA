/* Редакция 2024 (5.5e): страницы next.dnd.su -> data/lib24.js
   node tools/library/data24.js <папка из dl24.js> data/lib24.js tools/library/rep_24.txt
   Результат: window.LIB24 = { classes, spells, feats, backgrounds, species, weapons, mastery }.
   Схема классов и заклинаний совпадает с data/classes.js и data/spells.js (2014), чтобы весь код листа
   работал с обеими редакциями. Дополнительно у заклинания 2024 есть id14 — какое заклинание 2014 оно заменяет. */
'use strict';
const fs = require('fs'), path = require('path');
const [DIR, OUT, REP] = process.argv.slice(2);
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const strip = s => ent(String(s || '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
function toText(h) {
  h = String(h || '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<tr[^>]*>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<li[^>]*>/g, '\n• ')
    .replace(/<h\d[^>]*>/g, '\n\n### ').replace(/<\/(p|div|h\d|ul|ol|table)>/g, '\n\n').replace(/<br\s*\/?>/g, '\n');
  return ent(h.replace(/<[^>]+>/g, '')).split('\n').map(l => l.replace(/[ \t]+/g, ' ').replace(/\s*\|\s*$/, '').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n\n•/g, '\n•').replace(/^### *$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
const read = (d, f) => fs.readFileSync(path.join(DIR, d, f), 'utf8');
const files = d => fs.existsSync(path.join(DIR, d)) ? fs.readdirSync(path.join(DIR, d)).filter(f => f.endsWith('.html')).sort() : [];
// карточка: от заголовка до комментариев
const card = s => { const a = s.indexOf('<h2 class="card-title"'), b = s.indexOf('<section class="comments-block', a); return s.slice(a, b > a ? b : undefined); };
const title = c => { const t = strip((c.match(/<h2 class="card-title"[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || ''); const m = t.match(/^(.*?)\s*\[(.*?)\]/) || [, t, '']; return { name: m[1].trim(), en: m[2].trim() }; };
const srcOf = c => (c.match(/source-plaque[^>]*title="([^"]*)"/) || [])[1] || '';
const SRC_SHORT = { "Player's Handbook 2024": 'PH24', 'Forgotten Realms: Heroes of Faerun': 'FRHoF', 'Eberron: Forge of the Artificer': 'EFA', 'Ravenloft: The Horrors Within': 'RHW', 'Arcana Unleashed': 'AU', 'World of Warcraft': 'WoW', "Astarion's Book of Hungers": 'ABH', 'Lorwyn: First Light': 'LFL', "Dungeon Master's Guide 2024": 'DMG24' };
const OFFICIAL = new Set(["Player's Handbook 2024", 'Forgotten Realms: Heroes of Faerun', 'Eberron: Forge of the Artificer', 'Ravenloft: The Horrors Within', "Astarion's Book of Hungers", 'Lorwyn: First Light', "Dungeon Master's Guide 2024"]);
const group = src => src === "Player's Handbook 2024" ? 'Официальные' : OFFICIAL.has(src) ? 'Официальные' : 'Сторонние книги';
const id14 = (c, kind) => { const m = c.match(new RegExp(`5e14\\.dnd\\.su/${kind}/(\\d+)`)); return m ? m[1] : ''; };
const rep = [];

/* ---------------- классы ---------------- */
const classes = [];
for (const f of files('classes')) {
  const s = read('classes', f), slug = f.replace('.html', '');
  const body = s.slice(s.indexOf("<div class='paper-1 card"), s.indexOf('<section class="comments-block'));
  const { name, en } = title(body);
  // карта источников подклассов из встроенного JSON
  const subSrc = {}; for (const m of s.matchAll(/"(subclass\.[^"]+)":"<span class='source-plaque[^>]*title=\\"([^\\]*)\\"/g)) subSrc[JSON.parse('"' + m[1] + '"')] = ent(JSON.parse('"' + m[2] + '"'));
  const trait = n => { const m = body.match(new RegExp(`class__core_traits__caption">${n}</div>\\s*<div class="class__core_traits__text">([\\s\\S]*?)</div>`)); return m ? strip(m[1]) : ''; };
  const hd = trait('Кость хитов').match(/[Кк](\d+)/);
  const k = {
    id: 'dndsu24-class-' + slug, name, en, homebrew: false, ed: '2024', src: srcOf(body),
    url: 'https://next.dnd.su/class/' + slug + '/', hitDie: hd ? +hd[1] : null,
    hpFirst: hd ? `${hd[1]} + модификатор Телосложения` : '', hpNext: trait('Хиты за уровень'),
    primary: trait('Основная характеристика'),
    armor: trait('Тренированность с доспехами'), weapons: trait('Владение оружием'), tools: trait('Владение инструментами'),
    saves: trait('Владение спасбросками'), skills: trait('Владение навыками'), equipment: trait('Начальное снаряжение'),
  };
  // таблица
  const tb = body.match(/<table class='class-table[\s\S]*?<\/table>/);
  if (tb) {
    const rows = [...tb[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => strip(c[1].replace(/<span class='short[\s\S]*?<\/span>/g, ''))));
    const fd = rows.findIndex(r => /^\d+$/.test(r[0]) && /^\+\d/.test(r[1] || ''));
    const hrows = rows.slice(0, fd), data = rows.slice(fd).filter(r => /^\d+$/.test(r[0]));
    const hdr = hrows[0].slice(), slotRow = hrows.find(r => r.length && r.every(c => /^\d$/.test(c)));
    if (slotRow) { const i = hdr.findIndex(h => /Ячейки заклинаний на/i.test(h)); if (i >= 0) hdr.splice(i, 1, ...slotRow.map(x => 'Ячейки ' + x)); }
    // «Классовые умения» в таблице заполняет скрипт сайта — подставим названия умений ниже
    k.table = { cols: hdr, rows: data };
    const n0 = v => +String(v).replace(/[^\d]/g, '') || 0;
    const si = hdr.map((h, i) => [/^Ячейки \d$/.test(h), i]).filter(x => x[0]).map(x => x[1]);
    if (si.length) k.slots = data.map(r => si.map(i => n0(r[i])));
    const pk = hdr.findIndex(h => /^Ячейки заклинаний$/i.test(h)), pl = hdr.findIndex(h => /^Уровень ячеек$/i.test(h));
    if (pk >= 0 && pl >= 0) k.pactSlots = data.map(r => ({ n: n0(r[pk]), lvl: n0(r[pl]) }));
    const ci = hdr.findIndex(h => /^Заговоры/i.test(h)); if (ci >= 0) k.cantripsKnown = data.map(r => n0(r[ci]));
    const pi = hdr.findIndex(h => /Подготовленные заклинания/i.test(h)); if (pi >= 0) k.spellsPrepared = data.map(r => n0(r[pi]));
  }
  // умения класса
  const cut = (from, re) => { const r = body.slice(from).search(re); return r < 0 ? body.length : from + r; };
  const STOP = /<div class="class__feature"|<div class="class__subclass__holder"|<div class='multiforo'/;
  k.features = [...body.matchAll(/<div class="class__feature" data-level="(\d+)" data-title="([^"]*)"[^>]*>/g)].map(m => {
    const a = m.index + m[0].length, b = cut(a, STOP);
    const inner = body.slice(a, b).replace(/<h3[\s\S]*?<\/h3>/, '');
    return { name: ent(m[2]).trim(), lvl: +m[1], desc: toText(inner) };
  });
  if (k.table) { const ci = k.table.cols.findIndex(h => /Классовые умения/i.test(h)); if (ci >= 0) k.table.rows.forEach(r => { r[ci] = k.features.filter(x => x.lvl === +r[0]).map(x => x.name).join(', '); }); }
  // подклассы
  k.subclasses = [];
  const holders = [...body.matchAll(/<div class="class__subclass__holder" data-title="([^"]*)" data-code="([^"]*)">/g)];
  holders.forEach((h, i) => {
    const a = h.index + h[0].length, b = i + 1 < holders.length ? holders[i + 1].index : cut(a, /<div class='multiforo'/);
    const seg = body.slice(a, b), src = subSrc[h[2]] || subSrc[h[2].replace(/с/g, 'c')] || '';
    if (src === 'World of Warcraft') return;
    let intro = '';
    const feats = [...seg.matchAll(/<div class="class__subclass__feature" data-level="(\d+)"\s*data-title="([^"]*)"[^>]*>/g)].map((m, j, all) => {
      const x = m.index + m[0].length, y = j + 1 < all.length ? all[j + 1].index : seg.length;
      const txt = toText(seg.slice(x, y).replace(/<h3[\s\S]*?<\/h3>/, ''));
      if (+m[1] === 0) { intro = txt; return null; }
      return { name: ent(m[2]).trim(), lvl: +m[1], desc: txt };
    }).filter(Boolean);
    if (!feats.length) return;
    k.subclasses.push({ id: k.id + '-' + h[2].replace(/^subclass\./, ''), name: ent(h[1]).trim(), src, group: group(src), ed: '2024', intro, features: feats });
  });
  // варианты (воззвания, метамагия, приёмы, чародейные выстрелы): вкладки страницы
  k.options = [];
  for (const m of body.matchAll(/<div class='multiforo'\s+caption="([^"]*)"[^>]*>/g)) {
    if (/^(Класс|Описание|Сравнение подклассов|Комментарии|Галерея|World of Warcraft|Реплики)$/.test(m[1])) continue;
    const a = m.index + m[0].length, b = cut(a, /<div class='multiforo'/), seg = body.slice(a, b);
    const items = [...seg.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/g)].map((x, j, all) => {
      const pre = seg.slice(Math.max(0, x.index - 400), x.index), src = (pre.match(/data-source="([^"]*)"[^>]*>\s*$/) || [])[1] || '';
      if (src === 'WOW') return null;
      const lv = +((pre.match(/data-level="(\d+)"[^>]*>\s*$/) || [])[1] || 0);
      const y = j + 1 < all.length ? all[j + 1].index - 300 : seg.length;
      let d = toText(seg.slice(x.index + x[0].length, Math.max(x.index + x[0].length, seg.lastIndexOf('<div', y) > x.index ? seg.lastIndexOf('<div', y) : y)));
      if (lv > 1) d = `Требование: ${lv}-й уровень.\n\n` + d;
      return `### ${strip(x[1])}\n${d}`;
    }).filter(Boolean);
    if (items.length) k.options.push({ name: m[1], desc: items.join('\n\n') });
  }
  classes.push(k);
  rep.push(`${k.name}: к${k.hitDie} · умений ${k.features.length} · подклассов ${k.subclasses.length} (${k.subclasses.map(x => x.name).join(', ')}) · вариантов ${k.options.map(o => o.name).join('/') || '—'}${k.slots ? ' · ячейки' : ''}${k.pactSlots ? ' · договор' : ''}`);
}

/* ---------------- заклинания ---------------- */
const SCH = ['воплощение', 'преобразование', 'ограждение', 'вызов', 'очарование', 'иллюзия', 'некромантия', 'прорицание'];
const DT = { 'огнём': 'огонь', 'холодом': 'холод', 'электричеством': 'электричество', 'кислотой': 'кислота', 'ядом': 'яд', 'звуком': 'звук', 'излучением': 'излучение', 'силового': 'силовое поле', 'психического': 'психический', 'некротического': 'некротический', 'дробящего': 'дробящий', 'колющего': 'колющий', 'рубящего': 'рубящий', 'огненного': 'огонь', 'кислотного': 'кислота', 'звукового': 'звук', 'ядовитого': 'яд' };
const AB = { 'Силы': 'str', 'Ловкости': 'dex', 'Телосложения': 'con', 'Интеллекта': 'int', 'Мудрости': 'wis', 'Харизмы': 'cha' };
const spells = [], FIX = { '15528-consecration.html': { name: 'Освящение', en: 'Consecration' } };   // у страницы нет заголовка
for (const f of files('spells')) {
  const c = card(read('spells', f)), { name, en } = { ...title(c), ...FIX[f] };
  if (!name || name === 'Комментарии') continue;   // страница пришла без карточки
  const field = cls => { const r = c.match(new RegExp(`<li class='${cls}'>([\\s\\S]*?)</li>`)); return r ? strip(r[1]).replace(/^[^:]{0,30}:\s*/, '') : ''; };
  const head = strip((c.match(/<li class='school_level'>([\s\S]*?)<\/li>/) || [])[1] || '');
  const lvl = /заговор/i.test(head) ? 0 : +(head.match(/^(\d+)/) || [])[1] || 0;
  const school = en === 'Flaming Sphere' ? 'вызов' : SCH.find(x => head.toLowerCase().includes(x)) || 'вызов';   // только эта школа названа на next.dnd.su иначе
  const timeRaw = field('cast_time'), dur = field('duration');
  const time = /бонусн/i.test(timeRaw) ? 'bonus' : /реакц/i.test(timeRaw) ? 'reaction' : /^действие/i.test(timeRaw) ? 'action'
    : /^1 минута/i.test(timeRaw) ? 'minute' : /^10 минут/i.test(timeRaw) ? '10min' : /^1 час/i.test(timeRaw) ? 'hour' : 'other';
  const descH = (c.match(/<div itemprop="description">([\s\S]*?)<\/div>(?:<div itemprop='spell__higher-levels'>|<\/li>)/) || [])[1] || '';
  const hiH = (c.match(/<div itemprop='spell__higher-levels'>([\s\S]*?)<\/div><\/li>/) || [])[1] || '';
  const desc = toText(descH), higher = toText(hiH).replace(/^(Используя ячейку заклинания большего уровня|Улучшение заговора)\.\s*/, '');
  const src = srcOf(c);
  const sp = {
    id: 'dndsu24-spell-' + f.replace('.html', ''), name, en, src: [SRC_SHORT[src] || src], lvl, school,
    ritual: /ритуал/i.test(head + timeRaw), time, timeRaw, range: field('range').replace(/\?$/, ''), comp: field('components'), dur,
    conc: /концентрац/i.test(dur), classes: field('class').toLowerCase().split(/,\s*/).filter(Boolean),
    subclasses: field('subclass').split(/,\s*(?![^()]*\))/).filter(Boolean), desc, higher,
    url: 'https://next.dnd.su/spells/' + f.replace('.html', '') + '/', ed: '2024',
  };
  const old = id14(c, 'spells'); if (old) sp.id14 = 'dndsu-spell-' + old;
  const auto = {};
  const dm = [...desc.matchAll(/(\d+к\d+(?:\s*\+\s*\d+)?)\s+(?:дополнительного\s+)?(?:урона\s+(Огнём|Холодом|Электричеством|Кислотой|Ядом|Звуком|Излучением)|(Силового|Психического|Некротического|Дробящего|Колющего|Рубящего|Огненного|Кислотного|Звукового|Ядовитого)\s+урона)/gi)];
  if (!dm.length) { const u = desc.match(/(\d+к\d+)\s+(?:дополнительного\s+)?урона/); if (u) dm.push([u[0], u[1], '', '']); }
  if (dm.length) auto.dmg = [...new Map(dm.map(x => { const t = (x[2] || x[3] || '').toLowerCase(); return [x[1] + t, { dice: x[1].replace(/\s/g, ''), type: DT[t] || 'на выбор' }]; })).values()];
  const sv = desc.match(/спасброс\S*\s+(Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)/); if (sv) auto.save = AB[sv[1]];
  if (/(рукопашную|дальнобойную) атаку заклинанием/i.test(desc)) auto.attack = /рукопашную атаку заклинанием/i.test(desc) ? 'melee' : 'ranged';
  const hl = desc.match(/восстанавлива\S*[^.]*?(\d+к\d+)[^.]*?хит/i) || desc.match(/восстанавлива\S*[^.]*?хит[^.]*?(\d+к\d+)/i);
  if (hl && !/урон/.test(hl[0])) { auto.heal = hl[1]; if (/модификатор\S* (вашей )?(базовой )?характеристики/i.test(hl[0])) auto.healAddMod = true; }
  const up = higher.match(/увеличивается на (\d+к\d+) за каждый уровень ячейки/i); if (up) auto.upcast = up[1];
  if (lvl === 0 && /5/.test(higher) && /11/.test(higher) && /17/.test(higher)) auto.cantripScale = true;
  if (Object.keys(auto).length) sp.auto = auto;
  spells.push(sp);
}
// чего нет на next.dnd.su: берём из SRD 5.2.1 (CC-BY-4.0), текст свой
spells.push({ id: 'srd24-spell-stoneskin', name: 'Каменная кожа', en: 'Stoneskin', src: ['PH24'], lvl: 4, school: 'преобразование', ritual: false, time: 'action', timeRaw: 'Действие', range: 'Касание',
  comp: 'В, C, М (алмазная пыль стоимостью 100+ зм, расходуемая заклинанием)', dur: 'Концентрация, вплоть до 1 часа', conc: true, classes: ['волшебник', 'друид', 'следопыт', 'чародей'], subclasses: [],
  desc: 'Вы касаетесь согласного существа, и его кожа твердеет как камень. Пока заклинание действует, у цели сопротивление дробящему, колющему и рубящему урону.', higher: '', url: '', ed: '2024', id14: 'dndsu-spell-129' });
spells.sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name, 'ru'));

/* ---------------- черты ---------------- */
const FCAT = { 'Черта Происхождения': 'origin', 'Общая черта': 'general', 'Черта Боевого стиля': 'fighting_style', 'Черта Эпического дара': 'epic_boon', 'Эпический дар': 'epic_boon' };
const feats = [];
for (const f of files('feats')) {
  const c = card(read('feats', f)), { name, en } = title(c);
  const sub = strip((c.match(/<li class='feat__subtitle'>([\s\S]*?)<\/li>/) || [])[1] || '');
  const cat = /происхожд/i.test(sub) ? 'origin' : /боев\S* стил/i.test(sub) ? 'fighting_style' : /эпическ/i.test(sub) ? 'epic_boon' : /(общ|универсальн)/i.test(sub) ? 'general' : /драконь\S* метк/i.test(sub) ? 'dragonmark' : /тёмн|темн/i.test(sub) ? 'dark_gift' : 'other';
  const desc = toText((c.match(/<li class="feat__description">([\s\S]*?)<\/li><\/ul>/) || [])[1] || '');
  const req = (sub.match(/\((.*)\)/) || [])[1] || '';
  const lvlReq = +((req.match(/(\d+)\+?/) || [])[1] || (cat === 'general' ? 4 : cat === 'epic_boon' ? 19 : 0));
  const src = srcOf(c);
  feats.push({ id: 'dndsu24-feat-' + f.replace('.html', ''), name, en, cat, sub, req, lvl: lvlReq, src: SRC_SHORT[src] || src, group: group(src), desc, url: 'https://next.dnd.su/feats/' + f.replace('.html', '') + '/' });
}
feats.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

/* ---------------- предыстории ---------------- */
const ABN = { 'Сила': 'str', 'Ловкость': 'dex', 'Телосложение': 'con', 'Интеллект': 'int', 'Мудрость': 'wis', 'Харизма': 'cha' };
const SKN = { 'Атлетика': 'athletics', 'Акробатика': 'acrobatics', 'Ловкость рук': 'sleight', 'Скрытность': 'stealth', 'Анализ': 'investigation', 'Расследование': 'investigation', 'История': 'history', 'Магия': 'arcana', 'Природа': 'nature', 'Религия': 'religion', 'Восприятие': 'perception', 'Внимательность': 'perception', 'Выживание': 'survival', 'Медицина': 'medicine', 'Проницательность': 'insight', 'Обращение с животными': 'animal', 'Уход за животными': 'animal', 'Выступление': 'performance', 'Запугивание': 'intimidation', 'Обман': 'deception', 'Убеждение': 'persuasion' };
const backgrounds = [];
for (const f of files('backgrounds')) {
  const c = card(read('backgrounds', f)), { name, en } = title(c);
  const fld = n => { const r = c.match(new RegExp(`<strong>${n}:</strong>([\\s\\S]*?)</li>`)); return r ? strip(r[1]) : ''; };
  const featH = (c.match(/<li class='feat'>([\s\S]*?)<\/li>/) || [])[1] || '';
  const featLink = (featH.match(/href="\/feats\/([^/"]+)/) || [])[1] || '';
  const src = srcOf(c);
  backgrounds.push({
    id: 'dndsu24-bg-' + f.replace('.html', ''), name, en, src: SRC_SHORT[src] || src, group: group(src),
    abilities: fld('Характеристики').split(/,\s*/).map(x => ABN[x.trim()]).filter(Boolean),
    feat: strip(featH.replace(/<strong>[\s\S]*?<\/strong>/, '')), featId: featLink ? 'dndsu24-feat-' + featLink : '',
    skills: fld('Навыки').split(/,\s*|\s+и\s+/).map(x => SKN[x.trim()]).filter(Boolean), tools: fld('Инструменты'), equipment: fld('Снаряжение'),
    desc: toText((c.match(/<li class="background__description">([\s\S]*?)<\/li><\/ul>/) || [])[1] || ''),
    url: 'https://next.dnd.su/backgrounds/' + f.replace('.html', '') + '/',
  });
}
backgrounds.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

/* ---------------- виды ---------------- */
const species = [];
for (const f of files('species')) {
  const s = read('species', f), c = card(s), { name, en } = title(c);
  const params = [...c.matchAll(/<li><b>([^<]*)<\/b>:?\s*([\s\S]*?)<\/li>/g)].map(m => [strip(m[1]).replace(/:$/, ''), strip(m[2]).replace(/^:\s*/, '')]);
  const P = n => (params.find(p => p[0] === n) || [])[1] || '';
  const traits = [...c.matchAll(/<p class="article-body__feature">\s*<span class='article-body__feature-name'[^>]*>([\s\S]*?)<\/span>\.?([\s\S]*?)<\/p>/g)]
    .map(m => ({ name: strip(m[1]), desc: toText(m[2]).replace(/^\.\s*/, '') }));
  const src = srcOf(c);
  species.push({ id: 'dndsu24-species-' + f.replace('.html', ''), name, en, src: SRC_SHORT[src] || src, group: group(src), type: P('Тип существа'), size: P('Размер'), speed: +((P('Скорость').match(/\d+/) || [])[0] || 30), traits, url: 'https://next.dnd.su/species/' + f.replace('.html', '') });
}
species.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

/* ---------------- оружие и приёмы мастерства ---------------- */
const weapons = [], mastery = {};
for (const f of files('weapons')) {
  const c = card(read('weapons', f)), { name, en } = title(c);
  const kind = strip((c.match(/<li class='size-type-alignment'>([\s\S]*?)<\/li>/) || [])[1] || '');
  const dmg = strip((c.match(/<li class='weapons'>([\s\S]*?)<\/li>/) || [])[1] || '').replace(/^Урон:\s*/, '');
  const props = [...c.matchAll(/<li><span class='article-body__feature-name'>([\s\S]*?)<\/span>\.?([\s\S]*?)<\/li>/g)].map(m => [strip(m[1]), strip(m[2]).replace(/^\.\s*/, '')]);
  const ms = props.find(p => /^Мастерство/.test(p[0]));
  // «Мастерство: Опрокидывающее. Текст» — название могло уйти в текст из-за вложенного span
  let mName = ms ? ms[0].replace(/^Мастерство:?\s*/, '').trim() : '', mText = ms ? ms[1] : '';
  if (ms && !mName) { const mm = mText.match(/^:?\s*([А-ЯЁ][а-яё-]+)\.\s*([\s\S]*)$/); if (mm) { mName = mm[1]; mText = mm[2]; } }
  if (mName && !mastery[mName]) mastery[mName] = mText.replace(/этим оружием/g, 'оружием');
  weapons.push({ name, en, kind, dmg, mastery: mName, props: props.filter(p => p !== ms).map(p => p[0]) });
}

/* ---------------- запись ---------------- */
const data = { classes, spells, feats, backgrounds, species, weapons, mastery };
require('./species.js').apply(data, m => rep.push(m));   // виды: свои тексты SRD, без повторов, числа для листа
fs.writeFileSync(OUT, '// Сгенерировано из next.dnd.su (5e 2024). Не редактировать вручную: пересобирается скриптом tools/library/data24.js.\nwindow.LIB24 = ' + JSON.stringify(data) + ';\n');
const cnt = a => a.reduce((o, x) => (o[x] = (o[x] || 0) + 1, o), {});
const txt = [
  `Классов: ${classes.length}, подклассов: ${classes.reduce((n, k) => n + k.subclasses.length, 0)}`, ...rep, '',
  `Заклинаний: ${spells.length} (по кругам ${JSON.stringify(cnt(spells.map(s => s.lvl)))}), заменяют 2014: ${spells.filter(s => s.id14).length}, с автомеханикой: ${spells.filter(s => s.auto).length}`,
  `Черт: ${feats.length} ${JSON.stringify(cnt(feats.map(x => x.cat)))}`,
  `Предысторий: ${backgrounds.length}, без характеристик: ${backgrounds.filter(b => b.abilities.length !== 3).map(b => b.name).join(', ') || '—'}`,
  `Видов: ${species.length}: ${species.map(s => s.name).join(', ')}`,
  `Оружия: ${weapons.length}, приёмов мастерства: ${Object.keys(mastery).join(', ')}`,
].join('\n');
fs.writeFileSync(REP, txt + '\n'); console.log(txt);
