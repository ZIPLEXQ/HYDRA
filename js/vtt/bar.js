/* Панель действий внизу: всё, что может выбранная фишка, одним щелчком или цифрой 1–9.
   Герой: атаки, боевые заговоры, закреплённое, дальше «Магия», «Умения», «Действия». Моб: удары и способности из статблока.
     кнопка b = { ref: ссылка deed.js, d: её запись, n: имя, off: почему сейчас нельзя, left: сколько осталось, plain: считать нечего }
     панель o = { t: фишка, c, R — лист героя, m — статблок, x: VT.Tx, main: кнопки в ряд, more: что ушло в «Ещё» }
   Щелчок начинает прицел (aim.js), правый щелчок открывает описание. Что не влезло в ряд, само уходит в «Ещё». */
'use strict';
Object.assign(VT.I, {
  sword: '<path d="M20 4l-4.500.700L7.200 13l3.800 3.800 8.300-8.300zM5.700 11.500l6.800 6.800M8.300 15.700 4 20"/>', dagger: '<path d="M18.500 5.500l-3.800.800-5.200 5.200 3 3 5.200-5.200zM8 10l6 6M10.200 13.800 5 19"/>', spear: '<path d="M4 20 14.500 9.500M20.500 3.500l-7.500 2 5.500 5.500z"/>',
  bite: '<path d="M4 6.500c5 2 11 2 16 0M6.500 7.400l1.700 4.400 2-3.700M13.800 8.100l2 3.700 1.700-4.400M4 17.500c5-2 11-2 16 0M8 16.400l1.700-3.400 1.800 2.900M12.500 15.900l1.800-2.900 1.700 3.400"/>', claw: '<path d="M6 4c.3 6 1.500 11 4.500 16M12 3.500c0 6 .8 11 2.800 16.500M18 4c-.5 5.500-.2 10.500.9 15"/>',
  tail: '<path d="M4 19c6 1.500 12.500 0 12.500-4.500S9 11 9 7.500 13 4 16 5.500"/><path d="M16 5.500 20 4l-.8 4z"/>', fist: '<path d="M6.500 11V8.300a1.600 1.600 0 0 1 3.200 0V10M9.700 9V7.300a1.600 1.600 0 0 1 3.200 0V10M12.900 9V8a1.600 1.600 0 0 1 3.200 0v2M16.100 9.700a1.600 1.600 0 0 1 3.200 0V14c0 3.600-2.500 6-6 6h-1.800c-3.700 0-6.200-2.300-6.200-6v-1.300A1.700 1.700 0 0 1 7 11h5.500v2.300"/>',
  stand: '<circle cx="12" cy="4.800" r="2.300"/><path d="M12 8v6.500M7.500 10.500h9M8.500 21l3.500-6.500 3.500 6.500"/>', escape: '<path d="M9.500 14.500l-2.700 2.700a3.200 3.200 0 0 1-4.500-4.500L5 10M14.500 9.500l2.700-2.700a3.200 3.200 0 0 1 4.500 4.500L19 14M9 3.500v3M3.500 9h3M15 20.500v-3M20.500 15h-3"/>',
  more: '<path d="M6 15l6-6 6 6"/>', pin2: '<path d="M9 3.500h6l-1 6 3.500 3.500h-11L10 9.500zM12 13v7.500"/>',
  ...Object.fromEntries(['bow', 'axe', 'hammer', 'horns', 'fire', 'snow', 'bolt', 'drop', 'wave', 'skull', 'eye', 'flask', 'orb'].map(k => ['t-' + k, TI[k]])), 't-sun': TI.sun,
});

VT.bar = {
  o: null, cut: 99, _m: new WeakMap(),
  TM: { action: 'действие', bonus: 'бонусное действие', reaction: 'реакция', leg: 'легендарное действие' },
  // чья панель: выбранная своя фишка, а у ведущего без выбора — тот, чей сейчас ход
  tok() {
    if (!VT.on || !VT.s || !VT.w || !VT.pref.bar || VT.home?.on || VT.hero.shown || !/^(arrow|aim|ruler)$/.test(VT.tools.cur)) return null; const A = VT.aim.A, a = A && VT.s.tokens[A.t]; if (a) return a;
    const t = VT.selTok() || (VT.host && VT.turn.mine() ? VT.turn.tok(VT.turn.cur()) : null); return t && VT.owns(t) ? t : null;
  },

  /* ---------- что есть у фишки ---------- */
  // строки статблока: [{ ref, at, e, d }]. Запись моба не меняется, пока её не поправят, поэтому считаем один раз
  deeds(t) {
    const m = VT.mob.of(t); if (!m) return []; let L = this._m.get(m); if (L && (L.mp || !window.MobParse)) return L;
    L = [...(m.actions || []).map((e, i) => ['a' + i, e]), ...(m.traits || []).map((e, i) => ['t' + i, e])].map(([at, e]) => ({ at, e, ref: 'mob:' + at, d: VT.deed.entry(m, e, 'mob:' + at) })); L.mp = !!window.MobParse; this._m.set(m, L); return L;
  },
  key: t => { const a = VT.actorOf(t); return !a ? '' : a.kind === 'pc' ? a.id : 'm:' + (a.lib || a.id); },
  pins: t => VT.pref.pins[VT.bar.key(t)] || [],
  pin(t, ref) { const k = this.key(t), L = this.pins(t), P = { ...VT.pref.pins }; P[k] = L.includes(ref) ? L.filter(r => r !== ref) : [...L, ref]; if (!P[k].length) delete P[k]; VT.setPref('pins', P); VT.draw('bar'); },
  btn(o, ref, d) {   // null — такого действия сейчас нет
    d ||= VT.deed.of(o.t, ref, { c: o.c, R: o.R, any: 1 }); if (!d) return null; const u = d.use, v = u && o.t.use?.[u.key], plain = !VT.aim.counts(d), off = VT.fight.cost(o.x, o.t, d, {});
    return { ref, d, n: d.name, plain, off, left: !u || u.kind === 'leg' ? null : u.kind === 'recharge' ? (v ? 0 : null) : u.kind === 'rest' ? (v ? 0 : 1) : u.kind === 'day' ? Math.max(0, u.n - (v?.c || 0)) : Math.max(0, u.n) };
  },
  read(t) {
    const c = VT.deed.hero(t), R = c ? (c === VT.hero.c ? App.R : calc(c)) : null, o = { t, c, R, x: new VT.Tx(VT.sid), main: [], more: [], live: !!c && c === VT.hero.c }, low = s => VT.deed.low(s), put = (L, ref, d) => { const b = this.btn(o, ref, d); if (b) L.push(b); };
    o.now = ['stand', 'escape'].map(k => this.btn(o, 'std:' + k)).filter(Boolean); if (c) {
      const A = c.attacks.filter(a => a.active !== false && a.name?.trim()), nm = new Set(c.attacks.map(a => low(a.name))), K = c.spells.filter(s => !num(s.lvl) && s.prep !== false && !nm.has(low(s.name)) && (q => q && (q.attack || q.save))(VT.deed.lib(s, c.edition !== '2024')?.auto));
      for (const r of new Set([...A.map(a => 'atk:' + a.id), ...K.map(s => 'sp:' + s.id), ...this.pins(t)])) put(o.main, r); o.sp = c.spells.some(s => s.prep !== false); o.ft = this.feats(c).length > 0; return o;
    }
    const m = o.m = VT.mob.of(t); if (!m) return null; const ord = e => e.multi || e.multiAny ? 0 : { action: 1, bonus: 2, reaction: 3, legendary: 4 }[e.kind] || 5, L = this.deeds(t).filter(q => !q.e.cast).sort((a, b) => ord(a.e) - ord(b.e));
    for (const q of L) { const n = VT.aim.counts(q.d), at = q.at[0] === 'a' && q.e.kind !== 'lair'; if (n && at) put(o.main, q.ref, q.d); else if (n || at) put(o.more, q.ref, q.d); } for (const r of this.pins(t)) if (!o.main.some(b => b.ref === r)) { const i = o.more.findIndex(b => b.ref === r); i < 0 ? put(o.main, r) : o.main.push(...o.more.splice(i, 1)); }
    o.sp = this.deeds(t).some(q => q.e.cast?.list?.length); return o;
  },
  feats: c => c.features.filter(f => !f.cbHide && f.name?.trim() && (/^(action|bonus|reaction)$/.test(f.type) || f.roll || f.fx?.mods?.length || num(f.max) > 0)),

  /* ---------- вид ---------- */
  short(d) {
    const D = d.dmg.filter(q => !q.to && !q.off), m = L => L.map(x => `${x.name}${x.n > 1 ? ' ×' + x.n : ''}`).join(', '); return (d.check ? [sg(d.hit.mod)] : [d.hit && sg(d.hit.mod), d.save && `${VT.deed.ABS[d.save.ab]} ${d.save.dc}`, D.map(q => q.dice).join('+') + (d.rays > 1 ? ' ×' + d.rays : ''), d.heal && 'лечит ' + d.heal, d.tmp && '+' + d.tmp + ' врем.', d.parry && `+${d.parry} к КД`, d.multi && m(d.multi), d.any && `${d.any.n} удара на выбор`, !d.dmg.length && !d.heal && [...d.cond, ...(d.save?.cond || [])][0]]).filter(Boolean).join(', ');
  },
  // чем бьют: слово в названии, затем вид урона
  WORD: [[/лук|арбалет|праща|пращ/, 't-bow'], [/топор|секир|алебард|глеф/, 't-axe'], [/молот|булав|цеп(?![а-я])|дубин|палиц|посох|моргенштерн|кирк/, 't-hammer'], [/кинжал|нож|дротик/, 'dagger'], [/копь|трезуб|пика|гарпун/, 'spear'], [/укус|пасть|клюв|клык|челюст/, 'bite'], [/ког[отет]|лапа|лапой/, 'claw'], [/щупал|хвост|хлыст|кнут|плеть/, 'tail'], [/таран|рога(?![а-я])|рогами|бодан/, 't-horns'], [/безоруж|кулак|размашист|пинок|копыт/, 'fist']],
  TYPE: { огонь: 't-fire', холод: 't-snow', электричество: 't-bolt', звук: 't-wave', кислота: 't-drop', яд: 't-flask', некротический: 't-skull', излучение: 't-sun', психический: 't-eye', 'силовое поле': 't-orb' },
  icon(d) {
    const C = [...d.cond, ...(d.save?.cond || [])][0], ty = d.dmg[0]?.type, n = VT.deed.low(d.name); if (d.std) return [VT.STD[d.std][1], '']; if (d.src === 'item') return ['t-flask', '#f0667a']; if (d.multi || d.any) return ['swords', '']; if (d.parry || d.en === 'shield') return ['shield', '#a9c8ff'];
    if (d.weapon || (d.hit && !d.spell && d.src !== 'spell')) { const w = this.WORD.find(q => q[0].test(n))?.[1]; if (w) return [w, this.TYPE[ty] ? DMG[ty]?.col : '']; if (!this.TYPE[ty]) return [d.hit?.kind === 'ranged' ? 't-bow' : 'sword', '']; }
    if (d.heal || d.tmp) return ['heart', '#6ee7a0']; if (this.TYPE[ty]) return [this.TYPE[ty], DMG[ty]?.col]; if (C && VT.CI[C]) return [VT.CI[C][0], VT.CI[C][1]]; if (VT.fxs.tpl(d)) return ['shield', '#a9c8ff']; return [d.src === 'spell' || d.spell ? 'tome' : d.area ? 'zone' : d.src === 'feat' ? 'boltc' : 'star', ''];
  },
  pic(d) { const [i, c] = this.icon(d); return `<span class="br-i"${c ? ` style="--c:${c}"` : ''}>${VT.i(i)}</span>`; },
  // чем платим и сколько осталось — одной строкой для подсказки
  tip(b, tm = true) { const u = b.d.use, s = [VT.deed.brief(b.d), tm && b.d.time !== 'action' && this.TM[b.d.time], u?.kind === 'recharge' ? `перезарядка ${u.n < 6 ? u.n + '–6' : 6}` : u?.kind === 'day' ? `${u.n} в день` : u?.kind === 'rest' ? 'до отдыха' : u?.kind === 'leg' && u.n > 1 ? `цена ${u.n}` : ''].filter(Boolean).join(', '); return [s, b.off].filter(Boolean).map(q => q[0].toUpperCase() + q.slice(1)).join('. '); },
  lab: b => b.left == null ? '' : `<em class="br-n${b.left ? '' : ' no'}">${b.d.use.kind === 'recharge' ? VT.i('hourglass') : b.left}</em>`,
  face(b, i) {
    const d = b.d, A = VT.aim.A, s = this.short(d), on = A && A.t === this.o.t.id && (A.ref === b.ref || A.ref.startsWith(b.ref + ':')); return `<button class="br-b${i < 0 ? ' nw' : ''} t-${d.time}${b.off ? ' off' : ''}${on ? ' on' : ''}" data-a="barGo" data-r="barInfo" data-v="${esc(b.ref)}" data-tip="${esc(b.n)}" data-sub="${esc(this.tip(b))}">${this.pic(d)}<span class="br-t"><b>${esc(b.n)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span>${this.lab(b)}${i >= 0 && i < 9 && VT.pref.barNum ? `<kbd>${esc(VT.keyName(VT.keyOf('b' + (i + 1))))}</kbd>` : ''}</button>`;
  },
  // действие, бонусное, реакция: горит — есть, пустое — потрачено. В бою щелчок поправляет
  pips(o) {
    const t = o.t, T = VT.turn, S = o.c ? o.c.turn : { action: t.acted, bonus: t.bonus, reaction: t.react }, left = o.c && S.action && S.atkLeft > 0 ? S.atkLeft : 0, L = T.c?.round > 0 && o.m?.legendary?.n || 0; if (!T.counts(t) && !L) return '';
    const one = (k, n, sp, sub = '') => `<button class="br-e e-${k}${sp ? ' no' : ''}" data-a="barEco" data-v="${k}" data-tip="${n}: ${sp ? 'потрачено' : 'есть'}" data-sub="${sub || (sp ? 'Щелчок вернёт' : 'Щелчок отметит потраченным')}" aria-label="${n}"><i></i></button>`;
    return `<div class="br-es">${T.counts(t) ? one('action', 'Действие', S.action && !left, left ? `Осталось ударов: ${left}` : '') + one('bonus', 'Бонусное действие', S.bonus) + one('reaction', 'Реакция', S.reaction) : ''}${L ? `<span class="br-lg">${Array.from({ length: L }, (_, i) => `<button class="br-e e-leg${i < L - (t.leg || 0) ? '' : ' no'}" data-a="barEco" data-v="leg" data-n="${i}" data-tip="Легендарные действия: ${Math.max(0, L - (t.leg || 0))} из ${L}" data-sub="Вернутся в начале его хода" aria-label="Легендарное действие"><i></i></button>`).join('')}</span>` : ''}</div>`;
  },

  /* ---------- щелчок по действию ---------- */
  find(ref, t = this.o?.t) { const o = this.o?.t.id === t?.id ? this.o : this.read(t); return [o, [...(o?.now || []), ...(o?.main || []), ...(o?.more || [])].find(b => b.ref === ref) || (o && this.btn(o, ref))]; },
  go(ref, el, e = {}, { t, ask } = {}) {
    t = (t || this.o?.t) && VT.s?.tokens[(t || this.o.t).id]; if (!t) return; const A = VT.aim.A; if (A && A.ref === ref && A.t === t.id && !A.o.more) return VT.aim.off(); const [o, b] = this.find(ref, t); if (!b) return; const d = b.d, adv = d.hit ? (e.shiftKey ? 'adv' : e.ctrlKey || e.altKey ? 'dis' : '') : '', f = d.src === 'feat' && b.plain && byId(o.c.features, d.id);
    if (d.opts) return this.choose(el, t, b); if (VT.cfg('auto') === 'off' && !VT.fxs.lit(d)) return this.dice(o, b, el, adv);
    if (f?.roll) { if (o.live) return this.sheet(el, { act: 'feat-roll', v: f.id }); if (!b.off || VT.host) { const p = VT.dice.parse(VT.deed.expr(o.c, o.R, f)); if (p) VT.mob.throw(t, f.name, p); } }   // кость без правила: вдохновение, превосходство
    VT.aim.start(t, ref, { adv, plain: 1, ...(ask ? { ask: 1 } : {}) });
  },
  // «Творит одно из …»: спрашиваем, какое
  choose(el, t, b) {
    const r = el.getBoundingClientRect(), a = { getBoundingClientRect: () => r, closest: s => el.closest(s) }; VT.ui.menu(r.left, r.top - 6, () => { const o = this.read(VT.s.tokens[t.id] || t); return `<div class="vm-l br-pl"><h6>${esc(b.n)}</h6>${o ? b.d.opts.map((n, i) => { const q = this.btn(o, b.ref + ':' + i); return q ? this.row({ ...q, n }, { sub: this.sub({ ...q, d: { ...q.d, via: '' } }) }) : ''; }).join('') : ''}</div>`; }, { go: (z, e) => this.go(z.dataset.v, a, e, { t }) }, { up: true, w: 320, cls: 'br-m' });
  },
  // кнопка листа героя, нажатая отсюда
  sheet(el, data) { return VT.ui.A.act({ dataset: data, getBoundingClientRect: () => el.getBoundingClientRect(), closest: s => el.closest(s), setAttribute() { } }); },
  // «Только кубы»: расчёта нет, бросаем попадание и урон
  async dice(o, b, el, adv) {
    const d = b.d, t = o.t, id = String(b.ref).split(':')[1]; if (o.live && /^(atk|spell|feat|item)$/.test(d.src)) return this.sheet(el, { act: { atk: 'roll-hit', spell: 'cast', feat: 'feat-roll', item: 'drink' }[d.src], v: id }) ?? (d.src === 'atk' && o.c.turn.crit !== undefined && this.then(d, o.c.turn.crit === id, () => this.sheet(el, { act: 'roll-dmg', v: id }))); if (d.multi || d.any) return toast('Бейте по одному: расчёт удара выключен в настройках');
    const M = VT.mob, P = s => VT.dice.parse(s), D = d.dmg.filter(q => !q.to && !q.off); let crit = 0; const hurt = async () => { for (const q of D) { const p = P(crit ? q.dice.replace(/(\d*)([кkдd])(\d+)/gi, (z, n, k, f) => 2 * (+n || 1) + 'к' + f) : q.dice); if (p) M.throw(t, d.name + ': урон', p, { note: q.type, col: DMG[q.type]?.col }); await new Promise(ok => setTimeout(ok, VT.fight.step(3, Anim.diceT))); } }; if (d.hit) { const r = M.throw(t, d.name + (d.check ? '' : ': попадание'), P('к20' + sg(d.hit.mod)), { adv }); crit = r.dice.some(q => q.f === 20 && q.r === 20 && !q.x); if (d.check || !D.length || r.dice.some(q => q.f === 20 && q.r === 1 && !q.x)) return; await new Promise(ok => setTimeout(ok, VT.fight.step(1, Anim.diceT))); return this.then(d, crit, hurt, r.total); } if (d.save) VT.chat.card({ label: d.name, sub: `спасбросок ${VT.deed.ABN[d.save.ab]}, Сл ${d.save.dc}` });
    await hurt(); if (d.heal) M.throw(t, d.name + ': лечение', P(d.heal));
    if (!d.hit && !d.save && !D.length && !d.heal) VT.chat.card({ label: d.name, sub: '', text: VT.deed.text(t, b.ref, o.c) });
  },

  // попал или нет, здесь решает человек: урон летит только по кнопке
  then(d, crit, run, n) { if (d.dmg.length) VT.fight.owe({ id: 'bar', n: d.name, s: n != null ? `на попадание ${n}. Попал?` : 'Попал?', c: crit ? 1 : 0, d: crit ? '' : d.dmg.filter(q => !q.to && !q.off).map(q => q.dice).join('+'), run }); },

  /* ---------- списки: магия, умения, действия, ещё ---------- */
  row(b, { sub = '', right = '', key = '' } = {}) { const A = VT.aim.A; return `<button class="vm-i br-r t-${b.d.time}${b.off ? ' off' : ''}${A?.ref === b.ref ? ' on' : ''}" data-a="go" data-r="barInfo" data-v="${esc(b.ref)}">${this.pic(b.d)}<span>${esc(b.n)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${right || this.lab(b)}${key}</button>`; },
  sub(b, f = '') { const d = b.d; return [f, d.time !== 'action' && this.TM[d.time], VT.deed.brief({ ...d }), d.conc && 'концентрация'].filter(Boolean).join(', '); },
  LIST: {
    magic(o) {
      const B = VT.bar, h = l => `<h6>${l}</h6>`; if (o.c) {
        const c = o.c, L = c.spells.filter(s => s.prep !== false), lv = [...new Set(L.map(s => num(s.lvl) || 0))].sort((a, b) => a - b), dot = (s, i) => s?.max > 0 ? `<span class="br-sl">${Array.from({ length: s.max }, (_, k) => `<i class="${k < s.max - s.used ? 'on' : ''}"></i>`).join('')}</span>` : '';
        return lv.map(l => h((l ? l + ' круг' : 'Заговоры') + (l ? dot(c.slots[l - 1]) : '')) + L.filter(s => (num(s.lvl) || 0) === l).map(s => { const b = B.btn(o, 'sp:' + s.id); return b ? B.row(b, { sub: B.sub(b), right: c.conc?.sid === s.id ? `<em class="br-n cc" data-tip="Держится">${VT.i('target')}</em>` : '' }) : ''; }).join('')).join('');
      }
      return B.deeds(o.t).filter(q => q.e.cast?.list?.length).map(q => h(`${esc(q.e.name)}<small>Сл ${q.e.cast.dc}${q.e.cast.hit != null ? `, атака ${sg(q.e.cast.hit)}` : ''}</small>`) + q.e.cast.list.map((_, i) => { const b = B.btn(o, `msp:${q.at}:${i}`); return b ? B.row(b, { sub: B.sub(b) }) : ''; }).join('')).join('');
    },
    feats(o) { const B = VT.bar, L = B.feats(o.c), G = [['action', 'Действие'], ['bonus', 'Бонусное действие'], ['reaction', 'Реакция'], ['', 'Другое']]; return G.map(([k, n]) => { const F = L.filter(f => (/^(action|bonus|reaction)$/.test(f.type) ? f.type : '') === k).map(f => B.btn(o, 'ft:' + f.id)).filter(Boolean); return F.length ? `<h6>${n}</h6>` + F.map(b => B.row(b, { sub: VT.deed.brief(b.d) || (b.d.fx ? b.d.fx.mods.filter(fxValid).map(fxModText).join(', ') : '') })).join('') : ''; }).join(''); },
    std(o) { const B = VT.bar, P = o.c ? o.c.items.filter(i => (i.cat === 'potion' || /^зель/i.test(i.name || '')) && num(i.qty) > 0).map(i => B.btn(o, 'it:' + i.id)).filter(Boolean) : []; return Object.keys(VT.STD).map(k => B.btn(o, 'std:' + k)).filter(Boolean).map(b => B.row(b, { sub: b.d.time === 'bonus' ? 'Бонусным действием' : b.d.note })).join('') + (P.length ? '<h6>Под рукой</h6>' + P.map(b => B.row(b, { sub: B.sub(b) })).join('') : ''); },
    more(o) { const B = VT.bar, L = [...o.main.slice(B.cut), ...o.more], key = b => { const i = o.main.indexOf(b); return i >= 0 && i < 9 && VT.pref.barNum ? `<kbd>${esc(VT.keyName(VT.keyOf('b' + (i + 1))))}</kbd>` : ''; }, K = [['action', ''], ['bonus', 'Бонусные действия'], ['reaction', 'Реакции'], ['leg', 'Легендарные действия'], ['free', 'Особенности']]; return K.map(([k, n]) => { const F = L.filter(b => b.d.time === k); return F.length ? (n ? `<h6>${n}</h6>` : '') + F.map(b => B.row(b, { sub: B.short(b.d) || B.tip({ ...b, off: '' }, false), key: key(b) })).join('') : ''; }).join(''); },
  },
  pop(k, el) {
    VT.ui.drop(el, () => { const t = this.tok(), o = t && this.read(t); this.o = o || this.o; return `<div class="vm-l br-pl" data-sc="br">${o ? this.LIST[k](o) : ''}</div><p class="br-h">Правый щелчок: описание и закрепить на панели</p>`; }, { go: (b, e) => { const r = el.getBoundingClientRect(); this.go(b.dataset.v, { getBoundingClientRect: () => r, closest: s => el.closest(s) }, e); } }, { up: true, w: 336, cls: 'br-m' });
  },
  // описание действия: правый щелчок
  info(ref, el) {
    const t = this.o?.t, [o, b] = t ? this.find(ref) : []; if (!b) return; const d = b.d, r = el.getBoundingClientRect(), tx = VT.deed.text(t, ref, o.c), I = VT.i, std = d.std, pin = this.pins(t).includes(ref), own = o.main.some(q => q.ref === ref) && !pin, u = d.use, used = VT.host && u && !o.c && (u.kind === 'leg' ? t.leg : t.use?.[u.key]), cnt = !b.plain && VT.cfg('auto') !== 'off' && !std;
    VT.ui.menu(r.left, r.top - 6, () => `<div class="vm-p br-d"><h5>${esc(b.n)}</h5><small>${esc([d.lvl ? d.lvl + ' круг' : d.src === 'spell' || d.spell ? 'заговор' : '', this.TM[d.time], VT.deed.brief(d), d.conc && 'концентрация'].filter(Boolean).join(', '))}</small>${b.off ? `<small class="no">${esc(b.off)}</small>` : ''}${tx ? `<p data-sc="d">${esc(tx)}</p>` : ''}</div>${VT.ui.items([cnt && !VT.aim.asks() && ['target', d.hit ? 'Ударить с вопросом' : 'Применить с вопросом', 'ask', { sub: d.hit ? 'Выбрать помеху, преимущество, цель' : '' }], used && ['undo', 'Вернуть использование', 'back'], !own && ['pin2', pin ? 'Убрать с панели' : 'Закрепить на панели', 'pin', { on: pin }], tx && ['chat', 'Показать в чате', 'say']])}`, {
      ask: () => this.go(ref, el, {}, { ask: 1 }), pin: () => this.pin(t, ref), say: () => { const C = VT.chat; C.from = { name: VT.actorOf(t)?.char ? VT.actorOf(t).name : VT.mob.alias(t), img: VT.imgOf(t) }; try { C.card({ label: b.n, sub: VT.deed.brief(d), text: tx }); } finally { C.from = null; } toast('Показано в чате'); },
      back: () => { if (u.kind === 'leg') return VT.act('eco', { tok: t.id, k: 'leg', n: Math.max(0, (t.leg || 0) - u.n) }); const L = { ...VT.s.tokens[t.id].use }; delete L[u.key]; VT.act('tok', { list: [{ id: t.id, use: L }], undo: 'снова готово: ' + d.name }); },
    }, { up: true, w: 320, cls: 'br-m' });
  },
  // цифра: кнопка по порядку
  num(n, e) { const b = !$('.vt-bar', VT.ui.el)?.hidden && this.o?.main[n - 1]; if (b) this.go(b.ref, n > this.cut ? $('.br-mr', VT.ui.el) : $$('.br-b:not(.nw)', VT.ui.el)[n - 1], e); },
};
for (let i = 1; i < 10; i++) VT.keys['b' + i] = { n: `Действие ${i} на панели`, k: String(i), f: e => VT.bar.num(i, e) };
VT.mapKeys();

VT.ui.D.bar = () => {
  const B = VT.bar, t = B.tok(); B.o = null; if (!t) return ''; const a = VT.actorOf(t); if (a?.m && libMon.stub) { VT.mob.load().then(() => VT.draw('bar')).catch(() => { }); return ''; } if (!window.MobParse) VT.deed.ready().then(() => window.MobParse && VT.draw('bar'));
  const o = B.o = B.read(t); if (!o) return ''; const P = (k, n, i) => `<button class="br-p" data-a="barPop" data-v="${k}" data-tip="${n}" data-menu>${VT.i(i)}<span>${n}</span>${VT.i('more', 'c')}</button>`, me = VT.turn.on(t); if (!o.main.length && !o.more.length && !o.sp && !o.c) return '';
  return `<div class="br vp${me ? ' me' : ''}" data-t="${t.id}">${B.pips(o)}<div class="br-l">${o.now.map(b => B.face(b, -1)).join('')}${o.main.map((b, i) => B.face(b, i)).join('')}</div><div class="br-ps"><button class="br-p br-mr" data-a="barPop" data-v="more" data-menu${o.more.length ? '' : ' hidden'}><span>Ещё</span>${VT.i('more', 'c')}</button>${o.sp ? P('magic', 'Магия', 'tome') : ''}${o.ft ? P('feats', 'Умения', 'boltc') : ''}${P('std', 'Действия', 'boot')}</div></div>`;
};
// ряд всегда один: сначала списки справа сжимаются до значков, затем прячем числа под именами, потом последние кнопки уходят в «Ещё»
VT.ui.after.bar = p => {
  const H = document.documentElement, br = $('.br', p), on = !p.hidden && !!br; H.classList.toggle('vt-bar-on', on); const B = VT.bar; if (!on) return; const L = $$('.br-b:not(.nw)', br), mr = $('.br-mr', br), need = B.o?.more.length, over = () => br.scrollWidth > p.clientWidth + 1 || $('.br-l', br).scrollWidth > $('.br-l', br).clientWidth + 1;
  br.classList.remove('tight', 'tiny'); L.forEach(b => { b.hidden = false; }); mr.hidden = !need; B.cut = L.length; if (over()) br.classList.add('tiny'); if (over()) br.classList.add('tight'); while (B.cut > 1 && over()) { mr.hidden = false; L[--B.cut].hidden = true; }
};
VT.ui.after.card = p => { VT.ui.el.classList.toggle('card-on', !p.hidden); VT.draw('bar'); };
addEventListener('resize', () => { if (VT.on) VT.draw('bar'); });
Object.assign(VT.ui.A, {
  barGo(b, e) { VT.bar.go(b.dataset.v, b, e); }, barInfo(b) { VT.bar.info(b.dataset.v, b); }, barPop(b) { VT.bar.pop(b.dataset.v, b); },
  barEco(b) { const t = VT.bar.o?.t; if (!t) return; const k = b.dataset.v; VT.act('eco', { tok: t.id, k, ...(k === 'leg' ? { n: b.classList.contains('no') ? VT.bar.o.m.legendary.n - b.dataset.n - 1 : VT.bar.o.m.legendary.n - b.dataset.n } : {}) }); },
  // имя действия в статблоке
  unDo(b, e) { const t = VT.s?.tokens[b.closest('[data-tok]')?.dataset.tok]; if (t) VT.bar.go(b.dataset.v, b, e, { t }); },
});
// отметить или вернуть действие, бонусное, реакцию, легендарное. У героя они живут в листе
VT.acts.eco = function ({ sid, tok, k, n }, by) {
  const t0 = VT.w.scenes[sid]?.tokens[tok], T = { action: ['acted', 'действие'], bonus: ['bonus', 'бонусное действие'], reaction: ['react', 'реакция'], leg: ['leg', 'легендарное действие'] }[k]; if (!t0 || !T || !VT.owns(t0, by)) return; const x = new VT.Tx(sid), t = x.tok(tok), c = x.char(tok);
  if (k === 'leg') { if (!VT.isGm(by)) return; if (+n > 0) t.leg = +n; else delete t.leg; } else if (c) { const was = c.turn[k] && !(k === 'action' && c.turn.atkLeft > 0); c.turn[k] = !was; if (k === 'action') c.turn.atkLeft = 0; } else if (t[T[0]]) delete t[T[0]]; else t[T[0]] = 1; x.done(`${T[1]}: ${t0.name}`, { by, grp: 'eco' + tok + k });
};

/* имена действий в статблоке нажимаются: то же, что кнопка на панели */
VT.mob.arm = p => {
  const b = $('.un-b[data-tok]', p), t = b && VT.s?.tokens[b.dataset.tok]; if (!t || VT.cfg('auto') === 'off') return; const B = VT.bar, x = new VT.Tx(VT.sid);
  for (const q of B.deeds(t)) { const e = $(`.mc-e[data-e="${q.at}"]>b`, b); if (!e || q.e.cast || (q.at[0] === 't' && !VT.aim.counts(q.d))) continue; const w = B.btn({ t, x }, q.ref, q.d); e.className = 'go' + (w.off ? ' off' : ''); Object.assign(e.dataset, { a: 'unDo', v: q.ref, tip: q.d.name, sub: B.tip(w) }); }
};
