/* =========================================================================
   Редактор мобов: слева числа и способности, справа живой статблок.
   MobEdit.open(моб | null, { save, note }) → Promise(сохранённый моб | null)
   MobEdit.import(файлы?) → окно переноса из Master's Grimoire и наборов HYDRA (вторая половина файла)
   Числа связаны: бонус атаки, Сл и урон помнят свою характеристику (by) и меняются вместе с ней и с опасностью.
   Способность правится и текстом, и числами: текст разбирает js/mobparse.js, обратно собирает libMon.text.
   Грузится по требованию (js/vtt.js), лист персонажа его не ждёт.
   ========================================================================= */
window.MobEdit = (() => {
  'use strict';
  const P = MobParse, L = libMon, { ABK, ABG, ABN, SKN, SIZE, SORD, TYPES, CRS } = L, ABS = P.ABS;
  P.text = L.text;
  const low = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[’`]/g, "'").trim(), jsn = x => JSON.parse(JSON.stringify(x)), sgn = n => (n < 0 ? '−' : '+') + Math.abs(n), cap = s => s ? s[0].toUpperCase() + s.slice(1) : '', nice = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const num = (v, d = null) => { const x = parseInt(String(v ?? '').replace(/[−–]/g, '-').replace(/[^\d-]/g, ''), 10); return isNaN(x) ? d : x; }, pl = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;
  // заклинания библиотеки: по русскому и английскому имени
  let SPL = null; const spellMap = () => { if (SPL?.size) return SPL; SPL = new Map(); for (const l of [window.LIB, window.LIB24]) for (const s of l?.spells || []) { SPL.set(low(s.name), s); if (s.en) SPL.set(low(s.en), s); } return SPL; };
  P.spells.find = n => { const s = spellMap().get(low(n)); return s ? { id: s.id, en: s.en, name: s.name } : null; };

  /* ---------- значки ---------- */
  const IC = {
    sound: '<path d="M4 10v4h3l5 4V6l-5 4z"/><path d="M15.500 9.500a4 4 0 0 1 0 5M18 7a8 8 0 0 1 0 10"/>', mind: '<path d="M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1 6 6 8 8 0 0 1-8-1.500"/>', force: '<path d="M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z"/><path d="M12 8l3.500 2v4L12 16l-3.500-2v-4z"/>',
    pierce: '<path d="M4.500 19.500 18.500 5.500M18.500 5.500h-5M18.500 5.500v5"/><path d="m4.500 15.500 4 4"/>', slash: '<path d="M4 15C9 13 14 9 17 4M7 20C12 17.500 17 12.500 20 7"/>', bash: '<path d="M6 4h9l3 3v4H6z"/><path d="M10 11v9M14 11v9M10 20h4"/>',
    walk: '<path d="M8.700 4.300c.1 3 1.500 4.600 3.600 4.600h1.600c.6 0 1 .2 1.300.8l2.700 5.100c.3.600.700.900 1.200 1.100l2 .8c1 .4 1.400 1.100 1.400 2 0 .9-.7 1.500-1.600 1.500h-5.300c-.9 0-1.600-.2-2.300-.7L3.400 12c-.8-.6-.8-1.500-.2-2.100l.9-.8c0-2.300 1.500-4.200 4.600-4.800Z"/><path d="M4.100 9.300 16 17.300c.5.3.9.4 1.500.4h4.800M11.700 8.800l3 5.300c.5 1 1.200 1.300 2.200 1.300h1.500M13.700 10.900l2.200-.6M14.800 13l2.200-.6M8.600 12l1.700-.9M1.700 15.700h3.600M4.400 18h2.500M9 20.200h4"/>', fly: '<path d="M3 17c1-8 7-12.500 18-13-1.500 2.500-1.500 4-1 6-2.500 0-3.500.500-4.500 2-2-.300-3.500.300-4.500 2-2.500 0-5 1-8 3Z"/>', swim: '<path d="M2 8c2.500 0 2.500 2 5 2s2.500-2 5-2 2.500 2 5 2 2.500-2 5-2M2 15c2.500 0 2.500 2 5 2s2.500-2 5-2 2.500 2 5 2 2.500-2 5-2"/>', climb: '<path d="M3 20h18L14 5l-3.500 6L8 8z"/><path d="M11 20v-4h3v4"/>', burrow: '<path d="M3 9h5l2 4h4l2-4h5"/><path d="M10 17l2 3 2-3M12 13v7"/>',
    dark: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z"/>', blind: '<path d="M3 3l18 18"/><path d="M10 5.700c7-1.200 12 6.300 12 6.300a19 19 0 0 1-3.300 3.900M6 7.500C3.500 9.500 2 12 2 12s3.600 6.500 10 6.500c1.500 0 2.900-.400 4.100-.900"/>', tremor: '<path d="M2 12h4l2-6 4 12 3-9 2 3h5"/>', true: '<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><path d="m12 8.500 1.100 2.400 2.600.300-1.900 1.800.500 2.600L12 14.300l-2.300 1.300.500-2.600-1.900-1.800 2.600-.300z"/>',
    undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>', redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12"/>', grip: '<path d="M9 6h.010M15 6h.010M9 12h.010M15 12h.010M9 18h.010M15 18h.010"/>', scale: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', wand2: '<path d="M4 20 15 9M17 3v4M15 5h4M20 10v3M18.500 11.500h3M9 4v2M8 5h2"/>', paste: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.500h6V4M9 11h6M9 15h4"/>', file: '<path d="M6 2.500h8l5 5V21.500H6z"/><path d="M14 2.500v5h5"/>',
  };
  const i = (n, c = '') => IC[n] ? `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>` : ic(n, 'i ' + c);
  const DIC = { 'огонь': 'fire', 'холод': 'snow', 'электричество': 'bolt', 'звук': 'sound', 'кислота': 'drop', 'яд': 'flask', 'некротический': 'skull', 'излучение': 'sun', 'психический': 'mind', 'силовое поле': 'force', 'колющий': 'pierce', 'рубящий': 'slash', 'дробящий': 'bash' }, DTS = P.DT;
  const KN = { trait: ['Особенности', 'Особенность', 'star'], action: ['Действия', 'Действие', 'swords'], bonus: ['Бонусные действия', 'Бонусное действие', 'bolt'], reaction: ['Реакции', 'Реакция', 'shield'], legendary: ['Легендарные действия', 'Легендарное действие', 'crown'], lair: ['Действия логова', 'Действие логова', 'castle'] }, KS = Object.keys(KN);
  const MARKS = ['recharge', 'rechargeRest', 'perDay', 'perDayLair', 'cost', 'lvl', 'conc', 'when', 'only'], ALIGN = ['', 'законно-добрый', 'нейтрально-добрый', 'хаотично-добрый', 'законно-нейтральный', 'нейтральный', 'хаотично-нейтральный', 'законно-злой', 'нейтрально-злой', 'хаотично-злой', 'без мировоззрения', 'любое мировоззрение'];
  const SHAPE = { '': 'своими словами', cone: 'каждый в конусе', line: 'каждый на линии', emanation: 'каждый вокруг моба', cube: 'каждый в кубе', sphere: 'каждый в сфере', cylinder: 'каждый в цилиндре' };

  /* ---------- числа ---------- */
  const mod = P.mod, hd = s => { const m = /^(\d+)к(\d+)([+-]\d+)?$/.exec(s || ''); return m ? { n: +m[1], d: +m[2], b: +(m[3] || 0) } : null; }, hs = (n, d, b) => `${n}к${d}${b ? (b > 0 ? '+' : '-') + Math.abs(b) : ''}`;
  const mods = m => { const r = {}; for (const a of ABS) r[a] = mod(m.ab[a]); return r; }, dsum = a => (a || []).reduce((s, d) => s + (+d.avg || 0), 0), dieOf = m => P.DIE[m.size[0]] || 8;
  const dice = s => { const t = P.tidy(String(s || '')).replace(/\s/g, ''), m = t.match(/(\d+)к(\d+)([+-]\d+)?/); if (m) { const d = hs(+m[1], +m[2], +(m[3] || 0)); return { avg: P.avg(d), dice: d }; } const n = num(t); return n == null ? null : { avg: Math.max(0, n) }; };
  // урон за ход: мультиатака или лучшее действие без перезарядки. null, если мультиатака описана словами
  function dpr(E) {
    const A = E.filter(e => e.kind === 'action'), hit = e => e ? e.atk ? dsum(e.dmg) : dsum(e.save?.dmg) : 0, by = n => A.find(e => low(noBr(e.name)) === low(noBr(n))), mu = A.find(e => e.multi || e.multiAny); let best = 0;
    for (const e of A) if (!e.recharge && !e.perDay) best = Math.max(best, hit(e)); if (mu?.multiAny) best = Math.max(best, mu.multiAny.n * Math.max(0, ...mu.multiAny.of.map(n => hit(by(n))))); if (mu?.multi) best = Math.max(best, mu.multi.reduce((s, x) => { const e = by(x.name); return s + (x.n || 1) * (e?.recharge ? 0 : hit(e)); }, 0));
    return !mu && A.some(e => /мультиатак/i.test(e.name)) ? null : Math.round(best);
  }
  // обычные числа для опасности: по мобам 2024 года этой и соседних опасностей
  let NORM = null;
  function norm(cr) {
    if (!NORM) {
      NORM = {}; const src = L.all().filter(m => m.ed === '2024' && !m.mine && !m.swarm).map(m => { const A = m.actions, h = A.filter(e => e.atk).map(e => e.atk.hit), d = A.filter(e => e.save).map(e => e.save.dc), p = dpr(A); return { i: CRS.indexOf(m.cr), ac: m.ac, hp: m.hp.avg, hit: h.length ? Math.max(...h) : null, dc: d.length ? Math.max(...d) : null, dpr: p || null }; });
      CRS.forEach((c, n) => { const o = NORM[c] = {}; for (const k of ['ac', 'hp', 'hit', 'dc', 'dpr']) { let s = 0, w = 0; for (const x of src) if (x[k] != null) { const g = Math.exp(-((x.i - n) ** 2) / (n > 14 ? 3.5 : .7)); s += g * x[k]; w += g; } o[k] = w ? Math.round(s / w) : 0; } if (n) for (const k in o) o[k] = Math.max(o[k], NORM[CRS[n - 1]][k]); });
    }
    return NORM[cr] || NORM['1'];
  }

  /* ---------- рабочая копия: одна лента способностей E, у каждой свой ключ _k ---------- */
  const COL = m => TYPES[m.type]?.[1] || '#66788a';
  function take(mob) {
    const { img, art, mine, at, found, ...o } = mob, m = jsn(o); for (const e of [...m.traits || [], ...m.actions || []]) delete e.desc; const f = L.fix(m); delete f._q;
    m.E = [...m.traits.map(e => ({ ...e, kind: 'trait' })), ...m.actions]; delete m.traits; delete m.actions; for (const e of m.E) { delete e.desc; e._k = uid(); } for (const e of m.E) infer(m, e); return m;
  }
  const blank = () => take({ name: '', en: '', ed: '2024', size: ['M'], type: 'Гуманоид', cr: '1', xp: 200, pb: 2, ac: 13, hp: { avg: 27, dice: '6к8' }, speed: { walk: 30 }, token: { icon: 'character', color: COL({ type: 'Гуманоид' }) } });
  function rec(m) { const { E, ...o } = m, c = e => { const { _k, lost, ...r } = e; return r; }, r = jsn({ ...o, traits: E.filter(e => e.kind === 'trait').map(c), actions: E.filter(e => e.kind !== 'trait').map(c) }); if (!r.actions.some(e => e.kind === 'legendary')) delete r.legendary; else r.legendary ||= { n: 3 }; return r; }
  const back = (label = 'Вернуть') => { const s = S, at = S.pos; return { label, run: () => { if (S !== s) return; if (S.pos === at) step(-1); else toast('После этого уже были правки. Отменить их по одной: Ctrl+Z'); } }; };
  const empty = m => !m.name.trim() && !m.E.length;
  // к какой характеристике привязаны числа: 7 = 3 + 4 от Силы
  function infer(m, e) {
    const M = mods(m), pb = m.pb, a = e.atk, d0 = e.dmg?.[0], b0 = hd(d0?.dice)?.b ?? null;
    if (a && !a.by) { const c = (a.mode === 'ranged' ? ['dex', 'str', 'cha', 'int', 'wis', 'con'] : ['str', 'dex', 'cha', 'int', 'wis', 'con']).filter(x => M[x] + pb === a.hit); a.by = c.find(x => M[x] === b0) || c[0]; if (!a.by) delete a.by; }
    if (a?.by && b0 != null && !d0.by && b0 === M[a.by]) d0.by = a.by;
    const s = e.save; if (s && !s.by && !(a && s)) { const c = ['con', 'str', 'dex', 'cha', 'wis', 'int'].filter(x => 8 + pb + M[x] === s.dc); if (c.length) s.by = c[0]; }
  }
  const eOf = k => S.m.E.find(e => e._k === k), ctx = () => ({ name: S.m.name.trim() || 'Существо', mods: mods(S.m), pb: S.m.pb, leg: S.m.legendary?.n || 3 });
  const plain = e => L.text(e).replace(/\[\[[^|\]]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');

  /* ---------- связи: что посчитано из чего, до правки (rel) и после неё (tie) ---------- */
  function rel(m) {
    const M = mods(m), pb = m.pb, one = x => x === 0 ? 0 : x === pb ? 1 : x === 2 * pb ? 2 : { x }, r = { M, pb, d: dieOf(m), sv: {}, sk: {}, init: one(m.init - M.dex), pp: m.senses.pp - 10 - (m.sk.perception ?? M.wis), esc: {} };
    for (const a of ABS) r.sv[a] = one(m.save[a] - M[a]); for (const k in m.sk) r.sk[k] = one(m.sk[k] - M[P.SKA[k]] || 0); for (const e of m.E) if (e.escape) r.esc[e._k] = ['str', e.atk?.by, 'dex', 'con'].find(a => a && 8 + pb + M[a] === e.escape); return r;
  }
  function tie(m, r) {
    const M = mods(m), pb = m.pb, dp = pb - r.pb, back = x => x?.x != null ? x.x : (x || 0) * pb, D = a => a ? M[a] - r.M[a] : 0;
    for (const a of ABS) if (dp || D(a)) m.save[a] = M[a] + back(r.sv[a]); for (const k in r.sk) if (k in m.sk && (dp || D(P.SKA[k]))) m.sk[k] = M[P.SKA[k]] + back(r.sk[k]); if (dp || D('dex')) m.init = M.dex + back(r.init); if (!r.pp) m.senses.pp = 10 + (m.sk.perception ?? M.wis);
    const h = hd(m.hp.dice), die = dieOf(m); if (h) { if (D('con')) h.b += h.n * D('con'); if (die !== r.d && h.d === r.d) h.d = die; m.hp.dice = hs(h.n, h.d, h.b); if (D('con') || die !== r.d) m.hp.avg = P.avg(m.hp.dice); }
    const bump = (d, a) => { const x = hd(d.dice); if (x && D(a)) { d.dice = hs(x.n, x.d, x.b + D(a)); d.avg = P.avg(d.dice); } };
    if (dp || ABS.some(D)) for (const e of m.E) { const was = jsn(e); if (e.atk?.by) e.atk.hit += dp + D(e.atk.by); if (e.save?.by) e.save.dc += dp + D(e.save.by); if (e.cast?.ab) { if (e.cast.dc) e.cast.dc += dp + D(e.cast.ab); if (e.cast.hit != null) e.cast.hit += dp + D(e.cast.ab); } for (const d of [...e.dmg || [], ...e.dmgExtra || [], ...e.save?.dmg || []]) if (d.by) bump(d, d.by); if (r.esc[e._k]) e.escape += dp + D(r.esc[e._k]); reraw(e, was); }
  }
  // текст «как есть»: меняются сами числа внутри него
  function reraw(e, w) {
    if (typeof e.raw !== 'string') return; let t = e.raw; if (w.atk && e.atk && w.atk.hit !== e.atk.hit) t = t.replace(sgn(w.atk.hit), sgn(e.atk.hit)); if (w.save && e.save && w.save.dc !== e.save.dc) t = t.split('Сл ' + w.save.dc).join('Сл ' + e.save.dc);
    const A = [w.dmg, w.save?.dmg].flatMap(x => x || []), B = [e.dmg, e.save?.dmg].flatMap(x => x || []), f = d => d.dice ? `${d.avg} (${d.dice})` : String(d.avg); if (A.length === B.length) A.forEach((a, n) => { if (f(a) !== f(B[n])) t = t.replace(f(a), f(B[n])); }); e.raw = t;
  }
  function setHp(m, avg) { avg = Math.max(1, avg); const d = dieOf(m), c = mods(m).con, n = Math.max(1, Math.round(avg / Math.max(1, (d + 1) / 2 + c))), b = n * c; m.hp = { avg, dice: hs(n, d, b + avg - Math.floor(n * (d + 1) / 2) - b) }; }

  /* ---------- состояние окна, отмена, черновик ---------- */
  let S = null, R = null; const DRAFT = 'pg.mob.draft';
  const snap = () => ({ j: JSON.stringify(S.m), img: S.img, art: S.art });
  function edit(key, fn) { const r = rel(S.m); if (fn(S.m) === false) return; tie(S.m, r); touch(key); }
  function touch(key = '') {
    const t = Date.now(), H = S.hist, n = snap(); if (n.j === H[S.pos].j && n.img === H[S.pos].img && n.art === H[S.pos].art) return draw(); H.length = S.pos + 1; if (key && S.key === key && t - S.at < 1200 && S.pos > 0) H[S.pos] = n; else { H.push(n); if (H.length > 150) H.shift(); S.pos = H.length - 1; } S.key = key; S.at = t; draw();
    clearTimeout(S.dt); if (!S.opt.save) S.dt = setTimeout(() => { if (S && dirty()) try { localStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), id: S.id || '', m: rec(S.m) })); } catch { /* места нет: черновик не главное */ } }, 700);
  }
  const dirty = () => { const a = S.hist[S.pos]; return a.j !== S.j0 || a.img !== S.img0 || a.art !== S.art0; };
  function step(d) { const n = S.pos + d; if (n < 0 || n >= S.hist.length) return; S.pos = n; const h = S.hist[n]; S.m = JSON.parse(h.j); S.img = h.img; S.art = h.art; S.key = ''; draw(true); }
  // заменить всё содержимое: основа, вставленный статблок, файл
  function fill(mob, o = {}) { const m = take(mob); if (o.copy) { delete m.id; m.base ||= mob.name; delete m.from; } S.m = m; S.img = o.img ?? mob.img ?? null; S.art = o.art ?? mob.art ?? null; if (o.id) S.id = o.id; S.side = 'card'; S.open.clear(); S.fit = null; touch(); draw(true); $m('.me-f').scrollTop = 0; }

  /* ---------- запись одного поля ---------- */
  const SPD = [['walk', 'пешком'], ['fly', 'полёт'], ['swim', 'плавание'], ['climb', 'лазание'], ['burrow', 'копание']], SNS = [['dark', 'тёмное зрение'], ['blind', 'слепое зрение'], ['tremor', 'чувство вибрации'], ['true', 'истинное зрение']];
  const opt0 = (o, k, v) => { if (v) o[k] = v; else delete o[k]; }, txt = (m, k, v) => { if (String(v).trim()) m[k] = v; else delete m[k]; };
  const noSk = (m, k) => { delete m.sk[k]; if (m.skDie) { delete m.skDie[k]; if (!Object.keys(m.skDie).length) delete m.skDie; } };
  function put(f, v) {
    const p = f.split('.'); if (p[0] === 'e') { const e = eOf(p[1]); return e && edit(f, () => putE(e, p.slice(2), v)); }
    edit(f, m => {
      const n = num(v); switch (p[0]) {
        case 'name': m.name = v; break; case 'en': m.en = v; break; case 'align': case 'gear': case 'note': case 'langs': case 'defNote': case 'senseNote': case 'speedNote': case 'skNote': txt(m, p[0], v); break;
        case 'cr': { const o = m.cr; if (o === v) return false; m.cr = v; if (m.pb === P.pbOf(o)) m.pb = P.pbOf(v); m.xp = (P.XP[v] || 0) * (m.elite ? 2 : 1); if (m.xpLair) m.xpLair = P.XP[CRS[Math.min(CRS.length - 1, CRS.indexOf(v) + 1)]]; const from = S.fit?.from ?? o; S.fit = from === v || (!m.E.length && !S.base) ? null : { from }; break; }
        case 'type': { const o = COL(m); m.type = v; if (!m.token.color || m.token.color === o) m.token.color = COL(m); break; } case 'size': m.size = v.split(''); break; case 'many': delete m.swarm; delete m.group; if (v) { m[v] = true; m.swarmOf ||= v === 'group' ? 'M' : 'T'; } else delete m.swarmOf; break; case 'elite': { const x = P.XP[m.cr] || 0; if (v) m.elite = true; else delete m.elite; m.xp = v ? x * 2 : x; break; } case 'swarmOf': m.swarmOf = v; break;
        case 'tags': m.tags = v.split(',').map(s => s.trim()).filter(Boolean); break; case 'labels': { const a = [...new Set(v.split(',').map(s => s.trim()).filter(Boolean))]; if (a.length) m.labels = a; else delete m.labels; break; }
        case 'ac': if (n == null) return false; m.ac = clamp(n, 1, 40); break; case 'init': if (n == null) m.init = mods(m).dex; else m.init = n; break;
        case 'hp': if (p[1] === 'avg') { if (n == null) return false; setHp(m, n); } else { const d = dice(v); if (!d) return false; m.hp = d.dice ? { avg: d.avg, dice: d.dice } : { avg: Math.max(1, d.avg) }; } break;
        case 'speed': if (p[1] === 'hover') opt0(m.speed, 'hover', v); else if (p[1] === 'walk') m.speed.walk = Math.max(0, n || 0); else { opt0(m.speed, p[1], Math.max(0, n || 0)); if (!m.speed.fly) delete m.speed.hover; } break;
        case 'ab': if (n == null) return false; m.ab[p[1]] = clamp(n, 1, 30); break; case 'save': m.save[p[1]] = n == null ? mods(m)[p[1]] : n; break; case 'sk': if (n == null) noSk(m, p[1]); else m.sk[p[1]] = n; break;
        case 'senses': if (p[1] === 'pp') m.senses.pp = n == null ? 10 + (m.sk.perception ?? mods(m).wis) : n; else opt0(m.senses, p[1], Math.max(0, n || 0)); break;
        case 'def': opt0(m.def, p[1], v); if (!m.def.nm) delete m.def.nmBut; break; case 'legendary': (m.legendary ||= { n: 3 }); if (p[1] === 'n') m.legendary.n = clamp(n || 3, 1, 9); else opt0(m.legendary, 'lair', n || 0); break; case 'color': m.token.color = v; break;
      }
    });
  }
  const noBr = s => String(s || '').replace(/\s*\([^)]*\)/g, '').trim();
  const bestAb = (m, l) => l.reduce((a, b) => m.ab[b] > m.ab[a] ? b : a);
  function putE(e, p, v) {
    const m = S.m, M = mods(m), n = num(v), was = jsn(e), list = p[0] === 'save' && p[1] === 'dmg' ? (e.save.dmg ||= []) : e.dmg, q = p[0] === 'save' && p[1] === 'dmg' ? p.slice(1) : p;
    if (q[0] === 'dmg') { const d = list?.[+q[1]]; if (!d) return false; if (q[2] === 'type') d.type = v; else { const x = dice(v); if (!x) return false; const b = d.by; delete d.dice; Object.assign(d, x); if (b && hd(d.dice)?.b !== M[b]) delete d.by; } reraw(e, was); return; }
    switch (p[0]) {
      case 'name': { const o = noBr(e.name), w = noBr(v); e.name = v; for (const x of m.E) { for (const y of x.multi || []) if (noBr(y.name) === o) y.name = w; if (x.multiAny) x.multiAny.of = x.multiAny.of.map(y => noBr(y) === o ? w : y); } break; }
      case 'mark': { for (const f of MARKS) delete e[f]; if (v.trim()) Object.assign(e, P.head(`Имя (${v.trim()})`).e); break; } case 'text': reparse(e, v); return;
      case 'atk': { const a = e.atk; if (p[1] === 'mode') { a.mode = v; if (v === 'ranged') { delete a.reach; a.range ||= [80, 320]; } else a.reach ||= 5; if (v === 'melee') delete a.range; if (v === 'both') a.range ||= [20, 60]; } else if (p[1] === 'by') { const d = e.dmg?.[0], x = hd(d?.dice); if (!v) { delete a.by; if (d) delete d.by; } else { if (x && (d.by || x.b === M[a.by])) { d.dice = hs(x.n, x.d, M[v]); d.avg = P.avg(d.dice); d.by = v; } a.by = v; a.hit = M[v] + m.pb; } } else if (p[1] === 'hit') { if (n == null) return false; a.hit = n; if (a.by && M[a.by] + m.pb !== n) delete a.by; } else if (p[1] === 'reach') opt0(a, 'reach', n || 0); else { const r = a.range || [0, 0]; r[+p[1][1]] = n || 0; if (p[1] === 'r0' && r[1] < r[0]) r[1] = r[0]; if (r[0]) a.range = r; else delete a.range; } break; }
      case 'save': { const s = e.save; if (p[1] === 'ab') s.ab = v; else if (p[1] === 'dc') { if (n == null) return false; s.dc = n; if (s.by && 8 + m.pb + M[s.by] !== n) delete s.by; } else if (p[1] === 'by') { if (v) { s.by = v; s.dc = 8 + m.pb + M[v]; } else delete s.by; } else if (p[1] === 'half') opt0(s, 'half', v); else if (p[1] === 'shape') { if (v) { s.area = { shape: v, size: s.area?.size || 15, ...(v === 'line' ? { width: 5 } : {}) }; if (e.tx?.t) delete e.tx.t; } else { delete s.area; e.tx = { ...(typeof e.tx === 'string' ? { a: e.tx } : e.tx), t: 'одно существо в пределах 30 фт' }; } } else if (s.area) opt0(s.area, p[1], n || 0); break; }
      case 'escape': opt0(e, 'escape', n || 0); break; case 'condMax': opt0(e, 'condMax', v); break; case 'multi': { const x = e.multi?.[+p[1]]; if (!x) return false; x.n = clamp(n || 1, 1, 9); break; } case 'any': e.multiAny.n = clamp(n || 1, 1, 9); break;
      case 'cast': { const c = e.cast; if (p[1] === 'ab') { c.ab = v; c.dc = 8 + m.pb + M[v]; if (c.hit != null) c.hit = m.pb + M[v]; } else if (p[1] === 'slot') c.slots[p[2]] = Math.max(0, n || 0); else if (p[1] === 'freq') { const o = +p[2], w = +v; for (const x of c.list) if ((x.n || 0) === o) x.n = w; S.rows = (S.rows || []).map(x => x === o ? w : x); } else opt0(c, p[1], n || 0); break; }
    }
    reraw(e, was);
  }
  // текст способности → поля. Ссылки на заклинания и пометки остаются
  function reparse(e, v) {
    const keep = {}, ln = {}; for (const f of ['_k', 'name', 'en', 'kind', ...MARKS]) if (e[f] !== undefined) keep[f] = e[f]; JSON.stringify(e.tx || '').replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (_, en, n) => { ln[n] = en; }); const c = ctx(), own = x => ({ name: x.name, text: plain(x), kind: x.kind });
    const r = /мультиатак|multiattack/i.test(e.name) ? P.entries([...S.m.E.filter(x => x !== e && x.kind !== 'trait').map(own), { name: e.name, text: v, kind: e.kind }], c).pop() : P.entry(e.name || 'Имя', v, e.kind, c);
    const tie1 = s => { for (const n in ln) if (!s.includes('|' + n + ']]')) s = s.replace(n, `[[${ln[n]}|${n}]]`); return s; }; if (typeof r.tx === 'string') r.tx = tie1(r.tx); else for (const k in r.tx || {}) r.tx[k] = tie1(r.tx[k]);
    const old = { atk: e.atk?.by, save: e.save?.by }; for (const f in e) delete e[f]; Object.assign(e, r, keep); if (e.atk && old.atk && mods(S.m)[old.atk] + S.m.pb === e.atk.hit) e.atk.by = old.atk; if (e.save && old.save && 8 + S.m.pb + mods(S.m)[old.save] === e.save.dc) e.save.by = old.save; infer(S.m, e);
  }

  /* ---------- новые способности ---------- */
  function fresh(what, kind) {
    const m = S.m, M = mods(m), N = norm(m.cr), pb = m.pb, atks = m.E.filter(e => e.atk && e.kind === 'action'), k = +P.crv(m.cr) >= 2 ? 2 : 1, dm = (per, b, d = 8) => { const n = Math.max(1, Math.round((per - b) / ((d + 1) / 2))), s = hs(n, d, b); return { avg: P.avg(s), dice: s }; };
    const atk = far => { const by = bestAb(m, far ? ['dex', 'str'] : ['str', 'dex']); return { name: far ? 'Дальняя атака' : 'Удар', atk: { mode: far ? 'ranged' : 'melee', hit: M[by] + pb, by, ...(far ? { range: [80, 320] } : { reach: 5 }) }, dmg: [{ ...dm(N.dpr / k, M[by]), type: far ? 'колющий' : 'рубящий', by }] }; };
    const o = what === 'melee' ? atk(false) : what === 'ranged' ? atk(true) : what === 'save' ? (() => { const by = bestAb(m, ['con', 'str', 'cha', 'wis', 'int']); return { name: 'Дыхание', recharge: 5, save: { ab: 'dex', dc: 8 + pb + M[by], by, half: true, dmg: [{ ...dm(Math.max(7, N.dpr), 0, 6), type: 'огонь' }], area: { shape: 'cone', size: 30 } } }; })()
      : what === 'multi' ? { name: 'Мультиатака', ...(atks.length ? { multi: [{ name: atks[0].name, n: 2 }] } : { tx: { m: 'Совершает две атаки.' } }) } : what === 'cast' ? (() => { const ab = bestAb(m, ['int', 'wis', 'cha']); return { name: 'Использование заклинаний', cast: { ab, dc: 8 + pb + M[ab], hit: pb + M[ab], list: [] } }; })() : { name: '', tx: '' };
    return { ...o, kind, _k: uid() };
  }
  function insert(e, kind = e.kind) {
    edit('', m => { e.kind = kind; const same = m.E.map((x, n) => x.kind === kind ? n : -1).filter(n => n >= 0); if (/^мультиатак/i.test(e.name) && same.length) m.E.splice(same[0], 0, e); else if (same.length) m.E.splice(same.at(-1) + 1, 0, e); else { const n = m.E.findIndex(x => KS.indexOf(x.kind) > KS.indexOf(kind)); m.E.splice(n < 0 ? m.E.length : n, 0, e); } });
    S.add = ''; S.open.clear(); S.open.add(e._k); draw(true); const el = $m(`[data-k="${e._k}"]`); el?.scrollIntoView({ block: 'nearest' }); const f = el?.querySelector('.me-en'); f?.focus(); f?.select();
  }
  // готовая способность другого моба: числа пересчитываются на этого
  function adapt(e0, from) {
    const e = jsn(e0); delete e.desc; e._k = uid(); const f = { ...from, save: from.save }; infer(f, e); const A = mods(from), B = mods(S.m), pa = from.pb, pb = S.m.pb, sh = a => pb - pa + (a ? B[a] - A[a] : 0), was = jsn(e);
    if (e.atk) { if (e.atk.by && B[e.atk.by] < B[bestAb(S.m, ['str', 'dex'])] && /str|dex/.test(e.atk.by) && e.atk.mode !== 'ranged') { const by = bestAb(S.m, ['str', 'dex']); if (e.dmg?.[0]?.by) e.dmg[0].by = by; const o = e.atk.by; e.atk.by = by; e.atk.hit += pb - pa + B[by] - A[o]; const x = hd(e.dmg?.[0]?.dice); if (x && e.dmg[0].by) { e.dmg[0].dice = hs(x.n, x.d, B[by]); e.dmg[0].avg = P.avg(e.dmg[0].dice); } } else { e.atk.hit += sh(e.atk.by); const d = e.dmg?.[0], x = hd(d?.dice); if (x && d.by) { d.dice = hs(x.n, x.d, x.b + B[d.by] - A[d.by]); d.avg = P.avg(d.dice); } } }
    if (e.save) e.save.dc += sh(e.save.by); if (e.cast) { const ab = e.cast.ab; if (e.cast.dc) e.cast.dc += sh(ab); if (e.cast.hit != null) e.cast.hit += sh(ab); } if (e.escape) e.escape += sh(e.atk?.by || 'str'); reraw(e, was); return e;
  }

  /* ---------- подогнать под другую опасность ---------- */
  function fit(from, to) {
    const a = norm(from), b = norm(to); edit('', m => {
      const old = new Map(m.E.map(e => [e._k, [dsum(e.dmg), ...[...e.dmg || [], ...e.save?.dmg || []].map(d => d.avg)]])), dm = Math.round((b.hit - a.hit) - (P.pbOf(to) - P.pbOf(from))), use = new Set(m.E.flatMap(e => [e.atk?.by, e.save?.by, e.cast?.ab]).filter(Boolean)), r = rel(m), k = b.dpr / Math.max(1, a.dpr);
      m.ac = clamp(m.ac + b.ac - a.ac, 5, 30); if (dm) for (const x of use) m.ab[x] = clamp(m.ab[x] + dm * 2, 3, 30); tie(m, r); setHp(m, Math.max(1, Math.round(m.hp.avg * b.hp / Math.max(1, a.hp))));
      for (const e of m.E) { const w = jsn(e); if (e.atk && !e.atk.by) e.atk.hit += b.hit - a.hit; if (e.save && !e.save.by) e.save.dc += b.dc - a.dc; [...e.dmg || [], ...e.save?.dmg || []].forEach((d, n) => { const t = old.get(e._k)[n + 1] * k, x = hd(d.dice); if (!x) { d.avg = Math.max(1, Math.round(t)); return; } let q = Math.round((t - x.b) / ((x.d + 1) / 2)); if (q < 1) { q = 1; x.d = [4, 6, 8, 10, 12].reduce((p, c) => Math.abs((c + 1) / 2 + x.b - t) < Math.abs((p + 1) / 2 + x.b - t) ? c : p); } d.dice = hs(q, x.d, x.b); d.avg = P.avg(d.dice); }); reraw(e, w); }
    }); S.fit = null; draw(true); toast(`Числа подогнаны под опасность ${to}`, back());
  }

  /* ---------- обновление страницы: новая разметка накладывается на старую, поле под курсором не трогается ---------- */
  const TPL = document.createElement('template'); let force = false;
  function morph(a, b) {
    for (const x of [...a.attributes]) if (!b.hasAttribute(x.name) && x.name !== 'style' && x.name !== 'data-own') a.removeAttribute(x.name); for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value); if (!b.hasAttribute('style') && a.hasAttribute('style') && !a.dataset.own) a.removeAttribute('style');
    const foc = a === document.activeElement && !force, T = a.tagName; if (T === 'INPUT') { if (a.type === 'checkbox') a.checked = b.hasAttribute('checked'); else if (!foc && a.value !== b.value) a.value = b.value; return; } if (T === 'TEXTAREA') { if (!foc && a.value !== b.value) { a.value = b.value; grow(a); } return; }
    kids(a, b); if (T === 'SELECT') { const v = b.querySelector('option[selected]')?.value ?? b.options[0]?.value; if (a.value !== v) a.value = v; }
  }
  function kids(a, b) {
    let n = 0; for (const y of [...b.childNodes]) { let x = a.childNodes[n]; const k = y.dataset?.k; if (k) { const f = [...a.children].find(z => z.dataset.k === k); if (f && f !== x) { a.insertBefore(f, x || null); x = f; } else if (!f) { a.insertBefore(y, x || null); n++; continue; } }
      if (!x) { a.appendChild(y); n++; continue; } if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.dataset?.k || '') !== (y.dataset?.k || '')) { if (x.dataset?.k && !k) a.insertBefore(y, x); else a.replaceChild(y, x); n++; continue; } if (x.nodeType === 3) { if (x.data !== y.data) x.data = y.data; } else if (x.nodeType === 1) morph(x, y); n++; }
    while (a.childNodes.length > n) a.lastChild.remove();
  }
  const part = (el, h) => { if (!el || (el._h === h && !force)) return; el._h = h; TPL.innerHTML = h; kids(el, TPL.content); };
  const GROW = !(window.CSS && CSS.supports('field-sizing', 'content')), grow = t => { if (GROW) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; t.dataset.own = '1'; } };
  const $m = s => R?.querySelector(s); let raf = 0;
  function draw(now) { if (now) { force = true; paint(); force = false; } else raf ||= requestAnimationFrame(() => paint()); }
  function paint() { cancelAnimationFrame(raf); raf = 0; if (!S) return; $m('.me-w').style.setProperty('--mc', COL(S.m)); part($m('.me-h'), headHtml()); part($m('.me-nav'), navHtml()); part($m('.me-f'), formHtml()); part($m('.me-s'), sideHtml()); if (S.side === 'pic') placeCrop(); if (GROW) R.querySelectorAll('textarea').forEach(grow); }

  /* ---------- кирпичики ---------- */
  const A = (a, v = '') => `data-a="${a}"${v !== '' ? ` data-v="${esc(v)}"` : ''}`;
  const inp = (f, v, o = {}) => `<input class="${o.c || 'me-i'}" data-f="${f}" value="${esc(v ?? '')}"${o.n ? ' data-n inputmode="numeric"' : ''}${o.late ? ' data-late' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.dl ? ` list="${o.dl}"` : ''} aria-label="${esc(o.l || o.ph || f)}"${o.t ? ` title="${esc(o.t)}"` : ''} autocomplete="off" spellcheck="false">`;
  const nm = (f, v, l, o = {}) => inp(f, v, { n: 1, l, ...o, c: 'me-i n ' + (o.c || '') });
  const sel = (f, cur, opts, l, c = '') => `<select class="me-sel ${c}" data-f="${f}" aria-label="${esc(l)}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const btn = (a, v, icn, t, o = {}) => `<button type="button" class="${o.c || 'me-b1'}${o.on ? ' on' : ''}" ${A(a, v)}${o.tip ? ` title="${esc(o.tip)}"` : ''}${t ? '' : ` aria-label="${esc(o.tip || a)}"`}${o.off ? ' disabled' : ''}>${icn ? i(icn) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
  const sec = (id, t, h, x = '') => `<section class="me-sec" data-k="s-${id}" data-sec="${id}"><h3><span>${t}</span>${x}</h3>${h}</section>`;
  const abOpts = (none = 'своё число') => [['', none], ...ABS.map(a => [a, 'от ' + ABG[a]])];
  const tokHtml = cls => { const t = { id: 'me-tok', token: S.m.token, img: S.img }; return L.token(t, cls); };

  /* ---------- шапка: имя и строка «Большое чудовище, нейтрально-злое» ---------- */
  function headHtml() {
    const m = S.m, sz = m.size.join(''), szs = [...SORD].map(k => [k, SIZE[k]]); szs.splice(3, 0, ['MS', 'Средний или Маленький']); if (!szs.some(x => x[0] === sz)) szs.push([sz, m.size.map(k => SIZE[k]).join(' или ')]); const al = ALIGN.includes(m.align || '') ? ALIGN : [...ALIGN, m.align];
    return `<button type="button" class="me-pic" ${A('side', 'pic')} title="Картинка и фишка">${tokHtml('big')}<i>${i('camera')}</i></button>
      <div class="me-id"><div class="me-nm">${inp('name', m.name, { c: 'me-name', ph: 'Имя моба' })}${inp('en', m.en, { c: 'me-gi en', ph: 'имя на английском' })}</div>
      <div class="me-sub">${sel('size', sz, szs, 'Размер', 'g')}<label class="me-ty">${L.typeIc(m.type)}${sel('type', m.type, Object.keys(TYPES).map(t => [t, t]), 'Тип', 'g')}</label>${inp('tags', m.tags.join(', '), { c: 'me-gi tgs', ph: 'вид, род занятий', late: 1, l: 'Уточнение типа', t: 'Уточнение типа, например: гоблиноид' })}${sel('align', m.align || '', al.map(x => [x, x || 'мировоззрение не указано']), 'Мировоззрение', 'g')}
        ${sel('many', m.swarm ? 'swarm' : m.group ? 'group' : '', [['', 'один'], ['swarm', 'рой'], ['group', 'группа']], 'Один, рой или группа', 'g')}${m.swarm || m.group ? sel('swarmOf', m.swarmOf || 'T', [...SORD].slice(0, 3).map(k => [k, 'из существ: ' + SIZE[k].toLowerCase()]), 'Из кого состоит', 'g') : ''}</div></div>
      <div class="me-top">${btn('undo', '', 'undo', '', { c: 'icon', tip: 'Отменить, Ctrl+Z', off: !S.pos })}${btn('redo', '', 'redo', '', { c: 'icon', tip: 'Вернуть, Ctrl+Y', off: S.pos >= S.hist.length - 1 })}${S.opt.count > 1 ? `<select class="me-sel" data-l="who" aria-label="Кого менять"><option value="">всех таких на столе: ${S.opt.count}</option><option value="1"${S.only ? ' selected' : ''}>только эту фишку</option></select>` : ''}${S.opt.save ? `<label class="me-ck also" title="Моб появится и в бестиарии, в «Моих мобах»"><input type="checkbox" data-l="also"${S.also ? ' checked' : ''}>и в «Мои мобы»</label>` : ''}<button type="button" class="primary" ${A('save')} title="Ctrl+S">Сохранить</button>${btn('close', '', 'x', '', { c: 'icon', tip: 'Закрыть, Esc' })}</div>`;
  }
  const SEC = [['fight', 'Бой', 'swords'], ['abil', 'Характеристики', 'dice'], ['def', 'Защита', 'shield'], ['sense', 'Чувства', 'eye'], ['acts', 'Способности', 'bolt'], ['more', 'Заметки', 'feather']];
  const navHtml = () => SEC.map(([k, t, n]) => `<button type="button" class="${S.sec === k ? 'on' : ''}" ${A('go', k)}>${i(n)}<span>${t}</span>${k === 'acts' && S.m.E.length ? `<b>${S.m.E.length}</b>` : ''}</button>`).join('');
  const hint = (k, v, cur, t = 'обычно') => v ? `<button type="button" class="me-hint${cur === v ? ' eq' : ''}" ${A('norm', k)} title="Так у мобов 2024 года с опасностью ${esc(S.m.cr)}. Нажмите, чтобы поставить">${t} ${v}</button>` : '';

  /* ---------- форма ---------- */
  function formHtml() { return fightHtml() + abilHtml() + defHtml() + senseHtml() + actsHtml() + moreHtml(); }
  function fightHtml() {
    const m = S.m, N = norm(m.cr), ini = m.init - mods(m).dex, s = m.speed;
    return sec('fight', 'Бой', `<div class="me-band">
      <div class="cr"><small>Опасность</small>${sel('cr', m.cr, CRS.map(c => [c, c]), 'Опасность', 'big')}<em>${nice(m.xp || 0)} опыта, БМ +${m.pb}</em></div>
      <div><small>КД</small>${nm('ac', m.ac, 'Класс доспеха', { c: 'big' })}${hint('ac', N.ac, m.ac)}</div>
      <div class="hp"><small>Хиты</small><span class="me-hp">${nm('hp.avg', m.hp.avg, 'Хиты', { c: 'big' })}${inp('hp.dice', m.hp.dice || '', { c: 'me-i dice', late: 1, ph: 'кости', l: 'Кости хитов', t: 'Кости хитов. Стрелки меняют их число' })}</span>${hint('hp', N.hp, m.hp.avg)}</div>
      <div><small>Инициатива</small>${nm('init', sgn(m.init), 'Инициатива', { c: 'big' })}<button type="button" class="me-hint" ${A('initp')} title="Без мастерства, с бонусом мастерства или с двойным">${ini === 0 ? 'от Ловкости' : ini === m.pb ? 'с мастерством' : ini === 2 * m.pb ? 'мастерство ×2' : 'своё число'}</button></div>
      <div class="sp"><small>Скорость, фт</small><span class="me-spd">${SPD.map(([k, t]) => `<label class="${s[k] ? 'on' : ''}" title="${cap(t)}">${i(k)}${nm('speed.' + k, s[k] || '', cap(t), { ph: '—' })}</label>`).join('')}</span><em>${s.fly ? `<label class="me-ck"><input type="checkbox" data-f="speed.hover"${s.hover ? ' checked' : ''}>парит в полёте</label>` : 'пешком, полёт, плавание, лазание, копание'}</em></div></div>
      ${S.fit ? `<div class="me-fit" data-k="fit">${i('scale')}<span>Опасность была ${esc(S.fit.from)}, стала ${esc(m.cr)}. Хиты, КД, атаки и урон пока прежние.</span><button type="button" class="primary" ${A('fit')}>Подогнать под ${esc(m.cr)}</button>${btn('nofit', '', 'x', '', { c: 'icon', tip: 'Оставить как есть' })}</div>` : ''}`);
  }
  function abilHtml() {
    const m = S.m, M = mods(m), pb = m.pb; const sk = Object.keys(SKN).sort((a, b) => SKN[a].localeCompare(SKN[b], 'ru'));
    return sec('abil', 'Характеристики и навыки', `<div class="me-ab">${ABS.map(a => { const d = m.save[a] - M[a]; return `<div><small>${ABN[a]}</small>${nm('ab.' + a, m.ab[a], ABN[a], { c: 'big' })}<b>${sgn(M[a])}</b><span class="sv${d ? ' on' : ''}"><button type="button" ${A('sv', a)} title="Владение спасброском ${ABG[a]}">${i('shield')}</button>${nm('save.' + a, sgn(m.save[a]), 'Спасбросок ' + ABG[a], { t: 'Спасбросок ' + ABG[a] })}</span></div>`; }).join('')}</div>
      <div class="me-sk">${sk.map(k => { const v = m.sk[k], d = v == null ? null : v - M[P.SKA[k]], st = v == null ? 0 : d === 2 * pb ? 2 : 1; return `<span class="${st ? 'on' : ''}${st === 2 ? ' ex' : ''}" data-k="sk-${k}"><button type="button" ${A('sk', k)} title="${st ? st === 2 ? 'Двойной бонус мастерства. Нажмите, чтобы убрать' : 'Нажмите ещё раз: двойной бонус мастерства' : 'Добавить навык'}">${SKN[k]}</button>${st ? nm('sk.' + k, sgn(v), SKN[k]) : ''}${st && m.skDie?.[k] ? `<i title="Кость к проверке этого навыка">+${esc(m.skDie[k])}</i>` : ''}</span>`; }).join('')}</div>`);
  }
  const DR = [['res', 'Сопротивление', 'половина урона'], ['imm', 'Иммунитет', 'урона нет'], ['vul', 'Уязвимость', 'двойной урон']];
  function defHtml() {
    const d = S.m.def;
    return sec('def', 'Защита', `<div class="me-mx" role="group" aria-label="Урон"><i></i>${DTS.map(t => `<span style="--c:${DMG[t].col}" title="${cap(t)}">${i(DIC[t])}<small>${DMG[t].s}</small></span>`).join('')}
      ${DR.map(([k, t, h]) => `<b title="${h}">${t}</b>${DTS.map(x => `<button type="button" class="${k}${d[k].includes(x) ? ' on' : ''}" style="--c:${DMG[x].col}" ${A('def', k + '|' + x)} aria-pressed="${d[k].includes(x)}" title="${t}: ${x}"></button>`).join('')}`).join('')}</div>
      <div class="me-row wrap"><span class="me-l">Немагическое оружие</span>${sel('def.nm', d.nm || '', [['', 'обычный урон'], ['res', 'сопротивление'], ['imm', 'иммунитет']], 'Немагическое оружие')}${d.nm ? sel('def.nmBut', d.nmBut || '', [['', 'без исключений'], ['silver', 'кроме посеребрённого'], ['adamantine', 'кроме адамантинового']], 'Исключение') : ''}${inp('defNote', S.m.defNote || '', { c: 'me-i gr', ph: 'Другое о защите, своими словами' })}</div>
      <div class="me-row tp"><span class="me-l">Нельзя наложить</span><div class="me-chips">${P.CND.map(c => `<button type="button" class="me-ch${d.cimm.includes(c) ? ' on' : ''}" ${A('cimm', c)}>${esc(c.toLowerCase())}</button>`).join('')}</div></div>`);
  }
  function senseHtml() {
    const m = S.m, s = m.senses;
    return sec('sense', 'Чувства и языки', `<div class="me-row wrap me-sn">${SNS.map(([k, t]) => `<label class="${s[k] ? 'on' : ''}">${i(k)}<span>${cap(t)}</span>${nm('senses.' + k, s[k] || '', cap(t), { ph: '—' })}</label>`).join('')}</div>
      <div class="me-row">${`<span class="me-l">Языки</span>`}${inp('langs', m.langs || '', { c: 'me-i gr', ph: 'Общий, Глубинная речь, телепатия 60 фт' })}${m.senseNote ? inp('senseNote', m.senseNote, { c: 'me-i gr', ph: 'О чувствах' }) : ''}<label class="me-pp">пассивная внимательность ${nm('senses.pp', s.pp, 'Пассивная внимательность')}</label></div>`);
  }
  const ADD = [['melee', 'Ближняя атака', 'slash'], ['ranged', 'Дальняя атака', 'bow'], ['save', 'Спасбросок по области', 'fire'], ['multi', 'Мультиатака', 'swords'], ['cast', 'Заклинания', 'wand'], ['text', 'Своими словами', 'feather'], ['lib', 'Из готовых', 'search']];
  function actsHtml() {
    const m = S.m, N = norm(m.cr), cur = dpr(m.E), has = KS.filter(k => m.E.some(e => e.kind === k) || S.add === k || k === 'action'), no = KS.filter(k => !has.includes(k)), hits = m.E.filter(e => e.atk).map(e => e.atk.hit), dcs = m.E.filter(e => e.save).map(e => e.save.dc);
    const bal = m.E.length ? `<div class="me-bal"><span>Для опасности ${esc(m.cr)} обычно:</span>${hits.length ? `<span class="${Math.abs(Math.max(...hits) - N.hit) > 2 ? 'off' : ''}">атака ${sgn(N.hit)}</span>` : ''}${dcs.length ? `<span class="${Math.abs(Math.max(...dcs) - N.dc) > 2 ? 'off' : ''}">Сл ${N.dc}</span>` : ''}<span class="${cur != null && (cur < N.dpr * .65 || cur > N.dpr * 1.4) ? 'off' : ''}">урон за ход ${N.dpr}${cur != null ? `, у вас ${cur}` : ''}</span></div>` : '';
    return sec('acts', 'Способности', bal + has.map(k => { const l = m.E.filter(e => e.kind === k); return `<div class="me-g" data-k="g-${k}" data-kind="${k}"><h4>${i(KN[k][2])}<span>${KN[k][0]}</span>${k === 'legendary' && l.length ? `<label class="me-lg">применений ${nm('legendary.n', m.legendary?.n || 3, 'Легендарных действий')} в логове ${nm('legendary.lair', m.legendary?.lair || '', 'В логове', { ph: '—' })}</label>` : ''}${btn('add', k, S.add === k ? 'x' : 'plus', S.add === k ? '' : 'Добавить', { tip: S.add === k ? 'Не добавлять' : KN[k][1], c: 'me-b1 sm' })}</h4>${S.add === k ? `<div class="me-add" data-k="add">${ADD.filter(x => k !== 'trait' || !/melee|ranged|multi/.test(x[0])).map(([w, t, n]) => btn('new', k + '|' + w, n, t, { c: 'me-ch' })).join('')}</div>` : ''}<div class="me-l0" data-k="l">${l.map(rowHtml).join('') || (S.add === k ? '' : `<p class="me-no">Пока пусто. Нажмите «Добавить» или выберите справа из готовых способностей.</p>`)}</div></div>`; }).join('')
      + (no.length ? `<div class="me-more" data-k="more">${no.map(k => btn('add', k, KN[k][2], KN[k][1], { c: 'me-ch' })).join('')}</div>` : ''));
  }
  const dshort = d => `<u style="--c:${DMG[d.type]?.col || 'var(--text)'}">${d.avg} ${esc(DMG[d.type]?.s || d.type || '')}</u>`, areaShort = a => a ? `${{ cone: 'конус', line: 'линия', emanation: 'вокруг', cube: 'куб', sphere: 'сфера', cylinder: 'цилиндр' }[a.shape] || ''} ${a.size} фт` : '';
  function brief(e) {
    const a = []; if (e.multi) a.push(e.multi.map(x => `${x.use ? '' : x.n + ' × '}${esc(x.name)}`).join(', ')); if (e.multiAny) a.push(`${e.multiAny.n} × ${esc(e.multiAny.of.join(' или '))}`);
    if (e.atk) a.push(`<b>${sgn(e.atk.hit)}</b>`, [e.atk.reach ? e.atk.reach + ' фт' : '', e.atk.range ? [...new Set(e.atk.range)].join('/') + ' фт' : ''].filter(Boolean).join(' или '), ...(e.dmg || []).map(dshort)); if (e.save) a.push(`<b>${ABK[e.save.ab] || ''} Сл ${e.save.dc}</b>`, areaShort(e.save.area), ...(e.save.dmg || []).map(dshort)); for (const c of [...e.cond || [], ...e.save?.cond || []]) a.push(esc(c.toLowerCase()));
    if (e.cast) a.push(`<b>Сл ${e.cast.dc || '—'}</b>`, `${e.cast.list.length} ${pl(e.cast.list.length, 'заклинание', 'заклинания', 'заклинаний')}`); if (!a.length) a.push(`<q>${esc(plain(e).slice(0, 150)) || 'текста пока нет'}</q>`); return a.filter(Boolean).join('<s></s>');
  }
  function rowHtml(e) {
    const on = S.open.has(e._k), mk = L.mark(e);
    if (!on) return `<div class="me-e" data-k="${e._k}"><button type="button" class="gr" data-grip title="Перетащить" tabindex="-1">${i('grip')}</button><button type="button" class="me-eb" ${A('open', e._k)}><b>${esc(e.name) || '<i>без названия</i>'}</b>${mk ? `<small>${esc(mk)}</small>` : ''}<span>${brief(e)}</span></button>${btn('dup', e._k, 'copy', '', { c: 'icon', tip: 'Сделать копию' })}${btn('del', e._k, 'trash', '', { c: 'icon', tip: 'Убрать' })}</div>`;
    const f = 'e.' + e._k + '.'; return `<div class="me-e on" data-k="${e._k}"><div class="me-eh"><button type="button" class="gr" data-grip title="Перетащить" tabindex="-1">${i('grip')}</button>${inp(f + 'name', e.name, { c: 'me-i me-en', ph: 'Название' })}${inp(f + 'mark', mk, { c: 'me-i me-mk', ph: 'перезарядка, 3/день…', late: 1, dl: 'me-dl-mark', l: 'Пометка после названия' })}${sel(f + 'kind', e.kind, KS.map(k => [k, KN[k][1].toLowerCase()]), 'Раздел')}${btn('dup', e._k, 'copy', '', { c: 'icon', tip: 'Сделать копию' })}${btn('del', e._k, 'trash', '', { c: 'icon', tip: 'Убрать' })}${btn('open', e._k, 'chev', '', { c: 'icon up', tip: 'Свернуть' })}</div>
      <textarea class="me-i me-tx" data-f="${f}text" rows="2" spellcheck="false" aria-label="Текст способности" placeholder="${/мультиатак/i.test(e.name) ? 'Совершает две атаки Когтями' : 'Можно коротко: «+7, 5 фт, 2к6+4 рубящего» или «Лов 15, конус 30 фт, 8к6 огня, половина»'}">${esc(plain(e))}</textarea>${fields(e, f)}</div>`;
  }
  const dmgRow = (l, f, w) => `${(l || []).map((d, n) => `<span class="me-dm" style="--c:${DMG[d.type]?.col || 'var(--line2)'}">${i(DIC[d.type] || 'dice')}${inp(`${f}dmg.${n}.dice`, d.dice || d.avg, { c: 'me-i dice', late: 1, l: 'Кости урона', t: d.dice ? 'В среднем ' + d.avg : '' })}${sel(`${f}dmg.${n}.type`, d.type, DTS.map(t => [t, t]), 'Вид урона')}${btn('undmg', w + '|' + n, 'x', '', { c: 'icon', tip: 'Убрать урон' })}</span>`).join('')}`;
  function fields(e, f) {
    const k = e._k, out = [], row = (t, h) => out.push(`<div class="me-fr"><span class="me-l">${t}</span><div>${h}</div></div>`), a = e.atk, s = e.save;
    if (typeof e.raw === 'string') return `<div class="me-fs"><p class="me-raw">${i('check')}<span>Текст останется слово в слово. Броски возьмут из него: ${[a ? 'атака ' + sgn(a.hit) : '', s ? `${ABG[s.ab]} Сл ${s.dc}` : '', ...[...e.dmg || [], ...s?.dmg || []].map(d => `${d.dice || d.avg} ${d.type}`)].filter(Boolean).join(', ') || 'чисел нет'}.</span>${a || s ? btn('unraw', k, '', 'Собрать заново из чисел', { c: 'me-lnk' }) : ''}</p></div>`;
    if (e.multi || e.multiAny) { const names = S.m.E.filter(x => x !== e && x.kind === 'action').map(x => noBr(x.name)).filter(Boolean), in0 = e.multi ? e.multi.map(x => x.name) : e.multiAny.of, left = names.filter(n => !in0.includes(n));
      row('Атаки', `${e.multi ? e.multi.map((x, n) => `<span class="me-mu">${x.use ? '<i>применяет</i>' : `${nm(`${f}multi.${n}`, x.n, 'Сколько раз')}×`}<b>${esc(x.name)}</b>${btn('unmu', k + '|' + n, 'x', '', { c: 'icon', tip: 'Убрать' })}</span>`).join('') : `<span class="me-mu">${nm(f + 'any', e.multiAny.n, 'Сколько атак')}× любая из:</span>${in0.map((x, n) => `<span class="me-mu"><b>${esc(x)}</b>${btn('unmu', k + '|' + n, 'x', '', { c: 'icon', tip: 'Убрать' })}</span>`).join('')}`}${left.length ? `<select class="me-sel plus" data-p="mu|${k}" aria-label="Добавить атаку"><option value="">добавить…</option>${left.map(n => `<option>${esc(n)}</option>`).join('')}</select>` : ''}${in0.length > 1 || e.multiAny ? `<label class="me-ck"><input type="checkbox" data-c="any|${k}"${e.multiAny ? ' checked' : ''}>в любом сочетании</label>` : ''}`); return `<div class="me-fs">${out.join('')}</div>`; }
    if (e.cast) return `<div class="me-fs">${castHtml(e, f)}</div>`;
    if (a) row('Атака', `${sel(f + 'atk.mode', a.mode, [['melee', 'рукопашная'], ['ranged', 'дальняя'], ['both', 'обе']], 'Вид атаки')}${nm(f + 'atk.hit', sgn(a.hit), 'Бонус атаки')}${sel(f + 'atk.by', a.by || '', abOpts(), 'Откуда бонус')}${a.mode !== 'ranged' ? `<label>досягаемость ${nm(f + 'atk.reach', a.reach || '', 'Досягаемость')}</label>` : ''}${a.mode !== 'melee' ? `<label>дистанция ${nm(f + 'atk.r0', a.range?.[0] || '', 'Дистанция')}/${nm(f + 'atk.r1', a.range?.[1] || '', 'Предельная дистанция')}</label>` : ''}${btn('unatk', k, 'x', '', { c: 'icon', tip: 'Убрать атаку' })}`);
    if (a || e.dmg?.length) row('Урон', `${dmgRow(e.dmg, f, k + '|a')}${btn('addmg', k + '|a', 'plus', 'урон', { c: 'me-ch' })}`);
    if (s) {
      row('Спасбросок', `${sel(f + 'save.ab', s.ab, ABS.map(x => [x, ABG[x]]), 'Характеристика спасброска')}<label>Сл ${nm(f + 'save.dc', s.dc, 'Сложность')}</label>${sel(f + 'save.by', s.by || '', abOpts(), 'Откуда сложность')}${a ? '' : `${sel(f + 'save.shape', s.area?.shape || '', Object.entries(SHAPE), 'Кого задевает')}${s.area ? `<label>${nm(f + 'save.size', s.area.size, 'Размер области')} фт</label>${s.area.shape === 'line' ? `<label>ширина ${nm(f + 'save.width', s.area.width || '', 'Ширина линии')}</label>` : ''}` : ''}`}${btn('unsave', k, 'x', '', { c: 'icon', tip: 'Убрать спасбросок' })}`);
      row('Провал', `${dmgRow(s.dmg, f + 'save.', k + '|s')}${btn('addmg', k + '|s', 'plus', 'урон', { c: 'me-ch' })}${s.dmg?.length ? `<label class="me-ck"><input type="checkbox" data-f="${f}save.half"${s.half ? ' checked' : ''}>половина при успехе</label>` : ''}`);
    }
    if (a || s) { const L0 = a && !s ? e.cond || [] : s ? s.cond || [] : [], own = a && s ? e.cond || [] : [], w = s ? 's' : 'a', all = [...own.map(c => ['a', c]), ...L0.map(c => [w, c])];
      row('Состояния', `${all.map(([q, c]) => `<span class="me-mu"><b>${esc(c.toLowerCase())}</b>${btn('uncond', `${k}|${q}|${c}`, 'x', '', { c: 'icon', tip: 'Убрать' })}</span>`).join('')}<select class="me-sel plus" data-p="cond|${k}|${w}" aria-label="Добавить состояние"><option value="">добавить…</option>${P.CND.filter(c => !all.some(x => x[1] === c)).map(c => `<option value="${esc(c)}">${esc(c.toLowerCase())}</option>`).join('')}</select>${(e.cond || []).includes('Схвачен') ? `<label>Сл высвободиться ${nm(f + 'escape', e.escape || '', 'Сложность высвобождения')}</label>` : ''}${e.cond?.length ? sel(f + 'condMax', e.condMax || '', [['', 'любого размера'], ...[...SORD].slice(1, 5).map(z => [z, SIZE[z] + ' и меньше'])], 'На кого действует') : ''}`); }
    const plus = [a ? '' : btn('addatk', k, 'swords', 'атака', { c: 'me-ch' }), s ? '' : btn('addsave', k, 'shield', 'спасбросок', { c: 'me-ch' })].join(''); if (plus) row(a || s ? 'Ещё' : 'Добавить', plus); return `<div class="me-fs">${out.join('')}</div>`;
  }
  function castHtml(e, f) {
    const c = e.cast, k = e._k, by = {}, sl = !!c.slots, key = x => sl ? x.lv || 0 : x.n || 0; for (const x of c.list) (by[key(x)] ||= []).push(x); for (const r of S.rowsOf === k ? S.rows : []) by[r] ||= []; if (sl) for (const l in c.slots) by[l] ||= []; const ks = Object.keys(by).map(Number).sort((a, b) => sl ? a - b : (b || 99) - (a || 99)); if (!ks.length) { ks.push(0); by[0] = []; }
    const used = new Set(ks), next = sl ? [1, 2, 3, 4, 5, 6, 7, 8, 9].find(n => !used.has(n)) : [0, 3, 2, 1, 4, 5].find(n => !used.has(n));
    return `<div class="me-fr"><span class="me-l">Заклинания</span><div>${sel(f + 'cast.ab', c.ab, ABS.map(a => [a, ABN[a]]), 'Характеристика заклинаний')}<label>Сл ${nm(f + 'cast.dc', c.dc || '', 'Сложность')}</label><label>атака ${nm(f + 'cast.hit', c.hit != null ? sgn(c.hit) : '', 'Бонус атаки')}</label><label class="me-ck"><input type="checkbox" data-c="slots|${k}"${sl ? ' checked' : ''}>по ячейкам</label></div></div>`
      + ks.map(n => `<div class="me-fr" data-k="c-${n}">${sl ? `<span class="me-l">${n ? `${n}-й круг` : 'Заговоры'}</span>` : sel(`${f}cast.freq.${n}`, n, [[0, 'по желанию'], ...[1, 2, 3, 4, 5].map(x => [x, x + '/день'])], 'Как часто', 'me-l')}<div>${sl && n ? `<label>ячеек ${nm(`${f}cast.slot.${n}`, c.slots[n] || '', 'Ячеек')}</label>` : ''}${by[n].map(x => `<span class="me-mu${x.plain ? ' pl' : ''}"><b>${esc(x.name)}</b>${x.note ? `<i>${esc(x.note)}</i>` : ''}${btn('unsp', `${k}|${c.list.indexOf(x)}`, 'x', '', { c: 'icon', tip: 'Убрать' })}</span>`).join('')}<span class="me-spq"><input class="me-i" data-l="sp" data-v="${k}|${n}" value="${esc(S.sp?.id === k + '|' + n ? S.sp.q : '')}" placeholder="+ заклинание" aria-label="Добавить заклинание" autocomplete="off" spellcheck="false">${S.sp?.id === k + '|' + n ? sugHtml() : ''}</span></div></div>`).join('')
      + (next != null ? `<div class="me-fr"><span class="me-l"></span><div>${btn('sprow', k + '|' + next, 'plus', sl ? `${next}-й круг` : next ? next + '/день' : 'по желанию', { c: 'me-ch' })}</div></div>` : '');
  }
  const spFind = q => { const w = low(q); if (!w) return []; const a = []; for (const s of new Set(spellMap().values())) { const n = low(s.name), p = n.indexOf(w); if (p >= 0 || low(s.en).includes(w)) a.push([p === 0 ? 0 : p > 0 ? 1 : 2, s]); } return a.sort((x, y) => x[0] - y[0] || x[1].name.localeCompare(y[1].name, 'ru')).slice(0, 7).map(x => x[1]); };
  const sugHtml = () => { const l = S.sp.l; return l.length ? `<span class="me-sug">${l.map((s, n) => `<button type="button" class="${n === S.sp.i ? 'on' : ''}" ${A('sp', n)}><b>${esc(s.name)}</b><small>${s.lvl ? s.lvl + ' круг' : 'заговор'}</small></button>`).join('')}</span>` : S.sp.q.trim().length > 2 ? `<span class="me-sug"><em>В библиотеке такого нет. Enter запишет как есть</em></span>` : ''; };
  function addSpell(id, s, q) { const [k, n] = id.split('|'), e = eOf(k); if (!e) return; edit('', () => { const x = s ? { id: s.id, en: s.en, name: s.name } : { name: cap(q.trim()), plain: true }; if (e.cast.slots) { x.n = 0; if (+n) x.lv = +n; } else x.n = +n; e.cast.list.push(x); }); S.sp = { id, q: '', l: [], i: 0 }; draw(true); $m(`[data-l="sp"][data-v="${id}"]`)?.focus(); }
  function moreHtml() {
    const m = S.m; return sec('more', 'Заметки и метки', `<div class="me-row"><span class="me-l">Снаряжение</span>${inp('gear', m.gear || '', { c: 'me-i gr', ph: 'Кольчуга, щит, длинный меч' })}</div><div class="me-row"><span class="me-l">Метки</span>${inp('labels', (m.labels || []).join(', '), { c: 'me-i gr', ph: 'Акт 2, Болота', late: 1, dl: 'me-dl-lab', t: 'По меткам удобно искать в «Моих мобах»' })}</div>
      <div class="me-row"><span class="me-l"></span><label class="me-ck" title="Такой моб заменяет в бою двух мобов своей опасности"><input type="checkbox" data-f="elite"${m.elite ? ' checked' : ''}>Элитный: считается за двух, опыта вдвое больше</label></div>
      <textarea class="me-i me-note" data-f="note" rows="3" aria-label="Заметка" placeholder="Заметка для себя: повадки, речь, что при нём найдут">${esc(m.note || '')}</textarea>`);
  }

  /* ---------- правая сторона: статблок, с чего начать, готовые способности, фишка ---------- */
  function sideHtml() {
    const T = [...(S.isNew ? [['start', 'С чего начать']] : []), ['card', 'Статблок'], ['lib', 'Готовые способности'], ['pic', 'Фишка']]; return `<div class="me-tabs" role="tablist">${T.map(([k, t]) => `<button type="button" role="tab" class="${S.side === k ? 'on' : ''}" ${A('side', k)}>${t}</button>`).join('')}</div><div class="me-sb s-${S.side}" data-k="sb-${S.side}">${{ card: cardHtml, start: startHtml, lib: libHtml, pic: picHtml }[S.side]()}</div>`;
  }
  const live = () => L.fix({ ...rec(S.m), id: 'me-live', mine: true, img: S.img });
  const cardHtml = () => { const m = live(); if (!m.name) m.name = 'Имя моба'; return `<div class="me-page">${L.card(m).replace(/ title="Бросить[^"]*"/g, '').replace(/ draggable="true" data-vtt="[^"]*" title="[^"]*"/g, '')}</div>`; };
  function startHtml() {
    const q = S.q0 || '', l = q.trim() ? L.find(q, { limit: 8 }) : [], d = S.draft;
    return `${d ? `<button type="button" class="me-draft" ${A('draft')}>${i('refresh')}<span><b>Продолжить черновик</b><small>${esc(d.m.name || 'Без имени')}, ${new Date(d.at).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small></span></button>` : ''}
      <h5>Взять готового моба за основу</h5><input class="me-i" data-l="q0" value="${esc(q)}" placeholder="Имя, например «разбойник»" aria-label="Моб за основу" autocomplete="off" spellcheck="false"><div class="me-base">${l.map(m => `<button type="button" ${A('base', m.id)}>${L.token(m)}<span>${esc(m.name)}</span><small>опасность ${esc(m.cr)}</small></button>`).join('') || (q.trim() ? '<p class="me-no">Такого моба нет.</p>' : '')}</div>
      <h5>Вставить статблок текстом</h5><textarea class="me-i me-paste" data-l="paste" rows="4" spellcheck="false" aria-label="Статблок текстом" placeholder="Скопируйте статблок с dnd.su, ttg.club или из книги на английском и вставьте сюда. Числа, спасброски и атаки разложатся по полям."></textarea>
      <h5>Перенести из файла</h5><button type="button" class="me-file" ${A('file')}>${i('file')}<span><b>Выбрать файл</b><small>Картинка или файл Master's Grimoire. Можно просто бросить его в это окно.</small></span></button><p class="me-no">Или заполните поля слева: статблок соберётся сам.</p>`;
  }
  /* готовые способности бестиария: одно имя один раз, числа берутся у моба ближайшей опасности */
  let IDX = null;
  function index() {
    if (IDX?.n === L.all().length) return IDX; const M = new Map(); for (const m of L.all()) for (const e of [...m.traits, ...m.actions]) { if (/^мультиатак/i.test(e.name)) continue; const k = low(e.name) + '|' + (e.kind === 'trait' ? 't' : 'a'); (M.get(k) || M.set(k, { name: e.name, kind: e.kind, v: [] }).get(k)).v.push([m, e]); } IDX = { n: L.all().length, l: [...M.values()] }; return IDX;
  }
  function libHtml() {
    const o = S.lib ||= { q: '', k: '' }, w = low(o.q), c0 = P.crv(S.m.cr), near = x => x.v.reduce((a, b) => { const d = y => Math.abs(P.crv(y[0].cr) - c0) + (y[0].ed === '2024' ? 0 : .3); return d(b) < d(a) ? b : a; });
    let l = index().l.filter(x => !o.k || x.kind === o.k); if (w) l = l.map(x => { const n = low(x.name), p = n.indexOf(w), s = p === 0 ? 0 : p > 0 ? 1 : x.v.some(y => low(y[1].desc).includes(w)) ? 2 : x.v.some(y => low(y[0].name).includes(w)) ? 3 : -1; return [s, x]; }).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || b[1].v.length - a[1].v.length).map(x => x[1]); else l = l.sort((a, b) => b.v.length - a.v.length); const n = l.length; l = l.slice(0, 50).map(x => [x, near(x)]); S.libL = l;
    return `<div class="me-lq"><input class="me-i" data-l="lib" value="${esc(o.q)}" placeholder="Название или что делает: «паутина», «сбит с ног»" aria-label="Поиск способности" autocomplete="off" spellcheck="false">${sel0('libk', o.k, [['', 'все'], ...KS.slice(0, 5).map(k => [k, KN[k][0].toLowerCase()])])}</div>
      <div class="me-ll">${l.map(([x, [m, e]], n) => `<button type="button" ${A('take', n)} title="Добавить мобу. Числа пересчитаются под него">${i(KN[x.kind][2])}<span><b>${esc(x.name)}${L.mark(e) ? ` <i>(${esc(L.mark(e))})</i>` : ''}</b><small>${esc(m.name)}, опасность ${esc(m.cr)}${x.v.length > 1 ? ` и ещё ${x.v.length - 1}` : ''}</small><em>${esc(plain(e))}</em></span></button>`).join('') || '<p class="me-no">Ничего похожего. Попробуйте другое слово.</p>'}${n > 50 ? `<p class="me-no">Показаны первые 50 из ${n}. Уточните запрос.</p>` : ''}</div>`;
  }
  const sel0 = (l, cur, opts) => `<select class="me-sel" data-l="${l}">${opts.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const PAL = ['#8fa3bd', '#66788a', '#b9a27c', '#d9a441', '#e0703f', '#d8443a', '#b8396b', '#8a5fd0', '#4f7fe0', '#3fa7c9', '#3fae7f', '#7fae3f'];
  function picHtml() {
    const m = S.m, t = m.token, c = S.crop || [.5, .5, 1], src = S.art || S.img, q = low(S.iq); const ics = Object.keys(window.LIB_MON_IC || {});
    return `${src ? `<div class="me-crop" data-crop data-k="crop"><img src="${esc(urlOf(src))}" alt="" draggable="false"><i></i></div><div class="me-row"><input type="range" data-l="zoom" min="1" max="6" step=".02" value="${c[2]}" aria-label="Приблизить" ${S.art ? '' : 'disabled'}>${btn('pick', '', 'image', 'Другая', { c: 'me-b1 sm' })}${btn('nopic', '', 'trash', 'Убрать', { c: 'me-b1 sm' })}</div><p class="me-no">Потяните картинку, чтобы выбрать кадр для круглой фишки. Колесо приближает.</p>` : `<button type="button" class="me-file" ${A('pick')}>${i('image')}<span><b>Поставить картинку</b><small>Можно бросить файл в окно или вставить из буфера, Ctrl+V</small></span></button>`}
      <h5>${src ? 'Силуэт, если картинку убрать' : 'Силуэт'}</h5><div class="me-pal">${PAL.map(x => `<button type="button" class="${low(t.color) === x ? 'on' : ''}" style="--c:${x}" ${A('col', x)} aria-label="Цвет ${x}"></button>`).join('')}<label title="Свой цвет"><input type="color" data-f="color" value="${/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#66788a'}" aria-label="Свой цвет"></label></div>
      <div class="me-ics" style="--c:${esc(t.color || '#66788a')}">${ics.map(k => `<button type="button" class="${t.icon === k ? 'on' : ''}" ${A('icon', k)} aria-label="${k}"><svg viewBox="0 0 512 512"><path d="${window.LIB_MON_IC[k]}"/></svg></button>`).join('')}</div>`;
  }
  const URLS = new WeakMap(), urlOf = b => { if (typeof b === 'string') return b; let u = URLS.get(b); if (!u) { u = URL.createObjectURL(b); URLS.set(b, u); } return u; };

  /* ---------- картинка: полная (art) и круглый кадр для фишки (img) ---------- */
  const autoCrop = (w, h) => [.5, h > w * 1.15 ? Math.min(.5, w / h / 2 + .05) : .5, 1];
  async function cut(b, c, px = 512) { const im = await createImageBitmap(b); c ||= autoCrop(im.width, im.height); const s = Math.min(im.width, im.height) / c[2], x = clamp(c[0] * im.width - s / 2, 0, im.width - s), y = clamp(c[1] * im.height - s / 2, 0, im.height - s), k = Math.max(64, Math.min(px, Math.round(s))), cv = document.createElement('canvas'); cv.width = cv.height = k; cv.getContext('2d').drawImage(im, x, y, s, s, 0, 0, k, k); im.close(); return new Promise((ok, no) => cv.toBlob(q => q ? ok(q) : no(new Error('картинка не сохранилась')), 'image/webp', .9)); }
  async function setPic(f) {
    try { const art = await L.pics.shrink(f, 1600), im = await createImageBitmap(art), c = autoCrop(im.width, im.height); im.close(); const img = await cut(art, c); if (!S) return; S.art = art; S.crop = S.m.crop = c; S.img = img; S.side = 'pic'; touch(); draw(true); } catch (e) { console.error(e); toast('Эта картинка не открылась, попробуйте другую'); }
  }
  async function recut() { if (!S?.art) return; const c = S.crop; try { const img = await cut(S.art, c); if (S && S.crop === c) { S.img = img; S.m.crop = c.map(x => Math.round(x * 1e4) / 1e4); touch('crop'); } } catch (e) { console.error(e); } }
  function placeCrop() {
    const st = $m('.me-crop'), im = st?.querySelector('img'); if (!im) return; if (!im.naturalWidth) { im.onload = placeCrop; return; } const w = im.naturalWidth, h = im.naturalHeight, W = st.clientWidth; S.crop ||= S.m.crop || (S.art ? autoCrop(w, h) : [.5, .5, 1]);
    const c = S.crop, s = Math.min(w, h) / c[2], k = W / s; c[0] = clamp(c[0], s / 2 / w, 1 - s / 2 / w); c[1] = clamp(c[1], s / 2 / h, 1 - s / 2 / h); im.dataset.own = '1'; im.style.cssText = `width:${w * k}px;height:${h * k}px;left:${W / 2 - c[0] * w * k}px;top:${W / 2 - c[1] * h * k}px`;
  }
  function zoom(z) { if (!S.art) S.art = S.img; if (!S.art) return; S.crop = [...S.crop]; S.crop[2] = clamp(z, 1, 6); placeCrop(); const r = $m('[data-l="zoom"]'); if (r) r.value = S.crop[2]; clearTimeout(S.ct); S.ct = setTimeout(recut, 220); }
  function dragCrop(e, st) {
    const im = st.querySelector('img'); if (!im?.naturalWidth) return; e.preventDefault(); if (!S.art) S.art = S.img; st.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; const mv = q => { const c = [...S.crop]; c[0] -= (q.clientX - x) / im.offsetWidth; c[1] -= (q.clientY - y) / im.offsetHeight; x = q.clientX; y = q.clientY; S.crop = c; placeCrop(); }, up = () => { st.removeEventListener('pointermove', mv); st.removeEventListener('pointerup', up); st.removeEventListener('pointercancel', up); recut(); };
    st.addEventListener('pointermove', mv); st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  }

  /* ---------- действия ---------- */
  const flush = () => { clearTimeout(S.nt); const f = S.np; S.np = null; f?.(); };
  function field(f) { const el = f && $m(`[data-f="${f}"]`); if (!el) return; el.scrollIntoView({ block: 'center' }); el.focus(); el.select?.(); }
  function go(id) { const F = $m('.me-f'), s = $m(`[data-sec="${id}"]`); if (!s) return; S.sec = id; S.lock = Date.now() + 600; F.scrollTo({ top: s.offsetTop - F.offsetTop - 6, behavior: calm() ? 'auto' : 'smooth' }); draw(); }
  const calm = () => document.documentElement.classList.contains('no-anim') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  // поверх стола окно берёт его заголовки и курсор
  function look(w) { const v = typeof VT !== 'undefined' && VT.on && $('#vtt'), cs = v && getComputedStyle(v); w.classList.toggle('at', !!v); for (const k of ['--cu', '--cu-p']) cs ? w.style.setProperty(k, cs.getPropertyValue(k)) : w.style.removeProperty(k); }
  function openRow(k, only) { if (!k) return; if (only) S.open.clear(); S.open.add(k); draw(true); $m(`[data-k="${k}"]`)?.scrollIntoView({ block: 'nearest' }); }
  const part3 = (v, n = 3) => { const a = v.split('|'); return a.length > n ? [...a.slice(0, n - 1), a.slice(n - 1).join('|')] : a; };
  const DO = {
    close: () => close(), save: () => save(), undo: () => { flush(); step(-1); }, redo: () => step(1), go, side(v) { S.side = v; draw(true); if (v === 'start') $m('[data-l="q0"]')?.focus(); if (v === 'lib') $m('[data-l="lib"]')?.focus(); },
    add(v) { S.add = S.add === v ? '' : v; draw(true); $m('.me-add')?.scrollIntoView({ block: 'nearest' }); }, new(v) { const [k, w] = v.split('|'); if (w === 'lib') { S.add = ''; (S.lib ||= { q: '', k: '' }).k = k; S.addTo = k; return DO.side('lib'); } insert(fresh(w, k), k); },
    open(v) { S.open.has(v) ? S.open.delete(v) : S.open.add(v); draw(true); if (S.open.has(v)) $m(`[data-k="${v}"]`)?.scrollIntoView({ block: 'nearest' }); }, dup(v) { const e = eOf(v), c = { ...jsn(e), _k: uid(), name: e.name ? e.name + ' (копия)' : '' }; edit('', m => { m.E.splice(m.E.indexOf(e) + 1, 0, c); }); }, del(v) { const e = eOf(v); edit('', m => { m.E.splice(m.E.indexOf(e), 1); }); S.open.delete(v); toast(`Убрано: ${e.name || 'способность'}`, back()); },
    sv(a) { edit('', m => { const M = mods(m); m.save[a] = m.save[a] === M[a] ? M[a] + m.pb : M[a]; }); }, sk(k) { edit('', m => { const b = mods(m)[P.SKA[k]], v = m.sk[k]; if (v == null) m.sk[k] = b + m.pb; else if (v === b + m.pb) m.sk[k] = b + 2 * m.pb; else noSk(m, k); }); },
    def(v) { const [k, t] = v.split('|'); edit('', m => { const on = m.def[k].includes(t); for (const q of ['res', 'imm', 'vul']) m.def[q] = m.def[q].filter(x => x !== t); if (!on) m.def[k] = [...m.def[k], t].sort((a, b) => DTS.indexOf(a) - DTS.indexOf(b)); }); }, cimm(c) { edit('', m => { const l = m.def.cimm; m.def.cimm = l.includes(c) ? l.filter(x => x !== c) : [...l, c].sort((a, b) => P.CND.indexOf(a) - P.CND.indexOf(b)); }); },
    norm(k) { const N = norm(S.m.cr); edit('', m => { k === 'hp' ? setHp(m, N.hp) : m[k] = N[k]; }); draw(true); }, initp() { edit('', m => { const d = mods(m).dex, x = m.init - d; m.init = d + (x === 0 ? m.pb : x === m.pb ? 2 * m.pb : 0); }); draw(true); }, fit() { fit(S.fit.from, S.m.cr); }, nofit() { S.fit = null; draw(true); },
    undmg(v) { const [k, w, n] = v.split('|'), e = eOf(k); edit('', () => { const l = w === 's' ? e.save.dmg : e.dmg; l.splice(+n, 1); }); }, addmg(v) { const [k, w] = v.split('|'), e = eOf(k); edit('', () => { const l = w === 's' ? e.save.dmg ||= [] : e.dmg ||= []; l.push({ avg: 3, dice: '1к6', type: DTS.find(t => !l.some(x => x.type === t)) || 'огонь' }); }); },
    addatk(k) { const e = eOf(k); edit('', () => { const x = fresh('melee', e.kind); part0(e); e.atk = x.atk; e.dmg = x.dmg; }); draw(true); }, unatk(k) { const e = eOf(k); edit('', () => { delete e.atk; delete e.dmg; delete e.dmgExtra; delete e.cond; delete e.escape; delete e.condMax; if (e.tx?.h) { e.tx.a = [e.tx.a, e.tx.h].filter(Boolean).join(' '); delete e.tx.h; } }); }, addsave(k) { const e = eOf(k); edit('', () => { const x = fresh('save', e.kind); part0(e); e.save = x.save; if (e.atk) { delete e.save.area; e.save.half = false; e.save.dmg = []; e.tx = { ...e.tx, t: 'цель попадания' }; } }); draw(true); }, unsave(k) { const e = eOf(k); edit('', () => { const x = e.tx || {}; delete e.save; if (typeof x === 'object') { const a = [x.a, x.f].filter(Boolean).join(' '); delete x.t; delete x.f; delete x.s; if (a) x.a = a; else delete x.a; } }); },
    uncond(v) { const [k, q, c] = part3(v), e = eOf(k); edit('', () => { const o = q === 's' ? e.save : e; o.cond = (o.cond || []).filter(x => x !== c); if (!o.cond.length) delete o.cond; if (c === 'Схвачен') delete e.escape; }); }, unmu(v) { const [k, n] = v.split('|'), e = eOf(k); edit('', () => { if (e.multi) e.multi.splice(+n, 1); else { e.multiAny.of.splice(+n, 1); if (e.multiAny.of.length < 2) { e.multi = e.multiAny.of.map(name => ({ name, n: e.multiAny.n })); delete e.multiAny; } } if (e.multi && !e.multi.length) { delete e.multi; e.tx = { m: 'Совершает две атаки.' }; } }); },
    unraw(k) { const e = eOf(k); edit('', () => { delete e.raw; delete e.lost; e.tx ||= {}; }); draw(true); }, unsp(v) { const [k, n] = v.split('|'), e = eOf(k), x = e.cast.list[+n]; if (S.rowsOf !== k) { S.rowsOf = k; S.rows = []; } S.rows.push(e.cast.slots ? x.lv || 0 : x.n || 0); edit('', () => { e.cast.list.splice(+n, 1); }); }, sprow(v) { const [k, n] = v.split('|'), e = eOf(k); if (S.rowsOf !== k) { S.rowsOf = k; S.rows = []; } S.rows.push(+n); if (e.cast.slots && +n) edit('', () => { e.cast.slots[n] ||= +n > 5 ? 1 : +n > 3 ? 2 : 3; }); draw(true); $m(`[data-l="sp"][data-v="${v}"]`)?.focus(); }, sp(n) { addSpell(S.sp.id, S.sp.l[+n], S.sp.q); },
    base(id) { const m = L.get(id); if (m) { fill(m, { copy: !m.mine, img: typeof L.picOf(m) === 'string' ? null : L.picOf(m) }); if (m.mine) { delete S.m.id; delete S.m.from; } $m('.me-name')?.select(); } }, draft() { const d = S.draft; S.draft = null; if (d) { S.id = d.id && L.get(d.id) ? d.id : ''; const o = S.id && L.get(S.id); fill(d.m, { img: o?.img, art: o?.art }); } }, async file() { const l = await pickMany(); if (l?.length) dropFiles(l); },
    take(n) { const [x, [m, e]] = S.libL[+n], a = adapt(e, m); insert(a, S.addTo && S.addTo !== 'trait' && x.kind !== 'trait' ? S.addTo : x.kind === 'legendary' || x.kind === 'lair' ? x.kind : x.kind); S.addTo = ''; toast(`Добавлено: ${x.name}`); }, async pick() { const f = await pickFile('image/*'); if (f) setPic(f); }, nopic() { S.art = null; S.img = null; S.crop = null; delete S.m.crop; touch(); draw(true); }, col(v) { put('color', v); }, icon(v) { edit('', m => { m.token.icon = v; }); },
    stay() { S.ask = false; asked(); }, drop() { finish(null); },
  };
  // «своими словами» становится словами после чисел
  const part0 = e => { if (typeof e.raw === 'string') { e.tx = { a: e.raw }; delete e.raw; delete e.lost; } if (typeof e.tx === 'string') e.tx = e.tx.trim() ? { a: e.tx } : {}; e.tx ||= {}; };
  // щелчок по статблоку ведёт к полю
  function jump(t) {
    const q = s => t.closest(s), at = (el, a) => a[[...el.parentElement.children].indexOf(el)]; if (q('.mc-av')) return DO.side('pic'); const e = q('.mc-e[data-e]'); if (e) { const d = e.dataset.e, k = S.m.E.filter(x => (x.kind === 'trait') === (d[0] === 't'))[+d.slice(1)]?._k; openRow(k, true); return void $m(`[data-k="${k}"] .me-tx`)?.focus({ preventScroll: true }); }
    const n = q('.mc-n>div'), a = q('.mc-ab>div'), dl = q('.mc-dl>div'); if (n) return field(at(n, ['ac', 'hp.avg', 'init', 'cr'])); if (a) return field((q('.sv') ? 'save.' : 'ab.') + at(a, ABS)); if (q('.mc-t')) return field('name');
    if (dl) { const x = { 'Скорость': 'speed.walk', 'Навыки': '@abil', 'Уязвимости': '@def', 'Сопротивления': '@def', 'Иммунитеты': '@def', 'Защита': 'defNote', 'Чувства': 'senses.dark', 'Языки': 'langs', 'Снаряжение': 'gear', 'Опыт': 'cr' }[dl.firstElementChild.textContent]; return x?.[0] === '@' ? go(x.slice(1)) : field(x); } if (q('.mc-e')) field('note');
  }

  /* ---------- перетаскивание способности ---------- */
  function drag(e, b) {
    const row = b.closest('.me-e'), k = row.dataset.k, F = $m('.me-f'), line = document.createElement('i'); e.preventDefault(); line.className = 'me-line'; line.hidden = true; R.firstElementChild.append(line); row.classList.add('drag'); let to = null, y = e.clientY, tm = 0;
    const aim = () => { const fr = F.getBoundingClientRect(), w = R.firstElementChild.getBoundingClientRect(); if (y < fr.top + 46) F.scrollTop -= 14; else if (y > fr.bottom - 46) F.scrollTop += 14; to = null; for (const g of R.querySelectorAll('.me-g')) { const gr = g.getBoundingClientRect(); if (y < gr.top - 6 || y > gr.bottom + 6) continue; const rows = [...g.querySelectorAll('.me-e')], n = rows.find(r => { const q = r.getBoundingClientRect(); return y < q.top + q.height / 2; }), at = n ? n.getBoundingClientRect().top - 3 : rows.length ? rows.at(-1).getBoundingClientRect().bottom + 2 : gr.bottom - 6; to = { kind: g.dataset.kind, before: n?.dataset.k || '', y: at, x: gr.left, w: gr.width }; }
      line.hidden = !to; if (to) line.style.cssText = `top:${to.y - w.top}px;left:${to.x - w.left}px;width:${to.w}px`; tm = requestAnimationFrame(aim); };
    const mv = q => { y = q.clientY; }, up = q => { cancelAnimationFrame(tm); removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); line.remove(); row.classList.remove('drag'); if (q.type !== 'pointerup' || !to || to.before === k) return; edit('', m => { const x = eOf(k), n = m.E.indexOf(x); m.E.splice(n, 1); x.kind = to.kind; const at = to.before ? m.E.findIndex(z => z._k === to.before) : m.E.findLastIndex(z => z.kind === to.kind) + 1; m.E.splice(at || (to.before ? 0 : m.E.length), 0, x); }); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); tm = requestAnimationFrame(aim);
  }

  /* ---------- события ---------- */
  function onClick(e) {
    const t = e.target; e.stopPropagation(); if (!S) return; if (t === R) return close(); const a = t.closest('[data-a]'); if (a) { if (a.disabled) return; return void DO[a.dataset.a]?.(a.dataset.v || ''); } if (t.closest('.me-page')) { e.preventDefault(); return jump(t); } if (S.sp && !t.closest('.me-spq')) { S.sp = null; draw(); }
  }
  const FIVE = /^speed|^senses\.(?!pp)|reach$|\.size$|\.width$|\.r[01]$/;
  function onKey(e) {
    if (!S || !$('#pop').hidden || $('#mobimp')) return; const t = e.target, k = e.code, c = e.ctrlKey || e.metaKey, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { stop(); if (S.ask) return DO.stay(); if (S.sp?.l.length) { S.sp = null; return draw(true); } if (S.add) { S.add = ''; return draw(true); } return close(); }
    if (S.ask) { if (e.key === 'Enter') { stop(); save(); } return e.stopPropagation(); } if (c && k === 'KeyS') { stop(); return save(); } if (c && !e.altKey && (k === 'KeyZ' || k === 'KeyY') && !t.matches?.('[data-late],[data-l]')) { stop(); flush(); return step(k === 'KeyY' || e.shiftKey ? 1 : -1); }
    if (t.dataset?.l === 'sp' && S.sp) { const n = S.sp.l.length; if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { stop(); S.sp.i = (S.sp.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; return draw(); } if (e.key === 'Enter' && S.sp.q.trim()) { stop(); return addSpell(S.sp.id, S.sp.l[S.sp.i], S.sp.q); } }
    if (t.dataset?.l === 'q0' && e.key === 'Enter') { stop(); const b = $m('.me-base button'); return b?.click(); } if (t.dataset?.l === 'lib' && e.key === 'Enter') { stop(); return $m('.me-ll button')?.click(); }
    if (t.dataset?.f && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && t.tagName === 'INPUT') { const d = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1); if (t.hasAttribute('data-n')) { stop(); flush(); const f = t.dataset.f, v = (num(t.value) || 0) + d * (FIVE.test(f) && !e.shiftKey ? 5 : 1); put(f, String(v)); draw(true); t.select(); } else if (t.classList.contains('dice')) { const h = hd(dice(t.value)?.dice); if (h) { stop(); const f = t.dataset.f, n = Math.max(1, h.n + d); if (f === 'hp.dice') h.b += (n - h.n) * mods(S.m).con; put(f, hs(n, h.d, h.b)); draw(true); t.select(); } } }
    e.stopPropagation();
  }
  function onInput(e) {
    const t = e.target, f = t.dataset.f, l = t.dataset.l; if (!S) return; if (l) return local(l, t, e.type); if (!f || t.type === 'checkbox' || t.tagName === 'SELECT' || t.hasAttribute('data-late')) return; if (t.tagName === 'TEXTAREA') grow(t);
    if (t.hasAttribute('data-n') || t.classList.contains('me-tx')) { clearTimeout(S.nt); S.np = () => put(f, t.value); S.nt = setTimeout(() => S && flush(), t.classList.contains('me-tx') ? 260 : 420); return; } put(f, t.value);
  }
  function onChange(e) {
    const t = e.target, f = t.dataset.f, l = t.dataset.l, p = t.dataset.p, c = t.dataset.c; if (!S) return; if (l) return local(l, t, 'change'); flush();
    if (p) { const [w, k, q] = p.split('|'), x = eOf(k), v = t.value; t.value = ''; if (!v || !x) return; edit('', () => { if (w === 'mu') { if (x.multiAny) x.multiAny.of.push(v); else x.multi.push({ name: v, n: 1 }); } else { const o = q === 's' ? x.save : x; o.cond = [...o.cond || [], v]; if (v === 'Схвачен' && q === 'a') x.escape ||= 8 + S.m.pb + mods(S.m)[x.atk?.by || 'str']; } }); return draw(true); }
    if (c) { const [w, k] = c.split('|'), x = eOf(k); edit('', () => { if (w === 'any') { if (t.checked) { const l = x.multi.filter(y => !y.use); x.multiAny = { n: l.reduce((s, y) => s + (y.n || 1), 0), of: l.map(y => y.name) }; delete x.multi; } else { const n = x.multiAny.n, of = x.multiAny.of; x.multi = of.map((name, i) => ({ name, n: i ? 1 : Math.max(1, n - of.length + 1) })); delete x.multiAny; } } else if (t.checked) { x.cast.slots = {}; for (const s of x.cast.list) { const b = spellMap().get(low(s.name)); s.lv = b?.lvl || 0; s.n = 0; if (s.lv) x.cast.slots[s.lv] ||= s.lv > 5 ? 1 : s.lv > 3 ? 2 : 3; } } else { delete x.cast.slots; for (const s of x.cast.list) { s.n = s.lv ? 1 : 0; delete s.lv; } } S.rows = []; }); return draw(true); }
    if (!f) return; put(f, t.type === 'checkbox' ? t.checked : t.value); draw(true);
  }
  function local(l, t, type) {
    if (l === 'who') { S.only = !!t.value; return; } if (l === 'also') { S.also = t.checked; Store.save('pg.mob.also', S.also); return; } if (l === 'q0') { S.q0 = t.value; return draw(); } if (l === 'lib') { S.lib.q = t.value; return draw(); } if (l === 'libk') { S.lib.k = t.value; S.addTo = ''; return draw(); } if (l === 'zoom') return zoom(+t.value);
    if (l === 'sp') { if (type === 'change') return; S.sp = { id: t.dataset.v, q: t.value, l: spFind(t.value), i: 0 }; return draw(); } if (l === 'paste') { const v = t.value; if (type === 'change' || v.length < 40) return; const m = looks(v); if (m) { t.value = ''; pasted(m); } else if (v.length > 120) toast('Не похоже на статблок: не нашлись КД, хиты и характеристики'); }
  }
  const looks = t => { try { const m = P.statblock(t); if ((m.found?.head || 0) < 5) return null; delete m.found; return m; } catch (e) { console.error(e); return null; } };
  function pasted(m) { const was = empty(S.m); fill(m, { img: S.img, art: S.art }); toast(`Разобрано: ${m.name}, способностей ${m.traits.length + m.actions.length}`, was ? null : back('Вернуть прежнее')); }
  function onPaste(e) {
    if (!S || $('#mobimp')) return; const d = e.clipboardData, t = d.getData('text/plain'), im = [...d.files].find(f => /^image\//.test(f.type)); if (im && !t) { e.preventDefault(); return setPic(im); } if (!/\n/.test(t) || e.target.dataset?.l === 'paste' || e.target.matches?.('.me-tx,.me-note')) return; const m = looks(t); if (m) { e.preventDefault(); pasted(m); }
  }
  async function dropFiles(files) {
    const r = await read([...files]); if (!S) return; if (r.mobs.length === 1) { const x = r.mobs[0]; if (!S.id && x.m.id && !S.opt.save) S.id = x.m.id; fill(x.m, { img: x.img, art: x.art }); return toast(`Из файла: ${x.m.name}`); } if (r.mobs.length) return importWin(r); if (r.pics.length) return setPic(r.pics[0]); toast(r.items ? 'В файле предмет, а не моб' : r.bad[0] ? `${r.bad[0][0]}: ${r.bad[0][1]}` : 'В файле нет мобов');
  }
  function spy() { if (Date.now() < (S?.lock || 0) || !S) return; const F = $m('.me-f'), y = F.getBoundingClientRect().top + 90, end = F.scrollTop + F.clientHeight >= F.scrollHeight - 4; let k = 'fight'; for (const s of R.querySelectorAll('[data-sec]')) if (s.getBoundingClientRect().top <= y) k = s.dataset.sec; if (end && F.scrollTop) k = 'more'; if (k !== S.sec) { S.sec = k; draw(); } }

  /* ---------- открыть, сохранить, закрыть ---------- */
  function mount() {
    if (!R) {
      R = document.createElement('div'); R.id = 'mobedit'; R.className = 'me'; document.body.append(R); R.addEventListener('click', onClick); R.addEventListener('input', onInput); R.addEventListener('change', onChange); R.addEventListener('focusout', e => { if (S && e.target.dataset?.f) { flush(); draw(); } }); R.addEventListener('focusin', e => { if (e.target.matches('.n,.dice')) requestAnimationFrame(() => { if (document.activeElement === e.target) e.target.select(); }); });
      R.addEventListener('pointerdown', e => { const g = e.target.closest('[data-grip]'), c = e.target.closest('[data-crop]'); if (g) drag(e, g); else if (c) dragCrop(e, c); }); R.addEventListener('wheel', e => { if (e.target.closest('[data-crop]')) { e.preventDefault(); zoom(S.crop[2] * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); } }, { passive: false });
      R.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); R.classList.add('over'); } }); R.addEventListener('dragleave', e => { if (!R.contains(e.relatedTarget)) R.classList.remove('over'); }); R.addEventListener('drop', e => { R.classList.remove('over'); if (e.dataTransfer.files.length) { e.preventDefault(); e.stopPropagation(); dropFiles(e.dataTransfer.files); } });
    }
    const labs = [...new Set(L.mine.get ? L.all().filter(m => m.mine).flatMap(m => m.labels || []) : [])]; R.innerHTML = `<div class="me-w" role="dialog" aria-modal="true" aria-label="Редактор моба"><header class="me-h"></header><nav class="me-nav" aria-label="Разделы"></nav><main class="me-f"></main><aside class="me-s"></aside><div class="me-askw" hidden></div></div><datalist id="me-dl-mark">${['перезарядка 5–6', 'перезарядка 6', 'перезарядка 4–6', 'перезарядка после отдыха', '1/день', '2/день', '3/день', '3/день, в логове 4/день', 'стоит 2 действия'].map(x => `<option value="${x}">`).join('')}</datalist><datalist id="me-dl-lab">${labs.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
    look(R);
    R.hidden = false; $m('.me-f').addEventListener('scroll', spy, { passive: true }); document.documentElement.classList.add('me-open');
  }
  const need = Promise.all([L.load(), typeof libNeed === 'function' ? 0 : 0]);
  async function open(mob = null, opt = {}) {
    await need; if (S) { if (dirty()) { close(); return null; } finish(null); } const keep = document.activeElement;
    return new Promise(done => {
      let d = null; if (!mob && !opt.save) try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (!d?.m?.name && !(d?.m?.actions || []).length) d = null; } catch { d = null; }
      const m = mob ? take(mob) : blank(); if (mob && !mob.mine && !opt.save) { delete m.id; m.base ||= mob.name; delete m.from; } const pic = mob ? L.picOf(mob) : null, img = opt.img ?? (pic && typeof pic !== 'string' ? pic : null), art = mob?.art || null;
      S = { m, img, art, crop: m.crop || null, id: mob?.mine && !opt.save ? mob.id : '', base: !!mob, isNew: !mob, draft: d, opt, open: new Set(), side: mob ? 'card' : 'start', sec: 'fight', done, keep, also: !!opt.save && Store.load('pg.mob.also', false), hist: [], pos: 0, img0: img, art0: art }; S.hist.push(snap()); S.j0 = S.hist[0].j; mount(); paint(); $m(mob ? '.me-w' : '.me-name')?.focus?.();
    });
  }
  function asked() { const w = $m('.me-askw'); w.hidden = !S.ask; w.innerHTML = S.ask ? `<div class="me-ask" role="alertdialog" aria-label="Сохранить изменения?"><b>Сохранить изменения?</b><p>${esc(S.m.name || 'Моб без имени')} изменён и ещё не сохранён.</p><div><button type="button" class="primary" ${A('save')}>Сохранить</button><button type="button" ${A('drop')}>Не сохранять</button><button type="button" class="ghost" ${A('stay')}>Вернуться</button></div></div>` : ''; if (S.ask) w.querySelector('.primary').focus(); }
  function close() { if (!S) return; flush(); document.activeElement?.blur?.(); if (dirty() && !(S.isNew && empty(S.m))) { S.ask = true; return asked(); } finish(null); }
  function finish(out) { const s = S; S = null; clearTimeout(s.dt); clearTimeout(s.nt); if (!s.opt.save) localStorage.removeItem(DRAFT); document.documentElement.classList.remove('me-open'); if (calm()) { R.hidden = true; R.innerHTML = ''; } else { R.classList.add('bye'); setTimeout(() => { if (!S) { R.hidden = true; R.innerHTML = ''; } R.classList.remove('bye'); }, 160); } s.keep?.focus?.({ preventScroll: true }); s.done(out); }
  async function save() {
    if (!S || S.busy) return; document.activeElement?.blur?.(); flush(); S.ask = false; asked(); const name = S.m.name.trim(); if (!name) { const n = $m('.me-name'); n.focus(); n.classList.remove('bad'); void n.offsetWidth; n.classList.add('bad'); return toast('Дайте мобу имя'); }
    S.busy = true; const s = S, r = { ...rec(S.m), name }; if (S.img) r.img = S.img; if (S.art) r.art = S.art; if (s.id || r.from) r.touched = true;
    try { let out; if (s.opt.save) { let q = r; if (s.also) { const { id, ...x } = r, z = await L.mine.save(id && L.mine.get(id) ? { ...x, id, mine: true } : x); q = { ...r, id: z.id }; } out = await s.opt.save(q, { only: s.only }); } else { const { id, mine, ...q } = r; out = await L.mine.save(s.id ? { ...q, id: s.id, mine: true } : q); } if (S === s) finish(out); toast(`Сохранено: ${name}`); show(out?.id); } catch (e) { console.error(e); s.busy = false; toast('Не сохранилось. Попробуйте ещё раз'); }
  }
  // открытый под редактором бестиарий показывает сохранённого
  function show(id) { if (id && L.mine.get(id) && document.querySelector('#modal .mon-box')) L.open({ src: 'mine', sel: id, q: '', type: '', size: '', min: '', max: '', label: '' }); }
  addEventListener('keydown', onKey, true); addEventListener('paste', onPaste, true);

  /* =========================================================================
     Перенос из файлов: картинка Master's Grimoire с данными внутри, его файл моба или вся библиотека, набор .hydramobs, текст.
     Повторный перенос обновляет того же моба. Если его уже правили здесь, решает ведущий.
     ========================================================================= */
  const pickMany = (accept = '.png,.json,.hydramobs,.txt,image/png,application/json') => new Promise(ok => { const n = document.createElement('input'); n.type = 'file'; n.multiple = true; n.accept = accept; n.onchange = () => ok([...n.files]); n.oncancel = () => ok(null); n.click(); });
  const blobOf = async s => s instanceof Blob ? s : /^data:image\//.test(s || '') ? (await fetch(s)).blob() : null;
  async function read(files) {
    await need; const out = { mobs: [], items: 0, bad: [], pics: [] };
    const grim = async (d, folders, file) => {
      if (d.kind === 'item') { out.items++; return; } const m = P.grimoire(d, folders); m.id = 'my-mf-' + (String(d.id || '').replace(/[^\w-]/g, '_') || uid()); let art = null, img = null; try { art = await blobOf(d.art?.src); if (art) img = await cut(art, null); } catch (e) { console.error(e); art = null; } if (!m.token.icon) m.token = { icon: 'character', color: COL(m) }; out.mobs.push({ m, img, art, file, dir: folders.join(' / '), at: m.from.at });
    };
    const own = async (m, file) => { const { img, art, mine, at, ...o } = m; o.id = /^my-[\w-]+$/.test(o.id || '') ? o.id : 'my-' + uid(); out.mobs.push({ m: o, img: await blobOf(img), art: await blobOf(art), file, dir: '', at: at || 0 }); };
    for (const f of files) try {
      const h = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (h[0] === 0x89 && h[1] === 0x50) { const d = P.png(await f.arrayBuffer()); d ? await grim(d, [], f.name) : out.pics.push(f); continue; } if (/^image\//.test(f.type)) { out.pics.push(f); continue; } const t = await f.text(); let d;
      try { d = JSON.parse(t); } catch { const m = looks(t); m ? out.mobs.push({ m, img: null, art: null, file: f.name, dir: '', at: 0 }) : out.bad.push([f.name, 'это не файл с мобами']); continue; }
      const isOwn = x => x && typeof x === 'object' && x.name && (x.ab || x.actions || x.traits), n0 = out.mobs.length + out.items; if (P.isGrim(d) || d?.kind === 'item') await grim(d, [], f.name); else if (Array.isArray(d?.library)) { const D = new Map([...d.folders?.monster || [], ...d.folders?.item || []].map(x => [x.id, x])), path = id => { const r = [], s = new Set(); for (let x = D.get(id); x && !s.has(x.id); x = D.get(x.parent)) { s.add(x.id); r.unshift(String(x.name || '').trim()); } return r.filter(Boolean); }; for (const x of d.library) if (P.isGrim(x) || x?.kind === 'item') await grim(x, path(x.folder), f.name); }
      else for (const x of Array.isArray(d) ? d : Array.isArray(d?.mobs) ? d.mobs : [d]) { if (P.isGrim(x) || x?.kind === 'item') await grim(x, [], f.name); else if (isOwn(x)) await own(x, f.name); } if (out.mobs.length + out.items === n0) out.bad.push([f.name, 'в нём нет мобов']);
    } catch (e) { console.error(e); out.bad.push([f.name, 'не читается']); } return out;
  }
  const bareS = m => { const { at, mine, img, art, touched, _q, ...o } = m, c = e => { const { desc, by, ...r } = e; return r; }; return JSON.stringify({ ...o, traits: (m.traits || []).map(c), actions: (m.actions || []).map(c) }, (k, v) => k === 'by' ? undefined : v); };
  function stateOf(x) { const w = x.m.id && L.mine.get(x.m.id); if (!w) return 'new'; if (w.touched) return 'mod'; if (x.m.from) return w.from?.at === x.m.from.at ? 'same' : 'upd'; return bareS(w) === bareS(L.fix(jsn(x.m))) ? 'same' : 'upd'; }
  let BATCH = false; document.addEventListener('hydra-mobs', e => { if (BATCH) e.stopImmediatePropagation(); }, true);
  async function keep(x, copy) { const { id, ...o } = x.m, r = { ...o }; delete r.touched; if (x.img) r.img = x.img; if (x.art) r.art = x.art; if (copy) { r.name += ' (из файла)'; delete r.from; return L.mine.save(r); } return L.mine.save(id ? { ...r, id, mine: true } : r); }
  async function keepAll(l, tick) { const out = []; BATCH = true; try { for (const x of l) { out.push(await keep(x, x.how === 'copy')); tick?.(out.length); } } finally { BATCH = false; } document.dispatchEvent(new CustomEvent('hydra-mobs')); return out; }
  const report = r => [r.items ? `${r.items} ${pl(r.items, 'предмет пропущен', 'предмета пропущено', 'предметов пропущено')}: сюда переносятся только мобы` : '', ...r.bad.slice(0, 4).map(b => `${b[0]}: ${b[1]}`), r.bad.length > 4 ? `и ещё ${r.bad.length - 4}` : '', r.pics.length ? `${r.pics.length === 1 ? r.pics[0].name + ': просто картинка' : r.pics.length + ' ' + pl(r.pics.length, 'картинка', 'картинки', 'картинок')}, данных моба внутри нет` : ''].filter(Boolean);
  async function importFiles(files) {
    files ||= await pickMany(); if (!files?.length) return []; await need; const r = await read([...files]); if (!r.mobs.length) { toast(report(r)[0] || 'В файле нет мобов'); return []; }
    if (r.mobs.length === 1 && /new|upd/.test(stateOf(r.mobs[0]))) { const upd = stateOf(r.mobs[0]) === 'upd', out = await keepAll(r.mobs); toast(`${upd ? 'Обновлён' : 'Перенесён'}: ${out[0].name}`, { label: 'Открыть', run: () => open(L.get(out[0].id)) }); show(out[0].id); return out; }
    return importWin(r);
  }
  const ST = { new: ['новый', ''], upd: ['обновится', 'up'], same: ['уже есть', 'eq'], mod: ['вы его меняли', 'mod'] };
  function importWin(r) {
    $('#mobimp')?.remove(); const W = document.createElement('div'); W.id = 'mobimp'; W.className = 'me'; look(W); document.body.append(W); for (const x of r.mobs) { x.st = stateOf(x); x.how = x.st === 'mod' ? 'skip' : 'put'; x.on = x.st !== 'same'; L.fix(x.m); } const G = new Map(); for (const x of r.mobs) (G.get(x.dir) || G.set(x.dir, []).get(x.dir)).push(x); const rep = report(r); let busy = 0;
    const act = () => r.mobs.filter(x => x.on && x.how !== 'skip'), all = () => r.mobs.every(x => x.on), foot = () => { const n = act().length; return busy ? `<div class="im-bar"><i style="width:${busy / n * 100}%"></i></div><span>Переношу ${busy} из ${n}</span>` : `<label class="me-ck"><input type="checkbox" data-all${all() ? ' checked' : ''}>все</label><span>${rep.map(esc).join('<br>')}</span><button type="button" data-x>Отмена</button><button type="button" class="primary" data-ok${n ? '' : ' disabled'}>Перенести ${n || ''}</button>`; };
    const row = (x, n) => `<div class="im-r${x.on ? ' on' : ''}" data-n="${n}"><input type="checkbox"${x.on ? ' checked' : ''} aria-label="Перенести">${L.token({ id: 'im' + n, token: x.m.token, img: x.img })}<span><b>${esc(x.m.name)}</b><small>${esc(L.kindLine(x.m))}</small></span><em>${esc(x.m.cr)}</em>${x.st === 'mod' ? `<select class="me-sel" title="Вы меняли этого моба в HYDRA">${[['skip', 'оставить мой'], ['put', 'заменить из файла'], ['copy', 'добавить вторым']].map(([v, t]) => `<option value="${v}"${x.how === v ? ' selected' : ''}>${t}</option>`).join('')}</select>` : `<i class="${ST[x.st][1]}">${ST[x.st][0]}</i>`}</div>`;
    W.innerHTML = `<div class="me-w im" role="dialog" aria-modal="true" aria-label="Перенос мобов"><header class="im-h"><b>Перенос мобов</b><span>${r.mobs.length} ${pl(r.mobs.length, 'моб', 'моба', 'мобов')} в ${new Set(r.mobs.map(x => x.file)).size > 1 ? 'файлах' : 'файле «' + esc(r.mobs[0].file) + '»'}</span><button type="button" class="icon" data-x aria-label="Закрыть">${ic('x')}</button></header><div class="im-l">${[...G].sort((a, b) => !a[0] - !b[0] || a[0].localeCompare(b[0], 'ru')).map(([d, l]) => `${d || G.size > 1 ? `<h4>${esc(d || 'Без папки')}<small>${l.length}</small></h4>` : ''}<div class="im-g">${l.map(x => row(x, r.mobs.indexOf(x))).join('')}</div>`).join('')}</div><footer class="im-f">${foot()}</footer></div>`;
    return new Promise(done => {
      const re = () => { W.querySelector('.im-f').innerHTML = foot(); }, end = v => { removeEventListener('keydown', key, true); W.remove(); done(v); }, sync = () => { W.querySelectorAll('.im-r').forEach(e => { const x = r.mobs[+e.dataset.n]; e.classList.toggle('on', x.on); e.querySelector('input').checked = x.on; }); re(); };
      const key = e => { if (busy) return e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end([]); } else if (e.key === 'Enter' && !e.target.closest?.('button:not([data-ok]),select')) { e.preventDefault(); e.stopPropagation(); W.querySelector('[data-ok]').click(); } else e.stopPropagation(); }; addEventListener('keydown', key, true);
      W.onchange = e => { const t = e.target; if (t.matches('[data-all]')) { r.mobs.forEach(x => { x.on = t.checked; }); return sync(); } const x = r.mobs[+t.closest('.im-r')?.dataset.n]; if (!x) return; if (t.tagName === 'SELECT') { x.how = t.value; x.on = true; } else x.on = t.checked; sync(); };
      W.onclick = async e => { e.stopPropagation(); const t = e.target; if (busy) return; if (t === W || t.closest('[data-x]')) return end([]); const w = t.closest('.im-r'); if (w && !t.closest('input,select')) { const x = r.mobs[+w.dataset.n]; x.on = !x.on; return sync(); }
        if (t.closest('[data-ok]')) { const l = act(); busy = .01; re(); try { const out = await keepAll(l, n => { busy = n; re(); }); end(out); toast(`Перенесено: ${out.length} ${pl(out.length, 'моб', 'моба', 'мобов')}. Они в «Моих мобах»`); if (out.length) show(out[0].id); } catch (x) { console.error(x); busy = 0; re(); toast('Перенос прервался: на диске не осталось места'); } } };
      W.querySelector('[data-ok]')?.focus();
    });
  }

  return { open, import: importFiles, read, keep: x => keep(x), stateOf, busy: () => !!S || !!$('#mobimp'), _s: () => S };
})();
