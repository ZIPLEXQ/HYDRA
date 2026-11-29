// Парсер обычных предметов dnd.su (5e 2014) -> data/items.js
// usage: node tools/library/items.js <dir со страницами> data/items.js tools/library/rep_items.txt
// Страницы (сохранить в <dir>): articles/inventory/96-arms, 95-armor_and_shields, 98-equipment, 100-tools, 148-poisons
// как 96-arms.html, 95-armor_and_shields.html, 98-equipment.html, 100-tools.html, 148-poisons.html; items/61-potion_of_healing как potion.html
const fs = require('fs'), path = require('path');
const [dir, out, rep] = process.argv.slice(2);
const rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const strip = s => ent(s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const toText = h => ent(h.replace(/<li[^>]*>/g, '\n• ').replace(/<\/(p|div|ul|ol|h\d)>/g, '\n\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n\n•/g, '\n•').trim();
const tables = s => [...s.matchAll(/<table[\s\S]*?<\/table>/g)].map(t => [...t[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => strip(c[1]))));
const low = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\(.*?\)/g, '').replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
// таблица как ряды ячеек {t, pad, span}
const rowsRaw = t => [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(c => ({ t: strip(c[2]), pad: /class="pad"/.test(c[1]), span: +((c[1].match(/colspan="(\d+)"/) || [])[1] || 1) })));
// таблица из одной или двух «колонок» по 3 ячейки (предмет | цена | вес) с подзаголовками групп;
// группа относится только к строкам с отступом (class="pad")
function gearTable(html, defSub, onItem) {
  const sub = [defSub, defSub];
  for (const r of rowsRaw(html)) {
    let col = 0, i = 0;
    while (i < r.length) {
      const c = r[i];
      if (c.span >= 3) { sub[col] = c.t; i++; col++; continue; }
      const [n, p, w] = r.slice(i, i + 3); i += 3;
      if (n && p && n.t && !/^предмет$/i.test(n.t)) onItem(n.t, p.t, w ? w.t : '', n.pad ? sub[col] : defSub);
      col++;
    }
  }
}
const weight = s => { const t = String(s).replace(/½/g, '0.5').replace(/¼/g, '0.25').replace(',', '.'); if (/^\s*1\/2/.test(t)) return 0.5; if (/^\s*1\/4/.test(t)) return 0.25; const m = t.match(/(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };
const cost = s => { s = String(s || '').replace(/\.$/, '').replace(/\s+/g, ' ').trim(); return /^[-—–]?$/.test(s) ? '' : s.replace(/(\d)\s(\d{3})/, '$1$2'); };
// «<p><strong>Название.</strong> текст</p>» -> { название: текст }
function descs(s) {
  const m = {};
  for (const x of s.matchAll(/<p>\s*<strong>(?:<em>)?([\s\S]{2,90}?)(?:<\/em>)?<\/strong>([\s\S]*?)<\/p>/g)) {
    const name = strip(x[1]).replace(/\.\s*$/, ''); const text = strip(x[2]); if (text.length > 15) m[low(name)] = text;
  }
  return m;
}
const findDesc = (D, name) => { const n = low(name); if (D[n]) return D[n]; const k = Object.keys(D).find(k => k && (n.startsWith(k) || k.startsWith(n))); return k ? D[k] : ''; };
const slug = s => low(s).replace(/[^a-zа-я0-9]+/g, '-').replace(/^-|-$/g, '');
const items = [], seen = new Set();
const push = it => { it.id = 'item-' + it.cat + '-' + slug(it.name); if (seen.has(it.id)) return; seen.add(it.id); items.push(it); };

/* ---------- оружие ---------- */
{
  const s = rd('96-arms.html'), D = descs(s), [T] = tables(s);
  let kind = 'simple', range = 'melee';
  for (const r of T.slice(1)) {
    if (r.length === 1) { const h = low(r[0]); kind = h.includes('воинск') ? 'martial' : 'simple'; range = h.includes('дальнобойн') ? 'ranged' : 'melee'; continue; }
    const [name, c, d, w, pr] = r; const dm = (d || '').match(/^(\d+(?:к\d+)?)\s*(\S+)?/);
    const propsRaw = (pr || '').replace(/\s+,/g, ',');
    const props = propsRaw === '-' ? [] : propsRaw.split(/,\s*(?![^()]*\))/).map(p => p.replace(/\s*\(.*\)/, '').trim().toLowerCase()).filter(Boolean);
    const vers = (propsRaw.match(/универсальное\s*\((\d+к\d+)\)/i) || [])[1] || '';
    const dist = (propsRaw.match(/дис\.\s*(\d+\/\d+)/i) || [])[1] || '';
    const special = /особое/i.test(propsRaw) ? findDesc(D, name) : '';
    push({ name, cat: 'weapon', cost: cost(c), w: weight(w), kind, range, dmg: dm ? dm[1] : '', type: dm && dm[2] ? dm[2].replace(/ий$/, 'ий') : '', props, vers, dist, desc: special });
  }
  // справка по свойствам оружия (для подсказок в редакторе)
  const P = {}; for (const k of ['боеприпас', 'двуручное', 'досягаемость', 'дистанция', 'лёгкое', 'метательное', 'особое', 'перезарядка', 'тяжёлое', 'универсальное', 'фехтовальное']) { const d = findDesc(D, k); if (d) P[k] = d; }
  module.exports_props = P;
}
/* ---------- доспехи ---------- */
{
  const s = rd('95-armor_and_shields.html'), D = descs(s), [T] = tables(s);
  let kind = 'light';
  for (const r of T.slice(1)) {
    if (r.length === 1) { const h = low(r[0]); kind = h.includes('лёгк') || h.includes('легк') ? 'light' : h.includes('средн') ? 'medium' : h.includes('тяж') ? 'heavy' : 'shield'; continue; }
    const [name, c, ac, st, sth, w] = r;
    const base = +(ac.match(/\d+/) || [0])[0];
    const dexMax = kind === 'light' ? null : kind === 'medium' ? 2 : kind === 'heavy' ? 0 : null;
    push({ name: kind === 'shield' ? name : name.replace(/^(\S+)$/, '$1'), cat: 'armor', cost: cost(c), w: weight(w), kind, ac: base, dexMax, str: +(st.match(/\d+/) || [0])[0], stealth: /помех/i.test(sth || ''), desc: findDesc(D, name) });
  }
}
/* ---------- зелья лечения ---------- */
{
  const s = rd('potion.html'), [T] = tables(s);
  const base = strip((s.match(/itemprop="description">([\s\S]*?)<\/p>/) || [])[1] || '');
  for (const r of T.slice(1)) {
    const name = 'Зелье ' + r[0]; const heal = r[2].replace(/\s/g, '');
    push({ name: name[0].toUpperCase() + name.slice(1), cat: 'potion', cost: cost(r[3]), w: 0.5, rarity: r[1], heal, desc: base + ' Восстанавливает ' + r[2] + ' хитов.' });
  }
}
/* ---------- яды (Руководство мастера и др.) ---------- */
{
  const s = rd('148-poisons.html'), [T] = tables(s);
  const price = {}; for (const r of T.slice(1)) price[low(r[0])] = r[2];
  for (const x of s.matchAll(/<p>\s*<strong><em>(?:<span[^>]*>)?([^<]+?)(?:<\/span>)?\s*\(([^)]+)\)\.?<\/em><\/strong>([\s\S]*?)<\/p>/g)) {
    const name = strip(x[1]), kind = strip(x[2]), text = strip(x[3]);
    const dc = +(text.match(/Сл\s*(\d+)/) || [0])[1] || null;
    const sv = (text.match(/спасброс\S*\s+(Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)/) || [])[1];
    const save = { 'Силы': 'str', 'Ловкости': 'dex', 'Телосложения': 'con', 'Интеллекта': 'int', 'Мудрости': 'wis', 'Харизмы': 'cha' }[sv] || 'con';
    const dmg = (text.match(/(\d+к\d+)\)?\s*урона ядом/) || [])[1] || '';
    const pk = Object.keys(price).find(k => low(name).startsWith(k.replace(/\s*\(.*$/, '')) || k.startsWith(low(name)));
    push({ name, cat: 'poison', cost: cost(pk ? price[pk] : ''), w: 0, kind: kind[0].toUpperCase() + kind.slice(1), dc, save, dmg, type: dmg ? 'яд' : '', effect: text, desc: text });
  }
}
/* ---------- снаряжение ---------- */
{
  const s = rd('98-equipment.html'), D = descs(s);
  for (const t of [...s.matchAll(/<table[\s\S]*?<\/table>/g)].slice(0, 2)) gearTable(t[0], '', (name, c, w, sub) => {
    if (/^зелье лечения/i.test(name)) return; // есть отдельной категорией potion
    push({ name, cat: 'gear', sub, cost: cost(c), w: weight(w), desc: findDesc(D, name) || (/фокусировк|символ/i.test(sub) ? findDesc(D, sub) : '') });
  });
  // наборы снаряжения: «Набор путешественника (10 зм). Включает …»
  const sE = s.replace(/ё/g, 'е');
  for (const k of Object.keys(D).filter(k => k.startsWith('набор '))) {
    const m = sE.match(new RegExp('<strong>(?:<em>)?(' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s/g, '\\s') + '[^<]*?)\\((\\d+\\s*зм)\\)', 'i'));
    const name = m ? strip(m[1]).trim() : k[0].toUpperCase() + k.slice(1);
    push({ name, cat: 'gear', sub: 'Наборы снаряжения', cost: m ? m[2] : '', w: 0, desc: D[k] });
  }
}
/* ---------- инструменты ---------- */
{
  const s = rd('100-tools.html');
  const sec = {}; // описание = первый абзац раздела с заголовком инструмента
  for (const m of s.matchAll(/<h([234])[^>]*>([^<]{2,60})<\/h\1>\s*([\s\S]*?)(?=<h[234]|<table)/g)) {
    const t = toText(m[3]); const k = low(m[2].replace(/\[.*?\]/g, ''));
    if (t.length > 20 && !sec[k]) sec[k] = t;
  }
  const t0 = (s.match(/<table[\s\S]*?<\/table>/) || [''])[0];
  gearTable(t0, 'Инструменты', (name, c, w, sub) => push({ name, cat: 'gear', sub, cost: cost(c), w: weight(w), tool: true, desc: sec[low(name)] || sec[low(sub)] || '' }));
}
items.sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name, 'ru'));
fs.writeFileSync(out, '// Сгенерировано из dnd.su (5e 2014): обычное оружие, доспехи, зелья лечения, яды, снаряжение и инструменты. Без магических предметов.\n// Не редактировать вручную: пересобирается tools/library/items.js\nwindow.LIB = window.LIB || {};\nwindow.LIB.items = ' + JSON.stringify(items) + ';\nwindow.LIB.weaponProps = ' + JSON.stringify(module.exports_props || {}) + ';\n');
const by = {}; items.forEach(i => by[i.cat] = (by[i.cat] || 0) + 1);
const noDesc = items.filter(i => i.cat === 'gear' && !i.desc).length;
fs.writeFileSync(rep, `Предметов: ${items.length}\nПо категориям: ${JSON.stringify(by)}\nСнаряжение без описания (только цена и вес): ${noDesc}\n`);
console.log(fs.readFileSync(rep, 'utf8'));
