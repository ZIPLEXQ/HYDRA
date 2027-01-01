/* Приложение: персонажи, шапка, темы, отдых, импорт и экспорт, сохранение. */
'use strict';

/* Темы — только цвета (сами цвета в css/app.css, блок [data-theme="…"]).
   Чтобы добавить тему: блок в CSS + строка здесь. sw — три цвета для значка. */
const THEMES = [
  { id: 'forge', name: 'Кузница', hint: 'графит и алый', sw: ['#e2333d', '#38d6ae', '#2d2d35'] },
  { id: 'sand', name: 'Пергамент', hint: 'песок, охра, коричневый', sw: ['#d9a441', '#c99a5e', '#433526'] },
  { id: 'arcane', name: 'Аркана', hint: 'ночная синева и фиолет', sw: ['#8b5cf6', '#4fd1e0', '#2d2d46'] },
  { id: 'deep', name: 'Глубины', hint: 'морская вода и латунь', sw: ['#d99a3d', '#5fd6c4', '#24484f'] },
  { id: 'moon', name: 'Лунный сад', hint: 'слива, роза, старое золото', sw: ['#c24e80', '#c9a86a', '#45325f'] },
  { id: 'wild', name: 'Дебри', hint: 'хвоя, мох, лишайник', sw: ['#8cbf6a', '#63d9b8', '#2f4836'] },
];

const App = {
  chars: [], cur: null, R: null,
  tab: (t => ['combat', 'attacks', 'spells', 'inv', 'feats', 'journal', 'notes', 'bio'].includes(t) ? t : 'combat')(Store.load('pg.tab', 'combat')),
  theme: (t => THEMES.some(x => x.id === t) ? t : 'forge')(Store.load('pg.theme', 'forge')),
  focusNew: '',
  _undo: null,

  init() {
    this.chars = (Store.load('pg.chars', []) || []).map(normalize);
    if (!this.chars.length) this.chars.push(normalize(sampleChar()));
    const id = Store.load('pg.cur', '');
    this.cur = this.chars.find(c => c.id === id) || this.chars[0];
    this.setTheme(this.theme); numFix();
    const sh = $('#sheet');
    sh.addEventListener('input', onInput);
    sh.addEventListener('change', onChange);
    // поле с эффектом: при правке показываем своё число без эффекта
    sh.addEventListener('focusin', e => { const el = e.target, k = el.dataset?.ov; if (k && el.classList.contains('fxon') && this.cur.ov[k] != null) el.value = this.cur.ov[k]; });
    // конец переименования: ушли из поля или нажали Enter
    sh.addEventListener('focusout', e => { const id = e.target.dataset?.eid; if (id && EDIT.has(id) && e.target.value.trim()) { EDIT.delete(id); const el = e.target; setTimeout(() => { if (el.isConnected) el.outerHTML = nameCell(el.dataset.k, id, el.value); }, 0); } });
    sh.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.dataset?.eid || e.target.matches('[data-k^="hp."],[data-ov="hpmax"]'))) e.target.blur(); });
    // вышли из поля хитов — применяем и показываем анимацию
    sh.addEventListener('focusout', e => { if (e.target.matches?.('[data-k^="hp."],[data-ov="hpmax"],[data-k="speed"]')) setTimeout(refresh, 0); });
    // скорость под эффектом: при правке показываем своё значение, а не итог
    sh.addEventListener('focusin', e => { const el = e.target; if (el.matches?.('[data-k="speed"]') && el.classList.contains('fxon')) { el.value = this.cur.speed ?? ''; el.classList.remove('fxon', 'fxdn'); } });
    document.addEventListener('click', e => { if ($('#sheet').contains(e.target) || e.target.closest('#pop')) onClick(e); });
    $('.top').addEventListener('click', e => this.topClick(e));
    addEventListener('beforeunload', () => this.flush());
    this.drawChars(); this.render();
  },

  /* ---------- отрисовка ---------- */
  render() {
    const y = scrollY, act = document.activeElement, key = act?.dataset?.k || act?.dataset?.ov;
    $('#sheet').innerHTML = sheetHtml(this.cur);
    $$('#sheet textarea').forEach(grow);
    refresh(); ptBind(); ptApply(); hpBind();
    scrollTo(0, y);
    const f = this.focusNew ? $(`[data-k="${this.focusNew}"]`) : key ? $(`[data-k="${key}"],[data-ov="${key}"]`) : null;
    if (f && (this.focusNew || act !== document.body)) f.focus({ preventScroll: !this.focusNew });
    this.focusNew = '';
    if (this._undo?.pending) { this._undo.pending = false; toast(this._undo.msg, { label: 'Отменить', run: () => this.undo() }); }
  },
  renderKeepPop() { this.render(); },
  drawChars() {
    const c = this.cur;
    $('#cs-name').textContent = c.name || 'Без имени';
    $('#cs-av').innerHTML = c.portrait ? `<img src="${c.portrait}" alt="">` : ic('user');
    $$('#seg-ed button').forEach(b => b.classList.toggle('on', b.dataset.v === c.edition));
  },

  /* ---------- сохранение ---------- */
  touch() {
    this.cur.updated = Date.now();
    $('#saved').textContent = 'Сохраняю…';
    clearTimeout(this._t);
    this._t = setTimeout(() => this.flush(), 400);
  },
  flush() {
    clearTimeout(this._t);
    if (Store.save('pg.chars', this.chars)) $('#saved').textContent = 'Сохранено';
    Store.save('pg.cur', this.cur.id);
  },
  saveAll() { this.flush(); },
  snap(msg) { this._undo = { id: this.cur.id, json: JSON.stringify(this.cur), msg, pending: true }; },
  undo() {
    const u = this._undo; if (!u) return;
    const i = this.chars.findIndex(c => c.id === u.id);
    const restored = normalize(JSON.parse(u.json));
    if (i >= 0) this.chars[i] = restored; else this.chars.push(restored);
    this.cur = restored; this._undo = null;
    this.flush(); this.drawChars(); this.render();
  },

  /* ---------- темы ---------- */
  setTheme(t) {
    const th = THEMES.find(x => x.id === t) || THEMES[0];
    this.theme = th.id; document.body.dataset.theme = th.id; Store.save('pg.theme', th.id);
    $('#th-sw').innerHTML = th.sw.map(c => `<i style="background:${c}"></i>`).join('');
    $('#th-name').textContent = th.name;
  },
  themeMenu(b) {
    popover(b, 'themep', () => THEMES.map(x => `<button class="th-opt${x.id === this.theme ? ' on' : ''}" data-th="${x.id}"><span class="sw">${x.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span><b>${x.name}</b><small>${x.hint}</small></button>`).join(''),
      (e, p) => { const o = e.target.closest('[data-th]'); if (o) { this.setTheme(o.dataset.th); p.redraw(); } });
  },

  /* ---------- отдых ---------- */
  rest(kind) {
    const c = this.cur, R = calc(c);
    this.snap(kind === 'long' ? 'Долгий отдых: хиты, ячейки и способности восстановлены' : 'Короткий отдых: способности «до короткого отдыха» восстановлены');
    c.features.forEach(a => { if (a.reset === 'short' || (kind === 'long' && a.reset !== 'none')) a.used = 0; });
    if (kind === 'long') {
      c.hp.cur = null; c.hp.temp = 0;
      c.slots.forEach(s => s.used = 0);
      c.hd.used = Math.max(0, (c.hd.used || 0) - (typeof edHdRegain === 'function' ? edHdRegain(c, R.val.hdtotal) : Math.max(1, Math.floor(R.val.hdtotal / 2))));   // 2024 — все кости
      c.death = { s: 0, f: 0 };
      if (c.exhaustion > 0) c.exhaustion--;
    }
    fxRest(c, kind);
    const ich = [...(typeof itemsRest === 'function' ? itemsRest(c, kind) : []), ...(typeof edRest === 'function' ? edRest(c, kind) : [])];
    if (ich.length && this._undo) this._undo.msg += ` · также: ${ich.join(', ')}`;
    c.turn = { action: false, bonus: false, reaction: false, round: 1 };
    this.touch(); this.render();
  },

  /* ---------- персонажи ---------- */
  open(id) { this.flush(); this.cur = this.chars.find(c => c.id === id) || this.chars[0]; OPEN.clear(); this.flush(); this.drawChars(); this.render(); scrollTo(0, 0); },
  add(c) { this.chars.push(c); this.open(c.id); },
  charMenu(anchor) {
    popover(anchor, 'pk chars', () => `
      <div class="pk-h">Персонажи</div>
      <div class="ch-list">${this.chars.map(c => `<button class="ch${c === this.cur ? ' on' : ''}" data-id="${c.id}">
        <span class="ch-av">${c.portrait ? `<img src="${c.portrait}" alt="">` : ic('user')}</span>
        <span class="ch-t"><b>${esc(c.name || 'Без имени')}</b><small>${esc([c.cls && `${c.cls} ${c.level}`, c.race].filter(Boolean).join(' · ') || 'не заполнено')}</small></span></button>`).join('')}</div>
      <div class="pk-foot col">
        <button data-a="new">${ic('plus')} Новый персонаж</button>
        <button data-a="dup">${ic('copy')} Копия текущего</button>
        <button data-a="imp">${ic('import')} Импорт из файла (.json)</button>
        <button data-a="exp">${ic('export')} Сохранить в файл (.json)</button>
        <button data-a="del" class="danger">${ic('trash')} Удалить текущего</button>
      </div>`,
    async (e, { close }) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.id) { close(); this.open(b.dataset.id); return; }
      const a = b.dataset.a; close();
      if (a === 'new') { const c = newChar(); this.add(c); this.focusNew = 'name'; this.render(); $('[data-k="name"]')?.select(); }
      else if (a === 'dup') { const c = normalize(JSON.parse(JSON.stringify(this.cur))); c.id = uid(); c.name = (c.name || '') + ' (копия)'; this.add(c); }
      else if (a === 'exp') this.exportJson();
      else if (a === 'imp') this.importJson();
      else if (a === 'del') {
        const gone = this.cur, i = this.chars.indexOf(gone);
        this.chars.splice(i, 1);
        if (!this.chars.length) this.chars.push(newChar());
        this.open(this.chars[Math.max(0, i - 1)].id);
        toast(`«${gone.name || 'Без имени'}» удалён`, { label: 'Вернуть', run: () => { this.chars.splice(i, 0, gone); this.open(gone.id); } });
      }
    });
  },
  exportJson() {
    const c = this.cur;
    const tags = {}; c.items.forEach(i => (i.tags || []).forEach(t => { if (Tags.meta[t]) tags[t] = Tags.meta[t]; }));
    const ftags = {}; c.features.forEach(f => (f.tags || []).forEach(t => { const m = FTags.get(t); if (m.icon || m.img) ftags[t] = m; }));
    download(`${(c.name || 'персонаж').replace(/[\\/:*?"<>|]/g, '_')}.json`, JSON.stringify({ app: 'players-grimoire', v: 1, char: c, tags, ftags }, null, 1));
  },
  async importJson() {
    const f = await pickFile('.json,application/json'); if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const c = normalize(d.char || d);
      if (!c.ab || !c.name && c.name !== '') throw 0;
      if (this.chars.some(x => x.id === c.id)) c.id = uid();
      for (const t in d.tags || {}) if (!Tags.meta[t]) Tags.meta[t] = d.tags[t];
      FTags.init(); for (const t in d.ftags || {}) if (!FTags.meta[t]) FTags.meta[t] = d.ftags[t];
      Tags.save(); FTags.save(); this.add(c); toast(`Импортирован «${c.name}»`);
    } catch { toast('Это не файл персонажа HYDRA'); }
  },

  /* ---------- шапка ---------- */
  topClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.closest('#seg-ed')) { if (this.cur.edition === b.dataset.v) return; this.snap(b.dataset.v === '2024' ? 'Редакция 2024: библиотека, истощение, отдых и действия по новым правилам. Записанное в листе не меняется' : 'Редакция 2014'); this.cur.edition = b.dataset.v; this.drawChars(); this.touch(); this.render(); return; }
    switch (b.id) {
      case 'btn-chars': return this.charMenu(b);
      case 'btn-theme': return this.themeMenu(b);
      case 'btn-short': return this.rest('short');
      case 'btn-long': return this.rest('long');
      case 'btn-export': return this.exportJson();
      case 'btn-settings': return openSettings();
    }
  },
};

/* Ровные цифры. У шрифта цифры сидят не по центру строки (место под хвосты букв),
   поэтому в кругах и плашках они казались ниже и левее. Меряем сам шрифт и даём CSS поправку --ndy. */
function numFix() {
  try {
    const fam = getComputedStyle(document.body).getPropertyValue('--num').trim();
    const x = document.createElement('canvas').getContext('2d'); x.font = `700 100px ${fam}`;
    const m = x.measureText('0123456789'), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
    if (!A) return;
    const mid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;   // середина цифр над базовой линией
    const dy = ((100 - (A + D)) / 2 + A - mid - 50) / 100;                       // > 0 — цифры ниже центра
    document.body.style.setProperty('--ndy', dy.toFixed(3) + 'em');
  } catch { }
}

/* Пример персонажа при первом запуске, чтобы лист не был пустым */
function sampleChar() {
  const c = newChar('Лиара Тенистая');
  Object.assign(c, { cls: 'Плут', subclass: 'Мистический ловкач', race: 'Полурослик (легконогий)', background: 'Преступник', alignment: 'Хаотично-добрая', level: 5, xp: 7200, speed: 25 });
  c.ab = { str: 8, dex: 18, con: 14, int: 14, wis: 12, cha: 10 };
  c.saves = { dex: 1, int: 1 };
  c.skills = { acrobatics: 1, investigation: 1, perception: 1, deception: 1, sleight: 2, stealth: 2 };
  c.ov = { ac: 16 };
  c.hp = { cur: 28, temp: 5 };
  c.hd = { die: 8, used: 2 };
  c.spellAb = 'int';
  c.slots[0] = { max: 3, used: 1 };
  c.attacks = [
    { id: uid(), name: 'Рапира', ab: 'dex', prof: true, magic: '', dice: '1к8', type: 'колющий', range: '5 фт', addMod: true, notes: 'Фехтовальное' },
    { id: uid(), name: 'Короткий лук', ab: 'dex', prof: true, magic: '', dice: '1к6', type: 'колющий', range: '80/320 фт', addMod: true, notes: '' },
    { id: uid(), name: 'Огненный снаряд', ab: 'int', prof: true, magic: '', dice: '2к10', type: 'огонь', range: '120 фт', addMod: false, notes: 'Заговор' },
  ];
  c.actions = [
    { id: uid(), name: 'Скрытая атака 3к6', lvl: 1, type: 'free', max: '', used: 0, reset: 'none', desc: 'Раз в ход, при преимуществе или союзнике рядом с целью.' },
    { id: uid(), name: 'Хитрое действие', lvl: 2, type: 'bonus', max: '', used: 0, reset: 'none', desc: 'Рывок, Отход или Засада.' },
    { id: uid(), name: 'Невероятное уклонение', lvl: 5, type: 'reaction', max: '', used: 0, reset: 'none', desc: 'Половина урона от видимой атаки.' },
    { id: uid(), name: 'Везение', lvl: 4, type: 'free', max: 3, used: 1, reset: 'long', desc: 'Домашнее правило стола: переброс любой кости.' },
  ];
  c.spells = [
    { id: uid(), name: 'Рука мага', lvl: 0, time: 'action', range: '30 фт', dur: '1 минута', prep: true, desc: 'Невидимая рука для Ловкости рук на расстоянии.' },
    { id: uid(), name: 'Малая иллюзия', lvl: 0, time: 'action', range: '30 фт', dur: '1 минута', prep: true },
    { id: uid(), name: 'Щит', lvl: 1, time: 'reaction', range: 'на себя', dur: '1 раунд', prep: true, desc: '+5 к КД до начала вашего хода.' },
    { id: uid(), name: 'Бесшумный образ', lvl: 1, time: 'action', range: '60 фт', dur: '10 минут', conc: true, prep: true },
  ];
  c.items = [
    { id: uid(), name: 'Проклёпанная кожа', qty: 1, w: 13, eq: true, tags: ['Доспех'] },
    { id: uid(), name: 'Рапира', qty: 1, w: 2, eq: true, tags: ['Оружие'] },
    { id: uid(), name: 'Короткий лук', qty: 1, w: 2, tags: ['Оружие'] },
    { id: uid(), name: 'Стрелы', qty: 17, w: 0.05, fav: true, tags: ['Боеприпасы'] },
    { id: uid(), name: 'Зелье лечения', qty: 2, w: 0.5, fav: true, act: 'bonus', tags: ['Зелья'], desc: 'Восстанавливает 2к4+2 хитов.' },
    { id: uid(), name: 'Воровские инструменты', qty: 1, w: 1, fav: true, tags: ['Инструменты'] },
  ];
  c.coins = { cp: 14, sp: 32, gp: 87, pp: 2 };
  c.profs = { armor: 'Лёгкие доспехи', weapons: 'Простое оружие, длинные мечи, рапиры, короткие мечи, ручные арбалеты', tools: 'Воровские инструменты, игральные кости', languages: 'Общий, язык полуросликов, воровской жаргон' };
  c.features = [
    { id: uid(), name: 'Экспертиза', lvl: 1, src: 'Класс', desc: 'Двойной бонус мастерства к Скрытности и Ловкости рук.' },
    { id: uid(), name: 'Везучий', src: 'Раса', desc: 'Выпала 1 на к20: перебросьте кость.' },
    { id: uid(), name: 'Природная скрытность', src: 'Раса', desc: 'Можно прятаться за существом крупнее вас.' },
    { id: uid(), name: 'Связи в преступном мире', src: 'Предыстория', desc: 'Надёжный контакт для передачи вестей.' },
  ];
  c.journal = [{ id: uid(), date: '2026-11-21', title: 'Сессия 12', text: 'Нашли карту катакомб под храмом. Жрец что-то скрывает.' }];
  c.bio = Object.assign(c.bio, { age: '27', height: '3 фт 1 дюйм', weight: '38 фнт', eyes: 'Зелёные', skin: 'Смуглая', hair: 'Чёрные, коротко', appearance: 'Тёмный плащ с капюшоном, на запястье тонкий шрам.', traits: 'Всегда держу запасной план. И запасной к запасному.', ideals: 'Свобода. Цепи созданы, чтобы их разбивать.', bonds: 'В долгу перед старым скупщиком, который вытащил меня из тюрьмы.', flaws: 'Не могу пройти мимо запертой двери.', backstory: 'Выросла в портовых кварталах Врат Балдура.' });
  if (!Store.load('pg.tags', null)) {
    Tags.meta = { 'Оружие': { icon: 'f:sword', color: '#e2333d' }, 'Доспех': { icon: 'f:leather-armor', color: '#4fb3d9' }, 'Зелья': { icon: 'f:potion', color: '#9fd356' }, 'Боеприпасы': { icon: 'f:quiver', color: '#c9a46b' }, 'Инструменты': { icon: 'f:key', color: '#f2b233' } };
    Tags.save();
  }
  return c;
}

document.addEventListener('DOMContentLoaded', () => App.init());

/* ---------- свои стрелки у числовых полей (вместо системных) ----------
   Любой input[type=number] оборачивается в .nspin с двумя кнопками; зажатая кнопка повторяет шаг. */
const NumSpin = {
  chev: up => `<svg viewBox="0 0 12 8"><path d="${up ? 'M2 6.2 6 2.2l4 4' : 'M2 1.8l4 4 4-4'}"/></svg>`,
  wrap(inp) {
    if (inp.dataset.spin || inp.closest('.nspin')) return;
    inp.dataset.spin = '1';
    const w = document.createElement('span'); w.className = 'nspin';
    inp.replaceWith(w); w.appendChild(inp);
    const b = document.createElement('span'); b.className = 'ns-btns';
    b.innerHTML = `<button type="button" tabindex="-1" data-d="1" title="Больше">${this.chev(1)}</button><button type="button" tabindex="-1" data-d="-1" title="Меньше">${this.chev(0)}</button>`;
    w.appendChild(b);
  },
  step(inp, d) {
    if (inp.disabled || inp.readOnly) return;
    const before = inp.value;
    if (inp.value === '' ) inp.value = inp.min || 0; else d > 0 ? inp.stepUp() : inp.stepDown();
    if (inp.value !== before) { inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
  },
  init() {
    const scan = root => root.querySelectorAll?.('input[type="number"]:not([data-spin])').forEach(i => this.wrap(i));
    scan(document);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches('input[type="number"]')) this.wrap(n); else scan(n); } })
      .observe(document.body, { childList: true, subtree: true });
    let t1, t2, cur;
    const stop = () => { clearTimeout(t1); clearInterval(t2); cur = null; };
    document.addEventListener('mousedown', e => {
      const bt = e.target.closest('.ns-btns button'); if (!bt || e.button) return;
      e.preventDefault();
      const w = bt.closest('.nspin'), d = +bt.dataset.d, get = () => w.isConnected ? w.querySelector('input') : $(`#${CSS.escape(w.querySelector('input').id)}`);
      cur = 1; this.step(get(), d);
      t1 = setTimeout(() => { t2 = setInterval(() => { const i = get(); i ? this.step(i, d) : stop(); }, 90); }, 380);
    });
    document.addEventListener('mouseup', stop);
    window.addEventListener('blur', stop);
  },
};
document.addEventListener('DOMContentLoaded', () => NumSpin.init());
