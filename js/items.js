/* Предметы: категории со свойствами, шаблоны из библиотеки (data/items.js, dnd.su 2014), магические свойства.
   i.cat: '' | weapon | armor | potion | poison | gear
   i.wp = { kind, range, dmg, type, props[], vers, dist }       — оружие; в руках (i.eq) → атака в «Бою» (a.item = i.id)
   i.ar = { kind, ac, dexMax, str, stealth }                     — доспех/щит; надето (i.eq) → КД считается сам
   i.heal = '2к4+2'                                              — зелье лечения: «Выпить» бросает и лечит; i.thp — даёт временные хиты
   i.po = { kind, dc, save, dmg, type }                          — яд
   i.mg = { on, rarity, attune, bonus, props, ch }               — магические свойства поверх любого предмета
   i.mg.ch = { max, used, reset: dawn|long|short|none, regain }  — заряды; regain: '' = все, число или кости («1к6+1»)
   Предмет из справочника (js/magic.js, i.tpl = «mi-…») несёт с собой ещё и это:
   i.fx = { mods, dur }     — что меняет, пока надет (у зелья — когда выпито), i.mg.fx — то же, когда предмет применили
   i.mg.cast = [{ en, name, n, up, lvl }] — заклинания: n зарядов, до up, на круге lvl; i.mg.dc, i.mg.hit — их Сл и атака
   i.mg.up                  — сколько зарядов можно потратить за раз; i.mg.free — не расходуется, применять можно сколько угодно
   i.mg.extra = [{ dice, type, to, sw }] — кости урона, которые получит атака этим оружием (см. xdmgOn в js/core.js) */
'use strict';

const ITEM_CATS = [['', 'Обычный'], ['weapon', 'Оружие'], ['armor', 'Доспех или щит'], ['potion', 'Зелье'], ['poison', 'Яд'], ['gear', 'Снаряжение']];
const RARITY = [['', '—'], ['Обычный', 'Обычный'], ['Необычный', 'Необычный'], ['Редкий', 'Редкий'], ['Очень редкий', 'Очень редкий'], ['Легендарный', 'Легендарный'], ['Артефакт', 'Артефакт']];
const RAR_COL = { 'Обычный': '#c9c5bd', 'Необычный': '#5fd39a', 'Редкий': '#6fa8ff', 'Очень редкий': '#b58cff', 'Легендарный': '#ffb34d', 'Артефакт': '#ff6b6b' };
const WP_PROPS = ['лёгкое', 'фехтовальное', 'метательное', 'универсальное', 'двуручное', 'тяжёлое', 'досягаемость', 'боеприпас', 'перезарядка', 'особое'];
const AR_KIND = [['light', 'Лёгкий'], ['medium', 'Средний'], ['heavy', 'Тяжёлый'], ['shield', 'Щит']];
const SAVE_AB = [['con', 'Телосложение'], ['dex', 'Ловкость'], ['wis', 'Мудрость'], ['str', 'Сила'], ['int', 'Интеллект'], ['cha', 'Харизма']];
const ITEM_NEW = { weapon: () => ({ wp: { kind: 'simple', range: 'melee', dmg: '1к6', type: 'колющий', props: [], vers: '', dist: '' } }), armor: () => ({ ar: { kind: 'light', ac: 11, dexMax: null, str: 0, stealth: false } }), potion: () => ({ heal: '2к4+2', act: 'bonus' }), poison: () => ({ po: { kind: 'Оружейный', dc: 10, save: 'con', dmg: '1к4', type: 'яд' } }) };

const IT_RESET = [['dawn', 'На рассвете'], ['long', 'Долгий отдых'], ['short', 'Короткий отдых'], ['none', 'Вручную']];
const IT_RESET_S = { dawn: 'рассв.', long: 'дол.', short: 'кор.', none: '' };
const itemCh = i => (i.mg?.on && num(i.mg.ch?.max) > 0 ? i.mg.ch : null);
const itemChLeft = i => { const ch = itemCh(i); return ch ? Math.max(0, num(ch.max) - (num(ch.used) || 0)) : 0; };
// заряды: до 10 — кристаллы, больше — число с кнопками
function itemChHtml(i, lim = 10) {
  const ch = itemCh(i); if (!ch) return '';
  const max = num(ch.max), left = itemChLeft(i), t = `Заряды: ${left} из ${max}${ch.reset !== 'none' ? ' · восстановление: ' + (IT_RESET.find(x => x[0] === (ch.reset || 'dawn'))[1]).toLowerCase() : ''}`;
  return max <= lim ? `<span class="pips it-ch" title="${t}">${pips(max, left, 'item-pip', `data-v="${i.id}"`, 'gem')}</span>`
    : `<span class="it-chn" title="${t}"><button class="icon" data-act="item-ch" data-v="${i.id}" data-n="-1">${ic('minus')}</button><b>${left}</b><em>/${max}</em><button class="icon" data-act="item-ch" data-v="${i.id}" data-n="1">${ic('plus')}</button></span>`;
}
// долгий/короткий отдых: восстановить заряды; возвращает строки «Посох +3»
function itemsRest(c, kind) {
  const out = [];
  for (const i of c.items) {
    const ch = itemCh(i); if (!ch || !num(ch.used)) continue;
    const r = ch.reset || 'dawn';
    if (!(r === 'short' || (kind === 'long' && (r === 'long' || r === 'dawn')))) continue;
    const f = String(ch.regain || '').trim().replace(/d/gi, 'к');
    let n = num(ch.used);
    if (f && !/^все$/i.test(f)) n = /к/.test(f) ? rollDice(f).total : (num(f) || n);
    const was = num(ch.used); ch.used = Math.max(0, was - n);
    out.push(`${i.name || 'предмет'} +${was - ch.used}`);
  }
  return out;
}

/* ---------- применение магических предметов ---------- */
const itemMine = i => String(i.tpl || '').startsWith('mi-') || !!i.fx?.mods?.length || !!num(i.thp);   // у зелья своё действие, а не обычные 2к4+2
const itemCast = i => (i.mg?.on && Array.isArray(i.mg.cast) && i.mg.cast) || [];
const itemDc = i => [i.mg?.dc && 'Сл ' + i.mg.dc, i.mg?.hit && 'атака +' + i.mg.hit].filter(Boolean).join(', ');
const itemPl = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'заряд' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'заряда' : 'зарядов'}`;
// нужно ли спросить, что именно сделать и сколько зарядов потратить
const itemAsk = i => { const L = itemCast(i); return L.length > 1 || L.some(x => x.n === 0 || x.n > 1 || x.up) || (itemCh(i) && num(i.mg.up) > 1); };
// настройка: предметов с ней можно носить три
function itemAttune(c) { const n = c.items.filter(i => i.eq && i.mg?.on && i.mg.attune).length; return n ? `<small class="inv-att${n > 3 ? ' over' : ''}" title="Надетые предметы, которым нужна настройка. Обычно их не больше трёх">настройка ${n} из 3</small>` : ''; }
// потратить n зарядов или сам предмет; what — какое заклинание сотворено, null — другое свойство. Возвращает строку для сообщения
function itemApply(c, i, n = 1, what) {
  const ch = itemCh(i), out = []; if (what === undefined && itemCast(i).length === 1) what = itemCast(i)[0].name;
  if (what) out.push(`«${what}»${itemDc(i) ? ', ' + itemDc(i) : ''}`);
  if (ch) ch.used = clamp((num(ch.used) || 0) + n, 0, num(ch.max)); else if (!(i.mg?.on && i.mg.free)) i.qty = Math.max(0, (num(i.qty) || 0) - 1);
  if (i.mg?.on && i.mg.fx?.mods?.length && !what) out.push(fxAdd(c, i.name, i.mg.fx, false, i.id).replace(/^[^:]*: /, ''));
  const left = ch ? 'зарядов осталось ' + itemChLeft(i) : i.mg?.on && i.mg.free ? '' : 'осталось ' + i.qty;
  return (i.name || 'Предмет') + (out.length ? ': ' + [...out, left].filter(Boolean).join(', ') : left ? ', ' + left : '');
}
// выпить зелье: бросок лечения, временные хиты, эффект; списывает одно. Возвращает строку для сообщения
function itemDrink(c, i) {
  const heal = i.heal || (itemMine(i) ? '' : '2к4+2'), out = [];
  if (heal) {
    const r = rollDice(heal), max = App.R.val.hpmax;
    c.hp.cur = Math.min(max, (c.hp.cur ?? max) + r.total); if (c.hp.cur > 0) c.death = { s: 0, f: 0 };
    out.push(`+${r.total} хитов`); Anim.dice(i.name, r.dice, r.mod, r.total, 'лечение');
  }
  if (num(i.thp)) { c.hp.temp = Math.max(num(c.hp.temp) || 0, num(i.thp)); out.push(`временные хиты ${i.thp}`); }
  if (i.fx?.mods?.length) out.push(fxAdd(c, i.name, i.fx, false, i.id).replace(/^[^:]*: /, ''));
  if (itemCast(i).length) out.push(`«${itemCast(i).map(x => x.name).join('», «')}»${itemDc(i) ? ', ' + itemDc(i) : ''}`);
  i.qty = Math.max(0, (num(i.qty) || 1) - 1);
  return `${i.name || 'Зелье'}: ${[...out, out.length ? '' : 'выпито'].filter(Boolean).join(', ')}, осталось ${i.qty}`;
}
const itemDrinkTip = i => `${ACT_TYPES[i.act || 'bonus'] || 'Применить'}: выпить${i.heal || !itemMine(i) ? `, бросить ${i.heal || ''} и вылечить` : i.fx?.mods?.length ? `, действует: ${i.fx.mods.filter(fxValid).map(fxModText).join(', ')}` : ''}`;
// окно выбора: заклинания предмета и сколько зарядов отдать
function itemMenu(b, i) {
  const ch = itemCh(i), L = itemCast(i), left = ch ? itemChLeft(i) : 0, up = Math.max(1, num(i.mg.up) || 1), sp = x => L24().spells.find(s => s.en === x.en);
  const lvl = (x, n) => { const l = x.lvl || sp(x)?.lvl || 0; return l ? l + Math.max(0, n - (x.n || 1)) : 0; };
  const btn = (k, n, t, tip) => `<button type="button" class="mgp-n" data-mgp="${k}" data-n="${n}"${ch && n > left ? ' disabled' : ''} title="${esc(tip)}">${t}</button>`;
  const row = (x, k) => { const n = ch ? x.n ?? 1 : 0, l = lvl(x, n); return `<div class="mgp-r"><button type="button" class="mgp-s" data-mgs="${k}" title="Описание заклинания"><b>${esc(x.name)}</b><small>${[l ? l + ' круг' : 'заговор', x.up && '+1 круг за каждый доп. заряд'].filter(Boolean).join(', ')}</small></button><span>${x.up && ch ? Array.from({ length: x.up - n + 1 }, (_, j) => btn(k, n + j, n + j, `${itemPl(n + j)}: ${lvl(x, n + j)} круг`)).join('') : btn(k, n, ch ? (n ? itemPl(n) : 'без заряда') : 'Сотворить', 'Сотворить')}</span></div>`; };
  popover(b, 'pk mgp', () => `<div class="pk-h">${esc(i.name || 'Предмет')}<small>${[ch && `Зарядов ${left} из ${num(ch.max)}`, itemDc(i)].filter(Boolean).join(', ') || 'Сколько угодно'}</small></div>
    <div class="pk-body">${L.map(row).join('')}${ch && (!L.length || up > 1 || i.mg.fx?.mods?.length) ? `<div class="mgp-r"><span class="mgp-o"><b>${L.length ? 'Другое свойство' : 'Потратить заряды'}</b><small>${L.length ? 'просто снять заряды' : 'сколько потратить сейчас'}</small></span><span>${Array.from({ length: up }, (_, j) => btn('', j + 1, up > 1 ? j + 1 : itemPl(1), itemPl(j + 1))).join('')}</span></div>` : ''}</div>`,
  (e, p) => {
    const s = e.target.closest('[data-mgs]'); if (s) { const x = sp(L[+s.dataset.mgs]); p.close(); if (x) libSpells({ sel: LIB.spells.find(y => y.id === x.id || y.en === x.en)?.id || x.id }); return; }
    const t = e.target.closest('[data-mgp]'); if (!t || t.disabled) return;
    const c = App.cur, x = t.dataset.mgp === '' ? null : L[+t.dataset.mgp], n = +t.dataset.n, l = x ? lvl(x, n) : 0;
    App.snap(''); const msg = itemApply(c, i, n, x && x.name + (l ? `, ${l} круг` : ''));
    if (['action', 'bonus', 'reaction'].includes(i.act)) c.turn[i.act] = true;
    App._undo.msg = `${i.act ? ACT_TYPES[i.act] + ': ' : ''}${msg}`; p.close(); App.touch(); App.render();
  });
}

/* короткая строка свойств для строки инвентаря */
function itemStat(i) {
  const m = i.mg?.on && num(i.mg.bonus) ? ` +${num(i.mg.bonus)}` : '';
  if (i.cat === 'weapon' && i.wp) return `${i.wp.dmg || '—'}${m} ${i.wp.type || ''}`.trim();
  if (i.cat === 'armor' && i.ar) return i.ar.kind === 'shield' ? `КД +${(num(i.ar.ac) || 2) + (num(i.mg?.on && i.mg.bonus) || 0)}` : `КД ${(num(i.ar.ac) || 10) + (num(i.mg?.on && i.mg.bonus) || 0)}${i.ar.dexMax === 0 ? '' : i.ar.dexMax ? ' + Лов (макс. ' + i.ar.dexMax + ')' : ' + Лов'}`;
  if (i.cat === 'potion') return i.heal || !itemMine(i) ? `лечит ${i.heal || '—'}` : '';
  if (i.cat === 'poison' && i.po) return `Сл ${i.po.dc} ${(SAVE_AB.find(x => x[0] === i.po.save) || ['', ''])[1].slice(0, 3)}.${i.po.dmg ? ' · ' + i.po.dmg + ' ' + (i.po.type || '') : ''}`;
  return '';
}
const itemBadge = i => { const s = itemStat(i), r = i.mg?.on ? (i.mg.rarity || 'Необычный') : ''; return `${r ? `<i class="it-rar" style="--rc:${RAR_COL[r] || '#5fd39a'}" title="Магический · ${esc(r)}${i.mg.attune ? ' · требует настройки' : ''}"></i>` : ''}${s ? `<span class="it-stat">${esc(s)}</span>` : ''}`; };

/* поля свойств в раскрытой строке */
function itemFields(i, p) {
  const c = i.cat || '';
  i.mg ||= {};
  let h = `<label><span>Тип предмета</span>${sel(p + 'cat', c, ITEM_CATS)}</label>`;
  if (c === 'weapon' && i.wp) {
    const w = i.wp, q = p + 'wp.';
    h += `<label><span>Вид</span>${sel(q + 'kind', w.kind, [['simple', 'Простое'], ['martial', 'Воинское']])}</label>
      <label><span>Бой</span>${sel(q + 'range', w.range, [['melee', 'Рукопашное'], ['ranged', 'Дальнобойное']])}</label>
      <label><span>Урон</span>${fld(q + 'dmg', w.dmg, 'sm', '1к8')}</label>
      <label><span>Вид урона</span>${sel(q + 'type', w.type, DMG_TYPES.map(([n]) => [n, n]))}</label>
      ${(w.props || []).includes('универсальное') ? `<label title="Урон, если держать универсальное оружие двумя руками"><span>Урон двумя руками</span>${fld(q + 'vers', w.vers, 'sm', '1к10')}</label>` : ''}
      <label><span>Дистанция</span>${fld(q + 'dist', w.dist, 'sm', '—')}</label>
      <div class="wide it-props"><span>Свойства</span><div>${WP_PROPS.map(pr => `<button class="it-pr${(w.props || []).includes(pr) ? ' on' : ''}" data-act="wp-prop" data-v="${i.id}" data-n="${pr}" title="${esc(LIB.weaponProps?.[pr] || '')}">${pr}</button>`).join('')}</div></div>
      <p class="wide it-note">${i.eq ? 'В руках: атака этим оружием есть во вкладках «Атаки» и «Бой».' : 'Отметьте щитом «в руках», и оружие появится в атаках.'}</p>`;
  } else if (c === 'armor' && i.ar) {
    const a = i.ar, q = p + 'ar.';
    h += `<label><span>Вид</span>${sel(q + 'kind', a.kind, AR_KIND)}</label>
      <label><span>${a.kind === 'shield' ? 'Бонус КД' : 'КД'}</span>${fld(q + 'ac', a.ac, 'sm', '11', 'n')}</label>
      ${a.kind === 'shield' ? '' : `<label><span>Ловкость</span>${sel(q + 'dexMax', a.dexMax == null ? '' : a.dexMax, [['', 'Полностью'], ['2', 'Не больше +2'], ['0', 'Не учитывается']])}</label>
      <label><span>Сила</span>${fld(q + 'str', a.str || '', 'sm', '—', 'n')}</label>
      <label class="chk"><input type="checkbox" data-k="${q}stealth" data-t="b"${a.stealth ? ' checked' : ''}><span>Помеха Скрытности</span></label>`}
      <p class="wide it-note">${i.eq ? 'Надето: Класс Доспеха считается с этим предметом.' : 'Отметьте щитом «надето», и КД пересчитается.'}</p>`;
  } else if (c === 'potion') {
    h += `<label><span>Лечит</span>${fld(p + 'heal', i.heal, 'sm', itemMine(i) ? '—' : '2к4+2')}</label><button class="ph-add it-drink" data-act="drink" data-v="${i.id}">${ic('heart')}Выпить</button>`;
  } else if (c === 'poison' && i.po) {
    const o = i.po, q = p + 'po.';
    h += `<label><span>Вид</span>${sel(q + 'kind', o.kind, ['Контактный', 'Поглощаемый', 'Вдыхаемый', 'Оружейный'].map(x => [x, x]))}</label>
      <label><span>Сл</span>${fld(q + 'dc', o.dc, 'sm', '10', 'n')}</label>
      <label><span>Спасбросок</span>${sel(q + 'save', o.save, SAVE_AB)}</label>
      <label><span>Урон</span>${fld(q + 'dmg', o.dmg, 'sm', '—')}</label>`;
  }
  const g = i.mg, q = p + 'mg.'; g.ch ||= {};
  h += `<div class="wide it-mg${g.on ? ' on' : ''}"><label class="chk"><input type="checkbox" data-k="${q}on" data-t="b"${g.on ? ' checked' : ''}><span>Магический предмет</span></label>
    ${g.on ? `<label><span>Редкость</span>${sel(q + 'rarity', g.rarity || '', RARITY)}</label>
      ${['weapon', 'armor'].includes(c) ? `<label><span>Бонус</span>${sel(q + 'bonus', g.bonus || '', [['', '—'], ['1', '+1'], ['2', '+2'], ['3', '+3']])}</label>` : ''}
      <label class="chk"><input type="checkbox" data-k="${q}attune" data-t="b"${g.attune ? ' checked' : ''}><span>Требует настройки</span></label>
      <div class="wide it-chf"><label><span>Заряды</span>${fld(q + 'ch.max', g.ch.max || '', 'sm', '—', 'n')}</label>
        <label><span>Восстановление</span>${sel(q + 'ch.reset', g.ch.reset || 'dawn', IT_RESET)}</label>
        <label title="Пусто — все заряды. Число или кости: 1к6+1"><span>Сколько</span>${fld(q + 'ch.regain', g.ch.regain || '', 'sm', 'все')}</label>
        <p class="it-note">${num(g.ch.max) ? `Применение — в «Бою», блок «Заряды»${i.act ? '' : '. Тип действия задайте в «Использование в бою»'}.` : 'Есть заряды? Впишите число, и предмет появится в «Бою» как способность.'}</p></div>
      <label class="wide"><span>Магические свойства</span>${area(q + 'props', g.props, 'Например: «+1к6 урона огнём», «сопротивление холоду», «3 заряда, восстанавливает 1к3 на рассвете»')}</label>
      ${fxFields(p, i, c === 'potion' ? { title: 'Когда выпито' } : { worn: true, title: 'Пока надето или в руках' })}
      ${c !== 'potion' && (g.fx?.mods?.length || i.act || num(g.ch.max)) ? fxFields(q, g, { title: 'Когда применили' }) : ''}
      ${c === 'weapon' ? '<p class="wide it-note">Доп. кости урона (огонь, яд…) добавляются у атаки этим оружием во вкладке «Атаки».</p>' : ''}` : ''}</div>`;
  return h;
}

/* ---------- оружие в руках → атака, доспех → КД ---------- */
function itemsSync(c) {
  const ids = new Set(c.items.map(i => i.id));
  c.attacks = c.attacks.filter(a => !a.item || ids.has(a.item));
  for (const i of c.items) {
    if (i.cat !== 'weapon' || !i.wp) { c.attacks = c.attacks.filter(a => a.item !== i.id); continue; }
    let a = c.attacks.find(x => x.item === i.id);
    if (!a) { if (!i.eq) continue; a = { id: uid(), item: i.id, prof: true, addMod: true, extra: ((i.mg?.on && i.mg.extra) || []).map(x => ({ ...x, id: uid(), ...(x.to ? { off: true } : {}) })), notes: '' }; c.attacks.push(a); }
    const w = i.wp, pr = w.props || [], fin = pr.includes('фехтовальное');
    const str = num(c.ab.str) || 10, dex = num(c.ab.dex) || 10;
    Object.assign(a, { name: i.name || 'Оружие', dice: w.dmg || '', type: w.type || '', range: w.dist ? w.dist + ' фт' : pr.includes('досягаемость') ? '10 фт' : '5 фт', ab: w.range === 'ranged' ? 'dex' : fin && dex > str ? 'dex' : 'str', magic: i.mg?.on && num(i.mg.bonus) ? num(i.mg.bonus) : '', active: !!i.eq });
    if (!a.notes && pr.length) a.notes = pr.join(', ') + (w.vers ? `; двумя руками ${w.vers}` : '') + (String(i.tpl || '').startsWith('mi-') && i.mg?.props ? '. ' + i.mg.props : '');
  }
}
// КД от надетых доспеха и щита; null — надетых нет
function itemsAC(c, dex) {
  const worn = c.items.filter(i => i.eq && i.cat === 'armor' && i.ar);
  if (!worn.length) return null;
  const b = i => (i.mg?.on && num(i.mg.bonus)) || 0;
  const body = worn.find(i => i.ar.kind !== 'shield'), sh = worn.find(i => i.ar.kind === 'shield');
  let ac = 10 + dex;
  if (body) { const d = body.ar.dexMax == null || body.ar.dexMax === '' ? dex : Math.min(dex, num(body.ar.dexMax)); ac = (num(body.ar.ac) || 10) + d + b(body); }
  if (sh) ac += (num(sh.ar.ac) || 2) + b(sh);
  return ac;
}

/* ---------- шаблоны ---------- */
const TPL_CATS = [['weapon', 'Оружие'], ['armor', 'Доспехи'], ['potion', 'Зелья'], ['poison', 'Яды'], ['gear', 'Снаряжение']];
let TPL = { cat: 'weapon', q: '' };
function tplFromLib(L) {
  const i = { id: uid(), name: L.name, qty: 1, w: L.w || '', fav: false, eq: false, tags: [], desc: L.desc || '', cat: L.cat, tpl: L.id, cost: L.cost || '' };
  if (L.cat === 'weapon') i.wp = { kind: L.kind, range: L.range, dmg: L.dmg, type: L.type, props: [...(L.props || [])], vers: L.vers || '', dist: L.dist || '' };
  if (L.cat === 'armor') i.ar = { kind: L.kind, ac: L.ac, dexMax: L.dexMax ?? null, str: L.str || 0, stealth: !!L.stealth };
  if (L.cat === 'potion') { i.heal = L.heal; i.act = 'bonus'; i.fav = true; i.mg = { on: true, rarity: (L.rarity || '').replace(/ое$/, 'ый').replace(/^Обычный$/, 'Обычный') }; }
  if (L.cat === 'poison') { i.po = { kind: L.kind, dc: L.dc, save: L.save || 'con', dmg: L.dmg || '', type: L.type || 'яд' }; i.desc = L.effect || L.desc || ''; }
  const tag = typeof Tags !== 'undefined' && ({ weapon: ['Оружие'], armor: ['Доспех', 'Доспехи'], potion: ['Зелья', 'Зелье'], poison: ['Яды', 'Яд'] }[L.cat] || []).find(t => Tags.meta[t]);
  if (tag) i.tags = [tag];
  return i;
}
function tplPicker() {
  const all = LIB.items || [];
  const kindN = { simple: 'Простое', martial: 'Воинское', light: 'Лёгкий', medium: 'Средний', heavy: 'Тяжёлый', shield: 'Щит' };
  const row = L => { const t = L.cat === 'weapon' ? `${L.dmg || '—'} ${L.type || ''}` : L.cat === 'armor' ? (L.kind === 'shield' ? `КД +${L.ac}` : `КД ${L.ac}${L.dexMax === 0 ? '' : L.dexMax ? '+Лов (2)' : '+Лов'}`) : L.cat === 'potion' ? L.heal : L.cat === 'poison' ? `Сл ${L.dc}` : (L.sub || ''); return `<button class="tp-row" data-tpl="${esc(L.id)}" title="${esc((L.desc || L.effect || '').slice(0, 300))}"><b>${esc(L.name)}</b><span>${esc(kindN[L.kind] || '')}</span><em>${esc(t)}</em><small>${esc(L.cost || '')}</small></button>`; };
  const draw = () => {
    const q = libLow(TPL.q), list = all.filter(L => (q ? true : L.cat === TPL.cat) && (!q || libLow(L.name).includes(q)));
    const grp = !q && TPL.cat === 'weapon' ? [['Простое рукопашное', L => L.kind === 'simple' && L.range === 'melee'], ['Простое дальнобойное', L => L.kind === 'simple' && L.range !== 'melee'], ['Воинское рукопашное', L => L.kind === 'martial' && L.range === 'melee'], ['Воинское дальнобойное', L => L.kind === 'martial' && L.range !== 'melee']]
        : q ? [['', () => true]] : TPL.cat === 'armor' ? AR_KIND.map(([k, n]) => [n, L => L.kind === k]) : TPL.cat === 'gear' ? [...new Set(list.map(L => L.sub || ''))].map(s => [s || 'Разное', L => (L.sub || '') === s]) : [['', () => true]];
    return `<div class="mbox tplbox">
      <div class="mh"><b>Шаблоны предметов</b><button class="icon" data-x="1">${ic('x')}</button></div>
      <div class="tp-top"><span class="seg">${TPL_CATS.map(([k, n]) => `<button class="${TPL.cat === k ? 'on' : ''}" data-tc="${k}">${n}</button>`).join('')}<button data-tc="mag">Магические</button></span><input id="tp-q" value="${esc(TPL.q)}" placeholder="Поиск" autocomplete="off"></div>
      <p class="mnote">Обычный предмет из «Книги игрока». После добавления его можно изменить и сделать магическим.</p>
      <div class="tp-list">${grp.map(([n, f]) => { const xs = list.filter(f); return xs.length ? `${n ? `<div class="stk-g">${esc(n)}</div>` : ''}${xs.map(row).join('')}` : ''; }).join('') || '<p class="mnote">Ничего не найдено.</p>'}</div>
    </div>`;
  };
  const M = modal(draw, (e, { redraw, close }) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) return close();
    if (b.dataset.tc === 'mag') { close(); libMagic.open(); return; }
    if (b.dataset.tc) { TPL.cat = b.dataset.tc; redraw(); return; }
    if (b.dataset.tpl) {
      const L = all.find(x => x.id === b.dataset.tpl); if (!L) return;
      const i = tplFromLib(L); App.cur.items.push(i); OPEN.add(i.id);
      App.touch(); App.render(); toast(`Добавлено: ${L.name}`);
      b.classList.add('added'); setTimeout(() => b.classList.remove('added'), 700);
    }
  });
  $('#modal').oninput = e => { if (e.target.id !== 'tp-q') return; TPL.q = e.target.value; const pos = e.target.selectionStart; M.redraw(); const q = $('#tp-q'); q.focus(); q.setSelectionRange(pos, pos); };
  setTimeout(() => $('#tp-q')?.focus(), 0);
}

const _equip = ACTS.equip;
Object.assign(ACTS, {
  // надеть доспех при вписанном вручную КД: ручное значение снимается, КД считается от доспеха
  equip(b) {
    const c = App.cur, i = byId(c.items, b.dataset.v);
    if (i && i.cat === 'armor' && !i.eq && c.ov.ac != null) { App.snap('Доспех надет'); delete c.ov.ac; App._undo.msg = 'Доспех надет: КД теперь считается от доспеха, ручное значение снято'; }
    const r = _equip(b);
    if (i && !i.eq && c.hp.cur != null && i.fx?.mods?.length) { const max = calc(c).val.hpmax; if (num(c.hp.cur) >= max) c.hp.cur = null; }   // снятый предмет больше не поднимает максимум хитов
    return r;
  },
  'item-tpl'() { tplPicker(); return 'keep'; },
  'wp-prop'(b) {
    const i = byId(App.cur.items, b.dataset.v); const pr = i.wp.props ||= []; const k = pr.indexOf(b.dataset.n); k >= 0 ? pr.splice(k, 1) : pr.push(b.dataset.n);
    // универсальное: урон двумя руками — кость на ступень больше (1к8 → 1к10)
    if (k < 0 && b.dataset.n === 'универсальное' && !i.wp.vers) { const m = String(i.wp.dmg || '').match(/^(\d+)к(\d+)$/); const up = { 4: 6, 6: 8, 8: 10, 10: 12 }; if (m && up[m[2]]) i.wp.vers = `${m[1]}к${up[m[2]]}`; }
  },
  'item-pip'(b) { const i = byId(App.cur.items, b.dataset.v), ch = itemCh(i); if (!ch) return; const max = num(ch.max), n = +b.dataset.n, left = itemChLeft(i); ch.used = max - (left === n ? n - 1 : n); },
  'item-ch'(b) { const i = byId(App.cur.items, b.dataset.v), ch = itemCh(i); if (!ch) return; ch.used = clamp((num(ch.used) || 0) - +b.dataset.n, 0, num(ch.max)); },
  // применить предмет с зарядами: −1 заряд, отметить действие хода
  'item-use'(b) {
    const c = App.cur, i = byId(c.items, b.dataset.v), ch = itemCh(i); if (!ch || !itemChLeft(i)) return 'keep';
    if (itemAsk(i)) { itemMenu(b, i); return 'keep'; }
    App.snap(''); const msg = itemApply(c, i);
    if (['action', 'bonus', 'reaction'].includes(i.act)) c.turn[i.act] = true;
    App._undo.msg = `${i.act ? ACT_TYPES[i.act] + ': ' : ''}${msg}`;
  },
  drink(b) {
    const c = App.cur, i = byId(c.items, b.dataset.v); if (!i || (num(i.qty) || 0) <= 0) return 'keep';
    App.snap('Зелье выпито');
    const act = itemMine(i) ? i.act : i.act || 'bonus', msg = itemDrink(c, i);
    if (['action', 'bonus'].includes(act)) c.turn[act] = true;
    App._undo.msg = msg;
  },
});
// смена типа предмета: создать недостающие поля и перерисовать
document.addEventListener('change', e => {
  const k = e.target.dataset?.k || ''; const m = k.match(/^items\.([^.]+)\.cat$/); if (!m) return;
  const i = byId(App.cur.items, m[1]); if (!i) return;
  const add = ITEM_NEW[i.cat]?.(); if (add) for (const f in add) if (i[f] == null) i[f] = add[f];
  if (i.cat === 'armor' && i.ar && i.ar.dexMax === '') i.ar.dexMax = null;
}, true);
// поле «Ловкость» у доспеха: '' → без ограничения, иначе число
document.addEventListener('change', e => { const k = e.target.dataset?.k || ''; if (/\.ar\.dexMax$/.test(k)) { const i = byId(App.cur.items, k.split('.')[1]); if (i) i.ar.dexMax = e.target.value === '' ? null : +e.target.value; } });
