/* Вкладка «Бой»: блоки Атаки / Расходники / Заклинания / Заряды.
   Блоки сворачиваются. Внутри — разделы, которые создаёт сам игрок (переименовать, удалить, свернуть).
   c.cbSec = { atk: [{ id, name, lvl }], items: [...], spells: [...], feats: [...] } — разделы блока;
   у строки x.sec = id раздела. c.cbFold = { ключ блока или id раздела: true } — свёрнутые.
   У каждой строки справа «⋯»: убрать из боя, открыть во вкладке, копировать, в раздел, удалить. */
'use strict';

let SEC_EDIT = '';                       // раздел, который сейчас переименовывают
const CB = {
  atk: { title: 'Атаки', list: c => c.attacks, on: a => a.active !== false, tab: 'attacks', tabName: 'Атаки', off: a => { a.active = false; } },
  items: { title: 'Расходники', list: c => c.items, on: i => i.fav, tab: 'inv', tabName: 'Инвентарь', off: i => { i.fav = false; } },
  spells: { title: 'Заклинания', list: c => c.spells, on: s => s.prep !== false, tab: 'spells', tabName: 'Заклинания', off: s => { s.prep = false; } },
  feats: { title: 'Заряды', list: c => [...c.features, ...c.items.filter(itemCh)], on: f => !f.cbHide && (num(f.max) > 0 || f.roll || f.fx?.mods?.length || !!itemCh(f)), tab: 'feats', tabName: 'Особенности', off: f => { f.cbHide = true; } },
};
const cbSecs = (c, k) => (c.cbSec ||= {})[k] ||= [];
const cbFold = c => c.cbFold ||= {};
const dots = (k, id) => `<button class="icon dots" data-act="row-menu" data-k="${k}" data-v="${id}" title="Ещё">${ic('dots')}</button>`;
const lvlSlots = (c, l) => slotHtml(c, l - 1);

/* ---------- строки ---------- */
function cbRow(c, k, x) {
  const R = App.R;
  if (k === 'atk') return `<div class="row ca">
    <div class="ca-main" data-row="${x.id}">${nameOpen(x.id, x.name, !!(x.notes || x.range))}<button class="roll ro" data-act="roll-hit" data-v="${x.id}"${atkBlocked(c) ? ' data-noslot="1" title="Действие уже потрачено: снимите отметку «Действие» или начните новый ход"' : ' title="Бросить попадание (тратит действие) · Shift — преимущество, Ctrl — помеха"'}>${sg(rollVal(R, 'hit_' + x.id))}</button><button class="roll ro dmg${c.turn.crit === x.id ? ' crit' : ''}" data-act="roll-dmg" data-v="${x.id}" title="${c.turn.crit === x.id ? 'Крит: кости урона удвоятся' : 'Бросить урон'}">${esc(R.val['dmg_' + x.id] || '—')}</button>${xdmgHtml(x)}${typeof edMasteryChip === 'function' ? edMasteryChip(c, x) : ''}<span class="ca-t">${esc(x.type || '')}</span>${dots(k, x.id)}</div>
    ${OPEN.has(x.id) && (x.notes || x.range) ? `<div class="spoil">${esc([x.range && 'Дистанция: ' + x.range, x.notes].filter(Boolean).join('. '))}</div>` : ''}</div>`;
  if (k === 'items') return `<div class="row ci">
    <div class="ci-main" data-row="${x.id}"><span class="ca-nm" title="${esc(x.name || '')}">${(x.tags || []).map(t => Tags.icon(t)).join('')}<span class="nm-tx">${esc(x.name || 'Без названия')}</span></span>
    <span class="qty"><button class="icon" data-act="qty" data-v="${x.id}" data-n="-1">${ic('minus')}</button><b>${x.qty ?? 1}</b><button class="icon" data-act="qty" data-v="${x.id}" data-n="1">${ic('plus')}</button></span>
    ${x.cat === 'potion' ? `<button class="use" data-act="drink" data-v="${x.id}" title="${esc(itemDrinkTip(x))}"${(num(x.qty) || 0) <= 0 ? ' disabled' : ''}>${ic('heart')}Выпить</button>` : x.act ? `<button class="use" data-act="do" data-k="item" data-id="${x.id}" data-v="${x.act}" title="${ACT_TYPES[x.act]}: ${x.mg?.on && x.mg.free ? 'применить' : 'потратить 1'}"${(num(x.qty) || 0) <= 0 ? ' disabled' : ''}>${typeTag(x.act)}</button>` : ''}${itemBadge(x)}
    ${dots(k, x.id)}</div>${spoil(x.id, x.desc)}</div>`;
  if (k === 'spells') return `<div class="row cs${c.conc?.sid === x.id || c.effects.some(e => e.sid === x.id) ? ' concing' : ''}">
    <div class="cs-main" data-row="${x.id}">${lvBadge(num(x.lvl) || 0)}<span class="ca-nm">${esc(x.name || 'Без названия')}</span>${rollTag(c, x)}${typeTag(x.time || 'action')}${spellLiveTag(c, x) || (x.conc ? '<span class="tag">К</span>' : '')}
    <button class="use" data-act="cast" data-v="${x.id}"${spellNoSlot(c, x) ? ` data-noslot="1" title="${esc(spellNoSlotText(c, x))}"` : ''}>Сотворить</button>${dots(k, x.id)}</div>
    ${OPEN.has(x.id) && (x.desc || x.range || x.dur) ? `<div class="spoil">${esc([[x.range, x.dur].filter(Boolean).join(' · '), x.desc].filter(Boolean).join('\n'))}</div>` : ''}</div>`;
  if (c.items.includes(x)) { const t = [x.mg.props, x.desc].filter(Boolean).join('\n\n'); return `<div class="row cr ci-ch"><div class="cr-main" data-row="${x.id}">${nameOpen(x.id, x.name, !!t)}<button class="use" data-act="item-use" data-v="${x.id}"${itemChLeft(x) ? '' : ' disabled'} title="Применить: ${itemAsk(x) ? 'выбрать, на что потратить заряды' : 'потратить 1 заряд'}${x.act ? ' и отметить «' + ACT_TYPES[x.act] + '»' : ''}">${x.act ? ACT_TYPES[x.act] : 'Применить'}</button>${itemChHtml(x, 5)}<span class="cr-rs">${IT_RESET_S[x.mg.ch.reset || 'dawn']}</span>${dots(k, x.id)}</div>${spoil(x.id, t)}</div>`; }
  return `<div class="row cr"><div class="cr-main" data-row="${x.id}">${nameOpen(x.id, x.name, !!x.desc)}${rollChip(c, x, 'feat-roll', x.id)}${typeTag(x.type)}${usesPips(x)}<span class="cr-rs">${{ short: 'кор.', long: 'дол.', none: '' }[x.reset || 'long']}</span>${dots(k, x.id)}</div>${spoil(x.id, x.desc)}</div>`;
}

/* ---------- блок с разделами ---------- */
function cbBlock(c, k, extra, emptyText) {
  const d = CB[k], secs = cbSecs(c, k), F = cbFold(c);
  let rows = d.list(c).filter(d.on);
  if (k === 'spells') rows = rows.sort((a, b) => (a.lvl || 0) - (b.lvl || 0));
  const ids = new Set(secs.map(s => s.id)), loose = rows.filter(x => !ids.has(x.sec));
  const fold = !!F[k];
  // в «Заклинаниях» общая строка ячеек показывает круги, у которых нет своего раздела
  const secLv = new Set(secs.map(s => +s.lvl).filter(Boolean));
  const topSlots = k === 'spells' && c.slots.some((s, i) => s.max > 0 && !secLv.has(i + 1))
    ? `<div class="slots-line"><span class="lbl">Ячейки</span><div class="slots">${c.slots.map((s, i) => secLv.has(i + 1) ? '' : lvlSlots(c, i + 1)).join('')}</div></div>` : '';
  const secHtml = s => {
    const list = rows.filter(x => x.sec === s.id), sf = !!F[s.id];
    const name = SEC_EDIT === s.id
      ? `<input class="sec-edit" data-k="cbSec.${k}.${s.id}.name" data-sec="${s.id}" value="${esc(s.name)}" placeholder="Название раздела" autocomplete="off">`
      : `<button class="sec-t" data-act="fold" data-v="${s.id}">${ic('down')}<span>${esc(s.name || 'Раздел')}</span><small>${list.length}</small></button>`;
    return `<div class="cb-sec${sf ? ' fold' : ''}">
      <div class="sec-h">${name}${k === 'spells' && +s.lvl ? `<div class="slots">${lvlSlots(c, +s.lvl)}</div>` : ''}<button class="icon dots" data-act="sec-menu" data-k="${k}" data-v="${s.id}" title="Раздел">${ic('dots')}</button></div>
      ${sf ? '' : `<div class="rows">${list.map(x => cbRow(c, k, x)).join('') || '<p class="sec-empty">Пусто. Перенесите сюда строку через «⋯» → «В раздел».</p>'}</div>`}
    </div>`;
  };
  return `<section class="cb-blk${fold ? ' fold' : ''}">
    <div class="ph"><button class="ph-t ph-fold" data-act="fold" data-v="${k}" title="Свернуть или развернуть">${ic('down')}${d.title}${fold ? `<small>${rows.length}</small>` : ''}</button>${extra || ''}<button class="ph-add sec-addb" data-act="sec-add" data-v="${k}" title="Новый раздел">${ic('plus')}<span>Раздел</span></button></div>
    ${fold ? '' : `${topSlots}
      ${loose.length || !secs.length ? `<div class="rows">${loose.map(x => cbRow(c, k, x)).join('') || (secs.length ? '' : empty(emptyText))}</div>` : ''}
      ${secs.map(secHtml).join('')}`}
  </section>`;
}

function combatHtml(c) {
  const R = App.R;
  const tb = (k, n) => `<span class="tchip ${k}${c.turn[k] ? ' used' : ''}"><button class="tc-main" data-act="turn" data-v="${k}" title="${c.turn[k] ? 'Потрачено. Нажмите, чтобы вернуть' : 'Доступно. Нажмите, чтобы отметить'}"><i></i>${n}</button><button class="tc-menu" data-act="turn-menu" data-v="${k}" title="Что можно сделать">${ic('down')}</button></span>`;
  const hasMagic = c.spells.some(s => s.prep !== false) || c.slots.some(x => x.max > 0);
  const hasRes = c.features.some(CB.feats.on);
  return `
  <div class="cb-head">
    <span class="round" title="Раунд"><button class="icon" data-act="round" data-v="-1">${ic('minus')}</button><b>${c.turn.round}</b><span class="lbl">раунд</span><button class="icon" data-act="round" data-v="1">${ic('plus')}</button></span>
    <span class="tchips">${tb('action', 'Действие')}${multiHtml(c)}${tb('bonus', 'Бонусное')}${tb('reaction', 'Реакция')}</span>
    <button class="newturn" data-act="newturn" title="Сбросить действия и перейти к следующему раунду">${ic('refresh')}Новый ход</button>
  </div>
  ${concBar(c, 'cb')}
  <div class="cb-grid">
    <div class="cb-col">
      ${cbBlock(c, 'atk', `<button class="ph-add" data-act="tab" data-v="attacks">Все атаки</button>`, 'Отметьте атаки на вкладке «Атаки», и они появятся здесь.')}
      ${cbBlock(c, 'items', `<button class="ph-add" data-act="tab" data-v="inv">Инвентарь</button>`, 'Отметьте звёздочкой в инвентаре зелья, свитки и боеприпасы.')}
    </div>
    <div class="cb-col">
      ${cbBlock(c, 'spells', hasMagic ? `<span class="mg" title="${esc(FORMULA.sdc)}"><span class="lbl">Сл</span><b>${R.val.sdc}</b></span><span class="mg" title="${esc(FORMULA.satk)}"><span class="lbl">атака</span><b>${sg(R.val.satk)}</b></span>` : `<button class="ph-add" data-act="tab" data-v="spells">Заклинания</button>`, 'Отметьте подготовленные заклинания на вкладке «Заклинания».')}
      ${hasRes || cbSecs(c, 'feats').length ? cbBlock(c, 'feats', '', 'Способности с зарядами или броском появятся здесь.') : ''}
    </div>
  </div>`;
}

/* ---------- меню «⋯» у строки ---------- */
function rowMenu(anchor, k, id) {
  const c = App.cur, x = CB[k].list(c).find(y => y.id === id); if (!x) return;
  const isIt = k === 'feats' && c.items.includes(x), d = isIt ? { ...CB[k], list: c => c.items, tab: 'inv', tabName: 'Инвентарь' } : CB[k];
  const secs = cbSecs(c, k);
  popover(anchor, 'pk rowm', () => `
    <div class="pk-body">
      <button class="tm-opt" data-rm="off">${ic('x')}<b>Убрать из «Боя»</b></button>
      <button class="tm-opt" data-rm="open">${ic('external')}<b>Открыть в «${d.tabName}»</b></button>
      <button class="tm-opt" data-rm="copy">${ic('copy')}<b>Копировать</b></button>
      ${secs.length ? `<div class="stk-g">В раздел</div>
        <button class="tm-opt${!secs.some(s => s.id === x.sec) ? ' on' : ''}" data-rs="">${ic('check')}<b>Без раздела</b></button>
        ${secs.map(s => `<button class="tm-opt${x.sec === s.id ? ' on' : ''}" data-rs="${s.id}">${ic('check')}<b>${esc(s.name || 'Раздел')}</b></button>`).join('')}` : ''}
      <div class="stk-g"></div>
      <button class="tm-opt danger" data-rm="del">${ic('trash')}<b>Удалить</b></button>
    </div>`, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    const list = d.list(c), nm = x.name || 'Без названия';
    if (b.dataset.rs != null) { x.sec = b.dataset.rs || undefined; }
    else switch (b.dataset.rm) {
      case 'off': App.snap(`«${nm}» убрано из «Боя»`); d.off(x); break;
      case 'open': p.close(); return cbOpenIn(d.tab, id);
      case 'copy': { const y = JSON.parse(JSON.stringify(x)); y.id = uid(); y.name = nm + ' (копия)'; (y.extra || []).forEach(e => e.id = uid()); (y.fx?.mods || []).forEach(m => m.id = uid()); list.splice(list.indexOf(x) + 1, 0, y); App.snap(`Скопировано: «${nm}»`); break; }
      case 'del': App.snap(`«${nm}» удалено`); list.splice(list.indexOf(x), 1); break;
      default: return;
    }
    p.close(); App.touch(); App.render();
  });
}
// открыть строку во вкладке, раскрыть и подсветить
function cbOpenIn(tab, id) {
  App.tab = tab; Store.save('pg.tab', tab); OPEN.add(id); App.render();
  const el = $(`#sheet [data-act="rename"][data-v="${id}"]`)?.closest('.row');
  if (el) { el.scrollIntoView({ block: 'center', behavior: Anim.scroll }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); }
}

/* ---------- новый раздел ---------- */
function secAdd(anchor, k) {
  const c = App.cur, isSp = k === 'spells';
  popover(anchor, 'pk secp', () => `
    <div class="pk-h">Новый раздел — ${CB[k].title}</div>
    <div class="pk-body">
      <input id="sec-n" placeholder="Название, например «Лечение»" autocomplete="off">
      ${isSp ? `<label class="sec-lv"><span>Показать ячейки</span><select id="sec-l"><option value="">Нет</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => `<option value="${l}">${l} круга</option>`).join('')}</select></label>` : ''}
      <button class="primary" data-sa="1">${ic('plus')}Создать</button>
      ${isSp ? `<div class="stk-g">Быстро</div><button class="tm-opt" data-sa="lv"><b>Разложить по кругам</b><small>Создаст «Заговоры» и разделы кругов, где есть подготовленные заклинания, с ячейками</small></button>` : ''}
    </div>`, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    const secs = cbSecs(c, k);
    if (b.dataset.sa === '1') {
      const name = $('#sec-n').value.trim() || 'Новый раздел';
      secs.push({ id: uid(), name, lvl: isSp ? +($('#sec-l').value || 0) : 0 });
    } else if (b.dataset.sa === 'lv') {
      const lv = [...new Set(c.spells.filter(s => s.prep !== false).map(s => num(s.lvl) || 0))].sort((a, b) => a - b);
      for (const l of lv) {
        let s = secs.find(x => +x.lvl === l && (l || x.name === 'Заговоры'));
        if (!s) { s = { id: uid(), name: l ? `${l} круг` : 'Заговоры', lvl: l }; secs.push(s); }
        c.spells.filter(x => x.prep !== false && (num(x.lvl) || 0) === l && !secs.some(y => y.id === x.sec)).forEach(x => x.sec = s.id);
      }
    } else return;
    p.close(); App.touch(); App.render();
  });
  setTimeout(() => $('#sec-n')?.focus(), 0);
}

/* ---------- меню раздела ---------- */
function secMenu(anchor, k, id) {
  const c = App.cur, secs = cbSecs(c, k), s = secs.find(x => x.id === id); if (!s) return;
  popover(anchor, 'pk rowm', () => `
    <div class="pk-body">
      <button class="tm-opt" data-sm="ren">${ic('edit')}<b>Переименовать</b></button>
      ${k === 'spells' ? `<div class="stk-g">Ячейки в заголовке</div><div class="sec-lvs">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => `<button class="sl${(+s.lvl || 0) === l ? ' on' : ''}" data-sl="${l}">${l || 'нет'}</button>`).join('')}</div>` : ''}
      <div class="stk-g"></div>
      <button class="tm-opt danger" data-sm="del">${ic('trash')}<b>Удалить раздел</b><small>Строки останутся в блоке без раздела</small></button>
    </div>`, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sl != null) { s.lvl = +b.dataset.sl; }
    else if (b.dataset.sm === 'ren') { p.close(); SEC_EDIT = id; App.render(); const el = $(`#sheet [data-sec="${id}"]`); el?.focus(); el?.select(); return; }
    else if (b.dataset.sm === 'del') { App.snap(`Раздел «${s.name}» удалён`); secs.splice(secs.indexOf(s), 1); CB[k].list(c).forEach(x => { if (x.sec === id) delete x.sec; }); }
    else return;
    p.close(); App.touch(); App.render();
  });
}

Object.assign(ACTS, {
  fold(b) { const F = cbFold(App.cur), k = b.dataset.v; F[k] ? delete F[k] : F[k] = true; },
  'row-menu'(b) { rowMenu(b, b.dataset.k, b.dataset.v); return 'keep'; },
  'sec-add'(b) { secAdd(b, b.dataset.v); return 'keep'; },
  'sec-menu'(b) { secMenu(b, b.dataset.k, b.dataset.v); return 'keep'; },
});

// конец переименования раздела: Enter или щелчок мимо
document.addEventListener('focusout', e => { if (e.target.dataset?.sec && SEC_EDIT === e.target.dataset.sec) { SEC_EDIT = ''; setTimeout(() => App.render(), 0); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.sec) e.target.blur(); });
