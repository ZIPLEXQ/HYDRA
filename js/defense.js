/* Защита: сопротивления, иммунитеты и уязвимости к урону, иммунитет к состояниям.
   c.def = { res: [вид урона], imm: [...], vul: [...], cimm: [состояние] }
   Видно в «Бою» (строка «Защита») и в панели состояний (иммунные состояния помечены). */
'use strict';

const DEF_KINDS = [['res', 'Сопротивление', 'Сопр.'], ['imm', 'Иммунитет', 'Иммун.'], ['vul', 'Уязвимость', 'Уязв.']];
const DEF_DMG = [...DMG_TYPES.map(([n, s, col]) => [n, s, col]), ['немагическое оружие', 'немаг. оружие', '#c9c5bd']];
const DEF_HINT = { 'немагическое оружие': 'Дробящий, колющий и рубящий урон от немагических атак' };
const defOf = c => { const d = c.def ||= {}; for (const k of ['res', 'imm', 'vul', 'cimm']) d[k] ||= []; return d; };
const defKindOf = (c, n) => DEF_KINDS.find(([k]) => defOf(c)[k].includes(n))?.[0] || '';
const defCount = c => { const d = defOf(c); return d.res.length + d.imm.length + d.vul.length + d.cimm.length; };

function defStripHtml(c) {
  return `<div class="def-strip">
    <span class="lbl">${ic('shield')} Защита</span><span class="df-list">${defChips(c)}</span>
    <button class="ph-add df-addb" data-act="def" title="Сопротивления, иммунитеты и уязвимости">${ic(defCount(c) ? 'edit' : 'plus')}${defCount(c) ? '' : 'Сопротивления'}</button>
  </div>`;
}
function defChips(c) {
  const o = defOf(c), f = App.R?.def || {}, d = {};
  for (const k of ['res', 'imm', 'vul', 'cimm']) d[k] = [...new Set([...o[k], ...(f[k] || [])])];
  const defCount = () => d.res.length + d.imm.length + d.vul.length + d.cimm.length;
  const chip = (n, k) => { const t = DEF_DMG.find(x => x[0] === n); return `<span class="df-chip df-${k}" style="--dc:${t?.[2] || '#c9c5bd'}" title="${esc(DEF_KINDS.find(x => x[0] === k)[1] + ': ' + (DEF_HINT[n] || n))}">${esc(t?.[1] || n)}</span>`; };
  const grp = (k, label) => d[k].length ? `<span class="df-g"><i>${label}</i>${d[k].map(n => chip(n, k)).join('')}</span>` : '';
  if (!defCount(c)) return '<span class="pf-none">—</span>';
  return `${DEF_KINDS.map(([k, , s]) => grp(k, s)).join('')}
    ${d.cimm.length ? `<span class="df-g"><i>Иммун. к</i>${d.cimm.map(n => `<span class="df-chip df-c" title="Иммунитет к состоянию">${esc(n)}</span>`).join('')}</span>` : ''}`;
}

function defPicker(anchor) {
  const c = App.cur, d = defOf(c);
  // обновляем только значки: кнопка-якорь окна остаётся на месте
  const upd = () => { App.touch(); const l = $('#sheet .df-list'); if (l) l.innerHTML = defChips(c); const a = $('#sheet .df-addb'); if (a) a.innerHTML = ic(defCount(c) ? 'edit' : 'plus'); defMarkConds(); };
  popover(anchor, 'pk defp', () => `
    <div class="pk-h">Защита <small>· повторный щелчок снимает</small></div>
    <div class="pk-body">
      <div class="stk-g">Урон</div>
      <div class="df-grid">${DEF_DMG.map(([n, s, col]) => { const cur = defKindOf(c, n); return `<div class="df-row" title="${esc(DEF_HINT[n] || '')}"><b style="--dc:${col}">${esc(n)}</b><span class="seg">${DEF_KINDS.map(([k, , sh]) => `<button class="df-k df-${k}${cur === k ? ' on' : ''}" data-dk="${k}" data-dn="${esc(n)}">${sh}</button>`).join('')}</span></div>`; }).join('')}</div>
      <div class="stk-g">Иммунитет к состояниям</div>
      <div class="df-conds">${CONDITIONS.map(n => `<button class="df-cb${d.cimm.includes(n) ? ' on' : ''}" data-dc="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    </div>`,
  (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.dk) {
      const n = b.dataset.dn, k = b.dataset.dk, was = defKindOf(c, n);
      for (const [x] of DEF_KINDS) d[x] = d[x].filter(y => y !== n);
      if (was !== k) d[k].push(n);
    } else if (b.dataset.dc) { const n = b.dataset.dc, i = d.cimm.indexOf(n); i >= 0 ? d.cimm.splice(i, 1) : d.cimm.push(n); }
    else return;
    p.redraw(); upd();
  });
}

// в панели состояний: иммунные состояния помечены и подписаны
function defMarkConds() {
  const d = defOf(App.cur);
  for (const b of $$('#sheet .cond')) { const on = d.cimm.includes(b.dataset.v); b.classList.toggle('imm', on); b.title = on ? 'Иммунитет: это состояние на персонажа не действует' : ''; }
}

ACTS.def = b => { defPicker(b); return 'keep'; };
