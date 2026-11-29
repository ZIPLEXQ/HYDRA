/* Эффекты на себя: временно меняют КД, скорость, максимум хитов или дают бонус к броскам.
   c.effects = [{ id, name, mods: [{ id, k, v }], left: раунды | null, until: 'rest' | '', conc }]
   Шаблон эффекта у заклинания или способности: x.fx = { mods, dur } (концентрация — от заклинания). */
'use strict';

const FX_PRESETS = [
  { name: 'Щит', dur: '1', mods: [['ac', '+5']] },
  { name: 'Щит веры', dur: '100', conc: true, mods: [['ac', '+2']] },
  { name: 'Ускорение', dur: '10', conc: true, mods: [['ac', '+2'], ['speed', '×2'], ['note', 'Преимущество на спасброски Ловкости, доп. действие']] },
  { name: 'Благословение', dur: '10', conc: true, mods: [['atk', '+1к4'], ['save', '+1к4']] },
  { name: 'Длинный шаг', dur: '600', mods: [['speed', '+10']] },
  { name: 'Помощь', dur: '4800', mods: [['hpmax', '+5']] },
  { name: 'Ярость', dur: '10', mods: [['dmg', '+2'], ['note', 'Сопротивление дробящему, колющему, рубящему; преимущество на Силу']] },
  { name: 'Героизм', dur: '10', conc: true, mods: [['note', 'Иммунитет к испугу, временные хиты каждый ход']] },
  { name: 'Невидимость', dur: '600', conc: true, mods: [['note', 'Невидим до атаки или заклинания']] },
  { name: 'Защита от энергии', dur: '600', conc: true, mods: [['note', 'Сопротивление выбранному виду урона']] },
];

// остаток: до 100 раундов — в раундах (ходах), дольше — временем
const fxDurText = e => e.left != null ? (e.left > 100 ? (e.left >= 600 ? Math.round(e.left / 600 * 10) / 10 + ' ч' : Math.round(e.left / 10) + ' мин') : e.left + ' р.') : e.until === 'rest' ? 'до отдыха' : '';
const fxModText = m => m.k === 'note' ? m.v : `${FX_KIND[m.k] || m.k} ${m.v}`;

// добавить эффект из шаблона (заклинание, способность, готовый пример)
function fxAdd(c, name, fx, conc, sid) {
  if (sid) c.effects = c.effects.filter(e => e.sid !== sid);   // повторно — счёт заново
  const mods = (fx.mods || []).filter(m => m.k && String(m.v ?? '').trim());
  if (!mods.length) return '';
  let note = '';
  if (conc) {
    const old = c.effects.filter(e => e.conc);
    if (old.length) { old.forEach(e => fxRemove(c, e.id, true)); note = ` (концентрация на «${old.map(e => e.name).join(', ')}» прервана)`; }
  }
  const d = fx.dur ?? '';
  const e = { id: uid(), name: name || 'Эффект', mods: mods.map(m => ({ id: uid(), k: m.k, v: String(m.v) })), left: /^\d+$/.test(d) ? +d : null, until: d === 'rest' ? 'rest' : '', conc: !!conc, ...(sid ? { sid } : {}) };
  c.effects.push(e);
  // «Помощь» и похожие: рост максимума сразу добавляет столько же текущих хитов
  const up = e.mods.filter(m => m.k === 'hpmax').reduce((s, m) => s + (parseFloat(String(m.v).replace('−', '-')) || 0), 0);
  if (up > 0 && c.hp.cur != null) c.hp.cur += up;
  return `${e.name}: ${e.mods.map(fxModText).join(', ')}${fxDurText(e) ? ' · ' + fxDurText(e) : ''}${note}`;
}
function fxRemove(c, id, quiet) {
  c.effects = c.effects.filter(e => e.id !== id);
  const max = calc(c).val.hpmax;
  if (c.hp.cur != null && c.hp.cur > max) c.hp.cur = max;
  if (c.hp.cur != null && c.hp.cur >= max) c.hp.cur = null;
}
// новый раунд: длительность −1, закончившиеся снимаются
function fxTick(c) {
  const cn = concTick(c);
  const gone = [];
  c.effects.forEach(e => { if (e.left != null) { e.left--; if (e.left <= 0) gone.push(e); } });
  gone.forEach(e => fxRemove(c, e.id, true));
  return [...(cn ? [cn] : []), ...gone.map(e => e.name)];
}
// отдых: короткий снимает всё до часа и «до отдыха», долгий — всё, кроме «пока не уберу»
function fxRest(c, kind) {
  concRest(c, kind);
  const gone = c.effects.filter(e => e.until === 'rest' || (e.left != null && (kind === 'long' || e.left <= 600)));
  gone.forEach(e => fxRemove(c, e.id, true));
}

/* ---------- полоска эффектов в «Бою» ---------- */
function fxStripHtml(c) {
  return `<div class="fx-strip">
    <span class="lbl">${ic('sparkles')} Эффекты</span>
    ${fxChips(c)}
    <button class="ph-add fx-addb" data-act="fx-add">${ic('plus')}Эффект</button>
  </div>`;
}
function fxChips(c) {
  return `${c.effects.map(e => `<span class="fx-chip${e.conc ? ' conc' : ''}" title="${esc(e.mods.map(fxModText).join('\n'))}">
      <b>${esc(e.name)}</b><span>${esc(e.mods.filter(m => m.k !== 'note').map(fxModText).join(' · ') || e.mods.map(fxModText).join(' · '))}</span>
      ${fxDurText(e) ? `<em>${fxDurText(e)}</em>` : ''}${e.conc ? '<i title="Концентрация">К</i>' : ''}
      <button class="icon" data-act="fx-del" data-v="${e.id}" title="Снять эффект">${ic('x')}</button></span>`).join('')}`;
}

/* ---------- редактор эффекта у заклинания / способности ---------- */
function fxFields(p, x) {
  const fx = x.fx || { mods: [], dur: '10' };
  return `<div class="wide fx-ed"><span class="lbl">${ic('sparkles')} Эффект на себя</span>
    ${(fx.mods || []).map(m => `<span class="fx-mod">${sel(p + 'fx.mods.' + m.id + '.k', m.k, FX_KINDS)}${fld(p + 'fx.mods.' + m.id + '.v', m.v, 'sm', m.k === 'note' ? 'Что даёт' : '+2')}<button class="icon" data-act="fx-mod-del" data-v="${p}" data-n="${m.id}" title="Убрать">${ic('x')}</button></span>`).join('')}
    <button class="ph-add" data-act="fx-mod-add" data-v="${p}" title="КД, скорость, макс. хиты, бонус к атакам…">${ic('plus')}Изменение</button>
    ${(fx.mods || []).length ? `<label class="fx-dur"><span>Длится</span>${sel(p + 'fx.dur', fx.dur ?? '10', FX_DUR)}</label>` : ''}
  </div>`;
}
const pathObj = p => { const ps = p.replace(/\.$/, '').split('.'); let o = App.cur; for (const k of ps) o = Array.isArray(o) ? o.find(x => x.id === k) : o[k]; return o; };

/* ---------- окно «+ Эффект»: готовые примеры и свой ---------- */
function fxPicker(anchor) {
  const c = App.cur, st = { k: 'ac', dur: '10' };
  popover(anchor, 'pk fxp', () => `
    <div class="pk-h">Эффект на себя</div>
    <div class="pk-body">
      <div class="stk-g">Готовые</div>
      ${FX_PRESETS.map((x, i) => `<button class="tm-opt" data-fxp="${i}"><b>${esc(x.name)}${x.conc ? ' <span class="tag">К</span>' : ''}</b><small>${esc(x.mods.map(([k, v]) => fxModText({ k, v })).join(' · '))} · ${FX_DUR.find(d => d[0] === x.dur)?.[1] || ''}</small></button>`).join('')}
      <div class="stk-g">Свой</div>
      <div class="fxp-own">
        <input id="fxp-n" placeholder="Название" autocomplete="off">
        <div class="cc-row">${sel('', st.k, FX_KINDS).replace('<select ', '<select id="fxp-k" ')}<input id="fxp-v" class="sm" placeholder="+2" autocomplete="off"></div>
        <div class="cc-row">${sel('', st.dur, FX_DUR).replace('<select ', '<select id="fxp-d" ')}<label class="chk"><input type="checkbox" id="fxp-c"><span>Концентрация</span></label></div>
        <button class="primary" data-fxown="1">${ic('plus')}Добавить</button>
      </div>
    </div>`, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    let msg = '';
    if (b.dataset.fxp != null) { const x = FX_PRESETS[+b.dataset.fxp]; App.snap(''); msg = fxAdd(c, x.name, { dur: x.dur, mods: x.mods.map(([k, v]) => ({ k, v })) }, x.conc); }
    if (b.dataset.fxown) {
      const v = $('#fxp-v').value.trim(); if (!v) { $('#fxp-v').focus(); return; }
      App.snap(''); msg = fxAdd(c, $('#fxp-n').value.trim() || 'Эффект', { dur: $('#fxp-d').value, mods: [{ k: $('#fxp-k').value, v }] }, $('#fxp-c').checked);
    }
    if (!msg) return;
    App._undo.msg = 'Эффект: ' + msg;
    p.close(); App.touch(); App.render();
  });
}

Object.assign(ACTS, {
  'fx-add'(b) { fxPicker(b); return 'keep'; },
  'fx-del'(b) { const e = App.cur.effects.find(x => x.id === b.dataset.v); App.snap(`Эффект «${e?.name || ''}» снят`); fxRemove(App.cur, b.dataset.v); if (e?.conc) App.cur.conc = null; },
  'fx-mod-add'(b) { const x = pathObj(b.dataset.v); if (!x) return; x.fx ||= { mods: [], dur: '10' }; x.fx.mods.push({ id: uid(), k: 'ac', v: '' }); App.focusNew = b.dataset.v + 'fx.mods.' + x.fx.mods.at(-1).id + '.v'; },
  'fx-mod-del'(b) { const x = pathObj(b.dataset.v); if (x?.fx) x.fx.mods = x.fx.mods.filter(m => m.id !== b.dataset.n); },
});
