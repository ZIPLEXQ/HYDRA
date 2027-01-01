/* Броски и чат. Лента общая с «Комнатой партии»: запись — это её бросок (сервер хранит последние 300) с полем kind:
     нет  — бросок: label, dice [{ f, r, x: отброшена, c: цвет }], mod, total, note
     msg  — сообщение: text, pics: [{ r: картинка, w, h }] (pics.js)
     card — карточка заклинания или предмета: label, sub, text
     ask  — ведущий просит проверку: k (ключ листа), label, q (номер запроса), blind
     grp  — ведущий бросил за всех сам: label, list [[имя, выпало, итог]]
     act  — итог удара: q — ид действия, v — что видно всем (fight.js), by — кто бил; upd — та же карточка после правки, отдельной строкой не показывается
     у ask бывает act: спасбросок от удара. Он только всплывает, а ответ виден в карточке удара
   У всех: char — от чьего имени, a — герой (ид из actors), img — картинка фишки, priv — не всем, to: [pid] — кому ещё видно, re — ответ на запрос q.
   Пока стол открыт только у ведущего, лента живёт в памяти (VT.chat.loc). */
'use strict';

/* ---------- формулы: 2к6+3, 1к20+лов+бм, 4к6в3 (три лучших), 2к20н1 (худшая) и подпись после формулы ---------- */
VT.dice = {
  VAR: { сил: 'mod_str', лов: 'mod_dex', тел: 'mod_con', инт: 'mod_int', мдр: 'mod_wis', хар: 'mod_cha', бм: 'pb', ур: 'lvl' }, STD: [4, 6, 8, 10, 12, 20, 100],
  RX: /\s*([+\-−–]?)\s*(?:(\d{0,3})[кkдd](\d{1,4})(?:(в|н|kh|kl)(\d{0,2}))?|(\d{1,5})|(сил|лов|тел|инт|мдр|хар|бм|ур)(?![а-яё]))/iy,
  parse(s) {
    s = String(s || '').trim().replace(/^\/(?:r|roll|к|бросок)\s+/i, ''); const T = []; let i = 0;
    for (; ;) {
      this.RX.lastIndex = i; const m = this.RX.exec(s); if (!m || (T.length && !m[1])) break; i = this.RX.lastIndex; const sg = /[-−–]/.test(m[1]) ? -1 : 1;
      if (m[3]) { const f = +m[3], n = clamp(+m[2] || 1, 1, 100); if (f < 2) return null; T.push({ s: sg, n, f, ...(m[4] ? { keep: { hi: /в|kh/i.test(m[4]), n: clamp(+m[5] || 1, 1, n) } } : {}) }); } else if (m[6]) T.push({ s: sg, v: +m[6] }); else T.push({ s: sg, v: 0, k: m[7].toLowerCase() });
    }
    const D = T.filter(t => t.f), label = s.slice(i).trim().replace(/^[:,–—-]\s*/, ''); if (!D.length || (label && !/^\s|^[:,]/.test(s.slice(i)) && i) || (label && D.some(t => !this.STD.includes(t.f)))) return null; return { T, label };
  },
  one: p => { const D = p.T.filter(t => t.f); return D.length === 1 && D[0].f === 20 && D[0].n === 1 && !D[0].keep; },
  text: p => p.T.map((t, i) => (t.s < 0 ? '−' : i ? '+' : '') + (t.f ? `${t.n}к${t.f}${t.keep ? (t.keep.hi ? 'в' : 'н') + t.keep.n : ''}` : t.k || t.v)).join(''),
  // кубик, нажатый в панели, дописывается к формуле: кости вперёд, числа в конец
  add(s, f, d) {
    const p = this.parse(s) || (s.trim() ? null : { T: [], label: '' }); if (!p) return null; const t = p.T.find(x => x.f === f && x.s > 0 && !x.keep); if (t) t.n = clamp(t.n + d, 0, 100); else if (d > 0) p.T.push({ s: 1, n: 1, f }); p.T = p.T.filter(x => !x.f || x.n > 0); if (!p.T.some(x => x.f)) return p.label;
    p.T.sort((a, b) => !!b.f - !!a.f); return this.text(p) + (p.label ? ' ' + p.label : '');
  },
  // характеристики берём у своего героя, а у ведущего — у выбранной фишки
  vars(p) { const need = p.T.filter(t => t.k); if (!need.length) return true; const g = VT.bonus.of(VT.host ? VT.selTok() : null); if (!g) return false; for (const t of need) t.v = g(this.VAR[t.k]) || 0; return true; },
  roll(p, adv = '') {
    const out = [], one = adv && this.one(p); let mod = 0, sum = 0;
    for (const t of p.T) {
      if (!t.f) { mod += t.s * t.v; continue; } const n = one ? 2 : t.n, keep = one ? { hi: adv === 'adv', n: 1 } : t.keep, L = Array.from({ length: n }, () => ({ f: t.f, r: 1 + Math.floor(Math.random() * t.f) }));
      if (keep) [...L].sort((a, b) => keep.hi ? b.r - a.r : a.r - b.r).slice(keep.n).forEach(d => { d.x = 1; }); for (const d of L) if (!d.x) sum += t.s * d.r; out.push(...(one ? L.sort((a, b) => !!a.x - !!b.x) : L));
    }
    return { dice: out, mod, total: sum + mod };
  },
  SVG: { 4: '<path d="M12 3.500 22 20.500H2z"/>', 6: '<rect x="3.500" y="3.500" width="17" height="17" rx="2.500"/>', 8: '<path d="M12 1.800 22 12 12 22.200 2 12z"/>', 10: '<path d="M12 1.800 22.200 11 12 22.200 1.800 11z"/>', 12: '<path d="M12 1.800 22.300 9.500 18.300 21.700H5.700L1.700 9.500z"/>', 20: '<path d="M12 1.500l9.300 5.300v10.400L12 22.500l-9.300-5.300V6.800z"/>', 100: '<circle cx="12" cy="12" r="10"/>' },
};
/* прибавка героя или моба: VT.bonus.of(фишка) → функция (ключ листа) → число. Мобов добавляет find.js */
VT.bonus = {
  of(t) { const H = VT.hero, a = t ? VT.actorOf(t) : null; if (!t && H.c) return k => this.sheet(App.R, k); if (a?.char) { const R = calc(normalize(VT.clone(a.char))); return k => this.sheet(R, k); } return (t && this.mob?.(t)) || null; },
  sheet: (R, k) => k === 'pb' || k === 'lvl' ? num(R.val[k] ?? R[k]) || 0 : num(rollVal(R, k)) || 0,
};

/* ================= лента ================= */
VT.chat = {
  to: '', as: false, text: '', adv: '', loc: [], dc: {}, unread: 0, hold: 0, late: new Set(), pops: [], n: 80, re: '', blind: false, hist: Store.load('pg.vtt.rolls', []), hi: -1, q: { dc: null, blind: false, how: 'ask' },
  log() { const L = VT.net.prev ? Room.log : []; return this.loc.length ? [...L, ...this.loc].sort((a, b) => a.at - b.at) : L; },
  me() { return VT.host ? Room.as || (this.as && VT.selTok()?.name) || 'Ведущий' : VT.hero.c?.name || VT.myName(); },
  // to: '' — всем, 'gm' — только ведущему (у ведущего: только себе), [pid, …] — этим игрокам. Ведущий видит всё и всегда
  people() { return Object.entries(VT.w.users).filter(([i]) => i !== VT.me); },
  // адресат ушёл из мира: письмо не должно внезапно стать общим
  check() { if (Array.isArray(this.to)) { const A = this.to.filter(i => VT.w.users[i]); if (A.length !== this.to.length) this.to = A.length ? A : 'gm'; } },
  chips() {
    const t = this.to, A = Array.isArray(t) ? t : [], chip = (v, n, on, o = {}) => `<button class="ch-to${on ? ' on' : ''}${o.off ? ' off' : ''}" data-a="chTo" data-v="${esc(v)}" aria-pressed="${!!on}"${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}${o.sub ? ` data-sub="${esc(o.sub)}"` : ''}>${o.ic ? VT.i(o.ic) : o.c ? `<i style="background:${o.c}"></i>` : ''}<span>${esc(n)}</span></button>`;
    const hero = i => VT.hero.pcs().find(a => a.owner === i)?.name || '';
    return `<div class="ch-tos" role="group" aria-label="Кому">${chip('', 'Всем', t === '')}${VT.host ? '' : chip('gm', 'Ведущий', t !== '', { ic: 'crown', tip: 'Ведущий видит все личные сообщения' })}${this.people().map(([i, u]) => chip(i, u.name || 'Игрок', A.includes(i), { c: VT.color(i), off: !u.on, tip: u.on ? hero(i) : 'Не за столом, прочтёт позже' })).join('')}${VT.host ? `<button class="vi ch-as${t === 'gm' ? ' on' : ''}" data-a="chTo" data-v="gm" data-tip="Только я" data-sub="Скрытые броски и заметки себе" aria-pressed="${t === 'gm'}" aria-label="Только я">${VT.i('hide')}</button><button class="vi ch-as${this.as ? ' on' : ''}" data-a="chAs" data-tip="От лица выбранной фишки" data-sub="${this.as ? 'Включено' : 'Сообщения и броски подпишутся её именем'}" aria-pressed="${!!this.as}" aria-label="От лица выбранной фишки">${VT.i('token')}</button>` : ''}</div>`;
  },
  from: null,   // бросок статблока идёт от имени фишки
  mute: false,  // кубы удара показываем, но в ленту не пишем: там будет карточка итога
  send(r) {
    const F = this.from, t = !F && VT.host && this.as && !VT.hero.c ? VT.selTok() : null; r = { ...r, char: r.char || F?.name || this.me() }; if (F) { if (F.a) r.a = F.a; else if (F.img) r.img = F.img; if (F.by && F.by !== VT.me) r.by = F.by; } else if (VT.hero.c) r.a = VT.hero.id; else if (t) r.img = t.img || VT.letter(t);
    if (r.to) r.priv = true; else if (this.to && r.kind !== 'ask') { r.priv = true; if (this.to !== 'gm') r.to = [...this.to]; }
    if (VT.net.on) Room.send({ t: 'roll', roll: r }); else { this.loc.push({ ...r, id: uid(), pid: VT.me, who: this.me(), at: Date.now() }); VT.emit('log', { t: 'roll', r: this.loc.at(-1) }); }
  },
  // сюда приходит каждый бросок листа и стола (Room.sendRoll). В ленте он появится, когда кубы остановятся
  roll(label, dice, mod, total, note) {
    if (this.mute) return; dice ||= []; const [d, g] = Anim.diceT; this.hold = d ? performance.now() + d + g * Math.min(8, dice.length) + 80 : 0;
    this.send({ label: String(label || 'Бросок').slice(0, 120), dice: dice.slice(0, 60).map(x => ({ f: x.f, r: x.r, ...(x.x || x.col === '#55525c' ? { x: 1 } : /^#[0-9a-f]{6}$/i.test(x.col || '') ? { c: x.col } : {}) })), mod: mod || 0, total, note: String(note || '').slice(0, 200), ...(this.re ? { re: this.re } : {}), ...(this.blind ? { blind: 1, to: [] } : {}) });
  },
  // заметка самому ведущему
  gm(text, o = {}) { const at = this.to; this.to = 'gm'; try { this.send({ kind: 'msg', text, ...o }); } finally { this.to = at; } },
  card(o) { this.send({ kind: 'card', label: String(o.label || '').slice(0, 120), sub: String(o.sub || '').slice(0, 160), text: String(o.text || '').slice(0, 2400) }); },
  say(v = this.text) {
    v = v.trim(); if (!v) return; const p = VT.dice.parse(v);
    if (p) {
      if (!VT.dice.vars(p)) return toast('Выберите фишку героя, чтобы подставить его характеристики'); const f = VT.dice.text(p), r = VT.dice.roll(p, this.adv), D = r.dice.filter(d => d.f === 20), adv = this.adv && VT.dice.one(p) ? `${this.adv === 'adv' ? 'преимущество' : 'помеха'}: ${D[0].r} и ${D[1].r}` : '';
      Anim.dice(p.label || f, r.dice.map(d => d.x ? { ...d, col: '#55525c' } : d), r.mod, r.total, [p.label && f, adv].filter(Boolean).join(', ')); this.hist = [v, ...this.hist.filter(x => x !== v)].slice(0, 20); Store.save('pg.vtt.rolls', this.hist);
    } else this.send({ kind: 'msg', text: v.slice(0, 2000) });
    this.text = this.adv = ''; this.hi = -1;
  },
  seen() { return VT.pref.sideOpen && VT.side.cur === 'feed' && !VT.hero.shown && !document.hidden; },
  came(r) {
    if (r.kind === 'upd') return;
    const w = r.pid === VT.me && !r.kind ? this.hold - performance.now() : 0; if (w > 30) { this.late.add(r.id); setTimeout(() => { this.late.delete(r.id); this.fresh(r); }, w); } else this.fresh(r);
  },
  fresh(r) { if (!VT.on || !VT.w) return; this.newId = r.id; this.newAt = performance.now(); const act = r.kind === 'act'; if ((r.pid !== VT.me || act) && (!this.seen() || (r.kind === 'ask' && r.act))) { if ((r.by || r.pid) !== VT.me && !(r.kind === 'ask' && r.act) && !/:/.test(r.re || '')) this.unread++; if (!/:/.test(r.re || '')) this.pop(r); } if (r.pid === VT.me && r.re) this.unpop(r.re); VT.draw('side'); },
  pop(r) { if ((r.blind && !VT.host || !VT.pref.pops) && r.kind !== 'ask') return; if (VT.hero.shown && r.kind === 'ask' && this.mineAsk(r)) toast([r.label, r.sub].filter(Boolean).join(': '), { label: 'Бросить', run: () => this.answer(r.id) }); const x = { r, at: performance.now() }; this.pops.push(x); if (this.pops.length > 4) this.pops.shift(); VT.draw('pops'); setTimeout(() => { this.pops = this.pops.filter(y => y !== x); VT.draw('pops'); }, r.kind === 'ask' ? 60000 : r.kind ? 8000 : 5500); },
  unpop(q) { this.pops = this.pops.filter(x => x.r.q !== q && x.r.id !== q); VT.draw('pops'); },
  focus() { if (!VT.w) return; if (VT.hero.shown) VT.hero.close(); if (VT.pref.side !== 'feed' || !VT.pref.sideOpen) VT.side.open('feed'); this.caret(); },
  // курсор всегда в конец: после перерисовки поле новое, и без этого текст печатался бы в начало
  caret() { setTimeout(() => { const e = $('.ch-in textarea'); if (!e) return; const at = document.activeElement !== e; e.focus({ preventScroll: true }); if (at) e.setSelectionRange(e.value.length, e.value.length); }, 30); },
  reset() { this.loc = []; this.pops = []; this.dc = {}; this.unread = 0; this.text = this.adv = ''; this.to = VT.host && VT.pref.hideRolls ? 'gm' : ''; this.as = false; VT.pics.L = []; this.n = 80; this.late.clear(); VT.draw('pops'); },

  /* ---------- проверка по просьбе ведущего ---------- */
  mineAsk(r) { return !VT.host && VT.hero.c && (!r.to?.length || r.to.includes(VT.me)); },
  answers(q) { return this.log().filter(x => x.re === q && !this.late.has(x.id)); },
  answer(id) { const r = this.log().find(x => x.id === id); if (!r || !this.mineAsk(r) || this.log().some(x => x.re === r.q && x.pid === VT.me)) return; if (r.act) return VT.fight.answer(r); this.re = r.q; if (r.blind) { this.blind = true; document.documentElement.classList.add('vt-blind'); setTimeout(() => document.documentElement.classList.remove('vt-blind'), 4500); toast('Бросок ушёл ведущему'); } try { ACTS.chk({ dataset: { k: r.k, n: r.label } }); } finally { this.re = ''; this.blind = false; } this.unpop(r.q); },
  who() { const s = VT.sels().map(t => VT.actorOf(t)).filter(a => a?.char); return s.length ? s : VT.hero.pcs().filter(a => a.char && a.owner); },
  request(k, label) {
    const q = this.q, W = this.who(), T = VT.sels().length ? VT.sels() : null;
    if (q.how === 'self') {
      const list = (T || W.map(a => ({ actor: a.id, name: a.name, n: 1 }))).map(t => { const g = VT.bonus.of(t); if (!g) return null; const r = 1 + Math.floor(Math.random() * 20); return [t.name || 'Без имени', r, r + g(k)]; }).filter(Boolean); if (!list.length) return toast('Не за кого бросать: выберите фишки'); const at = this.to; this.to = 'gm'; const id = uid(); if (q.dc) this.dc[id] = q.dc; this.send({ kind: 'grp', label, list, q: id }); this.to = at; return;
    }
    const all = VT.hero.pcs().filter(a => a.char && a.owner), to = [...new Set(W.filter(a => a.owner).map(a => a.owner))]; if (!to.length) return toast('За столом пока нет игроков с героями'); const id = uid(); if (q.dc) this.dc[id] = q.dc; this.send({ kind: 'ask', k, label, q: id, ...(q.blind ? { blind: 1 } : {}), ...(W.length < all.length ? { to } : {}) });
  },
};

/* ---------- одна запись ---------- */
VT.chat.R = {
  IMG: /^(a:[0-9a-f]{24}|i:[\w.-]{1,40}(:#[0-9a-f]{6})?|t:[^"'<>&:]{1,4}(:#[0-9a-f]{6})?)$/i,
  who(r) {
    const z = VT.host && r.kind === 'act' && VT.fight.acts.get(r.q); if (z?.hid) r = { ...r, char: z.name, img: z.img }; const a = VT.w.actors[r.a], gm = r.pid === VT.gmId(), by = gm && r.by ? r.by : r.pid, im = a ? a.img || VT.letter({ name: a.name, side: 'pc' }) : this.IMG.test(r.img || '') ? r.img : ''; return { name: r.char || r.who || 'Игрок', col: VT.color(by), pic: im ? VT.assets.tag(im) : gm ? VT.i('crown') : `<b>${esc((r.char || r.who || '?')[0].toUpperCase())}</b>` };
  },
  n: v => String(v ?? '').replace('-', '−'),
  die: d => { const f = +d.f || 0, r = +d.r || 0; return `<i class="dd d${VT.dice.STD.includes(f) ? f : 'x'}${d.x ? ' x' : ''}${f === 20 && !d.x ? r === 20 ? ' c' : r === 1 ? ' f' : '' : ''}"${/^#[0-9a-f]{6}$/i.test(d.c || '') ? ` style="--dc:${d.c}"` : ''}>${r}</i>`; },
  crit(r) { const D = (r.dice || []).filter(d => d.f === 20 && !d.x); return D.length === 1 ? D[0].r === 20 ? ' crit' : D[0].r === 1 ? ' fail' : '' : ''; },
  link: s => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`),
  body(r) {
    const C = VT.chat;
    if (r.kind === 'msg') return `${r.text ? `<p class="ch-m">${this.link(r.text)}</p>` : ''}${VT.pics.html(r)}`;
    if (r.kind === 'act') return VT.fight.html(r);
    if (r.kind === 'card') { const on = OPEN.has('ch' + r.id); return `<div class="ch-c${on ? ' on' : ''}"><button data-a="chOpen" data-v="${esc(r.id)}"${r.text ? '' : ' disabled'}><b>${esc(r.label)}</b><small>${esc(r.sub)}</small>${r.text ? VT.i('down') : ''}</button>${on ? `<p>${esc(r.text)}</p>` : ''}</div>`; }
    if (r.kind === 'grp') { const dc = C.dc[r.q]; return `<div class="ch-g"><b>${esc(r.label)}${dc ? `<em>СЛ ${dc}</em>` : ''}</b>${(r.list || []).map(([n, d, t]) => `<span class="${dc ? t >= dc ? 'ok' : 'no' : ''}"><u>${esc(n)}</u><small>${+d || 0}</small><b>${this.n(+t || 0)}</b></span>`).join('')}</div>`; }
    if (r.kind === 'ask') {
      const A = C.answers(r.q), dc = C.dc[r.q], my = A.find(x => x.pid === VT.me), H = VT.hero.pcs().filter(a => a.owner && (!r.to?.length || r.to.includes(a.owner))), nm = `<b>${esc(r.label)}${dc ? `<em>СЛ ${dc}</em>` : ''}</b>`;
      const list = VT.host || (!r.blind && A.length) ? H.map(a => { const x = A.find(y => y.pid === a.owner); return VT.host || x ? `<span class="${x && dc ? x.total >= dc ? 'ok' : 'no' : ''}"><u>${esc(a.name)}</u>${x ? (x.dice || []).slice(0, 4).map(this.die).join('') : ''}<b>${x ? this.n(x.total) : '…'}</b></span>` : ''; }).join('') : '';
      return `<div class="ch-g ask">${nm}${list}${C.mineAsk(r) ? my ? (r.blind ? '<small>Ваш бросок ушёл ведущему</small>' : '') : `<button class="vb sm pri" data-a="chAns" data-v="${esc(r.id)}">${VT.i('d20')}Бросить ${sg(num(rollVal(App.R, r.k)) || 0)}</button>` : ''}</div>`;
    }
    if (r.blind && !VT.host) return `<div class="ch-x"><div><b class="ch-l">${esc(r.label)}</b><small>Бросок вслепую: итог знает ведущий</small></div><span class="ch-t">?</span></div>`;
    const D = r.dice || [], n = Number(r.total); return `<div class="ch-x${this.crit(r)}${/урон$/i.test(r.label || '') ? ' dm' : ''}"><div><b class="ch-l">${esc(r.label)}</b><div class="ch-d">${D.slice(0, 16).map(this.die).join('')}${D.length > 16 ? `<span>и ещё ${D.length - 16}</span>` : ''}${+r.mod ? `<span>${r.mod > 0 ? '+' : '−'}${Math.abs(+r.mod)}</span>` : ''}</div>${r.note ? `<small>${esc(String(r.note).replace(/ · /g, ', '))}</small>` : ''}</div><button class="ch-t" data-a="chApply" data-n="${n || 0}" data-menu data-tip="Применить к фишкам">${esc(this.n(r.total))}</button></div>`;
  },
  row(r, p) {
    const C = VT.chat, W = this.who(r), t = new Date(r.at), tm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), same = p && p.pid === r.pid && p.char === r.char && (p.by || '') === (r.by || '') && !!p.priv === !!r.priv && String(p.to || '') === String(r.to || '') && r.at - p.at < 12e4 && p.kind !== 'ask' && r.kind !== 'ask', day = !p || new Date(p.at).toDateString() !== t.toDateString(), to = (r.to || []).filter(x => x !== VT.gmId()).sort((a, b) => (b === VT.me) - (a === VT.me)).map(x => x === VT.me ? 'вам' : VT.w.users[x]?.name).filter(Boolean), re = r.pid !== VT.me && (r.pid === VT.gmId() || VT.w.users[r.pid]);
    return `${day && (p || t.toDateString() !== new Date().toDateString()) ? `<h6 class="ch-day">${t.toDateString() === new Date().toDateString() ? 'Сегодня' : t.toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</h6>` : ''}<article class="ch-r${same && !day ? ' same' : ''}${r.priv ? ' priv' : ''}${r.id === C.newId && performance.now() - C.newAt < 400 ? ' new' : ''}" style="--c:${W.col}">${same && !day ? '' : `<span class="ch-av">${W.pic}</span><header>${re ? `<button class="ch-nm" data-a="chRe" data-v="${esc(r.id)}" data-tip="Ответить лично">${esc(W.name)}</button>` : `<b>${esc(W.name)}</b>`}${r.priv ? `<em>${VT.i('hide')}${r.kind === 'ask' || to.length ? esc(to.join(', ')) : r.pid === VT.gmId() ? 'скрыто' : VT.host ? 'вам' : 'ведущему'}</em>` : ''}<time>${tm}</time></header>`}${this.body(r)}</article>`;
  },
};

/* ---------- панель ---------- */
VT.panels ||= {};
VT.panels.feed = {
  n: 'Броски и чат', i: 'chat', o: 1.5, full: true, badge: () => VT.chat.unread > 9 ? '9+' : VT.chat.unread || '',
  head: () => VT.host && VT.chat.log().length ? `<button class="vi" data-a="chClear" data-tip="Очистить ленту" aria-label="Очистить ленту">${VT.i('trash')}</button>` : '',
  draw() {
    const C = VT.chat, U = VT.ui; C.check(); if (C.seen()) C.unread = 0; if (C.seen() && C.pops.length) { C.pops = []; VT.draw('pops'); } const Q = new Set(), all = C.log().filter(r => { if (r.kind === 'upd') return false; if (r.kind === 'act' && r.pid !== VT.gmId()) return false; if (r.kind === 'ask') { if (r.pid !== VT.gmId()) return false; Q.add(r.q); if (r.act) return false; } return !C.late.has(r.id) && !(r.re && Q.has(r.re)); }), L = all.slice(-C.n), pic = VT.pics.L.length, f = pic ? null : VT.dice.parse(C.text), cnt = n => f?.T.filter(t => t.f === n && t.s > 0).reduce((a, t) => a + t.n, 0) || 0, priv = C.to !== '';
    return `<div class="vs-b ch-list" data-sc="feed" data-end>${all.length > L.length ? `<button class="vb sm ch-more" data-a="chMore">Показать раньше</button>` : ''}${L.map((r, i) => C.R.row(r, L[i - 1])).join('') || U.empty('d20', 'Здесь появятся броски и сообщения всего стола.')}</div>
      <div class="ch-f${priv ? ' priv' : ''}" data-scope data-of="chat"><div class="ch-ds">${VT.dice.STD.map(n => `<button class="ch-die${cnt(n) ? ' on' : ''}" data-a="chDie" data-r="chDieL" data-v="${n}" data-tip="к${n}" data-sub="Щелчок добавляет кость, правый щелчок убирает, с Shift сразу бросает" aria-label="к${n}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${VT.dice.SVG[n]}</svg><b class="d${n}">${n === 100 ? '%' : n}</b>${cnt(n) ? `<i>${cnt(n)}</i>` : ''}</button>`).join('')}${VT.host ? `<button class="vi" data-a="chAsk" data-menu data-tip="Попросить проверку" data-sub="Навык или спасбросок: игрокам придёт кнопка «Бросить»" aria-label="Попросить проверку">${VT.i('ask')}</button>` : ''}</div>
      ${f && VT.dice.one(f) ? U.seg('adv', [['dis', 'Помеха'], ['', 'Обычный'], ['adv', 'Преимущество']], C.adv) : ''}
      ${C.chips()}${VT.pics.strip()}
      <div class="ch-in"><button class="vi" data-a="chImg" data-tip="Картинка" data-sub="Можно бросить файл сюда или вставить Ctrl+V" aria-label="Картинка">${VT.i('image')}</button><textarea class="vf" rows="1" data-f="chat" data-enter="chSend" data-kd="chKey" data-set="text" data-live maxlength="2000" placeholder="${pic ? 'Подпись к картинке' : VT.host && C.to === 'gm' ? 'Увидите только вы' : 'Сообщение или 2к6+3'}" aria-label="Сообщение или формула">${esc(C.text)}</textarea><button class="vb${f ? ' pri' : ''}" data-a="chSend" data-tip="${f ? 'Бросить' : 'Отправить'}" data-key="Enter" aria-label="${f ? 'Бросить' : 'Отправить'}">${VT.i(f ? 'd20' : 'send')}</button></div></div>`;
  },
};
VT.ui.setters.chat = (k, v, live) => { const C = VT.chat; if (k === 'adv') { C.adv = v; VT.draw('side'); C.caret(); return; } const was = JSON.stringify(VT.dice.parse(C.text)?.T.filter(t => t.f)); C.text = v; if (was !== JSON.stringify(VT.dice.parse(v)?.T.filter(t => t.f)) || !live) VT.draw('side'); };
Object.assign(VT.ui.A, {
  chSend() { const e = $('.ch-in textarea'); if (e) VT.chat.text = e.value; if (VT.pics.L.length) VT.pics.send(); else VT.chat.say(); VT.ui.put('chat', VT.chat.text); VT.draw('side'); VT.chat.caret(); },
  // стрелка вверх в пустом поле возвращает прошлые формулы
  chKey(t, e) { const C = VT.chat; if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; if (t.value && C.hi < 0) return; const i = C.hi + (e.key === 'ArrowUp' ? 1 : -1); if (i >= C.hist.length) return e.preventDefault(); e.preventDefault(); C.hi = Math.max(-1, i); C.text = C.hist[C.hi] || ''; VT.ui.put('chat', C.text); VT.draw('side'); },
  chDie(b, e) { const C = VT.chat, f = +b.dataset.v; if (e?.shiftKey) return C.say('к' + f); const s = VT.dice.add(C.text, f, 1); if (s === null) { const t = C.text; C.say('к' + f); C.text = t; return; } C.text = s; VT.ui.put('chat', s); VT.draw('side'); C.caret(); },
  chDieL(b) { const C = VT.chat, s = VT.dice.add(C.text, +b.dataset.v, -1); if (s == null) return; C.text = s; VT.ui.put('chat', s); VT.draw('side'); },
  chMore() { VT.chat.n += 120; VT.draw('side'); }, chOpen(b) { const k = 'ch' + b.dataset.v; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); VT.draw('side'); }, chAns(b) { VT.chat.answer(b.dataset.v); }, chPop() { VT.chat.pops = []; VT.draw('pops'); VT.side.open('feed'); },
  // щелчок по имени добавляет адресата, ещё один убирает
  chTo(b) { const C = VT.chat, v = b.dataset.v; if (v === '' || v === 'gm') C.to = v; else { const A = Array.isArray(C.to) ? C.to : [], n = A.includes(v) ? A.filter(x => x !== v) : [...A, v]; C.to = n.length ? n : VT.host ? '' : 'gm'; } VT.draw('side'); C.caret(); },
  chAs() { const C = VT.chat; C.as = !C.as; VT.draw('side'); C.caret(); },
  // ответ: автору, а если писали нескольким, то и остальным
  chRe(b) { const C = VT.chat, r = C.log().find(x => x.id === b.dataset.v); if (!r) return; const A = [...new Set([r.pid, ...(r.priv ? r.to || [] : [])])].filter(i => i !== VT.me && i !== VT.gmId() && VT.w.users[i]); C.to = A.length ? A : 'gm'; VT.draw('side'); C.caret(); },
  async chClear() { if (!await VT.ui.ask('Очистить ленту у всех?', 'Броски и сообщения этого стола исчезнут. Вернуть их будет нельзя.', { ok: 'Очистить', danger: true })) return; VT.chat.loc = []; if (VT.net.on) Room.send({ t: 'clear' }); VT.draw('side'); },
  // итог броска → урон или лечение выбранным фишкам
  chApply(b) {
    const n = Math.abs(Math.trunc(+b.dataset.n || 0)), S = VT.stage, T = (VT.host && S.targets.size ? [...S.targets].map(i => VT.s?.tokens[i]) : VT.host ? VT.sels() : VT.myToks()).filter(t => t?.hp); if (!n) return; const nm = T.slice(0, 3).map(t => t.name || 'Без имени').join(', ') + (T.length > 3 ? ` и ещё ${T.length - 3}` : ''), h = Math.floor(n / 2), dis = !T.length;
    VT.ui.drop(b, () => `<div class="ch-ap"><small>${T.length ? esc(nm) : 'Выберите фишки или отметьте цели'}</small></div>${VT.ui.items([['swords', `Урон ${n}`, 'hp', { v: -n, dis }], ['swords', `Половина: ${h}`, 'hp', { v: -h, dis: dis || !h }], ['swords', `Двойной: ${n * 2}`, 'hp', { v: -n * 2, dis }], ['heart', `Лечение ${n}`, 'hp', { v: n, dis }], ['shield', `Временные хиты ${n}`, 'tmp', { dis }]])}`, { hp: x => { const d = +x.dataset.v; VT.act('hp', { list: T.map(t => ({ id: t.id, d })), undo: d < 0 ? 'урон' : 'лечение' }); }, tmp: () => VT.act('hp', { list: T.map(t => ({ id: t.id, tmp: n })), undo: 'временные хиты' }) }, { right: true, w: 230 });
  },
  chAsk(b) {
    const C = VT.chat, q = C.q, U = VT.ui, W = C.who(), S = VT.sels(), g = (L, p, cls) => `<div class="${cls}">${L.map(x => `<button data-a="go" data-v="${p + x.k}" data-n="${esc(x.n)}"${p === 'save_' ? ' data-s="1"' : ''}>${esc(cls === 'ch-qs' ? x.n : x.s)}</button>`).join('')}</div>`, who = q.how === 'self' && S.length ? S.map(t => t.name) : W.map(a => a.name);
    VT.ui.drop(b, () => `<div class="vm-p ch-q"><h5>Проверка</h5>${U.seg('how', [['ask', 'Попросить игроков'], ['self', 'Бросить самому']], q.how)}<small>${who.length ? esc(who.slice(0, 5).join(', ')) : q.how === 'self' ? 'Выберите фишки на карте' : 'За столом пока нет героев с игроками'}${S.length || !who.length ? '' : '. Чтобы позвать не всех, выберите их фишки'}</small><div class="ch-q2">${U.num('dc', q.dc, 'Сложность', '', { ph: 'любая' })}${q.how === 'ask' ? U.sw('blind', q.blind, 'Вслепую') : ''}</div><h6>Навыки</h6>${g([...SKILLS].sort((a, z) => a.n.localeCompare(z.n, 'ru')), 'sk_', 'ch-qs')}<h6>Спасбросок</h6>${g(ABILS, 'save_', 'ch-qa')}<h6>Характеристика</h6>${g(ABILS, 'mod_', 'ch-qa')}</div>`,
      { go: x => { C.request(x.dataset.v, (x.dataset.s ? 'Спасбросок: ' : x.dataset.v.startsWith('mod_') ? 'Проверка: ' : '') + x.dataset.n); } }, { up: true, w: 330, set(k, v) { q[k] = v; this.draw(); } });
  },
});
VT.ui.D.pops = () => VT.w && VT.chat.pops.length && !VT.hero.shown ? VT.chat.pops.filter(p => !p.r.act || VT.fight.due(p.r)).map(({ r, at }) => { const R = VT.chat.R, W = R.who(r), ask = r.kind === 'ask' && VT.chat.mineAsk(r), pic = VT.pics.of(r)[0]; return `<div class="ch-p vp${performance.now() - at < 200 ? ' new' : ''}${r.priv ? ' priv' : ''}${R.crit(r)}" style="--c:${W.col}"${ask ? '' : pic ? ` data-a="chPic" data-v="${esc(r.id)}"` : ` data-a="chPop"`}><span class="ch-av">${W.pic}</span><div><b>${esc(ask ? r.label : W.name)}</b><small>${esc(ask ? r.sub || 'Ведущий просит проверку' : r.kind === 'msg' ? (r.text || 'Картинка').slice(0, 140) : r.kind === 'act' ? [r.label, VT.fight.line(VT.fight.of(r).v)].filter(Boolean).join('. ') : r.label)}</small></div>${ask ? `<button class="vb sm pri" data-a="chAns" data-v="${esc(r.id)}">${VT.i('d20')}Бросить ${sg(num(rollVal(App.R, r.k)) || 0)}</button>` : pic ? `<span class="ch-pp">${VT.assets.tag(pic.r)}</span>` : r.kind ? '' : `<em>${esc(R.n(r.total))}</em>`}</div>`; }).join('') : '';
VT.sub('log', o => { if (!VT.on || !VT.w) return; if (o.t === 'roll') VT.chat.came(o.r); else { if (o.t === 'cleared') { VT.chat.unread = 0; VT.chat.pops = []; VT.draw('pops'); } VT.draw('side'); } });
VT.sub('world', () => { const C = VT.chat; if (C.wid !== VT.w?.id) { C.wid = VT.w?.id; C.reset(); } });
/* сотворённое заклинание видно всему столу: название и описание карточкой */
// а если бой считает сам, вместо описания придёт карточка удара (aim.js)
{ const f = castSpell; castSpell = function (c, s) { const r = f(c, s); if (r !== false && VT.on && VT.hero.c === c) VT.chat.card({ label: s.name, sub: [num(s.lvl) ? s.lvl + ' круг' : 'заговор', VT.hero.P.time(s.time || 'action'), s.range].filter(Boolean).join(', '), text: s.desc }); return r; }; }
