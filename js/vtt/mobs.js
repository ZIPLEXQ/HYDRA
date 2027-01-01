/* Мобы на столе: запись бестиария → фишка, статблок в правой панели, броски из него.
   Запись моба лежит в мире (actors[id].m), одна на все его фишки, поэтому сцена работает и там, где такого моба в бестиарии нет.
   Игрокам запись не уходит: они видят только фишку. */
'use strict';
VT.mob = {
  SZ: { T: .5, S: 1, M: 1, L: 2, H: 3, G: 4 }, _m: new Map(),
  load() { return libMon.load().then(r => { this.hook(); return r; }); },
  // без служебных полей и текстов: тексты собираются из чисел заново
  bare(m) { const c = e => { const { desc, ...r } = e; return r; }, { img, art, mine, at, touched, crop, ...o } = m; return JSON.parse(JSON.stringify({ ...o, traits: (m.traits || []).map(c), actions: (m.actions || []).map(c) })); },
  // запись моба этой фишки, готовая к показу
  of(t) { const a = t?.m ? t : VT.actorOf(t); if (!a?.m || libMon.stub) return null; const c = this._m.get(a.id); if (c?.src === a.m && c.img === a.img) return c.m; const m = libMon.fix(structuredClone(a.m)); if (/^my-/.test(m.id || '')) m.mine = true; if (/^a:/.test(a.img || '')) { m.img = VT.assets.peek(a.img); if (!m.img) VT.assets.url(a.img).then(u => { if (u) { this._m.delete(a.id); VT.draw('side'); } }); } this._m.set(a.id, { src: a.m, img: a.img, m }); return m; },
  async img(m) { const p = libMon.picOf(m); if (p) try { const b = typeof p === 'string' ? await (await fetch(p)).blob() : p; return (await VT.assets.add(b, { max: 768, kind: 'token', name: m.name })).ref; } catch (e) { console.error(e); } return `i:m.${m.token?.icon || 'character'}:${/^#[0-9a-f]{6}$/i.test(m.token?.color || '') ? m.token.color : '#66788a'}`; },
  side: m => m.type === 'Гуманоид' && libMon.crv(m.cr) <= .125 && !/зл/.test(m.align || '') && !/бандит|разбойник|культист|пират|головорез|убийца|налётчик|мародёр|дикар/i.test(m.name) ? 'neutral' : 'foe',
  sub: m => `${m.type}, опасность ${m.cr}`,
  size(m) { return this.SZ[m.size?.at(-1)] || 1; },
  hp(m) { const n = VT.cfg('mobHp') === 'roll' && m.hp.dice ? Math.max(1, rollDice(m.hp.dice).total) : m.hp.avg; return { cur: n, max: n, tmp: 0 }; },
  // поля фишки, которые берутся из записи
  fields(m) { const s = m.speed || {}, v = m.senses || {}; return { n: this.size(m), ac: m.ac, spd: s.walk || Math.max(0, s.fly || 0, s.swim || 0, s.climb || 0, s.burrow || 0), vis: { on: false, dark: v.dark || 0, blind: v.blind || 0, tremor: v.tremor || 0, true: v.true || 0 }, mob: m.id }; },
  // запись в мире: такая же уже есть — берём её
  async actor(m) {
    const d = this.bare(m), s = JSON.stringify(d), img = await this.img(m), was = Object.values(VT.w.actors).find(a => a.kind === 'npc' && a.lib === m.id && a.img === img && JSON.stringify(a.m) === s); if (was) return was;
    const id = uid(); VT.patch([['actors/' + id, { id, kind: 'npc', lib: m.id, name: m.name, img, side: this.side(m), sub: this.sub(m), m: d }]]); return VT.w.actors[id];
  },
  // поставить n штук: первая точно под курсором, остальные рядом на свободных местах
  async put(m, p, n = 1) {
    if (!VT.s || !VT.host) return; const a = await this.actor(m), f = this.fields(m), names = [], L = VT.spots(p, f.n, n).map(([x, y]) => { const name = VT.numName(m.name, names); names.push(name); return VT.newToken({ ...f, actor: a.id, name, img: a.img, side: a.side, hp: this.hp(m), x, y }); });
    VT.addToks(L, 'на карту: ' + m.name + (n > 1 ? ' ×' + n : '')); return L;
  },
  // фишка-картинка получает статблок
  async bind(id, m) { const t = VT.s?.tokens[id]; if (!t) return; const a = await this.actor(m), pic = /^[ua]:|^data:/.test(t.img || ''); VT.act('tok', { list: [{ id, ...this.fields(m), actor: a.id, hp: this.hp(m), ...(pic ? {} : { img: a.img }), ...(!t.name || t.name === 'Фишка' ? { name: VT.numName(m.name) } : {}) }], undo: 'статблок: ' + m.name }); VT.side.open('unit'); },
  // правка статблока у фишки: меняется запись мира и числа на фишках, библиотека остаётся как была
  async edit(id) {
    const t = VT.s?.tokens[id], a = VT.actorOf(t); if (!a?.m) return; await this.load(); let n = 0; for (const s of Object.values(VT.w.scenes)) for (const x of Object.values(s.tokens)) if (x.actor === a.id) n++;
    // картинка фишки лежит на столе, полная картинка и её кадр — в «Моих мобах»
    const m = { ...this.of(t) }, lib = m.id && libMon.mine.get(m.id), img = /^a:/.test(a.img || '') ? (await VT.assets.rec(a.img.slice(2)))?.blob || null : null; if (lib?.art) { m.art = lib.art; m.crop = lib.crop; }
    return MobEdit.open(m, { count: n, img, save: (r, { only } = {}) => this.change(id, a.id, r, only, img) });
  },
  async make() { await this.load(); const m = await MobEdit.open(null); if (m) VT.bookCard('mob', m.id); },
  // раненый остаётся раненым, а то, что ведущий поменял на фишке руками, не трогается
  async change(id, aid, r, only, pic) {
    const W = VT.w, a = W?.actors[aid]; if (!a?.m) throw new Error('фишки уже нет'); const o = a.m, f = this.fields(r), was = this.fields(o), dh = r.hp.avg - o.hp.avg, img = r.img && r.img === pic ? a.img : await this.img(r), nid = only ? uid() : aid, L = [['actors/' + nid, { ...a, id: nid, lib: r.id || a.lib, name: r.name, img, sub: this.sub(r), m: this.bare({ ...r, id: r.id || o.id }) }]];
    for (const s of Object.values(W.scenes)) for (const t of Object.values(s.tokens)) if (t.actor === aid && (!only || t.id === id)) {
      const P = (k, v) => L.push([VT.sp(s.id, 'tokens', t.id, k), v]); if (only) P('actor', nid); for (const k of ['n', 'ac', 'spd']) if (f[k] !== was[k] && (t[k] === was[k] || t[k] == null)) P(k, f[k]); const v = { ...t.vis }; for (const k of ['dark', 'blind', 'tremor', 'true']) if ((v[k] || 0) === was.vis[k]) v[k] = f.vis[k]; if (JSON.stringify(v) !== JSON.stringify(t.vis)) P('vis', v);
      if (dh && t.hp) { const max = Math.max(1, t.hp.max + dh); P('hp', { ...t.hp, max, cur: t.hp.cur <= 0 ? t.hp.cur : clamp(t.hp.cur + dh, 1, max) }); } if (r.name !== o.name && t.name?.startsWith(o.name)) P('name', r.name + t.name.slice(o.name.length)); if (t.img === a.img && img !== a.img) P('img', img);
    }
    VT.patch(L, { undo: 'статблок: ' + r.name }); return r;
  },
  // карточка Grimoire или набор, брошенные на карту: моб ложится в «Мои мобы» и сразу встаёт на стол
  async file(F, p) {
    try {
      await this.load(); const r = await MobEdit.read(F); if (!r) return; if (r.mobs.length !== 1) return MobEdit.import(F); const x = r.mobs[0], st = MobEdit.stateOf(x), m = /new|upd/.test(st) ? await MobEdit.keep(x) : libMon.get(x.m.id); await this.put(m, p); toast(st === 'mod' ? `${m.name}: на карте ваш вариант, вы его меняли` : `${m.name} на карте и в «Моих мобах»`);
    } catch (e) { console.error(e); toast('Этот файл не открылся'); }
  },
  alias: t => t.anon || (t.side === 'foe' && !VT.cfg('nameFoe')) ? 'Противник' : t.name || 'Без имени',

  /* ---------- броски из статблока ---------- */
  roll(x) {
    const box = x.el.closest('[data-tok]'), t = box && VT.s?.tokens[box.dataset.tok], m = t ? this.of(t) : x.mob, at = x.el.closest('[data-e]')?.dataset.e, e = x.entry || (m && at ? (at[0] === 't' ? m.traits : m.actions)[+at.slice(1)] : null), K = CHK_EV || {}, d20 = !/^(dice|hp)$/.test(x.kind), adv = d20 ? K.shiftKey ? 'adv' : K.ctrlKey || K.altKey ? 'dis' : '' : '', p = VT.dice.parse(x.expr); if (!p) return false;
    if (x.kind === 'hp') { const n = Math.max(1, rollDice(x.expr).total); if (t) { VT.act('tok', { list: [{ id: t.id, hp: { cur: n, max: n, tmp: 0 } }], undo: 'хиты моба' }); toast(`${t.name}: хиты ${n}`); } else toast(`${m?.name || ''}: хиты ${n}`); return true; }
    if (x.kind === 'hit' && t && at && VT.aim.start(t, 'mob:' + at, { adv })) return true;
    const D = [...(e?.dmg || []), ...(e?.dmgExtra || []), ...(e?.save?.dmg || [])].find(d => d.dice === x.expr), cap = s => s ? s[0].toUpperCase() + s.slice(1) : '', C = VT.chat;
    this.throw(t || { name: m?.name }, [e?.name, x.kind === 'hit' ? 'попадание' : D ? 'урон' : ''].filter(Boolean).join(': ') || cap(x.el.dataset.l || 'бросок'), p, { adv, note: D?.type, col: DMG[D?.type]?.col }); return true;
  },
  // бросок от лица фишки
  throw(t, label, p, { adv = '', note = '', col = '' } = {}) {
    const r = VT.dice.roll(p, adv), D = r.dice.filter(d => d.f === 20), a = adv && VT.dice.one(p) ? `${adv === 'adv' ? 'преимущество' : 'помеха'}: ${D[0].r} и ${D[1].r}` : ''; VT.chat.from = { name: this.alias(t), img: t.id ? VT.imgOf(t) : '' };
    try { Anim.dice(label, r.dice.map(d => d.x ? { ...d, col: '#55525c' } : col ? { ...d, col } : d), r.mod, r.total, [note, a].filter(Boolean).join(', ')); } finally { VT.chat.from = null; } return r;
  },
};
// свободные места вокруг точки: рядом, без стены между ними и не на чужой фишке
VT.spots = (p, n = 1, count = 1) => {
  const g = VT.grid(), S = VT.stage, step = g.s * Math.max(1, n), busy = S.tokens().map(t => [t.x, t.y, t.n]), out = [], seen = new Set(), at = (x, y) => g.snap(clamp(x, 0, VT.s.w), clamp(y, 0, VT.s.h), n), free = (x, y, L) => !L.some(b => Math.hypot(b[0] - x, b[1] - y) < (b[2] + n) * g.s * .5 * .88); if (S.dSight) S.buildSight();
  const f = at(p.x, p.y); out.push(f); if (count < 2) return out; const R = Math.ceil(Math.sqrt(count)) + 4, C = []; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i || j) C.push([i * step, j * step, Math.hypot(i, j)]); C.sort((a, b) => a[2] - b[2]);
  for (const strict of [true, false]) for (const [dx, dy] of C) { if (out.length >= count) return out; const q = at(f[0] + dx, f[1] + dy), k = q.map(Math.round).join(); if (seen.has(k)) continue; if (!free(q[0], q[1], [...out.map(o => [o[0], o[1], n]), ...(strict ? busy : [])]) || (strict && S.sight.wall(f[0], f[1], q[0], q[1]))) continue; seen.add(k); out.push(q); } return out;
};
VT.sub('patch', ({ paths }) => { if (paths.some(p => p.startsWith('actors/'))) for (const id of VT.mob._m.keys()) if (!VT.w?.actors[id]) VT.mob._m.delete(id); });

/* ---------- панель «Лист»: статблок выбранной фишки ---------- */
VT.panels.unit = {
  n: 'Лист фишки', i: 'sheet', o: 1, gm: true, full: true, bare: true, give() { const a = VT.w?.actors[VT.peek] || VT.actorOf(VT.selTok()); return a?.char ? a.id : ''; },
  draw() {
    const peek = VT.w.actors[VT.peek]?.char && VT.w.actors[VT.peek], t = peek ? { id: '', actor: peek.id, side: 'pc', name: peek.name } : VT.selTok(), a = peek || VT.actorOf(t), n = peek ? 1 : VT.stage.sel.size; if (!t) return `<header class="vs-h"><h3>Лист фишки</h3></header><div class="vs-b">${VT.ui.empty('sheet', 'Выберите фишку на карте: здесь появится её статблок или короткий лист героя.')}</div>`;
    const top = `<header class="un-h"><button class="cd-av" ${a?.char ? `data-a="heOpen" data-v="${a.id}" data-tip="Открыть весь лист"` : `data-a="unImg" data-v="${t.id}" data-tip="Сменить картинку"`} style="--c:${VT.stage.ringOf(t)}">${VT.assets.tag(VT.imgOf(t))}</button><div><h3>${esc(t.name || 'Без имени')}</h3><small>${n > 1 ? `и ещё ${n - 1}` : esc(a?.sub || VT.SIDES[t.side]?.[0] || '')}</small></div>${a?.m ? `<button class="vi" data-a="unEdit" data-v="${t.id}" aria-label="Изменить статблок" data-tip="Изменить статблок">${VT.i('pen')}</button>` : ''}${t.id ? `<button class="vi" data-a="unMenu" data-v="${t.id}" data-menu aria-label="Действия с фишкой" data-tip="Действия">${VT.i('dots')}</button>` : ''}</header>${t.id ? VT.hpRow(t) : ''}${t.cond?.length ? `<div class="he-cn">${t.cond.map(c => `<span style="--c:${VT.CI[c]?.[1] || '#e8b36a'}">${VT.i(VT.CI[c]?.[0] || 'star')}${esc(c)}</span>`).join('')}</div>` : ''}`;
    if (a?.char) return `${top}<div class="vs-b un-b un-pc" data-sc="un${a.id}">${VT.pc.card(t, a)}</div><div class="vs-f"><button class="vb" data-a="heOpen" data-v="${a.id}">${VT.i('sheet')}Открыть весь лист</button></div>`;
    if (!a?.m) return `${top}<div class="vs-b">${VT.ui.empty('skull', 'У этой фишки нет статблока.', `<button class="vb" data-a="unBind" data-v="${t.id}">${VT.i('search')}Выбрать из бестиария</button>`)}</div>`;
    if (libMon.stub) { VT.mob.load().then(() => VT.draw('side')).catch(() => toast('Бестиарий не загрузился. Проверьте интернет')); return `${top}<div class="vs-b">${VT.ui.empty('tome', 'Открываю статблок…')}</div>`; }
    VT.mob.hook(); const m = VT.mob.of(t); return `${top}<div class="vs-b un-b" data-sc="un${t.id}" data-tok="${t.id}">${libMon.card(m)}</div>`;
  },
};
/* короткая сводка героя в том же виде, что статблок моба: бой и числа сразу, весь лист отдельной кнопкой */
VT.pc = {
  _c: new WeakMap(),
  calc(a) { const k = a.char, was = this._c.get(k); if (was) return was; const c = VT.clone(k), v = { c, R: calc(c) }; this._c.set(k, v); return v; },
  // навыки, защита, чувства, языки. Общее для ведущего и для панели самого игрока
  facts(c, R, t, my) {
    this.css ||= libNeed('css/bestiary.css');
    const row = (n, L, sep = ', ') => { const s = [].concat(L || []).filter(Boolean); return s.length ? `<div><dt>${n}</dt><dd>${esc(s.join(sep))}</dd></div>` : ''; }, o = { res: [], imm: [], vul: [], cimm: [] }, add = d => { for (const k in o) if (Array.isArray(d?.[k])) o[k].push(...d[k]); }, uniq = L => [...new Set(L)], ft = n => `${VT.fmtFt(n)} фт`, vis = t?.vis || {};
    add(defOf(c)); add(R.def); for (const f of t?.fx || []) add(f);
    const sk = SKILLS.filter(s => c.skills[s.k]).map(s => `${s.n} ${sg(rollVal(R, 'sk_' + s.k))}`), hd = num(R.lvl || c.level) || 1;
    return `<dl class="mc-dl">${my ? '' : row('Мастерство', sg(num(R.val.pb) || 2)) + row('Навыки', sk)}${row('Уязвимости', uniq(o.vul))}${row('Сопротивления', uniq(o.res))}${row('Иммунитеты', uniq([...o.imm, ...o.cimm.map(s => s.toLowerCase())]))}${row('Чувства', [vis.dark && 'тёмное зрение ' + ft(vis.dark), vis.blind && 'слепое зрение ' + ft(vis.blind), vis.tremor && 'чувство вибрации ' + ft(vis.tremor), vis.true && 'истинное зрение ' + ft(vis.true), !my && 'пассивная Внимательность ' + rollVal(R, 'pp')])}${row('Языки', c.profs.languages)}${row('Доспехи', c.profs.armor)}${row('Оружие', c.profs.weapons)}${row('Инструменты', c.profs.tools)}${row('Кости хитов', `${Math.max(0, hd - (num(c.hd.used) || 0))} из ${hd}, к${c.hd.die}`)}${c.exhaustion ? row('Истощение', String(c.exhaustion)) : ''}${c.conc?.name ? row('Держит', c.conc.name) : ''}</dl>`;
  },
  card(t, a) {
    const { c, R } = this.calc(a), v = R.val, d = a.d || {}, h = d.hp, roll = (k, n, x, cls = '') => `<button class="mc-rl${cls}" data-a="unRoll" data-v="${a.id}" data-k="${k}" data-n="${esc(n)}" data-tip="${esc(n)}">${x}</button>`, row = (id, n, sub, right, text) => { const on = text && OPEN.has('un' + id); return `<div class="he-r${on ? ' op' : ''}"><button class="he-n" data-a="unRow" data-v="${id}"${text ? '' : ' disabled'}><b>${esc(n || 'Без названия')}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${right}</div>${on ? `<div class="he-t">${esc(text)}</div>` : ''}`; }, sec = (n, x) => x ? `<section><h4>${n}</h4>${x}</section>` : '';
    const at = c.attacks.filter(q => q.active !== false && q.name?.trim()).map(q => row(q.id, q.name, [q.type, q.range].filter(Boolean).join(', '), `<button class="he-d" ${t.id ? `data-a="unHit" data-v="${t.id}" data-k="${q.id}" data-tip="Ударить"` : 'disabled'}>${sg(rollVal(R, 'hit_' + q.id))}</button><span class="he-d dm">${esc(v['dmg_' + q.id] || '—')}</span>`, q.notes)).join('');
    const ft = c.features.filter(q => q.name?.trim()).map(q => row(q.id, q.name, VT.hero.P.time(q.type), num(q.max) ? `<span class="he-d">${Math.max(0, num(q.max) - (num(q.used) || 0))} из ${num(q.max)}</span>` : '', q.desc)).join('');
    const S = c.spells.filter(q => q.prep !== false && q.name), lv = [...new Set(S.map(q => num(q.lvl) || 0))].sort((x, y) => x - y), sp = lv.map(l => { const z = l && c.slots[l - 1]; return `<div><dt>${l ? l + ' круг' : 'Заговоры'}${z?.max ? ` <b>${z.max - z.used}/${z.max}</b>` : ''}</dt><dd>${esc(S.filter(q => (num(q.lvl) || 0) === l).map(q => q.name).join(', '))}</dd></div>`; }).join('');
    return `<article class="mon-card"><div class="mc-n"><div><b>${esc(v.ac)}</b><span>КД</span></div>${t.id ? `<div><b>${VT.fmtFt(VT.speedOf(t))}</b><span>скорость</span></div>` : `<div><b>${h ? `${h.cur}/${h.max}` : esc(v.hpmax)}</b><span>хиты</span></div>`}<div><b>${roll('init', 'Инициатива', sg(rollVal(R, 'init')))}</b><span>инициатива</span></div><div><b>${rollVal(R, 'pp')}</b><span>вним.</span></div></div>
      <div class="mc-ab">${ABILS.map(q => `<div><i>${q.s} <b>${esc(v[q.k] ?? c.ab[q.k])}</b></i>${roll('mod_' + q.k, 'Проверка: ' + q.n, sg(rollVal(R, 'mod_' + q.k)))}${roll('save_' + q.k, 'Спасбросок: ' + q.n, sg(rollVal(R, 'save_' + q.k)), ' sv' + (c.saves[q.k] ? ' pr' : ''))}</div>`).join('')}<em>мод.</em><em class="s">спас.</em></div>
      ${this.facts(c, R, t)}${sec('Атаки', at)}${sp ? sec('Заклинания', `<p class="un-dc">Сложность <b>${v.sdc + (R.fx?.sdc || 0)}</b>, атака <b>${sg(rollVal(R, 'satk'))}</b></p><dl class="mc-dl">${sp}</dl>`) : ''}${sec('Способности', ft)}</article>`;
  },
  // щелчок по герою в списке: выбираем его фишку, а если её нет на карте, показываем сводку и так
  show(id) { const t = VT.stage.tokens().find(q => q.actor === id); VT.peek = ''; if (t) { VT.select([t.id]); VT.stage.look({ x: t.x, y: t.y }); } else { VT.select([]); VT.peek = id; } VT.side.open('unit'); VT.draw('side'); },
};
VT.mobSheet = t => { VT.peek = ''; if (!VT.stage.sel.has(t.id)) VT.select([t.id]); VT.side.open('unit'); };
Object.assign(VT.ui.A, {
  unMenu(b) { const t = VT.s?.tokens[b.dataset.v]; if (t) VT.hud(t, { e: { clientX: b.getBoundingClientRect().left - 330, clientY: b.getBoundingClientRect().bottom + 30 } }); },
  unImg(b) { const id = b.dataset.v; if (VT.actorOf(VT.s?.tokens[id])?.char) return; VT.pickImg(async f => { const a = await VT.assets.add(f, { max: 1024, kind: 'token' }); VT.act('tok', { list: [{ id, img: a.ref }], undo: 'картинка фишки' }); }); },
  unRow(b) { const k = 'un' + b.dataset.v; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); VT.draw('side'); },
  unHit(b, e) { const t = VT.s?.tokens[b.dataset.v]; if (t) VT.bar.go('atk:' + b.dataset.k, b, e, { t }); },
  unRoll(b, e = {}) { const a = VT.w.actors[b.dataset.v]; if (!a?.char) return; const { R } = VT.pc.calc(a), k = b.dataset.k, p = VT.dice.parse('к20' + sg(num(rollVal(R, k)) || 0) + (R.fxd?.[k] || []).join('')); if (p) VT.mob.throw(VT.selTok()?.actor === a.id ? VT.selTok() : { name: a.name }, b.dataset.n, p, { adv: e.shiftKey ? 'adv' : e.ctrlKey || e.altKey ? 'dis' : '' }); },
  unEdit(b) { VT.mob.edit(b.dataset.v); },
  unBind(b) { const id = b.dataset.v; VT.find.open({ tab: 'mob', pick: x => VT.mob.bind(id, x.m) }); },
});
VT.sub('sel', () => { if (VT.stage.sel.size) VT.peek = ''; });
for (const e of ['sel', 'patch']) VT.sub(e, () => { if (VT.w && VT.pref.sideOpen && VT.side.cur === 'unit') VT.draw('side'); });

/* бросок из статблока забирает стол; прибавки мобов нужны просьбе проверки и формулам */
VT.mob.hook = () => { if (libMon.stub) return; libMon.onRoll = x => VT.on && VT.w ? VT.mob.roll(x) : false; };
VT.bonus.mob = t => { const m = VT.mob.of(t); if (!m) return null; const md = k => Math.floor((m.ab[k] - 10) / 2); return k => k.startsWith('mod_') ? md(k.slice(4)) : k.startsWith('save_') ? m.save[k.slice(5)] : k.startsWith('sk_') ? m.sk[k.slice(3)] ?? md(SKILLS.find(s => s.k === k.slice(3))?.a || 'wis') : k === 'init' ? m.init : k === 'pb' ? m.pb : 0; };
