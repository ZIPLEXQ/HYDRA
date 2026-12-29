/* Теги со значками, как в Master's Grimoire.
   Тег — просто строка в item.tags. Мета в pg.tags: { "тег": { icon, color, img } }
   icon — ключ контурного значка из TI, img — свой стикер (картинка dataURL), он важнее значка.
   Тег «существует», если он есть в мете или у какого-нибудь предмета любого персонажа.
   У особенностей свой набор тегов — FTags (мета в pg.ftags), с предметными не смешивается. */
'use strict';

/* Значки тегов. Основные — силуэты (FI, js/fantasy-icons.js, ключ «f:имя»).
   Запасные — контурные (TI, js/icons.js, ключ без приставки).
   0.3 по ошибке заменила силуэты контурными — 0.4.1 возвращает силуэты (TI_TO_FI). */
const TI_TO_FI = { swords: 'crossed-swords', shield: 'round-shield', armor: 'leather-armor', bow: 'quiver', book: 'spellbook', moneybag: 'money-bag', snow: 'frost', bolt: 'lightning', mountain: 'mountains', drop: 'water', leaf: 'sprout', chest: 'treasure-chest' };
const toFI = k => !k || k.startsWith('f:') ? k : FI[TI_TO_FI[k] || k] ? 'f:' + (TI_TO_FI[k] || k) : TI[k] ? k : '';
const Tags = {
  key: 'pg.tags', what: 'предметов',
  holders: c => c.items || [],
  init() {},
  meta: (m => {
    const back = Store.load('pg.tagsv', 0) < 2;               // один раз: вернуть силуэты
    for (const t in m) if (m[t]) m[t].icon = back || !TI[m[t].icon] ? toFI(m[t].icon) : m[t].icon;
    Store.save('pg.tagsv', 2); if (Object.keys(m).length) Store.save('pg.tags', m);
    return m;
  })(Store.load('pg.tags', {})),
  save() { Store.save(this.key, this.meta); },
  get(t) { this.init(); return this.meta[t] || {}; },
  all() {
    this.init();
    const s = new Set(Object.keys(this.meta));
    App.chars.forEach(c => this.holders(c).forEach(i => (i.tags || []).forEach(t => s.add(t))));
    return [...s].sort((a, b) => a.localeCompare(b, 'ru'));
  },
  count(t) { let n = 0; App.chars.forEach(c => this.holders(c).forEach(i => { if ((i.tags || []).includes(t)) n++; })); return n; },
  icon(t, cls = 'tg-ic') {
    const m = this.get(t);
    if (m.img) return `<img class="${cls} tg-img" src="${m.img}" alt="">`;
    if (m.icon?.startsWith('f:') && FI[m.icon.slice(2)]) return `<svg class="${cls} fi" viewBox="0 0 64 64" style="color:${m.color || '#c9c5bd'}">${FI[m.icon.slice(2)]}</svg>`;
    if (m.icon && TI[m.icon]) return `<svg class="${cls}" viewBox="0 0 24 24" style="color:${m.color || '#c9c5bd'}">${TI[m.icon]}</svg>`;
    return '';
  },
  chip(t, extra = '') { return `<span class="tg" ${extra}>${this.icon(t)}<span>${esc(t)}</span></span>`; },
  rename(old, nw) {
    nw = nw.trim(); if (!nw || nw === old) return;
    if (this.meta[old]) { this.meta[nw] = this.meta[nw] || this.meta[old]; delete this.meta[old]; }
    App.chars.forEach(c => this.holders(c).forEach(i => { if (i.tags?.includes(old)) i.tags = [...new Set(i.tags.map(x => x === old ? nw : x))]; }));
    this.save(); App.saveAll();
  },
  remove(t) {
    delete this.meta[t];
    App.chars.forEach(c => this.holders(c).forEach(i => { if (i.tags) i.tags = i.tags.filter(x => x !== t); }));
    this.save(); App.saveAll();
  },
};

// теги особенностей: свой набор. Первый запуск — забрать из общих тегов те, что стоят только на особенностях
const FTags = Object.assign(Object.create(Tags), {
  key: 'pg.ftags', what: 'особенностей',
  holders: c => c.features || [],
  meta: Store.load('pg.ftags', null),
  init() {
    if (this.meta) return;
    this.meta = {};
    const onF = new Set(), onI = new Set();
    App.chars.forEach(c => { (c.features || []).forEach(f => (f.tags || []).forEach(t => onF.add(t))); (c.items || []).forEach(i => (i.tags || []).forEach(t => onI.add(t))); });
    for (const t of onF) { if (Tags.meta[t]) this.meta[t] = { ...Tags.meta[t] }; if (!onI.has(t)) Reflect.deleteProperty(Tags.meta, t); }
    Tags.save(); this.save();
  },
});

/* ---------- всплывающее окошко рядом с кнопкой ---------- */
function popover(anchor, cls, draw, onClick) {
  const p = $('#pop');
  p._close?.();
  p.className = 'pop ' + cls; p.hidden = false;
  // после перерисовки листа кнопка-якорь заменяется новой: находим её двойника, иначе окно остаётся на месте
  const sig = el => el.tagName + '|' + el.className + '|' + Object.entries(el.dataset).sort().join(';');
  const aSig = sig(anchor);
  const place = () => {
    if (!anchor.isConnected) {
      const twin = [...document.querySelectorAll(anchor.tagName)].find(el => !p.contains(el) && sig(el) === aSig);
      if (twin) anchor = twin; else if (p.style.top) return;
    }
    const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
    let x = Math.min(r.left, innerWidth - w - 10), y = r.bottom + 6;
    if (y + h > innerHeight - 10) y = Math.max(10, r.top - h - 6);
    p.style.left = Math.max(10, x) + 'px'; p.style.top = y + 'px';
  };
  const redraw = () => { p.innerHTML = draw(); place(); };
  const close = () => { p.hidden = true; p.innerHTML = ''; p.onclick = p.oninput = p.onkeydown = p._close = null; document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', key); };
  const off = e => { if (!p.contains(e.target) && !anchor.contains(e.target)) close(); };
  const key = e => { if (e.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('mousedown', off, true); document.addEventListener('keydown', key); }, 0);
  p.onclick = e => onClick(e, { redraw, close });
  p._close = close;
  redraw();
  return { p, redraw, close };
}

/* ---------- выбор значка и цвета для тега ---------- */
function iconPicker(anchor, tag, onDone, T = Tags) {
  const m = Object.assign({}, T.get(tag));
  let color = m.color || TAG_COLORS[4], tiOpen = !!m.icon && !m.icon.startsWith('f:');
  const apply = () => { T.meta[tag] = { icon: m.icon || '', color: m.icon ? color : '', img: m.img || '' }; T.save(); onDone(); };
  popover(anchor, 'stk', () => `
    <div class="pk-h">Значок тега «${esc(tag)}»</div>
    <div class="stk-colors">${TAG_COLORS.map(c => `<button class="stk-c${c === color ? ' on' : ''}" data-c="${c}" style="--c:${c}"></button>`).join('')}</div>
    <div class="pk-body">
      <div class="stk-g">Свои стикеры</div>
      <div class="stk-grid">
        ${m.img ? `<button class="stk on" data-img="keep"><img src="${m.img}" alt=""></button>` : ''}
        <button class="stk up" data-up="1" title="Загрузить картинку (PNG, SVG, JPG)">${ic('image')}</button>
      </div>
      ${FI_GROUPS.map(([g, list]) => `<div class="stk-g">${g}</div><div class="stk-grid">${list.split(' ').map(k => `<button class="stk${'f:' + k === m.icon && !m.img ? ' on' : ''}" data-i="f:${k}" title="${k}"><svg class="fi" viewBox="0 0 64 64" style="color:${color}">${FI[k]}</svg></button>`).join('')}</div>`).join('')}
      <button class="stk-more" data-ti="1">${ic(tiOpen ? 'down' : 'chev')} Контурные значки (${Object.values(TI_GROUPS).reduce((n, [, l]) => n + l.split(' ').length, 0)})</button>
      ${tiOpen ? TI_GROUPS.map(([g, list]) => `<div class="stk-g">${g}</div><div class="stk-grid">${list.split(' ').map(k => `<button class="stk${k === m.icon && !m.img ? ' on' : ''}" data-i="${k}" title="${k}"><svg viewBox="0 0 24 24" style="color:${color}">${TI[k]}</svg></button>`).join('')}</div>`).join('') : ''}
    </div>
    <div class="pk-foot"><button data-none="1">Без значка</button></div>`,
  async (e, { redraw, close }) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ti) { tiOpen = !tiOpen; redraw(); return; }
    if (b.dataset.c) { color = b.dataset.c; if (m.icon && !m.img) apply(); redraw(); }
    else if (b.dataset.i) { m.icon = b.dataset.i; m.img = ''; apply(); redraw(); }
    else if (b.dataset.none) { m.icon = ''; m.img = ''; apply(); close(); }
    else if (b.dataset.up) {
      const f = await pickFile('image/*'); if (!f) return;
      try { m.img = await readImage(f, 96, 'image/png'); m.icon = ''; apply(); redraw(); } catch { toast('Не удалось прочитать картинку'); }
    }
  });
}

/* ---------- выбор тегов для предмета ---------- */
function tagPicker(anchor, item, onChange, title = 'Теги предмета', T = Tags) {
  item.tags = item.tags || [];
  const { p } = popover(anchor, 'pk', () => {
    const tags = T.all();
    return `<div class="pk-h">${title}</div>
      <div class="pk-body"><div class="pk-chips">${tags.map(t => `<button class="pk-chip${item.tags.includes(t) ? ' on' : ''}" data-tg="${esc(t)}">${T.icon(t)}${esc(t)}</button>`).join('') || '<p class="pk-note">Тегов пока нет. Впишите первый ниже.</p>'}</div></div>
      <div class="pk-new"><input id="pk-new" placeholder="Новый тег…"><button data-add="1">${ic('plus')}</button></div>
      <div class="pk-foot"><button data-man="1">${ic('gear')} Управление тегами</button></div>`;
  }, (e, { redraw, close }) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tg) { const t = b.dataset.tg; item.tags = item.tags.includes(t) ? item.tags.filter(x => x !== t) : [...item.tags, t]; onChange(); redraw(); }
    else if (b.dataset.add) add(redraw);
    else if (b.dataset.man) { close(); openTagManager(T); }
  });
  const add = redraw => {
    const i = $('#pk-new', p), t = i.value.trim(); if (!t) return;
    if (!item.tags.includes(t)) item.tags.push(t);
    if (!T.meta[t]) { T.meta[t] = { icon: '', color: '' }; T.save(); }
    onChange(); redraw(); setTimeout(() => $('#pk-new', p)?.focus(), 0);
  };
  p.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'pk-new') { e.preventDefault(); $('[data-add]', p).click(); } };
}

/* ---------- окно управления тегами ---------- */
function openTagManager(T = Tags) {
  const draw = () => {
    const tags = T.all();
    return `<div class="mbox tagman">
      <div class="mh"><b>Теги ${T.what}</b><button class="icon" data-x="1">${ic('x')}</button></div>
      <p class="mnote">Значок или свой стикер, цвет и название. ${T === FTags ? 'Эти теги — только для особенностей, с тегами предметов не смешиваются.' : 'Тег виден на предметах и в фильтре инвентаря у всех персонажей.'}</p>
      <div class="tm-list">${tags.map(t => `<div class="tm-row" data-tag="${esc(t)}">
          <button class="tm-ico" data-ico="1" title="Выбрать значок">${T.icon(t) || ic('tag')}</button>
          <input class="tm-name" value="${esc(t)}">
          <span class="tm-cnt">${T.count(t)}</span>
          <button class="icon danger" data-del="1" title="Удалить тег">${ic('trash')}</button>
        </div>`).join('') || '<p class="mnote">Тегов пока нет.</p>'}</div>
      <div class="pk-new"><input id="tm-new" placeholder="Новый тег…"><button data-add="1">${ic('plus')} Добавить</button></div>
    </div>`;
  };
  modal(draw, (e, { redraw, close }) => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.tm-row'), t = row?.dataset.tag;
    if (b.dataset.x) close();
    else if (b.dataset.ico) iconPicker(b, t, () => { redraw(); App.render(); }, T);
    else if (b.dataset.del) { T.remove(t); redraw(); App.render(); }
    else if (b.dataset.add) { const i = $('#tm-new'), v = i.value.trim(); if (v && !T.meta[v]) { T.meta[v] = { icon: '', color: '' }; T.save(); } redraw(); App.render(); $('#tm-new')?.focus(); }
  }, {
    change: (e, { redraw }) => { if (e.target.classList.contains('tm-name')) { T.rename(e.target.closest('.tm-row').dataset.tag, e.target.value); redraw(); App.render(); } },
    enter: e => { if (e.target.id === 'tm-new') $('[data-add]', $('#modal')).click(); },
  });
}

/* ---------- модальное окно ---------- */
function modal(draw, onClick, opt = {}) {
  const md = $('#modal');
  const redraw = () => { md.innerHTML = draw(); };
  const close = () => { md.hidden = true; document.documentElement.classList.remove('m-open'); md.innerHTML = ''; md.onclick = md.onchange = md.onkeydown = null; document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape' && $('#pop').hidden) close(); };
  md.hidden = false; document.documentElement.classList.add('m-open'); redraw();   // m-open: лист под окном замирает (css/calm.css)
  md.onclick = e => { if (e.target === md) return close(); onClick(e, { redraw, close }); };
  md.onchange = e => opt.change?.(e, { redraw, close });
  md.onkeydown = e => { if (e.key === 'Enter') opt.enter?.(e, { redraw, close }); };
  document.addEventListener('keydown', key);
  return { redraw, close };
}
