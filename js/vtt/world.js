/* Мир стола. У ведущего — полный, хранится на его ПК. У игрока — только то, что прислал ведущий.
   Любая правка — список [путь, значение] через VT.patch(): она же ведёт отмену, сохранение и рассылку игрокам.
     w = { v, id, name, created, updated, time: который час, в минутах (sky.js), order: [сцены по порядку], active: сцена игроков, folders,
           scenes: { id: сцена }, actors: { id: герой или НИП }, users: { pid: { name, color, last } },
           cfg: правила стола, combat, notes, room: { mode, url, code, gm } }
     сцена = { id, name, folder, img, w, h, ox, oy, k (масштаб картинки), color, thumb,
               grid: { type, size, ox, oy, color, a, lw, dist, units, diag, on },
               light: { sky: под открытым небом, dark 0…1 }, fog: { mode: off | manual | sight, seen }, reset,
               tokens, walls, lights, shapes (ручной туман, по порядку), terr: { 'i,j': 2 }, view: { x, y, z } }
     фишка = { id, actor, name, img, x, y (центр), n (клеток), rot, el, z, hid, lock, side: pc | ally | neutral | foe,
               hp: { cur, max, tmp }, ac, bar, cond: [], vis: { on, dark, blind, tremor, true }, lum: { b, d, c, an, w, r, till, left }, shape, mob } */
'use strict';
VT.CFG = {
  share: true,          // общее зрение партии
  hpPc: 'all', hpAlly: 'all', hpFoe: 'words',   // all — полоска, words — словами, none — не видно
  nameFoe: true,        // имена противников видны
  mobHp: 'avg',         // хиты мобов: avg — среднее из книги, roll — бросить
  doors: 'near',        // near — рядом с дверью, any — любую видимую, gm — только ведущий
  doorDist: 10, walls: true, smart: true,
  /* когда нельзя: ask — объяснить и спросить «всё равно?», warn — только сказать, stop — игрокам нельзя (ведущего спросить), off — не следить */
  speed: 'ask', acts: 'ask', order: 'ask', reach: 'ask',   // движение; действия, ячейки и заряды; чужой ход; дальность и полное укрытие
  rulers: true, pings: true, plFx: false, plHop: false, focus: true, plPics: true,
  leaf: 'wood',         // вид створки: wood | iron | stone | none
  dead: true, pause: false, ownMove: true,
  follow: true,         // герои переходят на новую сцену вместе с игроками
  title: true,          // название новой сцены крупно на несколько секунд
  /* звук */
  sndFade: 3,           // сколько секунд один трек переходит в другой
  sndName: false,       // игроки видят, что играет
  /* время и свет */
  clock: true,          // часы мира видны игрокам
  moon: false,          // лунные ночи: тускло, но видно
  burn: true,           // факелы, свечи и фонари догорают
  ownLum: true,         // игроки сами зажигают и гасят свет
  /* бой */
  iniMob: 'group',      // одинаковые мобы бросают инициативу: group — один раз на всех, each — каждый
  iniPc: 'ask',         // инициатива героев: ask — бросают игроки, auto — ведущий сразу за всех
  skipDead: true,       // павшие мобы пропускают ход
  auto: 'full',         // расчёт удара: full — сразу меняет хиты, ask — после «Применить» ведущего, off — только кубы
  traps: 'auto',        // игрок зашёл в ловушку: auto — срабатывает сама, ask — по кнопке ведущего
  trapSee: 'ask',       // пассивная Внимательность героя выше сложности: ask — спросить ведущего, auto — показать игрокам, off — не следить
  condAdv: true, cover: true, coverTok: true,   // преимущество и помеха от состояний и места; укрытие от стен; от тех, кто стоит на пути
  crit: 'dbl',          // крит: dbl — кубов вдвое больше, max — плюс максимум кубов, all — весь урон вдвое
  saveHero: 'ask',      // спасброски героев: ask — бросает игрок, auto — ведущий сразу
  concAsk: 'ask',       // концентрация после урона: ask — бросает игрок, auto — сразу, off — не проверять
  zero: true,           // герой с нулём хитов получает «Без сознания»
  mobRoll: 'res',       // что игроки видят у противников: all — бросок целиком, res — попал или нет, none — ничего
  showAc: false,        // игроки видят КД, сложность и сопротивления противников
  endPc: 'btn', endMob: 'btn',   // ход после действия: btn — кнопкой, auto — сам
  opp: true,            // спрашивать об атаке по возможности: выход из досягаемости и черты
  fate: true,           // игрок видит исход проверки, которую попросил ведущий
  unseen: true,         // темнота, тьма и туман: кого не видно, по тому бьют с помехой, кто не виден — бьёт с преимуществом
  areaRule: 'center',   // область задевает клетку: center — накрыт центр, any — хотя бы краем
};
VT.newWorld = name => ({ v: 1, id: uid(), name: name || 'Новый мир', created: Date.now(), updated: Date.now(), time: 720, order: [], active: '', folders: {}, scenes: {}, actors: {}, users: {}, cfg: { ...VT.CFG }, combat: null, notes: {}, room: null, snd: { lists: {}, play: null, fight: '', own: {} } });
VT.newScene = (name, o = {}) => Object.assign({
  id: uid(), name: name || 'Новая сцена', folder: '', img: '', w: 3000, h: 2000, ox: 0, oy: 0, k: 1, color: '#1b1814', thumb: '',
  grid: { type: 'sq', size: 100, ox: 0, oy: 0, color: '#000000', a: .28, lw: 1, dist: 5, units: 'фт', diag: '5', on: true },
  light: { dark: 0, sky: '1' }, fog: { mode: 'off', seen: true }, reset: 0, tokens: {}, walls: {}, lights: {}, shapes: {}, terr: {}, view: null, amb: {}, mus: '', sounds: {}, traps: {},
}, o);
VT.newToken = o => Object.assign({ id: uid(), actor: '', name: 'Фишка', img: '', x: 0, y: 0, n: 1, rot: 0, el: 0, z: 0, hid: false, lock: false, side: 'neutral', hp: null, ac: null, cond: [], vis: { on: false, dark: 0, blind: 0, tremor: 0, true: 0 }, lum: null, shape: 'round' }, o);
VT.SIDES = { pc: ['Герой', '#4fd1a5'], ally: ['Союзник', '#6fb4ff'], neutral: ['Нейтрал', '#e8c26a'], foe: ['Противник', '#e5484d'] };
// чего не хватает в старых мирах — дополняем
VT.fixWorld = w => {
  const base = VT.newWorld(w.name); for (const k in base) if (w[k] === undefined) w[k] = base[k];
  // до правок боя ограничения хранились иначе
  if (w.cfg && w.cfg.acts === undefined) { const c = w.cfg = { ...w.cfg }; c.order = c.turnOnly ? 'stop' : 'ask'; delete c.turnOnly; if (c.speed === 'warn') c.speed = 'ask'; if (c.reach === 'stop') c.reach = 'ask'; }
  w.cfg = { ...VT.CFG, ...w.cfg }; w.order = w.order.filter(id => w.scenes[id]); for (const id in w.scenes) if (!w.order.includes(id)) w.order.push(id);
  for (const s of Object.values(w.scenes)) { const b = VT.newScene(); for (const k in b) if (s[k] === undefined) s[k] = b[k]; s.grid = { ...b.grid, ...s.grid }; s.fog = { ...b.fog, ...s.fog }; s.light = { sky: s.light?.dark ? '' : '1', dark: 0, ...s.light }; for (const t of Object.values(s.tokens)) { const tb = VT.newToken(); for (const k in tb) if (t[k] === undefined) t[k] = tb[k]; } }
  if (!w.scenes[w.active]) w.active = w.order[0] || '';
  return w;
};

/* ---------- правки ---------- */
VT.hist = { undo: [], redo: [] };
VT.at = path => { let o = VT.w; for (const k of path.split('/')) { if (o == null) return undefined; o = o[k]; } return o; };
/* list: [['scenes/ид/tokens/ид/x', 100], …]; undefined — удалить.
   opt: { undo: 'подпись', grp: 'склеить с прошлой', anim: {…} для рассылки, quiet } */
VT.patch = (list, opt = {}) => {
  const inv = [], done = [];
  for (const [path, val] of list) {
    const ks = path.split('/'), last = ks.pop(); let o = VT.w;
    for (const k of ks) { if (o[k] == null) o[k] = {}; o = o[k]; }
    const was = o[last]; if (was === val && typeof val !== 'object') continue;
    inv.unshift([path, VT.clone(was)]);
    if (val === undefined) delete o[last]; else o[last] = val;
    done.push([path, val]);
  }
  if (!done.length) return false;
  if (opt.undo && VT.host) {
    const h = VT.hist.undo, top = h[h.length - 1];
    if (opt.grp && top?.grp === opt.grp) { top.inv = [...inv, ...top.inv]; top.fwd.push(...VT.clone(done.map(d => [d[0], d[1] === undefined ? null : d[1]]))); top.at = Date.now(); if (opt.act) top.act = { ...opt.act, was: top.act ? top.act.was : opt.act.was }; }
    else { h.push({ label: opt.undo, grp: opt.grp, inv, fwd: done.map(d => [d[0], VT.clone(d[1])]), at: Date.now(), ...(opt.act ? { act: opt.act } : {}) }); if (h.length > 120) h.shift(); }
    VT.hist.redo = [];
  }
  VT.touched(done.map(d => d[0]), opt);
  return true;
};
VT.touched = (paths, opt = {}) => {
  if (VT.host) VT.dirty(paths);
  VT.emit('patch', { paths, opt });
  VT.emit('hist');
};
VT.undo = (redo = false) => {
  const A = redo ? VT.hist.redo : VT.hist.undo, B = redo ? VT.hist.undo : VT.hist.redo, h = A.pop();
  if (!h) return toast(redo ? 'Возвращать нечего' : 'Отменять нечего');
  const list = redo ? h.fwd : h.inv, back = [];
  for (const [p] of list) if (!back.some(b => b[0] === p)) back.push([p, VT.clone(VT.at(p))]);
  VT.patch(VT.clone(list).map(([p, v]) => [p, v === null ? undefined : v]));
  // обе стороны записи хранят состояние «до» и «после», поэтому можно ходить туда и обратно
  B.push(redo ? h : { ...h, fwd: back });
  if (h.act) VT.fight.restore(h.act, redo);   // карточка удара меняется вместе с хитами
  toast((redo ? 'Возвращено: ' : 'Отменено: ') + h.label); VT.emit('hist');
};

/* ---------- автосохранение ---------- */
VT.save = {
  scenes: new Set(), gone: new Set(), meta: false, state: 'ok',
  async flush() {
    const w = VT.w; if (!w || !VT.host || (!this.meta && !this.scenes.size && !this.gone.size)) return;
    const sc = [...this.scenes], gone = [...this.gone]; this.scenes.clear(); this.gone.clear(); this.meta = false;
    try {
      w.updated = Date.now(); const { scenes, ...meta } = w; meta.count = w.order.length; meta.cover = scenes[w.active]?.thumb || Object.values(scenes)[0]?.thumb || '';
      await VT.db.put('worlds', VT.clone(meta));
      for (const id of sc) if (scenes[id]) await VT.db.put('scenes', { k: w.id + '/' + id, w: w.id, s: VT.clone(scenes[id]) });
      for (const id of gone) if (!scenes[id]) await VT.db.del('scenes', w.id + '/' + id);
      this.set('ok');
    } catch (e) { console.error(e); sc.forEach(x => this.scenes.add(x)); gone.forEach(x => this.gone.add(x)); this.meta = true; this.set('bad'); }
  },
  set(s) { if (this.state !== s) { this.state = s; VT.emit('save', s); } },
};
VT.save.later = VT.deb(700, () => VT.save.flush());
VT.dirty = paths => {
  for (const p of paths) { const k = p.split('/'); if (k[0] === 'scenes' && k[1]) { if (VT.w.scenes[k[1]]) VT.save.scenes.add(k[1]); else VT.save.gone.add(k[1]); } else VT.save.meta = true; }
  VT.save.set('wait'); VT.save.later();
};
VT.loadWorld = async id => {
  const m = await VT.db.get('worlds', id); if (!m) return null;
  m.scenes = {}; for (const r of await VT.db.all('scenes', id)) m.scenes[r.s.id] = r.s;
  return VT.fixWorld(m);
};
VT.storeWorld = async w => { const { scenes, ...meta } = w; meta.count = w.order.length; meta.cover = scenes[w.active]?.thumb || Object.values(scenes)[0]?.thumb || ''; await VT.db.put('worlds', VT.clone(meta)); for (const s of Object.values(scenes)) await VT.db.put('scenes', { k: w.id + '/' + s.id, w: w.id, s: VT.clone(s) }); };
VT.dropWorld = async id => { await VT.db.del('worlds', id); for (const st of ['scenes', 'backups']) for (const k of await VT.db.keys(st, id)) await VT.db.del(st, k); };

/* ---------- копии ---------- */
VT.backup = async (why = 'авто') => {
  if (!VT.w || !VT.host) return; await VT.save.flush(); const at = Date.now();
  await VT.db.put('backups', { k: VT.w.id + '/' + at, w: VT.w.id, at, why, name: VT.w.name, data: VT.clone(VT.w) });
  const L = (await VT.db.all('backups', VT.w.id)).sort((a, b) => b.at - a.at); for (const b of L.slice(12)) await VT.db.del('backups', b.k);
};
/* файл мира: строка-заголовок, размеры, JSON и картинки подряд */
VT.exportWorld = async () => {
  const w = VT.clone(VT.w), ids = [...new Set([...JSON.stringify(w).matchAll(/a:([0-9a-f]{24})/g)].map(m => m[1]))], parts = [], list = [];
  w.room = null;
  for (const id of ids) { const a = await VT.db.get('assets', id); if (a) { list.push({ id, size: a.blob.size, type: a.blob.type, w: a.w, h: a.h, name: a.name, kind: a.kind }); parts.push(a.blob); } }
  const head = new TextEncoder().encode(JSON.stringify({ app: 'hydra-vtt', v: 1, world: w, assets: list }));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`HYDRAWORLD1\n${head.length}\n`, head, ...parts])); a.download = `${w.name.replace(/[\\/:*?"<>|]/g, '_')}.hydraworld`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
};
VT.importWorld = async file => {
  const top = await file.slice(0, 64).text(), m = /^HYDRAWORLD1\n(\d+)\n/.exec(top); if (!m) throw new Error('это не файл мира HYDRA');
  let at = m[0].length; const h = JSON.parse(await file.slice(at, at + +m[1]).text()); at += +m[1];
  for (const a of h.assets) { const blob = file.slice(at, at + a.size, a.type); at += a.size; if (!await VT.db.get('assets', a.id)) await VT.db.put('assets', { ...a, blob: new Blob([await blob.arrayBuffer()], { type: a.type }), at: Date.now() }); }
  const w = VT.fixWorld(h.world); if (await VT.db.get('worlds', w.id)) { w.id = uid(); w.name += ' (копия)'; }
  await VT.storeWorld(w); return w;
};

/* ---------- удобства ---------- */
Object.defineProperties(VT, {
  s: { get: () => VT.w?.scenes[VT.sid] || null },                // открытая на этом экране сцена
  gm: { get: () => VT.host },
});
VT.sid = '';
VT.P = (...a) => 'scenes/' + VT.sid + '/' + a.join('/');
VT.cfg = k => (VT.w?.cfg?.[k] ?? VT.CFG[k]);
VT.grid = () => { const s = VT.s; if (!s) return null; const k = JSON.stringify(s.grid); if (VT._gk !== k) { VT._gk = k; VT._g = new VT.Grid(s.grid); } return VT._g; };
VT.ftPx = ft => { const g = VT.s.grid; return ft / (g.dist || 5) * g.size; };
// чья фишка: герой принадлежит игроку, если тот выбрал его
VT.owns = (t, pid = VT.me) => { if (!t) return false; if (VT.host && pid === VT.me) return true; const a = VT.w.actors[t.actor]; return !!(a?.owner && a.owner === pid) || (t.own || []).includes(pid); };
