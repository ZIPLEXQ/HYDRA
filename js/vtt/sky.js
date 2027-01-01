/* Небо и свет: который час в мире, какого цвета небо, чем светят фишки и кто кого видит в темноте.
     w.time — минут с начала первого дня (полдень — 720). Часы двигает ведущий, в бою они идут сами, по шесть секунд за раунд.
     сцена.light = { sky: под открытым небом — темнота и цвет идут по часам, dark: 0…1 своя темнота; под небом она не даёт стать светлее }
     источник = { b, d: яркий и тусклый радиус, c: цвет, a: окраска, an: как живёт, w: угол луча, r: куда он смотрит, on,
                  veil: 'dark' | 'mist' — не свет, а завеса: тьма или туман, сквозь которые не видно }
     свет фишки t.lum — то же и till: до какой минуты горит, left: сколько останется, если погасить. Свет заклинаний живёт в эффектах: t.fx[].lum */
'use strict';
VT.I.dawn ||= '<path d="M3 18h18M6.500 21h11M7 18a5 5 0 0 1 10 0M12 3v6M9.500 5.500 12 3l2.500 2.500M3.500 12.500l2 1.200M20.500 12.500l-2 1.200"/>';
VT.I.dusk ||= '<path d="M3 18h18M6.500 21h11M7 18a5 5 0 0 1 10 0M12 3v6M9.500 6.500 12 9l2.500-2.500M3.500 12.500l2 1.200M20.500 12.500l-2 1.200"/>';
VT.I.mist ||= '<path d="M7 9.500A4.500 4.500 0 0 1 15.800 8a3.500 3.500 0 0 1 1.700 6.500M3 13h9M5 17h14M8 20.500h9"/>';
VT.I.dark ||= '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M12 7.500l5 9M12 12l2.500 7M12 4l7.500 11.500"/>';
VT.I.beam ||= '<path d="M4 9.500v5l3 1.500V8zM7 9l13-5M7 15l13 5M11.500 12H20"/>';

VT.sky = {
  // час, темнота, цвет, на который умножается карта; между строками одно перетекает в другое
  KEY: [[0, .82, [.287, .319, .426]], [4.6, .82, [.287, .319, .426]], [5.6, .58, [.52, .47, .62]], [6.5, .33, [.97, .83, .78]], [7.6, .1, [1.02, .93, .84]], [8.6, 0, [1, 1, 1]], [17, 0, [1, 1, 1]], [18.4, .1, [1.02, .93, .82]], [19.5, .33, [1, .78, .60]], [20.6, .57, [.61, .45, .58]], [21.8, .82, [.287, .319, .426]], [24, .82, [.287, .319, .426]]],
  MOON: [.58, [.45, .53, .76]], NIGHT: [.13, .17, .30],
  DIM: .25, DARK: .62,   // с какой темноты сумрак и с какой уже ничего не видно
  PRE: [['Рассвет', 6.5, 'dawn'], ['День', 12, 'sun'], ['Закат', 19.5, 'dusk'], ['Ночь', 23, 'moon']],
  now: () => VT.w?.time ?? 720,
  at(m, moon = VT.cfg('moon')) {
    const h = (m / 60 % 24 + 24) % 24, K = this.KEY; let i = 1; while (i < K.length - 1 && K[i][0] <= h) i++; const [a, b] = [K[i - 1], K[i]], p = clamp((h - a[0]) / (b[0] - a[0]), 0, 1); let d = VT.lerp(a[1], b[1], p), li = a[2].map((v, j) => VT.lerp(v, b[2][j], p));
    if (moon && d > this.MOON[0]) { d = this.MOON[0]; li = li.map((v, j) => Math.max(v, this.MOON[1][j] * .5 + v * .5)); } return { dark: d, li };
  },
  own(d) { return { dark: d, li: this.NIGHT.map(v => VT.lerp(1, v, d)) }; },
  // темнота и цвет сцены сейчас
  of(s) { const o = this.own(s.light.dark || 0); if (!s.light.sky) return o; const q = this.at(this.now()); return o.dark > q.dark ? { dark: o.dark, li: o.li.map((v, i) => Math.min(v, q.li[i])) } : q; },
  lit(s) { const d = this.of(s).dark; return d < this.DIM ? 1 : d < this.DARK ? .5 : 0; },

  /* ---------- часы ---------- */
  clock(m = this.now()) { m = Math.floor(m + .001); const h = Math.floor(m / 60) % 24; return { day: Math.floor(m / 1440) + 1, h, m: m % 60, txt: h + ':' + String(m % 60).padStart(2, '0') }; },
  part(m = this.now()) { const h = m / 60 % 24; return h < 5 || h >= 21 ? ['Ночь', 'moon'] : h < 8 ? ['Рассвет', 'dawn'] : h < 11 ? ['Утро', 'sun'] : h < 17.5 ? ['День', 'sun'] : ['Закат', 'dusk']; },
  span: n => n < 60 ? Math.round(n) + ' мин' : VT.fmtFt(n / 60) + ' ч',

  /* ---------- всё, что светит или скрывает на сцене ---------- pos: где фишка сейчас на экране */
  list(s, pos = t => t) {
    const out = []; for (const l of Object.values(s.lights)) if (l.on !== false) out.push({ id: l.id, x: l.x, y: l.y, l });
    for (const T of Object.values(s.traps || {})) if (T.glow && T.on && (VT.host ? T.seen !== false : true)) out.push(...VT.ground.lights(s, T));
    for (const t of Object.values(s.tokens)) {
      if (t.lum && t.lum.on !== false && (t.lum.d || t.lum.b)) { const p = pos(t); out.push({ id: t.id, x: p.x, y: p.y, l: t.lum, tok: t.id }); }
      for (const f of t.fx || []) if (f.lum) { const p = f.lum.x != null ? f.lum : pos(t); out.push({ id: t.id + '.' + f.id, x: p.x, y: p.y, l: f.lum, tok: t.id }); }
    }
    return out;
  },
  px: (s, ft) => ft / (s.grid.dist || 5) * s.grid.size,
  // попадает ли точка в луч: d — от источника до точки
  cone(l, dx, dy) { if (!l.w || l.w >= 360) return true; const a = (l.r || 0) * Math.PI / 180, r = Math.hypot(dx, dy) || 1; return (dx * Math.cos(a) + dy * Math.sin(a)) / r >= Math.cos(l.w * Math.PI / 360) - 1e-6; },
  // 2 — ярко, 1 — тускло, 0 — темно. L — готовый список источников
  light(s, x, y, L = this.list(s)) {
    let v = this.lit(s) * 2; if (v > 1) return v; const S = VT.sightOf(s);
    for (const q of L) { if (q.l.veil) continue; const dx = x - q.x, dy = y - q.y, r = Math.hypot(dx, dy), b = this.px(s, q.l.b || 0), d = Math.max(b, this.px(s, q.l.d || 0)); if (r > d || (v && r > b) || !this.cone(q.l, dx, dy) || (r > 1 && !S.clear(q.x, q.y, x, y))) continue; v = r <= b ? 2 : 1; if (v > 1) break; } return v;
  },
  // видит ли a цель t с расстояния d. null — неизвестно: зрение чужой фишки игроку не присылают
  sees(s, a, t, d, L = this.list(s)) {
    const v = a.vis; if (!v) return null; if ((v.blind || 0) >= d) return true; const T = (v.true || 0) >= d;
    for (const q of L) {
      if (!q.l.veil || (T && q.l.veil === 'dark')) continue; const R = this.px(s, q.l.d) - s.grid.size * .08, dx = t.x - a.x, dy = t.y - a.y, u = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), x = a.x + dx * u, y = a.y + dy * u, r = Math.hypot(x - q.x, y - q.y);
      if (r < R - 1 && (r < 1 || VT.sightOf(s).clear(q.x, q.y, x, y))) return false;
    }
    if (T || this.lit(s) > 0 || (v.dark || 0) >= d) return true; const h = (t.n || 1) * s.grid.size * .3; return [[0, 0], [h, 0], [-h, 0], [0, h], [0, -h]].some(([x, y]) => this.light(s, t.x + x, t.y + y, L) > 0);
  },

  /* ---------- свет в руках ---------- */
  LAMP: { candle: ['Свеча', 60], torch: ['Факел', 60], lantern: ['Фонарь', 360], beam: ['Луч', 360], spell: ['Свет', 60] },
  kind: l => l && (l.k || Object.keys(VT.LUM).find(k => VT.LUM[k].d === l.d && VT.LUM[k].c === l.c && (VT.LUM[k].w || 0) === (l.w || 0))) || '',
  // зажечь или погасить. Погашенный помнит, сколько ему осталось
  lamp(t, on, k) {
    const now = this.now(), old = t.lum, o = k && VT.LUM[k] ? { ...VT.LUM[k], ...(old?.r != null ? { r: old.r } : {}) } : { ...(old || VT.LUM.torch) }, K = o.k = k && VT.LUM[k] ? k : this.kind(o) || 'torch', full = VT.cfg('burn') ? this.LAMP[K]?.[1] : 0;
    o.on = !!on; if (on) { const left = k ? full : o.left > 0 ? o.left : full; if (full) o.till = Math.round((now + left) * 10) / 10; else delete o.till; delete o.left; } else { if (o.till != null) o.left = Math.max(0, Math.round((o.till - now) * 10) / 10); delete o.till; } return o;
  },
  // у кого догорело к этой минуте; x — VT.Tx
  burn(x, now) { for (const q of Object.values(x.s?.tokens || {})) { const l = q.lum; if (!l || l.on === false || l.till == null || l.till > now + .01) continue; const t = x.tok(q.id), K = this.kind(l); t.lum = { ...l, on: false, left: 0 }; delete t.lum.till; x.say(`${t.name}: ${{ candle: 'свеча догорела', torch: 'факел догорел', lantern: 'масло в фонаре кончилось', beam: 'масло в фонаре кончилось', spell: '«Свет» погас' }[K] || 'свет погас'}`); } },
  // новый раунд: шесть секунд
  round(x) { const now = Math.round((this.now() + .1) * 10) / 10; x.put('time', now); this.burn(x, now); },

  /* ---------- настройка света сцены: одна и та же в часах, в окне сцены и у инструмента «Свет» ---------- */
  sceneUI(s, big) { const U = VT.ui, l = s.light; return `${U.seg('light/sky', [['1', 'Под небом'], ['', 'В помещении']], l.sky ? '1' : '')}${U.rng('light/dark%', Math.round((l.dark || 0) * 100), 0, 100, 1, l.sky ? 'Пасмурно' : 'Темнота', '%')}${big ? `<p class="vhint">${l.sky ? 'Светлеет и темнеет по часам мира.' : 'От времени суток не зависит.'}</p>` : ''}`; },
  grad() { return this._g ||= 'linear-gradient(90deg,' + Array.from({ length: 49 }, (_, i) => { const h = i / 2, q = this.at(h * 60, false), d = q.dark / .82, top = [.36, .56, .80], warm = [.93, .49, .26], night = [.07, .09, .19], w = clamp(1 - Math.abs(q.dark - .36) / .34, 0, 1) * (q.dark > .01 ? 1 : 0), c = top.map((v, j) => VT.lerp(VT.lerp(v, night[j], d), h < 12 ? [.88, .56, .55][j] : warm[j], w * .85)); return `rgb(${c.map(v => Math.round(v * 255)).join()}) ${(h / 24 * 100).toFixed(1)}%`; }).join() + ')'; },
  btn() { const c = this.clock(), [n, i] = this.part(); if (!VT.host && !VT.cfg('clock')) return ''; const body = `${VT.i(i)}<b>${c.txt}</b>`; return VT.host ? `<button class="tp-clk" data-a="clock" data-menu data-tip="${n}, день ${c.day}" data-sub="Время суток и свет сцены" aria-label="Время суток">${body}</button>` : `<span class="tp-clk" data-tip="${n}, день ${c.day}">${body}</span>`; },
  open(b) {
    const S = this; let last = 0;
    const html = () => { const c = S.clock(), [n] = S.part(), m = S.now() % 1440, s = VT.s, cur = S.PRE.find(p => Math.abs(p[1] * 60 - m) < 1)?.[0]; return `<div class="vm-p ck"><div class="ck-t"><b>${c.txt}</b><span><i>${n}</i><small>День ${c.day}</small></span></div><label class="ck-s" style="--g:${S.grad()}"><input type="range" min="0" max="1439" step="5" value="${Math.round(m)}" data-set="tm" data-live aria-label="Время суток" class="${m >= 330 && m < 1230 ? 'sun' : 'moon'}"><span><i>0</i><i>6</i><i>12</i><i>18</i><i>24</i></span></label><div class="ck-q">${S.PRE.map(([t, h, i]) => `<button class="${t === cur ? 'on' : ''}" data-a="set" data-v="${h * 60}">${VT.i(i)}<span>${t}</span></button>`).join('')}</div>
      <h6>Прошло</h6><div class="ck-a">${[[10, '10 мин'], [60, '1 час'], [480, '8 часов']].map(([v, t]) => `<button class="vb sm" data-a="add" data-v="${v}" data-tip="Часы вперёд на ${t}" data-sub="${VT.cfg('burn') ? 'Факелы догорают, сроки эффектов истекают' : 'Сроки эффектов истекают'}">+${t}</button>`).join('')}</div>${U_sw(S)}
      ${s ? `<h6>Эта сцена</h6>${S.sceneUI(s, 1)}` : ''}</div>`; }, U_sw = () => VT.ui.sw('moon', VT.cfg('moon'), 'Лунные ночи', 'Ночью тускло, но видно');
    VT.ui.drop(b, html, { set: x => { S.to(+x.dataset.v); return 'keep'; }, add: x => { VT.act('time', { add: +x.dataset.v }); return 'keep'; } }, {
      w: 292, right: true, set(k, v, live) {
        if (k === 'tm') { if (live) { const c = S.clock(+v), p = S.part(+v), q = this.el; $('.ck-t b', q).textContent = c.txt; $('.ck-t i', q).textContent = p[0]; $('.ck-s input', q).className = v >= 330 && v < 1230 ? 'sun' : 'moon'; if (performance.now() - last < 140) return; last = performance.now(); } S.to(+v); }
        else if (k === 'moon') VT.patch([['cfg/moon', v]], { undo: 'лунные ночи' }); else VT.ui.setters.scene(k, v, live); if (!live) this.draw();
      },
    });
  },
  // переставить стрелки в пределах того же дня: время не проходит, факелы горят как горели
  to(m) { VT.act('time', { set: Math.floor(this.now() / 1440) * 1440 + clamp(m, 0, 1439) }); },
};
VT.ui.A.clock = b => VT.sky.open(b);

/* часы: add — прошло столько минут, set — просто переставить */
VT.acts.time = function ({ add, set }, by) {
  if (!VT.isGm(by)) return; const w = VT.w, S = VT.sky, was = S.now(), to = Math.max(0, Math.round((add != null ? was + +add : +set) * 10) / 10); if (!isFinite(to) || to === was) return; const fwd = add != null && to > was, grp = fwd ? 'time' + uid() : 'clock', undo = fwd ? 'прошло ' + S.span(to - was) : 'время суток', says = [];
  const opt = { undo, grp }; VT.patch([['time', to]], opt);
  for (const sid of Object.keys(w.scenes)) {
    const x = new VT.Tx(sid); if (fwd) { VT.fxs.pass(x, Math.round((to - was) * 10)); S.burn(x, to); } else for (const q of Object.values(x.s.tokens)) if (q.lum?.till != null) { const t = x.tok(q.id); t.lum = { ...t.lum, till: Math.round((t.lum.till + to - was) * 10) / 10 }; }
    if (x.done(undo, { grp })) says.push(...x.says);
  }
  if (fwd) { const x = new VT.Tx(w.active); VT.fxs.passHero(x, Math.round((to - was) * 10)); if (x.done(undo, { grp })) says.push(...x.says); [...new Set(says)].forEach(q => VT.chat.gm(q)); }
};
