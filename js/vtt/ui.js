/* Каркас интерфейса стола: части экрана, окна, меню, подсказки, поля настроек.
   Всё рисуется строками HTML и слушает щелчки одним обработчиком:
     data-a="действие" — кнопка, data-r — она же по правому щелчку, data-act="действие" — кнопка листа героя (hero.js), data-set="ключ" — поле, data-tip / data-key — подсказка с клавишей. */
'use strict';
VT.ui = {
  el: null, z: 1, D: {}, A: {}, q: new Set(), wins: new Map(), menuEl: null, seenHover: 0,

  mount(el) {
    this.el = el; el.innerHTML = `<div class="vt-map" id="vt-map"></div><div class="vt-ui" id="vt-ui">
      <header class="vt-top" data-part="top"></header>
      <nav class="vt-tools vp" data-part="tools" data-slide="tools"></nav><div class="vt-sub vp" data-part="sub" hidden></div>
      <aside class="vt-side" data-part="side"></aside>
      <section class="vt-card vp" data-part="card" hidden></section><div class="vt-bar" data-part="bar" hidden></div><div class="vt-bar vt-ac" data-part="aim" data-of="aim" hidden></div><div class="vt-turn" data-part="turn" hidden></div>
      <footer class="vt-hint" data-part="hint"></footer><div class="vt-mid" data-part="dice" hidden></div><div class="vt-mid vt-ask" data-part="ask" hidden></div>
      <div class="vt-blank" data-part="blank" hidden></div><div class="vt-pops" data-part="pops" hidden></div><section class="vt-find vp" data-part="find" hidden></section><div class="vt-wins"></div><div class="vt-note" data-part="note" hidden></div></div><div class="vt-shb" data-part="sheet" hidden></div><div class="vt-tip" hidden></div><div class="vt-home" data-part="home" hidden></div>`;
    this.parts = Object.fromEntries($$('[data-part]', el).map(e => [e.dataset.part, e]));
    this.box = $('.vt-ui', el); this.tip = $('.vt-tip', el); this.look();
    this.on(el, 'click', e => this.click(e)); this.on(el, 'input', e => this.input(e, true)); this.on(el, 'change', e => this.input(e, false));
    this.on(el, 'pointerover', e => this.over(e)); this.on(el, 'pointerdown', e => { this.hideTip(); if (this.menuEl && !this.menuEl.contains(e.target) && !e.target.closest('[data-menu]')) this.closeMenu(); if (VT.find.on && !e.target.closest('.vt-find,.vt-menu,.vw,[data-a="find"]')) VT.find.close(); }, true);
    this.on(el, 'mousedown', e => { if (e.target.closest('.vt-find button')) e.preventDefault(); });   // кнопки поиска не отбирают курсор у поля
    this.on(el, 'contextmenu', e => { if (!e.target.closest('input,textarea,[contenteditable]')) e.preventDefault(); const b = e.target.closest('[data-r]'); if (b && !b.disabled) this.A[b.dataset.r]?.call(this, b, e); });
    this.on(el, 'keydown', e => { if (e.target.dataset?.kd) this.A[e.target.dataset.kd]?.call(this, e.target, e); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.dataset?.enter) { e.preventDefault(); const b = e.target.closest('[data-scope]') || el; $(`[data-a="${e.target.dataset.enter}"]`, b)?.click(); } else if (e.key === 'Enter' && !e.isComposing && e.target.matches?.('input.vf[data-set]')) e.target.blur(); });
  },
  _off: [], on(t, ev, f, cap) { t.addEventListener(ev, f, cap); this._off.push(() => t.removeEventListener(ev, f, cap)); },
  unmount() { this._off.forEach(f => f()); this._off = []; for (const w of [...this.wins.values()]) w.close(true); this.closeMenu(); this.el.innerHTML = ''; this.parts = {}; this.calm(false); },
  // общий выключатель анимаций HYDRA лежит в pg.anim: «картошка» гасит их только за столом и ничего не записывает
  calm(on) {
    const H = document.documentElement, was = H.classList.contains('no-anim'), now = on || Store.load('pg.anim', true) === false; H.classList.toggle('no-anim', now);
    if (was && !now) for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();   // появления, которые уже были, заново не проигрываем
  },
  // оформление и размер — из настроек устройства
  look() {
    const P = VT.pref, h = this.el; h.classList.toggle('low', P.potato); this.calm(P.potato); h.dataset.look = P.look; h.dataset.cursor = P.cursor; h.dataset.die = P.dieAt; h.style.setProperty('--glass', P.glass + '%'); this.z = P.scale / 100; this.box.style.zoom = this.z;
    VT.look = { orn: VT.css('--orn') || '#bba27a', acc: VT.css('--gem') || '#38d6ae', sel: '#ff9d3c', fog: '#0b0a0d' }; VT.stage?.kick?.();
  },

  /* ---------- перерисовка частей ---------- */
  draw(...ids) { for (const i of ids) this.q.add(i); this.raf ||= requestAnimationFrame(() => { this.raf = 0; const L = [...this.q]; this.q.clear(); if (VT.on) for (const i of L) this.now(i); }); },
  now(id) { const p = this.parts[id], f = this.D[id]; if (!p || !f) return; const h = f.call(this, p); p.hidden = !h; this.swap(p, h || ''); this.after[id]?.(p); },
  after: {},
  // бегунок: подсветка выбранного в ряду переезжает, а не прыгает. Ряд помечен data-slide="имя", подсветка нарисована в ::before
  rows(el) { return [...(el.dataset.slide ? [el] : []), ...$$('[data-slide]', el)]; },
  marks(el) { const m = new Map(); if (VT.motion) for (const x of this.rows(el)) { const b = $(':scope>.on', x); if (b) m.set(x.dataset.slide, [b.dataset.v, b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]); } return m; },
  glide(el, m) { if (m.size) for (const x of this.rows(el)) { const a = m.get(x.dataset.slide), b = a && $(':scope>.on', x); if (!b || b.dataset.v === a[0]) continue; b.animate([{ transform: `translate(${a[1] - b.offsetLeft}px,${a[2] - b.offsetTop}px) scale(${a[3] / (b.offsetWidth || 1)},${a[4] / (b.offsetHeight || 1)})` }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.3,.8,.3,1)', pseudoElement: '::before' }); } },
  // меняем HTML, сохраняя прокрутку и поле, в котором печатают
  swap(el, html) {
    if (el._h === html) return; el._h = html; const sc = $$('[data-sc]', el).map(x => [x.dataset.sc, x.scrollTop, x.scrollHeight - x.scrollTop - x.clientHeight < 30]), a = document.activeElement, f = el.contains(a) && a.dataset.f ? [a.dataset.f, a.selectionStart, a.selectionEnd, a.value] : null;
    const run = this.marks(el); el.innerHTML = html; this.glide(el, run); for (const x of $$('[data-end]', el)) if (!sc.some(q => q[0] === x.dataset.sc)) x.scrollTop = x.scrollHeight; for (const [k, t, end] of sc) { const x = $(`[data-sc="${k}"]`, el); if (x) x.scrollTop = end && x.dataset.end != null ? x.scrollHeight : t; }
    if (f) { const x = $(`[data-f="${f[0]}"]`, el); if (x) { if (x.type !== 'number') x.value = f[3]; x.focus({ preventScroll: true }); try { x.setSelectionRange(f[1], f[2]); } catch { } } }
  },

  // поменять то, что напечатано в поле с data-f, не теряя курсор
  put(f, v) { const x = $(`[data-f="${f}"]`, this.el); if (x) { x.value = v; if (document.activeElement === x) x.setSelectionRange(v.length, v.length); } },

  /* ---------- щелчки и поля ---------- */
  scope(t) { const w = t.closest('.vw,.vt-menu'); return w?._ctl || null; },
  click(e) {
    const b = e.target.closest('[data-a],[data-act]'); if (!b || b.disabled || !this.el.contains(b)) return; const a = b.dataset.a || 'act', s = this.scope(b), f = s?.act?.[a] || this.A[a]; if (!f) return console.warn('VT: нет действия', a);
    const r = f.call(s || this, b, e); if (s) { if (s.menu && r !== 'keep') this.closeMenu(s); else if (r !== 'stay') s.draw?.(); }
  },
  val(t) { return t.type === 'checkbox' ? t.checked : t.type === 'range' || t.dataset.num != null ? (t.value.trim?.() === '' ? null : parseFloat(String(t.value).replace(',', '.').replace('−', '-'))) : t.value; },
  input(e, live) {
    const t = e.target, k = t.dataset?.set; if (!k) return; if (live && !(t.type === 'range' || t.type === 'color' || t.dataset.live != null)) return;
    const v = this.val(t); if (typeof v === 'number' && isNaN(v)) return; const s = this.scope(t), f = s?.set || this.setters[t.dataset.of || t.closest('[data-of]')?.dataset.of]; f?.call(s || this, k, v, live, t);
    if (t.type === 'range') { const o = t.parentNode.querySelector('output'); if (o) o.textContent = VT.fmtFt(+t.value) + (o.dataset.u || ''); t.style.setProperty('--p', (t.value - t.min) / (t.max - t.min) * 100 + '%'); }
  },
  setters: {},

  /* ---------- подсказки ---------- */
  over(e) {
    const t = e.target.closest?.('[data-tip]'); if (t === this.tipFor) return; this.hideTip(); if (!t || e.pointerType === 'touch' || (this.menuEl && !this.menuEl.contains(t))) return; this.tipFor = t; const quick = performance.now() - this.seenHover < 500;
    this.tipT = setTimeout(() => { if (!t.isConnected) return; const r = t.getBoundingClientRect(), T = this.tip, k = t.dataset.key ? VT.keyName(t.dataset.key) : ''; T.innerHTML = `<b>${esc(t.dataset.tip)}</b>${k ? `<kbd>${esc(k)}</kbd>` : ''}${t.dataset.sub ? `<small>${esc(t.dataset.sub)}</small>` : ''}`; T.hidden = false; const w = T.offsetWidth, h = T.offsetHeight, side = t.closest('.vt-tools') ? 'r' : t.closest('.vs-rail') ? 'l' : 'v';
      let x = side === 'r' ? r.right + 10 : side === 'l' ? r.left - w - 10 : r.left + r.width / 2 - w / 2, y = side === 'v' ? (r.top > innerHeight - 160 ? r.top - h - 8 : r.bottom + 8) : r.top + r.height / 2 - h / 2; T.style.left = clamp(x, 6, innerWidth - w - 6) + 'px'; T.style.top = clamp(y, 6, innerHeight - h - 6) + 'px'; }, quick ? 60 : 420);
  },
  hideTip() { clearTimeout(this.tipT); if (this.tip && !this.tip.hidden) { this.tip.hidden = true; this.seenHover = performance.now(); } this.tipFor = null; },

  /* ---------- меню у курсора ---------- */
  menu(x, y, draw, act = {}, o = {}) {
    this.closeMenu(); const m = document.createElement('div'); m.className = 'vt-menu vp' + (o.cls ? ' ' + o.cls : ''); if (o.w) m.style.width = o.w + 'px';
    const c = { menu: true, act, set: o.set, el: m, draw: () => { this.swap(m, draw()); place(); }, close: o.close }; m._ctl = c; this.box.appendChild(m); this.menuEl = m;
    const place = () => {
      const Z = this.z, W = innerWidth / Z, H = innerHeight / Z, w = m.offsetWidth, h = m.offsetHeight; let X = x / Z, Y = y / Z;
      if (o.box) {   // o.box — что нельзя закрывать, o.more — что тоже не стоит, если есть место, o.free — свободная часть экрана: справа, слева, снизу, сверху
        const f = { l: o.free.l / Z, t: o.free.t / Z, r: o.free.r / Z, b: o.free.b / Z }, fx = v => clamp(v, f.l + 6, Math.max(f.l + 6, f.r - w - 6)), fy = v => clamp(v, f.t + 6, Math.max(f.t + 6, f.b - h - 6)), at = q => { const b = { l: q.l / Z, t: q.t / Z, r: q.r / Z, b: q.b / Z }, cy = fy((b.t + b.b) / 2 - 70), cx = fx((b.l + b.r - w) / 2); return [[b.r + 12, cy], [b.l - 12 - w, cy], [cx, b.b + 12], [cx, b.t - 12 - h]].find(([p, q]) => p >= f.l + 4 && p + w <= f.r - 4 && q >= f.t + 4 && q + h <= f.b - 4); };
        [X, Y] = (o.more && at(o.more)) || at(o.box) || [f.r - w - 6, f.b - h - 6]; m.style.left = Math.max(8, X) + 'px'; m.style.top = Math.max(8, Y) + 'px'; return;
      }
      if (o.up) Y -= h; if (o.left) X -= w; if (o.mid) X -= w / 2; if (X + w > W - 8) X = o.flip != null ? o.flip / Z - w : W - w - 8; if (Y + h > H - 8) Y = Math.max(8, H - h - 8); m.style.left = Math.max(8, X) + 'px'; m.style.top = Math.max(8, Y) + 'px';
    };
    c.draw(); const f = $('[data-auto]', m); if (f) { f.focus(); f.select?.(); } return c;
  },
  // меню под кнопкой
  drop(btn, draw, act, o = {}) { const r = btn.getBoundingClientRect(); if (this.menuEl?._for === btn) return this.closeMenu(); const c = this.menu(o.right ? r.right : r.left, o.up ? r.top - 6 : r.bottom + 6, draw, act, { left: o.right, ...o }); this.menuEl._for = btn; btn.setAttribute('data-menu', ''); return c; },
  closeMenu(c) { const m = c?.el || this.menuEl; if (!m) return; m._ctl.close?.(); m.remove(); if (this.menuEl === m) this.menuEl = null; },
  // строки меню: [значок, название, действие, { v, key, on, danger, dis, sub }]
  items(L) { return `<div class="vm-l">${L.filter(Boolean).map(i => i === '-' ? '<hr>' : typeof i === 'string' ? `<h6>${esc(i)}</h6>` : `<button class="vm-i${i[3]?.danger ? ' danger' : ''}${i[3]?.on ? ' on' : ''}" data-a="${i[2]}"${i[3]?.v != null ? ` data-v="${esc(i[3].v)}"` : ''}${i[3]?.dis ? ' disabled' : ''}>${VT.i(i[0])}<span>${esc(i[1])}${i[3]?.sub ? `<small>${esc(i[3].sub)}</small>` : ''}</span>${i[3]?.key ? `<kbd>${esc(VT.keyName(i[3].key))}</kbd>` : i[3]?.on ? VT.i('check') : ''}</button>`).join('')}</div>`; },

  /* ---------- окна ---------- */
  win(id, o) {
    const was = this.wins.get(id); if (was) { was.front(); was.draw(); return was; }
    const el = document.createElement('section'); el.className = 'vw vp' + (o.cls ? ' ' + o.cls : ''); el.style.width = (o.w || 420) + 'px'; if (o.h) el.style.height = `min(${o.h}px, calc(100% - 76px))`;
    el.innerHTML = `<header class="vw-h">${o.icon ? VT.i(o.icon) : ''}<h3></h3><span class="vw-x"></span><button class="vi" data-a="_close" aria-label="Закрыть">${VT.i('x')}</button></header><div class="vw-b"></div>`; $('.vt-wins', this.el).appendChild(el);
    const c = { id, el, act: { _close: () => { c.close(); return 'stay'; }, ...o.act }, set: o.set, o, body: $('.vw-b', el), front: () => { const p = el.parentNode; if (p && p.lastElementChild !== el) p.appendChild(el); }, draw: () => { if (!el.isConnected) return; $('h3', el).textContent = typeof o.title === 'function' ? o.title() : o.title; this.swap($('.vw-x', el), o.head?.() || ''); this.swap(c.body, o.draw(c)); o.after?.(c); }, close: force => { if (!this.wins.has(id)) return; this.wins.delete(id); o.close?.(c); if (force || !VT.motion) el.remove(); else { el.classList.add('out'); setTimeout(() => el.remove(), 140); } } };
    el._ctl = c; this.wins.set(id, c); c.draw(); const Z = this.z, W = this.box.clientWidth, H = this.box.clientHeight, p = this.wpos[id] || [o.x ?? (W - el.offsetWidth) / 2 + (this.wins.size - 1) * 22, o.y ?? Math.max(62, (H - el.offsetHeight) / 2.4)]; const put = (x, y) => { x = clamp(x, 8 - el.offsetWidth + 120, W - 90); y = clamp(y, 6, H - 44); el.style.left = x + 'px'; el.style.top = y + 'px'; this.wpos[id] = [x, y]; }; { const [x, y] = p; put(clamp(x, 8, Math.max(8, W - el.offsetWidth - 8)), clamp(y, 6, Math.max(6, H - el.offsetHeight - 8))); }
    el.addEventListener('pointerdown', e => { c.front(); const h = e.target.closest('.vw-h'); if (!h || e.target.closest('button,input,select,a') || e.button) return; const sx = e.clientX, sy = e.clientY, [x0, y0] = this.wpos[id]; h.setPointerCapture(e.pointerId); const mv = q => put(x0 + (q.clientX - sx) / Z, y0 + (q.clientY - sy) / Z), up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); }; h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); });
    const f = $('[data-auto]', el); if (f) { f.focus(); f.select?.(); } return c;
  },
  wpos: {},
  redraw(id) { this.wins.get(id)?.draw(); },
  // верхнее окно или меню — закрыть по Esc
  esc() { if (this.menuEl) { this.closeMenu(); return true; } const w = $('.vt-wins', this.el)?.lastElementChild; if (w && !w.classList.contains('out')) { w._ctl.close(); return true; } if (VT.find.on) { VT.find.close(); return true; } return false; },

  /* ---------- вопрос и ввод ---------- */
  ask(title, text = '', { ok = 'Да', no = 'Отмена', danger = false } = {}) { return new Promise(r => { let v = false; this.win('ask', { title, w: 380, icon: danger ? 'trash' : 'help', cls: 'vw-ask', draw: () => `${text ? `<p>${text}</p>` : ''}<div class="vw-f"><button class="vb" data-a="no">${esc(no)}</button><button class="vb ${danger ? 'bad' : 'pri'}" data-a="yes" data-auto>${esc(ok)}</button></div>`, act: { yes() { v = true; this.close(); return 'stay'; }, no() { this.close(); return 'stay'; } }, close: () => r(v) }); }); },
  prompt(title, value = '', { ok = 'Сохранить', ph = '', icon = 'note' } = {}) { return new Promise(r => { let v = null; this.win('prompt', { title, w: 380, icon, cls: 'vw-ask', draw: () => `<input class="vf" data-f="v" data-auto data-enter="yes" value="${esc(value)}" placeholder="${esc(ph)}" maxlength="120"><div class="vw-f"><button class="vb" data-a="no">Отмена</button><button class="vb pri" data-a="yes">${esc(ok)}</button></div>`, act: { yes() { v = $('input', this.el).value.trim(); this.close(); return 'stay'; }, no() { this.close(); return 'stay'; } }, close: () => r(v) }); }); },

  /* ---------- поля ---------- */
  seg(set, L, cur, o = {}) { return `<div class="vseg${o.cls ? ' ' + o.cls : ''}" data-slide="${set}">${L.map(([v, n, i]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-a="${o.a || '_seg'}" data-k="${set}" data-v="${esc(v)}"${i && !n ? '' : ''}${i ? ` data-tip="${esc(o.tips?.[v] || n || '')}"` : ''}>${i ? VT.i(i) : ''}${n ? `<span>${esc(n)}</span>` : ''}</button>`).join('')}</div>`; },
  sw(set, on, name, hint = '') { return `<label class="vsw"><span>${esc(name)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" data-set="${set}"${on ? ' checked' : ''}><i></i></label>`; },
  rng(set, v, min, max, step, name, u = '') { return `<label class="vrg"><span>${esc(name)}</span><input type="range" data-set="${set}" min="${min}" max="${max}" step="${step}" value="${v}" style="--p:${(v - min) / (max - min) * 100}%"><output data-u="${u}">${VT.fmtFt(+v)}${u}</output></label>`; },
  num(set, v, name, u = '', o = {}) { return `<label class="vnm"><span>${esc(name)}</span><span class="vnm-b"><input class="vf" data-num data-set="${set}" inputmode="decimal" value="${v == null ? '' : VT.fmtFt(v)}" placeholder="${esc(o.ph || '')}"${o.auto ? ' data-auto' : ''}>${u ? `<em>${u}</em>` : ''}</span></label>`; },
  sel(set, L, cur, name) { return `<label class="vnm"><span>${esc(name)}</span><select class="vf" data-set="${set}">${L.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`; },
  col(set, v, name) { return `<label class="vcl"><span>${esc(name)}</span><input type="color" data-set="${set}" value="${v}"></label>`; },
  empty(icon, text, btn = '') { return `<div class="vempty">${VT.i(icon)}<p>${text}</p>${btn}</div>`; },
};
VT.ui.A._seg = function (b) { const s = VT.ui.scope(b), f = s?.set || VT.ui.setters[b.closest('[data-of]')?.dataset.of]; const v = b.dataset.v; f?.call(s || VT.ui, b.dataset.k, /^-?\d+(\.\d+)?$/.test(v) ? +v : v === 'true' ? true : v === 'false' ? false : v, false, b); return 'keep'; };
VT.draw = (...a) => VT.ui.draw(...a);

/* имя клавиши для подсказок */
VT.keyName = k => k.split(' / ').map(s => s.split('+').map(x => ({ Space: 'Пробел', Delete: 'Del', Escape: 'Esc', Ctrl: 'Ctrl', Shift: 'Shift', Alt: 'Alt', Tab: 'Tab', Enter: 'Enter', ЛКМ: 'щелчок', ПКМ: 'правый щелчок', Comma: ',', Period: '.', Equal: '=', Minus: '−', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: '\'', Backquote: '`', BracketLeft: '[', BracketRight: ']', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace', PageUp: 'PgUp', PageDown: 'PgDn' })[x] || (x.length === 1 ? x.toUpperCase() : x)).join('+')).join(' / ');
