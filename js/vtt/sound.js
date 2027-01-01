/* Звук стола: музыка, фон сцены, звуки на карте, короткие звуки. Панель, свои файлы и инструмент — в jukebox.js.
   Что играет, решает ведущий, а громкость у каждого своя. По сети идёт не звук, а «что и с какой секунды»:
     мир     w.snd = { lists: { id: { id, n, o, vol, mode: all | mix | one, tr: [{ id, s: 'a:отпечаток', n, d: секунд, g: выравнивание }] } },
                       play: { l, i, at: когда по часам ведущего, p: с какой секунды, st: 1 | 0, c: который раз по счёту, nx: следующий },
                       fight: плейлист боя, back: что было до боя, own: { id: { id, s, n, d, g, loop } } — свои звуки, hush: тишина у всех }
     сцена   s.amb = { rain: .6, 'o:ид своего': .4 }, s.mus — плейлист сцены, s.sounds = { id: { id, x, y, r: фт, s, v, w: soft | stop | off, t: '' | day | night, on } }
     игроку  w.snd = { m: { s, k, at, p, st, v, d, lp, n }, nx, pre, hush }, в сцене вместо своих звуков сразу ссылки на файлы
   Игрок слышит от своей фишки: чем дальше, тем тише, за стеной глухо. Ведущий слышит то, на что смотрит. */
'use strict';
VT.snd = {
  ctx: null, bus: null, deck: null, amb: new Map(), pts: new Map(), live: new Map(), files: new Map(), skew: 0, n: 0, last: {}, used: 0,
  FX: { dice: 'sndDice', hit: 'sndHit', door: 'sndDoor', step: 'sndStep', sig: 'sndSig' },

  /* ================= пульт ================= */
  get off() { return !VT.on || !VT.w || VT.pref.mute || !VT.pref.volume; },
  lv: k => (clamp(+VT.pref[k] || 0, 0, 100) / 100) ** 1.7,   // на слух ползунок идёт ровно
  now() { return Date.now() - (VT.host ? 0 : this.skew); },   // часы ведущего
  clock(T, first) { if (!T) return; const d = Date.now() - T; this.skew = first ? d : Math.min(this.skew, d); },   // самое быстрое письмо ближе всего к правде
  came(id) { const s = 'a:' + id, W = VT.w?.snd; if (W?.m?.s === s && !this.deck) { this.mk = ''; this.sync(); } },
  // частые звуки готовим заранее, пока стол отдыхает
  async warm() { if (this.hot) return; this.hot = 1; for (const id of ['dice', 'slash', 'pierce', 'blunt', 'miss', 'step', 'open', 'close', 'turn', 'heal', 'down', 'fire', 'crit']) { await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 4000 })); if (!VT.on) { this.hot = 0; return; } await VT.tones.one(id); } },
  wake() {
    if (this.off) return null; let c = this.ctx;
    if (!c) {
      try { c = this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch (e) { console.warn('VT.snd', e.message); return null; }
      const lim = c.createDynamicsCompressor(), all = c.createGain(), B = this.bus = { all }; Object.entries({ threshold: -5, knee: 4, ratio: 14, attack: .003, release: .16 }).forEach(([k, v]) => { lim[k].value = v; });
      all.connect(lim).connect(c.destination); for (const k of ['mus', 'amb', 'fx']) { B[k] = c.createGain(); B[k].connect(all); } all.gain.value = 0; c.onstatechange = () => { if (c.state === 'running') { this.sync(); this.warm(); } };
    }
    if (c.state === 'suspended') c.resume().catch(() => { }); this.used = performance.now(); this.mix(); this.timer ||= setInterval(() => this.tick(), 150); return c;
  },
  mix() { const B = this.bus, t = this.ctx?.currentTime, h = VT.w?.snd?.hush ? 0 : 1; if (!B) return; for (const [k, v, s] of [['all', this.off ? 0 : this.lv('volume') * 1.5, .05], ['mus', this.lv('volMus') * h, .25], ['amb', this.lv('volAmb') * h, .25], ['fx', this.lv('volFx'), .05]]) B[k].gain.setTargetAtTime(v, t, s); },
  // всё стихло или стол закрыли: звуковую карту не держим
  rest() { clearInterval(this.timer); this.timer = 0; if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => { }); },
  stop() { this.music(null); for (const m of [this.amb, this.pts]) { for (const x of m.values()) (x.L || x).stop(.3); m.clear(); } for (const k of [...this.live.keys()]) this.cut(k); },

  /* ================= что должно звучать ================= */
  pub() {
    const q = VT.w.snd, p = q.play, L = p && q.lists[p.l], t = L?.tr.find(x => x.id === p.i), nx = L?.tr.find(x => x.id === p.nx), o = {};
    if (t) o.m = { s: t.s, k: p.c, at: p.at, p: p.p, st: p.st, v: Math.round((t.g || 1) * (L.vol ?? 1) * 1000) / 1000, d: t.d, ...(L.mode === 'one' || L.tr.length < 2 ? { lp: 1 } : {}), ...(VT.cfg('sndName') ? { n: t.n } : {}) };
    if (nx && nx.s !== t?.s) o.nx = nx.s; if (q.hush) o.hush = 1; const pre = Object.values(q.own).filter(x => !x.loop && x.size < 2e6).map(x => x.s).slice(0, 30); if (pre.length) o.pre = pre; return o;
  },
  // свой звук → ссылка на файл и громкость с выравниванием
  ref(s, v) { if (!String(s).startsWith('o:')) return VT.tones.AMB[s] ? [s, v] : null; const o = VT.w.snd.own[s.slice(2)]; return o ? [o.s, Math.round(v * (o.g || 1) * 1000) / 1000] : null; },
  pubAmb(s) { const o = {}; for (const [k, v] of Object.entries(s.amb || {})) { const r = v > 0 && this.ref(k, v); if (r) o[r[0]] = r[1]; } return o; },
  pubPt(e) { if (!e || e.on === false) return; const r = this.ref(e.s, e.v ?? .7); return r ? { id: e.id, x: e.x, y: e.y, r: e.r, s: r[0], v: r[1], w: e.w || 'soft', ...(e.t ? { t: e.t } : {}) } : undefined; },
  want() {
    const w = VT.w, s = VT.s, h = VT.host; if (!w?.snd) return { amb: {}, pts: [] }; const q = h ? this.pub() : w.snd, m = VT.w.time % 1440, day = m >= 360 && m < 1200;
    const P = s ? Object.values(s.sounds || {}).map(e => h ? this.pubPt(e) : e).filter(e => e && (!e.t || (e.t === 'day') === day)) : [];
    for (const l of Object.values(s?.lights || {})) if (l.snd && l.on !== false) P.push({ id: 'l' + l.id, x: l.x, y: l.y, r: clamp(l.d || 30, 20, 60), s: 'fire', v: .8, w: 'soft' });
    return { m: q.m, nx: q.nx, pre: q.pre, amb: s ? (h ? this.pubAmb(s) : s.amb || {}) : {}, pts: P, hush: !!w.snd.hush };
  },
  sync() { if (this._q) return; this._q = true; queueMicrotask(() => { this._q = false; this.run(); }); },
  run() {
    const W = this.off ? null : this.want(); if (!W) { if (this.ctx) { this.stop(); this.mix(); } return; }
    if (!W.m?.st && !Object.keys(W.amb).length && !W.pts.length && !this.deck && !this.amb.size && !this.pts.size) { this.mix(); return this.fetch(W); }
    const c = this.wake(); if (!c) return; if (c.state !== 'running') return; this.music(W.hush ? null : W.m);
    for (const [k, L] of this.amb) if (W.hush || !(k in W.amb)) { L.stop(1.6); this.amb.delete(k); }
    if (!W.hush) for (const [k, v] of Object.entries(W.amb)) { let L = this.amb.get(k); if (!L) this.amb.set(k, L = new VT.snd.Layer(k, this.bus.amb)); L.vol(Math.min(v, 3) ** 1.4 * 2.2); }
    this.P = W.hush ? [] : W.pts; for (const [id, x] of this.pts) { const e = this.P.find(q => q.id === id); if (!e || e.s !== x.L.key) { x.L.stop(.7); this.pts.delete(id); } } this.pk = ''; this.place(); this.fetch(W);
  },
  // файлы, которые скоро понадобятся, игрок качает заранее
  async fetch(W) { if (VT.host || this._f) return; this._f = true; try { for (const s of [W.nx, ...(W.pre || [])]) if (s && VT.on && !this.got?.has(s)) { (this.got ||= new Set()).add(s); await VT.assets.rec(s.slice(2)); } } finally { this._f = false; } },

  /* ================= музыка ================= */
  pos(m) { const p = m.st ? m.p + (this.now() - m.at) / 1000 : m.p; return m.lp && m.d ? p % m.d : Math.max(0, p); },
  ramp(g, v, sec) { const t = this.ctx.currentTime, p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + Math.max(.02, sec)); },
  async music(m) {
    const D = this.deck; if (!m?.st) { this.mt = (this.mt || 0) + 1; this.mk = ''; if (D) { this.deck = null; this.drop(D, .5); } return; }
    if (D && D.k === m.k && D.s === m.s) { D.el.loop = !!m.lp; if (D.v !== m.v) { D.v = m.v; this.ramp(D.g, m.v, .25); } const p = this.pos(m), q = D.el.currentTime; if (D.at !== m.at || D.p !== m.p) { D.at = m.at; D.p = m.p; if (Math.abs(p - q) > .6 && !(m.lp && Math.abs(Math.abs(p - q) - m.d) < .6)) D.el.currentTime = p; } return; }
    const key = m.k + m.s; if (this.mk === key) return; this.mk = key; const my = this.mt = (this.mt || 0) + 1, u = await VT.assets.url(m.s).catch(() => ''); if (my !== this.mt || this.off) return; if (!u) { this.mk = ''; return; }
    const c = this.ctx, el = new Audio(), g = c.createGain(), d = { k: m.k, s: m.s, v: m.v, at: m.at, p: m.p, el, g }, F = VT.cfg('sndFade'); g.gain.value = 0; el.src = u; el.loop = !!m.lp; c.createMediaElementSource(el).connect(g).connect(this.bus.mus);
    try { await new Promise((ok, no) => { el.onloadedmetadata = ok; el.onerror = () => no(new Error('файл не читается')); }); const p = this.pos(m); if (!m.lp && el.duration && p > el.duration - .2) { this.mk = ''; return; } el.currentTime = m.lp && el.duration ? p % el.duration : p; if (my !== this.mt) return; await el.play(); } catch (e) { if (e.name !== 'NotAllowedError') console.warn('VT.snd', e.message); if (my === this.mt) this.mk = ''; return; }
    if (my !== this.mt || this.off) { el.pause(); return; } const was = this.deck; this.deck = d; if (was) this.drop(was, F); this.ramp(g, m.v, was ? F : this.pos(m) > 2 ? .8 : .06);
  },
  drop(D, sec) { this.ramp(D.g, 0, sec); setTimeout(() => { D.el.pause(); D.el.removeAttribute('src'); D.el.load(); D.g.disconnect(); }, sec * 1000 + 120); },

  /* ================= место на карте ================= */
  // чьими ушами: [{ x, y, free, reach }]. free — без стен, reach — всё, что ближе к середине экрана, слышно в полную силу
  ears() {
    const S = VT.stage, f = S.free(), z = S.cam.z, cam = [{ x: S.cam.x + ((f.l + S.W - f.r) / 2 - S.W / 2) / z, y: S.cam.y + ((f.t + S.H - f.b) / 2 - S.H / 2) / z, free: 1, reach: Math.min(S.W - f.l - f.r, S.H - f.t - f.b) * .35 / z }]; if (VT.host && S.viewAs === 'gm') return cam;
    const T = VT.host ? S.eyeTokens() : VT.myToks(), L = (T || []).map(t => { const r = S.pos(t); return { x: r.x, y: r.y, id: t.id }; }); return L.length ? L.slice(0, 6) : cam;
  },
  near(x, y, R, w = 'soft', ears = this.ears()) {
    const S = VT.stage, h = VT.s.grid.size * .42, b = { v: 0, pan: 0, lp: 20000 }; if (S.dSight) S.buildSight();
    for (const e of ears) {
      const d = Math.max(0, Math.hypot(x - e.x, y - e.y) - (e.reach || 0)); if (d >= R) continue; let v = (1 - d / R) ** 1.5, lp = 20000;
      // стена глушит, только если закрывает и сам источник, и место вокруг него: камин в стене слышно
      if (!e.free && w !== 'off' && d > h && [[0, 0], [h, 0], [-h, 0], [0, h], [0, -h]].every(([i, j]) => S.sight.wall(e.x, e.y, x + i, y + j))) { if (w === 'stop') continue; v *= .5; lp = 460; }
      if (v > b.v) Object.assign(b, { v, lp, pan: clamp((x - e.x) / ((R + (e.reach || 0)) * .55), -1, 1) * .8 });
    }
    return b;
  },
  place() {
    const P = this.P; if (!P?.length || !VT.s) return; const E = this.ears(), sel = VT.tools.cur === 'sounds' ? VT.tools.list.sounds.sel : '', k = sel + E.map(e => `${Math.round(e.x / 4)},${Math.round(e.y / 4)},${e.reach | 0}`).join() + `|${VT.stage.rev}|${VT.stage.dSight}|${VT.stage.viewAs}`; if (k === this.pk) return; this.pk = k; const t = this.ctx.currentTime;
    for (const e of P) {
      const q = e.id === sel ? { v: 1, pan: 0, lp: 20000 } : this.near(e.x, e.y, VT.ftPx(e.r), e.w, E), v = Math.min(3, e.v) ** 1.4 * q.v * 2.4; let x = this.pts.get(e.id);
      if (!x) { if (v < .004) continue; const c = this.ctx, lp = c.createBiquadFilter(), pan = c.createStereoPanner(), g = c.createGain(); lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = q.lp; pan.pan.value = q.pan; g.gain.value = 0; lp.connect(pan).connect(g).connect(this.bus.amb); const L = new VT.snd.Layer(e.s, lp); L.vol(1, .05); L.tail = g; this.pts.set(e.id, x = { L, lp, pan, g }); }
      x.g.gain.setTargetAtTime(v, t, .14); x.lp.frequency.setTargetAtTime(q.lp, t, .1); x.pan.pan.setTargetAtTime(q.pan, t, .14); x.v = v; if (v >= .004) x.at = performance.now(); else if (performance.now() - x.at > 6000) { x.L.stop(.3); this.pts.delete(e.id); }
    }
  },
  tick() {
    if (this.off) { if (VT.on && VT.w) { this.stop(); this.mix(); } else this.stop(); return this.rest(); } const c = this.ctx, t = c.currentTime; if (c.state !== 'running') return;
    this.place(); for (const L of this.amb.values()) L.tick(t); for (const x of this.pts.values()) x.L.tick(t);
    if (this.deck || this.amb.size || this.P?.length || this.n) this.used = performance.now(); else if (performance.now() - this.used > 9000) this.rest();
  },

  /* ================= короткие звуки ================= */
  // o: v громкость, pan, lp, at — через сколько секунд, key — чтобы остановить раньше, max — секунд не дольше
  async shot(id, o = {}) {
    if (this.off) return; const now = performance.now(), file = id.startsWith('a:'); if (!o.key && now - (this.last[id] || -1e3) < 55) return; this.last[id] = now; if (this.n > 26 || !this.wake()) return;
    const c = this.ctx, lvl = file ? 1 : VT.tones.ONE[id]?.[1]; if (!lvl) return; let b = file ? this.buf(id) : VT.tones.one(id); if (b?.then) b = await b; if (c.state !== 'running') await Promise.race([c.resume(), new Promise(r => setTimeout(r, 500))]).catch(() => { });
    if (!b || this.off || c.state !== 'running' || performance.now() - now > (file ? 6000 : 900)) return; const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (o.at || 0), L = [s]; s.buffer = b; s.playbackRate.value = file ? 1 : (o.rate || 1) * (.97 + Math.random() * .06);
    if (o.lp && o.lp < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; L.push(f); } if (o.pan) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); L.push(p); } L.push(g, this.bus[o.bus || 'fx']); L.reduce((a, x) => (a.connect(x), x)); g.gain.value = (o.v ?? 1) * lvl;
    this.n++; s.start(t); const K = o.key; if (K) { this.cut(K); this.live.set(K, { s, g }); if (K[0] === 'p') VT.emit('snd', K); } s.onended = () => { this.n--; g.disconnect(); if (K && this.live.get(K)?.s === s) { this.live.delete(K); if (K[0] === 'p') VT.emit('snd', K); } };
  },
  cut(k) { const x = this.live.get(k); if (!x) return; this.live.delete(k); this.ramp(x.g, 0, .25); try { x.s.stop(this.ctx.currentTime + .3); } catch { } if (k[0] === 'p') VT.emit('snd', k); },
  // свой файл в память: последние две дюжины
  buf(s) { const M = this.files; let b = M.get(s); if (b) { M.delete(s); M.set(s, b); return b; } b = VT.assets.rec(s.slice(2)).then(async r => { const q = r && await this.ctx.decodeAudioData(await r.blob.arrayBuffer()); if (q) M.set(s, q); else M.delete(s); return q || null; }).catch(e => { M.delete(s); console.warn('VT.snd', e.message); return null; }); M.set(s, b); while (M.size > 24) M.delete(M.keys().next().value); return b; },
  ok(k) { return !this.off && VT.pref[this.FX[k]] !== false; },
  // место на карте: на экране слышно хорошо, дальше тише; игрок слышит от своей фишки
  spot(x, y, R = 90) {
    const S = VT.stage, E = this.ears(); if (!E[0].free) { const q = this.near(x, y, VT.ftPx(R), 'soft', E); return { v: q.v ** .5, pan: q.pan * .8, lp: q.lp }; }
    const X = S.sx(x) / S.W, Y = S.sy(y) / S.H, out = Math.max(0, -X, X - 1, -Y, Y - 1); return { v: Math.max(0, 1 - out), pan: clamp(X * 2 - 1, -1, 1) * .55, lp: 0 };
  },
  at(id, x, y, o = {}) { const q = this.spot(x, y, o.R); if (q.v > .03) this.shot(id, { ...o, ...q, v: (o.v ?? 1) * q.v }); },
  // звук у фишки слышит тот, кто её видит
  tok(id, t, o) { const S = VT.stage, q = VT.s?.tokens[t], r = S.rt.get(t); if (!q || !r || !(VT.host && S.viewAs === 'gm' || VT.owns(q) || S.canSee(q))) return; const p = this.spot(r.x, r.y); this.shot(id, { ...o, pan: p.pan, v: (o?.v ?? 1) * Math.max(.5, p.v) }); },

  /* ---------- бой ---------- */
  TYPE: { рубящий: 'slash', колющий: 'pierce', дробящий: 'blunt', огонь: 'fire', холод: 'cold', электричество: 'bolt', звук: 'sonic', кислота: 'acid', яд: 'poison', 'некротическая энергия': 'necro', излучение: 'radiant', 'психическая энергия': 'psychic', 'силовое поле': 'force' },
  type(n) { n = String(n || '').toLowerCase(); return this.TYPE[n] || Object.entries(this.TYPE).find(([k]) => n.startsWith(k.slice(0, 5)))?.[1] || 'blunt'; },
  // итог удара → список [фишка, звук, громкость]: у ведущего сразу, игрокам — про тех, кого они видят
  strike(A, L, ok) {
    const s = VT.w.scenes[A.sid], out = []; if (!s) return;
    for (const r of L) {
      const t = s.tokens[r.id]; if (!t || r.again) continue;
      if (r.now > 0 && ok) { const top = [...(r.took?.list || [])].sort((a, b) => b.n - a.n)[0]; if (r.res === 'crit') out.push([r.id, 'crit', .8]); out.push([r.id, this.type(top?.type), clamp(.65 + r.now / 50, .65, 1.1)]); if (r.dn) out.push([r.id, VT.w.actors[t.actor]?.char ? 'faint' : 'down', 1]); }
      else if (r.hl || r.tp) out.push([r.id, 'heal', .9]); else if (r.hit && !VT.fight.good(r)) out.push([r.id, 'miss', 1]);
    }
    if (!out.length && A.ds[0]?.magic && A.st === 'done' && ok) out.push([A.tok, 'cast', 1]); if (out.length) this.cue(A.sid, out);
  },
  cue(sid, L) { if (sid === VT.sid) this.hits(L); if (VT.net.on) for (const [pid, sh] of VT.net.sh) { const Q = L.filter(q => sh.has(`scenes/${sid}/tokens/${q[0]}`)).slice(0, 12); if (Q.length) VT.net.to(pid, { k: 'snd', sid, l: Q }); } },
  hits(L) { if (!this.ok('hit')) return; const seen = {}; let at = 0; for (const [t, id, v] of L.slice(0, 12)) { if (!VT.tones.ONE[id]) continue; const n = seen[id] = (seen[id] || 0) + 1; if (n > 2) continue; this.tok(id, t, { v: clamp(+v || 1, 0, 1.3), at: n > 1 ? at + .09 : at, key: n > 1 ? 'h2' + id : '' }); if (['down', 'faint'].includes(id)) continue; at += id === 'crit' ? .05 : .07; } },
  dice(n, v = 1) { if (this.ok('dice') && n) { this.shot('dice', { v: v * 1.5 }); if (n > 4) this.shot('dice', { v: v, at: .07, key: 'd2', rate: 1.12 }); } },

  /* ---------- быстрые звуки ведущего: слышат все за столом ---------- */
  pad(id) {
    if (!VT.host) return; const own = id.startsWith('o:') && VT.w.snd.own[id.slice(2)], s = own ? own.s : id, v = own ? (own.g || 1) * (own.v ?? 1) : 1; if (id.startsWith('o:') && !own) return;
    if (this.live.has('p' + id)) { this.cut('p' + id); VT.net.to('*', { k: 'snd', x: id }); return; } if (own) VT.net.want([s]); VT.net.to('*', { k: 'snd', p: s, i: id, v: Math.round(v * 100) / 100 }); this.shot(s, { key: 'p' + id, v, bus: 'fx' });
  },
  // пришло от ведущего
  got1(d) { if (d.x) this.cut('p' + d.x); else if (d.p) this.shot(String(d.p), { key: 'p' + d.i, v: clamp(+d.v || 1, 0, 4) }); else if (Array.isArray(d.l) && d.sid === VT.sid) this.hits(d.l); },
};

/* ---------- один слой фона: готовый рецепт или свой файл ---------- */
VT.snd.Layer = class {
  constructor(key, out) { const c = VT.snd.ctx; this.key = key; this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(out); this.src = []; this.nx = []; this.v = 0; this.load().catch(e => console.warn('VT.snd', key, e.message)); }
  async load() {
    const c = VT.snd.ctx, loop = (b, at) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.g); s.start(0, at); this.src.push(s); };
    if (!this.key.startsWith('a:')) { const A = VT.tones.AMB[this.key]; if (!A) return; const b = await VT.tones.bed(this.key); if (this.dead) return; loop(b, Math.random() * b.duration); this.A = A; this.nx = (A.ev || []).map(e => c.currentTime + .3 + Math.random() * e.every[0]); this.ready(); return; }
    const r = await VT.assets.rec(this.key.slice(2)); if (!r || this.dead) return;
    if (r.blob.size < 1.2e6) { const b = await VT.snd.seam(r); if (this.dead) return; loop(b, 0); } else { this.u = await VT.assets.url(this.key); if (this.dead) return; await this.file(); } this.ready();
  }
  ready() { this.on = true; this.vol(this.v, 1.2); }
  // длинный файл играет с диска, к концу поверх него начинается он же
  async file() { const c = VT.snd.ctx, el = new Audio(this.u), g = c.createGain(); g.gain.value = 0; c.createMediaElementSource(el).connect(g).connect(this.g); const was = this.el; this.el = el; this.eg = g; await el.play().catch(() => { }); if (this.dead) return el.pause(); const t = c.currentTime, X = was ? 2.4 : .05; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + X); if (was) { const q = was.g.gain; q.setValueAtTime(q.value, t); q.linearRampToValueAtTime(0, t + X); setTimeout(() => was.pause(), X * 1000 + 100); } el.g = g; }
  vol(v, sec = .5) { this.v = v; if (this.on && !this.dead) this.g.gain.setTargetAtTime(v, VT.snd.ctx.currentTime, sec / 3); }
  tick(t) {
    if (!this.on || this.dead) return; if (this.el) { const e = this.el; if (e.duration > 6 && e.currentTime > e.duration - 2.6 && !this.turn) { this.turn = true; this.file().finally(() => { this.turn = false; }); } else if (e.ended && !this.turn) { e.currentTime = 0; e.play().catch(() => { }); } return; }
    (this.A?.ev || []).forEach((e, i) => { const R = (a, b) => a + Math.random() * (b - a); if (this.nx[i] < t - 1) this.nx[i] = t + R(0, e.every[0]); let n = 0; while (this.nx[i] < t + 1.3 && n++ < 90) { this.fire(e, i, Math.max(t, this.nx[i]), R); this.nx[i] += R(...e.every) + (e.gap && Math.random() < e.gap ? R(2.5, 6) : 0); } });
  }
  fire(e, i, at, R) {
    const c = VT.snd.ctx, L = e.one ? VT.tones.one(e.one) : VT.tones.evs(this.key, e, i), b = e.one ? (L?.then ? null : L) : L.b.length ? L.b[Math.floor(Math.random() * L.b.length)] : null; if (!b) return;
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = R(...(e.r || [1, 1])); const u = Math.random(); g.gain.value = VT.lerp(...e.v, u * u); p.pan.value = R(-1, 1) * (e.pan || 0); s.connect(g).connect(p).connect(this.g); s.start(at); s.onended = () => p.disconnect();
  }
  stop(sec = 1) { if (this.dead) return; this.vol(0, sec); this.dead = true; setTimeout(() => { for (const s of this.src) try { s.stop(); } catch { } this.el?.pause(); this.g.disconnect(); this.tail?.disconnect(); }, sec * 1000 + 250); }
};
// свой короткий файл по кругу без щелчка: конец подмешан в начало
VT.snd.seam = async r => {
  const M = VT.snd.loops ||= new Map(); if (M.has(r.id)) return M.get(r.id); const c = VT.snd.ctx, b = await c.decodeAudioData(await r.blob.arrayBuffer()), x = Math.round(Math.min(1.5, b.duration / 5) * b.sampleRate), n = b.length - x; if (b.duration < 1.5) return b;
  const q = c.createBuffer(b.numberOfChannels, n, b.sampleRate); for (let ch = 0; ch < b.numberOfChannels; ch++) { const s = b.getChannelData(ch), d = q.getChannelData(ch); d.set(s.subarray(0, n)); for (let i = 0; i < x; i++) { const a = i / x; d[i] = s[i] * Math.sqrt(a) + s[n + i] * Math.sqrt(1 - a); } } M.set(r.id, q); while (M.size > 6) M.delete(M.keys().next().value); return q;
};

/* ================= ведущий за пультом ================= */
VT.dj = {
  bag: [], get q() { return VT.w.snd; }, get p() { return VT.w?.snd?.play || null; },
  lists() { return Object.values(this.q.lists).sort((a, b) => (a.o || 0) - (b.o || 0)); },
  track() { const p = this.p; return p ? this.q.lists[p.l]?.tr.find(t => t.id === p.i) || null : null; },
  pos() { const p = this.p, t = this.track(); return p && t ? VT.snd.pos({ ...p, d: t.d, lp: this.loops(this.q.lists[p.l]) }) : 0; },
  loops: L => L.mode === 'one' || L.tr.length < 2,
  put(v) { VT.patch([['snd/play', v]]); },
  // следующий: по порядку или вперемешку без повторов, пока не прозвучат все
  next(L, i) { const T = L.tr; if (T.length < 2) return i; if (L.mode !== 'mix') return T[(T.findIndex(t => t.id === i) + 1) % T.length].id; this.bag = this.bag.filter(x => x !== i && T.some(t => t.id === x)); if (!this.bag.length) { this.bag = T.map(t => t.id).filter(x => x !== i); for (let k = this.bag.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [this.bag[k], this.bag[j]] = [this.bag[j], this.bag[k]]; } } return this.bag[0]; },
  play(l, i, { p = 0, st = 1 } = {}) { const L = this.q.lists[l]; if (!L?.tr.length) return toast('В этом плейлисте пока нет музыки'); if (!L.tr.some(t => t.id === i)) { this.bag = []; i = L.mode === 'mix' ? L.tr[Math.floor(Math.random() * L.tr.length)].id : L.tr[0].id; } this.put({ l, i, p, st, at: Date.now(), c: (this.p?.c || 0) + 1, nx: this.next(L, i) }); },
  pause(on = !this.p?.st) { const p = this.p; if (!p) { const L = this.lists().find(x => x.tr.length); return L ? this.play(L.id) : toast('Музыки пока нет. Добавьте её в панели «Звуки»'); } if (!!p.st === on) return; this.put({ ...p, p: Math.round(this.pos() * 100) / 100, at: Date.now(), st: on ? 1 : 0 }); },
  seek(s) { const p = this.p; if (p) this.put({ ...p, p: Math.max(0, s), at: Date.now() }); },
  step(d) { const p = this.p, L = p && this.q.lists[p.l]; if (!L) return; if (d < 0 && (this.pos() > 4 || L.tr.length < 2)) return this.seek(0); const k = L.tr.findIndex(t => t.id === p.i); this.play(p.l, d > 0 ? p.nx || this.next(L, p.i) : L.tr[(k - 1 + L.tr.length) % L.tr.length].id, { st: p.st }); },
  end() { if (this.p) this.put(null); },
  mode(l, m) { const L = this.q.lists[l]; VT.patch([[`snd/lists/${l}/mode`, m]]); if (this.p?.l === l) { this.bag = []; this.put({ ...this.p, nx: this.next(L, this.p.i) }); } },
  // следующий трек начинается, пока прошлый затихает
  plan() { clearTimeout(this.tm); const p = this.p, t = VT.host && p?.st && this.track(); if (!t || this.loops(this.q.lists[p.l]) || !t.d) return; const F = Math.min(VT.cfg('sndFade'), t.d / 3); this.tm = setTimeout(() => { if (VT.host && VT.w && this.p === p) this.play(p.l, p.nx); }, Math.max(150, (t.d - F - this.pos()) * 1000)); },
  check() { const p = this.p; if (p && !this.track()) { const L = this.q.lists[p.l]; if (L?.tr.length) this.play(p.l, p.nx, { st: p.st }); else this.put(null); } },
  // бой начался или кончился, партия пришла на другую сцену
  fight(on) { const q = this.q, p = this.p; if (on) { if (!q.lists[q.fight]?.tr.length || p?.l === q.fight) return; VT.patch([['snd/back', p?.st ? { l: p.l, i: p.i, p: Math.round(this.pos()) } : 0]]); this.play(q.fight); } else if (p && p.l === q.fight && q.back !== undefined) { const b = q.back; VT.patch([['snd/back', undefined]]); if (b && q.lists[b.l]) this.play(b.l, b.i, { p: b.p || 0 }); else this.end(); } },
  scene(s) { const m = s?.mus, q = this.q, p = this.p; if (!m || !q.lists[m]?.tr.length || p?.l === m && p.st) return; if (VT.w.combat?.on && p?.l === q.fight && p.st) return VT.patch([['snd/back', { l: m }]]); this.play(m); },
};

/* ================= за чем следим ================= */
{
  const N = VT.snd, when = f => a => { if (VT.on && VT.w) f(a); }; let round = 0, fight = false, act = '', lit = new Map(), wid = '';
  const glow = t => !!(t.lum && t.lum.on !== false), look = () => { lit = new Map(); for (const t of Object.values(VT.s?.tokens || {})) lit.set(t.id, glow(t)); for (const l of Object.values(VT.s?.lights || {})) lit.set(l.id, l.on !== false); }, kind = () => VT.w.combat?.on ? VT.w.combat.round || 0 : 0;
  const flip = (id, on, x, y) => { const was = lit.get(id); lit.set(id, on); if (was != null && was !== on && N.ok('door')) N.at(on ? 'ignite' : 'snuff', x, y); };
  VT.sub('patch', when(({ paths, opt }) => {
    let run = false, pre = 'scenes/' + VT.sid; for (const p of paths) {
      const k = p.split('/'); if (k[0] === 'snd' || p === 'time' || p === 'cfg' || p === 'cfg/sndName') run = true; else if (k[0] === 'scenes' && k[1] === VT.sid && (k.length < 3 || ['amb', 'sounds', 'lights', 'grid'].includes(k[2]))) run = true;
      if (!p.startsWith(pre) || !k[3]) continue; if (k[2] === 'tokens') { const t = VT.s?.tokens[k[3]], r = t && VT.stage.rt.get(t.id); if (!t) lit.delete(k[3]); else if (lit.get(t.id) !== glow(t)) { if (VT.host || !t.hid) flip(t.id, glow(t), r?.x ?? t.x, r?.y ?? t.y); } } else if (k[2] === 'lights') { const l = VT.s?.lights[k[3]]; if (l) flip(l.id, l.on !== false, l.x, l.y); else if (!VT.host && lit.get(k[3])) lit.set(k[3], false); }
    }
    if (run) N.sync(); if (VT.host && paths.some(p => p.startsWith('snd'))) { VT.dj.check(); VT.dj.plan(); }
    if (paths.some(p => p === 'combat' || p.startsWith('combat/'))) { const on = !!VT.w.combat?.on, r = kind(); if (on && !fight) N.ok('sig') && N.shot('round', { v: 1 }); else if (r > round && r > 1) N.ok('sig') && N.shot('round', { v: .5 }); const was = fight; fight = on; round = r; if (VT.host && was !== on) VT.dj.fight(on); }
    if (paths.includes('active') && act !== VT.w.active) { act = VT.w.active; if (N.ok('sig')) N.shot('paper', { v: .8 }); if (VT.host) VT.dj.scene(VT.w.scenes[act]); }
    if (opt?.path && !opt.jump && VT.motion && N.ok('step')) setTimeout(() => walk(Object.keys(opt.path).slice(0, 4)), 0);
  }));
  // шаги: по одному на клетку, пока фишка идёт и её видно
  const walk = ids => ids.forEach((id, j) => { const t = VT.s?.tokens[id], r = t && VT.stage.rt.get(id), p = r?.path; if (!p) return; const n = clamp(Math.round(p.len / VT.s.grid.size), 1, 14), ms = p.dur * 1000, big = clamp(1.25 - (t.n || 1) * .14, .55, 1.1); for (let i = 0; i < n; i++) { const u = (i + .6) / n, e = u < .5 ? Math.cbrt(u / 4) : 1 - Math.cbrt((1 - u) * 2) / 2; setTimeout(() => { const q = VT.stage.rt.get(id); if (VT.s?.tokens[id] && q && q.va > .5) N.tok('step', id, { v: (i % 2 ? .8 : 1) * (1 + (t.n > 1 ? .5 : 0)), rate: big, key: 's' + id + i % 3 }); }, ms * e + j * 30); } });
  VT.sub('scene', when(() => { look(); N.sync(); }));
  VT.sub('world', when(() => {
    look(); act = VT.w.active; round = kind(); fight = !!VT.w.combat?.on; N.pk = '';
    // мир открыли на другой день: музыка ждёт на том же месте
    if (VT.host && wid !== VT.w.id + VT.w.created) { const p = VT.dj.p, t = VT.dj.track(), gap = Date.now() - VT.w.updated; if (p?.st && gap > 6e5) VT.dj.put({ ...p, st: 0, p: Math.min(Math.max(0, p.p + (VT.w.updated - p.at) / 1000), t?.d || 0), at: Date.now() }); VT.dj.plan(); } wid = VT.w.id + VT.w.created; N.sync();
  }));
  VT.sub('pref', k => { if (['volume', 'volMus', 'volAmb', 'volFx', 'mute'].includes(k)) { if (VT.on && VT.w) N.wake(); N.mix(); if (k === 'mute' || k === 'volume') { N.sync(); VT.draw('top'); } } });
  VT.sub('door', when(w => { if (!N.ok('door')) return; const o = w.st === 1, leaf = VT.cfg('leaf'), id = w.k === 'gate' ? 'gate' : w.k === 'secret' || leaf === 'stone' ? 'stone' : o ? 'open' : 'close'; N.at(id, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, { R: 80 }); }));
  VT.sub('locked', when(w => { if (w && N.ok('door')) N.at('locked', (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2); }));
  VT.sub('pinged', when(() => N.ok('sig') && N.shot('ping'))); VT.sub('myturn', when(() => N.ok('sig') && N.shot('turn')));
  VT.sub('log', when(o => { const r = o.r; if (o.t !== 'roll' || !r || r.pid === VT.me) return; if (r.kind === 'msg' || r.kind === 'card') N.ok('sig') && N.shot('msg'); else if (r.kind === 'ask') N.ok('sig') && VT.chat.mineAsk(r) && N.shot('ping', { v: .8 }); else if (!r.kind && r.dice?.length) N.dice(r.dice.length, .45); }));
  // кубы стучат, когда крутятся на экране
  const dice = Anim.dice; Anim.dice = function (label, L, ...a) { if (VT.on) N.dice(L?.length || 0); return dice.call(this, label, L, ...a); };
  // после перезагрузки браузер не даёт звука до первого щелчка
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (VT.on && N.ctx?.state === 'suspended' && !N.off && N.timer) N.ctx.resume().catch(() => { }); }, true);
}
Object.assign(VT.PREF, { volMus: 80, volAmb: 80, volFx: 80, mute: false, sndDice: true, sndHit: true, sndDoor: true, sndStep: true, sndSig: true, sndZip: true }); VT.pref = Object.assign({}, VT.PREF, VT.pref);
Object.assign(VT.I, {
  up: '<path d="M6 15l6-6 6 6"/>', music: '<path d="M9 18V5.500l11-2.500v12.500"/><ellipse cx="6.300" cy="18" rx="2.700" ry="2.200"/><ellipse cx="17.300" cy="15.500" rx="2.700" ry="2.200"/><path d="M9 9l11-2.500"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3.200"/>', stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500"/>',
  next: '<path d="M6 5l9 7-9 7zM18 5v14"/>', prev: '<path d="M18 5l-9 7 9 7zM6 5v14"/>', mix: '<path d="M3 7h3.500c5 0 5.500 10 10.500 10h4M3 17h3.500c1.700 0 2.900-1.100 3.800-2.600M13.700 9.600C14.600 8.100 15.600 7 17 7h4M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500"/>',
  loop: '<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3"/>', loop1: '<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3M11.200 10.800l1.300-.800v4.300"/>',
});
