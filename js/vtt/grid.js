/* Сетка стола: клетки, привязка, расстояния по правилам, путь с обходом стен.
   Все координаты — точки карты. Виды: sq — квадраты, hexR — гексы рядами (остриём вверх),
   hexC — гексы столбцами (плоским верхом), none — без сетки. */
'use strict';
const VT_S3 = Math.sqrt(3);
VT.Grid = class {
  constructor(g = {}) {
    this.t = g.type || 'sq'; this.s = Math.max(6, +g.size || 100); this.ox = +g.ox || 0; this.oy = +g.oy || 0;
    this.ft = +g.dist || 5; this.diag = g.diag || '5';
    this.hex = this.t === 'hexR' || this.t === 'hexC'; this.R = this.s / VT_S3;   // R — от центра гекса до вершины
  }
  /* ---------- клетка ↔ точка ---------- */
  cell(x, y) {
    x -= this.ox; y -= this.oy;
    if (!this.hex) return [Math.floor(x / this.s), Math.floor(y / this.s)];
    let q, r;
    if (this.t === 'hexR') { x -= this.s / 2; y -= this.R; r = y / (this.s * VT_S3 / 2); q = x / this.s - r / 2; }
    else { x -= this.R; y -= this.s / 2; q = x / (this.s * VT_S3 / 2); r = y / this.s - q / 2; }
    return this.round(q, r);
  }
  round(q, r) {
    const s = -q - r; let a = Math.round(q), b = Math.round(r); const c = Math.round(s);
    const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s);
    if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
    return [a, b];
  }
  center(i, j) {
    if (!this.hex) return [this.ox + (i + .5) * this.s, this.oy + (j + .5) * this.s];
    if (this.t === 'hexR') return [this.ox + this.s / 2 + this.s * (i + j / 2), this.oy + this.R + this.s * VT_S3 / 2 * j];
    return [this.ox + this.R + this.s * VT_S3 / 2 * i, this.oy + this.s / 2 + this.s * (j + i / 2)];
  }
  poly(i, j) {
    const [x, y] = this.center(i, j);
    if (!this.hex) { const h = this.s / 2; return [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]; }
    const o = this.t === 'hexR' ? Math.PI / 6 : 0, p = [];
    for (let k = 0; k < 6; k++) p.push([x + this.R * Math.cos(o + k * Math.PI / 3), y + this.R * Math.sin(o + k * Math.PI / 3)]);
    return p;
  }
  /* ---------- привязка ---------- */
  // центр фишки размером n клеток
  snap(x, y, n = 1) {
    if (this.t === 'none') return [x, y];
    if (this.hex) {
      if (Math.round(n) === 2) { const c = this.cell(x, y); let b = null, bd = 1e9; for (const p of this.poly(...c)) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
      return this.center(...this.cell(x, y));
    }
    const s = n < 1 ? this.s / 2 : this.s, even = n >= 1 && Math.round(n) % 2 === 0;
    return even ? [this.ox + Math.round((x - this.ox) / s) * s, this.oy + Math.round((y - this.oy) / s) * s]
      : [this.ox + (Math.floor((x - this.ox) / s) + .5) * s, this.oy + (Math.floor((y - this.oy) / s) + .5) * s];
  }
  // точка для стен и фигур: углы, середины сторон и центры
  snapPt(x, y, fine = 2) {
    if (this.t === 'none') return [x, y];
    if (this.hex) { const c = this.cell(x, y), P = this.poly(...c), all = [...P, ...P.map((p, i) => { const q = P[(i + 1) % 6]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), this.center(...c)]; let b = null, bd = 1e9; for (const p of all) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
    const s = this.s / fine; return [this.ox + Math.round((x - this.ox) / s) * s, this.oy + Math.round((y - this.oy) / s) * s];
  }
  /* ---------- расстояния ---------- */
  // шаги между клетками: straight и diagonal
  steps(a, b) {
    const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
    if (this.hex) return [Math.max(dx, dy, Math.abs(b[0] - a[0] + b[1] - a[1])), 0];
    return [Math.abs(dx - dy), Math.min(dx, dy)];
  }
  // цена диагонали; par — сколько диагоналей уже пройдено (для правила 5-10-5)
  diagCost(par) { return this.diag === '5105' ? (par % 2 ? 2 : 1) : this.diag === 'eu' ? Math.SQRT2 : this.diag === 'man' ? 2 : 1; }
  // расстояние между точками по прямой, в футах
  dist(ax, ay, bx, by) {
    if (this.t === 'none' || this.diag === 'eu') return Math.hypot(bx - ax, by - ay) / this.s * this.ft;
    const [st, dg] = this.steps(this.cell(ax, ay), this.cell(bx, by));
    if (this.hex || this.diag === '5') return (st + dg) * this.ft;
    return (st + (this.diag === 'man' ? dg * 2 : dg + Math.floor(dg / 2))) * this.ft;
  }
  // клетки прямой линии от a до b (без самой a)
  line(a, b) {
    const out = [];
    if (this.hex) {
      const n = this.steps(a, b)[0];
      for (let k = 1; k <= n; k++) { const t = k / n; out.push(this.round(a[0] + (b[0] - a[0]) * t + 1e-6, a[1] + (b[1] - a[1]) * t + 1e-6)); }
      return out;
    }
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy));
    for (let k = 1; k <= n; k++) out.push([a[0] + Math.round(dx * k / n), a[1] + Math.round(dy * k / n)]);
    return out;
  }
  // клетка, от которой считается фишка: у больших — левая верхняя
  tokCell(x, y, n = 1) { if (this.hex || n <= 1) return this.cell(x, y); const h = (Math.round(n) - 1) / 2 * this.s; return this.cell(x - h, y - h); }
  tokCenter(c, n = 1) { const [x, y] = this.center(...c); if (this.hex || n <= 1) return [x, y]; const h = (Math.round(n) - 1) / 2 * this.s; return [x + h, y + h]; }
  // все клетки под фишкой
  foot(c, n = 1) {
    const k = Math.max(1, Math.round(n));
    if (this.hex) { if (k <= 1) return [c]; const r = Math.floor(k / 2), o = []; for (let q = -r; q <= r; q++) for (let p = Math.max(-r, -q - r); p <= Math.min(r, -q + r); p++) o.push([c[0] + q, c[1] + p]); return k % 2 ? o : [c, [c[0] + 1, c[1] - 1], [c[0] + 1, c[1]]]; }
    const o = []; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) o.push([c[0] + i, c[1] + j]); return o;
  }
  /* путь через точки: футы на каждом шаге. terr(i,j) → множитель труднопроходимой местности.
     → { ft, cells: [{ c, ft }], segs: [футы по отрезкам] } */
  measure(pts, n = 1, terr = null) {
    const out = { ft: 0, cells: [], segs: [] }; let par = 0;
    if (pts.length < 2) return out;
    if (this.t === 'none') { for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]) / this.s * this.ft; out.ft += d; out.segs.push(d); } return out; }
    let prev = this.tokCell(...pts[0], n); out.cells.push({ c: prev, ft: 0 });
    for (let k = 1; k < pts.length; k++) {
      const to = this.tokCell(...pts[k], n), was = out.ft;
      for (const c of this.line(prev, to)) {
        const dg = !this.hex && c[0] !== prev[0] && c[1] !== prev[1];
        const m = terr ? Math.max(...this.foot(c, n).map(f => terr(f[0], f[1]) || 1)) : 1;
        out.ft += (dg ? this.diagCost(par++) : 1) * this.ft * m; prev = c; out.cells.push({ c, ft: out.ft });
      }
      out.segs.push(out.ft - was);
    }
    return out;
  }
  neighbors(c) {
    return (this.hex ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]).map(d => [c[0] + d[0], c[1] + d[1]]);
  }
  /* обход стен: A* по клеткам. wall(ax, ay, bx, by) → true, если шаг упирается в стену.
     → точки поворота (центры фишки) или null, если не пройти */
  route(ax, ay, bx, by, n, wall, terr = null, limit = 6000) {
    if (this.t === 'none') return wall(ax, ay, bx, by) ? null : [[ax, ay], [bx, by]];
    const A = this.tokCell(ax, ay, n), B = this.tokCell(bx, by, n), K = c => c[0] * 100003 + c[1];
    const h = c => { const [s, d] = this.steps(c, B); return s + d * (this.diag === '5' || this.hex ? 1 : this.diag === 'man' ? 2 : 1.4142); };
    const best = new Map([[K(A), 0]]), from = new Map(), heap = [[h(A), 0, A, 0]], goal = K(B);
    const push = x => { let i = heap.push(x) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    let left = limit, found = false;
    while (heap.length && left--) {
      const [, g, c, par] = pop(), k = K(c);
      if (k === goal) { found = true; break; }
      if (g > best.get(k) + 1e-9) continue;
      const p = this.tokCenter(c, n);
      for (const d of this.neighbors(c)) {
        const q = this.tokCenter(d, n); if (wall(p[0], p[1], q[0], q[1])) continue;
        const dg = !this.hex && d[0] !== c[0] && d[1] !== c[1];
        const m = terr ? Math.max(...this.foot(d, n).map(f => terr(f[0], f[1]) || 1)) : 1;
        const ng = g + (dg ? this.diagCost(par) + .001 : 1) * m, dk = K(d);
        if (ng < (best.get(dk) ?? Infinity) - 1e-9) { best.set(dk, ng); from.set(dk, c); push([ng + h(d), ng, d, par + (dg ? 1 : 0)]); }
      }
    }
    if (!found) return null;
    const cells = [B]; for (let c = B; K(c) !== K(A);) { c = from.get(K(c)); cells.push(c); }
    cells.reverse();
    // оставляем только повороты
    const pts = [[ax, ay]];
    for (let i = 1; i < cells.length - 1; i++) { const a = cells[i - 1], b = cells[i], c = cells[i + 1]; if (b[0] - a[0] !== c[0] - b[0] || b[1] - a[1] !== c[1] - b[1]) pts.push(this.tokCenter(b, n)); }
    if (cells.length > 1) pts.push(this.tokCenter(B, n));
    return pts;
  }
};
// размеры существ → клетки
VT.SIZES = { T: ['Крошечный', .5], S: ['Маленький', 1], M: ['Средний', 1], L: ['Большой', 2], H: ['Огромный', 3], G: ['Исполинский', 4] };
