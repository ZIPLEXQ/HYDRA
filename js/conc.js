/* Концентрация на заклинании.
   c.conc = { name, sid, left: раунды | null, total }. Ставится при «Сотворить» у заклинания с концентрацией,
   новое заклинание с концентрацией прерывает старое. Раунд — минус один; 0 хитов, отдых или × — конец.
   Видно: полоса в «Бою» и «Заклинаниях», строка в «Эффектах и защите», подсветка заклинания. */
'use strict';

// длительность заклинания → раунды (1 раунд = 6 секунд); «мгновенно», «пока не рассеется» → null
function concRounds(dur) {
  const t = String(dur || '').toLowerCase();
  const n = parseFloat(((t.match(/(\d+(?:[.,]\d+)?)/) || [])[1] || '1').replace(',', '.'));
  if (/раунд/.test(t)) return Math.round(n);
  if (/минут/.test(t)) return Math.round(n * 10);
  if (/час/.test(t)) return Math.round(n * 600);
  if (/(день|дн|сут)/.test(t)) return Math.round(n * 14400);
  return null;
}
const concTime = r => r < 10 ? '' : r < 600 ? `≈ ${Math.ceil(r / 10)} мин` : `≈ ${+(r / 600).toFixed(1)} ч`;
const concLeft = k => k.left == null ? 'до конца' : `${k.left} р.`;

function concStart(c, s) {
  const old = c.conc?.name;
  concDrop(c);
  const left = concRounds(s.dur);
  c.conc = { name: s.name || 'Заклинание', sid: s.id, left, total: left };
  return old && old !== c.conc.name ? ` · концентрация на «${old}» прервана` : '';
}
// конец концентрации: снимаются и эффекты с концентрацией
function concDrop(c) {
  c.conc = null;
  (c.effects || []).filter(e => e.conc).forEach(e => fxRemove(c, e.id, true));
}
function concTick(c) {
  const k = c.conc; if (!k || k.left == null) return '';
  k.left--;
  if (k.left > 0) return '';
  concDrop(c); return `концентрация «${k.name}»`;
}
function concRest(c, kind) { const k = c.conc; if (k && (kind === 'long' || (k.left != null && k.left <= 600))) concDrop(c); }
// урон: напомнить спасбросок; 0 хитов — концентрация прервана
function concHurt(c, dmg) {
  if (!c.conc || dmg <= 0) return;
  if ((c.hp.cur ?? 1) <= 0) { const n = c.conc.name; concDrop(c); toast(`Концентрация на «${n}» прервана: 0 хитов`); return; }
  toast(`Концентрация на «${c.conc.name}»: спасбросок Телосложения, Сл ${Math.max(10, Math.floor(dmg / 2))}`);
}

const CONC_IC = '<span class="conc-ic" aria-hidden="true"><svg class="c1" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/></svg><svg class="c2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.5"/></svg><svg class="c3" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.6"/></svg></span>';
// полоса: где-то наверху вкладки
function concBar(c, cls = '') {
  const k = c.conc; if (!k) return '';
  const pct = k.left != null && k.total ? Math.max(0, Math.min(100, k.left / k.total * 100)) : 100;
  return `<div class="conc-bar ${cls}" title="Вы концентрируетесь. Урон — спасбросок Телосложения (Сл 10 или половина урона), 0 хитов или новое заклинание с концентрацией прерывают её">
    ${CONC_IC}<span class="cb-l">Концентрация</span><b class="cb-n">${esc(k.name)}</b>
    <span class="cb-t"><b>${concLeft(k)}</b>${k.left != null && concTime(k.left) ? `<small>${concTime(k.left)}</small>` : ''}</span>
    <button class="icon" data-act="conc-drop" title="Прервать концентрацию">${ic('x')}</button>
    <i class="cb-p" style="width:${pct}%"></i>
  </div>`;
}

// заклинание действует (эффект на себя): значок с оставшимся временем; концентрация — свой значок
function spellLiveTag(c, s) {
  if (c.conc?.sid === s.id) return `<span class="tag conc-on" title="Вы концентрируетесь на этом заклинании">${CONC_IC}${concLeft(c.conc)}</span>`;
  const e = (c.effects || []).find(x => x.sid === s.id || (!x.sid && x.name === s.name));
  if (!e) return '';
  const t = e.left != null ? (e.left <= 100 ? `${e.left} р.` : fxDurText(e)) : fxDurText(e) || 'действует';
  return `<span class="tag fx-on" title="Действует${e.left != null && fxDurText(e) ? ': ещё ' + fxDurText(e) : ''}">${ic('hourglass')}${t}</span>`;
}

Object.assign(ACTS, {
  'conc-drop'() { const c = App.cur; App.snap(`Концентрация на «${c.conc?.name || ''}» прервана`); concDrop(c); },
});
