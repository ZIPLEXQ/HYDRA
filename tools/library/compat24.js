/* Отчёт: подклассы 2014 в классах 2024 — что скрыто (есть версия 2024), что адаптировано, что проверить с Мастером.
   node tools/library/compat24.js > tools/library/rep_compat24.md */
'use strict';
global.window = global;
require('../../data/classes.js'); require('../../data/lib24.js');
const { compat24Adapt, compat24Superseded } = require('../../js/compat24.js');
const C14 = window.LIB.classes, C24 = window.LIB24.classes, low = s => String(s).toLowerCase().replace(/ё/g, 'е');
const out = ['# Подклассы 2014 на правилах 2024', ''];
let nHide = 0, nOk = 0, nChk = 0;
for (const k of C24) {
  const o = C14.find(x => !x.homebrew && x.en === k.en); if (!o) continue;
  const names = new Set(k.subclasses.map(s => low(s.name)));
  const hidden = o.subclasses.filter(s => names.has(low(s.name)) || compat24Superseded(s, k));
  const rest = o.subclasses.filter(s => !hidden.includes(s) && s.group === 'Официальные').map(s => compat24Adapt(s, k));
  nHide += hidden.filter(s => s.group === 'Официальные').length;
  out.push(`## ${k.name}`, `Скрыты (есть в 2024): ${hidden.filter(s => s.group === 'Официальные').map(s => s.name).join(', ') || '—'}`, '');
  for (const s of rest) {
    if (s.compat.check.length) nChk++; else nOk++;
    out.push(`- **${s.name}** — ${s.compat.check.length ? 'проверить' : 'готов'}${s.compat.fixed.length ? '. Исправлено: ' + s.compat.fixed.join('; ') : ''}`);
    s.compat.check.forEach(c => out.push(`  - ⚠ ${c}`));
  }
  out.push('');
}
out.splice(1, 0, `Официальных подклассов 2014: скрыто ${nHide}, адаптировано без вопросов ${nOk}, с пометкой «проверить» ${nChk}.`, '');
console.log(out.join('\n'));
