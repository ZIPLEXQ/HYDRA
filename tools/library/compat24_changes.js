/* Все правки подклассов 2014 в классах 2024 для проверки: снятые умения, перенос на 3-й уровень, переименования.
   node tools/library/compat24_changes.js > tools/library/rep_compat24_changes.md */
'use strict';
global.window = global;
require('../../data/classes.js'); require('../../data/lib24.js');
const { compat24Superseded, COMPAT24 } = require('../../js/compat24.js');
const C14 = window.LIB.classes, C24 = window.LIB24.classes, low = s => String(s).toLowerCase().replace(/ё/g, 'е');
const drop = [], shift = [], ren = {};
const dmgOf = d => (String(d).match(/(\d+к\d+)\s+(урона\s+)?(\S+\s+)?(огнём|холодом|звуком|электричеством|излучением|некротической энергией|ядом|кислотой|психической энергией|силовым полем|колющего|рубящего|дробящего|урона того же вида)?/) || []).slice(0, 5).filter(Boolean)[0] || '';
for (const k of C24) {
  const o = C14.find(x => !x.homebrew && x.en === k.en); if (!o) continue;
  const names = new Set(k.subclasses.map(s => low(s.name)));
  for (const s of o.subclasses) {
    if (names.has(low(s.name)) || compat24Superseded(s, k)) continue;
    const sub = s.group === 'Официальные' ? s.name : `${s.name} (${s.group})`;
    for (const f of s.features) {
      const d = COMPAT24.DROP.find(x => (!x.class || x.class === k.en) && x.name.test(f.name.trim()));
      if (d) {
        // фраза про урон из текста 2014 — как есть, без пересказа
        const t = String(f.desc).replace(/\s+/g, ' '), mod = /модификатор Мудрости/.test(t);
        const sent = (t.split(/(?<=\.)\s+/).find(x => /урон/.test(x) && /\dк\d|вид/.test(x)) || '').replace(/^Один раз[^,]*,[^,]*, вы можете (дополнительно )?(нанести|причинить) цели (дополнительно )?/, '').replace(/\|/g, '/');
        drop.push([k.name, sub, f.name, f.lvl, mod ? 'модификатор Мудрости к урону заговоров жреца' : sent.slice(0, 160)]); continue;
      }
      if (f.lvl < 3) shift.push([k.name, sub, f.name, f.lvl]);
      for (const r of COMPAT24.RENAME) {
        if (r.class && r.class !== k.en) continue; r.re.lastIndex = 0;
        const n = ((f.name + '\n' + f.desc).match(r.re) || []).length; r.re.lastIndex = 0; if (!n) continue;
        const key = r.why.replace(/ \(.*\)$/, ''); (ren[key] ||= []).push(`${sub} — ${f.name}`);
      }
    }
  }
}
const L = [];
L.push(`# Правки подклассов 2014 на правилах 2024`, '', `Снято умений: ${drop.length}. Перенесено на 3-й уровень: ${shift.length}. Переименований: ${Object.values(ren).reduce((a, b) => a + b.length, 0)}.`, '');
L.push('## Снято (дубль умения класса 2024 «Благословленные удары», 7-й уровень)', '', '| Класс | Подкласс | Умение | Ур. 2014 | Что давало в 2014 |', '| --- | --- | --- | --- | --- |');
drop.forEach(r => L.push(`| ${r.join(' | ')} |`));
L.push('', '## Перенесено с 1–2-го уровня на 3-й', '', '| Класс | Подкласс | Умение | Ур. 2014 → 2024 |', '| --- | --- | --- | --- |');
shift.forEach(r => L.push(`| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} → 3 |`));
L.push('', '## Переименования в тексте (механика не меняется)', '');
for (const [k, v] of Object.entries(ren)) { L.push(`### ${k} — ${v.length}`, '', v.map(x => '- ' + x).join('\n'), ''); }
console.log(L.join('\n'));
