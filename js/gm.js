/* Стол ведущего: открывается вместо листа, когда в комнату входят с кодом ведущего.
   Партия (карточки, пассивки против Сл, листы), кубы ведущего (скрытые по умолчанию),
   история событий с фильтром, инициатива (порядок ходов видят игроки), заметки.
   Хранение: pg.gmInit — инициатива, pg.gmNotes — заметки, pg.gmUi — вкладка и настройки. */
'use strict';

const GM_DICE = [4, 6, 8, 10, 12, 20, 100];
const GM_PASS = [['pp', 'Внимательность', 'eye', 'Вним.'], ['pi', 'Проницательность', 'insp', 'Прониц.'], ['pv', 'Анализ', 'book', 'Анализ']];
const GM_DC = [[5, 'Очень легко'], [10, 'Легко'], [15, 'Средне'], [20, 'Трудно'], [25, 'Очень трудно'], [30, 'Почти невозможно']];
/* кто есть кто в бою: значок и цвет рядом с именем */
const GM_KIND = [['pc', 'Игрок', 'user'], ['foe', 'Враг', 'skull'], ['ally', 'Союзник', 'flag']];
const GM_CROWN = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/></svg>';
const GM_SWORDS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 14.5 3 21M3 18l3 3M14.5 6.5 18 3h3v3l-3.5 3.5"/></svg>';
const GM_NOTE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 11h8M8 15h8M8 19h5"/></svg>';
const GM_DIE = f => {
  const P = { 4: 'M12 3 21 19H3z', 6: 'M5 5h14v14H5z', 8: 'M12 2 21 12 12 22 3 12z', 10: 'M12 2 21 10 12 22 3 10z', 12: 'M12 2.5 20.5 8.7 17.3 19H6.7L3.5 8.7z', 20: 'M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z', 100: 'M12 2 21 10 12 22 3 10z' };
  return `<svg class="gm-die-s" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[f]}"/></svg>`;
};

const GM = {
  on: false, tab: 'party', filter: 'all', pool: {}, mod: 0, adv: '', hide: true, label: '',
  passK: 'pp', passDc: '', kick: '', addKind: 'foe', amt: {},
  init: { list: [], round: 1, turn: 0 },

  enter() {
    if (this.on) return this.update('welcome');
    this.on = true;
    Object.assign(this, Store.load('pg.gmUi', {}));
    this.init = Store.load('pg.gmInit', this.init);
    document.body.classList.add('gm-mode');
    let el = $('#gm');
    if (!el) {
      el = document.createElement('section'); el.id = 'gm'; el.className = 'gm';
      $('#sheet').after(el);
      el.addEventListener('click', e => this.click(e));
      el.addEventListener('input', e => this.input(e));
      el.addEventListener('change', e => this.change(e));
      el.addEventListener('contextmenu', e => { const b = e.target.closest('[data-g="die"]'); if (b) { e.preventDefault(); this.addDie(+b.dataset.v, -1); } });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.gm-roll-in')) { e.preventDefault(); this.roll(); } if (e.key === 'Enter' && e.target.closest('.gm-addm')) { e.preventDefault(); this.addMonster(); } });
    }
    el.hidden = false;
    this.draw(); this.broadcast();
    scrollTo(0, 0);
  },
  exit() {
    if (!this.on) return;
    this.on = false; document.body.classList.remove('gm-mode');
    const el = $('#gm'); if (el) { el.hidden = true; el.innerHTML = ''; }
    App.render();
  },
  show() { scrollTo({ top: 0, behavior: Anim.scroll }); },
  saveUi() { Store.save('pg.gmUi', { tab: this.tab, hide: this.hide, passK: this.passK }); },

  /* ---------- данные ---------- */
  pcs() { return [...Room.members.values()].filter(m => m.role !== 'gm' && m.char); },
  color(pid) {
    // свой цвет у каждого игрока — стабильно по id
    let h = 0; for (const ch of String(pid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return 'var(--gm-c' + (h % 6) + ')';
  },
  update(t) {
    if (!this.on) return;
    if (t === 'roll' || t === 'cleared') return this.drawFeed();
    if (t === 'member' || t === 'gone' || t === 'welcome') {
      this.drawHead(); this.drawFilters(); this.drawFeed();
      if (this.tab === 'party') this.drawParty();
      if (this.tab === 'init' && !$('#gm .gm-init').contains(document.activeElement)) this.drawInit();
    }
  },

  /* ---------- раскладка ---------- */
  draw() {
    const el = $('#gm');
    el.innerHTML = `<div class="gm-top"></div>
      <div class="gm-body">
        <div class="gm-main"></div>
        <aside class="gm-side">
          <div class="gm-card gm-dice"></div>
          <div class="gm-card gm-hist"><div class="gm-ch"><b>${ic('scroll')}История событий</b><small>последние ${Room.feed.length}</small>
            <button class="icon" data-g="clear" title="Очистить историю у всех">${ic('trash')}</button></div>
            <div class="gm-filt"></div><div class="gm-feed"></div></div>
        </aside>
      </div>`;
    this.drawHead(); this.drawMain(); this.drawDice(); this.drawFilters(); this.drawFeed();
  },
  drawHead() {
    const on = this.pcs().filter(m => m.online).length, code = Room.cfg.code.split('-')[0];
    const tabs = [['party', 'Партия', 'users'], ['init', 'Инициатива', 'hourglass'], ['notes', 'Заметки', 'scroll']];
    $('#gm .gm-top').innerHTML = `<div class="gm-tt"><span class="gm-crown">${GM_CROWN}</span><div><b>Стол ведущего</b><small>${on ? `${on} ${on === 1 ? 'игрок' : on < 5 ? 'игрока' : 'игроков'} в сети` : 'игроков пока нет'}</small></div></div>
      <nav class="gm-tabs">${tabs.map(([k, n, i]) => `<button class="${this.tab === k ? 'on' : ''}" data-g="tab" data-v="${k}">${k === 'notes' ? GM_NOTE : ic(i)}${n}${k === 'init' && this.init.list.length ? `<small>${this.init.list.length}</small>` : ''}</button>`).join('')}</nav>
      <div class="gm-acts"><button class="ghost gm-code" data-g="copy" data-v="${esc(code)}" title="Скопировать код для игроков">${ic('copy')}<span>Код игроков</span><b>${esc(code)}</b></button>
        <button class="ghost" data-g="leave" title="Выйти из комнаты">${RM_DOOR}<span>Выйти</span></button></div>`;
  },
  drawMain() {
    const m = $('#gm .gm-main');
    if (this.tab === 'init') { m.innerHTML = '<div class="gm-init"></div>'; return this.drawInit(); }
    if (this.tab === 'notes') return this.drawNotes();
    m.innerHTML = `<div class="gm-bar">
        <div class="gm-pass"><span class="gm-lbl">Пассивная проверка</span>
          <div class="seg">${GM_PASS.map(([k, n]) => `<button class="${this.passK === k ? 'on' : ''}" data-g="passk" data-v="${k}" title="${n}">${n}</button>`).join('')}</div>
          <label class="gm-dc"><span>Сл</span><input type="number" min="1" max="40" value="${esc(this.passDc)}" data-g="dc" placeholder="—"></label>
          <span class="gm-passres"></span></div>
      </div><div class="gm-party"></div>`;
    this.drawParty();
  },
  drawParty() {
    const box = $('#gm .gm-party'); if (!box) return;
    const ms = this.pcs().sort((a, b) => (b.online - a.online) || String(a.char.name).localeCompare(b.char.name));
    const dc = num(this.passDc);
    let pass = 0;
    box.innerHTML = ms.length ? ms.map(m => {
      const c = m.char, hp = c.hp, pct = hp.max ? Math.max(0, Math.min(100, hp.cur / hp.max * 100)) : 0, tp = hp.max ? Math.min(100, hp.tmp / hp.max * 100) : 0;
      const lv = hp.cur <= 0 ? 'down' : pct > 50 ? 'hi' : pct > 25 ? 'mid' : 'low';
      const chips = [...(c.cond || []).map(x => ['c', x]), ...(c.exh ? [['c', `Истощение ${c.exh}`]] : []), ...(c.conc ? [['k', `Концентрация: ${c.conc}`]] : []), ...(c.fx || []).map(x => ['f', x]), ...(c.insp ? [['n', 'Вдохновение']] : [])];
      const ok = !isNaN(dc) && num(c[this.passK]) >= dc; if (ok) pass++;
      const d = c.death || { s: 0, f: 0 };
      return `<article class="gm-pc${m.online ? '' : ' away'}" style="--pc:${this.color(m.pid)}">
        <div class="gm-pc-h">
          <button class="gm-por" data-g="sheet" data-v="${m.pid}" title="Открыть лист">${c.img ? `<img src="${c.img}" alt="">` : ic('user')}<b>${esc(c.lvl)}</b></button>
          <div class="gm-pc-t"><h3>${esc(c.name)}</h3><small>${esc([c.race, c.cls && `${c.cls}${c.sub ? ` · ${c.sub}` : ''}`].filter(Boolean).join(' · '))}</small>
            <span class="gm-who"><i class="${m.online ? 'on' : ''}"></i>${esc(m.name)}${m.online ? '' : ' · не в сети'}</span></div>
          <button class="icon gm-more${this.kick === m.pid ? ' warn' : ''}" data-g="kick" data-v="${m.pid}" title="${this.kick === m.pid ? 'Нажмите ещё раз, чтобы убрать из комнаты' : 'Убрать из комнаты'}">${ic(this.kick === m.pid ? 'alert' : 'x')}</button>
        </div>
        <div class="gm-hp" data-lv="${lv}"><div class="gm-hpbar"><i style="width:${pct}%"></i>${tp ? `<i class="t" style="width:${tp}%"></i>` : ''}</div>
          <span>${ic('heart')}<b>${hp.cur}</b>/${hp.max}${hp.tmp ? `<em>+${hp.tmp}</em>` : ''}</span></div>
        ${hp.cur <= 0 ? `<div class="gm-death">${ic('skull')}${d.f >= 3 ? 'Мёртв' : d.s >= 3 ? 'Стабилизирован' : `При смерти · успехи ${d.s}/3 · провалы ${d.f}/3`}</div>` : ''}
        <div class="gm-stats">
          <div title="Класс доспеха"><small>КД</small><b>${esc(c.ac)}</b></div>
          <div title="Скорость, фт"><small>Скор.</small><b>${esc(c.speed)}</b></div>
          <div title="Инициатива"><small>Иниц.</small><b>${sg(num(c.init) || 0)}</b></div>
          <div title="Сл спасброска от заклинаний"><small>Сл закл.</small><b>${c.sdc ?? '—'}</b></div>
        </div>
        <div class="gm-pss">${GM_PASS.map(([k, n, i, sh]) => `<span class="${this.passK === k && !isNaN(dc) ? (num(c[k]) >= dc ? 'ok' : 'no') : ''}" title="Пассивная ${n}">${ic(i)}<b>${c[k] ?? '—'}</b><small>${sh}</small></span>`).join('')}</div>
        ${chips.length ? `<div class="gm-chips">${chips.map(([k, x]) => `<span class="${k}">${esc(x)}</span>`).join('')}</div>` : ''}
        <button class="gm-open" data-g="sheet" data-v="${m.pid}">${ic('eye')}Лист${c.share?.length ? ` <small>открыто: ${c.share.length} из 5</small>` : ' <small>только карточка</small>'}</button>
      </article>`;
    }).join('') : `<div class="gm-empty">${ic('users')}<b>Игроков пока нет</b><span>Отправьте друзьям код <code>${esc(Room.cfg.code.split('-')[0])}</code>. Они вводят его в листе: «Комната» → «Облако».</span></div>`;
    const r = $('#gm .gm-passres');
    if (r) r.innerHTML = !isNaN(dc) && ms.length ? `<b class="${pass ? 'ok' : 'no'}">${pass ? `Замечают: ${pass} из ${ms.length}` : 'Никто не замечает'}</b>` : '';
  },

  /* ---------- кубы ведущего ---------- */
  addDie(f, n = 1) { this.pool[f] = Math.max(0, (this.pool[f] || 0) + n); if (!this.pool[f]) delete this.pool[f]; this.drawDice(); },
  expr() { const p = Object.entries(this.pool).sort((a, b) => b[0] - a[0]).map(([f, n]) => `${n}к${f}`).join(' + '); return p + (this.mod ? ` ${this.mod > 0 ? '+' : '−'} ${Math.abs(this.mod)}` : ''); },
  drawDice() {
    const box = $('#gm .gm-dice'); if (!box) return;
    const e = this.expr(), has20 = this.pool[20] === 1;
    box.innerHTML = `<div class="gm-ch"><b>${ic('dice')}Кубы ведущего</b>
        <label class="gm-hide${this.hide ? ' on' : ''}" title="Скрытый бросок видите только вы"><input type="checkbox" data-g="hide"${this.hide ? ' checked' : ''}>${this.hide ? RM_EYEOFF : ic('eye')}${this.hide ? 'Скрыто' : 'Всем'}</label></div>
      <div class="gm-dset">${GM_DICE.map(f => `<button class="gm-die${this.pool[f] ? ' on' : ''}" data-g="die" data-v="${f}" title="Добавить к${f} (правый щелчок — убрать)">${GM_DIE(f)}<span>к${f}</span>${this.pool[f] ? `<b>${this.pool[f]}</b>` : ''}</button>`).join('')}</div>
      <div class="gm-drow">
        <div class="gm-mod"><button class="icon" data-g="mod" data-v="-1">${ic('minus')}</button><input type="number" data-spin="0" value="${this.mod}" data-g="modv" title="Модификатор"><button class="icon" data-g="mod" data-v="1">${ic('plus')}</button></div>
        <div class="seg gm-adv${has20 ? '' : ' off'}" title="${has20 ? '' : 'Для одного к20'}">${[['', 'Обычно'], ['adv', 'Преим.'], ['dis', 'Помеха']].map(([k, n]) => `<button class="${this.adv === k ? 'on' : ''}" data-g="adv" data-v="${k}"${has20 ? '' : ' disabled'}>${n}</button>`).join('')}</div>
      </div>
      <input class="gm-roll-in" data-g="label" value="${esc(this.label)}" placeholder="${e ? 'Что бросаем (необязательно)' : 'Или введите: 2к6+3'}">
      <div class="gm-drow"><span class="gm-expr">${e ? esc(e) : '<i>выберите кости</i>'}</span>
        ${e ? `<button class="icon" data-g="reset" title="Сбросить">${ic('x')}</button>` : ''}
        <button class="primary" data-g="roll">${ic('dice')}Бросить</button></div>`;
  },
  roll() {
    let dice = [], mod = this.mod, note = '', label = this.label.trim();
    if (!Object.keys(this.pool).length) {
      // свободное выражение в поле
      const r = rollDice(label); if (!r.dice.length) return toast('Выберите кости или введите выражение, например 2к6+3');
      dice = r.dice; mod = r.mod; label = label; Room.priv = this.hide; Anim.dice(label, dice, mod, r.total, this.hide ? 'скрытый бросок' : ''); Room.priv = false;
      return;
    }
    const rnd = f => 1 + Math.floor(Math.random() * f);
    for (const [f, n] of Object.entries(this.pool)) for (let i = 0; i < n; i++) dice.push({ f: +f, r: rnd(+f) });
    let total = dice.reduce((s, d) => s + d.r, 0) + mod;
    if (this.adv && this.pool[20] === 1) {
      const a = dice.find(d => d.f === 20).r, b = rnd(20), keep = this.adv === 'adv' ? Math.max(a, b) : Math.min(a, b);
      total += keep - a; dice = dice.map(d => d.f === 20 ? { f: 20, r: keep } : d);
      note = `${this.adv === 'adv' ? 'преимущество' : 'помеха'}: ${a} и ${b}`;
    }
    Room.priv = this.hide;
    Anim.dice(label || this.expr(), dice, mod, total, [note, this.hide ? 'скрытый бросок' : ''].filter(Boolean).join(' · '));
    Room.priv = false;
  },

  /* ---------- история ---------- */
  drawFilters() {
    const box = $('#gm .gm-filt'); if (!box) return;
    const who = new Map();
    for (const r of Room.log) who.set(r.pid, r.pid === Room.you ? 'Ведущий' : r.char || r.who);
    for (const m of this.pcs()) who.set(m.pid, m.char.name);
    if (this.filter !== 'all' && this.filter !== 'priv' && !who.has(this.filter)) this.filter = 'all';
    box.innerHTML = [['all', 'Все'], ...[...who].map(([p, n]) => [p, n]), ['priv', 'Скрытые']].map(([k, n]) =>
      `<button class="${this.filter === k ? 'on' : ''}" data-g="filt" data-v="${esc(k)}"${k !== 'all' && k !== 'priv' ? ` style="--pc:${k === Room.you ? 'var(--orn)' : this.color(k)}"` : ''}>${k === 'priv' ? RM_EYEOFF : ''}${esc(n)}</button>`).join('');
  },
  drawFeed() {
    const box = $('#gm .gm-feed'); if (!box) return;
    const h = $('#gm .gm-hist small'); if (h) h.textContent = `последние ${Room.feed.length}`;
    const L = Room.feed.filter(r => this.filter === 'all' || (this.filter === 'priv' ? r.priv : r.pid === this.filter)).slice().reverse();
    box.innerHTML = L.length ? L.map(r => {
      const m = Room.members.get(r.pid), me = r.pid === Room.you, img = m?.char?.img, t = new Date(r.at);
      const d20 = (r.dice || []).filter(x => x.f === 20), crit = d20.length === 1 && d20[0].r === 20, fail = d20.length === 1 && d20[0].r === 1;
      const sum = (r.dice || []).map(x => x.r);
      return `<div class="gm-ev${r.priv ? ' priv' : ''}${crit ? ' crit' : fail ? ' fail' : ''}" style="--pc:${me ? 'var(--orn)' : this.color(r.pid)}">
        <div class="gm-ev-h"><span class="gm-ev-av">${me ? GM_CROWN : img ? `<img src="${img}" alt="">` : ic('user')}</span><b>${esc(me ? 'Ведущий' : r.char || r.who)}</b>${r.priv ? `<span class="gm-pv" title="Скрытый бросок">${RM_EYEOFF}</span>` : ''}
          <time>${t.toLocaleDateString('ru', { day: 'numeric', month: 'short' })} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</time></div>
        <div class="gm-ev-b"><div><div class="gm-ev-l">${esc(r.label || r.text)}</div>
          <div class="gm-ev-f">${(r.dice || []).slice(0, 14).map(x => `<i class="${x.f === 20 && x.r === 20 ? 'c' : x.f === 20 && x.r === 1 ? 'f' : ''}" title="к${x.f}">${x.r}</i>`).join('')}${r.mod ? `<span>${r.mod > 0 ? '+' : '−'}${Math.abs(r.mod)}</span>` : ''}</div>
          ${r.note ? `<div class="gm-ev-n">${esc(r.note)}</div>` : ''}</div>
          <span class="gm-ev-t" title="${esc(sum.join(' + ') + (r.mod ? (r.mod > 0 ? ' + ' : ' − ') + Math.abs(r.mod) : ''))}">${esc(r.total ?? '')}</span></div></div>`;
    }).join('') : `<div class="gm-empty sm">${ic('dice')}<span>${Room.log.length ? 'Нет бросков по этому фильтру' : 'Здесь появятся броски всех игроков'}</span></div>`;
  },

  /* ---------- инициатива ---------- */
  initSave() { Store.save('pg.gmInit', this.init); this.broadcast(); },
  broadcast() {
    // игрокам — только имена и порядок; скрытые существа не уходят
    const L = this.init.list, vis = L.filter(x => !x.hid), cur = L[this.init.turn];
    Room.send({ t: 'table', table: L.length ? { init: vis.map(x => ({ name: x.name, pc: !!x.pid })), round: this.init.round, turn: cur && !cur.hid ? vis.indexOf(cur) : -1 } : null });
  },
  sortInit() { const cur = this.init.list[this.init.turn]; this.init.list.sort((a, b) => (num(b.ini) || -99) - (num(a.ini) || -99) || (b.mod || 0) - (a.mod || 0)); this.init.turn = Math.max(0, this.init.list.indexOf(cur)); },
  kind(x) { return GM_KIND.find(k => k[0] === (x.kind || (x.pid ? 'pc' : 'foe'))) || GM_KIND[1]; },
  // мёртв: у существа 0 хитов, у игрока три провала (при 0 хитов он ещё бросает спасброски, ход у него есть)
  dead(x) {
    if (x.pid) { const c = Room.members.get(x.pid)?.char; return !!c && c.hp.cur <= 0 && (c.death?.f || 0) >= 3; }
    return x.hp != null && x.hp !== '' && num(x.hp) <= 0;
  },
  // следующий или предыдущий ход, мёртвые пропускаются
  step(d) {
    const I = this.init, n = I.list.length; let t = I.turn, r = I.round;
    for (let i = 0; i < n; i++) {
      t += d;
      if (t >= n) { t = 0; r++; } else if (t < 0) { t = n - 1; r = Math.max(1, r - 1); }
      if (!this.dead(I.list[t])) { I.turn = t; I.round = r; this.initSave(); return this.drawInit(); }
    }
    if (n) toast('В бою не осталось живых');
  },
  // урон и лечение числом, как в листе персонажа
  hit(x, dir) {
    const a = Math.max(0, Math.trunc(num($(`#gm [data-g="iamt"][data-v="${x.id}"]`)?.value) || 0));
    if (x.hp == null || x.hp === '') return toast('Сначала впишите хиты');
    if (!a) return;
    const was = num(x.hp) || 0;
    x.hp = dir < 0 ? Math.max(0, was - a) : Math.max(was, Math.min(num(x.hpmax) || Infinity, was + a));
    this.initSave(); this.drawInit();
    const el = $(`#gm .gm-irow[data-id="${x.id}"] .gm-ihp`);
    if (el && x.hp !== was) Anim.floatNum(el, (dir < 0 ? '−' : '+') + Math.abs(x.hp - was), dir < 0 ? 'hurt' : 'heal');
  },
  kindMenu(b, x) {
    popover(b, 'rowm gm-kpop', () => GM_KIND.map(([k, n, i]) => `<button class="tm-opt k-${k}${this.kind(x)[0] === k ? ' on' : ''}" data-kind="${k}">${ic(i)}<b>${n}</b></button>`).join(''),
      (e, p) => { const o = e.target.closest('[data-kind]'); if (!o) return; x.kind = o.dataset.kind; p.close(); this.initSave(); this.drawInit(); });
  },
  addParty(roll) {
    for (const m of this.pcs()) {
      let x = this.init.list.find(y => y.pid === m.pid);
      if (!x) { x = { id: uid(), pid: m.pid, name: m.char.name, mod: num(m.char.init) || 0, ini: '' }; this.init.list.push(x); }
      if (roll && x.ini === '') x.ini = 1 + Math.floor(Math.random() * 20) + x.mod;
    }
    this.sortInit(); this.initSave(); this.drawInit(); this.drawHead();
  },
  addMonster() {
    const f = $('#gm .gm-addm'), v = n => $(`[name=${n}]`, f).value.trim();
    const name = v('mn') || 'Существо', mod = num(v('mi')) || 0, hp = num(v('mh')), ac = v('ma'), n = Math.min(20, Math.max(1, num(v('mc')) || 1)), hid = $('[name=mhid]', f).checked;
    for (let i = 0; i < n; i++) this.init.list.push({ id: uid(), name: n > 1 ? `${name} ${i + 1}` : name, mod, ini: 1 + Math.floor(Math.random() * 20) + mod, hp: isNaN(hp) ? null : hp, hpmax: isNaN(hp) ? null : hp, ac, hid, kind: this.addKind });
    this.sortInit(); this.initSave(); this.drawInit(); this.drawHead();
    $('#gm .gm-addm [name=mn]')?.focus();
  },
  drawInit() {
    const box = $('#gm .gm-init'); if (!box) return;
    const I = this.init, L = I.list;
    box.innerHTML = `<div class="gm-bar">
        <button class="ghost" data-g="iparty">${ic('users')}Добавить партию</button>
        <button class="ghost" data-g="iroll" title="Бросить к20 + инициатива тем игрокам, у кого пусто">${ic('dice')}Бросить за игроков</button>
        <span class="gm-spacer"></span>
        <div class="gm-round"><small>Раунд</small><b>${I.round}</b></div>
        <button class="ghost" data-g="iprev" title="Предыдущий ход">${ic('chev')}</button>
        <button class="primary" data-g="inext">${GM_SWORDS}Следующий ход</button>
        <button class="icon" data-g="iclear" title="Завершить бой (очистить)">${ic('trash')}</button>
      </div>
      <div class="gm-addm"><div class="gm-kseg">${GM_KIND.map(([k, n, i]) => `<button type="button" class="k-${k}${this.addKind === k ? ' on' : ''}" data-g="akind" data-v="${k}" title="${n}" aria-label="${n}">${ic(i)}</button>`).join('')}</div>
        <input name="mn" placeholder="Название" class="grow"><input name="mi" type="number" placeholder="Иниц." title="Модификатор инициативы"><input name="mh" type="number" placeholder="Хиты"><input name="ma" placeholder="КД"><input name="mc" type="number" min="1" max="20" placeholder="Кол-во" title="Сколько таких">
        <label class="gm-tgl" title="Не показывать игрокам в порядке ходов"><input type="checkbox" name="mhid">${RM_EYEOFF}Скрыть</label>
        <button class="ghost" data-g="iadd">${ic('plus')}Добавить</button></div>
      <div class="gm-ilist">${L.length ? L.map((x, i) => {
        const m = x.pid && Room.members.get(x.pid), c = m?.char;
        const hp = c ? `${c.hp.cur}/${c.hp.max}` : null;
        const [kk, kn, ki] = this.kind(x), dead = this.dead(x), down = !dead && c && c.hp.cur <= 0;
        return `<div class="gm-irow k-${kk}${i === I.turn ? ' on' : ''}${x.pid ? ' pc' : ''}${x.hid ? ' hid' : ''}${dead ? ' dead' : ''}" data-id="${x.id}">
          <span class="gm-iturn">${i === I.turn ? GM_SWORDS : i + 1}</span>
          <input class="gm-ini" type="number" value="${esc(x.ini)}" data-g="ini" data-v="${x.id}" title="Инициатива">
          <button class="gm-iav" data-g="ikind" data-v="${x.id}" title="${dead ? 'Мёртв · ' : ''}${kn}. Нажмите, чтобы сменить"><span>${c?.img ? `<img src="${c.img}" alt="">` : ic(ki)}</span>${c?.img ? `<i>${ic(ki)}</i>` : ''}</button>
          <div class="gm-in"><b>${esc(x.name)}</b><small><em>${kn}</em>${x.pid ? (m?.name ? ` · ${esc(m.name)}` : '') : ` · иниц. ${sg(x.mod || 0)}`}${dead ? ' · мёртв' : down ? ' · при смерти' : ''}</small></div>
          ${x.pid ? `<span class="gm-ihp" title="Хиты игрока">${ic('heart')}${hp ?? '—'}</span><span class="gm-iac" title="КД">${ic('shield')}${esc(c?.ac ?? '—')}</span>`
            : `<span class="gm-ihp mon">${ic('heart')}<input type="number" data-spin="0" min="0" value="${x.hp ?? ''}" data-g="ihpv" data-v="${x.id}" placeholder="—" title="Хиты сейчас"><small>/${x.hpmax ?? '—'}</small></span><span class="hp-ctl gm-hit"><button class="dmg" data-g="ihit" data-v="${x.id}" data-n="-1" title="Нанести урон">${ic('minus')}<span>Урон</span></button><input value="${esc(this.amt[x.id] ?? 1)}" inputmode="numeric" data-g="iamt" data-v="${x.id}" title="Сколько урона или лечения" aria-label="Сколько урона или лечения"><button class="heal" data-g="ihit" data-v="${x.id}" data-n="1" title="Вылечить">${ic('plus')}<span>Лечение</span></button></span><span class="gm-iac" title="КД">${ic('shield')}${esc(x.ac || '—')}</span>`}
          <button class="icon${x.hid ? ' on' : ''}" data-g="ihid" data-v="${x.id}" title="${x.hid ? 'Скрыт от игроков' : 'Виден игрокам'}">${x.hid ? RM_EYEOFF : ic('eye')}</button>
          <button class="icon" data-g="idel" data-v="${x.id}" title="Убрать">${ic('x')}</button></div>`;
      }).join('') : `<div class="gm-empty">${ic('hourglass')}<b>Бой не начат</b><span>Добавьте партию и существ. Порядок ходов увидят игроки, скрытых существ нет.</span></div>`}</div>`;
  },

  /* ---------- заметки ---------- */
  drawNotes() {
    $('#gm .gm-main').innerHTML = `<div class="gm-notes">
      <div class="gm-card"><div class="gm-ch"><b>${GM_NOTE}Заметки ведущего</b><small>видите только вы, хранятся на этом компьютере</small></div>
        <textarea data-g="notes" placeholder="Имена НПС, зацепки, что случилось на прошлой игре…">${esc(Store.load('pg.gmNotes', ''))}</textarea></div>
      <div class="gm-card gm-ref"><div class="gm-ch"><b>${ic('target')}Сложность проверок</b></div>
        ${GM_DC.map(([d, n]) => `<div><b>${d}</b><span>${n}</span></div>`).join('')}
        <div class="gm-ch sub"><b>${ic('alert')}Состояния</b></div>
        <div class="gm-conds">${CONDITIONS.map(c => `<span>${esc(c)}</span>`).join('')}</div></div></div>`;
  },

  /* ---------- события ---------- */
  click(e) {
    const b = e.target.closest('[data-g]'); if (!b || b.tagName === 'INPUT' && b.type !== 'checkbox') return;
    const a = b.dataset.g, v = b.dataset.v, I = this.init, item = () => I.list.find(x => x.id === v);
    if (a !== 'kick' && this.kick) { this.kick = ''; if (this.tab === 'party') this.drawParty(); }
    switch (a) {
      case 'tab': this.tab = v; this.saveUi(); this.drawHead(); this.drawMain(); break;
      case 'copy': Room.copy(v, b); toast('Код игроков скопирован: ' + v); break;
      case 'leave': Room.leave(); break;
      case 'clear': Room.send({ t: 'clear' }); break;
      case 'sheet': Room.sheet(v); break;
      case 'kick': if (this.kick === v) { Room.send({ t: 'kick', pid: v }); this.kick = ''; } else { this.kick = v; this.drawParty(); } break;
      case 'passk': this.passK = v; this.saveUi(); this.drawMain(); break;
      case 'die': this.addDie(+v); break;
      case 'mod': this.mod += +v; this.drawDice(); break;
      case 'adv': this.adv = v; this.drawDice(); break;
      case 'reset': this.pool = {}; this.mod = 0; this.adv = ''; this.label = ''; this.drawDice(); break;
      case 'roll': this.roll(); break;
      case 'filt': this.filter = v; this.drawFilters(); this.drawFeed(); break;
      case 'iparty': this.addParty(false); break;
      case 'iroll': this.addParty(true); break;
      case 'iadd': this.addMonster(); break;
      case 'inext': this.step(1); break;
      case 'iprev': this.step(-1); break;
      case 'iclear': this.init = { list: [], round: 1, turn: 0 }; this.amt = {}; this.initSave(); this.drawInit(); this.drawHead(); break;
      case 'ihid': { const x = item(); if (x) { x.hid = !x.hid; this.initSave(); this.drawInit(); } break; }
      case 'idel': { const i = I.list.findIndex(x => x.id === v); if (i >= 0) { I.list.splice(i, 1); if (I.turn > i || I.turn >= I.list.length) I.turn = Math.max(0, I.turn - 1); this.initSave(); this.drawInit(); this.drawHead(); } break; }
      case 'ihit': { const x = item(); if (x) this.hit(x, +b.dataset.n); break; }
      case 'ikind': { const x = item(); if (x) this.kindMenu(b, x); break; }
      case 'akind': this.addKind = v; $$('#gm .gm-kseg button').forEach(k => k.classList.toggle('on', k === b)); break;
    }
  },
  input(e) {
    const el = e.target, a = el.dataset.g;
    if (a === 'dc') { this.passDc = el.value; this.drawParty(); }
    else if (a === 'iamt') { this.amt[el.dataset.v] = el.value; }
    else if (a === 'label') { this.label = el.value; }
    else if (a === 'modv') { this.mod = num(el.value) || 0; const x = $('#gm .gm-expr'); if (x) x.textContent = this.expr() || 'выберите кости'; }
    else if (a === 'notes') { clearTimeout(this._nt); this._nt = setTimeout(() => Store.save('pg.gmNotes', el.value), 400); }
  },
  change(e) {
    const el = e.target, a = el.dataset.g, x = this.init.list.find(y => y.id === el.dataset.v);
    if (a === 'hide') { this.hide = el.checked; this.saveUi(); this.drawDice(); }
    else if (a === 'ini' && x) { x.ini = el.value === '' ? '' : num(el.value); this.sortInit(); this.initSave(); this.drawInit(); }
    else if (a === 'ihpv' && x) { x.hp = el.value === '' ? null : Math.max(0, num(el.value) || 0); if (x.hp != null && x.hpmax == null) x.hpmax = x.hp; this.initSave(); this.drawInit(); }
  },
};
