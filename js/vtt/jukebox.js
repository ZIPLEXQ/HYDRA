/* Звуки стола: панель ведущего, свои файлы, звук на карте, громкость. Что и как звучит — sound.js, встроенные звуки — tones.js.
   Свой файл при добавлении проверяется, измеряется громкость (чтобы треки не скакали) и сжимается в Opus:
   игроку вместо 9 МБ приходит 3. Сжимает сам браузер (WebCodecs), упаковка в OGG — в VT.ogg ниже. */
'use strict';
/* ================= свои файлы ================= */
VT.ogg = {
  crc: (() => { const T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; T[i] = r >>> 0; } return b => { let c = 0; for (const x of b) c = ((c << 8) ^ T[((c >>> 24) ^ x) & 255]) >>> 0; return c; }; })(),
  page(P, gran, flag, no) { const seg = []; let size = 0; for (const p of P) { let n = p.length; size += n; while (n >= 255) { seg.push(255); n -= 255; } seg.push(n); } const b = new Uint8Array(27 + seg.length + size), d = new DataView(b.buffer); b.set([79, 103, 103, 83, 0, flag]); d.setBigUint64(6, BigInt(gran), true); d.setUint32(14, 0x48594452, true); d.setUint32(18, no, true); b[26] = seg.length; b.set(seg, 27); let o = 27 + seg.length; for (const p of P) { b.set(p, o); o += p.length; } d.setUint32(22, this.crc(b), true); return b; },
  // пакеты по 20 мс → файл. skip — сколько отсчётов в начале лишние
  file(packs, ch, total, skip = 312) {
    const txt = s => new TextEncoder().encode(s), head = new Uint8Array(19), h = new DataView(head.buffer); head.set(txt('OpusHead')); head[8] = 1; head[9] = ch; h.setUint16(10, skip, true); h.setUint32(12, 48000, true); const v = txt('HYDRA'), tags = new Uint8Array(16 + v.length); tags.set(txt('OpusTags')); new DataView(tags.buffer).setUint32(8, v.length, true); tags.set(v, 12);
    const out = [this.page([head], 0, 2, 0), this.page([tags], 0, 0, 1)]; let no = 2, L = [], seg = 0, n = 0; packs.forEach((p, i) => { const s = Math.floor(p.length / 255) + 1; if (L.length && (L.length >= 50 || seg + s > 250)) { out.push(this.page(L, n * 960, 0, no++)); L = []; seg = 0; } L.push(p); seg += s; n = i + 1; }); out.push(this.page(L, Math.min(n * 960, total + skip), 4, no)); return new Blob(out, { type: 'audio/ogg' });
  },
  async pack(b, kbps) {
    if (!window.AudioEncoder) return null; const ch = Math.min(2, b.numberOfChannels), cfg = { codec: 'opus', sampleRate: 48000, numberOfChannels: ch, bitrate: kbps * (ch > 1 ? 1000 : 600) }; if (!(await AudioEncoder.isConfigSupported(cfg).catch(() => null))?.supported) return null;
    const P = []; let bad = null, skip = 312; const e = new AudioEncoder({ output(c, m) { const u = new Uint8Array(c.byteLength); c.copyTo(u); P.push(u); const d = m?.decoderConfig?.description; if (d) { const q = ArrayBuffer.isView(d) ? new DataView(d.buffer, d.byteOffset, d.byteLength) : new DataView(d); if (q.byteLength >= 12) skip = q.getUint16(10, true); } }, error(x) { bad = x; } }); e.configure(cfg);
    const C = [0, 1].slice(0, ch).map(i => b.getChannelData(i)), N = 48000; for (let i = 0; i < b.length && !bad; i += N) { const n = Math.min(N, b.length - i), d = new Float32Array(n * ch); C.forEach((c, k) => d.set(c.subarray(i, i + n), k * n)); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i / 48000 * 1e6), data: d }); e.encode(a); a.close(); while (e.encodeQueueSize > 12 && !bad) await new Promise(r => setTimeout(r, 4)); }
    await e.flush().catch(x => { bad = x; }); if (e.state !== 'closed') e.close(); return bad || !P.length ? null : this.file(P, ch, b.length, skip);
  },
};
VT.audio = {
  EXT: { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', webm: 'audio/webm' }, MAX: 60e6,
  type(f) { return /^audio\//.test(f.type) ? f.type : this.EXT[f.name.split('.').pop().toLowerCase()] || ''; }, is(f) { return !!this.type(f); },
  name: s => s.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').replace(/^\s*(0\d\b|\d{1,3}\s*[-.)])\s*[-.)]?\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Без названия',
  // громкость по ощущению: тихие места не в счёт
  loud(b) { const C = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)), n = Math.round(b.sampleRate * .4), L = []; let top = 0; for (let i = 0; i + n <= b.length || !i; i += n) { let s = 0, k = 0; for (const c of C) for (let j = i; j < Math.min(b.length, i + n); j += 2) { const v = c[j]; s += v * v; k++; if (v > top) top = v; else if (-v > top) top = -v; } L.push(s / (k || 1)); } const A = L.filter(x => x > 1e-5), m = A.reduce((a, x) => a + x, 0) / (A.length || 1), G = A.filter(x => x > m / 10), r = Math.sqrt(G.reduce((a, x) => a + x, 0) / (G.length || 1)); return { r, top }; },
  len: u => new Promise(ok => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => ok(isFinite(a.duration) ? a.duration : 0); a.onerror = () => ok(-1); a.src = u; setTimeout(() => ok(0), 15000); }),
  // файл → { s, n, d, g, size }
  async add(f, rms = .125) {
    const type = this.type(f); if (!type) throw new Error('это не звук'); let blob = f.type === type ? f : new Blob([f], { type }), d = 0, g = 1; const u = URL.createObjectURL(blob); try { d = await this.len(u); } finally { URL.revokeObjectURL(u); }
    if ((d >= 0 && d < 780) && f.size < 220e6) {
      const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await f.arrayBuffer()).catch(() => null);
      if (b) { d = b.duration; const q = this.loud(b); if (q.r > 1e-4) g = clamp(Math.min(rms / q.r, 1.25 / (q.top || 1)), .15, 6); const kb = f.size * 8 / 1000 / (d || 1); if (VT.pref.sndZip && f.size > 250e3 && kb > 140) { const z = await VT.ogg.pack(b, d < 30 ? 128 : 112); if (z && z.size < f.size * .85) blob = z; } } else if (d <= 0) throw new Error('такой файл не читается');
    } else if (d < 0) throw new Error('такой файл не читается'); if (blob.size > this.MAX) throw new Error('больше 60 МБ, игрокам не передать. Разрежьте на части');
    const id = await VT.hash(await blob.arrayBuffer()), was = await VT.db.get('assets', id); if (!was) await VT.db.put('assets', { id, blob: new Blob([await blob.arrayBuffer()], { type: blob.type }), w: 0, h: 0, d, name: f.name, kind: 'snd', at: Date.now() });
    return { id: uid(), s: 'a:' + id, n: this.name(f.name), d: Math.round(d * 10) / 10, g: Math.round(g * 100) / 100, size: blob.size };
  },
  busy: null,
  // несколько подряд: done получает каждый готовый
  async many(files, done, rms) { const F = [...files].filter(f => this.is(f)).sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })), bad = []; if (!F.length) return toast('Нужны звуковые файлы: MP3, OGG, M4A, WAV или FLAC'); while (this.busy) await new Promise(r => setTimeout(r, 300)); const w = VT.w; try { for (let i = 0; i < F.length; i++) { this.busy = { i: i + 1, n: F.length, t: this.name(F[i].name) }; VT.draw('side'); try { const x = await this.add(F[i], rms); if (VT.w !== w) return; done(x, i); } catch (e) { console.warn('VT.audio', F[i].name, e); bad.push(`${F[i].name}: ${e.message}`); } } } finally { this.busy = null; VT.draw('side', 'sub'); } if (bad.length) toast(bad.length > 1 ? `Не добавились ${bad.length}: ${bad[0]}` : bad[0]); },
  pick(fn) { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'audio/*,' + Object.keys(this.EXT).map(x => '.' + x).join(); i.onchange = () => i.files.length && fn(i.files); i.click(); },
};

/* ================= панель «Звуки» ================= */
VT.jb = {
  open: '', t: s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = x => String(x).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; },
  MODE: { all: ['loop', 'По кругу'], mix: ['mix', 'Вперемешку'], one: ['loop1', 'Повторять этот трек'] },
  add(files, l) { let id = l; VT.audio.many(files, x => { const q = VT.w.snd; if (!id || !q.lists[id]) id = this.make(l === 'new' ? this.free('Новый плейлист') : Object.keys(q.lists).length ? this.free('Новый плейлист') : 'Музыка'); VT.patch([[`snd/lists/${id}/tr`, [...VT.w.snd.lists[id].tr, x]]], { undo: 'музыка: ' + x.n, grp: 'tr' + id }); this.open = id; VT.draw('side'); }); },
  free(n) { const S = new Set(Object.values(VT.w.snd.lists).map(l => l.n)); if (!S.has(n)) return n; let i = 2; while (S.has(n + ' ' + i)) i++; return n + ' ' + i; },
  make(n) { const id = uid(); VT.patch([['snd/lists/' + id, { id, n, o: Math.max(0, ...Object.values(VT.w.snd.lists).map(l => l.o || 0)) + 1, vol: 1, mode: 'all', tr: [] }]], { undo: 'новый плейлист' }); this.open = id; return id; },
  own(files, loop, then) { VT.audio.many(files, x => { x.loop = loop ? 1 : 0; VT.patch([['snd/own/' + x.id, x]], { undo: 'свой звук: ' + x.n }); then?.(x); }, loop ? .06 : .16); },
  name: s => s.startsWith('o:') ? VT.w.snd.own[s.slice(2)]?.n || 'Удалённый звук' : VT.tones.AMB[s]?.n || '', ic: s => s.startsWith('o:') ? 'music' : VT.tones.AMB[s]?.i || 'sound',
  beds: () => [...Object.entries(VT.tones.AMB).map(([k, a]) => [k, a.n, a.i]), ...Object.values(VT.w.snd.own).filter(o => o.loop).map(o => ['o:' + o.id, o.n, 'music'])],
  amb(k) { const s = VT.s, on = s.amb?.[k] > 0; VT.patch([[VT.P('amb', k), on ? undefined : .6]], { undo: `${on ? 'стихло' : 'звучит'}: ${this.name(k).toLowerCase()}` }); },

  now() {
    const D = VT.dj, p = D.p, t = D.track(); if (!t) return ''; const L = VT.w.snd.lists[p.l], pos = D.pos(), [mi, mn] = this.MODE[L.mode] || this.MODE.all, b = (a, i, tip, c = '') => `<button class="vi${c}" data-a="${a}" data-tip="${tip}" aria-label="${tip}">${VT.i(i)}</button>`;
    return `<section class="sn-now"><b data-tip="${esc(t.n)}">${esc(t.n)}</b><small>${esc(L.n)}</small><label class="sn-pos"><input type="range" min="0" max="${Math.max(1, Math.round(t.d))}" step="1" value="${Math.round(pos)}" data-set="pos" data-of="snd" style="--p:${pos / (t.d || 1) * 100}%" aria-label="Место в треке"><span><i>${this.t(pos)}</i><i>${this.t(t.d)}</i></span></label>
      <div class="sn-c">${b('snMode', mi, mn, L.mode === 'all' ? '' : ' on')}${b('snPrev', 'prev', 'Назад')}<button class="sn-pl" data-a="snPause" data-tip="${p.st ? 'Пауза' : 'Играть'}" data-key="${VT.keyOf('mplay')}" aria-label="${p.st ? 'Пауза' : 'Играть'}">${VT.i(p.st ? 'pause' : 'play')}</button>${b('snNext', 'next', 'Дальше')}${b('snEnd', 'stop', 'Выключить музыку')}</div><div data-of="snd">${VT.ui.rng('lvol', Math.round((L.vol ?? 1) * 100), 0, 150, 5, 'Для всех', '%')}</div></section>`;
  },
  // ведущий слушает трек один, музыку за столом это не трогает
  solo(t) { const S = VT.snd; if (S.live.has('pme')) { const same = this.me?.id === t?.id; S.cut('pme'); if (same || !t) return; } if (!t) return; this.me = t; if (S.off) return toast('У вас выключен звук'); S.shot(t.s, { key: 'pme', v: t.g || 1, bus: 'mus' }); },
  mine() { return VT.snd.live.has('pme') && this.me ? `<p class="sn-me">${VT.i('sound')}<span>Слышите только вы: ${esc(this.me.n)}</span><button class="vi" data-a="snSolo" data-tip="Остановить" aria-label="Остановить">${VT.i('stop')}</button></p>` : ''; },
  list(L) {
    const p = VT.dj.p, me = p?.l === L.id, run = me && p.st, op = this.open === L.id, d = L.tr.reduce((a, t) => a + (t.d || 0), 0), q = VT.w.snd;
    return `<article class="sn-l${me ? ' on' : ''}" data-drop="${L.id}"><div><button class="vi" data-a="snList" data-v="${L.id}" aria-label="${run ? 'Пауза' : 'Играть'}">${VT.i(run ? 'pause' : 'play')}</button><button class="sn-n" data-a="snOpen" data-v="${L.id}" aria-expanded="${op}"><b>${esc(L.n)}</b><small>${L.tr.length ? `${L.tr.length} ${VT.plural(L.tr.length, 'трек', 'трека', 'треков')}, ${this.t(d)}` : 'пусто'}</small></button>${q.fight === L.id ? `<i data-tip="Включается в бою">${VT.i('swords')}</i>` : ''}${VT.s?.mus === L.id ? `<i data-tip="Включается на этой сцене">${VT.i('map')}</i>` : ''}<button class="vi" data-a="snMenu" data-v="${L.id}" data-menu aria-label="Меню плейлиста">${VT.i('dots')}</button></div>${op ? `<div class="sn-t"><div data-sc="tr-${L.id}">${L.tr.map(t => `<div class="sn-i${me && p.i === t.id ? ' on' : ''}"><button data-a="snTrack" data-v="${L.id}|${t.id}"><span>${esc(t.n)}</span><em>${this.t(t.d)}</em></button><button class="vi" data-a="snTM" data-v="${L.id}|${t.id}" data-menu aria-label="Меню трека">${VT.i('dots')}</button></div>`).join('')}</div><button class="vb sm" data-a="snFiles" data-v="${L.id}">${VT.i('plus')}Добавить файлы</button></div>` : ''}</article>`;
  },
  tile: (a, v, n, i, on, r) => `<button class="${on ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}"${r ? ` data-r="${r}"` : ''}${n.length > 12 ? ` data-tip="${esc(n)}"` : ''}>${VT.i(i)}<span>${esc(n)}</span></button>`,
  draw() {
    const q = VT.w.snd, L = VT.dj.lists(), s = VT.s, U = VT.ui, on = Object.entries(s?.amb || {}).filter(([k, v]) => v > 0 && this.name(k)), up = VT.audio.busy, h = (n, b = '') => `<h6 class="sn-h"><span>${n}</span>${b}</h6>`, live = id => VT.snd.live.has('p' + id), plus = v => `<button class="vi" data-a="snOwn" data-v="${v}" data-tip="Добавить свой файл" aria-label="Добавить свой файл">${VT.i('plus')}</button>`;
    return `<div class="vs-b sn" data-sc="snd">${this.now()}${this.mine()}${up ? `<p class="sn-up">${VT.i('d20', 'spin')}<span>${up.n > 1 ? `${up.i} из ${up.n}: ` : ''}${esc(up.t)}</span></p>` : ''}
      ${h('Плейлисты', L.length ? `<button class="vi" data-a="snNew" data-tip="Новый плейлист" aria-label="Новый плейлист">${VT.i('plus')}</button>` : '')}${L.map(x => this.list(x)).join('') || `<button class="sn-0" data-a="snFiles" data-v="" data-drop="">${VT.i('music')}<b>Добавить музыку</b><small>Выберите файлы или перетащите их сюда</small></button>`}
      ${s ? `${h('Фон сцены', plus('1'))}${on.map(([k, v]) => `<div class="sn-a" data-of="snd"><button class="vi" data-a="snAmb" data-v="${esc(k)}" data-tip="Убрать" aria-label="Убрать">${VT.i(this.ic(k))}</button>${U.rng('amb:' + k, Math.round(v * 100), 5, 150, 5, this.name(k), '%')}</div>`).join('')}<div class="sb-g sn-g">${this.beds().map(([k, n, i]) => this.tile('snAmb', k, n, i, s.amb?.[k] > 0, k.startsWith('o:') ? 'snOM' : '')).join('')}</div>` : ''}
      ${h('Быстрые звуки', plus(''))}<div class="sb-g sn-g">${VT.tones.PADS.map(([k, n, i]) => this.tile('snPad', k, n, i, live(k))).join('')}${Object.values(q.own).filter(o => !o.loop).map(o => this.tile('snPad', 'o:' + o.id, o.n, 'music', live('o:' + o.id), 'snOM')).join('')}</div></div>
      <footer class="vs-f"><button class="vb${q.hush ? ' pri' : ''}" data-a="snHush" data-tip="${q.hush ? 'Вернуть музыку и фон' : 'Музыка и фон замолчат у всех. Ничего не сбросится'}">${VT.i(q.hush ? 'sound' : 'mute')}${q.hush ? 'Вернуть звук всем' : 'Тишина у всех'}</button></footer>`;
  },
  // полоска времени идёт сама, панель из-за неё не перерисовывается
  tick() { const e = VT.on && VT.host && VT.w && $('.sn-pos', VT.ui.el), t = e && VT.dj.track(); if (!t) return; const i = $('input', e), p = VT.dj.pos(); if (this.hold > performance.now()) return; i.value = Math.round(p); i.style.setProperty('--p', p / (t.d || 1) * 100 + '%'); $('i', e).textContent = this.t(p); },
  ownMenu(id, x, y) { const P = 'snd/own/' + id, O = () => VT.w.snd.own[id]; if (O()) VT.ui.menu(x, y, () => { const o = O(); return o ? `<div class="vm-p" data-of="_"><label class="vnm wide"><span>Название</span><input class="vf" data-set="n" value="${esc(o.n)}" maxlength="60"></label>${VT.ui.rng('v', Math.round((o.v ?? 1) * 100), 10, 200, 5, 'Громкость', '%')}${VT.ui.seg('loop', [['0', 'По кнопке'], ['1', 'Фоном по кругу']], o.loop ? '1' : '0')}<div class="sb-a"><button class="vb sm bad" data-a="del">${VT.i('trash')}Удалить</button></div></div>` : ''; }, { del: () => VT.patch([[P, undefined]], { undo: 'удаление звука' }) }, { w: 270, set(k, v, live) { if (live && k !== 'v') return; VT.patch([[`${P}/${k}`, k === 'v' ? v / 100 : k === 'loop' ? +v : v || 'Без названия']], { undo: 'свой звук', grp: 'ow' + id + k }); if (!live && k === 'loop') this.draw(); } }); },
};
VT.panels.sound = { n: 'Звуки', i: 'music', o: 45, gm: 1, draw: () => VT.jb.draw() };
setInterval(() => VT.jb.tick(), 500);
VT.ui.setters.snd = (k, v, live) => {
  if (k === 'pos') { VT.jb.hold = performance.now() + 700; if (live) { const e = $('.sn-pos i', VT.ui.el); if (e) e.textContent = VT.jb.t(v); } else VT.dj.seek(v); return; }
  VT.jb.live = live; try { if (k === 'lvol') VT.patch([[`snd/lists/${VT.dj.p?.l}/vol`, v / 100]]); else if (k.startsWith('amb:')) VT.patch([[VT.P('amb', k.slice(4)), v / 100]], { undo: 'громкость фона', grp: k }); } finally { VT.jb.live = false; }
};
{
  const J = VT.jb, D = VT.dj, two = b => b.dataset.v.split('|'), at = b => { const r = b.getBoundingClientRect(); return [r.right, r.bottom + 4]; };
  Object.assign(VT.ui.A, {
    snPause() { D.pause(); }, snPrev() { D.step(-1); }, snNext() { D.step(1); }, snEnd() { D.end(); }, snSolo() { J.solo(); }, snMode() { const l = D.p?.l, L = VT.w.snd.lists[l]; if (L) { const K = ['all', 'mix', 'one']; D.mode(l, K[(K.indexOf(L.mode) + 1) % 3]); toast(J.MODE[L.mode][1]); } },
    snList(b) { const l = b.dataset.v; if (D.p?.l === l) D.pause(); else if (VT.w.snd.lists[l].tr.length) D.play(l); else { J.open = l; VT.audio.pick(F => J.add(F, l)); } }, snOpen(b) { J.open = J.open === b.dataset.v ? '' : b.dataset.v; VT.draw('side'); }, snTrack(b) { const [l, i] = two(b); if (D.p?.l === l && D.p.i === i) D.pause(); else D.play(l, i); },
    snFiles(b) { VT.audio.pick(F => J.add(F, b.dataset.v)); }, snNew() { J.make(J.free('Новый плейлист')); VT.draw('side'); J.ren(J.open); }, snAmb(b) { J.amb(b.dataset.v); }, snPad(b) { VT.snd.pad(b.dataset.v); },
    snOwn(b) { const lp = !!b.dataset.v; VT.audio.pick(F => J.own(F, lp, x => { if (lp && VT.s) VT.patch([[VT.P('amb', 'o:' + x.id), .6]]); })); }, snOM(b, e) { J.ownMenu(b.dataset.v.slice(2), e.clientX, e.clientY); }, snHush() { VT.patch([['snd/hush', VT.w.snd.hush ? undefined : 1]]); },
    snMenu(b) {
      const id = b.dataset.v, q = VT.w.snd, L = q.lists[id], s = VT.s; VT.ui.menu(...at(b), () => VT.ui.items([['plus', 'Добавить файлы…', 'add'], ['note', 'Переименовать…', 'ren'], '-', ['swords', 'Включать в бою', 'fight', { on: q.fight === id, sub: 'После боя вернётся прежняя музыка' }], s && ['map', 'Включать на этой сцене', 'scene', { on: s.mus === id, sub: 'Когда туда придут игроки' }], '-', ['trash', 'Удалить плейлист…', 'del', { danger: 1 }]]), {
        add: () => VT.audio.pick(F => J.add(F, id)), ren: () => J.ren(id), fight: () => VT.patch([['snd/fight', q.fight === id ? '' : id]], { undo: 'музыка боя' }), scene: () => VT.patch([[VT.P('mus'), s.mus === id ? '' : id]], { undo: 'музыка сцены' }),
        del: async () => { if (L.tr.length && !await VT.ui.ask('Удалить плейлист?', `«${esc(L.n)}», ${L.tr.length} ${VT.plural(L.tr.length, 'трек', 'трека', 'треков')}. Вернуть можно через Ctrl+Z, пока стол открыт.`, { ok: 'Удалить', danger: true })) return; VT.patch([['snd/lists/' + id, undefined], ...(q.fight === id ? [['snd/fight', '']] : [])], { undo: 'удаление плейлиста' }); },
      }, { left: true });
    },
    snTM(b) {
      const [l, i] = two(b), q = VT.w.snd, T = q.lists[l].tr, k = T.findIndex(t => t.id === i), put = (L, u) => VT.patch([[`snd/lists/${l}/tr`, L]], { undo: u }), mv = d => { const L = [...T]; L.splice(k + d, 0, ...L.splice(k, 1)); put(L, 'порядок треков'); }, more = D.lists().filter(x => x.id !== l);
      VT.ui.menu(...at(b), () => VT.ui.items([['sound', VT.snd.live.has('pme') && J.me?.id === i ? 'Остановить' : 'Послушать одному', 'me', { sub: 'Игроки не услышат' }], '-', ['note', 'Переименовать…', 'ren'], ['up', 'Выше', 'up', { dis: !k }], ['down', 'Ниже', 'dn', { dis: k === T.length - 1 }], ...(more.length ? ['В другой плейлист', ...more.slice(0, 8).map(x => ['music', x.n, 'to', { v: x.id }])] : []), '-', ['trash', 'Убрать из плейлиста', 'del', { danger: 1 }]]), {
        me: () => J.solo(T[k]), up: () => mv(-1), dn: () => mv(1), ren: async () => { const n = await VT.ui.prompt('Название трека', T[k].n, { icon: 'music' }); if (n) put(T.map(t => t.id === i ? { ...t, n } : t), 'название трека'); }, del: () => put(T.filter(t => t.id !== i), 'трек убран'), to: x => VT.patch([[`snd/lists/${l}/tr`, T.filter(t => t.id !== i)], [`snd/lists/${x.dataset.v}/tr`, [...q.lists[x.dataset.v].tr, T[k]]]], { undo: 'трек в другой плейлист' }),
      }, { left: true });
    },
    // громкость: у каждого своя
    vol(b) {
      const U = VT.ui; U.drop(b, () => { const P = VT.pref, m = !VT.host && VT.w?.snd?.m; return `<div class="vm-p vl"><h5>Громкость у меня</h5>${m?.n && m.st ? `<p class="vl-n">${VT.i('music')}<span>${esc(m.n)}</span></p>` : ''}${U.rng('volume', P.volume, 0, 100, 1, 'Общая', '%')}${U.rng('volMus', P.volMus, 0, 100, 1, 'Музыка', '%')}${U.rng('volAmb', P.volAmb, 0, 100, 1, 'Фон', '%')}${U.rng('volFx', P.volFx, 0, 100, 1, 'Эффекты', '%')}<div class="sb-a"><button class="vb sm" data-a="mute">${VT.i(P.mute ? 'sound' : 'mute')}${P.mute ? 'Включить звук' : 'Без звука'}</button><button class="vb sm" data-a="more">${VT.i('gear')}Что слышно</button></div></div>`; },
        { mute() { VT.keys.mute.f(); return 'keep'; }, more: () => VT.prefs.open('snd') }, { right: true, w: 284, set(k, v, live) { VT.setPref(k, v); if (VT.pref.mute && v) VT.setPref('mute', false); if (!live && k === 'volFx') VT.snd.shot('dice'); if (!live) this.draw(); } });
    },
  });
  J.ren = async id => { const n = await VT.ui.prompt('Название плейлиста', VT.w.snd.lists[id]?.n || '', { icon: 'music' }); if (n) VT.patch([[`snd/lists/${id}/n`, n]], { undo: 'название плейлиста' }); };
  J.btn = () => { const m = VT.pref.mute || !VT.pref.volume; return `<button class="vi${m ? ' off' : ''}" data-a="vol" data-menu data-tip="${m ? 'Звук выключен' : 'Громкость'}" data-key="${VT.keyOf('mute')}" aria-label="Громкость">${VT.i(m ? 'mute' : 'sound')}</button>`; };
  Object.assign(VT.keys, { mute: { n: 'Выключить звук у себя', k: 'M', f: () => { VT.setPref('mute', !VT.pref.mute); if (!VT.pref.mute && !VT.pref.volume) VT.setPref('volume', 50); } }, mplay: { n: 'Музыка: играть или пауза', k: 'P', gm: 1, f: () => D.pause() }, sounds: { n: 'Звук на карте', k: 'U', gm: 1, f: () => VT.tools.set('sounds') } }); VT.mapKeys();
  // панель перерисуется, когда изменилось то, что на ней видно
  const side = () => { if (VT.on && VT.host && VT.pref.sideOpen && VT.side.cur === 'sound') VT.draw('side'); }; VT.sub('snd', side); VT.sub('scene', side); VT.sub('patch', ({ paths }) => { if (!VT.on || !VT.w) return; if (paths.some(p => p.startsWith('snd'))) VT.draw('sub'); if (!VT.host && paths.includes('snd')) VT.draw('top'); });
}

/* ---------- файлы с рабочего стола: на панель или на карту ---------- */
VT.jb.drop = root => {
  const on = (e, f) => VT.ui.on(root, e, f), ok = e => VT.host && VT.w && [...(e.dataTransfer?.types || [])].includes('Files') && e.target.closest?.('.vs-p[data-p="sound"]'), off = () => $$('.sn .over', root).forEach(x => x.classList.remove('over')); let last = null;
  on('dragover', e => { const p = ok(e); if (!p) return last && (off(), last = null); e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const b = e.target.closest('[data-drop]') || $('.sn-0', p); if (b !== last) { off(); b?.classList.add('over'); last = b; } }); on('dragleave', e => { if (!root.contains(e.relatedTarget)) { off(); last = null; } });
  on('drop', e => { const p = ok(e); if (!p) return; e.preventDefault(); off(); last = null; VT.jb.add(e.dataTransfer.files, e.target.closest('[data-drop]')?.dataset.drop || (VT.dj.lists().length ? 'new' : '')); });
};
// звук, брошенный на карту, встаёт туда, куда бросили
VT.jb.onMap = (F, p) => { const r = VT.stage.cv.getBoundingClientRect(), many = F.length > 1; VT.ui.menu(r.left + p.sx, r.top + p.sy, () => VT.ui.items([many ? `${F.length} ${VT.plural(F.length, 'файл', 'файла', 'файлов')}` : VT.audio.name(F[0].name), ['music', 'В музыку', 'list', { sub: 'Новый плейлист' }], !many && ['sound', 'Звук в этом месте', 'here', { sub: 'Слышно тем, кто рядом' }], ['storm', 'Фоном на всю сцену', 'bed'], ['play', 'В быстрые звуки', 'pad']]), { list: () => VT.jb.add(F, 'new'), here: () => VT.jb.own(F, true, x => VT.tools.list.sounds.make(p.x, p.y, { s: 'o:' + x.id })), bed: () => VT.jb.own(F, true, x => VT.patch([[VT.P('amb', 'o:' + x.id), .6]])), pad: () => VT.jb.own(F, false) }, { w: 250 }); };
// команды быстрого поиска
VT.jb.todo = add => { for (const L of VT.dj.lists()) if (L.tr.length) add('ml' + L.id, 'Музыка: ' + L.n, 'music', () => VT.dj.play(L.id), '', 'плейлист включить играть'); if (VT.dj.p) add('mend', 'Выключить музыку', 'stop', () => VT.dj.end(), '', 'плейлист стоп'); if (VT.s) for (const [k, n, i] of VT.jb.beds()) add('am' + k, `Фон: ${n.toLowerCase()}`, i, () => VT.jb.amb(k), '', 'звук атмосфера включить выключить'); for (const [k, n, i] of VT.tones.PADS) add('pd' + k, 'Звук: ' + n.toLowerCase(), i, () => VT.snd.pad(k), '', 'быстрый эффект'); };

/* ================= звук на карте ================= */
VT.tools.opt.snd ||= 'fire';
VT.tools.list.sounds = {
  n: 'Звук', i: 'sound', k: 'sounds', gm: 1, sel: null, off() { this.sel = null; }, all: () => Object.values(VT.s.sounds || {}), pt: p => VT.tools.list.lights.pt(p), cur: () => VT.jb.name(VT.tools.opt.snd || '') ? VT.tools.opt.snd : 'fire',
  near(p) { const S = VT.stage; let b = null, bd = 17; for (const l of this.all()) { const d = Math.hypot(S.sx(l.x) - p.sx, S.sy(l.y) - p.sy); if (d < bd) { bd = d; b = l; } } return b; },
  make(x, y, o = {}) { const e = { id: uid(), x, y, r: 30, s: this.cur(), v: .7, w: 'soft', t: '', on: true, ...o }; VT.patch([[VT.P('sounds', e.id), e]], { undo: 'звук на карте' }); this.sel = e.id; return e; },
  down(p) { const l = this.near(p); this.d = l ? { l } : { at: this.pt(p) }; this.sel = l?.id || null; }, move(p) { const d = this.d; if (!d) return; if (d.l) d.to = this.pt(p); else d.r = Math.hypot(p.x - d.at[0], p.y - d.at[1]) / VT.s.grid.size * VT.s.grid.dist; VT.stage.kick(); },
  up(p, still) { const d = this.d; this.d = null; if (!p || !d) return; if (d.l) { if (d.to) VT.patch([[VT.P('sounds', d.l.id, 'x'), d.to[0]], [VT.P('sounds', d.l.id, 'y'), d.to[1]]], { undo: 'сдвиг звука' }); return; } this.make(d.at[0], d.at[1], !still && d.r > 2 ? { r: Math.max(5, Math.round(d.r / 5) * 5) } : {}); },
  menu(p) { const l = this.near(p); if (l) { this.sel = l.id; VT.soundMenu(l, p); } return true; }, dbl(p) { const l = this.near(p); if (l) VT.patch([[VT.P('sounds', l.id, 'on'), l.on === false]], { undo: 'звук на карте' }); },
  key(k) { if ((k === 'Delete' || k === 'Backspace') && this.sel) { VT.patch([[VT.P('sounds', this.sel), undefined]], { undo: 'удаление звука' }); this.sel = null; return true; } return false; }, esc() { if (this.sel) { this.sel = null; VT.stage.kick(); return true; } return false; },
  over(x) {
    const S = VT.stage, d = this.d, c = '#7fc8ff', ring = (X, Y, r, dash, f) => { x.beginPath(); x.arc(X, Y, r, 0, 7); if (f) { x.fillStyle = VT.rgba(c, .07); x.fill(); } x.setLineDash(dash ? [6, 6] : []); x.strokeStyle = 'rgba(8,6,5,.6)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = c; x.lineWidth = 1.6; x.stroke(); x.setLineDash([]); };
    for (const l of this.all()) { const at = d?.l === l && d.to || [l.x, l.y], X = S.sx(at[0]), Y = S.sy(at[1]), on = l.id === this.sel; if (on) ring(X, Y, VT.ftPx(l.r) * S.cam.z, true, 1); x.beginPath(); x.arc(X, Y, 14, 0, 7); x.fillStyle = 'rgba(14,11,9,.9)'; x.fill(); x.strokeStyle = on ? '#fff' : c; x.lineWidth = on ? 2.4 : 1.6; x.stroke(); x.globalAlpha = l.on === false ? .35 : 1; S.icon(x, VT.jb.ic(l.s), X, Y, 18, c, 1.8); x.globalAlpha = 1; }
    if (d?.at && d.r > 2) { const X = S.sx(d.at[0]), Y = S.sy(d.at[1]), f = Math.max(5, Math.round(d.r / 5) * 5); ring(X, Y, VT.ftPx(f) * S.cam.z, true, 1); S.plate(x, X, Y - 26, `${f} ${VT.s.grid.units}`, { icon: VT.jb.ic(this.cur()), col: c, size: 12 }); }
  },
};
VT.soundMenu = (l0, p) => { const id = l0.id; VT.ui.menu(p.e.clientX + 16, p.e.clientY - 20, () => { const l = VT.s.sounds[id], U = VT.ui; return l ? `<div class="vm-p"><h5>Звук на карте</h5>${U.sw('on', l.on !== false, 'Звучит')}${U.sel('s', VT.jb.beds().map(b => b.slice(0, 2)), l.s, 'Что')}${U.rng('r', l.r, 5, 200, 5, 'Слышно', ' фт')}${U.rng('v', Math.round(l.v * 100), 5, 200, 5, 'Громкость', '%')}${U.sel('w', [['soft', 'Глушат'], ['stop', 'Не пускают'], ['off', 'Не мешают']], l.w, 'Стены')}${U.sel('t', [['', 'Всегда'], ['day', 'Днём'], ['night', 'Ночью']], l.t || '', 'Когда')}<div class="sb-a"><button class="vb sm" data-a="dup">${VT.i('copy')}Копия</button><button class="vb sm bad" data-a="del">${VT.i('trash')}Удалить</button></div></div>` : ''; }, { del: () => VT.patch([[VT.P('sounds', id), undefined]], { undo: 'удаление звука' }), dup: () => { const n = { ...VT.s.sounds[id], id: uid() }; n.x += VT.s.grid.size; VT.patch([[VT.P('sounds', n.id), n]], { undo: 'копия звука' }); } }, { w: 280, set(k, v, live) { VT.patch([[VT.P('sounds', id, k), k === 'v' ? v / 100 : v]], { undo: 'настройка звука', grp: 'so' + id + k }); if (!live) this.draw(); } }); };
VT.jb.sub = (head, pick) => `${head('Звук на карте')}${pick('snd', VT.jb.beds().map(([k, n, i]) => [k, n, i, '#7fc8ff']), VT.tools.list.sounds.cur())}<p class="vhint">Щелчок ставит, протяжка задаёт, как далеко слышно. Игроки слышат от своих фишек</p>`;
