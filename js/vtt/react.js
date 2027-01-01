/* Посреди экрана: бросок с исходом и вопросы, на которые нужно ответить сейчас.
     VT.die  — карточка броска. Anim.dice за столом рисует её вместо таблички внизу. out = { k: 'crit' | 'hit' | 'miss' | 'fail', t: слово, vs: «КД 15» } — цвет и анимация исхода.
               Чем кончился спасбросок или проверка, игрок узнаёт от ведущего чуть позже: VT.die.fate(вопрос, out).
     VT.asks — очередь вопросов: { id, kind, h: заголовок, s: строка, by: за счёт чего, im: [кто, по кому], rows: [{ tok, n, im, w, alt: [[ref, имя]], ref, on }], yes, no, now: ход, run }.
               Здесь же ждёт кнопка урона (VT.fight.owed).
     Реакции — атака по возможности и две черты. Кто может ответить, решает ведущий, вопрос видит хозяин фишки: игрок за героя, ведущий за мобов. */
'use strict';
VT.die = {
  cur: null,
  OUT: { crit: 'Критический удар', hit: 'Попадание', miss: 'Промах', fail: 'Критический промах' },
  // к20 с гранями, рисунок свой
  d20: n => `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="f1" d="M50 3L91 26 50 22zM50 3L9 26 50 22z"/><path class="f2" d="M91 26L77 67 50 22zM9 26L23 67 50 22z"/><path class="f3" d="M91 26V74L77 67zM9 26V74L23 67z"/><path class="f4" d="M91 74L50 97 77 67zM9 74L50 97 23 67z"/><path class="f5" d="M77 67L50 97 23 67z"/><path class="f0" d="M50 22L77 67H23z"/><path class="ln" d="M50 3L91 26V74L50 97 9 74V26zM50 3V22M50 22L77 67H23zM91 26L50 22 9 26M91 26L77 67 91 74M9 26L23 67 9 74M77 67L50 97 23 67"/><path class="ck" d="M30 12L43 33 36 47 55 60 47 74 60 92"/></svg><b>${n}</b>`,
  one(d, i, big) {
    const x = d.x || d.col === '#55525c', f = +d.f, c = /^#[0-9a-f]{3,8}$/i.test(d.col || '') && !x ? `;--acc:${d.col}` : ''; if (f === 20) return `<span class="vd-20${big ? '' : ' sm'}${x ? ' off' : ''}${this.OUT[d.k] && !x ? ' k-' + d.k : ''}" style="--i:${i}${c}">${this.d20(+d.r)}</span>`;
    return `<span class="die d${[4, 6, 8, 10, 12].includes(f) ? f : 'x'}${x ? ' off' : ''}" style="--i:${i}${c}"><b>${+d.r}</b><small>к${f}</small></span>`;
  },
  // слово исхода, когда сложности нет: только чистые 20 и 1
  plain(dice) { const L = dice.filter(d => d.f === 20 && !d.x && d.col !== '#55525c'); return L.length !== 1 ? null : L[0].r === 20 ? { k: 'crit', t: 'Двадцать!' } : L[0].r === 1 ? { k: 'fail', t: 'Единица' } : null; },
  html({ label, dice, mod, total, note, out }, foot = '') {
    const k = out && this.OUT[out.k] ? out.k : '', live = d => d.f === 20 && !d.x && d.col !== '#55525c', big = dice.filter(live).length === 1, L = dice.slice(0, 10).map(d => big && k && live(d) ? { ...d, k } : d), T = L.filter(live), kept = T[0]?.r, sum = big && mod ? `<p class="vd-s">${kept}<span>${mod > 0 ? '+' : '−'} ${Math.abs(mod)}</span>${dice.length === L.filter(d => d.f === 20).length ? '' : '<span>и кубы</span>'}<i>=</i><b>${esc(String(total))}</b></p>` : '';
    return `<div class="vd vp${k ? ' k-' + k : ''}${big ? ' big' : ''}"><h5>${esc(label)}</h5>${out?.vs ? `<p class="vd-vs">против ${esc(out.vs)}</p>` : ''}<div class="vd-d"><i class="vd-ray"></i><i class="vd-ring"></i>${k === 'crit' ? Array.from({ length: 14 }, (_, i) => `<i class="vd-sp" style="--a:${i * 25.7}deg;--l:${62 + i * 37 % 46}px;--w:${i % 3 * .05}s"></i>`).join('') : ''}${L.map((d, i) => this.one(d, i, big)).join('')}${dice.length > L.length ? `<span class="vd-more">+${dice.length - L.length}</span>` : ''}</div>${k ? `<strong class="vd-o">${esc(out.t || this.OUT[k])}</strong>` : ''}${sum || (big && k ? '' : total !== '' ? `<p class="vd-t">${esc(String(total))}</p>` : '')}${note ? `<small class="vd-n">${esc(note)}</small>` : ''}${foot}</div>`;
  },
  // вместо таблички приложения. Над открытым листом героя остаётся она: лист закрывает стол
  show(label, dice, mod, total, note, out) {
    const el = VT.ui.parts?.dice; if (!VT.on || !VT.w || !el || VT.hero.shown) return false; const o = this.cur = { label: String(label || ''), dice, mod: +mod || 0, total: total ?? '', note: String(note || ''), out: out && this.OUT[out.k] ? out : this.plain(dice), re: VT.chat.re || '', t0: performance.now() }, [dur, gap] = Anim.diceT; clearTimeout(this.tm); cancelAnimationFrame(this.raf);
    if (document.documentElement.classList.contains('vt-blind')) o.out = null; el.innerHTML = this.html(o); el.hidden = false; el.style.setProperty('--dd', dur + 'ms'); el.style.setProperty('--dg', gap + 'ms'); const box = el.firstChild, els = $$('.vd-20,.die', box), L = dice.slice(0, 10); VT.asks.hush(true);
    const land = () => { if (this.cur !== o) return; o.land = 1; box.classList.remove('spin'); box.classList.add('land'); if (o.late) this.fate(o.re, o.late); }, hold = () => { this.tm = setTimeout(() => this.hide(), (VT.asks.L.length ? 1100 : 2600) + dur + els.length * gap); }; if (!dur) { land(); hold(); return true; }
    box.classList.add('spin'); let last = 0; const tick = () => { if (this.cur !== o) return; const t = performance.now() - o.t0, flip = t - last > 70; if (flip) last = t; let busy = false; els.forEach((e, i) => { const b = e.querySelector('b'); if (t < dur + i * gap) { busy = true; if (flip) b.textContent = 1 + Math.floor(Math.random() * L[i].f); } else if (!e.classList.contains('dn')) { b.textContent = L[i].r; e.classList.add('dn'); } }); if (busy) this.raf = requestAnimationFrame(tick); else land(); }; tick(); hold(); return true;
  },
  hide() { clearTimeout(this.tm); cancelAnimationFrame(this.raf); this.cur = null; const el = VT.ui.parts?.dice; if (el) { el.hidden = true; el.innerHTML = ''; } VT.asks.hush(false); },
  // исход пришёл: вопрос q совпал с карточкой на экране
  fate(q, out) {
    const o = this.cur; if (!o || !q || o.re !== q || !this.OUT[out?.k] || document.documentElement.classList.contains('vt-blind')) return; if (!o.land) { o.late = out; return; } if (o.done) return; o.done = 1; o.out = out; const el = VT.ui.parts.dice; el.innerHTML = this.html(o); el.firstChild.classList.add('land'); $$('.vd-20,.die', el).forEach(e => e.classList.add('dn')); clearTimeout(this.tm); this.tm = setTimeout(() => this.hide(), 2600);
  },
  // спасбросок героя: успех виден по карточке удара
  seek(act, v) { const m = /^(\w+):(\d+)(c?)$/.exec(this.cur?.re || ''); if (!m || m[1] !== act) return; const r = v?.r?.find(z => z.i === +m[2]), z = m[3] ? r?.cc : r?.sv; if (z && !z.w) this.fate(this.cur.re, { k: z.ok ? 'hit' : 'miss', t: z.ok ? 'Успех' : 'Провал', vs: z.dc ? 'Сл ' + +z.dc : '' }); },
};
Anim.alt = (...a) => VT.die.show(...a);

VT.asks = {
  L: [], quiet: false,
  live(o) { const s = VT.w?.scenes[o.sid]; return !!s && o.now === VT.fight.now() && (!o.rows || o.rows.some(r => s.tokens[r.tok])) && (!o.tid || !!s.tokens[o.tid]); },
  put(o) { this.L = this.L.filter(q => q.id !== o.id); this.L.push({ ...o, now: VT.fight.now() }); if (VT.die.cur) { clearTimeout(VT.die.tm); VT.die.tm = setTimeout(() => VT.die.hide(), VT.die.cur.land ? 900 : 1900); } if (VT.snd.ok('sig')) VT.snd.shot('ping', { v: .6 }); VT.draw('ask'); },
  top() { if (this.L.length) this.L = this.L.filter(o => this.live(o)); return this.L[0] || null; },
  // пока летят кубы, вопрос ждёт: он стоит на том же месте
  hush(on) { if (this.quiet !== on) { this.quiet = on; VT.draw('ask'); } },
  owed() { return VT.aim.A ? null : VT.fight.owed.at(-1); },
  html() {
    const d = this.owed(); if (d) return VT.fight.owedHtml(); const o = this.top(); if (!o || this.quiet) return ''; const R = o.rows || [], n = R.filter(r => r.on).length, pic = (im, c) => `<i class="ac-i" style="--c:${c}">${VT.assets.tag(im)}</i>`, one = R.length === 1 && R[0], rest = this.L.length - 1;
    return `<div class="vd vp aq"><h5>${esc(o.h)}</h5>${o.im ? `<div class="aq-i">${one ? pic(one.im, one.c) + `<span>${VT.i('swords')}</span>` : ''}${pic(...o.im)}</div>` : ''}<p>${esc(o.s)}</p>${o.by ? `<small class="vd-n">${esc(o.by)}</small>` : ''}${R.length > 1 ? `<div class="aq-l">${R.map((r, i) => `<button class="${r.on ? 'on' : ''}" data-a="askTgl" data-v="${i}" aria-pressed="${!!r.on}">${pic(r.im, r.c)}<b>${esc(r.n)}</b><small>${esc(r.w)}</small><em>${r.on ? VT.i('check') : ''}</em></button>`).join('')}</div>` : one?.alt?.length > 1 ? `<div class="aq-w">${one.alt.map(([ref, w]) => `<button class="${ref === one.ref ? 'on' : ''}" data-a="askArm" data-v="${esc(ref)}" aria-pressed="${ref === one.ref}">${esc(w)}</button>`).join('')}</div>` : one?.w ? `<small class="vd-n">${esc(one.w)}</small>` : ''}<div class="aq-b"><button class="vb" data-a="askNo">${esc(o.no || 'Нет')}<kbd>Esc</kbd></button>${o.run ? `<button class="vb pri" data-a="askYes"${R.length && !n ? ' disabled' : ''}>${esc(o.yes || 'Да')}${R.length > 1 ? ` <b>${n}</b>` : ''}<kbd>Enter</kbd></button>` : ''}</div>${rest ? `<small class="vd-n">ещё вопросов: ${rest}</small>` : ''}</div>`;
  },
  // Enter: главная кнопка того, что сейчас на экране
  go() { if (this.owed()) return VT.fight.owedGo(); const o = !this.quiet && !VT.aim.A && this.top(); if (!o) return false; this.yes(); return true; },
  yes() { const o = this.top(); if (!o?.run) return this.no(); const R = (o.rows || []).filter(r => r.on); if (o.rows && !R.length) return; this.L.shift(); VT.draw('ask'); o.run(R); },
  no() { const o = this.top(); if (!o) return false; this.L.shift(); o.skip?.(); VT.draw('ask'); return true; },
};
VT.ui.D.ask = () => VT.w && !VT.hero.shown ? VT.asks.html() : '';
VT.ui.after.ask = p => { if (!p.hidden && VT.die.cur && $('.dq', p)) { VT.die.hide(); } };
Object.assign(VT.ui.A, {
  askYes() { VT.asks.yes(); }, askNo() { VT.asks.no(); }, askTgl(b) { const r = VT.asks.top()?.rows?.[+b.dataset.v]; if (r) { r.on = !r.on; VT.draw('ask'); } },
  askArm(b) { const r = VT.asks.top()?.rows?.[0], w = r?.alt.find(q => q[0] === b.dataset.v); if (w) { [r.ref, r.w] = w; VT.draw('ask'); } },
  dqAuto() { VT.setPref('dmg', 'auto'); VT.fight.owedGo(); toast('Урон теперь бросается сам, без вопроса', { label: 'Вернуть', run: () => VT.setPref('dmg', 'btn') }); },
});
VT.sub('patch', () => { if (VT.asks.L.length) VT.draw('ask'); });
// ведущий просил проверку и знает сложность: игроку уходит исход, само число остаётся при нём
VT.sub('log', ({ t, r }) => { if (!VT.on || !VT.w || !VT.host || t !== 'roll' || !r?.re || r.kind || r.blind || /:/.test(r.re) || !VT.cfg('fate')) return; const dc = VT.chat.dc[r.re], n = (r.dice || []).find(d => +d.f === 20 && !d.x)?.r, ok = +r.total >= dc; if (dc) VT.net.to(r.pid, { k: 'fate', q: r.re, o: { k: ok ? n === 20 ? 'crit' : 'hit' : n === 1 ? 'fail' : 'miss', t: ok ? 'Успех' : 'Провал' } }); });
VT.sub('world', () => { VT.asks.L = []; VT.die.hide(); });
document.addEventListener('pointerdown', e => { if (VT.die.cur?.land && e.target.closest?.('#vt-map')) VT.die.hide(); }, true);

/* ================= реакции ================= */
Object.assign(VT.fight, {
  FEAT: { pole: /^(мастер древков|polearm master)/, guard: /^(страж|часовой|sentinel)(\s*\(.*\))?$/ },
  WHY: { leave: 'уходит из досягаемости', enter: 'входит в досягаемость', hit: 'бьёт другого рядом с вами', away: 'отходит рядом с вами' },
  // есть ли у фишки черта: у героя в особенностях, у моба в чертах статблока
  feat(x, q, k) { const c = x.char(q.id), low = VT.deed.low, m = c ? null : VT.mob.of(q); return (c ? c.features || [] : [...(m?.traits || []), ...(m?.actions || []).filter(e => e.kind === 'reaction')]).some(f => this.FEAT[k].test(low(f.name).trim()) && (c || k !== 'guard' || /реакц|провоц|возможност/.test(low(f.desc)))); },
  // копьё, посох и всё тяжёлое с досягаемостью
  pole(x, q, d) { const c = x.char(q.id), a = c && byId(c.attacks, d.id), w = a && VT.deed.weapon(c, a), n = VT.deed.low([w?.name, d.name].filter(Boolean).join(' ')), P = w?.props || []; return (/посох|копь|алебард|глеф|(^|\s)пик[аи]?($|\s)/.test(n) && !/метательн/.test(n)) || (P.some(p => /тяж/.test(p)) && P.some(p => /досяг/.test(p))); },
  // чем q может ответить t прямо сейчас; null — не может
  poised(x, q, t) {
    const T = VT.turn, c = x.char(q.id); if (q.id === t.id || !this.foes(q, t) || !T.counts(q) || T.on(q) || this.out(q) || (c ? c.turn.reaction : q.react)) return null; const C = x.cond(q.id); if (VT.rules.helpless(C) || C.includes('Ослеплён')) return null;
    const v = q.vis || {}, W = this.melee(x, q).filter(w => !x.cond(t.id).includes('Невидим') || Math.max(v.blind || 0, v.true || 0) >= w.hit.reach); return W.length ? W : null;
  },
  // запомнить повод и собрать вопрос
  chance(x, q, t, w, W, why, at) {
    const old = x.char(q.id)?.edition === '2014', halt = this.feat(x, q, 'guard') && (why !== 'enter' || old); this.slips.set(q.id + '>' + t.id, { k: this.now(), x: at[0], y: at[1], why, ...(halt ? { halt: 1 } : {}) });
    return { k: 'opp', sid: x.sid, tok: q.id, tid: t.id, ref: w.ref, w: w.name, alt: W.filter(z => z.hit.reach >= w.hit.reach && (why !== 'enter' || this.pole(x, q, z))).slice(0, 4).map(z => [z.ref, z.name]), n: VT.mob.alias(t), me: q.name, why };
  },
  // вопрос тому, чья это реакция
  deal2(L, hid) { const mine = []; for (const o of L) { const q = VT.w.scenes[o.sid].tokens[o.tok], a = VT.actorOf(q); if (a?.char && VT.turn.online(q)) { if (!hid) { VT.net.to(a.owner, o); toast(`${q.name}: может ударить реакцией, вопрос у игрока`); } } else mine.push(o); } if (mine.length) this.offer(mine); return L.length; },
  // фишка прошла по pts в свой ход: кто мог бы ударить её на выходе или на входе
  slip(sid, id, pts) {
    const T = VT.turn, s = VT.w.scenes[sid], t = s?.tokens[id]; if (!VT.host || !t || !VT.cfg('opp') || !T.counts(t) || !T.on(t)) return; const low = VT.deed.low, free = (t.fx || []).some(f => f.name === VT.STD.disengage[0]), fly = (VT.mob.of(t)?.traits || []).some(f => /^не провоцирует атак, когда/.test(low(f.desc)));
    const G = this.grid(s), R = VT.rules, x = new VT.Tx(sid), P = [pts[0]], out = [], clear = this.clear(s); for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = clamp(Math.ceil(Math.hypot(bx - ax, by - ay) / (G.s * .5)), 1, 200); for (let k = 1; k <= n; k++) P.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
    for (const q of Object.values(s.tokens)) {
      const W = this.poised(x, q, t); if (!W) continue; const old = x.char(q.id)?.edition === '2014', see = at => R.cover(G, clear, q, { ...t, x: at[0], y: at[1] }) !== 9, near = (p, w) => R.dist(G, { ...t, x: p[0], y: p[1] }, q) <= w.hit.reach + .5;
      const pw = this.feat(x, q, 'pole') && !(free && old) && W.find(w => this.pole(x, q, w)); if (pw) { let was = true, at = null; for (const p of P) { const inn = near(p, pw); if (inn && !was) { at = p; break; } was = inn; } if (at && see(at)) { out.push(this.chance(x, q, t, pw, W, 'enter', at)); continue; } }
      if (fly || (free && !(old && this.feat(x, q, 'guard')))) continue; const w = W[0]; let at = null, last = null; for (const p of P) { if (near(p, w)) last = p; else if (last) { at = last; break; } } if (at && see(at)) out.push(this.chance(x, q, t, w, W, 'leave', at));
    }
    if (out.length) this.deal2(out, t.hid);
  },
  // черта «Страж»: рядом ударили другого или отошли. В правилах 2014 года хватает самой атаки, в 2024 нужно попадание
  guard(A) {
    const x = new VT.Tx(A.sid), t = x.tok(A.tok), d = A.ds[0]; if (!t || !VT.cfg('opp') || !VT.turn.counts(t) || this.out(t)) return 0; const H = A.rows.filter(r => r.hit && !r.ck && r.id !== A.tok), away = d.std === 'disengage'; if (!H.length && !away) return 0; const G = this.grid(x.s), clear = this.clear(x.s), out = [];
    for (const q of Object.values(x.s.tokens)) { if (!this.feat(x, q, 'guard')) continue; const old = x.char(q.id)?.edition === '2014', why = H.some(r => r.id !== q.id && (old || this.good(r))) ? 'hit' : away && !old ? 'away' : ''; if (!why || VT.rules.dist(G, t, q) > 5.5) continue; const W = this.poised(x, q, t); if (!W || VT.rules.cover(G, clear, q, t) === 9) continue; out.push(this.chance(x, q, t, W[0], W, why, [t.x, t.y])); }
    return out.length ? this.deal2(out, t.hid) : 0;
  },
  // удар «Стража» останавливает: цель остаётся там, где её достали
  halt(x, A, r) {
    const t = x.tok(r.id), z = A.halt; if (!t || !z) return; r.did.fx.push(VT.fxs.give(x, r.id, { name: 'Остановка', src: A.tok, aid: A.id, bad: 1, spd: -999, ...VT.fxs.clock({ left: 1, who: 'now', end: 'end' }, A.tok, r.id) })); r.got.push('скорость 0'); if (!/leave|enter/.test(z.why)) return; const [X, Y] = this.grid(x.s).snap(z.x, z.y, t.n || 1); if (Math.hypot(X - t.x, Y - t.y) > 1) { t.x = X; t.y = Y; r.got.push('остановлен на месте'); }
  },
  // показать вопрос. У ведущего в одном окне все, кто может ответить
  offer(L) {
    L = L.filter(o => VT.w?.scenes[o.sid]?.tokens[o.tok] && this.WHY[o.why]).slice(0, 8); if (!L.length) return; const o = L[0], s = VT.w.scenes[o.sid], t = s.tokens[o.tid], off = VT.cfg('auto') === 'off', ring = q => VT.stage.ringOf(q), by = { enter: 'Черта «Мастер древкового оружия»', hit: 'Черта «Страж»', away: 'Черта «Страж»' }[o.why] || '', one = L.length === 1;
    VT.asks.put({ id: 'opp' + o.tid + o.tok, sid: o.sid, tid: t ? o.tid : '', kind: 'opp', h: 'Атака по возможности', by: by + (off ? (by ? '. ' : '') + 'Расчёт выключен: бросьте кубы сами' : ''), im: t ? [VT.imgOf(t), ring(t)] : null, s: VT.host && one && /hit|away/.test(o.why) ? `${o.n} ${o.why === 'hit' ? 'бьёт другого' : 'отходит'} рядом с «${o.me}»` : `${o.n} ${one ? this.WHY[o.why] : o.why === 'leave' ? 'уходит, вслед могут ударить' : 'под ударом, могут ответить'}`,
      rows: L.map(q => { const a = s.tokens[q.tok]; return { tok: q.tok, n: q.me, im: VT.imgOf(a), c: ring(a), w: q.w, alt: q.alt || [], ref: q.ref, on: 1 }; }), no: off ? 'Понятно' : 'Не бить', yes: 'Ударить',
      run: off ? null : async R => { for (const q of R) { const p = { sid: o.sid, tok: q.tok, ref: q.ref, tg: [o.tid], opp: 1, ms: Anim.diceT, dm: this.wish() }; if (VT.host) await this.go(p, VT.me); else VT.act('atk', p); } } });
  },
});
