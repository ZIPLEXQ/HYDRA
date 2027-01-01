/* Пример сцены: склеп, который рисуется прямо здесь, без готовых картинок.
   План задан знаками: # — порода, . — пол, D — дверь, G — решётка, S — потайная дверь, W — двойная дверь.
   По нему же строятся стены, двери и свет, поэтому карта и обзор совпадают точно. */
'use strict';
VT.demo = {
  plan: [
    '################################',
    '###....######.......###........#',
    '##......#####.......D..........#',
    '##.......####.......###........#',
    '#........#######G######........#',
    '##.......#######.######........#',
    '####.#######.........###########',
    '####.#######.........###########',
    '##......####.........###......##',
    '##......####.........###......##',
    '##......W............S........##',
    '##......W............###......##',
    '##......####.........###......##',
    '##......####.........###......##',
    '#####D######.........###########',
    '#####.######.........###########',
    '###.......D..........D.........#',
    '###.......############.........#',
    '###.......############.........#',
    '###.......############.........#',
    '###.......############.........#',
    '################################',
  ],
  S: 100,
  rnd(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; },
  open(i, j) { const c = this.plan[j]?.[i]; return c !== undefined && c !== '#'; },
  noise(w, h, seed, a) {   // мелкая крапина, общая для камня
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h), r = this.rnd(seed);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = a; } x.putImageData(d, 0, 0); return c;
  },
  paint() {
    const S = this.S, P = this.plan, W = P[0].length, H = P.length, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const x = cv.getContext('2d'), r = this.rnd(4177), R = (a, b) => a + (b - a) * r();
    const each = f => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f(i, j, P[j][i]); };
    /* порода: тёмный камень и штриховка у стен, как на рисованных картах */
    x.fillStyle = '#1d1a16'; x.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 260; i++) { const a = R(0, cv.width), b = R(0, cv.height), q = R(60, 260), g = x.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, `rgba(${r() < .5 ? '58,50,40' : '8,7,6'},${R(.08, .22)})`); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(a - q, b - q, q * 2, q * 2); }
    x.strokeStyle = 'rgba(150,126,92,.34)'; x.lineCap = 'round';
    each((i, j) => {
      if (this.open(i, j)) return; let near = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near ||= this.open(i + a, j + b); if (!near) return;
      for (let k = 0; k < 7; k++) { const cx = (i + r()) * S, cy = (j + r()) * S, an = R(0, Math.PI), l = R(12, 26), dx = Math.cos(an), dy = Math.sin(an); x.lineWidth = R(1.2, 2.4); for (let q = -1; q <= 1; q++) { x.beginPath(); x.moveTo(cx - dx * l - dy * q * 9 + R(-2, 2), cy - dy * l + dx * q * 9 + R(-2, 2)); x.lineTo(cx + dx * l - dy * q * 9, cy + dy * l + dx * q * 9); x.stroke(); } }
    });
    /* пол: плиты разного тона со сколами */
    const cave = (i, j) => i < 9 && j < 6, wood = (i, j) => i > 2 && i < 10 && j > 15 && j < 21;
    const slab = (a, b, w, h) => {
      const t = R(-15, 15), c = [104 + t, 96 + t, 86 + t * .9].map(Math.round); x.fillStyle = `rgb(${c})`; x.beginPath(); x.roundRect(a + 1.5, b + 1.5, w - 3, h - 3, 5); x.fill();
      x.fillStyle = 'rgba(255,240,214,.085)'; x.fillRect(a + 4, b + 2, w - 8, 3); x.fillStyle = 'rgba(0,0,0,.20)'; x.fillRect(a + 4, b + h - 5, w - 8, 3.5); x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(a + w - 5, b + 4, 3.5, h - 8);
      if (r() < .30) { x.strokeStyle = 'rgba(24,18,12,.50)'; x.lineWidth = 1.4; x.beginPath(); let px = a + R(6, w - 6), py = b + R(4, h * .4); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += R(-18, 18); py += R(5, 18); x.lineTo(clamp(px, a + 4, a + w - 4), clamp(py, b + 4, b + h - 4)); } x.stroke(); }
    };
    x.fillStyle = '#2f2a24'; each((i, j) => this.open(i, j) && x.fillRect(i * S, j * S, S, S));
    each((i, j) => {
      if (!this.open(i, j)) return; const a = i * S, b = j * S;
      if (cave(i, j)) { x.fillStyle = '#4b4238'; x.fillRect(a, b, S, S); return; }
      if (wood(i, j)) { for (let k = 0; k < 4; k++) { const t = R(-10, 10); x.fillStyle = `rgb(${[92 + t, 64 + t * .8, 42 + t * .6].map(Math.round)})`; x.fillRect(a, b + k * 25 + 1, S, 23.5); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(a + (k * 37 + i * 53) % 100, b + k * 25, 2, 25); for (let q = 0; q < 5; q++) { x.fillStyle = `rgba(30,16,6,${R(.08, .26)})`; x.fillRect(a + R(0, 70), b + k * 25 + R(3, 21), R(14, 52), 1.2); } } return; }
      const m = r(); if (m < .56) slab(a, b, S, S); else if (m < .72) { slab(a, b, S / 2, S); slab(a + S / 2, b, S / 2, S); } else if (m < .88) { slab(a, b, S, S / 2); slab(a, b + S / 2, S, S / 2); } else { slab(a, b, S / 2, S / 2); slab(a + S / 2, b, S / 2, S / 2); slab(a, b + S / 2, S / 2, S / 2); slab(a + S / 2, b + S / 2, S / 2, S / 2); }
    });
    // пещера: неровный камень
    x.save(); x.beginPath(); each((i, j) => this.open(i, j) && cave(i, j) && x.rect(i * S, j * S, S, S)); x.clip(); for (let i = 0; i < 420; i++) { const a = R(80, 920), b = R(80, 620), q = R(10, 54); x.fillStyle = `rgba(${r() < .55 ? '20,16,12' : '142,126,104'},${R(.05, .13)})`; x.beginPath(); x.ellipse(a, b, q, q * R(.5, .9), R(0, 3), 0, 7); x.fill(); } x.restore();
    /* предметы */
    const cx = (i, k = .5) => (i + k) * S, disc = (a, b, q, f) => { x.beginPath(); x.arc(a, b, q, 0, 7); x.fillStyle = f; x.fill(); }, shade = (f, a = .55, b = 16, dy = 7) => { x.save(); x.shadowColor = `rgba(0,0,0,${a})`; x.shadowBlur = b; x.shadowOffsetY = dy; x.shadowOffsetX = 4; f(); x.restore(); };
    // круг призыва в большом зале
    const M = [cx(16), cx(11)]; x.save(); x.translate(...M); x.strokeStyle = 'rgba(214,170,96,.62)'; for (const [q, w] of [[236, 7], [214, 2.5], [150, 3], [70, 4]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, q, 0, 7); x.stroke(); }
    x.lineWidth = 3; for (const o of [0, Math.PI / 4]) { x.beginPath(); for (let k = 0; k < 4; k++) { const a = o + k * Math.PI / 2; x[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 214, Math.sin(a) * 214); } x.closePath(); x.stroke(); }
    x.font = '600 34px "Cormorant SC",serif'; x.fillStyle = 'rgba(224,184,112,.74)'; x.textAlign = 'center'; x.textBaseline = 'middle'; 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ'.split('').forEach((c, i, a) => { x.save(); x.rotate(i / a.length * Math.PI * 2); x.fillText(c, 0, -182); x.restore(); });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; x.beginPath(); x.moveTo(Math.cos(a) * 70, Math.sin(a) * 70); x.lineTo(Math.cos(a) * 150, Math.sin(a) * 150); x.stroke(); } x.restore();
    // колонны
    for (const [i, j] of [[13, 7], [19, 7], [13, 11], [19, 11], [13, 15], [19, 15]]) { const a = cx(i), b = cx(j); shade(() => { x.fillStyle = '#5b5348'; x.beginPath(); x.roundRect(a - 44, b - 44, 88, 88, 9); x.fill(); }); const g = x.createRadialGradient(a - 13, b - 15, 4, a, b, 40); g.addColorStop(0, '#c2b59d'); g.addColorStop(.7, '#8f836f'); g.addColorStop(1, '#5d5447'); disc(a, b, 37, g); x.strokeStyle = 'rgba(20,15,10,.7)'; x.lineWidth = 2.5; x.stroke(); disc(a, b, 24, 'rgba(255,244,220,.10)'); }
    // саркофаги
    const tomb = (i, j, w, h) => { const a = i * S + 12, b = j * S + 12, A = w * S - 24, B = h * S - 24; shade(() => { x.fillStyle = '#6f6759'; x.beginPath(); x.roundRect(a, b, A, B, 10); x.fill(); }); x.fillStyle = '#928875'; x.beginPath(); x.roundRect(a + 9, b + 9, A - 18, B - 18, 7); x.fill(); x.strokeStyle = 'rgba(40,32,22,.7)'; x.lineWidth = 2.5; x.stroke(); x.save(); x.translate(a + A / 2, b + B / 2); if (w > h) x.rotate(-Math.PI / 2); x.strokeStyle = 'rgba(48,38,26,.65)'; x.lineWidth = 5; const q = Math.max(A, B) / 2; x.beginPath(); x.moveTo(0, -q * .62); x.lineTo(0, q * .68); x.moveTo(-17, -q * .32); x.lineTo(17, -q * .32); x.stroke(); x.beginPath(); x.arc(0, -q * .62, 10, 0, 7); x.stroke(); x.restore(); };
    tomb(24, 8, 1, 2); tomb(29, 8, 1, 2); tomb(24, 12, 1, 2); tomb(29, 12, 1, 2); tomb(13, 1, 2, 1); tomb(18, 1, 2, 1);
    // подземное озеро
    x.save(); x.beginPath(); const lake = [[25.6, 1.4], [27.4, 1.15], [29.6, 1.5], [30.5, 2.6], [30.3, 4.1], [28.9, 5.1], [26.9, 5.4], [25.2, 4.7], [24.7, 3.2]], L = lake.map(p => p.map(v => v * S)); L.forEach((p, i) => { const n = L[(i + 1) % L.length], m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; i ? x.quadraticCurveTo(p[0], p[1], ...m) : x.moveTo(...m); }); x.quadraticCurveTo(...L[0], (L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2); x.closePath();
    x.lineWidth = 26; x.strokeStyle = 'rgba(36,31,25,.9)'; x.stroke(); x.lineWidth = 12; x.strokeStyle = 'rgba(126,116,98,.8)'; x.stroke(); const wg = x.createRadialGradient(cx(27), cx(2.5), 20, cx(27), cx(2.7), 330); wg.addColorStop(0, '#123c44'); wg.addColorStop(.7, '#1d6068'); wg.addColorStop(1, '#3f9490'); x.fillStyle = wg; x.fill(); x.clip(); x.strokeStyle = 'rgba(190,240,232,.20)'; for (let k = 0; k < 46; k++) { const a = R(2450, 3050), b = R(130, 540), l = R(14, 46); x.lineWidth = R(1, 2.6); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l / 2, b - R(3, 9), a + l, b); x.stroke(); } x.restore();
    // стол, полки и ковёр в библиотеке
    shade(() => { x.fillStyle = '#6d1f24'; x.fillRect(4.6 * S, 17.1 * S, 3.8 * S, 2.8 * S); }, .3, 6, 2); x.strokeStyle = 'rgba(222,182,108,.75)'; x.lineWidth = 5; x.strokeRect(4.6 * S + 13, 17.1 * S + 13, 3.8 * S - 26, 2.8 * S - 26); x.lineWidth = 1.6; x.strokeRect(4.6 * S + 23, 17.1 * S + 23, 3.8 * S - 46, 2.8 * S - 46);
    shade(() => { x.fillStyle = '#7b5130'; x.beginPath(); x.roundRect(5.5 * S, 17.9 * S, 2 * S, 1.15 * S, 9); x.fill(); }); x.strokeStyle = 'rgba(40,22,8,.7)'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#dccfae'; x.save(); x.translate(6.1 * S, 18.4 * S); x.rotate(-.12); x.fillRect(-24, -17, 48, 34); x.fillStyle = 'rgba(70,48,26,.6)'; for (let k = 0; k < 5; k++) x.fillRect(-18, -11 + k * 6, 36 - (k % 2) * 9, 1.6); x.restore(); disc(7.1 * S, 18.35 * S, 9, '#e8d9b0');
    const shelf = (a, b, w) => { shade(() => { x.fillStyle = '#4c3119'; x.fillRect(a, b, w, 34); }); let q = a + 5; while (q < a + w - 10) { const t = R(6, 12); x.fillStyle = ['#7c2d2a', '#3c5a4a', '#2f4a6b', '#8b6a34', '#5b3a63', '#a48b5b'][Math.floor(r() * 6)]; x.fillRect(q, b + 5, t - 1.4, R(20, 25)); q += t; } };
    shelf(3.15 * S, 16.12 * S, 2.7 * S); shelf(3.15 * S, 20.55 * S, 3.3 * S); shelf(6.8 * S, 20.55 * S, 3 * S);
    // ящики, бочки, ступени, кости
    const crate = (i, j, q = 62, a = 0) => { x.save(); x.translate(i * S, j * S); x.rotate(a); shade(() => { x.fillStyle = '#7d5a34'; x.fillRect(-q / 2, -q / 2, q, q); }); x.strokeStyle = 'rgba(38,22,8,.75)'; x.lineWidth = 3; x.strokeRect(-q / 2 + 2, -q / 2 + 2, q - 4, q - 4); x.beginPath(); x.moveTo(-q / 2 + 4, -q / 2 + 4); x.lineTo(q / 2 - 4, q / 2 - 4); x.moveTo(q / 2 - 4, -q / 2 + 4); x.lineTo(-q / 2 + 4, q / 2 - 4); x.stroke(); x.restore(); };
    const barrel = (i, j) => { const a = i * S, b = j * S; shade(() => disc(a, b, 32, '#6f4a26')); x.strokeStyle = '#2f2f35'; x.lineWidth = 5; x.beginPath(); x.arc(a, b, 29, 0, 7); x.stroke(); disc(a, b, 24, '#86592f'); x.strokeStyle = 'rgba(36,20,6,.55)'; x.lineWidth = 1.6; for (let k = -2; k <= 2; k++) { x.beginPath(); x.moveTo(a + k * 9, b - 21); x.lineTo(a + k * 9, b + 21); x.stroke(); } };
    crate(23.6, 19.5, 66, .08); crate(24.35, 20.2, 58, -.14); crate(23.55, 20.35, 60, .02); barrel(29.6, 16.6); barrel(30.35, 17.2); barrel(30.4, 16.45); crate(29.4, 20.3, 64, .2);
    for (let k = 0; k < 5; k++) { x.fillStyle = `rgb(${[128 - k * 19, 118 - k * 18, 104 - k * 16]})`; x.fillRect(2 * S + k * 0, (10 + k * .4) * S, 1.6 * S - k * 14, .4 * S); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(2 * S, (10 + k * .4) * S + 35, 1.6 * S - k * 14, 5); }
    const bone = (i, j) => { x.save(); x.translate(i * S, j * S); x.rotate(R(0, 6)); x.strokeStyle = '#d2c7ac'; x.lineWidth = 5; x.beginPath(); x.moveTo(-15, 0); x.lineTo(15, 0); x.stroke(); for (const [a, b] of [[-17, -4], [-17, 4], [17, -4], [17, 4]]) disc(a, b, 4.2, '#d2c7ac'); x.restore(); };
    for (const p of [[3.3, 2.2], [3.8, 2.6], [5.6, 4.4], [14.6, 9.2], [18.3, 13.6], [27.2, 10.6], [26.4, 12.8], [6.4, 1.6]]) bone(...p);
    for (let i = 0; i < 90; i++) { let a, b; do { a = R(0, W); b = R(0, H); } while (!this.open(Math.floor(a), Math.floor(b)) || wood(Math.floor(a), Math.floor(b))); const q = R(2, 7); x.fillStyle = `rgba(${r() < .5 ? '58,50,42' : '148,136,116'},.8)`; x.beginPath(); x.ellipse(a * S, b * S, q, q * .7, R(0, 3), 0, 7); x.fill(); }
    /* затенение у стен и сами стены */
    x.save(); x.beginPath(); each((i, j) => this.open(i, j) && x.rect(i * S, j * S, S, S)); x.clip(); x.shadowColor = 'rgba(0,0,0,.95)'; x.shadowBlur = 44; x.lineWidth = 20; x.strokeStyle = 'rgba(0,0,0,.5)'; for (const e of this.edges()) { x.beginPath(); x.moveTo(e[0] * S, e[1] * S); x.lineTo(e[2] * S, e[3] * S); x.stroke(); } x.restore();
    x.lineCap = 'square'; for (const [w, c] of [[23, '#0f0d0b'], [17, '#8d826e'], [10, '#aa9e87']]) { x.lineWidth = w; x.strokeStyle = c; for (const e of this.edges()) { x.beginPath(); x.moveTo(e[0] * S, e[1] * S); x.lineTo(e[2] * S, e[3] * S); x.stroke(); } }
    x.strokeStyle = 'rgba(30,24,17,.55)'; x.lineWidth = 2; for (const e of this.edges()) { const h = e[1] === e[3], l = (h ? e[2] - e[0] : e[3] - e[1]) * S; for (let q = R(18, 40); q < l; q += R(30, 58)) { const a = e[0] * S + (h ? q : 0), b = e[1] * S + (h ? 0 : q); x.beginPath(); x.moveTo(a - (h ? 0 : 8), b - (h ? 8 : 0)); x.lineTo(a + (h ? 0 : 8), b + (h ? 8 : 0)); x.stroke(); } }
    // косяки дверей
    each((i, j, c) => { if (!'DGSW'.includes(c)) return; const v = this.vert(i, j); x.fillStyle = c === 'S' ? '#9f937c' : '#5a4a35'; for (const k of [0, 1]) { if (c === 'W' && P[j + (k ? 1 : -1)][i] === 'W') continue; v ? x.fillRect((i + .5) * S - 17, (j + k) * S - (k ? 13 : 1), 34, 14) : x.fillRect((i + k) * S - (k ? 13 : 1), (j + .5) * S - 17, 14, 34); } });
    x.globalCompositeOperation = 'overlay'; const nz = this.noise(256, 256, 91, 46), pt = x.createPattern(nz, 'repeat'); x.fillStyle = pt; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = 'source-over';
    return cv;
  },
  // дверь стоит поперёк прохода: вертикально, если ходят слева направо
  vert(i, j) { return this.open(i - 1, j) && this.open(i + 1, j); },
  // границы пола и породы, склеенные в длинные отрезки, в клетках
  edges() {
    if (this._e) return this._e; const P = this.plan, W = P[0].length, H = P.length, out = [];
    for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) { if (this.open(i, j) === this.open(i, j - 1)) continue; const a = i; while (i + 1 < W && this.open(i + 1, j) !== this.open(i + 1, j - 1) && this.open(i + 1, j) === this.open(a, j)) i++; out.push([a, j, i + 1, j]); }
    for (let i = 1; i < W; i++) for (let j = 0; j < H; j++) { if (this.open(i, j) === this.open(i - 1, j)) continue; const a = j; while (j + 1 < H && this.open(i, j + 1) !== this.open(i - 1, j + 1) && this.open(i, j + 1) === this.open(i, a)) j++; out.push([i, a, i, j + 1]); }
    return this._e = out;
  },
  async scene() {
    await Promise.all(['600 34px "Cormorant SC"'].map(f => document.fonts.load(f).catch(() => { }))); const cv = this.paint(), S = this.S;
    const blob = await new Promise(r => cv.toBlob(r, 'image/webp', .9)), a = await VT.assets.add(new File([blob], 'Склеп под часовней.webp', { type: 'image/webp' }), { kind: 'map' });
    const s = VT.newScene('Склеп под часовней', { img: a.ref, iw: cv.width, ih: cv.height, w: cv.width, h: cv.height, color: '#1d1a16', light: { dark: .9 }, fog: { mode: 'sight', seen: true } }); s.grid.a = .2;
    for (const e of this.edges()) { const id = uid(); s.walls[id] = { id, k: 'wall', x1: e[0] * S, y1: e[1] * S, x2: e[2] * S, y2: e[3] * S }; }
    const P = this.plan; for (let j = 0; j < P.length; j++) for (let i = 0; i < P[j].length; i++) {
      const c = P[j][i]; if (!'DGSW'.includes(c) || (c === 'W' && P[j - 1][i] === 'W')) continue; const id = uid(), v = this.vert(i, j), n = c === 'W' ? 2 : 1;
      s.walls[id] = { id, k: { D: 'door', W: 'door', G: 'gate', S: 'secret' }[c], st: 0, how: c === 'W' ? 'double' : c === 'G' || c === 'S' ? 'slide' : 'swing', ...(v ? { x1: (i + .5) * S, y1: j * S, x2: (i + .5) * S, y2: (j + n) * S } : { x1: i * S, y1: (j + .5) * S, x2: (i + 1) * S, y2: (j + .5) * S }) };
    }
    const L = (x, y, b, d, c, an, a = .6) => { const id = uid(); s.lights[id] = { id, x: x * S, y: y * S, b, d, c, an, a, on: true }; };
    L(2.35, 8.35, 15, 30, '#ff9a4a', 'torch'); L(7.65, 13.65, 15, 30, '#ff9a4a', 'torch'); L(12.35, 6.35, 15, 30, '#ff9a4a', 'torch'); L(20.65, 6.35, 15, 30, '#ff9a4a', 'torch'); L(12.35, 13.6, 15, 30, '#ff9a4a', 'torch'); L(20.65, 13.6, 15, 30, '#ff9a4a', 'torch');
    L(16.5, 11.5, 10, 25, '#7f8cff', 'magic', .85); L(7.1, 18.35, 10, 25, '#ffc27a', 'torch', .5); L(27.6, 3.2, 10, 30, '#4fe0c8', 'pulse', .8); L(27, 11, 5, 20, '#b06bff', 'pulse', .85);
    const Z = (x, y, k, r, v, o) => { const id = uid(); s.sounds[id] = { id, x: x * S, y: y * S, r, s: k, v, w: 'soft', t: '', on: true, ...o }; }; s.amb = { cave: .5 }; Z(27.6, 3.2, 'stream', 45, .6); Z(7.1, 18.35, 'fire', 30, .7); Z(27, 11, 'dread', 30, .8);
    return s;
  },
  mobs(s) {
    const S = this.S, V = d => ({ on: true, dark: d, blind: 0, tremor: 0, true: 0 }), put = (o, x, y) => { const t = VT.newToken({ x: x * S, y: y * S, ...o }); s.tokens[t.id] = t; return t; };
    put({ name: 'Лиара', img: 'i:hood:#4f8f7a', side: 'pc', hp: { cur: 31, max: 38, tmp: 5 }, ac: 14, spd: 30, vis: V(60) }, 4.5, 10.5); put({ name: 'Торгрим', img: 'i:horned-helmet:#a8763e', side: 'pc', hp: { cur: 44, max: 52, tmp: 0 }, ac: 18, spd: 25, vis: V(60) }, 4.5, 12.5); put({ name: 'Эмрис', img: 'i:spellbook:#6d5fb8', side: 'pc', hp: { cur: 9, max: 27, tmp: 0 }, ac: 12, spd: 30, vis: V(0), lum: { ...VT.LUM.torch }, cond: ['Отравлен'] }, 6.5, 11.5);
    put({ name: 'Скелет', img: 'i:skull:#8f8a7a', side: 'foe', hp: { cur: 13, max: 13, tmp: 0 }, ac: 14 }, 15.5, 8.5); put({ name: 'Скелет-лучник', img: 'i:bow:#8f8a7a', side: 'foe', hp: { cur: 9, max: 13, tmp: 0 }, ac: 14 }, 18.5, 9.5);
    put({ name: 'Огр-страж', img: 'i:orc:#6f8a4a', side: 'foe', n: 2, hp: { cur: 41, max: 68, tmp: 0 }, ac: 11 }, 17, 14); put({ name: 'Теневой волк', img: 'i:wolf:#5a5f78', side: 'foe', hp: { cur: 11, max: 11, tmp: 0 }, ac: 13, hid: true }, 26.5, 18.5); put({ name: 'Призрак', img: 'i:ghost:#6f9bb0', side: 'foe', hp: { cur: 45, max: 45, tmp: 0 }, ac: 11 }, 26.5, 10.5);
  },
};
