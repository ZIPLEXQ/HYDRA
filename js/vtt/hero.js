/* Герои за столом: чей герой, его лист, панель игрока, список героев у ведущего.
   Герой — запись мира actors/ид:
     { id, kind: 'pc', name, img (квадрат для фишки), face (фото целиком), char (лист HYDRA без фото), owner (pid игрока),
       free (игроки могут взять), sub (строка под именем), pp, src: { pid, cid } — откуда пришёл, d — что уже выведено из листа }
   Хиты, КД, состояния, скорость и зрение фишек ведущий сам выводит из листа: VT.syncActor().
   Пока герой открыт, App.cur — рабочая копия его листа, а методы App подменены (HOOK): правки уходят на стол.
   Персонажи этого устройства (pg.chars) меняются только в mirror(), и перед этим сохраняется резервная копия. */
'use strict';
VT.sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
VT.blobOf = u => { const m = /^data:([^;,]+)[^,]*?(;base64)?,(.*)$/s.exec(u), b = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: m[1] }); };
VT.shrink = async (url, max, q = .86) => { const im = await VT.img(url), k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height); return cv.toDataURL('image/webp', q); };

VT.hero = {
  id: '', c: null, base: new Map(), pend: new Map(), seq: 0, app: null, shown: false, img: '', skip: '', busy: '', fresh: '',

  /* ================= кто есть ================= */
  a(id = this.id) { return VT.w?.actors[id] || null; },
  pcs() { return Object.values(VT.w?.actors || {}).filter(a => a.kind === 'pc'); },
  mine() { return this.pcs().filter(a => a.char && a.owner === VT.me); },
  // «Плут 5, полурослик»
  sub(c, lvl) { return [`${c.cls || 'Уровень'} ${lvl || c.level || 1}`, c.race].filter(Boolean).join(', '); },

  /* ================= рабочая копия листа ================= */
  take(id) {
    if (!this.a(id)?.char) return false; if (this.id === id && this.c) return true; this.push();
    if (!this.app) { App.flush(); const k = this.app = { cur: App.cur, undo: App._undo, f: {} }; for (const n in this.HOOK) { k.f[n] = App[n]; App[n] = this.HOOK[n]; } }
    this.id = id; const a = this.a(), c = this.c = normalize(VT.clone(a.char)); this.base = new Map(Object.entries(a.char).map(([k, v]) => [k, JSON.stringify(v)])); this.pend.clear();
    const f = a.face || a.img; this.img = c.portrait = (f && VT.assets.peek(f)) || ''; if (f && !c.portrait) VT.assets.url(f).then(u => { if (u && this.id === id && this.c === c && !c.portrait) { this.img = c.portrait = u; App.render(); } });
    App.cur = c; App._undo = null; App.R = calc(c); Room.as = VT.host ? a.name : ''; return true;
  },
  // вернуть листу программы его персонажа
  off() {
    this.close(); if (!this.app) return; this.push(); this.mirror(); const k = this.app; closePop(); this.app = null; for (const n in k.f) App[n] = k.f[n];
    App.cur = App.chars.find(c => c.id === k.cur.id) || k.cur; App._undo = k.undo; App.R = calc(App.cur); this.id = ''; this.c = null; this.base.clear(); this.pend.clear(); this.img = Room.as = '';
  },
  HOOK: {
    touch() { App.cur.updated = Date.now(); VT.hero.later(); },
    flush() { VT.hero.push(); VT.hero.mirror(); }, saveAll() { VT.hero.push(); }, drawChars() { }, open() { }, add() { },
    undo() { const u = App._undo, H = VT.hero; App._undo = null; if (!u || u.id !== App.cur.id) return; const p = H.c.portrait; H.c = App.cur = normalize(JSON.parse(u.json)); if (!App.cur.portrait && p === H.img) App.cur.portrait = p; App.cur.updated = Date.now(); H.push(); App.render(); },
    render() {
      const H = VT.hero; if (H.shown) { const sh = $('#sheet'), y = sh.scrollTop; H.app.f.render.call(App); sh.scrollTop = y; }
      else { App.R = calc(App.cur); App.focusNew = ''; if (App._undo?.pending) { App._undo.pending = false; toast(App._undo.msg, { label: 'Отменить', run: () => App.undo() }); } }
      VT.draw('side', 'card');
    },
  },
  /* правки рабочей копии → стол: сравниваем по ключам листа, длинные списки шлём только изменёнными строками */
  push() {
    const a = this.a(), c = this.c; if (!c || !a?.char || (!VT.host && (!VT.net.on || VT.net.away))) return; const L = [];   // без связи правки ждут здесь
    for (const k in c) if (k !== 'portrait' && c[k] !== undefined) { const j = JSON.stringify(c[k]); if (j !== this.base.get(k)) L.push([k, j]); }
    for (const k of this.base.keys()) if (k !== 'portrait' && c[k] === undefined) L.push([k]);
    const img = c.portrait !== this.img ? c.portrait || '' : null; if (img === null && L.every(x => x[0] === 'updated')) { if (L.length) c.updated = a.char.updated; return; }
    if (!VT.host && !VT.net.send({ k: 'char', id: a.id, i: ++this.seq, l: L.map(([k, j]) => [k, ...this.delta(k, j)]), ...(img === null ? {} : { img }) })) return;
    if (img !== null) this.img = c.portrait; for (const [k, j] of L) { j === undefined ? this.base.delete(k) : this.base.set(k, j); if (!VT.host) this.pend.set(k, this.seq); }
    VT.patch(L.map(([k, j]) => [`actors/${a.id}/char/${k}`, j === undefined ? undefined : JSON.parse(j)]), this.mark(a)); if (VT.host && img !== null) this.face(a.id, img); this.mirrorLater();
  },
  // ведущий записал правку номер i
  ok(i) { for (const [k, n] of this.pend) if (n <= i) this.pend.delete(k); },
  mark: a => ({ undo: 'лист: ' + a.name, grp: 'char' + a.id + Math.floor(Date.now() / 2500) }),
  delta(k, j) {
    if (j === undefined) return []; const now = JSON.parse(j), was = JSON.parse(this.base.get(k) || 'null'); if (j.length < 1500 || !Array.isArray(was) || !Array.isArray(now) || [...was, ...now].some(x => !x?.id)) return [now];
    const W = new Map(was.map(x => [x.id, JSON.stringify(x)])), ids = L => L.map(x => x.id); return [{ $: 1, o: ids(was).join() === ids(now).join() ? 0 : ids(now), s: now.filter(x => W.get(x.id) !== JSON.stringify(x)) }, VT.sum(j)];
  },
  // стол изменился: ведущий пересчитывает фишки, у открытого листа обновляется рабочая копия
  seen(paths) {
    const ids = new Set(), keys = new Set(), old = new Set(), my = this.a(), keep = !!my?.char && (VT.host || my.owner === VT.me); let own = false, mine = false;
    for (const p of paths) {
      const k = p.split('/'); if (k[0] === 'scenes' && k[2] === 'tokens' && k.length === 4 && VT.host) this.fix(k[1], k[3]); if (k[0] !== 'actors') continue;
      ids.add(k[1]); if (!k[2] || k[2] === 'owner' || (k[2] === 'char' && !k[3])) own = true; if (k[2] === 'char' && k[3]) { (k[3] === 'updated' ? keys : old).add(k[1]); if (keep && k[1] === this.id) mine = this.pull(k[3]) || mine; } if (keep && k[2] === 'face' && k[1] === this.id) this.refile();
    }
    if (VT.host) for (const id of ids) { if (old.has(id) && !keys.has(id) && this.a(id)?.char) VT.patch([[`actors/${id}/char/updated`, Date.now()]]); VT.syncActor(id); }
    if (this.id && !this.a()?.char) { this.close(); if (VT.host) this.off(); } if (own && !VT.host) this.seat(); if (mine) { App.R = calc(this.c); App.render(); this.mirrorLater(); }
  },
  pull(k) { const v = this.a()?.char?.[k], j = JSON.stringify(v); if (k === 'portrait' || j === this.base.get(k) || !this.c) return false; if (j === undefined) { this.base.delete(k); delete this.c[k]; } else { this.base.set(k, j); this.c[k] = JSON.parse(j); } normalize(this.c); return true; },
  refile() { const a = this.a(), c = this.c; if (!c || /^data:/.test(c.portrait || '')) return; if (!a.face) { this.img = c.portrait = ''; return App.render(); } VT.assets.url(a.face).then(u => { if (u && this.c === c) { this.img = c.portrait = u; App.render(); } }); },
  // после обрыва связи: что не успели отправить — оставляем, остальное берём со стола
  merge() {
    const a = this.a(); for (const k of new Set([...Object.keys(a.char), ...this.base.keys()])) { if (k === 'portrait') continue; const j = JSON.stringify(a.char[k]), un = this.pend.has(k) || JSON.stringify(this.c[k]) !== this.base.get(k); j === undefined ? this.base.delete(k) : this.base.set(k, j); if (!un) { if (j === undefined) delete this.c[k]; else this.c[k] = JSON.parse(j); } }
    this.pend.clear(); normalize(this.c); App.render(); this.push();
  },

  /* ================= герой на этом устройстве ================= */
  // то, что было за столом, возвращается в личный лист игрока; прежняя версия — в резервные копии (раз за вечер)
  saved: new Set(),
  local(a = this.a()) { return a?.src && !VT.host && a.owner === VT.me ? App.chars.findIndex(c => c.id === a.src.cid) : -1; },
  mirror() {
    const i = this.local(), c = this.c; if (i < 0 || !c) return; const was = App.chars[i]; if (was.updated === c.updated || was.id !== c.id) return;
    if (!this.saved.has(was.id)) { this.saved.add(was.id); const at = Date.now(); VT.db.put('backups', { k: `char/${was.id}/${at}`, w: 'char', at, why: 'до стола', name: was.name, data: VT.clone(was) }).then(async () => { const L = (await VT.db.all('backups', 'char')).filter(b => b.data.id === was.id).sort((x, y) => y.at - x.at); for (const b of L.slice(8)) VT.db.del('backups', b.k); }).catch(() => { }); }
    const n = VT.clone({ ...c, portrait: '' }); n.portrait = /^data:/.test(c.portrait || '') ? c.portrait : c.portrait || !was.portrait ? was.portrait : ''; if (this.a().face && !n.portrait) n.portrait = was.portrait; App.chars[i] = normalize(n); this.store(was.id, n.updated);
  },
  store(cid, at) { Store.save('pg.chars', App.chars); Store.save('pg.vtt.sync', { ...Store.load('pg.vtt.sync', {}), [cid]: at }); },
  // сели за стол: чья версия новее — та и главная, а если менялись обе, спрашиваем
  async match() {
    const i = this.local(), a = this.a(); if (i < 0) return; const L = App.chars[i], t = a.char.updated, S = Store.load('pg.vtt.sync', {})[L.id]; if (L.updated === t) { if (S !== t) this.store(L.id, t); return; }
    if (S === L.updated) return this.mirror(); let own = S === t;
    if (!own) { const d = x => VT.ago(x || 0); own = await VT.ui.ask('Какой лист взять?', `Лист «${esc(L.name)}» меняли в двух местах. На столе: ${d(t)}. На вашем устройстве: ${d(L.updated)}. Вторая версия останется в резервных копиях.`, { ok: 'Мой с устройства', no: 'Тот, что на столе' }); if (!this.c || this.id !== a.id) return; }
    if (!own) return this.mirror(); const at = Date.now(); VT.db.put('backups', { k: `char/${L.id}/${at}`, w: 'char', at, why: 'со стола', name: L.name, data: VT.clone({ ...a.char }) }).catch(() => { });
    const p = L.portrait; for (const k of Object.keys(this.c)) if (k !== 'portrait') delete this.c[k]; Object.assign(this.c, normalize(VT.clone({ ...L, portrait: '' })), { portrait: this.c.portrait }); this.push(); if (p && !a.face) { this.c.portrait = await VT.shrink(p, 1000); this.push(); } this.store(L.id, this.c.updated); App.render(); toast('За столом ваша последняя версия листа');
  },

  /* ================= игрок садится за стол ================= */
  seat() {
    if (VT.host || !VT.w) return; const L = this.mine(); if (this.id && this.c && L.some(a => a.id === this.id)) { this.merge(); return VT.draw('side', 'card'); }
    if (this.id) this.off(); if (!L.length) { if (this.skip !== VT.w.id && !VT.ui.wins.has('pick')) this.pick(); return VT.draw('side'); }
    const last = Store.load('pg.vtt.hero', {})[VT.w.id]; this.busy = ''; this.take((L.find(a => a.id === last) || L[0]).id); VT.ui.wins.get('pick')?.close(); VT.side.open('hero'); this.match();
    const t = VT.stage.tokens().find(x => x.actor === this.id); if (t) { VT.select([t.id]); VT.toMe(); } if (this.fresh && this.a().src?.cid === this.fresh) this.open(); this.fresh = '';
  },
  // переключиться на другого своего героя
  swap(id) { if (!this.take(id)) return; Store.save('pg.vtt.hero', { ...Store.load('pg.vtt.hero', {}), [VT.w.id]: id }); const t = VT.stage.tokens().find(x => x.actor === id); if (t) VT.select([t.id]); VT.draw('side', 'card'); },
  card(img, name, sub, a, v, x = '') { return `<button class="he-pk" data-a="${a}" data-v="${v}"><span class="he-pi">${img}</span><b>${esc(name || 'Без имени')}</b><small>${esc(sub) || '&nbsp;'}</small>${x}</button>`; },
  pick() {
    const H = this, none = `<i>${VT.i('token')}</i>`;
    VT.ui.win('pick', {
      title: 'Кем играете?', icon: 'heroes', w: 700, cls: 'he-win', draw: () => {
        if (H.busy) return `<div class="vempty">${VT.i('d20', 'spin')}<p>${esc(H.busy)}</p></div>`; const T = H.pcs().filter(a => !a.owner && a.free);
        return `${T.length ? '<h4>Приготовил ведущий</h4>' : ''}${T.length ? `<div class="he-pg">${T.map(a => H.card(VT.assets.tag(a.img || VT.letter({ name: a.name, side: 'pc' })), a.name, a.sub || '', 'take', a.id)).join('')}</div><h4>Мои из HYDRA</h4>` : ''}<div class="he-pg" data-sc="pg">${App.chars.map(c => H.card(c.portrait ? `<img src="${esc(c.portrait)}" alt="">` : none, c.name, H.sub(c), 'own', c.id)).join('')}</div>
          <div class="vw-f"><button class="vb" data-a="look">Просто посмотреть</button><span class="grow"></span><button class="vb" data-a="file">${VT.i('import')}Из файла</button><button class="vb" data-a="fresh">${VT.i('plus')}Новый герой</button></div>`;
      }, act: {
        take(b) { H.ask({ id: b.dataset.v }); return 'stay'; }, own(b) { H.bring(App.chars.find(c => c.id === b.dataset.v)); return 'stay'; }, look() { this.close(); return 'stay'; },
        async file() { const c = await H.fromFile(); if (c) { App.chars.push(c); Store.save('pg.chars', App.chars); H.bring(c); } return 'stay'; }, fresh() { const c = newChar('Новый герой'); App.chars.push(c); Store.save('pg.chars', App.chars); H.fresh = c.id; H.bring(c); return 'stay'; },
      }, close: () => { if (VT.w && !H.mine().length) H.skip = VT.w.id; H.busy = ''; VT.draw('side'); },
    });
  },
  ask(d) { this.busy = 'Сажусь за стол…'; VT.ui.redraw('pick'); if (!VT.net.send({ k: 'pick', swap: true, ...d })) { this.busy = ''; VT.ui.redraw('pick'); return toast('Нет связи, подождите немного'); } clearTimeout(this.bt); this.bt = setTimeout(() => { if (this.busy) { this.busy = ''; VT.ui.redraw('pick'); toast('Ведущий не ответил. Попробуйте ещё раз'); } }, 12000); },
  async bring(c) { if (!c) return; const img = c.portrait ? await VT.shrink(c.portrait, 1000).catch(() => '') : ''; this.ask({ char: VT.clone({ ...c, portrait: '' }), img }); },
  async fromFile() {
    const f = await pickFile('.json,application/json'); if (!f) return null;
    try { const d = JSON.parse(await f.text()), c = normalize(d.char || d); if (!c.ab || typeof c.name !== 'string') throw 0; if (App.chars.some(x => x.id === c.id)) c.id = uid(); for (const t in d.tags || {}) if (!Tags.meta[t]) Tags.meta[t] = d.tags[t]; FTags.init(); for (const t in d.ftags || {}) if (!FTags.meta[t]) FTags.meta[t] = d.ftags[t]; Tags.save(); FTags.save(); return c; } catch { toast('Это не файл персонажа HYDRA'); return null; }
  },

  /* ================= ведущий принимает ================= */
  make: (c, o = {}) => ({ id: uid(), kind: 'pc', name: c.name || 'Без имени', img: '', face: '', char: c, owner: '', free: false, side: 'pc', sub: VT.hero.sub(c), pp: 10, src: null, d: null, ...o }),
  // лист пришёл с чужого устройства: в служебных полях разметки быть не может
  CLEAN: /^(id|sid|cid|k|ab|t|m|act|type|time|cat|reset|src|icon|img|color|die|lib|edition|spellAb|slot)$/,
  clean(v, key = '') { if (typeof v === 'string') return this.CLEAN.test(key) ? v.replace(/["'<>&`\\]/g, '') : v; if (Array.isArray(v)) return v.map(x => this.clean(x, key)); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !/["'<>&]|^__proto__$/.test(k)).map(([k, x]) => [k, this.clean(x, k)])); return v; },
  async picked(d, by) {
    const w = VT.w, L = []; let a, c;
    if (d.id) { a = w.actors[d.id]; if (!a?.char || (a.owner && a.owner !== by) || (!a.free && a.owner !== by && a.src?.pid !== by)) return VT.net.to(by, { k: 'no', text: 'Этого героя уже взяли' }); L.push([`actors/${a.id}/owner`, by]); }
    else {
      try { c = normalize(this.clean({ ...d.char, portrait: '' })); calc(VT.clone(c)); } catch (e) { console.error(e); return VT.net.to(by, { k: 'no', text: 'Лист не прочитался. Обновите HYDRA и попробуйте ещё раз' }); }
      a = this.pcs().find(x => x.char && x.src?.cid === c.id && (!x.owner || x.owner === by)); if (a) L.push([`actors/${a.id}/owner`, by], [`actors/${a.id}/src`, { pid: by, cid: c.id }]); else { a = this.make(c, { owner: by, src: { pid: by, cid: c.id } }); L.push([`actors/${a.id}`, a]); }
    }
    if (d.swap) for (const x of this.pcs()) if (x.owner === by && x.id !== a.id) L.push([`actors/${x.id}/owner`, '']);
    // прежний герой игрока уступает место на карте новому
    const sid = VT.net.sceneOf(by), s = w.scenes[sid], old = s && Object.values(s.tokens).filter(t => t.actor !== a.id && w.actors[t.actor]?.owner === by), has = s && Object.values(s.tokens).some(t => t.actor === a.id); if (d.swap && old) for (const t of old) L.push([VT.sp(sid, 'tokens', t.id), undefined]);
    if (typeof d.img === 'string' && d.img && !a.face) { const f = await this.pic(d.img); if (f) { if (L.some(x => x[1] === a)) a.face = f; else L.push([`actors/${a.id}/face`, f]); a.img = await this.cut(f, a.char.ptPos).catch(() => ''); } }
    if (VT.w !== w) return; if (s && !has) { const t = this.token(a), q = d.swap && old?.[0] ? [old[0].x, old[0].y] : this.spot(s); [t.x, t.y] = q; L.push([VT.sp(sid, 'tokens', t.id), t]); }
    VT.patch(L); toast(`${w.users[by]?.name || 'Игрок'} играет за «${a.name}»`);
  },
  edited(d, by) {
    const a = this.a(d.id); if (!a?.char || a.owner !== by || !Array.isArray(d.l)) return; const sh = VT.net.sh.get(by), L = [];
    for (const [k, v, h] of d.l) {
      if (typeof k !== 'string' || !/^\w+$/.test(k) || k === 'portrait' || k === 'id') continue; let val = v; const now = a.char[k] || [];
      if (v?.$) { const M = new Map(now.map(x => [x.id, x])); for (const x of v.s) M.set(x.id, x); val = (v.o || now.map(x => x.id)).map(i => M.get(i)).filter(Boolean); }
      val = this.clean(val, k); const p = `actors/${a.id}/char/${k}`, j = val == null ? undefined : JSON.stringify(val); L.push([p, val ?? undefined]);
      if (v?.$ ? VT.sum(j) === h : j === JSON.stringify(v ?? undefined)) j === undefined ? sh?.delete(p) : sh?.set(p, j);   // у игрока уже так: обратно не шлём
    }
    if (L.length) VT.patch(L, this.mark(a)); if (typeof d.img === 'string') this.face(a.id, d.img); if (d.i) VT.net.to(by, { k: 'ok', i: d.i });
  },

  /* ================= фото и фишка ================= */
  async pic(src) { try { return (await VT.assets.add(VT.blobOf(src), { max: 1200, kind: 'face' })).ref; } catch (e) { console.warn('VT.hero: фото', e); return ''; } },
  async face(id, src) { if (!src) return VT.patch([[`actors/${id}/face`, ''], [`actors/${id}/img`, '']]); if (!/^data:image\//.test(src)) return; const f = await this.pic(src); if (f && this.a(id)) { VT.patch([[`actors/${id}/face`, f]]); this.crop(id, true); } },
  // квадрат для фишки: тот же кадр, что выбран в листе
  async cut(ref, p) { p ||= { cx: .5, cy: .5, z: 1 }; const im = await VT.img(await VT.assets.url(ref)), w = im.naturalWidth, h = im.naturalHeight, q = Math.min(w, h) / (p.z || 1), S = Math.min(512, Math.round(q)), cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, clamp(p.cx * w - q / 2, 0, w - q), clamp(p.cy * h - q / 2, 0, h - q), q, q, 0, 0, S, S); return (await VT.assets.add(await new Promise(r => cv.toBlob(r, 'image/webp', .9)), { kind: 'token' })).ref; },
  ct: new Map(),
  crop(id, now) { clearTimeout(this.ct.get(id)); this.ct.set(id, setTimeout(async () => { const a = this.a(id); if (!a?.face || !VT.host) return; const r = await this.cut(a.face, a.char?.ptPos).catch(() => ''); if (r && this.a(id) && r !== a.img) VT.patch([[`actors/${id}/img`, r]]); }, now ? 0 : 700)); },
  derive(a) {
    try {
      const c = normalize(VT.clone(a.char)), R = calc(c), v = R.val, z = typeof fxMerge === 'function' ? fxMerge(c.vision, R.vis) : c.vision || {}, n = x => num(x) || 0, max = n(v.hpmax), cur = num(c.hp.cur);
      return { name: c.name || 'Без имени', img: a.img || '', sub: this.sub(c, R.lvl), pp: n(v.pp) + (R.fx?.pp || 0), hp: { cur: clamp(isNaN(cur) ? max : cur, 0, max), max, tmp: n(c.hp.temp) }, ac: n(v.ac), cond: [...new Set([...c.conditions, ...Object.keys(R.conds || {})])], conc: c.conc?.name || '', spd: n(v.speed), vis: { on: true, dark: n(z.dark), blind: n(z.blind), tremor: n(z.tremor), true: n(z.true) }, dead: (c.death?.f || 0) >= 3, pt: c.ptPos ? JSON.stringify(c.ptPos) : '' };
    } catch (e) { console.error('VT.hero.derive', e); return null; }
  },
  TK: ['name', 'img', 'hp', 'ac', 'cond', 'conc', 'spd', 'vis', 'dead'],
  token(a) { const d = this.derive(a) || {}, o = { actor: a.id, side: a.side || 'pc' }; for (const k of this.TK) if (d[k] !== undefined) o[k] = VT.clone(d[k]); return VT.newToken(o); },
  // фишку вернули отменой или вставили: хиты у неё должны быть нынешние
  fix(sid, id) { const t = VT.w.scenes[sid]?.tokens[id], d = VT.w.actors[t?.actor]?.d, L = []; if (!t || !d) return; for (const k of ['name', 'img', 'hp', 'cond', 'conc', 'dead']) if (JSON.stringify(t[k] ?? '') !== JSON.stringify(d[k] ?? '') && (t[k] || d[k])) L.push([VT.sp(sid, 'tokens', id, k), VT.clone(d[k])]); if (L.length) VT.patch(L); },

  /* ================= место на карте ================= */
  // свободная клетка: у места сбора, рядом с партией или в центре
  spot(s, n = 1, busy = []) {
    const T = Object.values(s.tokens), P = T.filter(t => t.side === 'pc'), G = new VT.Grid(s.grid), S = VT.sightOf(s), z = s.grid.size, o = s.start || (P.length ? P[0] : s.id === VT.sid ? { x: clamp(VT.stage.cam.x, 0, s.w), y: clamp(VT.stage.cam.y, 0, s.h) } : { x: s.w / 2, y: s.h / 2 });
    const ok = (x, y) => x > 0 && y > 0 && x < s.w && y < s.h && !S.wall(o.x, o.y, x, y) && !T.some(t => Math.hypot(t.x - x, t.y - y) < z * (t.n + n) * .42) && !busy.some(b => Math.hypot(b[0] - x, b[1] - y) < z * .85);
    for (let r = 0; r < 9; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const [x, y] = G.snap(o.x + i * z, o.y + j * z, n); if (ok(x, y)) return [x, y]; } return G.snap(o.x, o.y, n);
  },
  // карта сменилась: герои, которых на новой сцене ещё нет, переходят на неё вместе с игроками
  arrive(sid, from) {
    const w = VT.w, s = w.scenes[sid], o = w.scenes[from], out = [], busy = []; if (!s || sid === from || VT.cfg('follow') === false) return out;
    for (const a of this.pcs()) { if (!a.char || Object.values(s.tokens).some(t => t.actor === a.id)) continue; const was = o && Object.values(o.tokens).find(t => t.actor === a.id); if (!was && !a.owner) continue; const t = was ? Object.assign(VT.clone(was), { id: uid(), mv: 0, el: 0 }) : this.token(a), q = this.spot(s, t.n, busy); busy.push(q); [t.x, t.y] = q; out.push([VT.sp(sid, 'tokens', t.id), t]); }
    return out;
  },
  place(id, p) { const a = this.a(id), s = VT.s; if (!a || !s) return; const was = VT.stage.tokens().find(t => t.actor === id), q = p ? VT.grid().snap(p.x, p.y, was?.n || 1) : this.spot(s); if (was) { VT.act('move', { list: [{ id: was.id, x: q[0], y: q[1] }] }); return VT.select([was.id]); } const t = a.char ? this.token(a) : VT.newToken({ actor: id, name: a.name, img: a.img, side: a.side || 'pc' }); [t.x, t.y] = q; VT.addToks([t], 'на карту: ' + a.name); },

  /* ================= полный лист поверх стола ================= */
  open(id = this.id) { if (!this.take(id)) return; Anim._hp = null; if (!this.shown) { this.shown = true; document.documentElement.classList.add('vt-sheet'); } $('#sheet').scrollTop = 0; App.render(); VT.draw('sheet'); },
  close() { if (!this.shown) return; this.shown = false; closePop(); document.activeElement?.blur?.(); document.documentElement.classList.remove('vt-sheet'); $('#sheet').innerHTML = ''; VT.draw('sheet', 'side', 'card'); if (VT.host && this.app) this.off(); },
};
VT.hero.later = () => { clearTimeout(VT.hero.lt); VT.hero.lt = setTimeout(() => VT.hero.push(), document.activeElement?.tagName === 'TEXTAREA' ? 700 : 140); };
VT.hero.mirrorLater = VT.deb(1500, () => { if (VT.on) VT.hero.mirror(); });
VT.sub('patch', ({ paths }) => { if (VT.w) VT.hero.seen(paths); });
VT.sub('no', () => { if (VT.hero.busy) { VT.hero.busy = ''; VT.ui.redraw('pick'); } });

/* лист → фишки во всех сценах. Меняем только то, что изменилось в листе: правки самой фишки не затираем */
VT.syncActor = id => {
  const H = VT.hero, a = VT.w?.actors[id]; if (!VT.host || a?.kind !== 'pc' || !a.char) return; const d = H.derive(a); if (!d) return; const was = a.d || {}, J = JSON.stringify, ch = Object.keys(d).filter(k => J(d[k]) !== J(was[k])); if (!ch.length) return; const out = [[`actors/${id}/d`, d]], fx = [];
  for (const k of ['name', 'sub', 'pp']) if (a[k] !== d[k]) out.push([`actors/${id}/${k}`, d[k]]); const dh = was.hp && d.hp.max === was.hp.max ? d.hp.cur - was.hp.cur + Math.min(0, d.hp.tmp - was.hp.tmp) : 0;
  for (const s of Object.values(VT.w.scenes)) for (const t of Object.values(s.tokens)) if (t.actor === id) { for (const k of ch) if (H.TK.includes(k)) out.push([VT.sp(s.id, 'tokens', t.id, k), VT.clone(d[k])]); if (dh) fx.push([s.id, t.id, dh]); }
  if (ch.includes('cond') || ch.includes('conc')) for (const s of Object.values(VT.w.scenes)) { const my = Object.values(s.tokens).filter(t => t.actor === id).map(t => t.id); if (!my.length) continue; const x = new VT.Tx(s.id), F = VT.fxs;
    for (const q of Object.values(s.tokens)) for (const f of [...(q.fx || [])]) if (f.cond && my.includes(q.id) && !d.cond.includes(f.cond)) { F.off(x, q.id, f.id); F.idle(x, f); } else if (f.conc && my.includes(f.src) && was.conc && f.name !== d.conc) F.off(x, q.id, f.id); out.push(...x.list()); }
  VT.patch(out); for (const f of fx) VT.fx(...f); if (ch.includes('pt') && a.face && was.pt != null) H.crop(id);
};

/* ---------- шапка открытого листа ---------- */
VT.ui.D.sheet = () => { const H = VT.hero, a = H.a(); if (!H.shown || !a) return ''; const u = VT.w.users[a.owner]; return `<header class="sh-b"><h2>${esc(a.name)}</h2>${VT.host && u ? `<span class="sh-o"><i style="background:${VT.color(a.owner)}"></i>${esc(u.name)}</span>` : ''}<span class="grow"></span><button class="vb" data-a="rest" data-v="short">${ic('campfire')}Короткий отдых</button><button class="vb" data-a="rest" data-v="long">${VT.i('moon')}Долгий отдых</button><button class="vb pri" data-a="sheetX">${VT.i('map')}К столу</button></header>`; };
Object.assign(VT.ui.A, {
  sheetX() { VT.hero.close(); }, rest(b) { if (VT.hero.c) App.rest(b.dataset.v); }, heroSheet() { VT.hero.open(); }, heroSwap(b) { VT.hero.swap(b.dataset.v); }, heroPick() { VT.hero.skip = false; VT.hero.pick(); VT.draw('side'); }, heTab(b) { VT.setPref('heroTab', b.dataset.v); VT.draw('side'); },
  heSay(b) { const c = App.cur, v = b.dataset.v, s = byId(c.spells, v), x = s || byId(c.features, v) || byId(c.items, v) || byId(c.attacks, v); if (!x) return; VT.chat.card({ label: x.name, sub: s ? [num(s.lvl) ? s.lvl + ' круг' : 'заговор', VT.hero.P.time(s.time || 'action'), s.range, s.dur].filter(Boolean).join(', ') : x.src || x.type && !x.dice && VT.hero.P.time(x.type) || x.type || '', text: x.desc || x.notes || '' }); toast('Показано в чате'); },
  heRow(b) { const v = b.dataset.v; OPEN.has(v) ? OPEN.delete(v) : OPEN.add(v); VT.draw('side'); },
  // кнопки листа в панели: те же обработчики, что у самого листа
  async act(b) {
    const f = ACTS[b.dataset.act]; if (!f || !VT.hero.c) return; const q = VT.hero.sure(b); if (q && !await q) return; const r = await f(b); if (r === 'keep') return; App.touch(); App.render();
  },
  heHp(b) { VT.hpDo(b, s => VT.hero.hp(s)); },
});
VT.hero.hp = s => {
  s = String(s).trim().replace(/[−–]/g, '-'); if (!s) return false; const m = /^(=|[вtB]|\+|-)?\s*(\d+)$/i.exec(s); if (!m) { toast('Введите число, например 20'); return false; } const n = +m[2], c = App.cur, max = App.R.val.hpmax, cv = num(c.hp.cur), cur = isNaN(cv) ? max : cv, t = num(c.hp.temp) || 0;
  App.snap(m[1] === '=' ? `Хиты: ${n}` : /[вtb]/i.test(m[1] || '') ? `Временные хиты: ${n}` : m[1] === '+' ? `Лечение ${n}` : `Урон ${n}`);
  if (!m[1] || m[1] === '=') { if (n > max) toast(`Больше ${max} не поставить: это максимум`); c.hp.cur = Math.min(max, n); if (n > 0) c.death = { s: 0, f: 0 }; } else if (/[вtb]/i.test(m[1] || '')) c.hp.temp = n; else if (m[1] === '+') { c.hp.cur = Math.min(max, cur + n); if (c.hp.cur > 0) c.death = { s: 0, f: 0 }; } else { const a = Math.min(t, n); c.hp.temp = t - a; c.hp.cur = Math.max(0, cur - (n - a)); concHurt(c, n); }
  App.touch(); App.render(); return true;
};
/* защита от случайного нажатия: спрашиваем, только если тратится ячейка, заряд или предмет */
VT.hero.sure = b => {
  const c = App.cur, a = b.dataset.act; if (VT.host || !VT.pref.confirm) return null; let t = '', s = '';
  if ((a === 'item-use' || (a === 'do' && b.dataset.k === 'item')) && itemAsk(byId(c.items, b.dataset.v) || byId(c.items, b.dataset.id) || {})) return null;   // такой предмет сам спросит, что сделать
  if (a === 'cast') { const x = byId(c.spells, b.dataset.v), l = num(x?.lvl) || 0; if (!l || spellNoSlot(c, x)) return null; const k = c.slots.findIndex((q, i) => i >= l - 1 && q.max - q.used > 0) + 1; t = `Сотворить «${x.name}»?`; s = `Уйдёт ячейка ${k} круга`; }
  else if (a === 'feat-roll') { const x = byId(c.features, b.dataset.v), m = num(x?.max) || 0; if (!m || (x.used || 0) >= m) return null; t = `Применить «${x.name}»?`; s = `Уйдёт 1 заряд, останется ${m - (x.used || 0) - 1}`; }
  else if (a === 'item-use' || a === 'drink' || (a === 'do' && b.dataset.k === 'item')) { const x = byId(c.items, b.dataset.v) || byId(c.items, b.dataset.id); if (!x) return null; t = `${a === 'drink' ? 'Выпить' : 'Использовать'} «${x.name}»?`; s = a === 'item-use' ? 'Уйдёт 1 заряд' : `Останется ${Math.max(0, (num(x.qty) || 0) - 1)}`; } else return null;
  return new Promise(r => { let v = false; const m = VT.ui.drop(b, () => `<div class="vm-p he-ok"><b>${esc(t)}</b><small>${esc(s)}</small><div class="vrow"><button class="vb sm" data-a="no">Нет</button><button class="vb sm pri" data-a="yes" data-auto>Да</button></div><button class="he-ns" data-a="never">Больше не спрашивать</button></div>`, { yes() { v = true; }, no() { }, never() { v = true; VT.setPref('confirm', false); toast('Подтверждения выключены. Вернуть можно в настройках стола'); } }, { right: true, w: 236, close: () => setTimeout(() => r(v), 0) }); if (!m) r(false); });
};

/* ================= панель «Мой герой» ================= */
VT.hero.P = {
  row(id, name, sub, right, text, cls = '') { const on = OPEN.has(id) && text; return `<div class="he-r${cls}${on ? ' op' : ''}"><button class="he-n" data-a="heRow" data-v="${id}"${text ? '' : ' disabled'}><b>${esc(name || 'Без названия')}</b>${sub ? `<small>${sub}</small>` : ''}</button>${right}</div>${on ? `<div class="he-t">${esc(text)}</div><button class="vb sm he-say" data-a="heSay" data-v="${id}">${VT.i('chat')}Показать в чате</button>` : ''}`; },
  sec: (n, x = '') => `<h5 class="he-h">${n}${x}</h5>`,
  fight(c, R) {
    const P = this, t = c.turn, bl = atkBlocked(c), tb = (k, n) => `<button class="he-tn t-${k}${t[k] ? ' off' : ''}" data-act="turn" data-v="${k}" data-tip="${t[k] ? 'Потрачено. Нажмите, чтобы вернуть' : 'Есть. Нажмите, чтобы отметить потраченным'}"><i></i>${n}</button>`, at = c.attacks.filter(a => a.active !== false), ft = CB.feats.list(c).filter(CB.feats.on), it = c.items.filter(i => i.fav && !itemCh(i)), cv = num(c.hp.cur), dn = !isNaN(cv) && cv <= 0;
    return `${dn ? `<div class="he-dn"><b>Без сознания</b><span class="pips">${pips(3, c.death.s, 'ds', '', 'ok')}</span><span class="pips">${pips(3, c.death.f, 'df', '', 'bad')}</span><button class="vb sm pri" data-act="death-roll">${VT.i('d20')}Спасбросок</button></div>` : ''}
      <div class="he-tns">${tb('action', 'Действие')}${tb('bonus', 'Бонусное')}${tb('reaction', 'Реакция')}<button class="vi" data-act="newturn" data-tip="Новый ход" aria-label="Новый ход">${ic('refresh')}</button></div>${c.conc ? `<div class="he-cc">${VT.i('target')}<span>Концентрация: <b>${esc(c.conc.name)}</b></span><button class="vi" data-act="conc-drop" data-tip="Прервать" aria-label="Прервать">${VT.i('x')}</button></div>` : ''}
      ${at.length ? P.sec('Атаки', atkPerAction(c) > 1 ? `<small>${atkPerAction(c)} за действие</small>` : '') + at.map(a => P.row(a.id, a.name, esc([a.type, a.range].filter(Boolean).join(', ')), `<button class="he-d${bl ? ' off' : ''}" data-act="roll-hit" data-v="${a.id}" data-tip="${bl ? 'Действие потрачено' : 'Бросок попадания'}" data-sub="${bl ? 'Снимите отметку «Действие» или начните новый ход' : 'Shift: с преимуществом, Ctrl: с помехой'}">${sg(rollVal(R, 'hit_' + a.id))}</button>${(a.extra || []).filter(x => x.dice && xdmgWhen(x)).map(x => `<button class="he-d xt${x.off ? '' : ' on'}" style="--dc:${DMG[x.type]?.col || '#c9c5bd'}" data-act="xdmg-sw" data-v="${a.id}" data-n="${x.id}" data-tip="${esc(x.dice)} ${esc(x.type || '')}" data-sub="${esc(xdmgWhen(x))}. ${x.off ? 'Нажмите, чтобы добавить к урону' : 'Сейчас входит в урон'}">+${esc(x.dice)}</button>`).join('')}<button class="he-d dm${t.crit === a.id ? ' cr' : ''}" data-act="roll-dmg" data-v="${a.id}" data-tip="${t.crit === a.id ? 'Крит: кости удвоятся' : 'Урон'}">${esc((R.val['dmg_' + a.id] || '—') + xdmgOn(a).filter(x => !xdmgWhen(x)).map(x => '+' + x.dice).join(''))}</button>`, a.notes)).join('') : ''}
      ${ft.length ? P.sec('Способности') + ft.map(f => itemCh(f) ? P.row(f.id, f.name, '', `<button class="vb sm" data-act="item-use" data-v="${f.id}"${itemChLeft(f) ? '' : ' disabled'}>${itemChLeft(f)} из ${num(f.mg.ch.max)}</button>`, [f.mg.props, f.desc].filter(Boolean).join('\n\n')) : P.row(f.id, f.name, P.time(f.type), (f.roll || f.fx?.mods?.length ? `<button class="he-d ab" data-act="feat-roll" data-v="${f.id}" data-tip="Применить">${f.roll ? esc(rollLabel(c, f)) : VT.i('play')}</button>` : '') + usesPips(f), f.desc)).join('') : ''}
      ${it.length ? P.sec('Под рукой') + it.map(i => P.item(c, i)).join('') : ''}${at.length || ft.length || it.length ? '' : VT.ui.empty('swords', 'Атаки и способности появятся здесь, когда вы запишете их в лист.', `<button class="vb" data-a="heroSheet">Открыть лист</button>`)}`;
  },
  time: t => ({ action: 'действие', bonus: 'бонусное', reaction: 'реакция' })[t] || '',
  item(c, i) { const q = num(i.qty), n = isNaN(q) ? 1 : q, use = i.cat === 'potion' ? `<button class="vb sm" data-act="drink" data-v="${i.id}"${n > 0 ? '' : ' disabled'}>Выпить</button>` : i.act ? `<button class="vb sm" data-act="do" data-k="item" data-id="${i.id}" data-v="${i.act}"${n > 0 ? '' : ' disabled'}>Взять</button>` : ''; return this.row(i.id, i.name, i.eq ? 'надето' : '', `${use}<span class="he-q"><button data-act="qty" data-v="${i.id}" data-n="-1" aria-label="Меньше">${VT.i('minus')}</button><b>${VT.fmtFt(n)}</b><button data-act="qty" data-v="${i.id}" data-n="1" aria-label="Больше">${VT.i('plus')}</button></span>`, i.desc); },
  checks(c, R) {
    const v = k => sg(rollVal(R, k)); return `<div class="he-ab">${ABILS.map(a => `<div><small>${a.n}</small><button class="he-m" data-act="chk" data-k="mod_${a.k}" data-n="Проверка: ${a.n}" data-tip="Проверка: ${a.n}" data-sub="Shift: с преимуществом, Ctrl: с помехой">${v('mod_' + a.k)}</button><button class="he-sv${c.saves[a.k] ? ' p' : ''}" data-act="chk" data-k="save_${a.k}" data-n="Спасбросок: ${a.n}" data-tip="Спасбросок: ${a.n}">спас ${v('save_' + a.k)}</button></div>`).join('')}</div>
      ${this.sec('Навыки')}<div class="he-sk">${[...SKILLS].sort((a, b) => a.n.localeCompare(b.n, 'ru')).map(s => `<button data-act="chk" data-k="sk_${s.k}" data-n="${s.n}" class="p${c.skills[s.k] || 0}"><i></i><span>${s.n}</span><b>${v('sk_' + s.k)}</b></button>`).join('')}</div>${this.sec('Защита и языки')}<div class="un-b he-fc">${VT.pc.facts(c, R, VT.stage.tokens().find(t => t.actor === VT.hero.id), 1)}</div>`;
  },
  magic(c, R) {
    const L = c.spells.filter(s => s.prep !== false), by = {}; for (const s of L) (by[num(s.lvl) || 0] ||= []).push(s); const lv = [...new Set([...Object.keys(by).map(Number), ...c.slots.map((s, i) => s.max > 0 ? i + 1 : 0).filter(Boolean)])].sort((a, b) => a - b);
    if (!lv.length) return VT.ui.empty('tome', 'Подготовленных заклинаний нет.', `<button class="vb" data-a="heroSheet">Открыть лист</button>`);
    return `<div class="he-dc"><span>Сложность <b>${R.val.sdc + (R.fx?.sdc || 0)}</b></span><button class="he-d" data-act="chk" data-k="satk" data-n="Атака заклинанием" data-tip="Бросок атаки заклинанием" data-sub="Shift: с преимуществом, Ctrl: с помехой">атака ${sg(rollVal(R, 'satk'))}</button></div>${lv.map(l => { const s = l && c.slots[l - 1]; return this.sec(l ? l + ' круг' : 'Заговоры', s?.max > 0 ? `<span class="pips">${pips(s.max, s.max - s.used, 'slot', `data-l="${l - 1}"`, 'mana')}</span>` : '') + (by[l] || []).map(x => { const no = spellNoSlot(c, x); return this.row(x.id, x.name, [this.time(x.time || 'action'), x.conc && 'концентрация', x.range && esc(x.range)].filter(Boolean).join(', '), `${x.roll ? `<span class="he-rl">${esc(rollLabel(c, x))}</span>` : ''}<button class="vb sm${no ? ' off' : ''}" data-act="cast" data-v="${x.id}"${no ? ` data-tip="${esc(spellNoSlotText(c, x))}"` : ''}>Сотворить</button>`, [[x.comp, x.dur].filter(Boolean).join(', '), x.desc].filter(Boolean).join('\n'), c.conc?.sid === x.id ? ' cc' : ''); }).join(''); }).join('')}`;
  },
  bag(c) { const L = [...c.items].sort((a, b) => !!b.fav - !!a.fav || !!b.eq - !!a.eq); return `<div class="he-co">${COINS.map(([k, s, n]) => `<span data-tip="${n[0].toUpperCase() + n.slice(1)}">${coinSvg(k, 20)}<b>${num(c.coins[k]) || 0}</b></span>`).join('')}</div>${L.length ? L.map(i => this.item(c, i)).join('') : VT.ui.empty('zone', 'Инвентарь пуст.')}`; },
};
VT.PREF.heroTab ??= 'fight'; VT.pref.heroTab ??= 'fight';
VT.panels ||= {};
VT.panels.hero = {
  n: 'Мой герой', i: 'token', o: 1, pl: true, bare: true, give: () => VT.hero.c ? VT.hero.id : '',
  draw() {
    const H = VT.hero, c = H.c, a = H.a(); if ((!c || !a) && VT.ui.wins.has('pick')) return ''; if (!c || !a) return `<header class="vs-h"><h3>Мой герой</h3></header><div class="vs-b">${VT.ui.empty('heroes', 'Вы смотрите со стороны. Выберите героя, чтобы играть.', `<button class="vb pri" data-a="heroPick">Выбрать героя</button>`)}</div>`;
    const R = App.R, v = R.val, L = H.mine(), max = num(v.hpmax) || 0, cv = num(c.hp.cur), cur = isNaN(cv) ? max : cv, tmp = num(c.hp.temp) || 0, p = max ? clamp(cur / max, 0, 1) : 0, tab = H.P[VT.pref.heroTab] ? VT.pref.heroTab : 'fight', st = [...c.conditions, ...(c.exhaustion ? ['Истощение ' + c.exhaustion] : [])];
    return `<div class="he-top"><button class="he-av" data-a="heroSheet" data-tip="Открыть лист целиком">${c.portrait ? `<img src="${esc(c.portrait)}" alt="" style="${H.fit(c)}">` : VT.i('token')}</button><div class="he-id"><div class="he-nm"><h3>${esc(c.name || 'Без имени')}</h3><button class="vi" data-a="heroMenu" data-menu aria-label="Ещё">${VT.i('dots')}</button></div><small>${esc(H.sub(c, R.lvl))}</small>
        <div class="hr" data-scope><div class="hr-b" data-lv="${p > .5 ? 'hi' : p > .25 ? 'mid' : 'low'}"><i style="width:${p * 100}%"></i>${tmp ? `<i class="t" style="width:${Math.min(100, tmp / (max || 1) * 100)}%"></i>` : ''}<b>${cur}${tmp ? `<em>+${tmp}</em>` : ''}<small> / ${max}</small></b></div>${VT.hpBox('hehp', 'heHp')}</div></div></div>
      ${L.length > 1 ? `<div class="he-sw">${L.map(x => `<button class="${x.id === H.id ? 'on' : ''}" data-a="heroSwap" data-v="${x.id}" data-tip="${esc(x.name)}">${VT.assets.tag(x.img || VT.letter({ name: x.name, side: 'pc' }))}</button>`).join('')}</div>` : ''}
      <div class="he-st"><span data-tip="Класс доспеха">${VT.i('shield')}<b>${esc(v.ac)}</b></span><span data-tip="Скорость, фт">${VT.i('boot')}<b>${VT.fmtFt(num(v.speed) || 0)}</b></span><button data-act="chk" data-k="init" data-n="Инициатива" data-tip="Бросить инициативу">${VT.i('boltc')}<b>${sg(rollVal(R, 'init'))}</b></button><span data-tip="Пассивная Внимательность">${VT.i('reveal')}<b>${rollVal(R, 'pp')}</b></span><button class="${c.inspiration ? 'on' : ''}" data-act="insp" data-tip="Вдохновение: ${c.inspiration ? 'есть' : 'нет'}">${ic('insp')}</button></div>
      ${st.length ? `<div class="he-cn">${st.map(n => `<span style="--c:${VT.CI[n]?.[1] || '#e8b36a'}">${VT.i(VT.CI[n]?.[0] || 'star')}${esc(n)}</span>`).join('')}</div>` : ''}
      <nav class="he-tabs" data-slide="he">${[['fight', 'Бой'], ['checks', 'Проверки'], ['magic', 'Магия'], ['bag', 'Вещи']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-a="heTab" data-v="${k}">${n}</button>`).join('')}</nav><div class="vs-b he-b" data-sc="he-${tab}">${H.P[tab](c, R)}</div>`;
  },
};
// тот же кадр фото, что в листе
VT.hero.fit = c => { const p = c.ptPos; return p ? `object-position:${Math.round(p.cx * 100)}% ${Math.round(p.cy * 100)}%;transform:scale(${Math.min(2.2, p.z || 1)});transform-origin:${Math.round(p.cx * 100)}% ${Math.round(p.cy * 100)}%` : ''; };
VT.ui.A.heroMenu = b => { const H = VT.hero, t = VT.stage.tokens().find(x => x.actor === H.id); VT.ui.drop(b, () => VT.ui.items([['sheet', 'Лист целиком', 'open'], t && ['target', 'Показать на карте', 'me'], ['sun', 'Короткий отдых', 'short'], ['moon', 'Долгий отдых', 'long'], '-', ['heroes', 'Сменить героя…', 'pick']]), { open: () => H.open(), me: () => { VT.select([t.id]); VT.toMe(); }, short: () => App.rest('short'), long: () => App.rest('long'), pick: () => H.pick() }, { right: true }); };

/* ================= панель ведущего «Герои» ================= */
VT.panels.heroes = {
  n: 'Герои', i: 'heroes', o: 2, gm: true,
  draw() {
    const H = VT.hero, L = H.pcs().sort((a, b) => !!b.owner - !!a.owner || a.name.localeCompare(b.name, 'ru')), here = new Set(VT.stage.tokens().map(t => t.actor));
    const card = a => { const d = a.d || {}, h = d.hp, p = h?.max ? clamp(h.cur / h.max, 0, 1) : 0, u = VT.w.users[a.owner]; return `<article class="he-c${here.has(a.id) ? '' : ' away'}" draggable="true" data-vtt="hero:${a.id}" data-give="${a.id}" data-a="heShow" data-v="${a.id}"><span class="he-cv" style="--c:${u ? VT.color(a.owner) : 'var(--line2)'}">${VT.assets.tag(a.img || VT.letter({ name: a.name, side: 'pc' }))}</span><div><b>${esc(a.name)}</b><small>${esc(a.sub || '')}</small>${h ? `<div class="he-hb" data-lv="${p > .5 ? 'hi' : p > .25 ? 'mid' : 'low'}"><i style="width:${p * 100}%"></i></div><div class="cd-s"><span data-tip="Хиты">${VT.i('heart')}${h.cur}/${h.max}${h.tmp ? '+' + h.tmp : ''}</span><span data-tip="Класс доспеха">${VT.i('shield')}${d.ac}</span><span data-tip="Пассивная Внимательность">${VT.i('reveal')}${a.pp}</span></div>` : ''}</div><button class="vi" data-a="heMenu" data-v="${a.id}" data-menu aria-label="Меню героя">${VT.i('dots')}</button><em class="he-ow${u?.on ? ' on' : ''}">${u ? `<i style="background:${VT.color(a.owner)}"></i>${esc(u.name)}` : a.free ? 'свободен' : 'без игрока'}</em></article>`; };
    return `<div class="vs-b" data-sc="hes">${L.map(card).join('') || VT.ui.empty('heroes', 'Игроки выберут героев сами, когда сядут за стол. Можно приготовить героя заранее.')}</div><div class="vs-f"><button class="vb" data-a="heAdd" data-menu>${VT.i('plus')}Добавить героя</button></div>`;
  },
};
Object.assign(VT.ui.A, {
  heOpen(b) { VT.hero.open(b.dataset.v); }, heShow(b) { VT.pc.show(b.dataset.v); },
  heAdd(b) {
    const H = VT.hero, add = async c => { const a = H.make(normalize(VT.clone({ ...c, portrait: '' })), { free: true }); if (c.portrait) { a.face = await H.pic(await VT.shrink(c.portrait, 1000)); if (a.face) a.img = await H.cut(a.face, c.ptPos).catch(() => ''); } VT.patch([[`actors/${a.id}`, a]], { undo: 'новый герой: ' + a.name }); if (VT.s) H.place(a.id); return a; };
    VT.ui.drop(b, () => `${VT.ui.items([['plus', 'Пустой лист', 'fresh'], ['import', 'Из файла…', 'file'], 'Мои из HYDRA'])}<div class="he-al" data-sc="al">${VT.ui.items(App.chars.map(c => ['token', c.name || 'Без имени', 'own', { v: c.id, sub: H.sub(c) }]))}</div>`, { own: x => { add(App.chars.find(c => c.id === x.dataset.v)); }, file: async () => { const c = await H.fromFile(); if (c) add(c); }, fresh: async () => { const a = await add(newChar('Новый герой')); H.open(a.id); } }, { w: 280 });
  },
  heMenu(b) {
    const id = b.dataset.v, a = VT.w.actors[id], H = VT.hero, U = Object.entries(VT.w.users), here = VT.stage.tokens().some(t => t.actor === id); let who = false;
    VT.ui.drop(b, () => who ? VT.ui.items(['Кто играет', ...U.map(([i, u]) => ['token', u.name, 'to', { v: i, on: a.owner === i, sub: u.on ? 'за столом' : 'не в сети' }]), ['x', 'Никто', 'to', { v: '', on: !a.owner && !a.free }], ['heroes', 'Кто первый возьмёт', 'free', { on: !a.owner && a.free, sub: 'Игроки увидят его в списке' }]]) : VT.ui.items([['sheet', 'Весь лист', 'open'], ['map', here ? 'Показать на карте' : 'Поставить на карту', 'put'], ['users', 'Кто играет…', 'who'], ['export', 'Сохранить в файл', 'file'], ['copy', 'Копия', 'dup'], '-', ['trash', 'Убрать со стола…', 'del', { danger: 1 }]]), {
      open: () => H.open(id), put: () => { const t = VT.stage.tokens().find(x => x.actor === id); if (t) { VT.select([t.id]); VT.stage.look({ x: t.x, y: t.y }); } else H.place(id); }, who: () => { who = true; return 'keep'; }, to: x => { const pid = x.dataset.v; VT.patch([[`actors/${id}/owner`, pid], [`actors/${id}/free`, false]], { undo: 'кто играет: ' + a.name }); }, free: () => VT.patch([[`actors/${id}/owner`, ''], [`actors/${id}/free`, true]], { undo: 'кто играет: ' + a.name }),
      file: () => download(`${a.name.replace(/[\\/:*?"<>|]/g, '_')}.json`, JSON.stringify({ app: 'players-grimoire', v: 1, char: a.char }, null, 1)), dup: () => { const n = VT.clone(a); n.id = uid(); n.char.id = uid(); n.name = n.char.name = a.name + ' (копия)'; n.owner = ''; n.src = null; n.d = null; VT.patch([[`actors/${n.id}`, n]], { undo: 'копия героя' }); },
      del: async () => { if (!await VT.ui.ask('Убрать героя со стола?', `«${esc(a.name)}» исчезнет из мира вместе с фишками.${a.src ? ' Лист на устройстве игрока останется.' : ''} Ctrl+Z вернёт.`, { ok: 'Убрать', danger: true })) return; const L = [[`actors/${id}`, undefined]]; for (const s of Object.values(VT.w.scenes)) for (const t of Object.values(s.tokens)) if (t.actor === id) L.push([VT.sp(s.id, 'tokens', t.id), undefined]); VT.patch(L, { undo: 'герой убран: ' + a.name }); },
    }, { right: true, w: 240 });
  },
});
