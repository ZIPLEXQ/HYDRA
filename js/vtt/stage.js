/* Сцена на экране: камера, движение фишек, двери, кто что видит, подписи поверх карты.
   Кадр рисуется только по делу (kick), в покое стол не тратит силы. */
'use strict';
VT.stage = {
  el: null, gl: null, cv: null, cx: null, W: 1, H: 1, dpr: 1,
  cam: { x: 0, y: 0, z: 1 }, goal: null, last: 0, raf: 0, t0: performance.now(),
  rt: new Map(),            // фишка на экране: где сейчас, насколько видна, что анимируется
  swing: new Map(),         // двери в движении: id → { p, from, to, t }
  sight: null, eyes: null, polys: new Map(),
  lights: [], veils: [],    // что сейчас светит и что скрывает
  glow: new Map(), fade: [], tone: null,   // свет загорается и гаснет не сразу, небо меняет цвет плавно
  viewAs: 'gm',             // gm — всё, token — глазами выбранных фишек, party — глазами партии
  sel: new Set(), hover: null, targets: new Set(), pings: [], floats: [],
  dSight: true, dVis: true, dMan: true, dSeen: false, man: null,

  mount(box) {
    this.el = box; box.innerHTML = '<canvas id="vt-gl"></canvas><canvas id="vt-ov" tabindex="-1"></canvas>';
    this.gl = new VT.GL($('#vt-gl', box)); this.cv = $('#vt-ov', box); this.cx = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(box); this.resize();
    if (!this.gl.ok) toast('Видеокарта не поддерживает WebGL2: карта не отрисуется. Обновите браузер или драйвер');
  },
  unmount() { this.ro?.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.nap); this.nap = 0; clearTimeout(this.lt); this.lt = 0; this.F0 = null; this.dirty = true; this.gl?.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; this.el.innerHTML = ''; this.rt.clear(); this.polys.clear(); this.swing.clear(); this.glow.clear(); this.fade = []; this.tone = null; this.pings = []; this.floats = []; },
  resize() {
    const r = this.el.getBoundingClientRect(); this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = Math.min(VT.pref.potato ? 1 : 2, devicePixelRatio || 1);
    this.dirty = true; this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr); this.gl.size(this.W, this.H, this.dpr); if (this.fitted) this.fit(true); this.kick();
  },

  /* ---------- камера ---------- */
  sx(x) { return (x - this.cam.x) * this.cam.z + this.W / 2; }, sy(y) { return (y - this.cam.y) * this.cam.z + this.H / 2; },
  wx(x) { return (x - this.W / 2) / this.cam.z + this.cam.x; }, wy(y) { return (y - this.H / 2) / this.cam.z + this.cam.y; },
  limits(c) {
    const s = VT.s; if (!s) return c; c.z = clamp(c.z, Math.min(.12, this.fitZ() * .6), 6);
    const mx = this.W / c.z * .45, my = this.H / c.z * .45; c.x = clamp(c.x, -mx, s.w + mx); c.y = clamp(c.y, -my, s.h + my); return c;
  },
  // свободная от панелей часть экрана: по ней центруем карту и фишки
  free() { const z = VT.ui.z, small = this.W < 900, sub = (VT.host && ['fog', 'walls', 'lights', 'sounds', 'traps', 'terr', 'grid'].includes(VT.tools?.cur)) || (VT.tools?.cur === 'vfx' && !VT.tools.t.held); return { l: (sub && !small ? VT.tools.cur === 'vfx' ? 362 : VT.tools.cur === 'traps' ? 342 : 312 : 66) * z, r: (VT.pref.sideOpen && !small && VT.side?.cur ? 414 : 66) * z, t: (VT.turn?.here() ? 124 : 58) * z, b: Math.max(44, VT.aim?.ph || 0) * z }; },
  fitZ() { const s = VT.s, f = this.free(); return s ? Math.min((this.W - f.l - f.r - 16) / s.w, (this.H - f.t - f.b) / s.h) : 1; },
  // fitted: карта показана целиком и камеру с тех пор не трогали — тогда она сама подстраивается под панели и размер окна
  fit(now) { const s = VT.s; if (s) { this.look({ x: s.w / 2, y: s.h / 2, z: this.fitZ() }, now); this.fitted = true; } },
  look(c, now) { this.fitted = false; const f = this.free(), z = c.z ?? this.cam.z, g = this.limits({ x: c.x == null ? this.cam.x : c.x + (f.r - f.l) / 2 / z, y: c.y == null ? this.cam.y : c.y + (f.b - f.t) / 2 / z, z }); if (now || !VT.motion) { this.cam = g; this.goal = null; } else this.goal = g; this.kick(); },
  pan(dx, dy) { this.goal = null; this.fitted = false; this.limits(Object.assign(this.cam, { x: this.cam.x - dx / this.cam.z, y: this.cam.y - dy / this.cam.z })); this.kick(); },
  // масштаб к точке экрана
  zoom(k, px = this.W / 2, py = this.H / 2) {
    this.fitted = false; const g = this.goal || this.cam, z = clamp(g.z * k, Math.min(.12, this.fitZ() * .6), 6), wx = (px - this.W / 2) / g.z + g.x, wy = (py - this.H / 2) / g.z + g.y;
    const n = this.limits({ z, x: wx - (px - this.W / 2) / z, y: wy - (py - this.H / 2) / z }); if (VT.motion) { this.goal = n; this.goal.q = 1; } else this.cam = n; this.kick();
  },

  /* ---------- состояние фишек ---------- */
  tokens() { return VT.s ? Object.values(VT.s.tokens) : []; },
  pos(t) { return this.rt.get(t.id) || t; },
  size(t) { return Math.max(.4, t.n) * VT.s.grid.size; },
  // мир поменялся: что пересчитать
  changed(paths, opt = {}) {
    const pre = 'scenes/' + VT.sid; let vis = false; this.dirty = true;
    for (const p of paths) {
      if (!p.startsWith(pre)) { if (p.startsWith('cfg') || p === 'time') vis = true; continue; }
      const [, , kind, id] = p.split('/');
      if (!kind || kind === 'walls') { this.doorMoves(id, opt); this.dSight = true; vis = true; }
      if (kind === 'shapes' || !kind || kind === 'w' || kind === 'h') { this.dMan = true; vis = true; }
      if (kind === 'reset') { this.gl.seenClear(); this.dSeen = true; vis = true; }
      if (['lights', 'light', 'fog', 'grid', 'w', 'h', 'traps'].includes(kind) || !kind) vis = true; if (kind === 'traps' || kind === 'grid' || !kind) VT.traps.tv = null;
      if (kind === 'tokens') { vis = true; if (id) this.tokMoves(id, opt); else this.sync(true); }
      if (!kind) this.sync(true);
    }
    if (vis) this.dVis = true; this.kick();
  },
  sync(snap) { const T = VT.s?.tokens || {}; for (const id of this.rt.keys()) if (!T[id]) this.rt.delete(id); for (const t of Object.values(T)) { const r = this.rt.get(t.id); if (!r) this.rt.set(t.id, { x: t.x, y: t.y, a: 0, va: 0, lift: snap || !VT.motion ? 0 : 2.4, hurt: 0, sel: 0, rot: t.rot * Math.PI / 180 }); else if (snap && !r.path) { r.x = t.x; r.y = t.y; } } for (const id of this.sel) if (!T[id]) this.sel.delete(id); },
  tokMoves(id, opt) {
    const t = VT.s.tokens[id]; if (!t) { this.sync(); return; } let r = this.rt.get(id); if (!r) { this.sync(); return; }
    const path = opt.path?.[id]; if (r.warp) { if (opt.jump && !r.warp.go) return; r.warp = null; r.sc = 1; }
    if (Math.abs(r.x - t.x) + Math.abs(r.y - t.y) < .5 && !r.path) return;
    // уже идём туда же (игрок показал свой ход сразу, а это пришёл ответ ведущего)
    if (r.path && !opt.jump) { const e = r.path.pts[r.path.pts.length - 1]; if (Math.abs(e[0] - t.x) + Math.abs(e[1] - t.y) < .5) return; }
    if (opt.jump || !VT.motion) { r.x = t.x; r.y = t.y; r.path = null; return; }
    const pts = path && path.length > 1 ? path.map(p => [...p]) : [[r.x, r.y], [t.x, t.y]]; pts[0] = [r.x, r.y]; pts[pts.length - 1] = [t.x, t.y];
    let len = 0; const L = [0]; for (let i = 1; i < pts.length; i++) L.push(len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const cells = len / VT.s.grid.size; r.path = { pts, L, len, t: 0, dur: clamp(cells / 7.5, .18, 2.6) / (VT.pref.moveSpeed || 1) };
  },
  doorMoves(id, opt) {
    const W = VT.s?.walls || {}, one = w => { if (!VT.isDoor(w)) return; const was = this.seenDoors?.[w.id], now = w.st === 1 ? 1 : 0; (this.seenDoors ||= {})[w.id] = now; if (was == null || was === now || opt.jump) return; const s = this.swing.get(w.id); this.swing.set(w.id, { p: s ? s.p : was, from: s ? s.p : was, to: now, t: 0 }); if (!VT.motion) this.swing.delete(w.id); VT.emit('door', w); };
    if (id) { if (W[id]) one(W[id]); } else Object.values(W).forEach(one);
  },

  /* ---------- обзор ---------- */
  buildSight() {
    const s = VT.s; this.sight = new VT.Sight(Object.values(s.walls), [0, 0, s.w, s.h], this.swing); this.dSight = false; this.rev = (this.rev || 0) + 1;
    for (const S of this.polys.values()) this.gl.free(S); this.polys.clear(); this.dVis = true;
  },
  leaf(w, p) {   // створка: где стоит при открытии p (0…1)
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), a = Math.atan2(w.y2 - w.y1, w.x2 - w.x1), d = w.flip ? -1 : 1, q = p * Math.PI * .53 * d;
    if (w.how === 'slide' || w.k === 'secret' || w.k === 'gate') { const o = L * .92 * p; return [[w.x1 - Math.cos(a) * o * d, w.y1 - Math.sin(a) * o * d, a, L]]; }
    if (w.how === 'double') return [[w.x1, w.y1, a + q, L / 2], [w.x2, w.y2, a + Math.PI - q, L / 2]];
    return [[w.x1, w.y1, a + q, L]];
  },
  // more — добавочные отрезки, которые заслоняют только этот взгляд, sig — чем они отличаются от прошлых
  poly(key, x, y, r, more, sig = '') { const k = `${key}|${x.toFixed(1)}|${y.toFixed(1)}|${r | 0}|${sig}`; let S = this.polys.get(k); if (!S) { S = this.sight.poly(x, y, r, more); S.key = key; for (const [q, o] of this.polys) if (o.key === key) { this.gl.free(o); this.polys.delete(q); } this.polys.set(k, S); } return S; },
  eyeTokens() {
    const T = this.tokens();
    if (!VT.host) return T.filter(t => t.vis?.on && (VT.cfg('share') || VT.owns(t)));
    if (this.viewAs === 'party') return T.filter(t => t.vis?.on && !t.hid && (t.side === 'pc' || t.side === 'ally' && t.own?.length));
    if (this.viewAs === 'token') { const L = [...this.sel].map(id => VT.s.tokens[id]).filter(t => t?.vis?.on); return L.length ? L : null; }
    return null;
  },
  eyesOf(E) {
    // завеса заслоняет обычный взгляд: снаружи не видно, что в ней и за ней, изнутри не видно ничего
    const V = this.veils, within = (q, x, y) => Math.hypot(x - q.S.x, y - q.S.y) < q.R && VT.inPoly(q.S, x, y), rim = L => L.flatMap(q => q.rim), sig = L => L.map(q => q.key).join(';');
    return E.map(t => {
      const p = this.pos(t), h = this.size(t) / 2, v = t.vis, f = n => n ? VT.ftPx(n) + h : 0, out = V.filter(q => !within(q, p.x, p.y)), blinded = (t.cond || []).includes('Ослеплён'), lost = blinded || out.length < V.length, tr = blinded ? 0 : f(v.true), mist = V.filter(q => !q.dark);
      const e = { id: t.id, S: this.poly('e' + t.id, p.x, p.y, 0, rim(out), sig(out)), see: !lost, dark: lost ? 0 : f(Math.max(v.dark || 0, v.true || 0)), blind: f(v.blind), tremor: f(v.tremor), true: tr };
      if (V.length && e.blind) e.B = this.poly('b' + t.id, p.x, p.y, 0); if (V.length && tr && !mist.some(q => within(q, p.x, p.y))) e.T = this.poly('t' + t.id, p.x, p.y, 0, rim(mist), sig(mist)); return e;
    });
  },
  // кого сейчас видят герои; вид самого ведущего не меняется
  partySees() { if (this.dSight) this.buildSight(); const v = this.viewAs, was = this.eyes; this.viewAs = 'party'; const E = this.eyeTokens() || []; this.eyes = E.length ? this.eyesOf(E) : null; const L = this.tokens().filter(t => this.canSee(t)); this.viewAs = v; this.eyes = was; return L; },
  lit: () => VT.sky.lit(VT.s),
  calcVis() {
    const s = VT.s; if (this.dSight) this.buildSight();
    this.sight.extra = []; for (const [id, a] of this.swing) { const w = s.walls[id]; if (w && VT.WK[w.k].see) for (const [x, y, q, L] of this.leaf(w, a.p)) this.sight.extra.push([x, y, x + Math.cos(q) * L, y + Math.sin(q) * L]); }
    if (this.swing.size) { for (const S of this.polys.values()) this.gl.free(S); this.polys.clear(); }
    this.dVis = false; const E = this.eyeTokens();
    // источники света: стоящие на карте и те, что несут фишки
    const was = [...this.lights, ...this.veils], fresh = this.tone?.sid !== s.id; this.lights = []; this.veils = [];
    for (const { id, x, y, l } of VT.sky.list(s, t => this.pos(t))) {
      const b = VT.ftPx(l.b || 0), d = Math.max(b, VT.ftPx(l.d || 0)); if (d < 2) continue; const k = l.a ?? .55, c = VT.hex(l.c || (l.veil ? '#120a1c' : '#ffb46b')), q = { id, S: this.poly('l' + id, x, y, d), d, seed: parseInt(id, 36) % 97 || 1 };
      if (l.veil) { q.dark = l.veil === 'dark'; q.rgb = c; q.key = [x.toFixed(1), y.toFixed(1), d | 0].join(); q.rim = []; q.R = d - s.grid.size * .08; const n = 30, at = i => [x + Math.cos(i / n * Math.PI * 2) * q.R, y + Math.sin(i / n * Math.PI * 2) * q.R]; for (let i = 0; i < n; i++) { const [x1, y1] = at(i), [x2, y2] = at(i + 1); if (VT.inPoly(q.S, x + (x1 + x2 - 2 * x) * .49, y + (y1 + y2 - 2 * y) * .49)) q.rim.push([x1, y1, x2, y2]); } this.veils.push(q); }
      else { const g = (l.r || 0) * Math.PI / 180; Object.assign(q, { b, rgb: c.map(v => VT.lerp(1, v, k)), an: { torch: 1, pulse: 2, magic: 3, candle: 4, fault: 5, wave: 6 }[l.an] || 0, core: Math.min(s.grid.size * .34, d * .3), cn: l.w && l.w < 360 ? [Math.cos(g), Math.sin(g), Math.cos(l.w * Math.PI / 360), .05] : null }); this.lights.push(q); }
      if (fresh || !VT.motion) this.glow.set(id, 1); else if (!this.glow.has(id)) this.glow.set(id, 0);
    }
    // погасший дотлевает ещё мгновение
    const now = new Set([...this.lights, ...this.veils].map(q => q.id)); this.fade = this.fade.filter(q => !now.has(q.id)); if (fresh || !VT.motion) this.fade = []; else for (const q of was) if (!now.has(q.id) && !this.fade.some(z => z.id === q.id)) this.fade.push(q); for (const id of this.glow.keys()) if (!now.has(id) && !this.fade.some(q => q.id === id)) this.glow.delete(id);
    this.eyes = E && this.eyesOf(E);
    if (this.eyes && s.fog.mode === 'sight' && s.fog.seen) { this.gl.explore(this.F(true)); this.dSeen = true; this.keep?.(); }
    this.whoSeen();
  },
  // открыто ли место ручным туманом
  manAt(x, y) { const m = this.manD; if (!m) return [0, 0]; const i = (clamp(Math.floor(x / VT.s.w * m.width), 0, m.width - 1) + clamp(Math.floor(y / VT.s.h * m.height), 0, m.height - 1) * m.width) * 4; return [m.data[i], m.data[i + 1]]; },
  // видна ли фишка на этом экране
  canSee(t) {
    if (VT.host && this.viewAs === 'gm') return true;
    if (!VT.host && VT.owns(t)) return true; if (t.hid && this.viewAs !== 'token') return false;
    const s = VT.s, p = this.pos(t), m = s.fog.mode;
    if (m === 'manual') return this.manAt(p.x, p.y)[0] > 100;
    if (m === 'off') return true;
    if (!this.eyes) return true; if (this.eyes.some(e => e.id === t.id)) return true; if (this.manAt(p.x, p.y)[1] > 100) return false;
    const h = this.size(t) * .36, L = this.lit(), inv = (t.cond || []).includes('Невидим'), pts = [[p.x, p.y]]; for (let i = 0; i < 8; i++) pts.push([p.x + Math.cos(i * Math.PI / 4) * h, p.y + Math.sin(i * Math.PI / 4) * h]);
    for (const e of this.eyes) {
      const d = Math.hypot(p.x - e.S.x, p.y - e.S.y); if (e.tremor && d <= e.tremor && !t.el) return true;
      for (const q of pts) {
        const r = Math.hypot(q[0] - e.S.x, q[1] - e.S.y); if (e.blind && r <= e.blind && VT.inPoly(e.B || e.S, q[0], q[1])) return true; if (e.T && r <= e.true && VT.inPoly(e.T, q[0], q[1])) return true;
        if (!e.see || !VT.inPoly(e.S, q[0], q[1]) || (inv && !(e.true && r <= e.true))) continue;
        if (L > 0 || (e.dark && r <= e.dark) || this.shone(q[0], q[1])) return true;
      }
    }
    return false;
  },
  // освещена ли точка каким-нибудь источником
  shone(x, y) { return this.lights.some(l => VT.inPoly(l.S, x, y) && (!l.cn || Math.hypot(x - l.S.x, y - l.S.y) < l.core || ((x - l.S.x) * l.cn[0] + (y - l.S.y) * l.cn[1]) / (Math.hypot(x - l.S.x, y - l.S.y) || 1) >= l.cn[2])); },
  whoSeen() { let ch = false; const day = this.lit() > 0; for (const t of this.tokens()) { const r = this.rt.get(t.id); if (!r) continue; const v = this.canSee(t) ? 1 : 0; r.dv = !day && !this.shone(r.x, r.y); if (r.va !== v) { r.va = v; ch = true; } } if (ch) VT.emit('seen'); },
  // видна ли точка игроку (двери, метки)
  ptSeen(x, y) { if (!this.eyes || VT.s.fog.mode !== 'sight') return VT.s.fog.mode !== 'manual' || (VT.host && this.viewAs === 'gm') || this.manAt(x, y)[0] > 100; const L = this.lit(); return this.eyes.some(e => { const r = Math.hypot(x - e.S.x, y - e.S.y); return (r <= e.blind && VT.inPoly(e.B || e.S, x, y)) || (e.T && r <= e.true && VT.inPoly(e.T, x, y)) || (e.see && VT.inPoly(e.S, x, y) && (L > 0 || r <= e.dark || this.shone(x, y))); }); },
  // видна ли завеса тому, кто смотрит: сам внутри или видит её край
  veilSeen(q) { return !this.eyes || this.eyes.some(e => VT.inPoly(q.S, e.S.x, e.S.y) || q.rim.some(([x1, y1, x2, y2]) => VT.inPoly(e.S, q.S.x + ((x1 + x2) / 2 - q.S.x) * 1.02, q.S.y + ((y1 + y2) / 2 - q.S.y) * 1.02))); },

  /* ---------- ручной туман: фигуры по порядку, красный — открыто, зелёный — закрыто ---------- */
  drawMan() {
    const s = VT.s, k = Math.min(1, 1024 / Math.max(s.w, s.h)), cv = this.manC ||= document.createElement('canvas'), w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const x = cv.getContext('2d', { willReadFrequently: true }); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.setTransform(k, 0, 0, k, 0, 0);
    for (const f of Object.values(s.shapes).sort((a, b) => a.i - b.i)) { x.fillStyle = x.strokeStyle = f.op === 'show' ? '#ff0000' : '#00ff00'; this.shape(x, f); }
    this.manD = x.getImageData(0, 0, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    this.man = this.gl.canvas('man', cv, { mip: false }).t; this.dMan = false;
  },
  shape(x, f) {
    const p = f.p; x.beginPath();
    if (f.k === 'all') { x.fillRect(-1e5, -1e5, 2e5, 2e5); return; }
    if (f.k === 'rect') x.rect(p[0], p[1], p[2] - p[0], p[3] - p[1]);
    else if (f.k === 'circle') x.arc(p[0], p[1], p[2], 0, 7);
    else if (f.k === 'poly') { for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[0], p[1]); x.closePath(); }
    else if (f.k === 'brush') { x.lineCap = x.lineJoin = 'round'; x.lineWidth = f.r * 2; for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[0], p[1]); if (p.length === 2) x.lineTo(p[0] + .1, p[1]); x.stroke(); return; }
    x.fill();
  },

  /* ---------- кадр ---------- */
  kick() { this.calm = false; if (this.nap) { clearTimeout(this.nap); this.nap = 0; } this.raf ||= requestAnimationFrame(t => this.tick(t)); },
  // до следующего кадра ещё есть время: ждём таймером, чтобы браузер не готовил пустые кадры
  rest(ms) { if (ms < 9) { this.raf ||= requestAnimationFrame(t => this.tick(t)); return; } this.nap ||= setTimeout(() => { this.nap = 0; this.raf ||= requestAnimationFrame(t => this.tick(t)); }, ms - 7); },
  tick(t) {
    this.raf = 0; if (!VT.on || !this.gl) return; if (this.gl.ok && !this.gl.ready()) return this.kick(); const s = VT.s, dt = this.dt = Math.min(.05, (t - this.last) / 1000 || .016);
    // если на столе дрожит только огонь, хватит тридцати кадров в секунду
    const calm = this.calm, lim = Math.max(VT.pref.fps && VT.pref.fps < 60 ? 1000 / VT.pref.fps - 2 : 0, calm ? 31 : 0); if (lim && t - this.last < lim) { if (calm) this.rest(lim - (t - this.last)); else this.raf = requestAnimationFrame(q => this.tick(q)); return; } this.last = t;
    if (!s) { const g = this.gl.gl; if (g) { this.gl.bind(null); } this.cx.clearRect(0, 0, this.cv.width, this.cv.height); return; }
    // в покое ничего, кроме огня и меток, не меняется: кадр собираем из прошлого
    if (calm && this.F0 && !this.dVis && !this.dSight && !this.dMan) { const w = this.what; let more = false; if (w & 1) this.gl.frame(Object.assign(this.F0, { time: this.clock(), keep: !(w & 4) }, w & 4 ? { pits: VT.traps.sprites(this.clock()) } : {})); if (w & 2) more = this.overlay(t); return this.after(more); }
    let more = false;
    if (this.goal) { const c = this.cam, g = this.goal, k = 1 - Math.exp(-dt * (g.q ? 18 : 9)); c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; c.z *= (g.z / c.z) ** k; if (Math.abs(g.x - c.x) * c.z + Math.abs(g.y - c.y) * c.z < .3 && Math.abs(g.z / c.z - 1) < .001) { Object.assign(c, { x: g.x, y: g.y, z: g.z }); this.goal = null; VT.emit('cam'); } else more = true; }
    for (const [id, a] of this.swing) { a.t += dt / .55 * (VT.pref.moveSpeed || 1); a.p = VT.lerp(a.from, a.to, VT.ease(Math.min(1, a.t))); this.dVis = true; more = true; if (a.t >= 1) { this.swing.delete(id); this.dSight = true; } }
    const mask = this.eyes; for (const k of s.tokens ? Object.keys(s.tokens) : []) {
      const o = s.tokens[k], r = this.rt.get(k); if (!r) { this.sync(); more = true; continue; }
      if (r.path) { const p = r.path; p.t += dt / p.dur; const d = VT.ease(Math.min(1, p.t)) * p.len; let i = 1; while (i < p.L.length - 1 && p.L[i] < d) i++; const q = p.L[i] - p.L[i - 1] ? (d - p.L[i - 1]) / (p.L[i] - p.L[i - 1]) : 1; r.x = VT.lerp(p.pts[i - 1][0], p.pts[i][0], q); r.y = VT.lerp(p.pts[i - 1][1], p.pts[i][1], q); if (p.t >= 1) { r.path = null; r.x = o.x; r.y = o.y; VT.emit('arrived', o); } if (o.vis?.on || o.lum || mask) this.dVis = true; more = true; }
      if (r.warp) { const p = r.warp, k = (performance.now() - p.at) / p.ms; if (k >= .8) { r.warp = null; r.sc = 1; r.x = o.x; r.y = o.y; this.dVis = true; } else if (k < .44) { r.x = p.x; r.y = p.y; r.sc = 1 - VT.ease(clamp(k / .4, 0, 1)); } else { if (!p.go) { p.go = true; this.dVis = true; } r.x = o.x; r.y = o.y; r.sc = VT.easeOut(clamp((k - .46) / .32, 0, 1)); } more = true; }
      const lift = r.path ? 1 : r.drag ? 1 : 0; for (const [a, to, sp] of [['lift', lift, 9], ['a', r.va, 7], ['sel', this.sel.has(k) ? 1 : this.hover === k ? .45 : 0, 12]]) if (r[a] !== to) { r[a] = Math.abs(r[a] - to) < .01 || !VT.motion ? to : r[a] + (to - r[a]) * (1 - Math.exp(-dt * sp)); if (r[a] !== to) more = true; }
      const rot = (o.rot || 0) * Math.PI / 180; if (r.rot !== rot) { let d = rot - r.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rot = Math.abs(d) < .01 || !VT.motion ? rot : r.rot + d * (1 - Math.exp(-dt * 12)); if (r.rot !== rot) more = true; }
      if (r.hurt > 0) { r.hurt = Math.max(0, r.hurt - dt * 2.2); more = true; }
    }
    if (this.dMan) { this.drawMan(); this.dVis = true; } const vis = this.dVis || this.dSight || this.swing.size; if (vis) this.calcVis(); const lum = this.shine(dt); more = lum || more;
    const F = this.F0 = this.F(), c = this.cam, sig = [VT.sid, c.x, c.y, c.z, this.viewAs, VT.tools.cur, F.masks, F.mode, F.fogM].join(); F.keep = !vis && !lum && !this.dirty && sig === this.sig && this.STILL.has(VT.tools.cur) && !VT.traps.fl.length && !(VT.motion && VT.pref.flicker && VT.traps.spin()); this.sig = sig; this.dirty = false;
    this.gl.frame(F); this.after(this.overlay(t) || more);
  },
  STILL: new Set(['arrow', 'aim', 'ruler', 'vfx']),   // инструменты, которые не трогают ни карту, ни свет
  // один кадр попозже: когда пора убрать то, что стоит на месте
  later(ms) { const at = performance.now() + ms; if (this.lt && this.lat <= at) return; clearTimeout(this.lt); this.lat = at; this.lt = setTimeout(() => { this.lt = 0; if (VT.on) this.kick(); }, ms + 4); },
  after(more) { if (more) return this.kick(); this.what = this.live(); if (this.what) { this.calm = true; this.rest(32); } },
  clock() { return (performance.now() - this.t0) / 1000 % 3600; },
  // небо перетекает из цвета в цвет, огни разгораются и гаснут
  shine(dt) {
    const s = VT.s, q = VT.sky.of(s), to = [q.dark, this.lit(), ...q.li]; let more = false; if (this.tone?.sid !== s.id || !VT.motion) this.tone = { sid: s.id, v: to };
    else { const v = this.tone.v, k = 1 - Math.exp(-dt * 2); if (v.some((n, i) => Math.abs(n - to[i]) > .004)) { this.tone.v = v.map((n, i) => n + (to[i] - n) * k); more = true; } else this.tone.v = to; }
    for (const [id, v] of this.glow) { const end = this.fade.some(z => z.id === id) ? 0 : 1; if (v === end) continue; const n = end ? Math.min(1, v + dt * 2.6) : Math.max(0, v - dt * 3.2); this.glow.set(id, n); more = true; if (!end && !n) { const z = this.fade.find(z => z.id === id); this.gl.free(z.S); this.fade = this.fade.filter(y => y !== z); this.glow.delete(id); } } return more;
  },
  // что живое: 1 — огонь, магия, кольцо ходящего, 2 — метки поверх карты, 4 — поверхности и порталы
  live() {
    if (!VT.motion || document.hidden) return 0; const f = VT.pref.flicker, c = f && VT.turn.cur()?.tok, r = c && VT.w.combat?.on && this.rt.get(c), p = f && VT.traps.spin();
    return ((f && ((this.lights.some(l => l.an) && this.tone?.v[0] > .05) || this.veils.length)) || r?.a > .02 || p ? 1 : 0) | (VT.auras.live || (f && VT.aim.A && !VT.aim.A.ask) ? 2 : 0) | (p ? 4 : 0);
  },
  F(explore) {
    const s = VT.s, gl = this.gl, [dark, lit, ...sky] = this.tone?.v || [VT.sky.of(s).dark, this.lit(), ...VT.sky.of(s).li], eyes = this.eyes, view = VT.host && this.viewAs === 'gm' ? 0 : s.fog.mode === 'sight' ? 1 : 2, fogM = { off: 0, manual: 1, sight: 2 }[s.fog.mode] || 0;
    const F = { cam: this.cam, w: s.w, h: s.h, color: s.color, time: this.clock(), lights: this.lights, eyes: eyes || [], lit: this.lit(), dark, flick: VT.pref.flicker && VT.motion, soft: VT.pref.soft }; if (explore) return F;
    // разгораясь, огонь сначала вспыхивает чуть ярче
    const on = q => { const v = this.glow.get(q.id) ?? 1; return { ...q, p: v * (1 + .45 * Math.sin(Math.PI * v)) }; }; F.lit = lit; F.lights = [...this.lights, ...this.fade.filter(q => q.rgb && !q.rim)].map(on); F.veils = [...this.veils, ...this.fade.filter(q => q.rim)].filter(q => view === 0 || this.veilSeen(q)).map(q => ({ ...q, p: this.glow.get(q.id) ?? 1 }));
    const top = Math.max(...sky, .01), low = VT.lerp(1, .40, dark); F.sky = sky; F.floor = sky.map(v => low * VT.lerp(1, v / top, .75));
    F.map = s.img ? gl.img(s.img, Math.min(VT.pref.texMax, gl.maxTex)) : null; F.mx = s.ox; F.my = s.oy; const m = s.iw ? [s.iw * s.k, s.ih * s.k] : [s.w, s.h]; F.mw = m[0]; F.mh = m[1];
    F.grid = s.grid.on && s.grid.type !== 'none' && s.grid.a > 0 ? s.grid : null; F.tokens = this.drawTokens(); F.leaves = this.drawLeaves(); F.pits = VT.traps.sprites(F.time); F.acc = VT.hex(VT.look?.sel || '#ff9d3c');
    F.mode = view === 1 && !eyes ? 0 : view; F.fogM = fogM; F.seen = s.fog.seen; F.man = this.man; F.fogC = VT.hex(VT.look?.fog || '#0b0a0d'); F.gmDim = .55; F.masks = dark > .02 || sky.some(v => Math.abs(v - 1) > .01) || F.mode === 1 || fogM === 1 || F.veils.length > 0; F.half = VT.pref.soft ? 2 : 3;
    return F;
  },
  ringOf(t) { return t.ring || VT.SIDES[t.side]?.[1] || '#c8b48a'; },
  isDead(t) { return VT.cfg('dead') && (t.dead || (t.hp && t.hp.max > 0 && t.hp.cur <= 0)); },
  drawTokens() {
    const out = [], turn = VT.turn.cur()?.tok, keep = new Set([VT.s.img]); VT.auras.more = false;
    for (const t of this.tokens()) {
      const r = this.rt.get(t.id); if (!r || r.a <= .003) continue; const sc = r.warp ? r.sc ?? 1 : 1, d = Math.max(.5, this.size(t) * sc), dead = this.isDead(t), tx = this.gl.img(t.img || VT.letter(t), 512); keep.add(t.img);
      out.push(VT.auras.body(t, r, { t, x: r.x, y: r.y, d, tex: tx?.t, ring: VT.hex(dead ? '#5b5650' : this.ringOf(t)), a: r.a * Math.min(1, sc * 1.6) * (t.hid ? .5 : 1) * (dead ? .82 : 1), gray: dead ? 1 : 0, lift: r.lift, sel: r.sel, turn: turn === t.id ? 1 : 0, hurt: r.hurt, free: t.shape === 'free', rot: r.rot + (1 - sc) * 3, dv: r.dv, k: (dead ? 0 : 1e6) + (t.z || 0) * 1e3 - d + (r.drag ? 1e8 : 0) }));
    }
    for (const g of VT.tools.ghosts) { const o = out.find(q => q.t.id === g.id); if (o) out.push({ ...o, x: g.x, y: g.y, a: .72, lift: 1, sel: 0, turn: 0, k: 2e9 }); }
    if (Math.random() < .01) this.gl.trim(keep); return out.sort((a, b) => a.k - b.k);
  },
  drawLeaves() {
    const s = VT.s, look = VT.cfg('leaf'), out = [], th = s.grid.size * .17;
    for (const w of Object.values(s.walls)) {
      if (!VT.isDoor(w) || (w.k === 'secret' && w.st !== 1 && !this.swing.has(w.id))) continue; const L = w.leaf || (w.k === 'gate' ? 'bars' : w.k === 'secret' ? 'stone' : look); if (L === 'none') continue;
      const p = this.swing.has(w.id) ? this.swing.get(w.id).p : w.st === 1 ? 1 : 0, sl = w.how === 'slide' || w.k !== 'door';
      for (const [x, y, q, len] of this.leaf(w, p)) out.push({ t: this.leafTex(L), x, y, rot: q, len, th, a: sl ? 1 - p * .75 : 1 });
    }
    return out;
  },
  leafTex(k) {
    const key = 'leaf:' + k, r = this.gl.tex.get(key); if (r?.t) return r.t; const cv = document.createElement('canvas'), W = cv.width = 256, H = cv.height = 44, x = cv.getContext('2d'); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    if (k === 'bars') { x.fillStyle = '#2b2c31'; x.fillRect(0, 14, W, 5); x.fillRect(0, 26, W, 5); for (let i = 8; i < W; i += 24) { const g = x.createRadialGradient(i + 4, 18, 1, i + 6, 22, 11); g.addColorStop(0, '#a4a8b3'); g.addColorStop(1, '#2d2f36'); x.fillStyle = g; x.beginPath(); x.arc(i + 6, 22, 9, 0, 7); x.fill(); } }
    else {
      const [a, b] = k === 'iron' ? ['#5c616c', '#33363e'] : k === 'stone' ? ['#7d766a', '#4b463e'] : ['#8a5a32', '#4d2f18']; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(.5, VT.rgba(a, .92)); g.addColorStop(1, b); x.fillStyle = b; x.fillRect(0, 0, W, H); x.fillStyle = g; x.fillRect(0, 0, W, H);
      if (k === 'wood') { for (let y = 0; y < H; y += 11) { x.fillStyle = 'rgba(30,15,5,.55)'; x.fillRect(0, y, W, 1.5); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '25,12,4' : '190,130,80'},${.05 + rnd() * .13})`; x.fillRect(rnd() * W, y + 1 + rnd() * 9, 14 + rnd() * 60, 1); } } }
      else for (let i = 0; i < 220; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .10})`; x.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 9, 1 + rnd() * 2); }
      if (k !== 'stone') for (const i of [26, W - 48]) { x.fillStyle = '#24252a'; x.fillRect(i, 0, 20, H); x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(i, 0, 20, 2); for (const y of [9, 22, 35]) { x.fillStyle = '#8c909b'; x.beginPath(); x.arc(i + 10, y, 3, 0, 7); x.fill(); } }
      x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, W - 3, H - 3); x.fillStyle = 'rgba(255,235,200,.16)'; x.fillRect(3, 3, W - 6, 2);
    }
    return this.gl.canvas(key, cv).t;
  },

  /* ---------- пинг и всплывающие числа ---------- */
  ping(p) { this.pings.push({ ...p, t: performance.now() }); if (p.focus) this.look({ x: p.x, y: p.y, z: Math.max(this.cam.z, .6) }); this.kick(); },
  float(id, text, color) { this.floats.push({ id, text, color, t: performance.now() }); const r = this.rt.get(id); if (r && VT.motion && /^[−-]/.test(text)) r.hurt = 1; this.kick(); },
};
// буквы вместо картинки
VT.letter = t => 't:' + (String(t.name || '?').trim().replace(/[:]/g, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?') + ':' + (VT.stage.ringOf(t));

/* ---------- слова вместо хитов: игроки видят, насколько плохо дело, но не число ---------- */
VT.HPW = [[1, 'Здоров', '#6fdc9a'], [.75, 'Легко ранен', '#bfdc6c'], [.5, 'Ранен', '#f3c04c'], [.25, 'Тяжело ранен', '#f2924a'], [.1, 'Еле держится', '#f0645a'], [0, 'При смерти', '#ff3f55']];   // шесть стадий: доля хитов больше первого числа
VT.hpWord = p => p >= 1 ? 'Здоров' : VT.HPW.slice(1).find(q => p > q[0])?.[1] || 'Повержен';
// ведущий смотрит глазами игроков: чужие хиты и имена показываем так, как их видят они
VT.asPl = t => { const S = VT.stage; return VT.host && S.viewAs !== 'gm' && !(S.viewAs === 'token' && S.sel.has(t.id)); };
VT.hpView = t => {
  if (t.hpw != null) return { word: t.hpw };                 // игроку прислали только слово
  if (t.hpp != null) return { p: t.hpp };                    // или долю для полоски
  const h = t.hp; if (!h || !h.max) return null; const p = clamp(h.cur / h.max, 0, 1), m = VT.asPl(t) && VT.cfg(t.side === 'pc' ? 'hpPc' : t.side === 'ally' ? 'hpAlly' : 'hpFoe');
  if (m === 'none') return null; if (m === 'words') return { word: VT.hpWord(p) }; if (m && t.side !== 'pc') return { p: Math.ceil(p * 20) / 20 };   // то же, что net.js tok шлёт игроку
  return { p, tmp: clamp((h.tmp || 0) / h.max, 0, 1), cur: h.cur, max: h.max, t: h.tmp || 0, word: VT.hpWord(p) };
};
