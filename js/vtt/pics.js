/* Картинки в чате: приложить файлом, из буфера или мышью, посмотреть на весь экран.
   В ленту уходит только ссылка:  pics: [{ r: 'a:…', w, h }].  Сама картинка к этому времени уже лежит в облаке комнаты, и о ней никто, кроме адресатов, не узнаёт.
   Складывать туда файлы может только ведущий, поэтому игрок сначала передаёт картинку ему:
     игрок → ведущий  pic { id, n, type, size }   «возьмёшь?»        ведущий → игрок  pic { id, need } | { id, ok } | { id, no: почему }
     игрок → ведущий  pic { id, i, b }            кусок в base64 */
'use strict';
VT.pics = {
  L: [], out: [], MAX: 6, GM: 8e6, PL: 3e6, CH: 48e3, RX: /^a:[0-9a-f]{24}$/, TYPE: /^image\/(webp|png|jpeg|gif|avif)$/, inn: new Map(), ask: new Map(),
  can() { if (!VT.w) return false; if (VT.host) return true; if (!VT.cfg('plPics')) { toast('Ведущий выключил картинки от игроков'); return false; } if (!VT.net.on || VT.net.away) { toast('Нет связи с ведущим, подождите'); return false; } return true; },
  pick() { if (!this.can()) return; const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => i.files.length && this.add(i.files); i.click(); },
  async add(F) {
    F = [...F].filter(f => /^image\//.test(f.type)); if (!F.length) return toast('Сюда подойдёт только картинка'); if (!this.can()) return; const lim = VT.host ? this.GM : this.PL, w = VT.w.id;
    for (const f of F) {
      if (this.L.length >= this.MAX) { toast(`В одном сообщении не больше ${this.MAX} картинок`); break; }
      try { const a = await VT.assets.add(f, { max: 1600, q: .84, kind: 'chat', gif: lim }); if (VT.w?.id !== w) return; if (a.size > lim) { toast('Слишком большая картинка: ' + f.name); continue; } if (!this.L.some(x => x.r === a.ref)) this.L.push({ r: a.ref, w: a.w, h: a.h }); } catch { toast('Картинка не открылась: ' + f.name); }
    }
    VT.draw('side'); VT.chat.focus();
  },
  // кому и от чьего имени, решено в момент отправки: пока картинка грузится, можно писать дальше уже другому
  async send() {
    const C = VT.chat, o = { P: this.L, text: C.text.trim().slice(0, 2000), to: C.to, char: C.me(), w: VT.w.id }; if (!o.P.length || !this.can()) return; this.L = []; C.text = C.adv = ''; this.out.push(o); VT.draw('side');
    try {
      if (VT.net.on) { const ids = o.P.map(p => p.r.slice(2)); if (VT.host) await VT.net.share(ids); else for (const id of ids) await this.give(id); } if (VT.w?.id !== o.w) return; if (!VT.host && !VT.net.on) throw new Error('пропала связь');
      const at = C.to; C.to = o.to; try { C.send({ kind: 'msg', text: o.text, pics: o.P, char: o.char, ...(o.text ? {} : { label: 'Картинка' }) }); } finally { C.to = at; }
    } catch (e) { if (VT.w?.id === o.w) { this.L = [...o.P, ...this.L].slice(0, this.MAX); C.text = [o.text, C.text].filter(Boolean).join(' '); VT.ui.put('chat', C.text); toast('Картинка не отправилась: ' + e.message); } } finally { this.out = this.out.filter(x => x !== o); VT.draw('side'); }
  },
  strip() { const B = this.out.flatMap(o => o.P); return B.length || this.L.length ? `<div class="ch-dr">${B.map(p => `<span class="wait">${VT.assets.tag(p.r)}${VT.i('d20', 'spin')}</span>`).join('')}${this.L.map((p, i) => `<span>${VT.assets.tag(p.r)}<button class="vi" data-a="chPicX" data-v="${i}" aria-label="Убрать картинку">${VT.i('x')}</button></span>`).join('')}</div>` : ''; },

  /* ---------- в ленте ---------- */
  of(r) { return (Array.isArray(r?.pics) ? r.pics : []).filter(p => this.RX.test(p?.r || '')).slice(0, this.MAX); },
  html(r) { const L = this.of(r), n = L.length; return n ? `<div class="ch-ps n${Math.min(n, 3)}">${L.map((p, i) => { const w = clamp(+p.w || 4, 1, 1e4), h = clamp(+p.h || 3, 1, 1e4); return `<button data-a="chPic" data-v="${esc(r.id)}" data-i="${i}"${n > 1 ? '' : ` style="width:min(100%,${Math.round(Math.max(48, Math.min(w, 250 * w / h)))}px);aspect-ratio:${w}/${h}"`} aria-label="Открыть картинку">${VT.i('image')}${VT.assets.tag(p.r)}</button>`; }).join('')}</div>` : ''; },

  /* ---------- на весь экран: колесо приближает, мышь двигает, стрелки листают ---------- */
  view(L, i = 0) {
    this.shut?.(true); const el = document.createElement('div'); el.className = 'pv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Картинка'); let z = 1, x = 0, y = 0; const put = () => { const m = $('.pv-i img', el); if (m) m.style.transform = z === 1 ? '' : `translate(${x}px,${y}px) scale(${z})`; el.classList.toggle('zm', z > 1); };
    const draw = () => { z = 1; x = y = 0; el.innerHTML = `<div class="pv-i">${VT.i('image')}${VT.assets.tag(L[i].r)}</div>${L.length > 1 ? `<button class="vb pv-n l" aria-label="Предыдущая">${VT.i('chev', 'flip')}</button><button class="vb pv-n r" aria-label="Следующая">${VT.i('chev')}</button>` : ''}<button class="vb pv-x" aria-label="Закрыть">${VT.i('x')}</button>`; }, go = d => { i = (i + d + L.length) % L.length; draw(); };
    const zoom = (k, cx, cy) => { const X = cx - innerWidth / 2, Y = cy - innerHeight / 2, n = clamp(z * k, 1, 8); k = n / z; x = n === 1 ? 0 : X - (X - x) * k; y = n === 1 ? 0 : Y - (Y - y) * k; z = n; put(); };
    const key = e => { if (!el.isConnected) return removeEventListener('keydown', key, true); if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); shut(); } else if (L.length > 1 && /^Arrow(Left|Right)$/.test(e.key)) go(e.key === 'ArrowLeft' ? -1 : 1); else if (e.ctrlKey || e.metaKey || /^F\d/.test(e.key)) return; e.stopImmediatePropagation(); }, shut = now => { removeEventListener('keydown', key, true); if (this.shut === shut) this.shut = null; if (now || !VT.motion) return el.remove(); el.classList.add('out'); setTimeout(() => el.remove(), 150); }; this.shut = shut;
    el.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('.pv-x')) return shut(); const n = e.target.closest('.pv-n'); if (n) go(n.classList.contains('l') ? -1 : 1); }); el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -180, 180) * .0022), e.clientX, e.clientY); }, { passive: false }); el.addEventListener('dblclick', e => { if (e.target.closest('img')) zoom(z > 1 ? .01 : 2.5, e.clientX, e.clientY); });
    el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; const a = [e.clientX, e.clientY, x, y], img = !!e.target.closest('img'); let mv = false; el.setPointerCapture(e.pointerId); const go = q => { mv ||= Math.hypot(q.clientX - a[0], q.clientY - a[1]) > 5; if (z > 1) { x = a[2] + q.clientX - a[0]; y = a[3] + q.clientY - a[1]; put(); } }, up = () => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); if (!mv && !img) shut(); }; el.addEventListener('pointermove', go); el.addEventListener('pointerup', up); });
    draw(); VT.ui.hideTip(); VT.ui.closeMenu(); document.activeElement?.blur?.(); VT.ui.el.appendChild(el); addEventListener('keydown', key, true);
  },

  /* ---------- игрок передаёт картинку ведущему ---------- */
  async give(id) {
    const r = await VT.db.get('assets', id), b = r?.blob; if (!b) throw new Error('файл пропал'); const n = Math.ceil(b.size / this.CH), wait = ms => new Promise((ok, no) => { const t = setTimeout(() => { this.ask.delete(id); no(new Error('ведущий не отвечает')); }, ms); this.ask.set(id, d => { clearTimeout(t); this.ask.delete(id); d.no ? no(new Error(String(d.no).slice(0, 120))) : ok(d); }); }), put = o => { if (VT.net.send({ k: 'pic', id, ...o }) === false) throw new Error('пропала связь'); };
    let w = wait(15e3); w.catch(() => { }); put({ n, type: b.type, size: b.size }); if ((await w).ok) return; w = wait(60e3); w.catch(() => { });
    for (let i = 0; i < n; i++) { const u = new Uint8Array(await b.slice(i * this.CH, (i + 1) * this.CH).arrayBuffer()); let s = ''; for (let k = 0; k < u.length; k += 8192) s += String.fromCharCode(...u.subarray(k, k + 8192)); while (Room.ws?.bufferedAmount > 4e5) await new Promise(ok => setTimeout(ok, 40)); put({ i, b: btoa(s) }); } await w;
  },
  // ведущий собрал все куски: проверяем, что это та самая картинка, и кладём в облако
  async join(by, x) { const no = t => VT.net.to(by, { k: 'pic', id: x.id, no: t }); try { const P = x.L.map(s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }), blob = new Blob(P, { type: x.type }); if (blob.size !== x.size || await VT.hash(await blob.arrayBuffer()) !== x.id) return no('файл дошёл с ошибкой'); const bm = await createImageBitmap(blob).catch(() => null); if (!bm) return no('это не картинка'); const { width: w, height: h } = bm; bm.close?.(); await VT.db.put('assets', { id: x.id, blob, w, h, name: '', kind: 'chat', at: Date.now() }); await this.took(by, x.id); } catch (e) { console.warn('VT.pics', e); no('не вышло сохранить'); } },
  async took(by, id) { try { await VT.net.share([id]); VT.net.to(by, { k: 'pic', id, ok: 1 }); } catch (e) { console.warn('VT.pics', e); VT.net.to(by, { k: 'pic', id, no: 'облако не приняло файл' }); } },

  /* ---------- бросить файл на чат, вставить из буфера ---------- */
  drop(root) {
    const on = (e, f) => VT.ui.on(root, e, f), at = e => [...(e.dataTransfer?.types || [])].includes('Files') && VT.w ? e.target.closest?.('.vs-p[data-p="feed"]') : null; let last = null; const off = () => { last?.classList.remove('give'); last = null; };
    on('dragover', e => { const p = at(e); if (!p) return off(); e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (p !== last) { off(); last = p; p.classList.add('give'); } }); on('dragleave', e => { if (!root.contains(e.relatedTarget)) off(); }); on('drop', e => { const p = at(e); off(); if (!p) return; e.preventDefault(); this.add(e.dataTransfer.files); });
    on('paste', e => { const c = e.clipboardData; if (!c || !e.target.closest?.('.ch-in textarea')) return; const F = [...c.files].filter(f => /^image\//.test(f.type)); if (!F.length || c.getData('text/plain').trim()) return; e.preventDefault(); this.add(F); });
  },
};
VT.net.G.pic = function (d, by) {
  const P = VT.pics, id = String(d.id || ''); if (!this.sh.has(by) || !/^[0-9a-f]{24}$/.test(id)) return; const no = t => { P.inn.delete(by); this.to(by, { k: 'pic', id, no: t }); };
  if (d.b == null) { if (!VT.cfg('plPics')) return no('ведущий выключил картинки от игроков'); if (!P.TYPE.test(d.type) || !(d.size > 0 && d.size <= P.PL) || d.n !== Math.ceil(d.size / P.CH)) return no('слишком большая или не картинка'); P.inn.set(by, { id, n: d.n, type: d.type, size: d.size, L: [], got: 0 }); VT.db.get('assets', id).then(r => r ? (P.inn.delete(by), P.took(by, id)) : this.to(by, { k: 'pic', id, need: 1 })); return; }
  const x = P.inn.get(by); if (!x || x.id !== id || !Number.isInteger(d.i) || d.i < 0 || d.i >= x.n || x.L[d.i] || typeof d.b !== 'string' || d.b.length > P.CH * 1.4) return; x.L[d.i] = d.b; if (++x.got === x.n) { P.inn.delete(by); P.join(by, x); }
};
VT.net.P.pic = d => { VT.pics.ask.get(d.id)?.(d); };
Object.assign(VT.ui.A, {
  chImg() { VT.pics.pick(); }, chPicX(b) { VT.pics.L.splice(+b.dataset.v, 1); VT.draw('side'); VT.chat.caret(); },
  chPic(b) { const r = VT.chat.log().find(x => x.id === b.dataset.v), L = VT.pics.of(r); if (L.length) VT.pics.view(L, clamp(+b.dataset.i || 0, 0, L.length - 1)); },
});
