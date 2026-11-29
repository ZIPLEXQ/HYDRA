// Parse dnd.su class pages -> data/classes.js  (usage: node classes.js <htmlDir> <out.js> <report.txt>)
// Scope: core classes -> only official subclasses (before the "Unearthed Arcana & Unofficial" block);
//        homebrew classes (/homebrew/class/) -> everything.
const fs = require('fs'), path = require('path');
const [dir, out, rep] = process.argv.slice(2);
const HB = new Set(['195', '202', '208', '277', '382', '389', '391', '395', '401', '403', '419', '472']);
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const strip = s => ent(s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
function toText(h) {
  h = h.replace(/<span class="content-switch[\s\S]*?<\/span>\s*<\/span>\s*<\/span>/g, '')
    .replace(/<tr[^>]*>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<li[^>]*>/g, '\n• ')
    .replace(/<h\d[^>]*>/g, '\n\n### ').replace(/<\/(p|div|h\d|ul|ol|table)>/g, '\n\n').replace(/<br\s*\/?>/g, '\n');
  return ent(h.replace(/<[^>]+>/g, '')).split('\n').map(l => l.replace(/[ \t]+/g, ' ').replace(/\s*\|\s*$/, '').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n\n•/g, '\n•').trim();
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s;
// level line right after a heading: <p><em ...>3-й уровень, <span>опциональное</span> умение ...</em></p>
function lvlLine(body, at) {
  const seg = body.slice(at, at + 700);
  const pm = seg.match(/^\s*(?:<br\s*\/?>\s*)*<p[^>]*>([\s\S]*?)<\/p>/);
  if (!pm) return null;
  const t = strip(pm[1]); const m = t.match(/^(\d+)(?:-[йиг])?\s+уровень/);
  return m ? { lvl: +m[1], optional: /опциональн/i.test(t), len: pm[0].length } : null;
}
const pick = ({ name, lvl, desc, optional }) => optional ? { name, lvl, desc, optional } : { name, lvl, desc };
const report = [];
const classes = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort((a, b) => parseInt(a) - parseInt(b))) {
  const num = f.split('-')[0], homebrew = HB.has(num);
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  const a = s.indexOf('<h2 class="card-title"'), b = s.indexOf('<section class="comments-block');
  const body = s.slice(a, b > a ? b : undefined);
  const title = strip((body.match(/<h2 class="card-title"[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || '');
  const tm = title.match(/^(.*?)\s*\[(.*?)\]/) || [, title, ''];
  const uo = body.indexOf("id='unofficial'");
  // --- headings index ---
  const heads = [...body.matchAll(/<h([234])([^>]*)>([\s\S]*?)<\/h\1>/g)].map(m => ({ i: m.index, end: m.index + m[0].length, lv: +m[1], cls: m[2], id: (m[3].match(/id='([^']*)'/) || [])[1] || '', text: strip(m[3]) }));
  for (const h of heads) { const L = h.lv >= 3 && lvlLine(body, h.end); if (L) h.feat = L; }
  const nextHead = (i, pred) => { const h = heads.find(h => h.i > i && pred(h)); return h ? h.i : body.length; };
  // --- basics ---
  const p = n => { const r = body.match(new RegExp('<strong>\\s*' + n + ':?\\s*</strong>:?([\\s\\S]*?)</p>')); return r ? strip(r[1]).replace(/^:\s*/, '') : ''; };
  const hd = (p('Кость Хитов') || p('Кость хитов')).match(/к(\d+)/);
  const cls = {
    id: 'dndsu-class-' + f.replace('.html', ''), name: tm[1].trim(), en: tm[2].trim(), homebrew,
    url: 'https://dnd.su/' + (homebrew ? 'homebrew/' : '') + 'class/' + f.replace('.html', '') + '/',
    hitDie: hd ? +hd[1] : null, hpFirst: p('Хиты на 1 уровне'), hpNext: p('Хиты на следующих уровнях'),
    armor: p('Доспехи'), weapons: p('Оружие'), tools: p('Инструменты'), saves: p('Спасброски'), skills: p('Навыки'),
  };
  const eq = body.match(/СНАРЯЖЕНИЕ<\/h\d>([\s\S]*?)(?=<h[234]|<\/span>\s*<\/div>)/i);
  if (eq) cls.equipment = toText(eq[1]);
  // --- class table ---
  const tb = body.match(/<table class="class_table">([\s\S]*?)<\/table>/) || [...body.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)].find(m => /Уровень/.test(m[1]) && /(БМ|Бонус)/.test(m[1]) && /<td[^>]*>\s*20\s*<\/td>/.test(m[1]));
  if (tb) {
    const rows = [...tb[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => strip(c[1].replace(/<span class="short[\s\S]*?<\/span>/g, ''))));
    let fd = rows.findIndex(r => /^\d+$/.test(r[0]) && /^\+\d/.test(r[1] || '')); if (fd < 0) fd = 0;
    const hrows = rows.slice(0, fd), data = rows.slice(fd).filter(r => /^\d+$/.test(r[0]));
    const hdr = (hrows.find(r => /Уровень/i.test(r[0] || '')) || hrows[0] || []).slice();
    const slotRow = hrows.find(r => r.length && r.every(c => /^\d$/.test(c)));
    if (slotRow) { const k = hdr.findIndex(h => /Ячейк/i.test(h)); if (k >= 0) hdr.splice(k, 1, ...slotRow.map(x => 'Ячейки ' + x)); }
    const width = data[0] ? data[0].length : hdr.length; while (hdr.length < width) hdr.push('');
    cls.table = { cols: hdr, rows: data };
    const slotIdx = hdr.map((h, i) => [/^Ячейки \d$/.test(h), i]).filter(x => x[0]).map(x => x[1]);
    const num0 = v => +v || 0;
    if (slotIdx.length) cls.slots = data.map(r => slotIdx.map(i => num0(r[i])));
    const pk = hdr.findIndex(h => /Ячейки ?заклинаний$/i.test(h)), pl = hdr.findIndex(h => /Уровень ?ячеек/i.test(h));
    if (pk >= 0 && pl >= 0) cls.pactSlots = data.map(r => ({ n: num0(r[pk]), lvl: num0(r[pl]) }));
    const ci = hdr.findIndex(h => /заговоры/i.test(h)); if (ci >= 0) cls.cantripsKnown = data.map(r => num0(r[ci]));
    const si = hdr.findIndex(h => /Известные ?заклинания/i.test(h)); if (si >= 0) cls.spellsKnown = data.map(r => num0(r[si]));
  }
  // --- features: heading followed by a level line; text runs to the next feature or h2 ---
  const feats = heads.filter(h => h.feat).map(h => {
    const ft = { i: h.i, name: cap(h.text), lvl: h.feat.lvl, desc: toText(body.slice(h.end + h.feat.len, nextHead(h.i, x => x.lv === 2 || x.feat))) };
    if (h.feat.optional) ft.optional = true; return ft;
  });
  // --- subclasses: h2 "hide-next" blocks containing level features ---
  const subs = [];
  const sh = heads.filter(h => h.lv === 2 && /hide-next/.test(h.cls) && !/predyst|backstory|advanced-background|Углублённая предыстория/i.test(h.id + h.text));
  // a block (subclass/option) ends at the next h2, or at the next feature styled like the class features
  // when the block's own features use a different heading style
  const style = x => x.lv + '|' + ((x.cls.match(/underlined|smallSectionTitle/i) || [''])[0].toLowerCase());
  const cfStart = (heads.find(h => /Классовые умения/i.test(h.text)) || { i: 0 }).i;
  const cf = heads.find(h => h.feat && h.i > cfStart); const cfStyle = cf ? style(cf) : '';
  const blockEnd = h => {
    if (!homebrew) return nextHead(h.i, x => x.lv === 2 || (x.feat && /underlined/.test(x.cls)));
    const n2 = nextHead(h.i, x => x.lv === 2); const first = heads.find(x => x.i > h.i && x.i < n2 && x.feat); const own = first ? style(first) : '';
    // option block (e.g. fighting styles: plain sub-headings, then a class feature) -> ends at that feature
    if (first && own === cfStyle && heads.some(x => x.i > h.i && x.i < first.i && x.lv >= 3)) return first.i;
    return nextHead(h.i, x => x.lv === 2 || (x.feat && own !== cfStyle && style(x) === cfStyle));
  };
  for (let k = 0; k < sh.length; k++) {
    const h = sh[k], end = blockEnd(h);
    const inner = feats.filter(ft => ft.i > h.i && ft.i < end);
    if (!inner.length) continue;
    inner.forEach(ft => ft.sub = true);
    const unoff = !homebrew && uo > 0 && h.i > uo;
    const src = (body.slice(h.end, h.end + 600).match(/Источник:\s*«([^»]*)»/) || [])[1] || (homebrew || unoff ? 'Homebrew' : "Player's Handbook");
    // группа для зала подклассов: официальные / Unearthed Arcana / сторонние книги / Homebrew
    const group = !unoff ? (homebrew ? 'Homebrew-класс' : 'Официальные') : (/unearthed arcana/i.test(src) || /^ua./.test(h.id)) ? 'Unearthed Arcana' : (/^hb./.test(h.id) || src === 'Homebrew') ? 'Homebrew' : 'Сторонние книги';
    const intro = toText(body.slice(h.end, inner[0].i)).replace(/^Источник:[^\n]*\n*/, '');
    subs.push({ id: cls.id + '-' + (h.id || k), name: h.text, src, group, intro, features: inner.map(pick) });
  }
  cls.features = feats.filter(ft => !ft.sub && (uo < 0 || ft.i < uo)).map(pick);
  // --- option blocks (invocations, maneuvers, spell lists...) = h2 hide-next without level features ---
  cls.options = sh.filter(h => (uo < 0 || h.i < uo) && !feats.some(ft => ft.i > h.i && ft.i < blockEnd(h)))
    .map(h => ({ name: h.text, desc: toText(body.slice(h.end, nextHead(h.i, x => x.lv === 2))) })).filter(o => o.desc.length > 40);
  cls.subclasses = subs;
  classes.push(cls);
  report.push(`${cls.name}${homebrew ? ' [HB]' : ''}: к${cls.hitDie} · умений ${cls.features.length} · подклассов ${subs.length} · опций ${cls.options.length}${cls.slots ? ' · ячейки' : ''}${cls.pactSlots ? ' · ячейки договора' : ''}`);
}
fs.writeFileSync(out, '// Сгенерировано из dnd.su (5e 2014). Не редактировать вручную: пересобирается скриптом.\nwindow.LIB = window.LIB || {};\nwindow.LIB.classes = ' + JSON.stringify(classes) + ';\n');
const tot = classes.reduce((n, c) => n + c.subclasses.length, 0);
fs.writeFileSync(rep, `Классов: ${classes.length}, подклассов: ${tot}\n` + report.join('\n') + '\n');
console.log(fs.readFileSync(rep, 'utf8'));
