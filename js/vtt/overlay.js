/* Подписи и значки поверх карты (обычный холст): имена, полоски хитов, состояния, двери, пути, пинги. */
'use strict';
// значок SVG → контур для холста
VT.path = n => (VT._pt ||= new Map()).get(n) || (() => {
  const P = new Path2D(), src = VT.I[n] || (typeof TI !== 'undefined' && TI[n]) || '', at = (s, k) => +(new RegExp(` ${k}="([-\\d.]+)"`).exec(s)?.[1] || 0);
  for (const m of src.matchAll(/<(path|circle|rect)([^>]*)>/g)) {
    if (m[1] === 'path') P.addPath(new Path2D(/ d="([^"]+)"/.exec(m[2])[1]));
    else if (m[1] === 'circle') { const q = new Path2D(); q.arc(at(m[2], 'cx'), at(m[2], 'cy'), at(m[2], 'r'), 0, 7); P.addPath(q); }
    else { const q = new Path2D(); q.roundRect(at(m[2], 'x'), at(m[2], 'y'), at(m[2], 'width'), at(m[2], 'height'), at(m[2], 'rx')); P.addPath(q); }
  }
  VT._pt.set(n, P); return P;
})();
// состояния: значок и цвет
VT.CI = {
  'Ослеплён': ['hide', '#b9b2a4'], 'Очарован': ['heart', '#ff7fae'], 'Оглох': ['mute', '#b9b2a4'], 'Испуган': ['ghost', '#c9a6ff'], 'Схвачен': ['hand', '#e8b36a'], 'Недееспособен': ['ban', '#ff8a7a'], 'Невидим': ['ghosteye', '#8fd8ff'],
  'Парализован': ['boltc', '#ffe07a'], 'Окаменел': ['mountain', '#b8b0a0'], 'Отравлен': ['flask', '#9fe06a'], 'Сбит с ног': ['prone', '#e8b36a'], 'Опутан': ['web', '#d8d2c4'], 'Ошеломлён': ['star', '#ffe07a'], 'Без сознания': ['sleep', '#8fa8ff'],
};
Object.assign(VT.I, {
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500z"/><circle cx="10" cy="11" r=".8"/><circle cx="14" cy="11" r=".8"/>',
  hand: '<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 10V4.800a1.500 1.500 0 0 1 3 0V10M13 10.500V6a1.500 1.500 0 0 1 3 0v6M16 9.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-2-3.500c-.8-1.600 1.200-2.600 2.200-1.300L7 13.500"/>',
  ban: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>', ghosteye: '<path d="M2 12s3.600-6 10-6 10 6 10 6-3.600 6-10 6S2 12 2 12z" stroke-dasharray="3 2.500"/><circle cx="12" cy="12" r="2.500"/>',
  mountain: '<path d="M2.500 20l7-12 4 6 2.500-3.500 5.500 9.500z"/>', flask: '<path d="M9 3h6M10 3v5l-5 9.500A2 2 0 0 0 6.800 20h10.400a2 2 0 0 0 1.800-2.500L14 8V3M7.500 14h9"/>',
  prone: '<circle cx="5" cy="15" r="2"/><path d="M8.500 16.500H20M11 16.500l3-4 4 1M3 20.500h18"/>', web: '<path d="M12 3v18M3.500 7.500l17 9M20.500 7.500l-17 9M12 7l4 2.500v5L12 17l-4-2.500v-5z"/>',
  star: '<path d="M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z"/>', sleep: '<path d="M4 6h7l-7 8h7M14 11h6l-6 7h6"/>', skull: '<path d="M12 3a7 7 0 0 0-7 7c0 2.400 1.200 4.100 3 5.100V18h8v-2.900c1.800-1 3-2.700 3-5.100a7 7 0 0 0-7-7z"/><circle cx="9.300" cy="10.500" r="1.400"/><circle cx="14.700" cy="10.500" r="1.400"/><path d="M10 18v3M14 18v3"/>',
});
VT.FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';

Object.assign(VT.stage, {
  icon(x, n, px, py, s, col, lw = 1.7) { x.save(); x.translate(px - s / 2, py - s / 2); x.scale(s / 24, s / 24); x.strokeStyle = col; x.lineWidth = lw; x.lineCap = x.lineJoin = 'round'; x.stroke(VT.path(n)); x.restore(); },
  text(x, s, px, py, { size = 12, w = 600, col = '#f4efe4', al = 'center', out = 3.2, base = 'middle' } = {}) { x.font = `${w} ${size}px ${VT.FONT}`; x.textAlign = al; x.textBaseline = base; if (out) { x.lineJoin = 'round'; x.lineWidth = out; x.strokeStyle = 'rgba(8,6,5,.82)'; x.strokeText(s, px, py); } x.fillStyle = col; x.fillText(s, px, py); },
  // табличка с текстом: длина пути, подпись пинга
  plate(x, px, py, txt, { icon = '', col = VT.look.orn, size = 13, sub = '', bg = 'rgba(18,14,11,.93)' } = {}) {
    x.font = `700 ${size}px ${VT.FONT}`; const tw = x.measureText(txt).width; x.font = `600 ${size - 2}px ${VT.FONT}`; const sw = sub ? x.measureText(sub).width + 7 : 0, iw = icon ? size + 7 : 0, w = tw + sw + iw + 18, h = size + 12, X = Math.round(clamp(px - w / 2, 4, this.W - w - 4)), Y = Math.round(clamp(py - h / 2, 4, this.H - h - 4));
    x.fillStyle = bg; x.beginPath(); x.roundRect(X, Y, w, h, 7); x.fill(); x.strokeStyle = col; x.lineWidth = 1.2; x.stroke(); if (icon) this.icon(x, icon, X + 9 + size / 2, Y + h / 2, size + 2, col, 2);
    this.text(x, txt, X + 9 + iw, Y + h / 2 + .5, { size, w: 700, al: 'left', out: 0 }); if (sub) this.text(x, sub, X + 9 + iw + tw + 7, Y + h / 2 + .5, { size: size - 2, al: 'left', out: 0, col: 'rgba(244,239,228,.66)' });
    return h;
  },
  cellPath(x, c, k = 1) { const P = VT.grid().poly(c[0], c[1]), [mx, my] = VT.grid().center(c[0], c[1]); x.beginPath(); P.forEach((p, i) => { const X = this.sx(mx + (p[0] - mx) * k), Y = this.sy(my + (p[1] - my) * k); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); },

  overlay(now) {
    const x = this.cx, s = VT.s, z = this.cam.z, D = this.dpr, L = VT.look; let more = false; x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, this.W, this.H); if (!s) return false;
    const X0 = Math.round(this.sx(0)), Y0 = Math.round(this.sy(0)), X1 = Math.round(this.sx(s.w)), Y1 = Math.round(this.sy(s.h));
    x.strokeStyle = VT.rgba(L.orn, .5); x.lineWidth = 1; x.strokeRect(X0 - .5, Y0 - .5, X1 - X0 + 1, Y1 - Y0 + 1);
    this.drawTerr(x); const T = VT.tools?.list[VT.tools.cur]; T?.under?.(x); for (const [id, r] of this.rulers) { if (now - r.t > 6000) this.rulers.delete(id); else { this.drawPath(x, r.pts, r); this.later(6000 - (now - r.t)); } }
    if (VT.tools?.plan) this.drawPath(x, VT.tools.plan.pts, VT.tools.plan);
    this.drawStart(x); VT.auras.live = false; VT.traps.draw(x); more = VT.traps.anim(x, now) || more; this.drawDoors(x); this.drawLabels(x); more = VT.vfx.anim(x, now) || more; if (this.drop) this.drawDrop(x); T?.over?.(x); more = this.drawFx(x, now) || more; const hm = this.hpMove || VT.auras.more; this.hpMove = false; if (this.jolt.size) { if (VT.motion) more = true; else this.later(430); } return more || hm;
  },
  rulers: new Map(),

  /* ---------- труднопроходимая местность ---------- */
  drawTerr(x) {
    const s = VT.s, gm = VT.host && this.viewAs === 'gm'; let ks = Object.keys(s.terr || {}); if (!ks.length || !VT.grid() || VT.grid().t === 'none') return; if (!gm && s.fog.mode !== 'off') ks = ks.filter(k => { const c = VT.grid().center(...k.split(',').map(Number)); return this.ptSeen(c[0], c[1]); }); if (!ks.length) return; const sz = s.grid.size * this.cam.z; if (sz < 7) return;
    x.save(); x.beginPath(); for (const k of ks) { const [i, j] = k.split(',').map(Number), P = VT.grid().poly(i, j); P.forEach((p, n) => { const X = this.sx(p[0]), Y = this.sy(p[1]); n ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); }
    x.fillStyle = 'rgba(120,80,30,.10)'; x.fill(); x.clip(); x.strokeStyle = `rgba(226,178,104,${VT.tools?.cur === 'terr' ? .5 : .24})`; x.lineWidth = 1.2; const st = Math.max(8, sz / 5), a = -((this.cam.x * this.cam.z) % st); x.beginPath(); for (let i = a - this.H; i < this.W + st; i += st) { x.moveTo(i, this.H); x.lineTo(i + this.H, 0); } x.stroke(); x.restore();
  },
  /* ---------- путь: клетки зелёные в пределах скорости, жёлтые — рывок, дальше красные ---------- */
  pathCol(ft, sp, ext = sp) { return !sp ? '#7fd6ff' : ft <= sp + .01 ? '#58d68d' : ft <= sp + ext + .01 ? '#f3c74c' : '#ef5b52'; },
  drawPath(x, pts, o) {
    const m = o.m || VT.grid().measure(pts, o.n || 1, VT.terr), sp = o.speed || 0, ext = o.ext ?? sp, was = o.used || 0, seen = new Set(); if (pts.length < 2) return;
    if (m.cells.length > 1) for (let i = 1; i < m.cells.length; i++) { const { c, ft } = m.cells[i], col = o.bad ? '#ef5b52' : sp ? this.pathCol(ft + was, sp, ext) : o.col || '#7fd6ff'; for (const f of VT.grid().foot(c, o.n || 1)) { const k = f.join(); if (seen.has(k)) continue; seen.add(k); this.cellPath(x, f, .94); x.fillStyle = VT.rgba(col, .25); x.fill(); x.strokeStyle = VT.rgba(col, .55); x.lineWidth = 1; x.stroke(); } }
    const tot = m.ft + was, end = o.bad ? '#ef5b52' : sp ? this.pathCol(tot, sp, ext) : o.col || '#7fd6ff';
    x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => { const X = this.sx(p[0]), Y = this.sy(p[1]); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.strokeStyle = 'rgba(8,6,5,.75)'; x.lineWidth = 6; x.stroke(); x.strokeStyle = end; x.lineWidth = 3; x.stroke();
    pts.forEach((p, i) => { x.beginPath(); x.arc(this.sx(p[0]), this.sy(p[1]), i && i < pts.length - 1 ? 5 : 4, 0, 7); x.fillStyle = '#14100d'; x.fill(); x.strokeStyle = end; x.lineWidth = 2.4; x.stroke(); });
    let a = 0; const lift = Math.max(26, (o.n || 1) * VT.s.grid.size * this.cam.z * .5 + 20);
    pts.forEach((p, i) => { if (!i) return; a += m.segs[i - 1] || 0; const last = i === pts.length - 1, left = sp ? sp - tot : null; this.plate(x, this.sx(p[0]), this.sy(p[1]) - (last ? lift : 20), VT.fmtFt(a + (last ? was : 0)) + ' ' + VT.s.grid.units, last ? { icon: o.tok ? 'boot' : 'ruler', col: end, size: 14, sub: o.bad ? 'стена' : left != null ? (left >= 0 ? 'останется ' + VT.fmtFt(left) : left >= -ext - .01 ? 'рывок' : 'дальше рывка') : o.name || '' } : { col: end, size: 11 }); });
  },
  // длинное имя не налезает на соседей: лишнее прячем, целиком видно под курсором
  _cut: new Map(),
  cut(x, s, sz, max) { const k = s + '|' + sz.toFixed(1) + '|' + Math.round(max); let r = this._cut.get(k); if (r) return r; x.font = `600 ${sz}px ${VT.FONT}`; let q = s, w = x.measureText(q).width; while (w > max && q.length > 2) { q = q.slice(0, -1).trimEnd(); w = x.measureText(q + '…').width; } r = [q === s ? s : q + '…', w]; if (this._cut.size > 600) this._cut.clear(); this._cut.set(k, r); return r; },
  // место сбора партии видит только ведущий
  drawStart(x) { const p = VT.s.start; if (!p || !VT.host || this.viewAs !== 'gm') return; const X = this.sx(p.x), Y = this.sy(p.y), r = clamp(VT.s.grid.size * this.cam.z * .36, 9, 30), c = VT.look.acc; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fillStyle = 'rgba(14,11,9,.62)'; x.fill(); x.strokeStyle = VT.rgba(c, .8); x.lineWidth = 1.6; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]); this.icon(x, 'heroes', X, Y, r * 1.15, c, 1.8); },
  // куда встанет то, что тащат из списка
  drop: null,
  drawDrop(x) { const d = this.drop, G = VT.grid(), c = VT.look.sel, t = 'rgba(255,157,60,.20)'; if (G.t !== 'none') for (const f of G.foot(G.cell(d.x, d.y), d.n)) { this.cellPath(x, f, .96); x.fillStyle = t; x.fill(); x.strokeStyle = c; x.lineWidth = 2; x.stroke(); } else { x.beginPath(); x.arc(this.sx(d.x), this.sy(d.y), G.s * d.n * this.cam.z * .5, 0, 7); x.fillStyle = t; x.fill(); x.strokeStyle = c; x.lineWidth = 2; x.stroke(); } if (d.pic) { const r = G.s * d.n * this.cam.z * .46, X = this.sx(d.x), Y = this.sy(d.y); x.save(); x.globalAlpha = .85; x.beginPath(); x.arc(X, Y, r, 0, 7); x.clip(); const w = d.pic.naturalWidth || 1, h = d.pic.naturalHeight || 1, m = Math.min(w, h); x.drawImage(d.pic, (w - m) / 2, (h - m) / 2, m, m, X - r, Y - r, r * 2, r * 2); x.restore(); } if (d.name) this.plate(x, this.sx(d.x), this.sy(d.y) - G.s * d.n * this.cam.z * .5 - 18, d.name, { col: c, size: 12 }); },
  /* ---------- двери ---------- */
  doorAt(px, py) { const q = this.doorSize(); if (!q) return null; for (const w of Object.values(VT.s.walls)) if (VT.isDoor(w) && this.doorShown(w)) { const [X, Y] = this.doorPos(w), b = this.doorTag(w); if ((Math.abs(px - X) < q / 2 + 3 && Math.abs(py - Y) < q / 2 + 3) || (b && Math.abs(px - b[0]) < b[2] / 2 + 3 && Math.abs(py - b[1]) < 15)) return w; } return null; },
  doorSize() { const q = VT.s.grid.size * this.cam.z * .44; return q < 9 ? VT.host && this.viewAs === 'gm' ? 0 : 16 : clamp(q, 16, 28); },
  // свой герой стоит у двери. Ведущий в чужом обзоре видит то же, что игрок
  doorNear(w) { return (VT.host ? this.viewAs === 'gm' ? [] : this.eyeTokens() || [] : VT.myToks()).some(t => VT.nearDoor(VT.s, w, t)); },
  // подпись «Открыть» сбоку от створки, чтобы не лечь на фишку перед дверью: [x, y, ширина, слово]
  doorTag(w) { if ((VT.host && this.viewAs === 'gm') || VT.cfg('doors') === 'gm' || !this.doorNear(w)) return null; const [X, Y] = this.doorPos(w), up = Math.abs(w.y2 - w.y1) > Math.abs(w.x2 - w.x1), h = Math.max(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 2 * this.cam.z, this.doorSize() / 2), t = w.st === 1 ? 'Закрыть' : 'Открыть', W = 74; return up ? [X, Y - h - 15, W, t] : [X + h + W / 2 + 4, Y, W, t]; },
  doorPos(w) { return [this.sx((w.x1 + w.x2) / 2), this.sy((w.y1 + w.y2) / 2)]; },
  doorShown(w) {
    if (VT.host && this.viewAs === 'gm') return true; if (w.k === 'secret' && w.st !== 1) return false; const c = VT.cfg('doors'); if (c === 'gm') return false; if (this.doorNear(w)) return true; if (c === 'near') return false;   // вплотную дверь находят и в темноте, издали кнопка не нужна
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, nx = -(w.y2 - w.y1) / l * 9, ny = (w.x2 - w.x1) / l * 9; return this.ptSeen(mx + nx, my + ny) || this.ptSeen(mx - nx, my - ny);
  },
  jolt: new Map(),   // запертую дверь подёргали: ид → когда
  drawDoors(x) {
    const q = this.doorSize(); if (!q || VT.tools?.cur === 'walls') return;
    for (const w of Object.values(VT.s.walls)) {
      if (!VT.isDoor(w) || !this.doorShown(w)) continue; const [X, Y] = this.doorPos(w); if (X < -30 || Y < -30 || X > this.W + 30 || Y > this.H + 30) continue; const hot = this.hotDoor === w.id, S = hot ? q * 1.18 : q;
      const J = this.jolt.get(w.id), jk = J == null ? 1 : (performance.now() - J) / 420, no = jk < 1; if (J != null && !no) this.jolt.delete(w.id);
      const st = (w.st === 2 && VT.host) || no ? 'doorlock' : w.st === 1 ? 'dooropen' : w.k === 'secret' ? 'secret' : 'door', col = (w.st === 2 && VT.host) || no ? '#ff8078' : w.st === 1 ? '#8ce0b0' : w.k === 'secret' ? '#ff9cc6' : '#f3dfb6';
      x.save(); if (no && VT.motion) x.translate(Math.sin(jk * 26) * (1 - jk) * 5, 0); x.fillStyle = hot ? 'rgba(30,24,18,.95)' : 'rgba(16,12,10,.80)'; x.beginPath(); x.roundRect(X - S / 2, Y - S / 2, S, S, S * .26); x.fill(); x.strokeStyle = VT.rgba(col, hot ? .95 : .5); x.lineWidth = 1.2; x.stroke(); this.icon(x, st, X, Y, S * .72, col, 1.9); const b = this.doorTag(w); if (b) { x.fillStyle = hot ? 'rgba(44,34,22,.97)' : 'rgba(18,14,11,.93)'; x.beginPath(); x.roundRect(b[0] - b[2] / 2, b[1] - 12, b[2], 24, 6); x.fill(); x.strokeStyle = VT.rgba(col, hot ? 1 : .65); x.stroke(); this.text(x, b[3], b[0], b[1] + .5, { size: 13, w: 700, col, out: 0 }); } x.restore();
    }
  },
  /* ---------- имена, хиты, состояния ---------- */
  // имя ищет свободное место: под фишкой, короче, над фишкой; если тесно — видно только под курсором
  // полоска хитов: урон оставляет светлый след и он догоняет, лечение растёт плавно
  hpRun(r, p) {
    if (r.hv == null || !VT.motion) { r.hv = r.hq = p; return [p, p]; } const dt = this.dt || .016;
    if (p < r.hv) { r.hv = p; r.hw = .28; } else if (p > r.hv) r.hv = p - r.hv < .004 ? p : r.hv + (p - r.hv) * (1 - Math.exp(-dt * 7));
    if (r.hq < r.hv) r.hq = r.hv; else if (r.hq > r.hv) { if (r.hw > 0) r.hw -= dt; else r.hq = Math.max(r.hv, r.hq - dt * .9); }
    if (r.hv !== p || r.hq !== r.hv) this.hpMove = true; return [r.hv, r.hq];
  },
  drawLabels(x) {
    const z = this.cam.z, P = VT.pref, on = t => this.hover === t.id || this.sel.has(t.id), one = t => this.hover === t.id || (this.sel.size === 1 && this.sel.has(t.id)), L0 = this.tokens(), put = [], body = [], anon = t => VT.asPl(t) ? VT.fight.anon(t) : t.anon;
    for (const t of L0) { const r = this.rt.get(t.id); if (r && r.a >= .04 && !r.warp) body.push([t.id, this.sx(r.x), this.sy(r.y), this.size(t) * z * .4]); }
    const free = (id, X, w, y, h) => { const a = X - w / 2 - 2, c = X + w / 2 + 2, e = y + h; return !put.some(q => a < q[2] && c > q[0] && y < q[3] && e > q[1]) && !body.some(q => q[0] !== id && a < q[1] + q[3] && c > q[1] - q[3] && y < q[2] + q[3] && e > q[2] - q[3]); };
    // полное имя выбранной фишки занимает место первым: соседи подписываются мимо него
    for (const t of L0.filter(one)) { const r = this.rt.get(t.id); if (!r || r.warp || r.a < .04) continue; const d = this.size(t) * z, X = this.sx(r.x), Y = this.sy(r.y), hp = this.isDead(t) ? null : VT.hpView(t), bar = hp && hp.p != null && P.bars !== 'none', sz = clamp(d * .15, 11, 15), nw = t.name && !anon(t) && P.names !== 'none' ? this.cut(x, t.name, sz, 1e4)[1] : 0, w = Math.max(nw / 2 + 8, bar && hp.cur != null ? 30 : 0), y = Y + d / 2; if (w) put.push([X - w, y, X + w, y + 5 + (bar ? 12 + (hp.cur != null && d > 40 ? 14 : 0) : 0) + (nw ? sz + 6 : 0) + (hp?.word && hp.p == null ? 32 : 0)]); }
    for (const t of [...L0.filter(t => !on(t)), ...L0.filter(on)]) {   // выбранные и под курсором — поверх остальных
      const r = this.rt.get(t.id); if (!r || r.warp || r.a < .04) continue; const d = this.size(t) * z, X = this.sx(r.x), Y = this.sy(r.y) - r.lift * d * .05; if (X < -d - 80 || Y < -d - 60 || X > this.W + d + 80 || Y > this.H + d + 60) continue;
      const act = on(t), dead = this.isDead(t); x.globalAlpha = Math.min(1, r.a) * (t.hid ? .75 : 1); VT.auras.draw(x, t, r, X, Y, d, performance.now()); let y = Y + d / 2 + 5;
      if (dead && d > 18) this.icon(x, 'skull', X, Y, clamp(d * .5, 14, 60), 'rgba(238,230,214,.85)', 1.5);
      const big = d >= 24 || act, hp = VT.hpView(t);
      if (hp && !dead && big && P.bars !== 'none' && (P.bars === 'always' || act) && hp.p != null) {
        const w = clamp(d * .88, 26, 150), h = clamp(d * .085, 4, 8), X0 = X - w / 2, c = hp.p > .5 ? ['#2f9e5b', '#57d68b'] : hp.p > .25 ? ['#b5821f', '#f3c04c'] : ['#a3261f', '#f0645a'];
        x.fillStyle = 'rgba(8,6,5,.86)'; x.beginPath(); x.roundRect(X0 - 1.5, y - 1.5, w + 3, h + 3, h); x.fill(); const [now, was] = this.hpRun(r, hp.p); if (was > now) { x.fillStyle = 'rgba(255,236,206,.9)'; x.beginPath(); x.roundRect(X0, y, Math.max(h, w * was), h, h / 2); x.fill(); } if (hp.p > 0) { const g = x.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c[1]); g.addColorStop(1, c[0]); x.fillStyle = g; x.beginPath(); x.roundRect(X0, y, Math.max(h, w * now), h, h / 2); x.fill(); }
        if (hp.tmp) { x.fillStyle = '#6aa8ff'; x.beginPath(); x.roundRect(X0, y - 3.5, w * hp.tmp, 2.4, 1.2); x.fill(); } y += h + 4;
        if (act && hp.cur != null && d > 40) { this.text(x, `${hp.cur}${hp.t ? '+' + hp.t : ''}/${hp.max}`, X, y + 6, { size: 11, w: 700 }); y += 14; }
      }
      if (big && P.names !== 'none' && (P.names === 'always' || act) && t.name && !anon(t)) { const sz = clamp(d * .15, 11, 15), act = one(t); let [nm, nw] = this.cut(x, t.name, sz, act ? 1e4 : Math.max(58, d * 1.32)), dn = 0;
        if (!act) { const up = Y - d / 2 - sz - (t.el ? 18 : 5) - y, S = this.cut(x, t.name, sz, Math.max(38, d * .96)); const v = [[[nm, nw], 0], [S, 0], [[nm, nw], up], [S, up]].find(([q, k]) => free(t.id, X, q[1], y + k, sz + 2)); if (v) { [[nm, nw], dn] = v; put.push([X - nw / 2, y + dn, X + nw / 2, y + dn + sz + 2]); } else nm = ''; }
        y += dn; if (act) { x.fillStyle = 'rgba(14,11,9,.8)'; x.beginPath(); x.roundRect(X - nw / 2 - 6, y - 2, nw + 12, sz + 5, 4); x.fill(); } this.text(x, nm, X, y + sz * .55, { size: sz, col: t.hid ? '#c9c2b4' : '#f7f1e3', out: act ? 0 : 3.2 }); y += dn ? -dn : sz + 3; }
      // игрок вместо хитов видит слово: шесть делений и цвет, только у той фишки, на которую навели
      if (hp?.word && hp.p == null && one(t) && !dead) { const k = VT.HPW.findIndex(q => q[1] === hp.word), c = VT.HPW[k]?.[2] || '#cfc7b8'; x.font = `700 13px ${VT.FONT}`; const w = Math.max(76, x.measureText(hp.word).width) + 18; x.fillStyle = 'rgba(14,11,9,.9)'; x.beginPath(); x.roundRect(X - w / 2, y + 1, w, 29, 5); x.fill(); x.strokeStyle = VT.rgba(c, .55); x.lineWidth = 1; x.stroke(); this.text(x, hp.word, X, y + 11, { size: 13, w: 700, col: c, out: 0 }); if (k >= 0) for (let i = 0; i < 6; i++) { x.fillStyle = i < 6 - k ? c : 'rgba(255,255,255,.14)'; x.beginPath(); x.roundRect(X - 36 + i * 12.2, y + 21, 10.6, 4, 2); x.fill(); } y += 32; }
      // состояния справа сверху, высота слева
      if (d >= 30) {
        const E = t.fx || [], L = [...(t.cond || []), ...E.filter(f => !f.cond)], q = clamp(d * .24, 13, 24), show = L.slice(0, 5); show.forEach((c, i) => { const f = typeof c === 'string' ? E.find(z => z.cond === c && z.left != null) : c, [ic, col] = VT.CI[c] || (c.k === 'dodge' ? ['shield', '#9fd0ff'] : ['star', c.bad ? '#ff9a7a' : '#9be8b4']), a = -Math.PI * .30 + i * .5, cx = X + Math.cos(a) * d * .53, cy = Y + Math.sin(a) * d * .53; x.beginPath(); x.arc(cx, cy, q / 2, 0, 7); x.fillStyle = 'rgba(14,11,9,.92)'; x.fill(); x.strokeStyle = VT.rgba(col, .7); x.lineWidth = 1.2; x.stroke(); this.icon(x, ic, cx, cy, q * .72, col, 1.9); if (f?.left > 1 && f.left <= 10 && q > 17) this.text(x, String(f.left), cx + q * .46, cy + q * .4, { size: 10.5, w: 800, out: 3 }); });
        if (t.conc) { const cx = X - d * .42, cy = Y - d * .36; x.beginPath(); x.arc(cx, cy, q / 2, 0, 7); x.fillStyle = 'rgba(14,11,9,.92)'; x.fill(); x.strokeStyle = '#7fe3ff'; x.lineWidth = 1.5; x.stroke(); this.icon(x, 'target', cx, cy, q * .7, '#7fe3ff', 1.8); }
        if (t.el) this.text(x, (t.el > 0 ? '▲ ' : '▼ ') + Math.abs(t.el), X, Y - d / 2 - 8, { size: 11, w: 700, col: '#a9dcff' });
        if (t.hid) this.icon(x, 'hide', X - d * .36, Y + d * .34, clamp(d * .24, 13, 22), '#ffd08a', 1.9); if (t.lock && VT.host && act) this.icon(x, 'lock', X + d * .36, Y + d * .34, clamp(d * .22, 12, 20), '#ffd08a', 1.9);
      }
      if (this.targets.has(t.id)) { const R = d / 2 + 7; x.strokeStyle = '#ff6a5c'; x.lineWidth = 2.4; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(X, Y, R, i * Math.PI / 2 + .35, i * Math.PI / 2 + 1.22); x.stroke(); } }
      x.globalAlpha = 1;
    }
  },
  // без движения число и метка просто стоят своё время и пропадают
  drawFx(x, now) {
    let more = false; const mv = VT.motion;
    this.floats = this.floats.filter(f => { const k = (now - f.t) / 1500, r = this.rt.get(f.id); if (k >= 1 || !r || r.a < .1) return false; const t = VT.s.tokens[f.id]; if (!t) return false; const d = this.size(t) * this.cam.z; x.globalAlpha = mv ? Math.min(1, (1 - k) * 2.2) : 1; this.text(x, f.text, this.sx(r.x), this.sy(r.y) - d * .5 - 10 - (mv ? VT.easeOut(k) : .3) * 34, { size: clamp(d * .5, 14, 22), w: 800, col: f.color, out: 4.5 }); x.globalAlpha = 1; if (mv) more = true; else this.later(1500 - (now - f.t)); return true; });
    this.pings = this.pings.filter(p => {
      let k = (now - p.t) / 2600; if (k >= 1) return false; if (mv) more = true; else { this.later(2600 - (now - p.t)); k = .38; } const X = this.sx(p.x), Y = this.sy(p.y), c = p.color || VT.look.acc, off = X < 0 || Y < 0 || X > this.W || Y > this.H;
      if (off) { const cx = this.W / 2, cy = this.H / 2, a = Math.atan2(Y - cy, X - cx), R = Math.min((this.W / 2 - 46) / Math.abs(Math.cos(a) || 1e-6), (this.H / 2 - 70) / Math.abs(Math.sin(a) || 1e-6)), px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R; x.save(); x.globalAlpha = 1 - k; x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(16, 0); x.lineTo(-8, -11); x.lineTo(-3, 0); x.lineTo(-8, 11); x.closePath(); x.fillStyle = c; x.fill(); x.strokeStyle = 'rgba(8,6,5,.8)'; x.lineWidth = 2; x.stroke(); x.restore(); return true; }
      for (let i = 0; i < 3; i++) { const q = (k * 2.4 - i * .28); if (q <= 0 || q >= 1) continue; x.beginPath(); x.arc(X, Y, 8 + VT.easeOut(q) * 46, 0, 7); x.strokeStyle = VT.rgba(c, (1 - q) * .9); x.lineWidth = 4 * (1 - q) + 1; x.stroke(); }
      x.globalAlpha = 1 - k ** 3; x.beginPath(); x.arc(X, Y, 5, 0, 7); x.fillStyle = c; x.fill(); x.strokeStyle = 'rgba(8,6,5,.85)'; x.lineWidth = 2; x.stroke(); if (p.name) this.plate(x, X, Y - 26, p.name, { size: 11, col: c }); x.globalAlpha = 1; return true;
    });
    return more;
  },
});
// цена клетки труднопроходимой местности
// труднопроходимые клетки: закрашенные и под поверхностями
VT.terrOf = s => { const A = VT.traps, L = A.all(s).filter(T => T.terr && T.on), S = new Set(); if (L.length) { const G = new VT.Grid(s.grid); for (const T of L) for (const c of A.cells(G, T)) S.add(c.join()); } return (i, j) => { const k = i + ',' + j; return Math.max(s.terr?.[k] || 1, S.has(k) ? 2 : 1); }; };
VT.terr = (i, j) => { const A = VT.traps; if (!VT.s) return 1; if (A.tv?.s !== VT.s) A.tv = { s: VT.s, f: VT.terrOf(VT.s) }; return A.tv.f(i, j); };
VT.sub('locked', w => { if (!w || !VT.on) return; VT.stage.jolt.set(w.id, performance.now()); VT.stage.kick(); });
