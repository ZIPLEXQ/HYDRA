/* Хранилище стола на этом устройстве: IndexedDB «hydra-vtt».
     worlds  — мир без сцен { id, name, … }        scenes — { k: 'мир/сцена', w, s: сцена }
     assets  — картинки { id: отпечаток, blob, w, h, name, kind, at }
     fog     — разведанное { k: 'мир/сцена/кто', png }   backups — копии мира { k, w, at, name, data }
   Картинки лежат отдельно, поэтому автосохранение мира лёгкое. */
'use strict';
VT.db = {
  _p: null, mem: null,
  open() {
    return this._p ||= new Promise((ok, no) => {
      const r = indexedDB.open('hydra-vtt', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('worlds', { keyPath: 'id' });
        d.createObjectStore('scenes', { keyPath: 'k' }).createIndex('w', 'w');
        d.createObjectStore('assets', { keyPath: 'id' });
        d.createObjectStore('fog', { keyPath: 'k' });
        d.createObjectStore('backups', { keyPath: 'k' }).createIndex('w', 'w');
      };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
      r.onerror = () => no(r.error); r.onblocked = () => no(new Error('хранилище занято другим окном'));
    }).catch(e => { console.error('VT.db', e); toast('Хранилище стола недоступно: мир не сохранится на этом устройстве'); this.mem = {}; return null; });
  },
  async tx(store, mode, f) {
    const d = await this.open();
    if (!d) return f(null, this.mem[store] ||= new Map());
    return new Promise((ok, no) => { const t = d.transaction(store, mode), s = t.objectStore(store); let out; const r = f(s); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || new Error('запись не удалась')); });
  },
  key: { worlds: 'id', assets: 'id', scenes: 'k', fog: 'k', backups: 'k' },
  get(st, k) { return this.tx(st, 'readonly', (s, m) => s ? s.get(k) : m.get(k)); },
  put(st, v) { return this.tx(st, 'readwrite', (s, m) => s ? s.put(v) : void m.set(v[this.key[st]], v)); },
  del(st, k) { return this.tx(st, 'readwrite', (s, m) => s ? s.delete(k) : void m.delete(k)); },
  all(st, w) { return this.tx(st, 'readonly', (s, m) => s ? (w ? s.index('w').getAll(w) : s.getAll()) : [...m.values()].filter(x => !w || x.w === w)); },
  keys(st, w) { return this.tx(st, 'readonly', (s, m) => s ? (w ? s.index('w').getAllKeys(w) : s.getAllKeys()) : [...m.keys()]); },
};

/* ---------- картинки ----------
   Ссылка на картинку — строка: «a:отпечаток» (загруженная), «i:значок:#цвет» (силуэт из набора),
   «t:буквы:#цвет», «u:адрес» (файл приложения). */
VT.assets = {
  _url: new Map(), _wait: new Map(),
  async add(file, { max = 0, q = .88, kind = 'pic', name = '', gif = 0 } = {}) {
    let blob = file, bm = await createImageBitmap(file).catch(() => null);
    if (!bm) { const im = await VT.img(URL.createObjectURL(file)); bm = await createImageBitmap(im); }   // svg
    let { width: w, height: h } = bm;
    const k = max ? Math.min(1, max / Math.max(w, h)) : 1;
    // большие и тяжёлые картинки пережимаем в WebP: карта в 20 МБ превращается в 2–4 МБ без видимой разницы
    if (!(gif && file.type === 'image/gif' && file.size <= gif) && (k < 1 || (file.size > 600e3 && file.type !== 'image/webp') || !/^image\/(webp|png|jpeg|gif|avif)$/.test(file.type))) {
      w = Math.round(w * k); h = Math.round(h * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, w, h);
      const b = await new Promise(r => cv.toBlob(r, 'image/webp', q));
      if (b && (k < 1 || b.size < file.size)) blob = b;
    }
    bm.close?.();
    const id = await VT.hash(await blob.arrayBuffer());
    if (!await VT.db.get('assets', id)) await VT.db.put('assets', { id, blob, w, h, name: name || file.name || '', kind, at: Date.now() });
    VT.emit('asset', id);
    return { id, w, h, ref: 'a:' + id, size: blob.size };
  },
  // запись картинки: сначала с этого устройства, потом из облака комнаты
  async rec(id) {
    let r = await VT.db.get('assets', id); if (r) return r;
    if (this._wait.has(id)) return this._wait.get(id);
    const p = (async () => {
      const blob = await VT.net?.fetchAsset(id); if (!blob) return null;
      r = { id, blob, w: 0, h: 0, name: '', kind: 'net', at: Date.now() }; VT.db.put('assets', r).catch(() => { }); return r;
    })().finally(() => this._wait.delete(id));
    this._wait.set(id, p); return p;
  },
  async url(ref) {
    if (!ref) return ''; if (this._url.has(ref)) return this._url.get(ref);
    let u = '';
    if (ref.startsWith('a:')) { const r = await this.rec(ref.slice(2)); if (r) u = URL.createObjectURL(r.blob); }
    else if (ref.startsWith('i:m.') && !await this.mobs()) return '';
    else if (ref.startsWith('u:')) u = ref.slice(2);
    else if (ref.startsWith('data:')) u = ref;
    else u = this.draw(ref).toDataURL('image/webp', .9);
    if (u) this._url.set(ref, u); return u;
  },
  peek(ref) { return this._url.get(ref) || ''; },
  // силуэты мобов приходят отдельным файлом, когда на столе появляется первый моб
  mobs() { return window.LIB_MON_IC ? Promise.resolve(true) : libNeed('data/mon-icons.js').then(() => true, e => { console.error(e); return false; }); },
  // <img>, который сам подставит картинку, когда она найдётся
  tag(ref, cls = '', alt = '') {
    const u = this.peek(ref); if (u) return `<img class="${cls}" src="${u}" alt="${esc(alt)}" draggable="false">`;
    if (ref) this.url(ref).then(x => { if (x) for (const el of $$(`img[data-ref="${CSS.escape(ref)}"]`)) { el.src = x; el.removeAttribute('data-ref'); } });
    return `<img class="${cls}" data-ref="${esc(ref || '')}" alt="${esc(alt)}" draggable="false">`;
  },
  // картинка для видеокарты
  async bitmap(ref, max = 0) {
    if (/^i:m\./.test(ref) && !await this.mobs()) return null; if (/^[it]:/.test(ref)) return this.draw(ref);
    const u = await this.url(ref); if (!u) return null;
    const im = await VT.img(u); let w = im.naturalWidth || 512, h = im.naturalHeight || 512;
    const k = max ? Math.min(1, max / Math.max(w, h)) : 1;
    const o = { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' };
    if (k < 1) { w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); Object.assign(o, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); }
    return createImageBitmap(im, o);
  },
  // рисованная фишка: силуэт или буквы на цветном диске
  draw(ref, S = 256) {
    const [t, v, col = '#7a6a55'] = ref.split(':'), cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
    const [r, g, b] = VT.hex(col).map(c => c * 255), mix = (k, a) => `rgb(${[r, g, b].map(c => Math.round(c * k + a)).join(',')})`;
    const gr = x.createRadialGradient(S * .42, S * .34, S * .04, S / 2, S / 2, S * .62); gr.addColorStop(0, mix(.62, 26)); gr.addColorStop(.6, mix(.34, 12)); gr.addColorStop(1, mix(.13, 6));
    x.fillStyle = gr; x.fillRect(0, 0, S, S); const mob = t === 'i' && v.startsWith('m.') && window.LIB_MON_IC?.[v.slice(2)];
    if (mob) { const k = S * .66 / 512, o = S * .17, P = new Path2D(mob); x.translate(o, o); x.scale(k, k); x.save(); x.translate(4, 14); x.fillStyle = 'rgba(0,0,0,.45)'; x.fill(P); x.restore(); x.fillStyle = mix(.42, 148); x.fill(P); }
    else if (t === 'i' && typeof FI !== 'undefined' && FI[v]) {
      const k = S * .64 / 64, o = S * .18; x.translate(o, o + S * .012); x.scale(k, k);
      const paint = (c, dy) => { x.save(); x.translate(0, dy); x.fillStyle = c; for (const m of FI[v].matchAll(/<path([^>]*)>/g)) { const d = / d="([^"]+)"/.exec(m[1]); if (d) x.fill(new Path2D(d[1]), /evenodd/.test(m[1]) ? 'evenodd' : 'nonzero'); } x.restore(); };
      paint('rgba(0,0,0,.45)', 1.6); paint(mix(.42, 148), 0);
    } else {
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(S * (String(v).length > 1 ? .38 : .5))}px "Cormorant SC","Segoe UI",serif`;
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillText(v || '?', S / 2, S * .53 + 3); x.fillStyle = mix(.4, 150); x.fillText(v || '?', S / 2, S * .53);
    }
    return cv;
  },
  // что занимает место; удаляем картинки, на которые никто не ссылается
  async sweep() {
    const used = new Set(), eat = o => { const s = JSON.stringify(o); for (const m of s.matchAll(/a:([0-9a-f]{24})/g)) used.add(m[1]); };
    (await VT.db.all('worlds')).forEach(eat); (await VT.db.all('scenes')).forEach(eat); (await VT.db.all('backups')).forEach(eat); if (VT.w) eat(VT.w); eat(Room.log || []); eat(VT.chat.loc); const old = Date.now() - 30 * 864e5;   // картинки чата живут месяц, как и в облаке
    let n = 0, b = 0; for (const a of await VT.db.all('assets')) if (!used.has(a.id) && !(a.kind === 'chat' && a.at > old)) { n++; b += a.blob?.size || 0; await VT.db.del('assets', a.id); }
    return { n, b };
  },
};
