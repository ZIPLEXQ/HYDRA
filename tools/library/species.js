/* Виды и черты 2024 для листа персонажа: node tools/library/species.js [data/lib24.js]
   Берёт виды из готовой библиотеки, девять видов SRD 5.2.1 заменяет своими текстами (srd-species-ru.js), у остальных
   убирает повторы черт и добавляет числа для листа. Чертам (feats) добавляет прибавку к характеристике из текста и
   постоянные числа (feats-num.js): f.up = { of, cap, n, save }, f.perm = [изменения], f.pick = { n, of }. Можно запускать повторно: результат не меняется.
   data24.js вызывает apply() сам, поэтому полная пересборка библиотеки ничего не теряет.

   Вид в библиотеке: { id, name, en, src, group, type, size, speed, url, lic, sum, ab, skill{n,of,opt}, feat, traits[], line }
   Черта: { name, desc, lvl, type, max, reset, roll, rollL, rollAdd, rollFx, fx, perm[], sp[[уровень, id, раз]], line, sk, feat, cut }
   line:  { t, ask, ab, opts: [{ k, name, desc, dmg, speed, src, as, race, skip, cut, …поля черты }] } */
'use strict';
const fs = require('fs'), path = require('path');
const { SRD, MORE } = require('./srd-species-ru.js'), { PERM, PICK, upOf } = require('./feats-num.js');

function apply(D, say = () => {}) {
  const spell = en => { const s = D.spells.find(x => x.en.toLowerCase() === en.toLowerCase()); if (!s) throw new Error('Нет заклинания ' + en); return s; };
  const feat = en => { const f = D.feats.find(x => x.en === en); if (!f) throw new Error('Нет черты ' + en); return f; };
  const text = s => String(s || '').replace(/\{([^}]+)\}/g, (_, n) => '«' + spell(n).name + '»').replace(/\[([^\]]+)\]/g, (_, n) => '«' + feat(n).name + '»');
  const mod = ([k, v, t, on]) => ({ k, v, ...(t ? { t } : {}), ...(on ? { if: on } : {}) });
  // поля черты: одни и те же у черты и у варианта
  const mech = t => {
    const o = {};
    if (t.lvl) o.lvl = t.lvl; if (t.type) o.type = t.type;
    if (t.max) { o.max = t.max; o.reset = t.reset || 'long'; }
    if (Array.isArray(t.roll)) { o.rollL = t.roll; o.roll = t.roll[0][1]; } else if (t.roll) o.roll = t.roll;
    if (t.add) o.rollAdd = t.add; if (t.rfx) o.rollFx = t.rfx;
    if (t.fx) o.fx = { dur: t.fx.dur, mods: t.fx.mods.map(mod) };
    if (t.on) o.perm = t.on.map(mod);
    if (t.sp) o.sp = t.sp.map(([l, en, free]) => { const s = spell(en); if (!!s.lvl !== !!free) throw new Error(`${en}: ${s.lvl} круг, а без ячейки ${free || 'нет'}`); return free ? [l, s.id, free] : [l, s.id]; });
    for (const k of ['line', 'sk', 'feat', 'cut']) if (t[k]) o[k] = 1;
    return o;
  };
  const lineOf = l => l && { t: l.t, ask: l.ask, ...(l.ab ? { ab: 1 } : {}), opts: l.opts.map(o => ({ k: o.k, name: o.n, desc: text(o.d), ...(o.dmg ? { dmg: o.dmg } : {}), ...(o.speed ? { speed: o.speed } : {}), ...(o.src ? { src: o.src } : {}), ...(o.as ? { as: o.as === 1 ? o.n : o.as } : {}), ...(o.race ? { race: o.race === 1 ? o.n : o.race } : {}), ...(o.skip ? { skip: 1 } : {}), ...mech(o) })) };
  const base = s => ({ id: s.id, name: s.name, en: s.en, src: s.src, group: s.group, type: s.type, size: s.size, speed: s.speed, url: s.url });

  for (const en of [...Object.keys(SRD), ...Object.keys(MORE)]) if (!D.species.some(s => s.en === en)) say(`! нет вида ${en}`);
  D.species = D.species.map(s => {
    const own = SRD[s.en], x = own || MORE[s.en]; if (!x) { say(`! ${s.name}: нет разметки`); return s; }
    const o = base(s), extra = { ...(x.sum ? { sum: x.sum } : {}), ...(x.skill ? { skill: x.skill } : {}), ...(x.feat ? { feat: x.feat } : {}), ...(x.ab ? { ab: x.ab } : {}), ...(x.line ? { line: lineOf(x.line) } : {}) };
    if (own) { o.size = s.size.replace(/рост около /g, 'рост ').replace(/(\d)-(\d)/g, '$1–$2').replace(/; выберите.*$/, ', на выбор'); return { ...o, lic: 'srd', ...extra, traits: x.traits.map(t => ({ name: t.n, desc: text(t.d), ...mech(t) })) }; }
    const seen = new Set(), traits = [];
    for (const t of s.traits) {
      if ((x.drop || []).includes(t.name) || seen.has(t.name + t.desc)) continue; seen.add(t.name + t.desc);
      const m = x.t[t.name] || Object.values(x.t).find(y => y.name === t.name) || {}, r = { name: m.name || t.name, desc: t.desc, ...mech(m) };
      const v = /^Тёмное зрение$/.test(t.name) && t.desc.match(/(\d+) фут/); if (v) r.perm = [{ k: 'vis_dark', v: v[1] }];
      traits.push(r);
    }
    if (x.add) traits.unshift({ name: x.add.n, desc: text(x.add.d), ...mech(x.add) });
    for (const n of Object.keys(x.t)) if (!s.traits.some(t => t.name === n || t.name === x.t[n].name)) say(`! ${s.name}: нет черты «${n}»`);
    return { ...o, ...extra, traits };
  });
  // проверка: выбор есть там, где о нём сказано
  for (const s of D.species) {
    const n = k => s.traits.filter(t => t[k]).length;
    if (!!s.line !== (n('line') === 1) || (s.line && s.traits.find(t => t.line)?.name !== s.line.t)) say(`! ${s.name}: вариант и черта не сходятся`);
    if (!!s.skill !== (n('sk') === 1)) say(`! ${s.name}: навык и черта не сходятся`);
    const magic = s.traits.some(t => t.sp) || !!s.line?.opts.some(o => o.sp); if (magic !== !!(s.ab || s.line?.ab)) say(`! ${s.name}: заклинания без характеристики`);
    const names = s.traits.map(t => t.name); if (new Set(names).size !== names.length) say(`! ${s.name}: повтор черт ${names.join(', ')}`);
    for (const t of s.traits) if (/[:：]$/.test(t.desc.trim()) && !t.cut) say(`! ${s.name}: «${t.name}» обрывается`);
  }
  // черты: прибавка к характеристике и постоянные числа
  for (const en of [...Object.keys(PERM), ...Object.keys(PICK)]) feat(en);
  for (const f of D.feats) {
    delete f.up; delete f.perm; delete f.pick;
    const up = upOf(f.desc); if (up) f.up = up; else if (/^Повышение характеристики/m.test(f.desc)) say(`! ${f.name}: прибавка не разобрана`);
    if (PERM[f.en]) f.perm = PERM[f.en].map(mod); if (PICK[f.en]) f.pick = PICK[f.en];
  }
  return D;
}
module.exports = { apply };

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, '../../data/lib24.js'), src = fs.readFileSync(file, 'utf8');
  const at = src.indexOf('window.LIB24 = '), D = JSON.parse(src.slice(at + 15).trim().replace(/;$/, ''));
  apply(D, m => console.log(m));
  const out = src.slice(0, at + 15) + JSON.stringify(D) + ';\n';
  if (out !== src) fs.writeFileSync(file, out);
  console.log(`Черт с прибавкой: ${D.feats.filter(f => f.up).length}, с постоянными числами: ${D.feats.filter(f => f.perm || f.pick).length} из ${D.feats.length}`);
  console.log(`Видов: ${D.species.length}, своих текстов: ${D.species.filter(s => s.lic).length}, черт: ${D.species.reduce((n, s) => n + s.traits.length, 0)}, вариантов: ${D.species.reduce((n, s) => n + (s.line?.opts.length || 0), 0)}, обрывов: ${D.species.reduce((n, s) => n + s.traits.filter(t => t.cut).length, 0)}; файл ${out === src ? 'не изменился' : 'записан, ' + Math.round(out.length / 1024) + ' тыс. знаков'}`);
}
