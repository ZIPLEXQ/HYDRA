/* Редакция правил: 5e 2014 или 5e 2024 (5.5e) в режиме совместимости.
   c.edition = '2014' | '2024'. Переключатель — в шапке.
   • Библиотека: LIB.classes и LIB.spells подменяются под редакцию открытого персонажа (edSync из calc),
     поэтому окно классов, повышение уровня, выборы и поиск работают без отдельного кода под 2024.
     2024: 13 классов 2024 (их подклассы + подклассы 2014 с пометкой «2014», умения ниже 3-го уровня — на 3-м),
     homebrew-классы 2014, переведённые на 2024 (подкласс с 3-го, на 19-м эпический дар), напарники.
     Заклинания 2024 заменяют изменившиеся заклинания 2014, остальные остаются из 2014.
   • Механики: истощение, героическое вдохновение, кости хитов на долгом отдыхе, «одна ячейка за ход»,
     стандартные действия, оружейные приёмы. Данные 2024 — data/lib24.js (window.LIB24). */
'use strict';

const is24 = c => (c || App?.cur)?.edition === '2024';
const L24 = () => window.LIB24 || { classes: [], spells: [], feats: [], backgrounds: [], species: [], weapons: [], mastery: {} };
const Ed = { cur: '', c14: null, s14: null, c24: null, s24: null };

/* ---------- сборка библиотеки 2024 (один раз) ---------- */
function edBuild24() {
  if (Ed.c24) return;
  const D = L24(), low = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
  // заклинания: 2024 + те 2014, что не заменены
  const repl = new Set(D.spells.map(s => s.id14).filter(Boolean)), en24 = new Set(D.spells.map(s => low(s.en)));
  const old = Ed.s14.filter(s => !repl.has(s.id) && !en24.has(low(s.en))).map(s => (s.classes || []).includes('изобретатель') ? { ...s, classes: [...s.classes, 'артефактор'] } : s);
  Ed.s24 = [...D.spells, ...old].sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name, 'ru'));
  // подкласс 2014 в классе 2024: умения ниже 3-го уровня приходят на 3-м
  const shift = (sb, cls) => ({ ...sb, id: sb.id, ed: '2014', group: '2014 · ' + (sb.group || 'Официальные'),
    features: sb.features.map(f => f.lvl < 3 ? { ...f, lvl: 3, desc: `В 2014 — ${f.lvl}-й уровень; в режиме 2024 подкласс берётся на 3-м.\n\n${f.desc || ''}` } : f) });
  const epic = (D.classes.find(k => k.en === 'Fighter')?.features || []).find(f => /^Эпический дар/i.test(f.name));
  const core = D.classes.map(k => {
    const k14 = Ed.c14.find(x => !x.homebrew && low(x.en) === low(k.en));
    const names = new Set(k.subclasses.map(s => low(s.name)));
    // подклассы 2014, у которых есть версия 2024, скрыты; остальные адаптированы (js/compat24.js)
    const old = k14 ? k14.subclasses.filter(s => !names.has(low(s.name)) && !(typeof compat24Superseded === 'function' && compat24Superseded(s, k))) : [];
    const subs = [...k.subclasses, ...old.map(s => typeof compat24Adapt === 'function' ? { ...compat24Adapt(s, k), ed: '2014', group: '2014 · ' + (s.group || 'Официальные') } : shift(s, k))];
    return { ...k, alias: k14 && k14.name !== k.name ? [k14.name] : [], subclasses: subs };
  });
  // homebrew-классы 2014 → 2024: подкласс с 3-го уровня, на 19-м эпический дар вместо увеличения характеристик
  const hb = Ed.c14.filter(k => k.homebrew || /sidekick/.test(k.id)).map(k => {
    if (/sidekick/.test(k.id)) return k;
    const feats = k.features.map(f => f.lvl === 19 && /^Увеличение характеристик/i.test(f.name) && epic ? { ...epic, lvl: 19 } : f);
    return { ...k, ed: '2014→2024', features: feats, subclasses: k.subclasses.map(s => shift(s, k)).map(s => ({ ...s, group: s.group.replace(/^2014 · /, '') })) };
  });
  Ed.c24 = [...core, ...hb];
}

/* ---------- стандартные действия по редакции ---------- */
const STD_14 = JSON.parse(JSON.stringify(STD_ACTIONS));
const STD_24 = {
  action: [
    ['Атака', 'Удар оружием или безоружный удар (урон, Захват или Толчок — цель делает спасбросок Сил или Лов, Сл 8 + Сил + БВ)'],
    ['Магия', 'Сотворить заклинание, применить магический предмет или умение'],
    ['Рывок', 'Дополнительное перемещение на скорость'],
    ['Отход', 'Перемещение не провоцирует атак'],
    ['Уклонение', 'Атаки по вам с помехой, спасброски Лов с преимуществом'],
    ['Засада', 'Проверка Ловкости (Скрытность) Сл 15 — при успехе состояние Невидимый'],
    ['Помощь', 'Союзник получает преимущество на следующую проверку или атаку'],
    ['Влияние', 'Проверка Харизмы или Мудрости, чтобы изменить отношение существа'],
    ['Поиск', 'Проверка Мудрости: Внимательность, Медицина, Выживание или Проницательность'],
    ['Изучение', 'Проверка Интеллекта: Анализ, История, Магия, Природа или Религия'],
    ['Использование', 'Применить немагический предмет'],
    ['Подготовка', 'Отложить действие до условия, тратит реакцию'],
  ],
  bonus: [
    ['Зелье', 'Выпить или дать союзнику (правило стола)'],
    ['Атака вторым оружием', 'Лёгким оружием после атаки лёгким; модификатор к урону — только со свойством Nick или стилем боя двумя оружиями'],
  ],
  reaction: [
    ['Атака по возможности', 'Когда враг покидает вашу досягаемость'],
    ['Подготовленное действие', 'Срабатывает по условию'],
  ],
};

/* ---------- синхронизация под открытого персонажа (вызывается из calc) ---------- */
function edSync(c) {
  const e = is24(c) && window.LIB24 ? '2024' : '2014';
  if (Ed.cur === e) return;
  if (!Ed.c14) { Ed.c14 = LIB.classes; Ed.s14 = LIB.spells; }
  if (e === '2024') { edBuild24(); LIB.classes = Ed.c24; LIB.spells = Ed.s24; } else { LIB.classes = Ed.c14; LIB.spells = Ed.s14; }
  const S = e === '2024' ? STD_24 : STD_14;
  for (const k of Object.keys(S)) STD_ACTIONS[k] = S[k];
  Ed.cur = e;
}

/* ---------- истощение и прочие поправки к числам (вызывается в конце calc) ----------
   2014: 1 — помеха на проверки, 2 — скорость вдвое, 3 — помеха на атаки и спасброски, 4 — максимум хитов вдвое, 5 — скорость 0, 6 — смерть.
   2024: каждый уровень — −2 к броскам к20 (атаки, проверки, спасброски) и −5 фт скорости; 6 — смерть. */
function edCalc(c, R) {
  const n = clamp(num(c.exhaustion) || 0, 0, 6); R.exh = n;
  if (!n) return;
  const fx = R.fx, val = R.val;
  const add = (k, d) => { fx[k] = (fx[k] || 0) + d; };
  if (is24(c)) {
    const p = -2 * n;
    for (const a of ABILS) { add('mod_' + a.k, p); add('save_' + a.k, p); }
    for (const s of SKILLS) add('sk_' + s.k, p);
    add('init', p);
    c.attacks.forEach(a => add('hit_' + a.id, p));
    const sp = Math.min(val.speed, 5 * n); fx.speed -= sp; val.speed -= sp;
  } else {
    if (n >= 4) { const h = Math.floor(val.hpmax / 2); fx.hpmax -= val.hpmax - h; val.hpmax = h; }
    if (n >= 5) { fx.speed -= val.speed; val.speed = 0; }
    else if (n >= 2) { const h = Math.floor(val.speed / 2); fx.speed -= val.speed - h; val.speed = h; }
  }
}
// подсказка к истощению
function edExhText(c) {
  const n = num(c.exhaustion) || 0;
  if (is24(c)) return n ? `Истощение ${n}: −${2 * n} к броскам к20 (атаки, проверки, спасброски), −${5 * n} фт скорости${n >= 6 ? '. 6 — смерть' : ''}. Долгий отдых снимает 1 уровень` : 'Истощение (2024): каждый уровень даёт −2 к броскам к20 и −5 фт скорости; 6 — смерть';
  const L = ['помеха на проверки характеристик', 'скорость вдвое', 'помеха на атаки и спасброски', 'максимум хитов вдвое', 'скорость 0', 'смерть'];
  return n ? `Истощение ${n}: ${L.slice(0, n).join(', ')}. Долгий отдых снимает 1 уровень` : 'Истощение (2014): 1 — помеха на проверки, 2 — скорость вдвое, 3 — помеха на атаки и спасброски, 4 — максимум хитов вдвое, 5 — скорость 0, 6 — смерть';
}
// автоматическая помеха (истощение 2014): k — ключ броска (mod_, sk_, save_, hit_)
function edAutoDis(c, k) {
  if (is24(c)) return '';
  const n = num(c.exhaustion) || 0;
  if (n >= 1 && /^(mod_|sk_|init)/.test(k)) return 'истощение';
  if (n >= 3 && /^(save_|hit_)/.test(k)) return 'истощение';
  return '';
}

/* ---------- сотворение: правило бонусного действия (2014) и «одна ячейка за ход» (2024) ----------
   Не запрещает, только предупреждает. Вызывается до траты ячейки. */
function edCastNote(c, s) {
  const t = c.turn, l = num(s.lvl) || 0, tm = s.time || 'action', r = t.round || 1;
  let note = '';
  if (is24(c)) {
    // реакция обычно в чужой ход — её не считаем
    if (l > 0 && tm !== 'reaction' && t.slotR === r) note = ' · в 2024 за свой ход тратится только одна ячейка заклинаний';
    if (l > 0 && tm !== 'reaction') t.slotR = r;
  } else {
    if (t.bonusSpR === r && tm === 'action' && l > 0) note = ' · после заклинания бонусным действием в этот ход — только заговор';
    if (tm === 'bonus') { if (t.spR === r && l > 0) note = ' · вы уже сотворили заклинание в этот ход: бонусным можно, только если то было заговором'; t.bonusSpR = r; }
    if (tm === 'action') t.spR = r;
  }
  return note;
}

/* ---------- отдых ---------- */
// кости хитов на долгом отдыхе: 2014 — половина (мин. 1), 2024 — все
const edHdRegain = (c, total) => is24(c) ? total : Math.max(1, Math.floor(total / 2));
// после отдыха: героическое вдохновение людям (2024), «одно использование на коротком» (Ярость, Второе дыхание 2024)
function edRest(c, kind) {
  const out = [];
  if (kind === 'short') c.features.forEach(f => { if (f.short1 && f.reset === 'long' && (f.used || 0) > 0) { f.used--; out.push(f.name + ' +1'); } });
  if (kind === 'long' && is24(c) && /^(человек|human)/i.test(String(c.race || '').trim()) && !c.inspiration) { c.inspiration = true; out.push('героическое вдохновение'); }
  return out;
}

/* ---------- заряды умений 2024 по таблице класса ----------
   Умение из библиотеки 2024 получает максимум из столбца таблицы с тем же названием (Ярость, Второе дыхание,
   Очки сосредоточенности, Очки чародейства, Проведение божественности…), пока игрок не правил его вручную. */
const ED_COL = { 'Ярость': /^Ярост/, 'Второе дыхание': /^Второе дыхание/, 'Проведение божественности': /^Проведение божественности/, 'Источник магии': /^Очки чародейства/, 'Бардовское вдохновение': /^Бардовское вдохновение/, 'Дикий облик': /^Дикий облик/, 'Сосредоточенность монаха': /^(Очки )?сосредоточенност/i, 'Божественный канал': /^Божественный канал/ };
const ED_SHORT1 = /^(Ярость|Второе дыхание|Дикий облик|Проведение божественности)$/;
function edAutoCharges(c) {
  if (!is24(c) || typeof LIB === 'undefined') return;
  const k = LIB.classes.find(x => libLow(x.name) === libLow(c.cls) || (x.alias || []).some(a => libLow(a) === libLow(c.cls)));
  if (!k?.table || k.ed !== '2024') return;
  const l = clamp(num(c.level) || 1, 1, 20), row = k.table.rows[l - 1]; if (!row) return;
  for (const f of c.features) {
    if (!f.libId?.startsWith(k.id + '|') || f.edMan) continue;
    const nm = f.name.trim();
    if (/^Оружейное мастерство/i.test(nm)) { if (f.max) { f.max = ''; f.used = 0; } continue; }   // это число видов оружия, а не заряды
    const re = ED_COL[nm] || new RegExp('^' + nm.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const i = k.table.cols.findIndex((h, j) => j > 2 && re.test(h)); if (i < 0) continue;
    const v = num(String(row[i]).replace(/[^\d]/g, '')); if (!v) continue;
    if (num(f.max) !== v) { f.max = v; f.used = Math.min(f.used || 0, v); }
    if (ED_SHORT1.test(nm)) { f.short1 = true; f.reset = 'long'; }
    else if (!f.edR) { f.edR = 1; f.reset = /Коротк\S* или Долг\S* отдых|Короткий отдых|Короткого отдыха/i.test(f.desc) ? 'short' : 'long'; }
  }
}

/* ---------- оружейные приёмы (2024) ----------
   c.mastery = ['Длинный меч', …] — виды оружия, чьи приёмы мастерства открыты. Атака показывает приём, если её
   оружие (по названию атаки или предмета) в этом списке. */
const edLowW = s => libLow(s).replace(/[,()]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
function edWeaponOf(a) {
  const W = L24().weapons; if (!W.length) return null;
  const it = a.item && App.cur.items.find(i => i.id === a.item);
  const names = [a.name, it?.name, it?.base].filter(Boolean).map(edLowW);
  let best = null;
  for (const w of W) { const wn = edLowW(w.name); if (names.some(n => (' ' + n + ' ').includes(' ' + wn + ' ') || n.split(' ').every(x => wn.includes(x)) && n.length > 3)) if (!best || wn.length > edLowW(best.name).length) best = w; }
  return best;
}
const edMasteryMax = c => { const k = LIB.classes.find(x => libLow(x.name) === libLow(c.cls)); const i = k?.table?.cols.findIndex(h => /Оружейное мастерство/i.test(h)); return i >= 0 ? num(k.table.rows[clamp(num(c.level) || 1, 1, 20) - 1]?.[i]) || 0 : 0; };
function edMasteryChip(c, a) {
  if (!is24(c) || !(c.mastery || []).length) return '';
  const w = edWeaponOf(a); if (!w || !w.mastery || !c.mastery.includes(w.name)) return '';
  return `<span class="wm-chip" title="Приём мастерства «${esc(w.mastery)}»: ${esc(L24().mastery[w.mastery] || '')}">${esc(w.mastery)}</span>`;
}
function edMasteryPicker(anchor) {
  const c = App.cur, W = L24().weapons.filter(w => w.mastery), max = edMasteryMax(c);
  c.mastery ||= [];
  const grp = [['Простое', w => /Простое/i.test(w.kind)], ['Воинское', w => /Воинское/i.test(w.kind)]];
  popover(anchor, 'pk wmp', () => `<div class="pk-h">Оружейное мастерство <small>· ${c.mastery.length}${max ? ' из ' + max : ''}</small></div>
    <div class="pk-body">${grp.map(([g, f]) => `<div class="stk-g">${g}</div><div class="wm-grid">${W.filter(f).map(w => `<button class="wm-o${c.mastery.includes(w.name) ? ' on' : ''}" data-wm="${esc(w.name)}" title="${esc(w.mastery)}: ${esc(L24().mastery[w.mastery] || '')}"><b>${esc(w.name)}</b><small>${esc(w.mastery)}</small></button>`).join('')}</div>`).join('')}
    <p class="wm-note">${max ? `По таблице класса: ${max} видов оружия. ` : ''}После долгого отдыха один вид можно заменить.</p></div>`,
  (e, p) => { const b = e.target.closest('[data-wm]'); if (!b) return; const n = b.dataset.wm, i = c.mastery.indexOf(n); i >= 0 ? c.mastery.splice(i, 1) : c.mastery.push(n); App.touch(); p.redraw(); App.render(); });
}

/* ---------- черты 2024 для выборов ---------- */
const edFeats = (cat, lvl = 20) => L24().feats.filter(f => f.cat === cat && (f.lvl || 0) <= lvl && f.group === 'Официальные');
const edFeatByName = n => L24().feats.find(f => libLow(f.name) === libLow(n));

/* ---------- вид и предыстория (2024) ---------- */
function edOrigin(kind) {
  const c = App.cur, D = L24(), isBg = kind === 'bg', list = isBg ? D.backgrounds : D.species;
  const st = { q: '', sel: (list.find(x => libLow(x.name) === libLow(isBg ? c.background : c.race)) || {}).id || '', ab: {}, mode: '21', feat: '' };
  const cur = () => list.find(x => x.id === st.sel);
  const abBtns = x => {
    return `<div class="eo-ab"><div class="seg sm"><button class="${st.mode === '21' ? 'on' : ''}" data-eo-mode="21">+2 и +1</button><button class="${st.mode === '111' ? 'on' : ''}" data-eo-mode="111">+1 +1 +1</button></div>
      ${x.abilities.map(a => { const v = st.ab[a] || 0, sc = num(c.ab[a]) || 10; return `<button class="lc-ab${v ? ' on' : ''}" data-eo-ab="${a}"><span>${ABN[a].s}</span><b>${sc + v}</b>${v ? `<i>+${v}</i>` : ''}</button>`; }).join('')}
      <small>${st.mode === '21' ? 'первый щелчок +2, второй +1' : 'по +1 к каждой'}</small></div>`;
  };
  const okAb = () => { const v = Object.values(st.ab); return st.mode === '21' ? v.sort().join() === '1,2' : v.length === 3 && v.every(x => x === 1); };
  const body = () => {
    const x = cur(), q = libLow(st.q);
    const items = list.filter(y => !q || libLow(y.name).includes(q) || libLow(y.en).includes(q));
    return `<div class="mbox eo"><div class="eo-h"><b>${isBg ? 'Предыстория' : 'Вид'} · 2024</b><input class="eo-q" data-eo-q placeholder="Поиск" value="${esc(st.q)}" autocomplete="off"><button class="icon" data-x="1" title="Закрыть">${ic('x')}</button></div>
      <div class="eo-cols"><div class="eo-list">${['Официальные', 'Сторонние книги'].map(g => { const L = items.filter(y => (y.group || 'Официальные') === g); return L.length ? `<div class="stk-g">${g}</div>${L.map(y => `<button class="eo-it${y.id === st.sel ? ' on' : ''}" data-eo="${y.id}"><b>${esc(y.name)}</b><small>${esc(y.src || '')}</small></button>`).join('')}` : ''; }).join('')}</div>
      <div class="eo-det">${x ? (isBg ? `<h3>${esc(x.name)} <small>${esc(x.en)}</small></h3>
          <p class="eo-row"><span>Характеристики</span>${x.abilities.map(a => ABN[a].n).join(', ')}</p>${abBtns(x)}
          <p class="eo-row"><span>Черта</span>${esc(x.feat)}</p>
          <p class="eo-row"><span>Навыки</span>${x.skills.map(s => SKILLS.find(y => y.k === s)?.n).join(', ')}</p>
          ${x.tools ? `<p class="eo-row"><span>Инструменты</span>${esc(x.tools)}</p>` : ''}
          ${x.equipment ? `<p class="eo-row"><span>Снаряжение</span>${esc(x.equipment)}</p>` : ''}
          <div class="lu-txt">${libText(x.desc)}</div>`
        : `<h3>${esc(x.name)} <small>${esc(x.en)}</small></h3>
          <p class="eo-row"><span>Тип</span>${esc(x.type)}</p><p class="eo-row"><span>Размер</span>${esc(x.size)}</p><p class="eo-row"><span>Скорость</span>${x.speed} фт</p>
          ${x.traits.map(t => `<div class="eo-tr"><b>${esc(t.name)}.</b> ${libText(t.desc)}</div>`).join('')}
          <p class="eo-note">В 2024 вид не даёт прибавок к характеристикам: их даёт предыстория.</p>`) : '<p class="eo-note">Выберите слева.</p>'}</div></div>
      <div class="lu-foot"><button data-x="1">Отмена</button><button class="primary" data-eo-ok="1"${!x || (isBg && !okAb()) ? ' disabled' : ''}>${ic('check')}Применить</button></div></div>`;
  };
  const M = modal(body, (e, { close }) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.x) return close();
    if (b.dataset.eo) { st.sel = b.dataset.eo; st.ab = {}; }
    else if (b.dataset.eoMode) { st.mode = b.dataset.eoMode; st.ab = {}; }
    else if (b.dataset.eoAb) {
      const a = b.dataset.eoAb, v = st.ab[a] || 0, vals = Object.values(st.ab);
      if (st.mode === '111') { v ? delete st.ab[a] : st.ab[a] = 1; }
      else { const has2 = vals.includes(2), has1 = vals.includes(1); if (!v) st.ab[a] = !has2 ? 2 : !has1 ? 1 : 0; else if (v === 2 && !has1) st.ab[a] = 1; else delete st.ab[a]; if (!st.ab[a]) delete st.ab[a]; }
    }
    else if (b.dataset.eoOk) { close(); edOriginApply(kind, cur(), st); return; }
    else return;
    M.redraw();
  });
  $('#modal').oninput = e => { if (e.target.dataset.eoQ != null) { st.q = e.target.value; M.redraw(); const i = $('#modal [data-eo-q]'); i.focus(); i.setSelectionRange(st.q.length, st.q.length); } };
}
function edOriginApply(kind, x, st) {
  const c = App.cur; if (!x) return;
  App.snap(kind === 'bg' ? `Предыстория «${x.name}»` : `Вид «${x.name}»`);
  const add = (name, desc, key, src) => { if (c.features.some(f => f.libId === key)) return 0; c.features.push({ id: uid(), libId: key, name, lvl: 1, src, type: 'passive', max: '', used: 0, reset: 'long', desc }); return 1; };
  let n = 0;
  if (kind === 'bg') {
    // прежняя предыстория 2024 снимается целиком: её прибавки, черта и навыки
    const old = c.origin24?.bg;
    if (old) { for (const a in old.ab || {}) c.ab[a] = (num(c.ab[a]) || 10) - old.ab[a]; (old.sk || []).forEach(s => { if (c.skills[s] === 1) delete c.skills[s]; }); c.features = c.features.filter(f => !f.libId?.startsWith(old.id + '|')); }
    for (const a in st.ab) c.ab[a] = (num(c.ab[a]) || 10) + st.ab[a];
    const sk = x.skills.filter(s => !c.skills[s]); sk.forEach(s => c.skills[s] = 1);
    const ft = L24().feats.find(f => f.id === x.featId) || edFeatByName(x.feat.replace(/\s*\(.*$/, ''));
    n += add(`Черта: ${x.feat}`, ft ? ft.desc : 'Черта происхождения от предыстории.', x.id + '|feat', 'Предыстория');
    if (x.tools && !/выберите/i.test(x.tools)) { const t = x.tools.replace(/\.$/, ''); if (!c.profs.tools.includes(t)) c.profs.tools.push(t); }
    c.background = x.name;
    (c.origin24 ||= {}).bg = { id: x.id, ab: { ...st.ab }, sk };
    App._undo.msg = `Предыстория «${x.name}»: ${Object.entries(st.ab).map(([a, v]) => `${ABN[a].s} +${v}`).join(', ')}${sk.length ? ', навыки: ' + sk.map(s => SKILLS.find(y => y.k === s).n).join(', ') : ''}${n ? ', черта' : ''}`;
  } else {
    const old = c.origin24?.sp;
    if (old) c.features = c.features.filter(f => !f.libId?.startsWith(old + '|'));
    x.traits.forEach(t => { n += add(t.name, t.desc, x.id + '|' + t.name, 'Вид'); });
    c.race = x.name; if (x.speed) c.speed = x.speed;
    (c.origin24 ||= {}).sp = x.id;
    App._undo.msg = `Вид «${x.name}»: особенностей ${n}, скорость ${x.speed} фт`;
  }
  App.touch(); App.render();
}

Object.assign(ACTS, {
  'ed-origin'(b) { edOrigin(b.dataset.v); return 'keep'; },
  'ed-mastery'(b) { edMasteryPicker(b); return 'keep'; },
});
