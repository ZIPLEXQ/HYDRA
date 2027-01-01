/* Инструменты мыши и клавиш. У каждого: down, move, up, hover, menu (правый щелчок), over (рисунок поверх карты), key.
   Правая кнопка двигает карту, а если её просто щёлкнуть — открывает меню того, что под курсором. */
'use strict';
VT.tools = {
  cur: 'arrow', plan: null, list: {}, ghosts: [], drag: null, pan: null, ptr: new Map(), p: null,
  opt: { wall: 'wall', wallBox: false, fogOp: 'show', fogShape: 'brush', fogR: 1.5, light: 'torch', terr: 2, snap: true, ...(VT.pref.tools || {}) },
  setOpt(k, v) { this.opt[k] = v; VT.setPref('tools', { ...this.opt }); VT.draw('sub'); VT.stage.kick(); },
  set(id) { const T = this.list[id]; if (!T || (T.gm && !VT.host)) return; this.list[this.cur]?.off?.(); this.cur = id; T.on?.(); VT.stage.el.dataset.tool = id; this.plan = null; this.ghosts = []; VT.draw('tools', 'sub', 'hint', 'bar'); if (VT.stage.fitted) VT.stage.fit(); VT.stage.kick(); },
  get t() { return this.list[this.cur]; },

  at(e) { const r = this.r ||= VT.stage.cv.getBoundingClientRect(), S = VT.stage, sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, x: S.wx(sx), y: S.wy(sy), shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, touch: e.pointerType === 'touch', e }; },
  bind(cv) {
    const S = VT.stage, on = (t, n, f, o) => VT.ui.on(t, n, f, o); this.r = null; on(window, 'resize', () => { this.r = null; });
    on(cv, 'pointerdown', e => {
      this.r = null; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); if (!VT.s) return; try { cv.setPointerCapture(e.pointerId); } catch { } const p = this.p = this.at(e); this.ptr.set(e.pointerId, p);
      if (this.ptr.size === 2) { this.cancel(); const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 }; return; }
      if (e.button === 2 && this.drag) { this.t.way?.(p); return; }
      if (e.button === 1 || e.button === 2 || (e.button === 0 && this.space)) { e.preventDefault(); this.pan = { sx: p.sx, sy: p.sy, x: p.sx, y: p.sy, b: e.button, moved: false }; return; }
      if (e.button) return; if (p.alt && !this.t.alt) { VT.ping(p, p.shift); return; }
      this.hold = setTimeout(() => { if (this.drag?.still && !this.t.nohold) { this.t.up?.(null); this.drag = null; VT.ping(this.p, false); } }, 480);
      this.drag = { still: true, sx: p.sx, sy: p.sy }; const r = this.t.down?.(p); if (r === 'pan') { this.drag = null; clearTimeout(this.hold); this.pan = { sx: p.sx, sy: p.sy, x: p.sx, y: p.sy, b: 0, moved: false }; } S.kick();
    });
    on(cv, 'pointermove', e => {
      const p = this.at(e); this.p = p; if (this.ptr.has(e.pointerId)) this.ptr.set(e.pointerId, p);
      if (this.pinch && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.sx - b.sx, a.sy - b.sy), x = (a.sx + b.sx) / 2, y = (a.sy + b.sy) / 2; S.pan(x - this.pinch.x, y - this.pinch.y); S.zoom(d / this.pinch.d, x, y); S.goal && (S.cam = S.goal, S.goal = null); this.pinch = { d, x, y }; return; }
      if (this.pan) { const q = this.pan; if (!q.moved && Math.hypot(p.sx - q.sx, p.sy - q.sy) < 5) return; if (!q.moved) { q.moved = true; S.el.classList.add('panning'); } S.pan(p.sx - q.x, p.sy - q.y); q.x = p.sx; q.y = p.sy; return; }
      if (this.drag) { if (this.drag.still && Math.hypot(p.sx - this.drag.sx, p.sy - this.drag.sy) < 4) return; this.drag.still = false; clearTimeout(this.hold); }
      this.mv = p; this.raf ||= requestAnimationFrame(() => { this.raf = 0; if (!VT.on || !this.mv) return; this.drag ? this.t.move?.(this.mv) : this.hover(this.mv); VT.cursor?.(this.mv); });
    });
    const up = e => {
      this.ptr.delete(e.pointerId); clearTimeout(this.hold); if (this.pinch) { if (this.ptr.size < 2) this.pinch = null; return; } const p = this.at(e);
      if (this.pan && (e.type === 'pointercancel' || e.button === this.pan.b)) { const q = this.pan; this.pan = null; S.el.classList.remove('panning'); if (!q.moved && q.b === 2) this.context(p); else if (!q.moved && q.b === 0) this.t.tap?.(p); return; }
      if (this.drag && e.button === 0) { const d = this.drag; if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; if (!d.still) this.t.move?.(p); } this.drag = null; e.type === 'pointercancel' ? this.t.up?.(null) : this.t.up?.(p, d.still); S.kick(); }
    };
    on(cv, 'pointerup', up); on(cv, 'pointercancel', up); on(cv, 'pointerleave', () => { if (!this.drag) { S.hover = null; S.hotDoor = null; this.mv = null; S.kick(); } });
    on(cv, 'dblclick', e => { const p = this.at(e); this.t.dbl?.(p); });
    on(cv, 'wheel', e => {
      e.preventDefault(); if (!VT.s) return; const p = this.at(e), sel = [...S.sel]; if (e.shiftKey && sel.length) { const d = Math.sign(e.deltaY || e.deltaX) * (e.ctrlKey ? 45 : 15); return VT.act('tok', { list: sel.map(id => ({ id, rot: ((VT.s.tokens[id].rot || 0) + d + 360) % 360 })), undo: 'поворот фишки', grp: 'rot' + sel.join() }); }
      if (this.t.wheel?.(p, e)) return; const k = Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -180, 180) * (e.ctrlKey ? .006 : .0017) * VT.pref.zoomSpeed * (VT.pref.invertZoom ? -1 : 1)); S.zoom(k, p.sx, p.sy);
    }, { passive: false });
    on(window, 'keydown', e => this.key(e)); on(window, 'keyup', e => { if (e.code === 'Space') this.space = false; }); on(window, 'blur', () => { this.space = false; });
  },
  cancel() { clearTimeout(this.hold); if (this.drag) { this.t.up?.(null); this.drag = null; } this.plan = null; this.ghosts = []; VT.stage.kick(); },
  hover(p) { const S = VT.stage, w = S.doorAt(p.sx, p.sy), t = w ? null : VT.hit(p.x, p.y); if (S.hotDoor !== (w?.id || null) || S.hover !== (t?.id || null)) { S.hotDoor = w?.id || null; S.hover = t?.id || null; S.kick(); } const q = !w && !t && VT.traps.iconAt(p.sx, p.sy)?.id || ''; if (q !== VT.traps.hotId) { VT.traps.hotId = q; S.kick(); } this.t.hover?.(p); },
  context(p) { if (this.t.menu?.(p)) return; const w = VT.stage.doorAt(p.sx, p.sy); if (w) return VT.doorMenu(w, p); const t = VT.hit(p.x, p.y); if (t) return VT.hud(t, p); const q = VT.traps.iconAt(p.sx, p.sy); if (q) return VT.traps.open(q, p.e.clientX + 14, p.e.clientY - 16); VT.mapMenu?.(p); },

  /* ---------- клавиши ---------- */
  key(e) {
    if (!VT.on || !$('#modal').hidden || !$('#pop').hidden || MobEdit.busy?.()) return; const k = VT.combo(e), typing = VT.typing(); if (VT.hero.shown) { if (k === 'Escape') { if (typing) document.activeElement.blur(); else VT.hero.close(); } return; }
    if (k === 'Escape') { if (this.drag) return this.cancel(); if (VT.ui.menuEl) return VT.ui.closeMenu(); if (this.plan) return this.cancel(); if (typing) return document.activeElement.blur(); if (this.t.esc?.()) return; if (!VT.asks.quiet && !VT.asks.owed() && VT.asks.no()) return; if (VT.ui.esc()) return; if (this.cur !== 'arrow') return this.set('arrow'); if (VT.stage.sel.size) { VT.select([]); } return; }
    if ((k === 'Enter' || k === 'Space') && document.activeElement?.closest?.('.vt-menu button,.vw button')) return;   // кнопка в фокусе нажмётся сама
    const a = VT.keyMap[k]; if (typing && !/^Ctrl\+|^F\d/.test(k)) return; if (typing && /^Ctrl\+[ACVXZY]$/.test(k)) return;
    if (e.code === 'Space' && !e.ctrlKey) { e.preventDefault(); if (e.repeat) return; if (this.drag && !this.drag.still) return this.t.way?.(this.p); if (!VT.home?.on) this.space = true; }
    if ((k === 'Enter' || k === 'NumEnter') && VT.asks.go()) { e.preventDefault(); return; }
    if (this.t.key?.(k, e)) { e.preventDefault(); return; } if (a && VT.keys[a] && (!VT.keys[a].gm || VT.host)) { e.preventDefault(); VT.keys[a].f(e); }
  },
};
// сочетание как в настройках: Ctrl+Shift+K; буквы — по месту на клавиатуре, поэтому раскладка не важна
VT.combo = e => { let k = e.code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num').replace('NumEnter', 'Enter'); if (/^(Control|Shift|Alt|Meta)/.test(k)) return ''; return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k; };
VT.keys = {
  arrow: { n: 'Выбор', k: 'V', f: () => VT.tools.set('arrow') }, ruler: { n: 'Линейка', k: 'R', f: () => VT.tools.set('ruler') },
  fog: { n: 'Туман', k: 'F', gm: 1, f: () => VT.tools.set('fog') }, walls: { n: 'Стены и двери', k: 'W', gm: 1, f: () => VT.tools.set('walls') }, lights: { n: 'Свет', k: 'L', gm: 1, f: () => VT.tools.set('lights') },
  terr: { n: 'Труднопроходимая местность', k: 'T', gm: 1, f: () => VT.tools.set('terr') }, grid: { n: 'Карта и сетка', k: 'G', gm: 1, f: () => VT.tools.set('grid') },
  find: { n: 'Быстрый поиск', k: 'Ctrl+Space', f: () => VT.find?.toggle() }, side: { n: 'Правая панель', k: 'Tab', f: () => VT.side.toggle() }, chat: { n: 'Написать в ленту', k: 'Enter', f: () => VT.chat?.focus() },
  center: { n: 'К своей фишке', k: 'C', f: () => VT.toMe() }, fit: { n: 'Вся карта', k: 'Home', f: () => VT.stage.fit() }, eyes: { n: 'Глазами фишки или партии', k: 'E', gm: 1, f: () => VT.cycleView() },
  undo: { n: 'Отменить', k: 'Ctrl+Z', gm: 1, f: () => VT.undo() }, redo: { n: 'Вернуть', k: 'Ctrl+Y', gm: 1, f: () => VT.undo(true) },
  del: { n: 'Удалить выбранное', k: 'Delete', gm: 1, f: () => VT.delSel() }, dup: { n: 'Дублировать', k: 'Ctrl+D', gm: 1, f: () => VT.dupSel() }, all: { n: 'Выбрать всех', k: 'Ctrl+A', gm: 1, f: () => VT.select(VT.stage.tokens().map(t => t.id)) },
  copy: { n: 'Копировать фишки', k: 'Ctrl+C', gm: 1, f: () => VT.copySel() }, paste: { n: 'Вставить фишки', k: 'Ctrl+V', gm: 1, f: () => VT.pasteSel() },
  hide: { n: 'Скрыть или показать', k: 'H', gm: 1, f: () => VT.flagSel('hid') }, lock: { n: 'Закрепить', k: 'K', gm: 1, f: () => VT.flagSel('lock') }, sheet: { n: 'Лист выбранной фишки', k: 'S', f: () => { const t = VT.selTok(); if (t) VT.openToken(t); } },
  lum: { n: 'Зажечь или погасить свет', k: 'O', f: () => VT.lumSel() }, clock: { n: 'Время суток', k: '', gm: 1, f: () => $('.tp-r [data-a="clock"]')?.click() },
  target: { n: 'Цель под курсором', k: 'X', f: () => { const t = VT.s.tokens[VT.stage.hover]; if (t) VT.target(t.id); } },
  zin: { n: 'Ближе', k: 'Equal', f: () => VT.stage.zoom(1.25) }, zout: { n: 'Дальше', k: 'Minus', f: () => VT.stage.zoom(.8) }, prefs: { n: 'Настройки', k: 'Ctrl+Comma', f: () => VT.prefs?.open() }, help: { n: 'Клавиши', k: 'F1', f: () => VT.prefs?.open('keys') },
};
Object.entries({ Up: [0, -1], Down: [0, 1], Left: [-1, 0], Right: [1, 0] }).forEach(([k, d]) => { VT.keys['mv' + k] = { n: 'Шаг: ' + { Up: 'вверх', Down: 'вниз', Left: 'влево', Right: 'вправо' }[k], k: 'Arrow' + k, f: () => VT.step(...d) }; });
Object.entries({ 7: [-1, -1], 8: [0, -1], 9: [1, -1], 4: [-1, 0], 6: [1, 0], 1: [-1, 1], 2: [0, 1], 3: [1, 1] }).forEach(([k, d]) => { VT.keys['np' + k] = { n: '', hid: 1, k: 'Num' + k, f: () => VT.step(...d) }; });
VT.keyMap = {}; VT.mapKeys = () => { VT.keyMap = {}; for (const [id, x] of Object.entries(VT.keys)) { const k = VT.pref.keys[id] ?? x.k; if (k) VT.keyMap[k] = id; } }; VT.mapKeys();
VT.keyOf = id => VT.pref.keys[id] ?? VT.keys[id]?.k ?? '';

/* ---------- фишка под точкой ---------- */
VT.hit = (x, y) => { const S = VT.stage; let best = null, bk = -1; for (const t of S.tokens()) { const r = S.rt.get(t.id); if (!r || r.va < .5) continue; const d = S.size(t) / 2; if (Math.hypot(x - r.x, y - r.y) > d) continue; const k = (S.isDead(t) ? 0 : 1e6) + (t.z || 0) * 1e3 - d; if (k > bk) { bk = k; best = t; } } return best; };
VT.select = (ids, add) => { const S = VT.stage; if (!add) S.sel.clear(); for (const id of ids) S.sel.has(id) && add ? S.sel.delete(id) : S.sel.add(id); if (S.viewAs === 'token') S.dVis = true; S.kick(); VT.emit('sel'); VT.draw('card', 'hint'); };
VT.selTok = () => { const s = VT.s; if (!s) return null; for (const id of VT.stage.sel) if (s.tokens[id]) return s.tokens[id]; return VT.host ? null : VT.myToks()[0] || null; };
VT.myToks = () => VT.stage.tokens().filter(t => VT.owns(t));
VT.target = id => { const T = VT.stage.targets; T.has(id) ? T.delete(id) : T.add(id); VT.stage.kick(); VT.emit('target'); VT.draw('card'); };
VT.toMe = () => { const t = VT.selTok() || VT.myToks()[0]; if (t) VT.stage.look({ x: t.x, y: t.y, z: Math.max(VT.stage.cam.z, .55) }); else VT.stage.fit(); };

/* ---------- скорость и путь ---------- */
VT.paced = (g, t, pts, terr) => { const up = (t.cond || []).includes('Сбит с ног'), m = g.measure(pts, t.n, up ? (i, j) => (terr(i, j) || 1) + 1 : terr); if (up && g.t === 'none') { m.ft *= 2; m.segs = m.segs.map(q => q * 2); } return m; };
VT.speedOf = t => { if (!t) return 0; const st = t.cond || []; if (['Схвачен', 'Опутан', 'Парализован', 'Окаменел', 'Без сознания', 'Ошеломлён', 'Недееспособен'].some(c => st.includes(c)) && !VT.host) { if (!['Ошеломлён', 'Недееспособен'].some(c => st.includes(c)) || st.includes('Парализован')) return .001; } let v = t.spd ?? 30; for (const f of t.fx || []) { if (f.spd) v += f.spd; if (f.spx) v *= f.spx; } return Math.max(0, Math.round(v * 2) / 2); };
/* план хода: точки остановки → путь с обходом стен. Герой сквозь стену или закрытую дверь не идёт и у ведущего, моба ведущий переставит. С Alt ведущий проведёт кого угодно */
VT.isHero = t => !!VT.actorOf(t)?.char;
VT.planMove = (t, stops, free) => {
  const g = VT.grid(), S = VT.stage, wall = (a, b, c, d) => S.sight.wall(a, b, c, d), cfg = VT.w.cfg, block = cfg.walls && !(VT.host && free); let pts = [stops[0]], bad = false; if (S.dSight) S.buildSight();
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) continue;
    if (!block || !wall(a[0], a[1], b[0], b[1])) { pts.push(b); continue; }
    const r = cfg.smart && !free && g.t !== 'none' ? g.route(a[0], a[1], b[0], b[1], t.n, wall, VT.terr, 5000) : null; if (r && r.length > 1) { r[r.length - 1] = b; pts.push(...r.slice(1)); } else { pts.push(b); if (!VT.host || VT.isHero(t)) bad = true; else pts.through = true; }
  }
  const m = VT.paced(g, t, pts, VT.terr); return { pts, n: t.n, tok: t.id, m, bad, speed: cfg.speed === 'off' ? 0 : VT.budget(t), ext: VT.speedOf(t), used: VT.walked(t) };
};
VT.step = (dx, dy) => { const S = VT.stage, L = [...S.sel].map(id => VT.s.tokens[id]).filter(t => t && VT.owns(t) && !t.lock); if (!L.length && !VT.host) L.push(...VT.myToks().slice(0, 1)); if (!L.length) return S.pan(-dx * 60, -dy * 60); const g = VT.grid(), list = []; let stop = 0; for (const t of L) { let to; if (g.t === 'none') to = [t.x + dx * g.s, t.y + dy * g.s]; else if (g.hex) { const c = g.cell(t.x, t.y); let b = null, bd = 9; for (const n of g.neighbors(c)) { const q = g.center(...n), a = Math.atan2(q[1] - t.y, q[0] - t.x) - Math.atan2(dy, dx + 1e-3), d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (d < bd) { bd = d; b = q; } } to = b; } else to = g.snap(t.x + dx * g.s, t.y + dy * g.s, t.n); if (S.dSight) S.buildSight(); if (VT.cfg('walls') && (!VT.host || VT.isHero(t)) && S.sight.wall(t.x, t.y, to[0], to[1])) { stop = 1; continue; } list.push({ id: t.id, x: to[0], y: to[1], path: [[t.x, t.y], to] }); } if (list.length) VT.walk(list, { key: 1 }); else if (stop && VT.host) toast('Стена или закрытая дверь. Мышью с Alt можно провести насквозь'); };

/* ================= выбор и ходьба ================= */
VT.tools.list.arrow = {
  n: 'Выбор', i: 'arrow', k: 'arrow',
  down(p) {
    const S = VT.stage, w = S.doorAt(p.sx, p.sy); this.door = w; this.d = null; this.trap = null; if (w) return; const t = VT.hit(p.x, p.y); if (!t && (this.trap = VT.traps.iconAt(p.sx, p.sy))) return;
    if (!t) { this.box = VT.host && VT.pref.pan !== 'left' || p.shift ? { x: p.x, y: p.y, add: p.shift || p.ctrl } : null; if (!this.box) return 'pan'; return; }
    const mine = VT.owns(t); this.hitT = t; if (!mine) return; if (p.shift || p.ctrl) { VT.select([t.id], true); this.tog = true; return; } this.tog = false; if (!S.sel.has(t.id)) VT.select([t.id]);
    if (t.lock && !VT.host) return; const ids = [...S.sel].filter(id => { const q = VT.s.tokens[id]; return q && VT.owns(q) && !q.lock; }); if (!ids.includes(t.id)) return; this.d = { t, ids, stops: [[t.x, t.y]], off: [p.x - t.x, p.y - t.y] };
  },
  move(p) {
    if (this.box) { this.box.x2 = p.x; this.box.y2 = p.y; return VT.stage.kick(); } const d = this.d; if (!d) return; const g = VT.grid(), free = p.shift || !VT.tools.opt.snap, x = p.x - d.off[0], y = p.y - d.off[1], to = free ? [x, y] : g.snap(x, y, d.t.n); d.to = to; d.free = p.alt;
    const k = to.map(v => v.toFixed(1)).join() + d.stops.length + p.alt; if (k !== d.k) { d.k = k; VT.tools.plan = VT.planMove(d.t, [...d.stops, to], p.alt); VT.net?.eph({ k: 'ruler', pts: VT.tools.plan.pts, tok: d.t.id, n: d.t.n }); }
    VT.tools.ghosts = d.ids.map(id => { const q = VT.s.tokens[id]; return { id, x: x + q.x - d.t.x, y: y + q.y - d.t.y }; }); VT.stage.kick();
  },
  way(p) { const d = this.d; if (!d?.to) return; d.stops.push(d.to); d.k = ''; this.move(p); },
  up(p, still) {
    const S = VT.stage; if (this.box) { const b = this.box; this.box = null; if (!p) return; if (still) { if (!b.add) VT.select([]); return; } const [x0, x1] = [b.x, b.x2].sort((a, c) => a - c), [y0, y1] = [b.y, b.y2].sort((a, c) => a - c); return VT.select(S.tokens().filter(t => VT.owns(t) && t.x > x0 && t.x < x1 && t.y > y0 && t.y < y1).map(t => t.id), b.add); }
    if (this.door) { const w = this.door; this.door = null; if (p && still) VT.act('door', { id: w.id }); return; } if (this.trap) { const q = this.trap; this.trap = null; if (p && still) VT.traps.open(q, p.e.clientX + 14, p.e.clientY - 16); return; } const d = this.d, plan = VT.tools.plan, gh = VT.tools.ghosts; this.d = null; VT.tools.plan = null; VT.tools.ghosts = []; VT.net?.eph({ k: 'ruler' }); if (!p) return;
    if (still) { const t = this.hitT; if (t && !VT.owns(t)) return VT.target(t.id); if (t && S.sel.size > 1 && !this.tog) VT.select([t.id]); return; } if (!d?.to || !plan) return;
    // остальные выбранные идут рядом, но каждый сам обходит стены
    const way = (q, free) => { const dx = q.x - d.t.x, dy = q.y - d.t.y, sh = L => L.map(a => [Math.round((a[0] + dx) * 10) / 10, Math.round((a[1] + dy) * 10) / 10]); if (q.id === d.t.id || free || !VT.w.cfg.walls) return sh(plan.pts); const own = sh(plan.pts), W = S.sight; if (!own.some((a, i) => i && W.wall(...own[i - 1], ...a))) return own; const r = VT.planMove(q, [[q.x, q.y], own.at(-1)]); return r.bad ? null : r.pts; };
    const go = free => { const L = d.ids.map(id => [id, way(VT.s.tokens[id], free)]), no = L.filter(z => !z[1]).map(z => VT.s.tokens[z[0]].name); if (no.length) toast(`Не пройти: ${no.slice(0, 3).join(', ')}`); return VT.walk(L.filter(z => z[1]).map(([id, path]) => { const l = path.at(-1); return { id, x: l[0], y: l[1], path, ft: id === d.t.id ? plan.m.ft : undefined }; })); };
    if (plan.bad) return VT.host ? toast('Путь закрыт: стена или закрытая дверь', { label: 'Провести насквозь', run: () => d.ids.every(id => VT.s?.tokens[id]) && go(true) }) : toast('Путь закрыт: стена или закрытая дверь'); // пока ведущий или игрок думает над вопросом, путь остаётся на карте
    VT.tools.plan = plan; VT.tools.ghosts = gh; const clear = () => { if (VT.tools.plan === plan) { VT.tools.plan = null; VT.tools.ghosts = []; S.kick(); } };
    go(d.free).then(clear, clear);
  },
  tap(p) { const t = VT.hit(p.x, p.y); if (!t) VT.select([]); },
  dbl(p) { if (VT.stage.doorAt(p.sx, p.sy)) return; const t = VT.hit(p.x, p.y); if (t) VT.openToken(t); },
  esc() { return false; },
  over(x) { const b = this.box, S = VT.stage; if (b?.x2 != null) { const X = S.sx(Math.min(b.x, b.x2)), Y = S.sy(Math.min(b.y, b.y2)), w = Math.abs(b.x2 - b.x) * S.cam.z, h = Math.abs(b.y2 - b.y) * S.cam.z; x.fillStyle = VT.rgba(VT.look.orn, .13); x.fillRect(X, Y, w, h); x.strokeStyle = VT.look.orn; x.lineWidth = 1.2; x.strokeRect(X, Y, w, h); } },
};

/* ================= линейка ================= */
VT.tools.list.ruler = {
  n: 'Линейка', i: 'ruler', k: 'ruler',
  pt(p) { return p.shift ? [p.x, p.y] : VT.grid().snap(p.x, p.y, 1); },
  down(p) { this.pts = [this.pt(p)]; },
  move(p) { if (!this.pts) return; const q = [...this.pts, this.pt(p)]; VT.tools.plan = { pts: q, n: 1, col: '#7fd6ff' }; VT.net?.eph({ k: 'ruler', pts: q, n: 1 }); VT.stage.kick(); },
  way(p) { this.pts?.push(this.pt(p)); this.move(p); },
  up() { this.pts = null; VT.tools.plan = null; VT.net?.eph({ k: 'ruler' }); VT.stage.kick(); },
};

/* ================= стены и двери ================= */
VT.tools.list.walls = {
  n: 'Стены и двери', i: 'wall', k: 'walls', gm: 1, sel: new Set(), a: null, hot: null,
  off() { this.a = null; this.sel.clear(); }, all: () => Object.values(VT.s.walls),
  near(p, r = 9) { const S = VT.stage; let b = null, bd = r; for (const w of this.all()) for (const k of [1, 2]) { const d = Math.hypot(S.sx(w['x' + k]) - p.sx, S.sy(w['y' + k]) - p.sy); if (d < bd) { bd = d; b = { w, k, x: w['x' + k], y: w['y' + k] }; } } return b; },
  line(p, r = 7) { const S = VT.stage; let b = null, bd = r; for (const w of this.all()) { const ax = S.sx(w.x1), ay = S.sy(w.y1), bx = S.sx(w.x2), by = S.sy(w.y2), dx = bx - ax, dy = by - ay, t = clamp(((p.sx - ax) * dx + (p.sy - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ax + dx * t - p.sx, ay + dy * t - p.sy); if (d < bd) { bd = d; b = w; } } return b; },
  pt(p) { if (p.shift) return [p.x, p.y]; const n = this.near(p, 12); if (n && !(this.mv && this.mv.set.some(q => q.w === n.w))) return [n.x, n.y]; return VT.tools.opt.snap ? VT.grid().snapPt(p.x, p.y, VT.stage.cam.z * VT.s.grid.size > 90 ? 4 : 2) : [p.x, p.y]; },
  down(p) {
    this.mv = null; if (this.a) return; if (VT.tools.opt.wallBox) { this.box = [this.pt(p)]; return; } const n = this.near(p), dk = VT.isDoor({ k: VT.tools.opt.wall }); this.wd = null;
    if (n && !p.ctrl && !dk) { const same = p.alt ? [{ w: n.w, k: n.k }] : this.all().flatMap(w => [1, 2].filter(k => Math.hypot(w['x' + k] - n.x, w['y' + k] - n.y) < 1).map(k => ({ w, k }))); this.mv = { set: same, from: [n.x, n.y] }; return; }
    const w = this.line(p, dk ? 11 : 7); if (dk && w && !VT.isDoor(w)) { this.sel.clear(); this.wd = w; this.wp = [p.x, p.y]; this.a = this.pt(p); this.fresh = true; return; } if (w && !p.ctrl) { if (p.shift) this.sel.has(w.id) ? this.sel.delete(w.id) : this.sel.add(w.id); else this.sel = new Set([w.id]); this.pick = true; return; } if (this.sel.size) { this.sel.clear(); } this.a = this.pt(p); this.fresh = true;
  },
  move(p) { if (this.mv) { this.mv.to = this.pt(p); this.mv.go = true; } else if (this.box) this.box[1] = this.pt(p); this.b = this.pt(p); VT.stage.kick(); },
  hover(p) { this.b = this.pt(p); const n = this.near(p), w = n ? null : this.line(p); this.hot = n ? 'pt' : w?.id || null; VT.stage.el.classList.toggle('grab', !!n && !this.a); VT.stage.kick(); },
  up(p, still) {
    if (this.pick) { this.pick = false; return VT.stage.kick(); }
    if (this.mv) { const m = this.mv; this.mv = null; if (!p || !m.go) { if (p && still) { this.a = [...m.from]; } return; } return VT.patch(m.set.flatMap(({ w, k }) => [[VT.P('walls', w.id, 'x' + k), m.to[0]], [VT.P('walls', w.id, 'y' + k), m.to[1]]]), { undo: 'сдвиг стены' }); }
    if (this.box) { const [a, b] = this.box; this.box = null; if (!p || !b || a[0] === b[0] || a[1] === b[1]) return; const L = [[a[0], a[1], b[0], a[1]], [b[0], a[1], b[0], b[1]], [b[0], b[1], a[0], b[1]], [a[0], b[1], a[0], a[1]]].map(q => this.make(q)); return VT.patch(L.map(w => [VT.P('walls', w.id), w]), { undo: 'стены прямоугольником' }); }
    if (!p) { this.a = null; return; } const q = this.pt(p); if (this.fresh && still) { this.fresh = false; if (this.wd) { this.a = null; this.cut(this.wd, ...this.wp); } return; } if (!this.a) return; const drag = this.fresh; this.fresh = false;
    if (Math.hypot(q[0] - this.a[0], q[1] - this.a[1]) < 2) { if (!drag) this.a = null; return VT.stage.kick(); } this.put(this.a, q); this.a = drag || VT.isDoor({ k: VT.tools.opt.wall }) ? null : q;
  },
  // щелчок по стене: дверь шириной в клетку ровно там, куда щёлкнули
  cut(w, x, y) { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 1, g = VT.s.grid.size, d = clamp(((x - w.x1) * dx + (y - w.y1) * dy) / L, 0, L), W = Math.min(g, L); let s = VT.tools.opt.snap ? Math.floor(d / g) * g : d - W / 2; s = clamp(s, 0, L - W); const at = q => [w.x1 + dx / L * q, w.y1 + dy / L * q]; this.put(at(s), at(s + W)); },
  make(q) { const k = VT.tools.opt.wall, w = { id: uid(), k, x1: q[0], y1: q[1], x2: q[2], y2: q[3] }; if (VT.isDoor(w)) { w.st = 0; w.how = VT.tools.opt.how || (k === 'door' ? 'swing' : 'slide'); } return w; },
  // дверь поверх стены сама прорезает в ней проём
  put(a, b) {
    const w = this.make([...a, ...b]), list = [[VT.P('walls', w.id), w]]; if (VT.isDoor(w)) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); for (const o of this.all()) { if (VT.isDoor(o)) continue; const ox = o.x2 - o.x1, oy = o.y2 - o.y1, l = Math.hypot(ox, oy); if (!l || Math.abs(ox * dy - oy * dx) / (l * L) > .02) continue; const off = Math.abs((a[0] - o.x1) * oy - (a[1] - o.y1) * ox) / l; if (off > 4) continue; let t0 = ((a[0] - o.x1) * ox + (a[1] - o.y1) * oy) / (l * l), t1 = ((b[0] - o.x1) * ox + (b[1] - o.y1) * oy) / (l * l); if (t0 > t1) [t0, t1] = [t1, t0]; if (t1 <= .001 || t0 >= .999) continue; list.push([VT.P('walls', o.id), undefined]); const part = (u, v) => { if ((v - u) * l > 2) { const n = { ...o, id: uid(), x1: o.x1 + ox * u, y1: o.y1 + oy * u, x2: o.x1 + ox * v, y2: o.y1 + oy * v }; list.push([VT.P('walls', n.id), n]); } }; part(0, Math.max(0, t0)); part(Math.min(1, t1), 1); } }
    VT.patch(list, { undo: VT.isDoor(w) ? 'новая дверь' : 'новая стена' });
  },
  way() { }, esc() { if (this.a) { this.a = null; VT.stage.kick(); return true; } if (this.sel.size) { this.sel.clear(); VT.stage.kick(); return true; } return false; },
  menu(p) { if (this.a) { this.a = null; VT.stage.kick(); return true; } const w = VT.stage.doorAt(p.sx, p.sy) || this.line(p, 10); if (w) { if (!this.sel.has(w.id)) this.sel = new Set([w.id]); VT.wallMenu([...this.sel].map(i => VT.s.walls[i]).filter(Boolean), p); } return true; },
  dbl() { this.a = null; VT.stage.kick(); },
  key(k) { if (k === 'Delete' || k === 'Backspace') { if (this.sel.size) { VT.patch([...this.sel].map(id => [VT.P('walls', id), undefined]), { undo: 'удаление стен' }); this.sel.clear(); } return true; } if (k === 'Ctrl+A') { this.sel = new Set(this.all().map(w => w.id)); VT.stage.kick(); return true; } return false; },
  over(x) {
    const S = VT.stage, z = S.cam.z, L = this.all(), seg = (a, b, c, d) => { x.beginPath(); x.moveTo(S.sx(a), S.sy(b)); x.lineTo(S.sx(c), S.sy(d)); }, m = this.mv?.to ? new Map(this.mv.set.map(q => [q.w.id + q.k, this.mv.to])) : null; x.lineCap = 'round';
    for (const w of L) { const c = VT.WK[w.k].c, on = this.sel.has(w.id) || this.hot === w.id, a = m?.get(w.id + 1) || [w.x1, w.y1], b = m?.get(w.id + 2) || [w.x2, w.y2]; seg(...a, ...b); x.strokeStyle = 'rgba(8,6,5,.8)'; x.lineWidth = on ? 9 : 6; x.stroke(); x.strokeStyle = this.sel.has(w.id) ? '#fff' : c; x.lineWidth = on ? 5 : 3; x.setLineDash(w.st === 1 ? [7, 6] : w.k === 'veil' ? [2, 6] : []); x.stroke(); x.setLineDash([]); if (z > .25) for (const q of [a, b]) { x.beginPath(); x.arc(S.sx(q[0]), S.sy(q[1]), 4, 0, 7); x.fillStyle = '#14100d'; x.fill(); x.strokeStyle = c; x.lineWidth = 2; x.stroke(); }
      if (VT.isDoor(w)) { const X = S.sx((a[0] + b[0]) / 2), Y = S.sy((a[1] + b[1]) / 2); x.beginPath(); x.arc(X, Y, 11, 0, 7); x.fillStyle = 'rgba(14,11,9,.92)'; x.fill(); x.strokeStyle = c; x.lineWidth = 1.4; x.stroke(); S.icon(x, w.st === 2 ? 'doorlock' : w.st === 1 ? 'dooropen' : w.k === 'secret' ? 'secret' : 'door', X, Y, 15, c, 1.9); } if (w.dir) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = w.dir === 1 ? 1 : -1, nx = -(b[1] - a[1]) / l * s, ny = (b[0] - a[0]) / l * s; x.beginPath(); x.moveTo(S.sx(mx), S.sy(my)); x.lineTo(S.sx(mx) + nx * 16, S.sy(my) + ny * 16); x.strokeStyle = c; x.lineWidth = 3; x.stroke(); } }
    const col = VT.WK[VT.tools.opt.wall].c; if (this.box?.[1]) { const [a, b] = this.box; x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(S.sx(a[0]), S.sy(a[1]), (b[0] - a[0]) * z, (b[1] - a[1]) * z); }
    if (this.a && this.b) { seg(...this.a, ...this.b); x.strokeStyle = 'rgba(8,6,5,.8)'; x.lineWidth = 7; x.stroke(); x.strokeStyle = col; x.lineWidth = 3.4; x.stroke(); const ft = Math.hypot(this.b[0] - this.a[0], this.b[1] - this.a[1]) / VT.s.grid.size * VT.s.grid.dist; S.plate(x, S.sx(this.b[0]), S.sy(this.b[1]) - 24, VT.fmtFt(ft) + ' ' + VT.s.grid.units, { col, size: 11 }); }
    if (this.b && !this.mv && this.hot !== 'pt') { x.beginPath(); x.arc(S.sx(this.b[0]), S.sy(this.b[1]), 4.5, 0, 7); x.fillStyle = col; x.fill(); x.strokeStyle = '#14100d'; x.lineWidth = 1.5; x.stroke(); }
  },
};

/* ================= свет ================= */
VT.LIGHTS = {
  torch: ['Факел', { b: 20, d: 40, c: '#ff9a4a', a: .55, an: 'torch' }], candle: ['Свеча', { b: 5, d: 10, c: '#ffb46b', a: .5, an: 'candle' }], lantern: ['Фонарь', { b: 30, d: 60, c: '#ffd9a0', a: .4, an: 'candle' }], fire: ['Костёр', { b: 25, d: 50, c: '#ff7a2e', a: .65, an: 'torch', snd: 1 }],
  beam: ['Луч', { b: 20, d: 40, c: '#ffe8c0', a: .3, an: '', w: 50, r: 90 }], spell: ['«Свет»', { b: 20, d: 40, c: '#e8f0ff', a: .3, an: '' }], magic: ['Чары', { b: 10, d: 30, c: '#8b7bff', a: .85, an: 'magic' }], crystal: ['Кристалл', { b: 10, d: 25, c: '#4fe0c8', a: .8, an: 'pulse' }], day: ['Дневной свет', { b: 60, d: 120, c: '#fff6e0', a: .2, an: '' }], moon: ['Лунный луч', { b: 5, d: 40, c: '#9fc0ff', a: .7, an: '' }],
  dark: ['Тьма', { b: 0, d: 15, c: '#120a1c', veil: 'dark' }], mist: ['Туман', { b: 0, d: 20, c: '#aeb9bf', veil: 'mist' }],
};
VT.lightIc = l => l.veil || (l.w && l.w < 360 ? 'beam' : 'torch'); VT.lightCol = l => l.veil === 'dark' ? '#a98bd6' : l.c;
VT.tools.list.lights = {
  n: 'Свет', i: 'torch', k: 'lights', gm: 1, sel: null, off() { this.sel = null; }, all: () => Object.values(VT.s.lights),
  near(p) { const S = VT.stage; let b = null, bd = 16; for (const l of this.all()) { const d = Math.hypot(S.sx(l.x) - p.sx, S.sy(l.y) - p.sy); if (d < bd) { bd = d; b = l; } } return b; }, pt: p => p.shift || !VT.tools.opt.snap ? [p.x, p.y] : VT.grid().snapPt(p.x, p.y, 4),
  down(p) { const l = this.near(p); this.d = l ? { l } : { at: this.pt(p) }; this.sel = l?.id || null; }, move(p) { const d = this.d; if (!d) return; if (d.l) d.to = this.pt(p); else { d.r = Math.hypot(p.x - d.at[0], p.y - d.at[1]) / VT.s.grid.size * VT.s.grid.dist; d.g = Math.atan2(p.y - d.at[1], p.x - d.at[0]); } VT.stage.kick(); },
  up(p, still) {
    const d = this.d; this.d = null; if (!p || !d) return; if (d.l) { if (d.to) VT.patch([[VT.P('lights', d.l.id, 'x'), d.to[0]], [VT.P('lights', d.l.id, 'y'), d.to[1]]], { undo: 'сдвиг света' }); return; }
    const o = { ...VT.LIGHTS[VT.tools.opt.light][1] }; if (!still && d.r > 2) { o.d = Math.round(d.r / 5) * 5 || 5; if (!o.veil) o.b = Math.round(o.d / 10) * 5; if (o.w) o.r = Math.round(Math.atan2(p.y - d.at[1], p.x - d.at[0]) * 180 / Math.PI + 360) % 360; } const l = { id: uid(), x: d.at[0], y: d.at[1], on: true, ...o }; VT.patch([[VT.P('lights', l.id), l]], { undo: o.veil ? 'завеса' : 'новый источник света' }); this.sel = l.id; if (!o.veil && VT.sky.of(VT.s).dark < .05 && !this.told) { this.told = true; toast('Сейчас день, свет почти не заметен', { label: 'Сделать темно', run: () => VT.patch([[VT.P('light/dark'), .9]], { undo: 'темнота' }) }); }
  },
  menu(p) { const l = this.near(p); if (l) { this.sel = l.id; VT.lightMenu(l, p); } return true; }, dbl(p) { const l = this.near(p); if (l) VT.patch([[VT.P('lights', l.id, 'on'), l.on === false]], { undo: 'свет' }); },
  key(k) { if ((k === 'Delete' || k === 'Backspace') && this.sel) { VT.patch([[VT.P('lights', this.sel), undefined]], { undo: 'удаление света' }); this.sel = null; return true; } return false; }, esc() { if (this.sel) { this.sel = null; VT.stage.kick(); return true; } return false; },
  over(x) {
    const S = VT.stage, d = this.d, ring = (X, Y, r, c, dash) => { x.beginPath(); x.arc(X, Y, r, 0, 7); x.setLineDash(dash ? [6, 6] : []); x.strokeStyle = 'rgba(8,6,5,.6)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = c; x.lineWidth = 1.6; x.stroke(); x.setLineDash([]); };
    // края луча
    const ray = (X, Y, r, g, w, c) => { x.beginPath(); for (const s of [-1, 1]) { const a = g + s * w * Math.PI / 360; x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); } x.strokeStyle = 'rgba(8,6,5,.6)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = c; x.lineWidth = 1.6; x.stroke(); };
    for (const l of this.all()) { const at = d?.l === l && d.to || [l.x, l.y], X = S.sx(at[0]), Y = S.sy(at[1]), on = l.id === this.sel, c = VT.lightCol(l); if (on) { ring(X, Y, VT.ftPx(l.d) * S.cam.z, c, true); if (l.b) ring(X, Y, VT.ftPx(l.b) * S.cam.z, c); if (l.w && l.w < 360) ray(X, Y, VT.ftPx(l.d) * S.cam.z, (l.r || 0) * Math.PI / 180, l.w, c); } x.beginPath(); x.arc(X, Y, 13, 0, 7); x.fillStyle = 'rgba(14,11,9,.9)'; x.fill(); x.strokeStyle = on ? '#fff' : c; x.lineWidth = on ? 2.4 : 1.6; x.stroke(); x.globalAlpha = l.on === false ? .35 : 1; S.icon(x, VT.lightIc(l), X, Y, 18, c, 1.8); x.globalAlpha = 1; }
    if (d?.at && d.r > 2) { const o = VT.LIGHTS[VT.tools.opt.light][1], c = VT.lightCol(o), X = S.sx(d.at[0]), Y = S.sy(d.at[1]), f = Math.round(d.r / 5) * 5; ring(X, Y, VT.ftPx(f) * S.cam.z, c, true); if (o.w) ray(X, Y, VT.ftPx(f) * S.cam.z, d.g || 0, o.w, c); S.plate(x, X, Y - 26, o.veil ? `${f} ${VT.s.grid.units}` : `${Math.round(f / 10) * 5} / ${f} ${VT.s.grid.units}`, { icon: VT.lightIc(o), col: c, size: 12 }); }
  },
};

/* ================= ручной туман ================= */
VT.tools.list.fog = {
  n: 'Туман', i: 'fog', k: 'fog', gm: 1, get o() { return VT.tools.opt; }, r() { return this.o.fogR * VT.s.grid.size; }, off() { this.f = null; },
  pt(p) { return p.shift || this.o.fogShape === 'brush' || !this.o.snap ? [p.x, p.y] : VT.grid().snapPt(p.x, p.y, 2); }, op(p) { return p.alt ? (this.o.fogOp === 'show' ? 'hide' : 'show') : this.o.fogOp; }, alt: true,
  down(p) { const k = this.o.fogShape, q = this.pt(p); if (k === 'poly') { this.f ||= { k, op: this.op(p), p: [] }; this.f.p.push(...q); return; } this.f = { k, op: this.op(p), p: k === 'brush' ? [...q] : [...q, ...q], ...(k === 'brush' ? { r: this.r() } : {}) }; },
  move(p) { const f = this.f; this.m = this.pt(p); if (!f) return; if (f.k === 'brush') { const n = f.p.length; if (Math.hypot(p.x - f.p[n - 2], p.y - f.p[n - 1]) > f.r * .22) f.p.push(Math.round(p.x), Math.round(p.y)); } else if (f.k === 'rect') { f.p[2] = this.m[0]; f.p[3] = this.m[1]; } else if (f.k === 'circle') f.p = [f.p[0], f.p[1], Math.hypot(this.m[0] - f.p[0], this.m[1] - f.p[1])]; VT.stage.kick(); },
  hover(p) { this.m = this.pt(p); VT.stage.kick(); }, up(p, still) { const f = this.f; if (!f || f.k === 'poly') return; this.f = null; if (!p || (still && f.k !== 'brush')) return; this.add(f); }, end() { const f = this.f; this.f = null; if (f?.p.length >= 6) this.add(f); VT.stage.kick(); },
  add(f) { const L = Object.values(VT.s.shapes), id = uid(), list = [[VT.P('shapes', id), { id, i: L.reduce((m, s) => Math.max(m, s.i), 0) + 1, ...f }]]; if (VT.s.fog.mode === 'off') { list.unshift([VT.P('fog/mode'), 'manual']); toast('Туман включён: игроки видят только открытое'); } VT.patch(list, { undo: f.op === 'show' ? 'открыта область' : 'скрыта область' }); },
  dbl() { this.end(); }, menu() { if (this.f?.k === 'poly') this.end(); return true; }, esc() { if (this.f) { this.f = null; VT.stage.kick(); return true; } return false; }, key(k) { if (k === 'Enter' && this.f?.k === 'poly') { this.end(); return true; } if (k === 'BracketLeft' || k === 'BracketRight') { VT.tools.setOpt('fogR', clamp(this.o.fogR * (k === 'BracketLeft' ? .8 : 1.25), .2, 12)); return true; } return false; },
  wheel(p, e) { if (!e.ctrlKey || this.o.fogShape !== 'brush') return false; VT.tools.setOpt('fogR', clamp(this.o.fogR * (e.deltaY > 0 ? .85 : 1.18), .2, 12)); return true; },
  over(x) { const S = VT.stage, z = S.cam.z, f = this.f, show = (f?.op || this.o.fogOp) === 'show', c = show ? '#ffe3a0' : '#8ea2c8'; x.save(); x.translate(S.W / 2, S.H / 2); x.scale(z, z); x.translate(-S.cam.x, -S.cam.y); x.fillStyle = x.strokeStyle = VT.rgba(c, .34); if (f) { if (f.k === 'poly') { const q = { ...f, p: [...f.p, ...(this.m || [])] }; S.shape(x, q); x.lineWidth = 2 / z; x.strokeStyle = c; x.stroke(); } else S.shape(x, f); } x.restore(); if (this.o.fogShape === 'brush' && this.m) { x.beginPath(); x.arc(S.sx(this.m[0]), S.sy(this.m[1]), this.r() * z, 0, 7); x.strokeStyle = 'rgba(8,6,5,.7)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = c; x.lineWidth = 1.6; x.stroke(); } },
};

/* ================= труднопроходимая местность ================= */
VT.tools.list.terr = {
  n: 'Труднопроходимая местность', i: 'leg', k: 'terr', gm: 1, down(p) { this.add = !(VT.s.terr[this.c(p)]) && !p.alt; this.set = new Map(); this.go(p); }, c: p => VT.grid().cell(p.x, p.y).join(), alt: true,
  go(p) { const k = this.c(p); if (!this.set || this.set.has(k)) return; this.set.set(k, 1); VT.patch([[VT.P('terr', k), this.add ? 2 : undefined]], { undo: 'местность', grp: this.g ||= uid() }); }, move(p) { this.go(p); }, up() { this.set = null; this.g = null; },
};

/* ================= карта и сетка ================= */
VT.tools.list.grid = {
  n: 'Карта и сетка', i: 'grid', k: 'grid', gm: 1, off() { this.b = null; }, down(p) { this.b = [p.x, p.y, p.x, p.y]; }, move(p) { if (!this.b) return; this.b[2] = p.x; this.b[3] = p.y; VT.stage.kick(); },
  // рамка вокруг нескольких клеток карты: по ней считаем размер и сдвиг
  up(p, still) { const b = this.b; if (!p || still || !b || Math.abs(b[2] - b[0]) < 6) { this.b = null; return; } VT.fitBox(b, p); },
  key(k) { const m = /^(Shift\+)?Arrow(Up|Down|Left|Right)$/.exec(k); if (!m) return false; const d = m[1] ? .25 : 1, g = VT.s.grid, a = { Up: ['oy', -d], Down: ['oy', d], Left: ['ox', -d], Right: ['ox', d] }[m[2]]; VT.patch([[VT.P('grid', a[0]), ((g[a[0]] + a[1]) % g.size + g.size) % g.size]], { undo: 'сдвиг сетки', grp: 'gridoff' }); return true; },
  over(x) { const b = this.b, S = VT.stage; if (!b) return; const X = S.sx(Math.min(b[0], b[2])), Y = S.sy(Math.min(b[1], b[3])), w = Math.abs(b[2] - b[0]) * S.cam.z, h = Math.abs(b[3] - b[1]) * S.cam.z; x.fillStyle = 'rgba(56,214,174,.12)'; x.fillRect(X, Y, w, h); x.strokeStyle = '#38d6ae'; x.lineWidth = 1.6; x.strokeRect(X, Y, w, h); const n = this.n || [3, 3]; x.beginPath(); for (let i = 1; i < n[0]; i++) { x.moveTo(X + w / n[0] * i, Y); x.lineTo(X + w / n[0] * i, Y + h); } for (let i = 1; i < n[1]; i++) { x.moveTo(X, Y + h / n[1] * i); x.lineTo(X + w, Y + h / n[1] * i); } x.strokeStyle = 'rgba(56,214,174,.6)'; x.lineWidth = 1; x.stroke(); },
};
