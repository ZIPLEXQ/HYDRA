/* Встроенные звуки стола. Ни одного файла: каждый звук собирается на месте из шума и тонов, поэтому ничего не весит,
   не требует лицензий и не качается игрокам. Считает сам браузер в фоне (OfflineAudioContext), готовое лежит в памяти.
     ONE — короткие: { имя: [секунд, громкость, вариантов, рецепт] }
     AMB — фоновые: { имя: { n: название, i: значок, bed: [секунд, рецепт], ev: [события поверх фона] } }, фон закольцован без шва
     PADS — что ведущий включает кнопкой: [имя, название, значок]
   Рецепт получает кухню k: шумы, тона, фильтры, эхо. Уровни выравнивает bake(), в рецептах важны только соотношения. */
'use strict';
VT.tones = {
  SR: 44100, box: new Map(), nz: {},

  /* ================= кухня ================= */
  noise(type) {
    if (this.nz[type]) return this.nz[type]; const n = this.SR * 4, d = new Float32Array(n); let b = 0, p = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w;
      else if (type === 'brown') { b = (b + .02 * w) / 1.02; d[i] = b * 3.5; }
      else { p[0] = .99886 * p[0] + w * .0555179; p[1] = .99332 * p[1] + w * .0750759; p[2] = .969 * p[2] + w * .153852; p[3] = .8665 * p[3] + w * .3104856; p[4] = .55 * p[4] + w * .5329522; p[5] = -.7616 * p[5] - w * .016898; d[i] = (p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + w * .5362) * .11; p[6] = w * .115926; }
    }
    return this.nz[type] = d;
  },
  kit(c) {
    const T = this, R = (a, b) => a + Math.random() * (b - a), nb = {}, buf = t => nb[t] ||= (() => { const b = c.createBuffer(1, T.SR * 4, T.SR); b.copyToChannel(T.noise(t), 0); return b; })();
    const k = {
      c, R, out: c.destination, pick: L => L[Math.floor(Math.random() * L.length)],
      // соединить подряд, вернуть последний
      to(...L) { for (let i = 0; i < L.length - 1; i++) L[i].connect(L[i + 1]); return L[L.length - 1]; },
      g(v = 1) { const g = c.createGain(); g.gain.value = v; return g; },
      // ломаная громкости или частоты: [[секунда, значение], …]; exp — плавно для слуха
      env(p, L, exp) { p.setValueAtTime(L[0][1], L[0][0]); for (const [t, v] of L.slice(1)) exp ? p.exponentialRampToValueAtTime(Math.max(1e-4, v), t) : p.linearRampToValueAtTime(v, t); return p; },
      n(type = 'white', t = 0, d = 0) { const s = c.createBufferSource(); s.buffer = buf(type); s.loop = true; s.start(t, R(0, 3.5)); if (d) s.stop(t + d); return s; },
      o(type, f, t = 0, d = 0) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); if (d) o.stop(t + d); return o; },
      f(type, f, q = .7, gain = 0) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; },
      pan(v) { const p = c.createStereoPanner(); p.pan.value = v; return p; },
      // медленное случайное качание: шум, от которого оставлены частоты ниже fc; depth — размах
      wob(fc, depth) { const s = k.n('white'), g = k.g(depth / (.577 * Math.sqrt(fc * 1.57 / (T.SR / 2)))); k.to(s, k.f('lowpass', fc, .5), g); return g; },
      // эхо помещения: sec — сколько звучит, tone — ниже какой частоты
      rev(sec = 1, tone = 3000, wet = .3) {
        const n = Math.ceil(sec * T.SR), b = c.createBuffer(2, n, T.SR); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, a = .9 * (1 - t) ** 1.5 + .06; y += a * ((Math.random() * 2 - 1) * (1 - t) ** 2 * Math.exp(-4.5 * t) - y); d[i] = i < 300 ? 0 : y; } }
        const v = c.createConvolver(), i = k.g(1), w = k.g(wet * 3); v.buffer = b; i.connect(k.out); k.to(i, v, k.f('lowpass', tone, .4), w, k.out); return i;
      },
      soft(x = 2) { const s = c.createWaveShaper(), a = new Float32Array(513); for (let i = 0; i < 513; i++) a[i] = Math.tanh((i / 256 - 1) * x) / Math.tanh(x); s.curve = a; return s; },

      /* ---------- кирпичики ---------- */
      // удар: низкий тон, который быстро опускается
      thud(t, f0, f1, d, v, out) { const o = k.o('sine', f0, t, d + .02), g = k.g(0); k.env(o.frequency, [[t, f0], [t + d * .6, f1]], 1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(1e-4, t + d); k.to(o, g, out); },
      // всплеск шума с фильтром
      burst(t, d, type, f, q, v, out, nt = 'white', at = .001) { if (nt === 'white' && type !== 'highpass') v *= clamp((f / (type === 'bandpass' ? q : 1) * 7e-5) ** -.35, 1, 3.2); const s = k.n(nt, t, d + .02), g = k.g(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(1e-4, t + d); k.to(s, k.f(type, f, q), g, out); },
      // взмах: шум, у которого частота поднимается и падает
      swish(t, d, lo, hi, v, out, q = 1.1) { const s = k.n('white', t, d + .02), f = k.f('bandpass', lo, q), g = k.g(0); k.env(f.frequency, [[t, lo], [t + d * .5, hi], [t + d, lo * 1.3]], 1); k.env(g.gain, [[t, 0], [t + d * .45, v], [t + d, 0]]); k.to(s, f, g, out); },
      // звон: набор негармонических тонов [частота, громкость, секунд]
      ring(t, L, v, out, det = 1) { for (const [f, a, d] of L) { const o = k.o('sine', f * det, t, d + .02), g = k.g(0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * v, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + d); k.to(o, g, out); } },
      // мягкий колокольчик
      bell(t, f, d, v, out) { k.ring(t, [[f, 1, d], [f * 2.01, .28, d * .6], [f * 3.97, .09, d * .3]], v, out); },
      // треск: короткие щелчки вразнобой
      crackle(t, d, n, v, out) { for (let i = 0; i < n; i++) k.burst(t + R(0, d), R(.004, .018), 'bandpass', R(1100, 5200), R(1, 4), v * R(.15, 1) ** 2, out); },
      // пузырь: тон, быстро уходящий вверх
      blip(t, f0, f1, d, v, out) { const o = k.o('sine', f0, t, d + .02), g = k.g(0); k.env(o.frequency, [[t, f0], [t + d, f1]], 1); k.env(g.gain, [[t, 0], [t + d * .2, v], [t + d, 0]]); k.to(o, g, out); },
      // скрип дерева: прерывистое трение, пропущенное через отзвук доски
      creak(t, d, v, out, p = 1) {
        const s = k.o('sawtooth', 50 * p, t, d), g = k.g(0), m = k.g(0), w = k.wob(7, 9 * p), a = k.wob(13, .45); w.connect(s.frequency); k.env(s.frequency, [[t, 34 * p], [t + d * .35, 74 * p], [t + d * .7, 52 * p], [t + d, 88 * p]]);
        k.env(g.gain, [[t, 0], [t + d * .12, v], [t + d * .55, v * .55], [t + d * .8, v * .9], [t + d, 0]]); m.gain.value = .6; a.connect(m.gain); s.connect(m);
        for (const [f, q, l] of [[470, 8, 1], [930, 11, .8], [1620, 13, .55], [2550, 12, .3]]) k.to(m, k.f('bandpass', f * p ** .4, q), k.g(l), g); g.connect(out);
      },
      METAL: [[1730, 1, .09], [2950, .7, .07], [4480, .5, .05], [6120, .3, .04]],
    };
    return k;
  },
  // приготовить: peak — громкость по верхушкам, rms — по ощущению (для фона); loop — сколько секунд подмешать конца в начало
  async bake(sec, f, { rms = 0, peak = .85, loop = 0 } = {}) {
    const SR = this.SR, c = new OfflineAudioContext(2, Math.ceil((sec + loop) * SR), SR), k = this.kit(c); f(k, sec); let b = await c.startRendering();
    const n = Math.ceil(sec * SR), x = Math.ceil(loop * SR), L = [0, 1].map(i => b.getChannelData(i)); let top = 1e-6, sum = 0;
    if (x) { const q = c.createBuffer(2, n, SR); for (let ch = 0; ch < 2; ch++) { const s = L[ch], d = q.getChannelData(ch); d.set(s.subarray(0, n)); for (let i = 0; i < x; i++) { const a = i / x; d[i] = s[i] * Math.sqrt(a) + s[n + i] * Math.sqrt(1 - a); } L[ch] = d; } b = q; }
    for (const d of L) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > top) top = v; sum += d[i] * d[i]; }
    const now = Math.sqrt(sum / (2 * L[0].length)), m = rms ? Math.min(rms / (now || 1), .97 / top) : peak / top; for (const d of L) for (let i = 0; i < d.length; i++) d[i] *= m;
    if (!x) for (const d of L) for (let i = 0, e = Math.min(d.length, 900); i < e; i++) d[d.length - 1 - i] *= i / e;   // короткий звук не обрывается щелчком
    return b;
  },
  // готовый звук из памяти; вариантов несколько, чтобы подряд не звучало одинаково
  one(id) {
    const q = this.ONE[id]; if (!q) return null; const n = q[2] || 1; let L = this.box.get(id); if (!L) this.box.set(id, L = { b: [], p: null });
    if (L.b.length < n && !L.p) L.p = this.bake(q[0], q[3]).then(b => { L.b.push(b); }, e => console.warn('VT.tones', id, e)).finally(() => { L.p = null; });
    return L.b.length ? L.b[Math.floor(Math.random() * L.b.length)] : L.p.then(() => L.b[0] || null);
  },
  bed(id) { const k = 'bed:' + id, a = this.AMB[id]; if (!a) return null; let L = this.box.get(k); if (!L) this.box.set(k, L = this.bake(a.bed[0], a.bed[1], { rms: a.rms || .06, loop: 1.5 })); return L; },
  // разовые звуки, которые случаются поверх фона
  evs(id, e, i) { const k = `ev:${id}:${i}`; let L = this.box.get(k); if (!L) { L = { b: [], p: Promise.resolve() }; this.box.set(k, L); for (let j = 0; j < (e.n || 4); j++) L.p = L.p.then(() => this.bake(e.d, e.f)).then(b => { L.b.push(b); }); } return L; },

  /* ================= короткие звуки ================= */
  ONE: {
    /* кубы */
    dice: [.75, .5, 4, k => { const o = k.rev(.25, 3500, .12); let t = .01, s = .13; const n = 6 + Math.floor(k.R(0, 3)); for (let i = 0; i < n; i++) { const v = .35 + .65 * (1 - i / n); k.burst(t, k.R(.012, .028), 'bandpass', k.R(1900, 4300), 3, v, o); k.thud(t, k.R(300, 520), k.R(190, 260), .032, v * .3, o); if (k.R(0, 1) < .4) k.burst(t + k.R(.012, .03), .012, 'bandpass', k.R(2600, 5200), 4, v * .5, o); t += s * k.R(.75, 1.2); s *= .78; } }],
    /* удары */
    miss: [.36, .42, 3, k => { k.swish(0, .27, 330, 1700, .9, k.out, 1.4); k.swish(.03, .2, 1500, 3600, .16, k.out, 2); }],
    slash: [.75, .6, 3, k => { const o = k.rev(.4, 4000, .14); k.swish(0, .17, 700, 3600, .5, o); const t = .13; k.burst(t, .07, 'bandpass', 3000, .8, .8, o); k.thud(t, 175, 62, .15, .9, o); k.ring(t, [[2310, 1, .3], [3480, .7, .24], [5120, .5, .17], [6890, .3, .12]], .11, o, k.R(.94, 1.06)); }],
    pierce: [.5, .6, 3, k => { const o = k.rev(.3, 3500, .12); k.swish(0, .11, 1300, 5200, .4, o); const t = .09; k.burst(t, .022, 'highpass', 2400, .7, .9, o); k.thud(t, 230, 82, .11, .9, o); k.burst(t, .07, 'lowpass', 900, .7, .5, o); }],
    blunt: [.6, .7, 3, k => { const o = k.rev(.35, 2500, .15); k.swish(0, .14, 300, 1300, .35, o); const t = .11; k.thud(t, 130, 44, .26, 1, o); k.burst(t, .13, 'lowpass', 620, .7, .9, o); k.burst(t, .03, 'bandpass', 1500, 1.5, .55, o); }],
    crit: [1.5, .8, 2, k => { const o = k.rev(1.1, 3800, .3); k.swish(0, .13, 1200, 5600, .5, o); const t = .1; k.burst(t, .09, 'highpass', 1500, .7, .9, o); k.thud(t, 110, 34, .75, 1.2, o); k.thud(t + .01, 210, 70, .18, .7, o); k.ring(t, [[1960, 1, .7], [2940, .8, .6], [4130, .6, .45], [5730, .4, .3]], .14, o); }],
    fire: [1.3, .62, 2, k => { const s = k.n('brown', 0, 1.25), f = k.f('lowpass', 250, .6), g = k.g(0), m = k.g(.75), h = k.n('white', 0, 1.2), hg = k.g(0); k.env(f.frequency, [[0, 220], [.13, 2800], [.5, 1100], [1.2, 260]], 1); k.env(g.gain, [[0, 0], [.1, 1], [.4, .6], [1.2, 0]]); k.wob(11, .3).connect(m.gain); k.to(s, f, m, g, k.out); k.env(hg.gain, [[0, 0], [.08, .16], [.7, .02], [1.1, 0]]); k.to(h, k.f('bandpass', 2300, .7), hg, k.out); k.crackle(.1, .9, 22, .7, k.out); }],
    cold: [1.3, .5, 2, k => { const o = k.rev(.9, 7000, .3); k.burst(0, .05, 'highpass', 3000, .7, .6, o); for (let i = 0; i < 18; i++) { const t = k.R(0, .42), f = k.R(2500, 7400); k.ring(t, [[f, 1, k.R(.06, .3)], [f * 1.52, .4, .08]], k.R(.1, .34), o); } k.burst(.02, .65, 'highpass', 5200, .7, .16, o, 'white', .1); k.thud(0, 300, 120, .09, .5, o); }],
    bolt: [1.1, .6, 2, k => { const o = k.rev(.8, 5000, .2); k.burst(0, .06, 'highpass', 1400, .7, 1, o); const s = k.o('sawtooth', 88, 0, .62), sh = k.soft(6), g = k.g(0), q = k.g(0); k.wob(90, 45).connect(s.frequency); let t = .01; while (t < .6) { const on = k.R(.014, .05); g.gain.setValueAtTime(k.R(.25, .9) * (1 - t / .75), t); g.gain.setValueAtTime(.02, t + on); t += on + k.R(.008, .035); } g.gain.setValueAtTime(0, .61); k.to(s, sh, k.f('highpass', 900, .7), g, k.g(1.3), o); k.env(q.gain, [[0, .9], [.5, 0]]); k.to(k.n('white', 0, .5), k.f('bandpass', 5200, 1.2), q, g); k.thud(.01, 150, 60, .3, .4, o); }],
    sonic: [1.5, .7, 2, k => { const o = k.rev(1.2, 1800, .3); k.thud(0, 120, 40, .8, .9, o); k.burst(0, .7, 'lowpass', 900, .7, 1.3, o, 'brown', .004); k.burst(0, .4, 'bandpass', 520, .8, .6, o, 'pink'); k.burst(0, .05, 'bandpass', 900, .8, .7, o); k.ring(.01, [[620, .5, .5], [633, .5, .5]], .14, o); }],
    acid: [1.1, .46, 2, k => { const g = k.g(0), m = k.g(.5), s = k.n('white', 0, 1.05); k.wob(34, .4).connect(m.gain); k.env(g.gain, [[0, 0], [.05, .6], [.35, .38], [1.05, 0]]); k.to(s, k.f('bandpass', 4300, .6), m, g, k.out); k.burst(0, .09, 'bandpass', 900, 1.2, .55, k.out); for (let i = 0; i < 14; i++) { const t = k.R(.03, .85), f = k.R(260, 620); k.blip(t, f, f * k.R(1.8, 2.8), k.R(.025, .06), k.R(.12, .34), k.out); } }],
    poison: [1.1, .5, 2, k => { const o = k.rev(.5, 1800, .2); for (let i = 0; i < 13; i++) { const t = k.R(0, .8), f = k.R(130, 330); k.blip(t, f, f * k.R(1.7, 2.6), k.R(.05, .1), k.R(.3, .8), o); } k.burst(0, .9, 'bandpass', 1900, .8, .13, o, 'white', .15); }],
    necro: [2, .55, 1, k => { const o = k.rev(1.5, 1600, .4), f = k.f('lowpass', 900, 3), g = k.g(0); k.env(f.frequency, [[0, 260], [.5, 1000], [1.5, 170]], 1); k.env(g.gain, [[0, 0], [.42, .6], [.6, .42], [1.5, 0]]); for (const h of [98, 103.6, 146.8]) { const s = k.o('sawtooth', h, 0, 1.6); k.env(s.frequency, [[0, h * 1.12], [1.5, h * .68]], 1); k.to(s, k.g(.3), f); } k.to(f, g, o); k.burst(.1, 1.2, 'bandpass', 640, 5, .55, o, 'pink', .4); }],
    radiant: [2.3, .46, 1, k => { const o = k.rev(1.8, 7000, .4), m = k.g(.85); k.wob(7, .13).connect(m.gain); m.connect(o); [587.3, 880, 1174.7, 1480, 1760, 2637].forEach((f, i) => { const g = k.g(0), s = k.o(i < 2 ? 'triangle' : 'sine', f, 0, 2), t = i * .035; k.env(g.gain, [[t, 0], [t + .09, .34 / (1 + i * .5)], [1.9, 0]]); k.to(s, g, m); }); k.burst(0, 1, 'highpass', 6000, .7, .07, o, 'white', .2); }],
    psychic: [1.3, .46, 1, k => { const o = k.rev(.9, 3500, .3), g = k.g(0), am = k.g(0), l = k.o('sine', 6.5, 0, 1.2), ld = k.g(0), r = k.o('sine', 87, 0, 1.2); k.env(ld.gain, [[0, 5], [1.1, 70]]); l.connect(ld); r.connect(am.gain); for (const f of [322, 331, 648]) { const s = k.o('sine', f, 0, 1.2); ld.connect(s.frequency); k.to(s, k.g(f > 600 ? .3 : .6), am); } k.env(g.gain, [[0, 0], [.12, .8], [.7, .5], [1.15, 0]]); k.to(am, g, o); }],
    force: [.95, .62, 1, k => { const o = k.rev(.6, 3000, .22), s = k.n('pink', 0, .5), f = k.f('bandpass', 1400, 2.2), g = k.g(0); k.env(f.frequency, [[0, 2600], [.4, 260]], 1); k.env(g.gain, [[0, 0], [.02, 1.4], [.42, 0]]); k.to(s, f, g, o); k.thud(0, 320, 46, .42, 1, o); k.ring(0, [[880, .6, .3], [1330, .4, .25]], .25, o); }],
    heal: [2.2, .42, 1, k => { const o = k.rev(1.5, 6000, .34); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => k.bell(.02 + i * .075, f, 1.1 - i * .08, .5 - i * .05, o)); k.burst(0, 1.2, 'bandpass', 4200, .8, .05, o, 'white', .4); }],
    /* кто-то упал; герой потерял сознание */
    down: [.9, .6, 2, k => { const o = k.rev(.5, 1800, .2); k.thud(0, 150, 52, .3, .85, o); k.burst(0, .2, 'lowpass', 900, .7, .7, o); k.thud(.17, 105, 46, .22, .5, o); k.burst(.17, .12, 'lowpass', 900, .7, .35, o); k.burst(.24, .16, 'bandpass', 2600, 1, .12, o, 'white', .03); }],
    faint: [3.2, .6, 1, k => { const o = k.rev(2.2, 1500, .4); k.ring(.02, [[110, 1, 2.8], [130.8, .6, 2.4], [164.8, .4, 2], [220, .3, 1.5], [329.6, .1, .8]], .5, o); k.thud(0, 74, 40, .22, 1, o); k.thud(.3, 66, 38, .2, .7, o); k.thud(1.35, 70, 40, .22, .6, o); k.thud(1.66, 62, 38, .2, .4, o); }],
    /* двери */
    open: [1.15, .5, 3, k => { const o = k.rev(.5, 2600, .2); for (const t of [0, .055]) { k.burst(t, .016, 'bandpass', 2300, 5, .9, o); k.thud(t, 430, 260, .025, .4, o); } k.creak(.13, k.R(.6, .85), 1.1, o, k.R(.85, 1.2)); }],
    close: [.95, .6, 3, k => { const o = k.rev(.6, 2200, .24); k.creak(0, .24, .55, o, k.R(1, 1.25)); const t = .23; k.thud(t, 145, 58, .26, 1, o); k.burst(t, .09, 'lowpass', 1300, .7, .9, o); k.burst(t + .06, .016, 'bandpass', 2400, 5, .6, o); }],
    locked: [.55, .5, 2, k => { const o = k.rev(.35, 3500, .16); for (const t of [0, .085, .19, .26]) { k.ring(t, [[1850, 1, .05], [2760, .7, .045], [4100, .5, .035]], .4, o, k.R(.95, 1.05)); k.thud(t, 190, 130, .05, .7, o); k.burst(t, .014, 'bandpass', 1500, 2, .5, o); } }],
    gate: [1.5, .5, 2, k => { const o = k.rev(.8, 4000, .24), s = k.n('brown', 0, 1.2), g = k.g(0), m = k.g(.5); k.wob(22, .35).connect(m.gain); k.env(g.gain, [[0, 0], [.08, .5], [1, .4], [1.15, 0]]); k.to(s, k.f('bandpass', 420, .8), m, g, o); for (let i = 0; i < 12; i++) k.ring(.03 + i * .085 + k.R(0, .03), [[980, 1, .12], [1730, .8, .1], [2670, .5, .08], [3910, .35, .05]], k.R(.1, .24), o, k.R(.92, 1.08)); k.thud(1.13, 120, 60, .2, .9, o); k.ring(1.13, [[760, 1, .3], [1310, .7, .25], [2210, .5, .2]], .3, o); }],
    stone: [1.7, .6, 2, k => { const o = k.rev(.9, 1600, .24), m = k.g(.55), g = k.g(0); k.wob(19, .4).connect(m.gain); k.env(g.gain, [[0, 0], [.12, 1], [1.05, .85], [1.3, 0]]); k.to(k.n('brown', 0, 1.35), k.f('lowpass', 520, .7), m); k.to(k.n('pink', 0, 1.35), k.f('bandpass', 1700, 1.6), k.g(.22), m); k.to(m, g, o); k.thud(1.26, 90, 40, .3, 1, o); k.burst(1.26, .12, 'lowpass', 600, .7, .8, o); }],
    /* огонь */
    ignite: [.9, .42, 2, k => { const s = k.n('pink', 0, .7), f = k.f('bandpass', 300, .8), g = k.g(0); k.env(f.frequency, [[0, 280], [.16, 2000], [.65, 650]], 1); k.env(g.gain, [[0, 0], [.13, 1], [.3, .45], [.68, 0]]); k.to(s, f, g, k.out); k.crackle(.1, .7, 12, .6, k.out); }],
    snuff: [.5, .3, 2, k => { k.burst(0, .4, 'bandpass', 2700, .7, .4, k.out, 'white', .02); k.swish(0, .16, 500, 1400, .5, k.out); }],
    /* стол */
    turn: [1.9, .42, 1, k => { const o = k.rev(1.2, 5000, .3); k.bell(0, 587.3, 1, .6, o); k.bell(.14, 880, 1.3, .7, o); }],
    round: [1.4, .55, 1, k => { const o = k.rev(1, 1200, .3); k.thud(0, 128, 68, .5, .9, o); k.thud(0, 232, 150, .16, .3, o); k.burst(0, .16, 'lowpass', 600, .7, .8, o); k.burst(0, .02, 'bandpass', 1400, 1, .2, o); }],
    // телепорт: один короткий вдох воздуха
    warp: [.34, .42, 2, k => { k.swish(0, .28, 420, 2900, .8, k.out, .9); k.blip(.03, 260, 980, .2, .45, k.out); }],
    ping: [.8, .36, 1, k => { const o = k.rev(.5, 6000, .22); k.bell(0, 1318.5, .35, .7, o); k.bell(.13, 1318.5, .3, .3, o); }],
    msg: [.3, .3, 1, k => { k.ring(0, [[698, 1, .09], [1396, .2, .04]], .7, k.out); k.ring(.075, [[932, 1, .12], [1864, .2, .05]], .7, k.out); }],
    step: [.16, .17, 5, k => { k.thud(0, k.R(85, 120), 55, .07, .9, k.out); k.burst(0, .05, 'lowpass', k.R(500, 950), .7, .7, k.out); k.burst(.022, .03, 'bandpass', k.R(1600, 3000), 1, .12, k.out); }],
    paper: [.5, .4, 2, k => { k.swish(0, .2, 1500, 4600, .7, k.out, .7); k.swish(.17, .2, 1100, 3400, .5, k.out, .7); k.crackle(.05, .3, 8, .25, k.out); }],

    /* ---------- быстрые звуки ведущего ---------- */
    thunder: [7, .9, 2, k => { const o = k.rev(2.6, 1100, .35); let t = .02; for (let i = 0; i < 5; i++) { k.burst(t, k.R(.06, .2), 'bandpass', k.R(700, 1900), .6, .8 / (1 + i * .5), o); t += k.R(.05, .22); } const m = k.g(.55), g = k.g(0), f = k.f('lowpass', 420, .5); k.wob(2.6, .4).connect(m.gain); k.env(f.frequency, [[0, 2200], [1, 720], [2.6, 380], [6, 110]], 1); k.env(g.gain, [[0, 0], [.08, 1.3], [.9, 1], [2.6, .55], [6.4, 0]]); k.to(k.n('brown', 0, 6.5), f, m, g, o); k.thud(.03, 78, 30, 1.5, .6, o); }],
    wolf: [6, .5, 2, k => {
      const o = k.rev(2.8, 2200, .55), howl = (t, p, v) => { const F = [[t, 330 * p], [t + .45, 590 * p], [t + .8, 640 * p], [t + 2, 612 * p], [t + 2.7, 400 * p]], vib = k.o('sine', 5.2, t, 2.9), vd = k.g(0); k.env(vd.gain, [[t, 0], [t + 1, 7], [t + 2.4, 13]]); vib.connect(vd); const g = k.g(0), lp = k.f('lowpass', 1900, .6); k.env(g.gain, [[t, 0], [t + .3, v], [t + 1.9, v * .85], [t + 2.75, 0]]); [[1, 1], [2, .34], [3, .16], [4, .05]].forEach(([h, a]) => { const s = k.o('sine', 300, t, 2.9); k.env(s.frequency, F.map(([x, y]) => [x, y * h]), 1); const q = k.g(h); vd.connect(q); q.connect(s.frequency); k.to(s, k.g(a), lp); }); const b = k.f('bandpass', 620 * p, 6); k.to(k.n('pink', t, 2.8), b, k.g(.5), lp); k.to(lp, g, o); };
      howl(0, 1, .7); howl(k.R(1.1, 1.7), k.R(.78, .86), .28);
    }],
    roar: [3.6, .8, 2, k => { const o = k.rev(1.6, 1800, .3), sh = k.soft(3.5), s = k.o('sawtooth', 70, 0, 2.3), am = k.g(.6), l = k.o('sine', 27, 0, 2.3), g = k.g(0); k.wob(12, 12).connect(s.frequency); k.env(s.frequency, [[0, 58], [.4, 98], [1.3, 76], [2.2, 42]]); k.env(l.frequency, [[0, 31], [2.2, 19]]); k.to(l, k.g(.4), am.gain); s.connect(am); k.to(k.n('brown', 0, 2.3), k.g(.8), am); k.to(k.n('pink', 0, 2.3), k.f('bandpass', 1500, .8), k.g(.5), am); am.connect(sh); k.env(g.gain, [[0, 0], [.2, 1], [1.2, .85], [2.25, 0]]); for (const [f, q, a] of [[190, 1.4, 1], [430, 3, 1], [900, 3.5, .6], [2100, 3, .25]]) k.to(sh, k.f('bandpass', f, q), k.g(a), g); g.connect(o); }],
    knock: [1.3, .7, 2, k => { const o = k.rev(.6, 2400, .22); for (const t of [.01, .25, .48]) { const d = k.R(.95, 1.05); k.thud(t, 220 * d, 150 * d, .08, 1, o); k.ring(t, [[385, 1, .07], [620, .6, .05], [1040, .3, .03]], .5, o, d); k.burst(t, .014, 'bandpass', 1500, 1.2, .7, o); } }],
    creak: [2.6, .55, 2, k => { const o = k.rev(.9, 2400, .28); k.creak(0, 1.15, 1, o, .8); k.creak(1.3, .8, .8, o, 1.15); }],
    bell: [8, .7, 1, k => { const o = k.rev(2.6, 3500, .22), f = 196; k.ring(.01, [[.5, .55, 7.5], [1, .75, 6], [1.183, .6, 4], [1.506, .35, 3.2], [2, .6, 2.8], [2.514, .22, 2], [2.662, .2, 1.8], [3.011, .16, 1.3], [4.166, .12, .9], [5.43, .08, .5]].map(([r, a, d]) => [f * r, a, d]), .6, o); k.ring(.01, [[f * 1.003, .3, 5], [f * 2.006, .25, 2.4]], .5, o); k.burst(.01, .03, 'bandpass', 2200, 1, .4, o); }],
    horn: [5.2, .62, 1, k => { const o = k.rev(2.6, 2200, .42), note = (t, d, f, v) => { const lp = k.f('lowpass', 400, 1.2), g = k.g(0), vb = k.o('sine', 5, t, d + .1), vd = k.g(0); k.env(lp.frequency, [[t, 320], [t + .14, 1900], [t + d * .5, 1350], [t + d, 420]], 1); k.env(vd.gain, [[t, 0], [t + d, 3]]); vb.connect(vd); k.env(g.gain, [[t, 0], [t + .09, v], [t + .25, v * .8], [t + d - .2, v * .72], [t + d, 0]]); for (const q of [.997, 1, 1.004]) { const s = k.o('sawtooth', f * q, t, d + .05); k.env(s.frequency, [[t, f * q * .965], [t + .09, f * q]]); vd.connect(s.frequency); k.to(s, k.g(.3), lp); } k.to(lp, g, o); }; note(0, .6, 146.8, .8); note(.66, 2.5, 220, 1); }],
    boom: [4.2, .9, 2, k => { const o = k.rev(2.2, 1700, .34), sh = k.soft(2.2); sh.connect(o); k.thud(0, 96, 24, 1.6, 1.3, sh); const f = k.f('lowpass', 4000, .6), g = k.g(0); k.env(f.frequency, [[0, 5200], [.25, 1300], [1.8, 130]], 1); k.env(g.gain, [[0, 0], [.006, 1.5], [.35, .8], [2, 0]]); k.to(k.n('white', 0, 2.1), f, g, sh); k.crackle(.35, 1.8, 30, .35, o); }],
    glass: [1.5, .55, 2, k => { const o = k.rev(.5, 8000, .16); k.burst(0, .1, 'highpass', 3800, .7, .9, o); for (let i = 0; i < 32; i++) { const t = k.R(0, 1) ** 1.8 * .85, f = k.R(2400, 9400); k.ring(t, [[f, 1, k.R(.03, .24)], [f * 1.37, .5, .05]], k.R(.08, .4) * (1 - t * .6), o); } }],
    chain: [2, .5, 2, k => { const o = k.rev(.7, 5000, .2); let t = .02; while (t < 1.6) { k.ring(t, k.METAL, k.R(.15, .6), o, k.R(.8, 1.2)); if (k.R(0, 1) < .5) k.burst(t, .012, 'bandpass', k.R(2000, 4000), 2, .3, o); t += k.R(.025, .15); } }],
    coins: [1.6, .46, 2, k => { const o = k.rev(.35, 8000, .12); let t = .02, s = .05; for (let i = 0; i < 15; i++) { k.ring(t, [[3920, 1, .16], [5870, .7, .13], [7940, .45, .09]], k.R(.2, .6), o, k.R(.9, 1.1)); k.burst(t, .006, 'highpass', 4000, .7, .3, o); t += s * k.R(.4, 1.8); s *= 1.08; } }],
    heart: [4.2, .8, 1, k => { const o = k.f('lowpass', 620, .5); o.connect(k.out); for (let i = 0; i < 4; i++) { const t = .03 + i * 1.02; k.thud(t, 108, 52, .17, 1, o); k.thud(t, 190, 96, .07, .35, o); k.burst(t, .05, 'lowpass', 320, .7, .5, o); k.thud(t + .29, 92, 50, .14, .66, o); k.thud(t + .29, 165, 90, .05, .2, o); } }],
    magic: [3.6, .44, 2, k => { const o = k.rev(2.4, 7500, .45), S = [587.3, 698.5, 784, 880, 1046.5, 1174.7, 1396.9, 1568, 1760, 2093, 2349]; for (let i = 0; i < 20; i++) { const u = i / 20; k.bell(u * 1.3 + k.R(0, .05), S[Math.min(S.length - 1, Math.floor(u * 9 + k.R(0, 3)))], k.R(.4, 1), k.R(.14, .4), o); } const f = k.f('bandpass', 900, 2), g = k.g(0); k.env(f.frequency, [[0, 700], [1.5, 6500]], 1); k.env(g.gain, [[0, 0], [1, .22], [1.9, 0]]); k.to(k.n('white', 0, 2), f, g, o); }],
    drums: [5.2, .8, 1, k => { const o = k.rev(1.5, 1400, .3), hit = (t, v, p = 1) => { k.thud(t, 128 * p, 64 * p, .45, v * .85, o); k.thud(t, 236 * p, 150 * p, .14, v * .35, o); k.burst(t, .12, 'lowpass', 750, .7, v * .7, o); k.burst(t, .016, 'bandpass', 1300, 1, v * .2, o); }; for (const b of [0, 2.2]) for (const [t, v, p] of [[0, 1, 1], [.55, .55, 1.25], [.825, .6, 1.25], [1.1, .95, 1], [1.65, .5, 1.25], [1.79, .45, 1.25], [1.925, .6, 1.25]]) hit(.02 + b + t, v, p); hit(4.42, 1.1, .95); }],
  },
  PADS: [['thunder', 'Гром', 'storm'], ['knock', 'Стук в дверь', 'door'], ['wolf', 'Вой волка', 'wolf'], ['roar', 'Рык', 'roar'], ['bell', 'Колокол', 'bellc'], ['horn', 'Рог', 'horn'], ['boom', 'Взрыв', 'burst'], ['creak', 'Скрип', 'dooropen'], ['glass', 'Стекло', 'glassb'], ['chain', 'Цепи', 'link'], ['coins', 'Монеты', 'coins'], ['heart', 'Сердце', 'heart'], ['magic', 'Чары', 'spark'], ['drums', 'Барабаны', 'drum']],

  /* ================= фон ================= */
  // ev: { d: секунд, n: вариантов, every: [от, до] секунд между, v: [тише, громче], r: [темп], pan: разброс по сторонам, f: рецепт }
  AMB: {
    rain: { n: 'Дождь', i: 'rain', rms: .06, bed: [9, k => { for (const p of [-1, 1]) { const o = k.pan(p * .85), m = k.g(.8); k.wob(.5, .1).connect(m.gain); k.to(m, o, k.out); k.to(k.n('white'), k.f('highpass', 1100, .5), k.f('lowpass', 8200, .5), k.g(.34), m); k.to(k.n('pink'), k.f('lowpass', 900, .5), k.g(.4), m); } }],
      ev: [{ d: .07, n: 8, every: [.03, .16], v: [.03, .16], r: [.8, 1.3], pan: .9, f: k => { const f = k.R(1100, 2900); k.blip(0, f, f * .8, k.R(.01, .025), .7, k.out); k.burst(0, .012, 'bandpass', f * 1.6, 2, .5, k.out); } }] },
    storm: { n: 'Гроза', i: 'storm', rms: .075, bed: [14, k => { for (const p of [-1, 1]) { const o = k.pan(p * .85), m = k.g(.8), w = k.f('bandpass', 380, .9), wg = k.g(.5); k.wob(.6, .16).connect(m.gain); k.to(m, o, k.out); k.to(k.n('white'), k.f('highpass', 800, .5), k.f('lowpass', 7200, .5), k.g(.36), m); k.to(k.n('pink'), k.f('lowpass', 1000, .5), k.g(.5), m); k.wob(.3, 120).connect(w.frequency); k.wob(.35, .3).connect(wg.gain); k.to(k.n('pink'), w, wg, o); } }],
      ev: [{ one: 'thunder', every: [11, 34], v: [.5, 1.3], r: [.75, 1.05], pan: .6 }] },
    wind: { n: 'Ветер', i: 'wind', rms: .05, bed: [18, k => { for (const p of [-1, 1]) { const o = k.pan(p * .8), a = k.f('bandpass', 360, .9), ag = k.g(.8), b = k.f('bandpass', 980, 7), bg = k.g(.18); k.wob(.22, 150).connect(a.frequency); k.wob(.3, .42).connect(ag.gain); k.wob(.18, 260).connect(b.frequency); k.wob(.25, .16).connect(bg.gain); k.to(k.n('pink'), a, ag, o, k.out); k.to(k.n('pink'), b, bg, o); k.to(k.n('brown'), k.f('lowpass', 150, .5), k.g(.25), o); } }] },
    fire: { n: 'Костёр', i: 'fire', rms: .035, bed: [7, k => { for (const p of [-1, 1]) { const o = k.pan(p * .5), m = k.g(.6); k.wob(6, .25).connect(m.gain); k.to(k.n('brown'), k.f('lowpass', 420, .6), m, o, k.out); const h = k.g(.45); k.wob(9, .22).connect(h.gain); k.to(k.n('pink'), k.f('bandpass', 900, .5), h, o); } }],
      ev: [{ d: .06, n: 10, every: [.02, .3], v: [.03, .42], r: [.7, 1.4], pan: .45, f: k => { k.burst(0, k.R(.004, .02), 'bandpass', k.R(1100, 5200), k.R(1, 4), 1, k.out); if (k.R(0, 1) < .4) k.burst(k.R(.01, .03), .006, 'bandpass', k.R(2000, 6000), 3, .6, k.out); } }, { d: .16, n: 4, every: [1.6, 6], v: [.3, .7], r: [.8, 1.2], pan: .35, f: k => { k.thud(0, k.R(240, 380), 130, .05, .7, k.out); k.burst(0, .035, 'bandpass', k.R(900, 2000), 1, 1, k.out); k.crackle(.02, .1, 4, .5, k.out); } }] },
    stream: { n: 'Ручей', i: 'stream', rms: .05, bed: [9, k => { for (const p of [-1, 1]) { const o = k.pan(p * .7), a = k.g(.7), b = k.g(.3); k.wob(3, .18).connect(a.gain); k.wob(7, .13).connect(b.gain); k.to(k.n('pink'), k.f('bandpass', 720, .7), a, o, k.out); k.to(k.n('pink'), k.f('bandpass', 2300, .9), b, o); } for (let i = 0; i < 90; i++) { const t = k.R(0, 10.4), f = k.R(380, 1100), pn = k.pan(k.R(-.7, .7)); pn.connect(k.out); k.blip(t, f, f * k.R(1.3, 2), k.R(.03, .08), k.R(.03, .13), pn); } }],
      ev: [{ d: .11, n: 8, every: [.05, .3], v: [.04, .18], r: [.7, 1.4], pan: .6, f: k => { const f = k.R(420, 1250); k.blip(0, f, f * k.R(1.4, 2.2), k.R(.03, .08), .8, k.out); } }] },
    sea: { n: 'Море', i: 'sea', rms: .06, bed: [26, k => { for (const p of [-1, 1]) { const o = k.pan(p * .75); o.connect(k.out); k.to(k.n('brown'), k.f('lowpass', 210, .5), k.g(.28), o); for (let i = 0; i < 4; i++) { const t = i * 8.6 + (p > 0 ? .5 : 0) + k.R(0, .5), d = 7.6, s = k.n('pink'), f = k.f('lowpass', 300, .5), g = k.g(0), v = k.R(.7, 1.05); k.env(f.frequency, [[t, 320], [t + d * .42, 2600], [t + d * .6, 1500], [t + d, 380]], 1); k.env(g.gain, [[t, 0], [t + d * .28, v * .35], [t + d * .44, v], [t + d * .62, v * .45], [t + d, 0]]); k.to(s, f, g, o); const h = k.g(0); k.env(h.gain, [[t + d * .38, 0], [t + d * .48, v * .14], [t + d * .9, 0]]); k.to(k.n('white'), k.f('highpass', 3200, .5), h, o); } } }] },
    cave: { n: 'Пещера', i: 'cave', rms: .032, bed: [16, k => { for (const p of [-1, 1]) { const o = k.pan(p * .7), a = k.g(.8); o.connect(k.out); k.to(k.n('brown'), k.f('lowpass', 170, .6), k.g(.3), o); k.wob(.25, .3).connect(a.gain); k.to(k.n('pink'), k.f('bandpass', 380, 1.1), a, o); } for (const [f, v] of [[55, .09], [55.4, .08], [82.6, .045]]) { const g = k.g(v); k.wob(.15, v * .4).connect(g.gain); k.to(k.o('sine', f), g, k.out); } }],
      ev: [{ d: 3, n: 6, every: [.9, 4.5], v: [.08, .5], r: [.75, 1.3], pan: .9, f: k => { const o = k.rev(2.8, 4200, .5), f = k.R(900, 1500); k.blip(0, f, f * 1.9, .028, .8, o); k.ring(.02, [[f * 1.9, 1, .09]], .5, o); if (k.R(0, 1) < .35) k.blip(k.R(.1, .24), f * 1.2, f * 2.1, .02, .3, o); } }, { d: 2.6, n: 3, every: [18, 50], v: [.1, .3], r: [.8, 1.1], pan: .9, f: k => { const o = k.rev(2.2, 2200, .5); let t = .02; for (let i = 0; i < 6; i++) { k.burst(t, .02, 'bandpass', k.R(900, 2400), 3, .8 - i * .1, o); k.thud(t, 260, 160, .03, .4, o); t += k.R(.06, .2); } } }] },
    night: { n: 'Ночь', i: 'moon', rms: .026, bed: [13, k => { for (const p of [-1, 1]) { const o = k.pan(p * .7), g = k.g(.16); o.connect(k.out); k.wob(.3, .06).connect(g.gain); k.to(k.n('pink'), k.f('bandpass', 420, .6), g, o); } for (const [f, per, n, pn, v] of [[4320, .62, 3, -.55, .13], [4610, .74, 4, .6, .1], [3880, .97, 3, .1, .055]]) { const s = k.o('sine', f), g = k.g(0), o = k.pan(pn); k.to(s, g, o, k.out); for (let t = k.R(0, per); t < 14.3; t += per * k.R(.94, 1.08)) { if (k.R(0, 1) < .07) { t += per * 2; continue; } for (let i = 0; i < n; i++) { const a = t + i * .036; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v, a + .007); g.gain.linearRampToValueAtTime(v * .8, a + .017); g.gain.linearRampToValueAtTime(0, a + .025); } } } }],
      ev: [{ d: 3.4, n: 2, every: [16, 48], v: [.12, .35], r: [.9, 1.08], pan: .9, f: k => { const o = k.rev(2, 1600, .5), hoo = (t, d, f, v) => { const s = k.o('sine', f, t, d + .05), g = k.g(0), h = k.o('sine', f * 2, t, d + .05); k.env(s.frequency, [[t, f * .93], [t + d * .3, f], [t + d, f * .9]]); k.env(g.gain, [[t, 0], [t + d * .25, v], [t + d * .7, v * .8], [t + d, 0]]); k.to(s, g, o); k.to(h, k.g(.1), g); k.burst(t, d, 'bandpass', f, 6, v * .2, o, 'pink', d * .3); }; hoo(0, .34, 372, .8); hoo(.62, .15, 384, .6); hoo(.84, .15, 384, .6); hoo(1.12, .55, 366, .9); } }] },
    forest: { n: 'Лес', i: 'tree', rms: .024, bed: [15, k => { for (const p of [-1, 1]) { const o = k.pan(p * .85), g = k.g(.5), q = k.g(.25); o.connect(k.out); k.wob(.28, .2).connect(g.gain); k.to(k.n('pink'), k.f('highpass', 1300, .5), k.f('lowpass', 5600, .5), g, o); k.wob(.2, .1).connect(q.gain); k.to(k.n('pink'), k.f('bandpass', 380, .7), q, o); } }],
      ev: [{ d: 1.7, n: 9, every: [.5, 3.6], v: [.05, .34], r: [.88, 1.14], pan: .95, f: k => {
        const o = k.rev(.9, 7000, .24), note = (t, d, a, b, c, v) => { const s = k.o('sine', a, t, d + .02), g = k.g(0); k.env(s.frequency, [[t, a], [t + d * .5, b], [t + d, c]], 1); k.env(g.gain, [[t, 0], [t + d * .18, v], [t + d * .75, v * .8], [t + d, 0]]); k.to(s, g, o); }, w = Math.floor(k.R(0, 5)), f = k.R(2700, 4600); let t = .01;
        if (w === 0) for (let i = 0; i < 2 + k.R(0, 3); i++) { note(t, .11, f * 1.25, f, f * .86, .7); t += .19; }
        else if (w === 1) for (let i = 0; i < 9 + k.R(0, 6); i++) { note(t, .035, f * .9, f * 1.18, f, .55); t += .062; }
        else if (w === 2) { note(t, .22, f * .8, f * .95, f * .93, .7); note(t + .28, .3, f * .7, f * .72, f * .66, .7); }
        else if (w === 3) for (let i = 0; i < 4; i++) { const q = f * k.pick([.75, .85, 1, 1.12]); note(t, k.R(.07, .15), q, q * k.R(.85, 1.25), q * k.R(.85, 1.15), .65); t += k.R(.12, .2); }
        else for (let i = 0; i < 3; i++) { note(t, .07, f, f * 1.35, f * 1.05, .7); note(t + .09, .05, f * 1.2, f * .9, f * .85, .5); t += .24; }
      } }] },
    tavern: { n: 'Таверна', i: 'mug', rms: .05, bed: [15, k => {
      const room = k.f('lowpass', 1700, .5), hall = k.rev(.8, 1800, .3); room.connect(hall);
      for (let v = 0; v < 12; v++) {
        const man = v % 3 > 0, f0 = man ? k.R(88, 135) : k.R(165, 225), s = k.o('sawtooth', f0), a = k.f('bandpass', 520, 4), b = k.f('bandpass', 1300, 6), g = k.g(0), o = k.pan(k.R(-.9, .9)), far = k.R(.25, 1); k.to(s, k.f('lowpass', 900, .5), a); s.connect(b); k.to(a, k.g(1), g); k.to(b, k.g(.5), g); k.to(k.n('pink'), k.f('bandpass', 2300, 1), k.g(.07), g); k.to(g, k.g(far * .5), o, room);
        let t = k.R(0, 2.4); while (t < 16.5) { const words = 3 + Math.floor(k.R(0, 11)), up = k.R(.95, 1.2); for (let i = 0; i < words; i++) { const d = k.R(.09, .24), e = k.pick([[320, 2200], [440, 1850], [640, 1180], [520, 950], [340, 800], [720, 1400]]); a.frequency.setTargetAtTime(e[0], t, .02); b.frequency.setTargetAtTime(e[1], t, .02); s.frequency.setTargetAtTime(f0 * up * (1.12 - i / words * .25) * k.R(.94, 1.08), t, .03); g.gain.setTargetAtTime(k.R(.4, 1), t, .018); g.gain.setTargetAtTime(.02, t + d * .72, .022); t += d; } t += k.R(.4, 2.8); }
      }
      k.to(k.n('pink'), k.f('bandpass', 420, .6), k.g(.05), hall);
    }],
      ev: [{ d: .7, n: 5, every: [1.6, 7], v: [.05, .24], r: [.85, 1.2], pan: .9, f: k => { const o = k.rev(.5, 5000, .3), f = k.R(1500, 2500); k.ring(0, [[f, 1, .22], [f * 2.43, .5, .14], [f * 3.9, .3, .08]], .6, o); if (k.R(0, 1) < .5) k.ring(k.R(.03, .09), [[f * 1.13, 1, .18], [f * 2.7, .5, .1]], .4, o); } }, { d: .5, n: 4, every: [4, 13], v: [.1, .3], r: [.8, 1.2], pan: .9, f: k => { const o = k.rev(.4, 1600, .3); k.thud(0, k.R(130, 190), 80, .12, 1, o); k.burst(0, .05, 'lowpass', 900, .7, .6, o); } }] },
    forge: { n: 'Кузница', i: 'anvil', rms: .04, bed: [13.2, k => { for (const p of [-1, 1]) { const o = k.pan(p * .5), m = k.g(.5); o.connect(k.out); k.wob(6, .2).connect(m.gain); k.to(k.n('brown'), k.f('lowpass', 420, .6), k.g(.6), m, o); const g = k.g(0), f = k.f('bandpass', 700, .7); for (let t = 0; t < 15; t += 3.3) { k.env(g.gain, [[t, .05], [t + 1, 1], [t + 1.5, .25], [t + 3.25, .05]]); k.env(f.frequency, [[t, 420], [t + 1, 1100], [t + 1.6, 480], [t + 3.25, 420]], 1); } k.to(k.n('pink'), f, g, o); } }],
      ev: [{ d: 1.3, n: 5, every: [.62, .72], gap: .2, v: [.28, .6], r: [.97, 1.03], pan: .15, f: k => { const o = k.rev(.8, 6000, .22), d = k.R(.985, 1.015); k.ring(0, [[1180, .8, .5], [2730, 1, .62], [4020, .7, .44], [5610, .5, .3], [7340, .3, .2]], .5, o, d); k.burst(0, .012, 'highpass', 2500, .7, .7, o); k.thud(0, 190, 110, .06, .6, o); } }, { d: .06, n: 6, every: [.05, .5], v: [.03, .25], r: [.7, 1.4], pan: .4, f: k => k.burst(0, k.R(.004, .018), 'bandpass', k.R(1200, 5000), 2, 1, k.out) }] },
    dread: { n: 'Жуть', i: 'dread', rms: .05, bed: [22, k => { const lp = k.f('lowpass', 300, 1.6); k.wob(.12, 110).connect(lp.frequency); for (const [f, v] of [[41.2, .5], [41.55, .5], [61.9, .3], [62.3, .25]]) k.to(k.o('sawtooth', f), k.g(v), lp); lp.connect(k.out); for (const [f, p, v] of [[622.3, -.7, .05], [624.5, .7, .05], [659.3, 0, .035], [932.3, .3, .03]]) { const g = k.g(v), o = k.pan(p); k.wob(.14, v * .9).connect(g.gain); k.to(k.o('sine', f), g, o, k.out); } for (const p of [-1, 1]) { const f = k.f('bandpass', 560, 5), g = k.g(.5); k.wob(.16, 200).connect(f.frequency); k.wob(.2, .36).connect(g.gain); k.to(k.n('pink'), f, g, k.pan(p * .8), k.out); } }],
      ev: [{ d: 4, n: 3, every: [7, 17], v: [.12, .35], r: [.8, 1.1], pan: .9, f: k => { const o = k.rev(2.6, 2600, .6), f = k.f('bandpass', 1500, 4), g = k.g(0), m = k.g(.5); k.wob(9, .4).connect(m.gain); k.env(f.frequency, [[0, 900], [.6, 2100], [1.3, 1200]], 1); k.env(g.gain, [[0, 0], [.5, .9], [1.3, 0]]); k.to(k.n('pink', 0, 1.4), f, m, g, o); } }, { d: 5, n: 2, every: [13, 34], v: [.15, .4], r: [.5, .8], pan: .8, f: k => { const o = k.rev(3, 1400, .6); k.creak(0, 1.9, .9, o, .55); } }] },
  },
};
Object.assign(VT.I, {
  rain: '<path d="M7 14a4 4 0 1 1 .8-7.900A5 5 0 0 1 17.500 7.500 3.300 3.300 0 0 1 17 14"/><path d="M8 17l-1 3M12.500 17l-1 3M17 17l-1 3"/>',
  storm: '<path d="M7 13.500a4 4 0 1 1 .8-7.900A5 5 0 0 1 17.500 7 3.300 3.300 0 0 1 17.500 13.500"/><path d="M12.800 11l-3 5h4l-2.500 5"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-2.800-4M3 13h15.500a2.700 2.700 0 1 1-2.500 3.700M3 17h8a2.200 2.200 0 1 1-2 3"/>',
  fire: '<path d="M12 3c.6 3 4.500 4.300 4.500 8.600A4.500 4.500 0 0 1 12 16a4.500 4.500 0 0 1-4.500-4.400c0-2.200 1.400-3.200 1.900-4.800.9 1.100 1.600 1.700 1.600 1.700C11 6.300 12 4.300 12 3z"/><path d="M4 20.500l16-3M4 17.500l16 3"/>',
  stream: '<path d="M3 7c2.300-2 4.700-2 7 0s4.700 2 7 0 3-1.600 4-1.600M3 12.500c2.300-2 4.700-2 7 0s4.700 2 7 0 3-1.600 4-1.600M3 18c2.300-2 4.700-2 7 0s4.700 2 7 0 3-1.600 4-1.600"/>',
  sea: '<path d="M3 15.500c3 0 3.500-9.500 9.500-9.500 4 0 6 2.500 6 5-1.800-1.500-4.800-1-4.800 1.500 0 3 4 3 7.300 3"/><path d="M3 19.500h18"/>',
  cave: '<path d="M3 20c0-9 3.500-16 9-16s9 7 9 16z"/><path d="M8.500 20c0-4.500 1-7.500 3.500-7.500s3.500 3 3.500 7.500M9 5l1 3M14 4.500l-.800 3.500"/>',
  tree: '<path d="M12 3l5.500 7h-3l4 5.500h-13L9.500 10h-3zM12 15.500V21M9 21h6"/>',
  mug: '<path d="M5 8h10v11a1.500 1.500 0 0 1-1.500 1.500h-7A1.500 1.500 0 0 1 5 19zM15 10.500h2.500A1.500 1.500 0 0 1 19 12v3.500a1.500 1.500 0 0 1-1.500 1.500H15M8.300 11.500v5.500M11.700 11.500v5.500"/><path d="M5 8c-1-2.500 1-4 3-3.300 1-2 4-2 4.800 0C15 4.300 16 6 15 8"/>',
  anvil: '<path d="M8 6h13c-.3 3-2.500 4.500-5.500 4.800V14l2.500 2.500V19H7.500v-2.500L10 14v-3.500C6 10.500 3.800 9 3 6.500h5z"/>',
  dread: '<path d="M5 11a7 7 0 1 1 14 0c0 2.500-1 4-2.500 5v3.500h-9V16C6 15 5 13.500 5 11z"/><circle cx="9.300" cy="11.500" r="1.500"/><circle cx="14.700" cy="11.500" r="1.500"/><path d="M12 14.500v1M10.500 19.500v-2M13.500 19.500v-2"/>',
  wolf: '<path d="M4 4l4.500 3h7L20 4l-.5 8.500-4 4-1.500 4h-4l-1.500-4-4-4z"/><path d="M8.500 11.500l1.800 1M15.500 11.500l-1.800 1M11 17.500h2"/>',
  roar: '<path d="M4 6c3-2.500 13-2.500 16 0v4c-2 .500-3 2-3 2v2s1 1.500 3 2c-1 3-4 5-8 5s-7-2-8-5c2-.500 3-2 3-2v-2s-1-1.500-3-2z"/><path d="M8 5l1.300 4L11 4.500M16 5l-1.300 4L13 4.500M9 20.300l1-3.300 1.500 3.800"/>',
  bellc: '<path d="M6 17c1.500-1.500 1.500-3.500 1.500-6a4.500 4.500 0 0 1 9 0c0 2.500 0 4.500 1.500 6zM12 4V6.500M10.300 19.500a1.800 1.800 0 0 0 3.400 0"/>',
  horn: '<path d="M3.500 9.500v3c6 0 11.500 1 14 6.500l3.500-3C19 8 11 7 7 9.500zM7 9.500v3.300M17.500 19c1-1.700 2-2.700 3.500-3"/><path d="M10 6.500C12 4 16 4 18 6"/>',
  burst: '<path d="M12 2.500l2 5.500 5-2.500-2 5 5 1.500-5 2 2.500 5-5.500-2-2 5-2-5-5.500 2L7 14l-5-2 5-1.500-2-5L10 8z"/>',
  glassb: '<path d="M7 3h10l-1 7.500a4 4 0 0 1-8 0zM12 14.500V20M8.500 20.500h7M10 3l2 4-2 2.500 2.500 3"/>',
  coins: '<ellipse cx="9" cy="7" rx="5.500" ry="2.800"/><path d="M3.500 7v4c0 1.500 2.500 2.800 5.500 2.800M14.500 7v2.500M3.500 11v4c0 1.500 2.500 2.800 5 2.800"/><ellipse cx="15.500" cy="13" rx="5" ry="2.600"/><path d="M10.500 13v5c0 1.400 2.200 2.600 5 2.600s5-1.200 5-2.600v-5"/>',
  spark: '<path d="M12 3l1.800 6.200L20 11l-6.200 1.800L12 19l-1.800-6.200L4 11l6.200-1.800zM19 3v4M17 5h4M5 17v3.500M3.300 18.800h3.400"/>',
  drum: '<ellipse cx="12" cy="8" rx="8" ry="3.300"/><path d="M4 8v8.500c0 1.800 3.600 3.300 8 3.300s8-1.500 8-3.300V8M6.500 10.700l3 8.300M17.500 10.700l-3 8.300M12 11.300v8.400"/>',
});
