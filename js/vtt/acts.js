/* Действия за столом. Игрок присылает намерение, решает и записывает всегда ведущий:
   VT.act('имя', данные) (net.js) → у ведущего VT.acts[имя](данные, кто), у игрока — отправка ведущему. */
'use strict';
VT.isGm = by => VT.host && by === VT.me;
VT.sp = (sid, ...a) => 'scenes/' + sid + '/' + a.join('/');
/* ---------- ограничения ----------
   Причины — пары [настройка, текст]. Спрашивает тот, кто действует (may), ведущий проверяет, что вопрос был (denied: p.sure) */
VT.mode = (k, by = VT.me) => { const m = k === 'trap' ? 'ask' : VT.cfg(k); return m === 'stop' && VT.isGm(by) ? 'ask' : m; };
VT.limits = (L, by) => L.filter(([k, t]) => t && VT.mode(k, by) !== 'off');
VT.may = async (L, o) => {
  L = VT.limits(L); const no = L.find(q => VT.mode(q[0]) === 'stop'); if (no) { toast(no[1]); return false; } const ask = L.filter(q => VT.mode(q[0]) === 'ask').map(q => q[1]); if (ask.length) return VT.sure([...new Set(ask)], o); if (L.length) toast(L[0][1]); return true;
};
VT.denied = (L, p, by) => VT.limits(L, by).find(q => { const m = VT.mode(q[0], by); return m === 'stop' || (m === 'ask' && !p.sure); })?.[1] || '';
// вопрос рядом с местом на карте: at = { x, y, n }, from — откуда идём, его тоже не закрываем
VT.sure = (L, { name = '', at, from, ok = 'Всё равно' } = {}) => new Promise(r => {
  let v = false; const S = VT.stage, R = S.cv.getBoundingClientRect(), f = S.free(), q = S.size({ n: at?.n || 1 }) / 2, P = (at ? [at, from || at] : [{ x: S.cam.x, y: S.cam.y }]).map(p => [S.sx(p.x), S.sy(p.y)]), X = P.map(p => p[0]), Y = P.map(p => p[1]), d = q * S.cam.z + 6;
  VT.ui.menu(0, 0, () => `<div class="vm-p lim"><h5>${VT.i('ban')}<span>${esc(name || 'Сейчас нельзя')}</span></h5>${L.slice(0, 4).map(t => `<p>${esc(t)}</p>`).join('')}<div class="vrow"><button class="vb sm" data-a="no">Отмена</button><button class="vb sm pri" data-a="yes" data-auto>${esc(ok)}</button></div></div>`, { yes() { v = true; }, no() { } }, { w: 262, cls: 'aim-m', box: { l: R.left + Math.min(...X) - d, r: R.left + Math.max(...X) + d, t: R.top + Math.min(...Y) - d, b: R.top + Math.max(...Y) + d }, free: { l: R.left + f.l, r: R.left + S.W - f.r, t: R.top + f.t, b: R.top + S.H - f.b }, close: () => r(v) });
});
// из-за чего скорость ноль
VT.stuck = t => ['Схвачен', 'Опутан', 'Парализован', 'Окаменел', 'Без сознания'].find(c => (t.cond || []).includes(c)) || '';
VT.notTurn = gm => ['order', gm ? `Сейчас ходит ${VT.turn.cur()?.name || 'другой'}` : 'Сейчас не ваш ход'];
// что мешает пройти по pts
VT.moveLimits = (s, t, pts, by) => {
  const T = VT.turn, gm = VT.isGm(by), cb = T.counts(t), L = [], no = VT.stuck(t); if (cb && !T.on(t)) L.push(VT.notTurn(gm)); if (no && (cb || !gm)) { L.push(['speed', `${no}: двигаться нельзя`]); return L; } if (!cb) return L;
  const ft = VT.paced(new VT.Grid(s.grid), t, pts, VT.terrOf(s)).ft, left = Math.max(0, VT.budget(t) - VT.walked(t)); if (ft > left + .01) L.push(['speed', left < .5 ? 'Движение на этот ход кончилось' : `Не хватает движения: путь ${VT.fmtFt(ft)} фт, осталось ${VT.fmtFt(left)}`]); return L;
};
// пройти по карте; шаг клавишей в тот же ход второй раз не переспрашивает
VT.walk = async (list, { key } = {}) => {
  const s = VT.s, L = []; list = list.filter(m => s?.tokens[m.id]); if (!list.length) return false;
  for (const m of list) { const t = s.tokens[m.id], pts = m.path?.length > 1 ? m.path : [[t.x, t.y], [m.x, m.y]], Q = VT.moveLimits(s, t, pts, VT.me); if (!VT.host) for (const h of VT.traps.cross(s, t, pts)) Q.push(['trap', `На пути «${h.T.n}»`]); for (const q of Q) L.push(list.length > 1 ? [q[0], `${t.name}: ${q[1]}`] : q); }
  const memo = list.map(m => m.id).join() + VT.fight.now(), m = list[0], t = s.tokens[m.id]; if (L.length && !(key && VT.walk.ok === memo)) { if (!await VT.may(L, { name: list.length > 1 ? 'Фишки' : t.name, at: { x: m.x, y: m.y, n: t.n }, from: { x: t.x, y: t.y }, ok: 'Всё равно идти' })) return false; VT.walk.ok = memo; }
  VT.act('move', { list, key, ...(L.length ? { sure: 1 } : {}) }); return true;
};
VT.tell = (by, text) => { if (VT.isGm(by)) toast(text); else VT.net?.to(by, { k: 'say', text }); };
VT.no = (by, text) => { if (VT.isGm(by)) toast(text); else VT.net?.to(by, { k: 'no', text }); return false; };
// обзор любой сцены: игроки могут быть не там, куда смотрит ведущий
VT._sc = new Map();
VT.sightOf = s => { if (s.id === VT.sid && VT.stage.sight && !VT.stage.dSight) return VT.stage.sight; const k = Object.values(s.walls).map(w => [w.x1, w.y1, w.x2, w.y2, w.k, w.st].join()).join(';'); let c = VT._sc.get(s.id); if (!c || c.k !== k) VT._sc.set(s.id, c = { k, S: new VT.Sight(Object.values(s.walls), [0, 0, s.w, s.h]) }); return c.S; };

// дотянется ли фишка до двери: близко и не через соседнюю стену
VT.nearDoor = (s, w, t) => {
  const g = s.grid.size, mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, nx = -(w.y2 - w.y1) / l, ny = (w.x2 - w.x1) / l, side = (t.x - mx) * nx + (t.y - my) * ny, k = Math.sign(side) * Math.min(8, Math.abs(side));
  return Math.hypot(t.x - mx, t.y - my) <= VT.cfg('doorDist') / s.grid.dist * g + g * .75 + t.n * g / 2 && !VT.stage.isDead(t) && (Math.abs(side) < 2 || !VT.sightOf(s).wall(t.x, t.y, mx + nx * k, my + ny * k));
};
VT.inDoor = (s, w) => Object.values(s.tokens).some(t => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, k = clamp(((t.x - w.x1) * dx + (t.y - w.y1) * dy) / (dx * dx + dy * dy || 1), 0, 1); return !t.hid && Math.hypot(t.x - w.x1 - dx * k, t.y - w.y1 - dy * k) < t.n * s.grid.size * .4; });

VT.acts = {
  /* ---------- ход ---------- */
  move({ sid, list, key, sure }, by) {
    const w = VT.w, s = w.scenes[sid], gm = VT.isGm(by), c = w.cfg; if (!s) return; if (!gm && c.pause) return VT.no(by, 'Пауза: ведущий остановил игру'); const out = [], path = {}, names = [], G = new VT.Grid(s.grid), A = VT.traps, met = [], over = [];
    for (const m of list || []) {
      const t = s.tokens[m.id]; if (!t || !VT.owns(t, by) || !isFinite(m.x) || !isFinite(m.y)) continue; if (!gm && (t.lock || !c.ownMove)) { VT.no(by, 'Фишку закрепил ведущий'); continue; }
      if (!gm && A.busy.get(t.id) > Date.now()) continue; let pts = [[t.x, t.y], ...(m.path || []).slice(1, 200).map(q => [+q[0], +q[1]])], x = m.x, y = m.y; if (pts.length < 2) pts.push([x, y]); pts[pts.length - 1] = [x, y]; const H = A.cross(s, t, pts); if (!gm && H.length) { pts = A.cut(H, pts, t); [x, y] = pts.at(-1); } const cb = VT.turn.counts(t), ft = cb ? VT.paced(G, t, pts, VT.terrOf(s)).ft : 0;
      if (!gm) {
        const L = VT.moveLimits(s, t, pts, by), no = VT.denied(L, { sure }, by); if (no) { VT.no(by, no); continue; } over.push(...VT.limits(L, by).map(q => `${t.name}: ${q[1][0].toLowerCase() + q[1].slice(1)}`));
        if (c.walls) { const S = VT.sightOf(s); if (pts.some((q, i) => i && S.wall(pts[i - 1][0], pts[i - 1][1], q[0], q[1]))) { VT.no(by, 'Путь перекрыт'); continue; } }
      }
      out.push([VT.sp(sid, 'tokens', t.id, 'x'), clamp(x, 0, s.w)], [VT.sp(sid, 'tokens', t.id, 'y'), clamp(y, 0, s.h)]); met.push({ id: t.id, H }); if (cb) out.push([VT.sp(sid, 'tokens', t.id, 'mv'), Math.round(((t.mv || 0) + ft) * 10) / 10]); path[t.id] = pts; names.push(t.name);
      // луч светит туда, куда идут
      if (t.lum?.w && t.lum.on !== false) { const n = pts.length - 1, dx = pts[n][0] - pts[n - 1][0], dy = pts[n][1] - pts[n - 1][1]; if (dx || dy) out.push([VT.sp(sid, 'tokens', t.id, 'lum'), { ...t.lum, r: Math.round(Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360 }]); }
    }
    if (out.length) VT.patch(out, { undo: 'ход: ' + names.slice(0, 3).join(', '), grp: key ? 'step' + names.join() : undefined, path, by }); for (const [id, pts] of Object.entries(path)) VT.fight.slip(sid, id, pts); if (over.length && out.length) toast(over[0]);
    // ловушки: сработают, когда фишка дойдёт; мимо скрытых герой может пройти и заметить
    if (!met.length || !A.all(s).length) return; const ms = sid === VT.sid && VT.motion ? Math.max(0, ...met.map(q => VT.stage.rt.get(q.id)?.path?.dur || 0)) * 1000 : 0; A.stepped(sid, met, by, ms); for (const q of met) if (q.H.saw) VT.tell(by, 'Впереди что-то не так'); if (!met.some(q => q.H.length)) setTimeout(() => A.notice(sid, met.map(q => q.id)), ms);
  },

  // телепорт: без пути, стен и скорости; игроку — только если разрешил ведущий и туда видно
  hop({ sid, id, x, y, w, v, m, own, sure }, by) {
    const s = VT.w.scenes[sid], t = s?.tokens[id], gm = VT.isGm(by), c = VT.w.cfg, A = VT.traps; if (!t || !VT.owns(t, by) || !isFinite(x) || !isFinite(y)) return; x = clamp(+x, 0, s.w); y = clamp(+y, 0, s.h);
    if (!gm) { if (!c.plHop) return VT.no(by, 'Телепортирует фишки ведущий'); if (c.pause) return VT.no(by, 'Пауза: ведущий остановил игру'); if (t.lock || !c.ownMove) return VT.no(by, 'Фишку закрепил ведущий'); if (A.busy.get(id) > Date.now()) return; if (VT.sightOf(s).wall(t.x, t.y, x, y)) return VT.no(by, 'Туда не видно'); const no = VT.turn.counts(t) && !VT.turn.on(t) && VT.denied([VT.notTurn()], { sure }, by); if (no) return VT.no(by, no); }
    const from = [t.x, t.y], [[, X, Y]] = A.land(s, { x, y }, [id]), G = VT.fight.grid(s), H = A.cross(s, t, [from, [X, Y]]).filter(h => h.T.k !== 'port' && A.hit(G, h.r, X, Y, t.n || 1)), ms = VT.motion ? 950 : 0;
    VT.vfx.hop(sid, [{ id, a: from, b: [X, Y] }], { w: clamp(+w || 1, .5, 4), v: clamp(+v || 1, .4, 2.5), m, own: own && gm }); VT.patch([[VT.sp(sid, 'tokens', id, 'x'), X], [VT.sp(sid, 'tokens', id, 'y'), Y]], { undo: 'телепорт: ' + t.name, jump: 1, by }); if (!A.all(s).length) return; if (H.length) A.stepped(sid, [{ id, H }], by, ms); else setTimeout(() => A.notice(sid, [id]), ms);
  },

  /* ---------- двери ---------- */
  door({ sid, id, st }, by) {
    const s = VT.w.scenes[sid], w = s?.walls[id], gm = VT.isGm(by); if (!w || !VT.isDoor(w)) return;
    if (!gm) {
      const c = VT.cfg('doors'); if (c === 'gm') return VT.no(by, 'Двери открывает ведущий'); if (w.k === 'secret' && w.st !== 1) return; if (VT.w.cfg.pause) return VT.no(by, 'Пауза: ведущий остановил игру'); st = undefined;
      if (c === 'near' && !Object.values(s.tokens).some(t => VT.owns(t, by) && VT.nearDoor(s, w, t))) return VT.no(by, 'Подойдите к двери ближе'); if (w.st === 1 && VT.inDoor(s, w)) return VT.no(by, 'В проёме кто-то стоит');
    }
    const to = st ?? (w.st === 1 ? 0 : w.st === 2 ? 2 : 1); if (to === 2 && w.st === 2) { VT.emit('locked', w); VT.net?.eph({ k: 'locked', id }); return VT.no(by, gm ? 'Заперто. Правый щелчок — отпереть' : 'Дверь заперта'); }
    VT.patch([[VT.sp(sid, 'walls', id, 'st'), to]], { undo: ['дверь закрыта', 'дверь открыта', 'дверь заперта'][to] });
  },

  /* ---------- свойства фишек ---------- */
  // что игроку можно менять у своей фишки
  TOK: ['rot', 'cond', 'el', 'lumOn', 'lumK', 'lumR', 'hp'],
  tok({ sid, list, undo, grp }, by) {
    const s = VT.w.scenes[sid], gm = VT.isGm(by), out = [], sync = new Set(), x = new VT.Tx(sid); if (!s) return;
    for (const { id, ...f } of list || []) {
      const t = s.tokens[id]; if (!t || !VT.owns(t, by)) continue; const a = VT.w.actors[t.actor], pc = a?.kind === 'pc' && a.char;
      for (let [k, v] of Object.entries(f)) {
        if (!gm && !this.TOK.includes(k)) continue;
        // свет в руках: зажечь и погасить, сменить, повернуть луч
        if (k === 'lumOn' || k === 'lumK' || k === 'lumR') { if (!gm && !VT.cfg('ownLum')) { VT.no(by, 'Свет зажигает ведущий'); continue; } v = k === 'lumOn' ? VT.sky.lamp(t, v) : k === 'lumK' ? VT.sky.lamp(t, true, v) : { ...(t.lum || VT.LUM.torch), r: ((Math.round(+v) || 0) % 360 + 360) % 360 }; k = 'lum'; }
        // герой: хиты и состояния живут в его листе
        if (pc && k === 'hp') { out.push([`actors/${a.id}/char/hp`, { ...a.char.hp, cur: v.cur, temp: v.tmp || 0 }]); sync.add(a.id); continue; }
        if (k === 'cond') { VT.fxs.conds(x, id, v || []); if (pc) sync.add(a.id); continue; }
        out.push([VT.sp(sid, 'tokens', id, k), v]);
      }
    }
    out.push(...x.list()); if (!out.length) return; VT.patch(out, { undo: undo || 'правка фишки', grp }); for (const id of sync) VT.syncActor(id);
  },
  /* урон и лечение: d < 0 — урон, сначала уходят временные хиты */
  hp({ sid, list, undo }, by) {
    const s = VT.w.scenes[sid]; if (!s) return; const x = new VT.Tx(sid), C = [], fl = [];
    for (let { id, d, tmp, set } of list || []) {
      const t = s.tokens[id]; if (!t?.hp || !VT.owns(t, by)) continue; const h = x.hp(id); if (!h) continue; if (tmp != null) x.hp(id, { tmp: Math.max(0, +tmp || 0) });
      // поставили число: временные хиты не тратятся, концентрация не проверяется
      if (set != null) { const n = clamp(Math.round(+set) || 0, 0, h.max || 1e5); if (n === h.cur) continue; x.hp(id, { cur: n }); if (!n) VT.fight.struck(x, id, h.cur, C); else if (h.cur <= 0) VT.fight.wake(x, id); if (!x.char(id)) fl.push([id, n - h.cur]); continue; }
      if (d < 0) { const q = VT.rules.hurt(h, -d); x.hp(id, { cur: q.cur, tmp: q.tmp }); VT.fight.struck(x, id, -d, C); } else if (d > 0) { x.hp(id, { cur: Math.min(h.max, h.cur + d) }); if (h.cur <= 0) VT.fight.wake(x, id); } if (d && !x.char(id)) fl.push([id, d]);
    }
    if (!x.done(undo || 'хиты', { by })) return; for (const q of fl) VT.fx(sid, ...q); for (const q of C) VT.fight.conc(sid, ...q);
  },
};
// число над фишкой у всех, кто её видит
VT.fx = (sid, id, d) => { if (!d) return; if (sid === VT.sid) VT.stage.float(id, d < 0 ? '−' + -d : '+' + d, d < 0 ? '#ff6a5c' : '#6ee7a0'); VT.net?.fx?.(sid, id, d); };
VT.LUM = { candle: { b: 5, d: 10, c: '#ffb46b', a: .5, an: 'candle', on: true }, torch: { b: 20, d: 40, c: '#ff9a4a', a: .5, an: 'torch', on: true }, lantern: { b: 30, d: 60, c: '#ffd9a0', a: .35, an: 'candle', on: true }, beam: { b: 60, d: 120, c: '#ffe2b0', a: .35, an: '', w: 55, r: 90, on: true }, spell: { b: 20, d: 40, c: '#e8f0ff', a: .3, an: '', on: true } };

/* ---------- пинг ---------- */
VT.color = pid => VT.w?.users?.[pid]?.color || (pid === VT.gmId() ? '#f2c14e' : '#7fd6ff');
VT.gmId = () => VT.host ? VT.me : VT.net?.gm || '';
VT.ping = (p, focus) => { if (!VT.host && !VT.cfg('pings')) return; const o = { x: Math.round(p.x), y: Math.round(p.y), focus: !!focus && VT.host, color: VT.color(VT.me), name: VT.host ? '' : VT.myName() }; VT.stage.ping({ ...o, focus: false }); VT.emit('pinged'); VT.net?.eph({ k: 'ping', ...o, sid: VT.sid }); };
VT.myName = () => VT.w?.users?.[VT.me]?.name || Room.cfg.name || 'Игрок';

/* ---------- действия с выбранными фишками ---------- */
VT.sels = () => [...VT.stage.sel].map(id => VT.s?.tokens[id]).filter(Boolean);
VT.delSel = async () => { const L = VT.sels(); if (!L.length) return; const pc = L.filter(t => VT.w.actors[t.actor]?.kind === 'pc'); if (pc.length && !await VT.ui.ask('Убрать фишку героя с карты?', `${esc(pc.map(t => t.name).join(', '))}: лист героя останется за столом, исчезнет только фишка.`, { ok: 'Убрать' })) return; const x = new VT.Tx(VT.sid); VT.fxs.orphan(x, L.map(t => t.id)); VT.patch([...x.list(), ...L.map(t => [VT.P('tokens', t.id), undefined])], { undo: 'удаление: ' + L.map(t => t.name).slice(0, 3).join(', ') }); VT.select([]); };
VT.flagSel = k => { const L = VT.sels(); if (!L.length) return; const on = !L.every(t => t[k]); VT.patch(L.map(t => [VT.P('tokens', t.id, k), on]), { undo: k === 'hid' ? (on ? 'скрыты' : 'показаны') : on ? 'закреплены' : 'откреплены' }); };
VT.addToks = (L, undo) => { const max = Math.max(0, ...VT.stage.tokens().map(t => t.z || 0)); VT.patch(L.map(t => { t.z = max + 1; return [VT.P('tokens', t.id), t]; }), { undo }); VT.select(L.map(t => t.id)); };
// имя с номером: Гоблин, Гоблин 2, Гоблин 3
VT.numName = (n, extra = []) => { const base = n.replace(/ \d+$/, ''), used = new Set([...VT.stage.tokens().map(t => t.name), ...extra]); if (!used.has(base)) return base; let i = 2; while (used.has(base + ' ' + i)) i++; return base + ' ' + i; };
VT.dupToks = (L, dx, dy) => { const names = []; return L.map(t => { const n = VT.clone(t); n.id = uid(); n.x += dx; n.y += dy; if (VT.w.actors[t.actor]?.kind !== 'pc') { n.name = VT.numName(t.name, names); names.push(n.name); } return n; }); };
VT.dupSel = () => { const L = VT.sels(); if (L.length) VT.addToks(VT.dupToks(L, VT.s.grid.size, 0), 'копия фишек'); };
VT.copySel = () => { const L = VT.sels(); if (!L.length) return; VT.clip = VT.clone(L); toast(`Скопировано: ${L.length} ${VT.plural(L.length, 'фишка', 'фишки', 'фишек')}`); };
VT.pasteSel = () => { if (!VT.clip?.length) return; const p = VT.tools.mv || { x: VT.stage.cam.x, y: VT.stage.cam.y }, g = VT.grid(), a = VT.clip[0], to = g.snap(p.x, p.y, a.n); VT.addToks(VT.dupToks(VT.clip, to[0] - a.x, to[1] - a.y), 'вставка фишек'); };
VT.cycleView = () => { const S = VT.stage, L = ['gm', 'party', ...(VT.sels().length ? ['token'] : [])], n = L[(L.indexOf(S.viewAs) + 1) % L.length]; VT.setView(n); };
VT.setView = v => { const S = VT.stage; if (v === 'token' && !VT.sels().length) { toast('Сначала выберите фишку, чьими глазами смотреть'); v = 'gm'; } S.viewAs = v; S.dVis = true; S.kick(); VT.draw('tools', 'note'); };
