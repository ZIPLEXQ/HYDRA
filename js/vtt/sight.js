/* Стены: что видно, куда достаёт свет, где не пройти.
   Стена сцены: { id, x1, y1, x2, y2, k: вид, st: 0 закрыта | 1 открыта | 2 заперта, dir: 0 | 1 | 2 }
   Виды: wall — стена, window — окно (видно, но не пройти), veil — завеса (не видно, но пройти можно),
         door — дверь, gate — решётка (дверь, сквозь которую видно), secret — потайная дверь. */
'use strict';
VT.WK = {
  wall: { n: 'Стена', see: 1, move: 1, c: '#f0d9a8' },
  window: { n: 'Окно', see: 0, move: 1, c: '#7cc7ff' },
  veil: { n: 'Завеса', see: 1, move: 0, c: '#8fe08a' },
  door: { n: 'Дверь', see: 1, move: 1, door: 1, c: '#ff9d5c' },
  gate: { n: 'Решётка', see: 0, move: 1, door: 1, c: '#c5b6ff' },
  secret: { n: 'Потайная дверь', see: 1, move: 1, door: 1, c: '#ff6fae' },
};
VT.isDoor = w => !!VT.WK[w.k]?.door;

VT.Sight = class {
  // walls — массив стен, box — [x0, y0, x1, y1] сцены
  // swing — двери, которые сейчас открываются или закрываются: их створку stage.js добавляет отдельно
  constructor(walls, box, swing) {
    this.box = box; this.moveSeg = []; const see = [];
    for (const w of walls) {
      const K = VT.WK[w.k] || VT.WK.wall, open = K.door && w.st === 1;
      if (Math.abs(w.x1 - w.x2) + Math.abs(w.y1 - w.y2) < .5) continue;
      if (K.see && !open && !swing?.has(w.id)) see.push([w.x1, w.y1, w.x2, w.y2, w.dir || 0]);
      if (K.move && !open) this.moveSeg.push(w.x1, w.y1, w.x2, w.y2);
    }
    this.seg = this.split(see);
    this.idx = this.index(this.moveSeg); this.sidx = null; this.extra = [];
  }
  /* пересекающиеся стены режем в точках пересечения: так развёртка по углам остаётся точной */
  split(S) {
    const cuts = S.map(() => []), n = S.length;
    const bb = S.map(s => [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = bb[i], b = bb[j]; if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue;
      const p = S[i], q = S[j], rx = p[2] - p[0], ry = p[3] - p[1], sx = q[2] - q[0], sy = q[3] - q[1], d = rx * sy - ry * sx;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / d, u = ((q[0] - p[0]) * ry - (q[1] - p[1]) * rx) / d;
      if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) continue;
      if (t > 1e-4 && t < 1 - 1e-4) cuts[i].push(t);
      if (u > 1e-4 && u < 1 - 1e-4) cuts[j].push(u);
    }
    const out = [];
    S.forEach((s, i) => {
      const c = cuts[i].sort((a, b) => a - b); let x = s[0], y = s[1];
      for (const t of c) { const nx = s[0] + (s[2] - s[0]) * t, ny = s[1] + (s[3] - s[1]) * t; out.push([x, y, nx, ny, s[4]]); x = nx; y = ny; }
      out.push([x, y, s[2], s[3], s[4]]);
    });
    return out;
  }
  // корзины для быстрых проверок «есть ли стена между точками»
  index(F) {
    const cs = 160, m = new Map();
    for (let i = 0; i < F.length; i += 4) {
      const x0 = Math.floor(Math.min(F[i], F[i + 2]) / cs), x1 = Math.floor(Math.max(F[i], F[i + 2]) / cs), y0 = Math.floor(Math.min(F[i + 1], F[i + 3]) / cs), y1 = Math.floor(Math.max(F[i + 1], F[i + 3]) / cs);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 100003 + y; let l = m.get(k); if (!l) m.set(k, l = []); l.push(i); }
    }
    return { F, cs, m };
  }
  hit(I, ax, ay, bx, by) {
    const { F, cs, m } = I, x0 = Math.floor(Math.min(ax, bx) / cs), x1 = Math.floor(Math.max(ax, bx) / cs), y0 = Math.floor(Math.min(ay, by) / cs), y1 = Math.floor(Math.max(ay, by) / cs);
    const rx = bx - ax, ry = by - ay; let best = Infinity;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const l = m.get(x * 100003 + y); if (!l) continue;
      for (const i of l) {
        const qx = F[i], qy = F[i + 1], sx = F[i + 2] - qx, sy = F[i + 3] - qy, d = rx * sy - ry * sx; if (Math.abs(d) < 1e-9) continue;
        const t = ((qx - ax) * sy - (qy - ay) * sx) / d, u = ((qx - ax) * ry - (qy - ay) * rx) / d;
        if (t > 1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
      }
    }
    return best;
  }
  // ходьба: упирается ли отрезок в стену
  wall(ax, ay, bx, by) { return this.hit(this.idx, ax, ay, bx, by) <= 1 + 1e-6; }
  // линия обзора между двумя точками
  clear(ax, ay, bx, by) { if (!this.sidx) this.sidx = this.index(this.seg.flatMap(s => s.slice(0, 4))); return this.hit(this.sidx, ax, ay, bx, by) > 1; }

  /* Многоугольник обзора из точки (x, y). r — радиус в точках карты, 0 — до края сцены.
     more — ещё отрезки, которые заслоняют только этот взгляд: край тьмы или тумана.
     Обход концов стен по углу; между соседними углами ближайшая стена одна и та же.
     → { p: Float32Array [x, y, …] по возрастанию угла, a: Float64Array углы, x, y, r } */
  poly(x, y, r = 0, more) {
    let [bx0, by0, bx1, by1] = this.box; const pad = 60;
    bx0 -= pad; by0 -= pad; bx1 += pad; by1 += pad;
    if (r) { const q = r * 1.02 + 2; bx0 = x - q; by0 = y - q; bx1 = x + q; by1 = y + q; }
    else { bx0 = Math.min(bx0, x - pad); by0 = Math.min(by0, y - pad); bx1 = Math.max(bx1, x + pad); by1 = Math.max(by1, y + pad); }
    const AX = [], AY = [], BX = [], BY = [], CR = [];
    const add = (x1, y1, x2, y2, dir) => {
      let ax = x1 - x, ay = y1 - y, bx = x2 - x, by = y2 - y, cr = ax * by - ay * bx;
      const len = Math.hypot(bx - ax, by - ay); if (Math.abs(cr) < 1e-4 * len) return;   // смотрим вдоль стены
      if (dir && (dir === 1) === (cr > 0)) return;                                        // односторонняя
      if (cr < 0) { let t = ax; ax = bx; bx = t; t = ay; ay = by; by = t; cr = -cr; }
      AX.push(ax); AY.push(ay); BX.push(bx); BY.push(by); CR.push(cr);
    };
    const clip = (x1, y1, x2, y2, dir) => {                                               // обрезка по рамке
      const dx = x2 - x1, dy = y2 - y1; let t0 = 0, t1 = 1;
      for (const [p, q] of [[-dx, x1 - bx0], [dx, bx1 - x1], [-dy, y1 - by0], [dy, by1 - y1]]) {
        if (p === 0) { if (q < 0) return; } else { const t = q / p; if (p < 0) { if (t > t1) return; if (t > t0) t0 = t; } else { if (t < t0) return; if (t < t1) t1 = t; } }
      }
      if (t1 - t0 > 1e-7) add(x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1, dir);
    };
    for (const s of this.seg) clip(s[0], s[1], s[2], s[3], s[4]);
    for (const s of this.extra) clip(s[0], s[1], s[2], s[3], 0); if (more) for (const s of more) clip(s[0], s[1], s[2], s[3], 0);
    add(bx0, by0, bx1, by0); add(bx1, by0, bx1, by1); add(bx1, by1, bx0, by1); add(bx0, by1, bx0, by0);

    const n = AX.length, EA = [], ES = [], active = new Set();
    for (let i = 0; i < n; i++) {
      const ta = Math.atan2(AY[i], AX[i]), tb = Math.atan2(BY[i], BX[i]);
      if (tb < ta) active.add(i);                       // пересекает направление −π: действует с самого начала
      EA.push(ta, tb); ES.push(i, ~i);                  // i — начало, ~i — конец
    }
    const ord = Array.from(EA.keys()).sort((a, b) => EA[a] - EA[b]), P = [], A = [];
    const ray = (i, cx, cy) => { const d = cx * (BY[i] - AY[i]) - cy * (BX[i] - AX[i]); return d > 1e-12 ? CR[i] / d : Infinity; };
    const nearest = th => { const cx = Math.cos(th), cy = Math.sin(th); let b = -1, bt = Infinity; for (const i of active) { const t = ray(i, cx, cy); if (t < bt) { bt = t; b = i; } } return b; };
    const out = (i, th, cx, cy) => {
      let t = ray(i, cx, cy); if (!(t < 1e7)) return;
      const px = x + cx * t, py = y + cy * t, L = P.length;
      if (L && Math.abs(P[L - 2] - px) < 1e-3 && Math.abs(P[L - 1] - py) < 1e-3) return;
      P.push(px, py); A.push(th);
    };
    let k = 0, cur = nearest((-Math.PI + EA[ord[0]]) / 2 || -Math.PI);
    if (cur >= 0) out(cur, -Math.PI, -1, 0);
    while (k < ord.length) {
      const e0 = ord[k], th = EA[e0]; let gone = false; const fresh = [];
      const si = ES[e0] < 0 ? ~ES[e0] : ES[e0], ex = ES[e0] < 0 ? BX[si] : AX[si], ey = ES[e0] < 0 ? BY[si] : AY[si], el = Math.hypot(ex, ey), cx = ex / el, cy = ey / el;
      while (k < ord.length && EA[ord[k]] - th < 1e-9) { const s = ES[ord[k++]]; if (s < 0) { active.delete(~s); if (~s === cur) gone = true; } else { active.add(s); fresh.push(s); } }
      const nx = k < ord.length ? EA[ord[k]] : Math.PI, mid = (th + nx) / 2;
      let next = cur;
      if (gone || cur < 0) next = nearest(mid);
      else if (fresh.length) { const mx = Math.cos(mid), my = Math.sin(mid); let bt = ray(cur, mx, my); for (const i of fresh) { const t = ray(i, mx, my); if (t < bt) { bt = t; next = i; } } }
      if (next !== cur) { if (cur >= 0) out(cur, th, cx, cy); if (next >= 0) out(next, th, cx, cy); cur = next; }
    }
    if (cur >= 0) out(cur, Math.PI, -1, 0);
    return { p: new Float32Array(P), a: Float64Array.from(A), x, y, r };
  }
};
/* точка внутри многоугольника обзора: он звёздный, поэтому хватает двоичного поиска по углу */
VT.inPoly = (S, px, py) => {
  const dx = px - S.x, dy = py - S.y; if (S.r && dx * dx + dy * dy > S.r * S.r) return false;
  const { a, p } = S, n = a.length; if (n < 3) return false;
  const th = Math.atan2(dy, dx); let lo = 0, hi = n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= th) lo = m + 1; else hi = m; }
  const i = (lo - 1 + n) % n, j = lo % n;
  const ax = p[2 * i] - S.x, ay = p[2 * i + 1] - S.y, bx = p[2 * j] - S.x, by = p[2 * j + 1] - S.y;
  return (bx - ax) * (dy - ay) - (by - ay) * (dx - ax) >= -1e-3 * (Math.abs(bx - ax) + Math.abs(by - ay) + 1);
};
