/* Быстрый поиск (Ctrl+Пробел) и панель «Справочник». Одно и то же в двух местах: поиск открывается поверх карты
   и закрывается после дела, справочник стоит в правой панели и ждёт, пока из него тянут мобов и вещи.
   Щелчок по строке делает главное: моба ставит на карту, вещь и заклинание отдаёт герою, сцену открывает, команду выполняет.
   Любую строку можно перетащить: моба на карту, вещь на фишку героя или на его панель. Число в запросе — сколько штук: «3 гоблин». */
'use strict';

/* ---------- что умеем искать ---------- */
VT.book = {
  low: libLow, rank(q, name, more = '') { if (!q) return 0; const n = this.low(name), i = n.indexOf(q); return n === q ? 0 : i === 0 ? 1 : i > 0 && /[\s«(-]/.test(n[i - 1]) ? 2 : i > 0 ? 3 : more && q.split(/\s+/).every(w => more.includes(w)) ? 4 : -1; },
  // справочники приходят при первом открытии поиска
  ready: { mob: false, item: false }, busy: null, bad: false,
  load() { return this.busy ||= Promise.all([libMagic.load().then(() => { this.ready.item = true; libMagic.onAdd = (i, key) => VT.on && !!VT.w && this.add(key); }), VT.host ? VT.mob.load().then(() => { this.ready.mob = true; }) : 0]).then(() => { this.bad = false; }, e => { console.error(e); this.bad = true; this.busy = null; }).then(() => VT.draw('find', 'side')); },
  // кнопка «Добавить» в большом окне магических предметов отдаёт вещь герою за столом
  add(key) { const id = VT.heroNow(); if (id) VT.give(id, 'item', key); else toast('Выберите фишку героя на карте или перетащите предмет на неё'); return true; },
  // основная редакция стола — 2024
  spells() { if (window.LIB24 && Ed.cur !== '2024') { if (!Ed.c14) { Ed.c14 = LIB.classes; Ed.s14 = LIB.spells; } edBuild24(); return Ed.s24; } return LIB.spells; },
  spell(id) { return this.spells().find(s => s.id === id) || LIB.spells.find(s => s.id === id); },
  CAT: { weapon: 'оружие', armor: 'доспех', potion: 'зелье', poison: 'яд', gear: 'снаряжение' }, KIND: { simple: 'простое', martial: 'воинское', light: 'лёгкий', medium: 'средний', heavy: 'тяжёлый', shield: 'щит' },
  item(id) { return LIB.items.find(x => x.id === id); },
  itemSub(L) { return L.cat === 'weapon' ? `${this.KIND[L.kind]} оружие, ${L.dmg || '—'} ${L.type || ''}` : L.cat === 'armor' ? L.kind === 'shield' ? `щит, КД +${L.ac}` : `${this.KIND[L.kind]} доспех, КД ${L.ac}${L.dexMax === 0 ? '' : L.dexMax ? '+Лов до ' + L.dexMax : '+Лов'}` : L.cat === 'potion' ? 'зелье, лечит ' + L.heal : L.cat === 'poison' ? `яд, ${(L.kind || '').toLowerCase()}, Сл ${L.dc}` : (L.sub || 'снаряжение').toLowerCase(); },
  icon(L) { return libMagic.stub ? VT.i('tome') : libMagic.icn({ weapon: libMagic.iconOf({ ic: 'weapon', base: [L.id] }, L.id), armor: L.kind === 'shield' ? 'shield' : 'armor', potion: 'potion', poison: 'vial', gear: 'backpack' }[L.cat] || 'backpack'); },

  /* каждый источник возвращает строки: { k, id, n: имя, s: подпись, r: место в поиске, e: справа, ic: картинка, drag } */
  mob(q, f, S) { if (!this.ready.mob) return []; return libMon.find(q, { type: f.type, crMin: f.min, crMax: f.max, mine: f.mine, sort: q ? '' : 'cr' }).map(m => ({ k: 'mob', id: m.id, n: m.name, s: `${m.type}, КД ${m.ac}, хиты ${m.hp.avg}`, r: this.rank(q, m.name, m._q), e: `<b>${esc(m.cr)}</b>`, ic: () => libMon.token(m), drag: 'mob:' + m.id + (S.count > 1 ? '*' + S.count : ''), m })); },
  things(q, f) {
    const out = [], base = this.CAT[f.cat] || '', rar = f.rar || '';
    if (f.cat !== 'magic' && !rar) for (const L of LIB.items) { if (base && L.cat !== f.cat) continue; const s = this.itemSub(L), r = this.rank(q, L.name, this.low(L.name + ' ' + s)); if (r >= 0) out.push({ k: 'item', id: L.id, n: L.name, s, r, e: esc(L.cost || ''), ic: () => `<span class="fd-i">${this.icon(L)}</span>`, drag: 'item:' + L.id }); }
    const same = new Set(out.map(x => this.low(x.n)));   // обычное зелье лечения не повторяем
    if (this.ready.item && (!f.cat || f.cat === 'magic' || ['weapon', 'armor', 'potion'].includes(f.cat))) for (const m of libMagic.find(q, { rar, type: f.cat === 'magic' ? '' : f.cat })) if (!same.has(this.low(m.name))) out.push({ k: 'item', id: m.id, n: m.name, s: m.sum || '', r: this.rank(q, m.name, m._q), e: '', c: libMagic.tone(m), ic: () => `<span class="fd-i">${libMagic.icn(libMagic.iconOf(m))}</span>`, drag: 'item:' + m.id, mg: m });
    return q ? out.sort((a, b) => a.r - b.r) : out;
  },
  magic(q, f) { const out = []; for (const s of this.spells()) { if ((f.lvl !== '' && f.lvl != null && s.lvl !== +f.lvl) || (f.cls && !(s.classes || []).includes(f.cls))) continue; const r = this.rank(q, s.name, this.low(s.name + ' ' + s.en + ' ' + s.school)); if (r >= 0) out.push({ k: 'spell', id: s.id, n: s.name, s: [s.lvl ? s.lvl + ' круг' : 'заговор', s.range, s.conc && 'концентрация', s.ritual && 'ритуал'].filter(Boolean).join(', '), r, e: '', ic: () => schoolIc(s.school, 'fd-sch'), drag: 'spell:' + s.id, sp: s }); } return q ? out.sort((a, b) => a.r - b.r) : out; },
  world(q) {
    const out = [], W = VT.w, add = (o, more) => { const r = this.rank(q, o.n, more ? this.low(more) : ''); if (r >= 0) out.push({ ...o, r }); }, pic = ref => () => `<span class="fd-i pic">${VT.assets.tag(ref)}</span>`;
    for (const a of VT.hero.pcs()) add({ k: 'hero', id: a.id, n: a.name, s: a.sub || 'герой', e: VT.stage.tokens().some(t => t.actor === a.id) ? 'на карте' : '', ic: pic(a.img || VT.letter({ name: a.name, side: 'pc' })), drag: VT.host ? 'hero:' + a.id : '' });
    if (VT.host) for (const s of Object.values(W.scenes)) add({ k: 'scene', id: s.id, n: s.name, s: s.id === W.active ? 'сцена, партия здесь' : 'сцена', e: s.id === VT.sid ? 'открыта' : '', ic: () => `<span class="fd-i th">${s.thumb ? `<img src="${esc(s.thumb)}" alt="">` : VT.i('map')}</span>` });
    for (const s of VT.host ? Object.values(W.scenes) : [VT.s].filter(Boolean)) for (const t of Object.values(s.tokens)) if (W.actors[t.actor]?.kind !== 'pc' && t.name && !t.anon) add({ k: 'tok', id: t.id, sid: s.id, n: t.name, s: 'фишка, ' + s.name, e: '', ic: pic(VT.imgOf(t)) }); return q ? out.sort((a, b) => a.r - b.r) : out;
  },
  WIN: { newmob: ['Новый моб', 'pen', () => VT.mob.make(), 1], mobfile: ['Мобы из файла: «Мои мобы» или Grimoire', 'import', () => MobEdit.import(), 1], bestiary: ['Бестиарий целиком', 'skull', () => VT.mob.load().then(() => libMon.open()), 1], mag: ['Магические предметы целиком', 'star', () => VT.book.load().then(() => libMagic.open())] },
  todo(q) {
    const out = [], add = (id, n, ic, f, key = '', s = '') => { const r = this.rank(q, n, this.low(s)); if (r >= 0) out.push({ k: 'do', id, n, s: '', r, e: key ? `<kbd>${esc(VT.keyName(key))}</kbd>` : '', ic: () => `<span class="fd-i">${VT.i(ic)}</span>`, f }); };
    for (const [id, x] of Object.entries(VT.keys)) if (!x.hid && id !== 'find' && !/^mv/.test(id) && (!x.gm || VT.host)) add(id, x.n, this.ICO[id] || VT.tools.list[id]?.i || 'arrow', x.f, VT.keyOf(id));
    for (const [id, [n, ic, f, gm]] of Object.entries(this.WIN)) if (!gm || VT.host) add(id, n, ic, f, '', 'справочник библиотека');
    if (VT.host) VT.jb.todo(add);
    if (VT.host) { for (const [n, h, i] of VT.sky.PRE) add('sky' + h, n, i, () => VT.sky.to(h * 60), '', 'время суток небо свет'); add('pause', VT.w.cfg.pause ? 'Снять паузу' : 'Пауза для игроков', 'lock', () => VT.patch([['cfg/pause', !VT.w.cfg.pause]])); add('scene', 'Новая сцена', 'map', () => VT.addScene(VT.newScene('Новая сцена'))); add('inv', 'Позвать игроков', 'users', () => $('.tp-r [data-a="invite"],.tp-r [data-a="host"]')?.click()); }
    return q ? out.sort((a, b) => a.r - b.r) : out;
  },
  ICO: { traps: 'surf', next: 'swords', fight: 'swords', side: 'chev', chat: 'chat', center: 'token', fit: 'fit', eyes: 'reveal', undo: 'undo', redo: 'redo', del: 'trash', dup: 'copy', all: 'heroes', copy: 'copy', paste: 'copy', hide: 'hide', lock: 'lock', sheet: 'sheet', target: 'target', zin: 'plus', zout: 'minus', prefs: 'gear', help: 'help', arrow: 'arrow', ruler: 'ruler', fog: 'fog', walls: 'wall', lights: 'torch', lum: 'torch', clock: 'sun', terr: 'leg', grid: 'grid', mute: 'mute', mplay: 'music', sounds: 'sound' },
  // набрали не в той раскладке: «ujhbkf» → «горила»
  RU: Object.fromEntries([...'qwertyuiop[]asdfghjkl;\'zxcvbnm,.`'].map((c, i) => [c, 'йцукенгшщзхъфывапролджэячсмитьбюе'[i]])), ru(s) { return /[a-z]/.test(s) && !/[а-я]/.test(s) ? [...s].map(c => this.RU[c] || c).join('') : ''; },
};

/* ---------- список: общий для поиска и справочника ---------- */
VT.List = class {
  constructor(id, part, tabs) { Object.assign(this, { id, part, tabs, tab: tabs()[0][0], q: '', sel: 0, lim: 40, f: {}, rows: [], count: 1 }); }
  // «3 гоблин», «гоблин 3» и «гоблин x3» — сколько поставить
  parse() { const s = libLow(this.q).trim(), m = /^(\d{1,2})\s+(\D.*)$/.exec(s) || (/^(.*\D)\s*[xх×*]\s*(\d{1,2})$|^(.*\D)\s(\d{1,2})$/.exec(s) || []); if (/^\d/.test(s) && m[2]) { this.count = clamp(+m[1], 1, 20); return m[2].trim(); } const n = m[2] || m[4]; if (n) { this.count = clamp(+n, 1, 20); return (m[1] || m[3]).trim(); } this.count = this.cnt || 1; return s; }
  get(q) {
    const B = VT.book, f = this.f, T = this.tab, all = T === 'all', src = { mob: () => VT.host ? B.mob(q, all ? {} : f, this) : [], item: () => B.things(q, all ? {} : f), spell: () => B.magic(q, all ? {} : f), world: () => B.world(q), do: () => B.todo(q) }; if (!all) return [['', src[T]?.() || []]];
    const G = [['world', 'За столом'], ['mob', 'Существа'], ['item', 'Предметы'], ['spell', 'Заклинания'], ['do', 'Команды']].map(([k, n]) => [n, src[k](), k]).filter(g => g[1].length); const best = g => Math.min(...g[1].slice(0, 5).map(x => x.r)); return G.sort((a, b) => best(a) - best(b));
  }
  find() {
    let q = this.parse(); if (this.tab === 'all' && q.length < 1) { this.rows = VT.find.recent(); return [['Недавнее', this.rows]].filter(g => g[1].length); } let G = this.get(q); if (q.length > 1 && !G.some(g => g[1].length)) { const r = VT.book.ru(this.q.toLowerCase()); if (r) { const was = this.q; this.q = r; G = this.get(this.parse()); this.q = was; } }
    this.total = G.reduce((n, g) => n + g[1].length, 0); if (this.tab === 'all') G = G.map(g => [g[0], g[1].slice(0, 6), g[2], g[1].length]); else G[0][1] = G[0][1].slice(0, this.lim); this.rows = G.flatMap(g => g[1]); return G;
  }
  filters() {
    const U = VT.ui, f = this.f, o = (L, v) => L.map(([k, n]) => `<option value="${esc(k)}"${String(v ?? '') === String(k) ? ' selected' : ''}>${esc(n)}</option>`).join(''), s = (k, L, name) => `<select class="vf" data-set="${k}" aria-label="${name}">${o(L, f[k])}</select>`; if (this.tab === 'mob' && VT.book.ready.mob) return `<div class="fd-fl">${s('type', [['', 'Тип'], ...Object.keys(libMon.TYPES).map(t => [t, t])], 'Тип')}<span data-tip="Опасность">${VT.i('skull')}</span>${s('min', [['', 'от'], ...libMon.CRS.map(c => [c, c])], 'Опасность от')}${s('max', [['', 'до'], ...libMon.CRS.map(c => [c, c])], 'Опасность до')}<button class="vb sm${f.mine ? ' on' : ''}" data-a="fdMine" aria-pressed="${!!f.mine}" data-tip="Только мои мобы">Мои</button>${this.pick ? '' : `<button class="vi" data-a="fdNew" aria-label="Новый моб" data-tip="Новый моб">${VT.i('plus')}</button>`}</div>`;
    if (this.tab === 'item') return `<div class="fd-fl">${s('cat', [['', 'Вид'], ['weapon', 'Оружие'], ['armor', 'Доспехи'], ['potion', 'Зелья'], ['poison', 'Яды'], ['gear', 'Снаряжение'], ['magic', 'Магические']], 'Вид вещи')}${VT.book.ready.item ? s('rar', [['', 'Редкость'], ...[...'curvla'].map(k => [k, libMagic.RAR[k]])], 'Редкость') : ''}</div>`;
    if (this.tab === 'spell') return `<div class="fd-fl">${s('lvl', [['', 'Круг'], ['0', 'Заговоры'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [n, n + ' круг'])], 'Круг')}${s('cls', [['', 'Класс'], ...[...new Set(VT.book.spells().flatMap(x => x.classes || []))].sort().map(c => [c, c[0].toUpperCase() + c.slice(1)])], 'Класс')}</div>`; return '';
  }
  row(x, i) {
    const on = i === this.sel, q = this.parse(), many = x.k === 'mob' && !this.pick && (on || this.count > 1), card = ['mob', 'item', 'spell'].includes(x.k); return `<div class="fd-r${on ? ' on' : ''}" data-a="fdGo" data-v="${i}"${x.drag ? ` draggable="true" data-vtt="${esc(x.drag)}"` : ''}${x.c ? ` style="--rc:${x.c}"` : ''}>${x.ic()}<div><b>${q ? gsMark(x.n, q) : esc(x.n)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</div>${many ? `<span class="fd-n"><button data-a="fdN" data-v="-1" aria-label="Меньше">${VT.i('minus')}</button><i>${this.count}</i><button data-a="fdN" data-v="1" aria-label="Больше">${VT.i('plus')}</button></span>` : ''}${x.e ? `<em>${x.e}</em>` : ''}${card ? `<button class="vi" data-a="fdCard" data-v="${i}" data-tip="${x.k === 'mob' ? 'Статблок' : 'Описание'}"${on ? ` data-key="ArrowRight"` : ''} aria-label="Описание">${VT.i('reveal')}</button>` : ''}</div>`;
  }
  html() {
    const B = VT.book, T = this.tabs(), G = this.find(), wait = !B.bad && ((VT.host && !B.ready.mob && ['mob', 'all'].includes(this.tab)) || (!B.ready.item && ['item', 'all'].includes(this.tab))); this.sel = clamp(this.sel, 0, Math.max(0, this.rows.length - 1)); let i = 0;
    const list = G.map(([n, L, k, all]) => L.length ? `${n ? `<h6>${n}${all > L.length ? `<button data-a="fdTab" data-v="${k}">все ${all}</button>` : ''}</h6>` : ''}${L.map(x => this.row(x, i++)).join('')}` : '').join('');
    return `<div class="fd" data-of="list" data-list="${this.id}"><label class="fd-q">${VT.i('search')}<input data-f="fd-${this.id}" data-set="q" data-live data-kd="fdKey" value="${esc(this.q)}" placeholder="${this.pick ? 'Чей статблок взять?' : VT.host ? 'Моб, вещь, заклинание, сцена, команда' : 'Вещь, заклинание, команда'}" autocomplete="off" spellcheck="false" aria-label="Поиск">${this.q ? `<button class="vi" data-a="fdClr" aria-label="Очистить">${VT.i('x')}</button>` : ''}</label>${T.length > 1 ? `<div class="fd-t">${T.map(([k, n]) => `<button class="${k === this.tab ? 'on' : ''}" data-a="fdTab" data-v="${k}">${n}</button>`).join('')}</div>` : ''}${this.filters()}
      <div class="fd-l" data-sc="fd-${this.id}">${list || (wait ? '' : this.q || this.tab !== 'all' ? `<p class="fd-0">${this.q ? 'Ничего не нашлось. Проверьте слово или снимите фильтры.' : 'Здесь пока пусто.'}</p>` : `<p class="fd-0">Начните печатать имя. Строку можно перетащить на карту или на героя.</p>`)}${this.tab !== 'all' && this.total > this.rows.length ? `<button class="vb sm" data-a="fdMore">Показать ещё ${Math.min(80, this.total - this.rows.length)}</button>` : ''}${wait ? `<p class="fd-0">${VT.i('d20', 'spin')} Открываю справочники…</p>` : B.bad ? `<p class="fd-0">Справочники не загрузились. <button class="vb sm" data-a="fdLoad">Ещё раз</button></p>` : ''}</div></div>`;
  }
  draw() { VT.draw(this.part); }
  set(k, v) { if (k === 'q') { if (this.q === v) return; this.q = v; this.sel = 0; this.lim = 40; this.cnt = 0; } else { this.f[k] = v; this.sel = 0; } this.draw(); }
  move(d) { if (!this.rows.length) return; this.sel = (this.sel + d + this.rows.length) % this.rows.length; this.draw(); requestAnimationFrame(() => requestAnimationFrame(() => $(`[data-list="${this.id}"] .fd-r.on`)?.scrollIntoView({ block: 'nearest' }))); }
  go(i = this.sel, e) { const x = this.rows[i]; if (!x) return; this.sel = i; if (this.pick) { const f = this.pick; VT.find.close(); return f(x); } VT.find.note(x); VT.find.run(x, this, e); }
};

/* ---------- поиск поверх карты ---------- */
VT.find = {
  on: false,
  tabs: () => VT.find.L?.pick ? [['mob', 'Существа']] : [['all', 'Всё'], ...(VT.host ? [['mob', 'Существа']] : []), ['item', 'Предметы'], ['spell', 'Заклинания'], ['world', 'За столом'], ['do', 'Команды']],
  open({ tab = 'all', q = '', pick = null } = {}) { if (!VT.w) return; if (VT.hero.shown) VT.hero.close(); if (VT.tools.cur === 'aim') VT.aim.off(); VT.ui.closeMenu(); this.L ||= new VT.List('find', 'find', () => this.tabs()); Object.assign(this.L, { tab, q, pick, sel: 0, lim: 40, cnt: 0, f: {} }); this.on = true; VT.book.load(); VT.draw('find'); setTimeout(() => $('.vt-find input')?.focus(), 30); },
  close() { if (!this.on) return; this.on = false; if (this.L) this.L.pick = null; VT.ui.hideTip(); VT.draw('find'); }, toggle() { this.on ? this.close() : this.open(); },
  // недавнее: последние двенадцать строк, живут на этом устройстве
  note(x) { if (!['mob', 'item', 'spell'].includes(x.k)) return; const L = Store.load('pg.vtt.recent', []).filter(r => r[1] !== x.id); L.unshift([x.k, x.id]); Store.save('pg.vtt.recent', L.slice(0, 12)); },
  recent() { const B = VT.book, L = Store.load('pg.vtt.recent', []), S = this.L || { count: 1 }; return L.map(([k, id]) => k === 'mob' ? VT.host && B.ready.mob && libMon.get(id) && B.mob('', {}, S).find(x => x.id === id) : k === 'spell' ? B.magic('', {}).find(x => x.id === id) : B.things('', {}).find(x => x.id === id)).filter(Boolean).slice(0, 8); },
  run(x, L, e) {
    const pal = L === this.L, done = () => { if (pal) this.close(); };
    if (x.k === 'mob') { done(); return VT.place({ name: x.n + (L.count > 1 ? ' ×' + L.count : ''), n: VT.mob.size(x.m), img: VT.mob.img(x.m), put: p => VT.mob.put(x.m, p, L.count) }); }
    if (x.k === 'item' || x.k === 'spell') return VT.giveTo(x.k, x.id, e?.target?.closest?.('.fd-r') || $(`[data-list="${L.id}"] .fd-r.on`), done, L.count);
    done(); if (x.k === 'hero') { const t = VT.stage.tokens().find(t => t.actor === x.id); if (t) { VT.select([t.id]); VT.stage.look({ x: t.x, y: t.y }); } else if (VT.host) VT.hero.place(x.id); } else if (x.k === 'scene') VT.go(x.id); else if (x.k === 'tok') { if (x.sid !== VT.sid) VT.go(x.sid); setTimeout(() => { const t = VT.s?.tokens[x.id]; if (t) { VT.select([t.id]); VT.stage.look({ x: t.x, y: t.y, z: Math.max(VT.stage.cam.z, .5) }); } }, x.sid !== VT.sid ? 350 : 0); } else if (x.k === 'do') setTimeout(() => x.f(), 20);
  },
};
VT.ui.D.find = () => VT.find.on && VT.w ? VT.find.L.html() : ''; VT.ui.A.find = () => VT.find.toggle();

/* ---------- справочник в правой панели ---------- */
VT.lib = { get L() { return this._ ||= new VT.List('lib', 'side', () => [...(VT.host ? [['mob', 'Существа']] : []), ['item', 'Предметы'], ['spell', 'Заклинания']]); } };
VT.panels.lib = { n: 'Справочник', i: 'tome', o: 3, full: true, head: () => VT.host ? `<button class="vi" data-a="fdImp" aria-label="Мобы из файла" data-tip="Мобы из файла" data-sub="Набор «Мои мобы» или статблоки Grimoire">${VT.i('import')}</button>` : '', draw() { if (!VT.book.busy && !VT.book.bad) VT.book.load(); const L = VT.lib.L; if (!L.tabs().some(t => t[0] === L.tab)) L.tab = L.tabs()[0][0]; return L.html(); } };
{
  const L = b => (b.closest('[data-list]')?.dataset.list === 'lib' ? VT.lib.L : VT.find.L);
  VT.ui.setters.list = (k, v, live, el) => L(el).set(k, v);
  Object.assign(VT.ui.A, {
    fdGo(b, e) { L(b).go(+b.dataset.v, e); }, fdTab(b) { const l = L(b); l.tab = b.dataset.v; l.sel = 0; l.lim = 40; l.f = {}; l.draw(); if (l === VT.find.L) $('.vt-find input')?.focus(); }, fdMore(b) { L(b).lim += 80; L(b).draw(); }, fdImp() { VT.find.close(); MobEdit.import(); }, fdLoad() { VT.book.bad = false; VT.book.load(); VT.draw('find', 'side'); }, fdMine(b) { const l = L(b); l.set('mine', !l.f.mine); }, fdNew() { VT.find.close(); VT.mob.make(); }, fdClr(b) { const l = L(b); l.set('q', ''); VT.ui.put('fd-' + l.id, ''); $(`[data-f="fd-${l.id}"]`)?.focus(); },
    fdN(b) { const l = L(b), i = b.closest('.fd-r').dataset.v; l.sel = +i; l.cnt = clamp(l.count + +b.dataset.v, 1, 20); const q = l.parse(); if (l.q !== q && /\d/.test(l.q)) { l.q = l.q.replace(/^\d{1,2}\s+|\s*[xх×*]?\s*\d{1,2}$/i, ''); VT.ui.put('fd-' + l.id, l.q); } l.draw(); }, fdCard(b) { const l = L(b); l.sel = +b.dataset.v; const x = l.rows[l.sel]; if (x) VT.bookCard(x.k, x.id); l.draw(); },
    fdKey(t, e) {
      const l = L(t), k = e.key, T = l.tabs(); if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); l.move(k === 'ArrowDown' ? 1 : -1); } else if (k === 'Enter') { e.preventDefault(); e.stopPropagation(); l.go(); } else if (k === 'Tab' && T.length > 1) { e.preventDefault(); e.stopPropagation(); const i = T.findIndex(x => x[0] === l.tab); l.tab = T[(i + (e.shiftKey ? -1 : 1) + T.length) % T.length][0]; l.sel = 0; l.f = {}; l.draw(); } else if (k === 'ArrowRight' && t.selectionStart === t.value.length) { const x = l.rows[l.sel]; if (x && ['mob', 'item', 'spell'].includes(x.k)) { e.preventDefault(); VT.bookCard(x.k, x.id); } } else if (k === 'Escape' && l === VT.find.L) { e.preventDefault(); e.stopPropagation(); VT.ui.wins.has('book') ? VT.ui.wins.get('book').close() : VT.find.close(); }
    },
  });
}

/* ---------- карточка: статблок, вещь или заклинание ---------- */
VT.bookCard = (k, id) => {
  const st = VT.bookCard.st = { k, id, opt: {} }, was = VT.ui.wins.get('book'); if (was) { was.body.firstElementChild?.scrollTo(0, 0); was.front(); return was.draw(); }
  const B = () => VT.bookCard.st, pal = VT.find.on, r = (pal ? $('.vt-find') : $('.vs-p'))?.getBoundingClientRect(), Z = VT.ui.z, W = 430, name = () => { const { k, id } = B(); return (k === 'mob' ? libMon.get(id) : k === 'spell' ? VT.book.spell(id) : libMagic.get(id) || VT.book.item(id))?.name || ''; }; delete VT.ui.wpos.book;
  const x = r ? (pal ? Math.min(r.right / Z + 12, innerWidth / Z - W - 12) : r.left / Z - W - 12) : undefined, body = () => {
    const { k, id, opt } = B(); if (k === 'mob') return `<div class="bkc" data-sc="bk">${libMon.card(id)}</div>`; if (k === 'item' && libMagic.get(id)) return `<div class="bkc" data-sc="bk">${libMagic.card(id, opt)}</div>`;
    if (k === 'item') { const L = VT.book.item(id); return L ? `<div class="bkc" data-sc="bk"><p class="bk-s">${esc(VT.book.itemSub(L))}${L.cost ? ', ' + esc(L.cost) : ''}${L.w ? `, ${esc(L.w)} фнт` : ''}</p>${L.props?.length ? `<p class="bk-s">${esc(L.props.join(', '))}</p>` : ''}${libText(L.desc || L.effect || '')}</div>` : ''; }
    const s = VT.book.spell(id); return s ? `<div class="bkc" data-sc="bk"><p class="bk-s">${s.lvl ? s.lvl + ' круг' : 'Заговор'}, ${esc(s.school)}${s.conc ? ', концентрация' : ''}${s.ritual ? ', ритуал' : ''}</p><dl class="bk-d">${[['Время', s.timeRaw], ['Дистанция', s.range], ['Компоненты', s.comp], ['Длительность', s.dur], ['Классы', (s.classes || []).join(', ')]].filter(v => v[1]).map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${libText(s.desc)}${s.higher ? libText((s.lvl ? 'На больших уровнях. ' : 'Улучшение заговора. ') + s.higher) : ''}</div>` : '';
  };
  const w = VT.ui.win('book', { title: name, cls: 'vw-bk', w: W, x, y: r ? r.top / Z : undefined, draw: () => { const { k } = B(); return `${body()}<div class="vw-f">${k === 'mob' ? `<button class="vb" data-a="edit">${VT.i('pen')}Изменить</button>` : `<button class="vb" data-a="say">${VT.i('chat')}Показать в чате</button>`}<button class="vb pri" data-a="use">${VT.i(k === 'mob' ? 'token' : 'hand')}${k === 'mob' ? 'На карту' : VT.host ? 'Отдать герою' : 'Взять себе'}</button></div>`; },
    act: { edit() { MobEdit.open(libMon.get(B().id)).then(m => { if (m) VT.bookCard('mob', m.id); }); return 'stay'; }, use(b) { const { k, id, opt } = B(); if (k === 'mob') { const m = libMon.get(id); this.close(); VT.find.close(); VT.place({ name: m.name, n: VT.mob.size(m), img: VT.mob.img(m), put: p => VT.mob.put(m, p) }); return 'stay'; } VT.giveTo(k, k === 'item' && libMagic.get(id) ? libMagic.pick(id, opt).key : id, b, () => { this.close(); VT.find.close(); }, 1, true); return 'stay'; }, say() { const { k, id, opt } = B(), s = k === 'spell' ? VT.book.spell(id) : null, m = k === 'item' && libMagic.get(id) ? libMagic.make(libMagic.pick(id, opt).key, { dry: true }) : k === 'item' ? tplFromLib(VT.book.item(id)) : null; VT.chat.card(s ? { label: s.name, sub: [s.lvl ? s.lvl + ' круг' : 'заговор', s.timeRaw, s.range, s.dur].filter(Boolean).join(', '), text: s.desc } : { label: m.name, sub: [m.mg?.on && m.mg.rarity, itemStat(m)].filter(Boolean).join(', '), text: m.desc }); toast('Показано в чате'); return 'stay'; } },
    after(c) { const el = c.el; if (el._bk) return; el._bk = 1; el.addEventListener('click', e => { const v = e.target.closest('[data-mg-v]'), o = B().opt; if (v) { o.v = +v.dataset.mgV; delete o.sp; c.draw(); } }); el.addEventListener('change', e => { const t = e.target, o = B().opt; if (t.dataset.mgBase != null) { o.base = t.value; c.draw(); } else if (t.dataset.mgSp != null) { o.sp = t.value; c.draw(); } }); }, close: () => { if (VT.find.on) $('.vt-find input')?.focus(); } });
  return w;
};

/* ---------- отдать вещь или заклинание герою ---------- */
VT.give = (aid, k, key, n = 1) => {
  const a = VT.w.actors[aid]; if (!a?.char) return; const own = VT.hero.id === aid && VT.hero.c, c = own ? App.cur : a.char; let o, f, what; if (k === 'spell') { const L = VT.book.spell(key); if (!L) return; if (c.spells.some(s => s.libId === L.id)) return toast(`${a.name}: «${L.name}» уже есть`); const was = App.cur; App.cur = c; try { o = libSpellToSheet(L); } finally { App.cur = was; } f = 'spells'; what = 'заклинание'; } else { const L = VT.book.item(key); o = L ? tplFromLib(L) : libMagic.make(key); if (!o) return; o.qty = (o.qty || 1) * n; f = 'items'; what = 'предмет'; }
  const L = VT.clone(c[f] || []), same = f === 'items' && !o.wp && !o.ar && !itemCh(o) && L.find(i => i.tpl === o.tpl && i.name === o.name); if (same) same.qty = (num(same.qty) || 1) + o.qty; else L.push(o); const label = `${what}: ${o.name}`;
  if (own) { App.snap(label); App.cur[f] = L; App.touch(); App.render(); } else VT.patch([[`actors/${aid}/char/${f}`, L]], { undo: `${a.name}, ${label}` });
  toast(`${a.name}: ${o.name}${o.qty > 1 ? ' ×' + o.qty : ''}`, VT.host ? { label: 'Отменить', run: () => own ? App.undo() : VT.undo() } : undefined); return true;
};
// герой, о котором сейчас речь: свой у игрока, выбранный или единственный у ведущего
VT.heroNow = () => { if (!VT.host) return VT.hero.c ? VT.hero.id : ''; const L = VT.hero.pcs().filter(a => a.char), s = VT.sels().map(t => VT.actorOf(t)).filter(a => a?.char); return s.length === 1 ? s[0].id : L.length === 1 ? L[0].id : ''; };
// вещь с вариантами сначала покажет карточку, чтобы выбрать какой именно
VT.bookVars = (k, key) => { const m = k === 'item' && !String(key).includes('~') && libMagic.get(key); return !!m && ((m.base?.length || 0) > 1 || !!m.vars); };
VT.giveDrop = (aid, k, key) => VT.bookVars(k, key) ? VT.bookCard(k, key) : VT.give(aid, k, key);
// кому отдать: если героев несколько и ни один не выбран — спросим
VT.giveTo = (k, key, el, done = () => { }, n = 1, sure) => {
  if (!sure && VT.bookVars(k, key)) return VT.bookCard(k, key); const go = id => { if (VT.give(id, k, key, n)) done(); }, now = VT.heroNow(); if (now) return go(now); if (!VT.host) return toast('Сначала выберите героя'); const L = VT.hero.pcs().filter(a => a.char); if (!L.length) return toast('За столом пока нет героев с листами');
  const r = (el || VT.ui.el).getBoundingClientRect(); VT.ui.menu(r.left + 40, r.bottom - 4, () => VT.ui.items(['Кому отдать?', ...L.map(a => ['token', a.name, 'to', { v: a.id, sub: a.sub || '' }])]), { to: b => go(b.dataset.v) }, { w: 250 });
};

/* ---------- что куда можно бросить ---------- */
{
  const who = p => { const t = VT.hit(p.x, p.y), a = VT.actorOf(t); return a?.char && (VT.host || a.id === VT.hero.id) ? t : null; }, cut = id => { const [, i, n] = /^(.*?)(?:\*(\d+))?$/.exec(id); return [i, +n || 1]; }, over = p => { const t = who(p); return t ? { x: t.x, y: t.y, n: t.n, name: t.name } : null; }, put = k => (id, p) => { const t = who(p); if (!t) return toast(VT.host ? 'Бросьте на фишку героя или на его строку в панели «Герои»' : 'Бросьте на свою фишку'); VT.giveDrop(t.actor, k, id); };
  Object.assign(VT.drops, {
    mob: { gm: 1, get: v => { const [id, n] = cut(v), m = libMon.ready && libMon.get(id); return m ? { name: m.name + (n > 1 ? ' ×' + n : ''), n: VT.mob.size(m) } : null; }, async put(v, p) { const [id, n] = cut(v); await VT.mob.load(); const m = libMon.get(id); if (m) { VT.mob.put(m, p, n); VT.find.note({ k: 'mob', id }); } } },
    item: { get: id => ({ name: '', n: 1 }), over, put: put('item') }, spell: { get: id => ({ name: '', n: 1 }), over, put: put('spell') },
  });
  VT.drops.hero.gm = 1;
}
/* картинка из проводника: фишка здесь, карта этой сцены или новая сцена */
// файл с мобом внутри: набор, статблок текстом или картинка Master's Grimoire с данными
const mobFile = async f => { if (/\.(json|hydramobs|txt)$/i.test(f.name)) return true; if (f.type !== 'image/png') return false; const b = new DataView(await f.arrayBuffer()); for (let i = 8; i + 21 < b.byteLength; i += 12 + b.getUint32(i)) if (b.getUint32(i + 4) === 0x74455874 && String.fromCharCode(...new Uint8Array(b.buffer, i + 8, 13)) === 'monster-forge') return true; return false; };
VT.dropFile = async (F, p) => {
  const G = []; for (const f of F) if (await mobFile(f)) G.push(f); if (G.length) return VT.mob.file(G, p);
  const A = F.filter(f => VT.audio.is(f)); if (A.length) return VT.jb.onMap(A, p);
  const f = F.find(f => /^image\//.test(f.type)); if (!f) return toast('Сюда можно бросить картинку, звук или файл моба'); const r = VT.stage.cv.getBoundingClientRect(), name = f.name.replace(/\.[^.]+$/, '').slice(0, 60), tok = async free => { const a = await VT.assets.add(f, { max: free ? 1600 : 1024, kind: 'token', name }); VT.dropToken({ name, img: a.ref, side: 'neutral', ...(free ? { shape: 'free' } : {}) }, p.x, p.y); };
  VT.ui.menu(r.left + p.sx, r.top + p.sy, () => VT.ui.items([name, ['token', 'Круглая фишка здесь', 'tok'], ['image', 'Фишка без обрезки', 'free', { sub: 'Предмет, дерево, повозка' }], '-', ['map', 'Новая сцена с этой картой', 'scene'], ['image', 'Карта этой сцены', 'map', { sub: 'Стены и фишки останутся' }], '-', ['chat', 'Отправить в чат…', 'chat', { sub: 'Показать игрокам: всем или кому выберете' }]]), { chat: () => VT.pics.add([f]), tok: () => tok(false), free: () => tok(true), scene: () => VT.sceneFromFile(f), map: () => VT.setMap(VT.sid, f) }, { w: 270 });
};

/* ---------- ставим щелчком: фишка ходит за курсором ---------- */
VT.place = o => { VT.placing = o; Promise.resolve(o.img).then(r => { if (VT.placing !== o || !r) return; o.ref = r; return VT.assets.url(r).then(u => u && VT.img(u)).then(im => { if (VT.placing === o && im) { o.pic = im; if (VT.stage.drop) VT.stage.drop.pic = im; VT.stage.kick(); } }); }).catch(() => { }); VT.tools.set('place'); };
VT.tools.list.place = {
  gm: 1, n: 'Поставить', hover(p) { const o = VT.placing, S = VT.stage; if (!o || !VT.s) return; const q = VT.grid().snap(p.x, p.y, o.n || 1); S.hover = null; if (S.drop?.x !== q[0] || S.drop?.y !== q[1]) { S.drop = { x: q[0], y: q[1], n: o.n || 1, name: o.name, pic: o.pic }; S.kick(); } },
  down() { }, up(p) { const o = VT.placing; if (!p || !o) return; o.put(p); if (!p.shift) VT.tools.set('arrow'); }, menu() { VT.tools.set('arrow'); return true; }, esc() { VT.tools.set('arrow'); return true; }, off() { VT.placing = null; if (VT.stage.drop) { VT.stage.drop = null; VT.stage.kick(); } },
};
VT.sub('scene', () => { if (VT.tools.cur === 'place') VT.tools.set('arrow'); });
VT.sub('world', () => { VT.find.close(); if (VT.w) for (const L of [VT.find.L, VT.lib._]) if (L) { L.q = ''; L.tab = L.tabs()[0][0]; } });
document.addEventListener('hydra-mobs', () => { if (VT.on) VT.draw('find', 'side'); });
