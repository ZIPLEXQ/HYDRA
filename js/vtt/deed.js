/* Действие в общем виде. Удар, заклинание, умение и способность моба переводятся в одну запись, а бой (fight.js) и прицел (aim.js) работают только с ней.
   Считается по переданному листу или статблоку, а не по тому, что открыто на экране: ведущий бьёт за всех.
     d = { ref: откуда взято, src: 'atk' | 'spell' | 'feat' | 'mob', name, time: 'action' | 'bonus' | 'reaction' | 'leg' | 'free' | …,
           hit: { mod, dice: кубы к броску, kind: 'melee' | 'ranged' | 'both', reach, range: [обычная, дальняя], cf: с какого числа крит, why: [[adv | dis, причина]] } | null,
           dmg: [{ dice, type, or: [виды на выбор], to: [типы существ], off, hurt: кубы по раненому }],   more: [{ dice, type, n: подпись }] — урон по условию, добавляет ведущий,
           save: { ab, dc, half, cond, next: «при повторном провале», condMax, escape, nocov } | null,
           heal, tmp: кости,   cond: состояния без спасброска, condMax, escape, condIf: по условию,
           area: { shape, size, width, height, self: от себя } | null, rng: дистанция до цели или точки, n: целей, rays: лучей, pick: ведущий выбирает, кого задеть,
           dur: { left, who, end, next, save }, conc, lvl, use: { key, kind, n }, weapon, magic, mat, mast: приём оружия, multi, note }
           std: обычное действие, check: { n: имя проверки, dc } — бросок самого героя против сложности, plain: считать нечего, только сказать и потратить }
   ref: atk:ид | sp:ид | ft:ид | it:ид у героя, mob:a2 | mob:t0 | msp:a2:5 у моба, std:dash у всех. */
'use strict';
VT.deed = {
  AB: { сил: 'str', лов: 'dex', тел: 'con', инт: 'int', муд: 'wis', хар: 'cha' }, ABN: { str: 'Силы', dex: 'Ловкости', con: 'Телосложения', int: 'Интеллекта', wis: 'Мудрости', cha: 'Харизмы' }, ABS: { str: 'СИЛ', dex: 'ЛОВ', con: 'ТЕЛ', int: 'ИНТ', wis: 'МУД', cha: 'ХАР' },
  low: s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/−/g, '-').replace(/\s+/g, ' '),
  // разбор текста нужен заклинаниям и умениям; файл общий с редактором мобов
  ready() { return window.MobParse ? Promise.resolve() : libNeed('js/mobparse.js').catch(e => console.error(e)); },

  /* ---------- слова и числа ---------- */
  // «30 футов» → 30, «Касание» → 5, «На себя» → 0, без предела → Infinity
  ft(s) { s = this.low(s); if (!s || /себя/.test(s)) return 0; if (/касан/.test(s)) return 5; const m = s.match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(фут|фт|мил)/); return m ? parseFloat(m[1].replace(/\s/g, '').replace(',', '.')) * (m[2] === 'мил' ? 5280 : 1) : Infinity; },
  // «8к6» и два раза по «1к6» → «10к6»
  add(a, b = '', k = 1) {
    const T = new Map(); let mod = 0; const read = (s, k) => { for (const m of String(s || '').replace(/−/g, '-').matchAll(/([+-]?)\s*(?:(\d*)[кkdд](\d+)|(\d+))/gi)) { const g = (m[1] === '-' ? -1 : 1) * k; if (m[3]) T.set(+m[3], (T.get(+m[3]) || 0) + g * (+m[2] || 1)); else mod += g * m[4]; } };
    read(a, 1); read(b, k); const s = [...T].filter(x => x[1]).map(([f, n], i) => (n < 0 ? '−' : i ? '+' : '') + Math.abs(n) + 'к' + f).join(''); return s + (mod ? (mod < 0 ? '−' : s ? '+' : '') + Math.abs(mod) : '') || '0';
  },
  STEM: { огонь: /огн|огон/, холод: /холод/, электричество: /электр|молни/, звук: /звук/, кислота: /кислот/, яд: /(?<![а-я])яд/, некротический: /некрот/, излучение: /излучен/, психический: /психич/, 'силовое поле': /силов/, колющий: /колющ/, рубящий: /рубящ/, дробящий: /дробящ/ },
  type(s) { s = this.low(s); return DMG[s] ? s : Object.keys(this.STEM).find(k => this.STEM[k].test(s)) || ''; },
  NUM: { одно: 1, одного: 1, один: 1, два: 2, две: 2, двух: 2, двое: 2, три: 3, трех: 3, трое: 3, четыре: 4, четырех: 4, пять: 5, пяти: 5, шесть: 6, шести: 6, восемь: 8, восьми: 8, девять: 9, девяти: 9, десять: 10, десяти: 10, двенадцать: 12, двенадцати: 12 },
  cnt(s) { return +s || this.NUM[s] || 0; },
  tier: l => 1 + (l >= 5) + (l >= 11) + (l >= 17),

  /* ---------- из текста, когда готовых чисел нет ---------- */
  read(desc) {
    const q = this.low(desc), o = {}, P = window.MobParse, m = q.match(/(рукопашн|дальнобойн|дистанцион)\S* (?:бросок )?атак\S* заклинани/), s = q.match(/спасброс\S*\s+(сил|лов|тел|инт|муд|хар)[а-я]+/); if (m) o.attack = m[1] === 'рукопашн' ? 'melee' : 'ranged'; if (s) o.save = this.AB[s[1]];
    const D = P ? P.scanDmg(String(desc || '')).filter(d => d.dice).map(d => ({ dice: d.dice, type: d.type })) : []; if (D.length) o.dmg = D; const h = q.match(/восстан\S+[^.]{0,40}?(\d+к\d+(?:\s*[+-]\s*\d+)?)[^.]{0,12}хит|(\d+к\d+(?:\s*[+-]\s*\d+)?)[^.]{0,8}хит[^.]{0,20}восстан/); if (h) o.heal = (h[1] || h[2]).replace(/\s/g, ''); return o;
  },
  // область: сначала из дальности «На себя (15-футовый конус)», затем из описания
  area(range, desc) {
    const P = window.MobParse, r = String(range || ''), q = this.low(desc), sq = q.match(/квадрат\S*[^.]{0,40}?(\d+)[ -]?фут/); let a = /\(/.test(r) && !/мил/.test(r) ? P?.areaOf(r)?.a : null; if (!a && sq) a = { shape: 'cube', size: +sq[1] }; if (!a) a = P?.areaOf(String(desc || ''))?.a; if (!a || !a.size || a.size > 400) return null;
    const self = this.ft(r) === 0; a = { ...a, self }; if (!self && a.shape === 'emanation') a.shape = 'sphere'; if (self && a.shape === 'sphere') a.shape = 'emanation'; if (a.shape === 'line' && !a.width) a.width = 5; if (!self && /конус|лини/.test(a.shape)) a.self = true; return a;
  },
  // сколько целей называет текст
  many(q) { const m = q.match(/(?:^|[^а-я\d])(двух|трех|четырех|пяти|шести|восьми|девяти|десяти|двенадцати|два|три|четыре|пять|шесть|восемь|десять|\d+)\s+(?:[а-я]+\s+){0,2}(?:существ|цел[ея]|гуманоид|союзник|звер)/); return m ? clamp(this.cnt(m[1]), 1, 20) : 1; },

  /* ---------- удар с листа ---------- */
  // приём оружия (2024): что делает сам удар
  MAST: { отвлекающее: 'vex', ослабляющее: 'sap', замедляющее: 'slow', опрокидывающее: 'topple', секущее: 'graze', отталкивающее: 'push', прорубающее: 'cleave', быстрое: 'nick' },
  weapon(c, a) {
    const i = byId(c.items || [], a.item), n = this.low(a.name + ' ' + (i?.name || '')), W = (this._w ||= ((typeof L24 === 'function' && L24()?.weapons) || []).slice().sort((x, y) => y.name.length - x.name.length)).find(w => n.includes(this.low(w.name))); if (!i?.wp && !W) return null;
    return { name: W?.name || i.name, props: [...(i?.wp?.props || []), ...(W?.props || [])].map(this.low), far: i?.wp ? i.wp.range === 'ranged' : /дальноб/.test(this.low(W.kind)), mast: W?.mastery || '', magic: !!(i?.mg?.on || i?.mg?.rare || num(i?.mg?.bonus)), mat: /серебр/.test(n) ? 'silver' : /адамант/.test(n) ? 'adamantine' : '' };
  },
  atk(c, R, a) {
    const k = 'hit_' + a.id, w = this.weapon(c, a), sp = !w && this.lib({ name: a.name }, c.edition !== '2024'), s = String(a.range || ''), m = s.match(/(\d+)\s*\/\s*(\d+)/), one = m ? 0 : parseInt(s) || 0, thrown = w?.props.some(p => /метатель/.test(p)), far = m || one > 15 || (sp && sp.auto?.attack === 'ranged') || (!s && w?.far), rg = m ? [+m[1], +m[2]] : far ? [one || 60, one || 60] : null, pb = num(R.val.pb) || 0, mod = num(R.val['mod_' + a.ab]) || 0;
    const d = { ref: 'atk:' + a.id, src: 'atk', name: a.name || 'Атака', time: 'action', rng: 0, n: 1, weapon: !sp, magic: !!(sp || w?.magic || num(a.magic)), mat: w?.mat || '', cond: [], more: [], note: a.notes || '', dur: null };
    d.hit = { mod: rollVal(R, k), dice: (R.fxd?.[k] || []).join(''), kind: rg ? thrown || (m && !w?.far && w) ? 'both' : 'ranged' : 'melee', reach: rg ? 5 : one || 5, range: rg, cf: d.weapon ? this.critFrom(c) : 20, why: this.auto(c, R, k) }; if (d.hit.kind === 'ranged') d.hit.reach = 0;
    const main = R.val['dmg_' + a.id]; d.dmg = [...(main ? [{ dice: String(main), type: this.type(a.type) || a.type || '' }] : []), ...(a.extra || []).filter(x => x.dice).map(x => ({ dice: x.dice, type: this.type(x.type) || x.type || '', ...(x.to?.length ? { to: x.to } : {}), ...(x.off ? { off: 1 } : {}) }))];
    if (w?.props.some(p => /фехтов/.test(p))) d.fin = 1; if (w ? w.props.some(p => /легк/.test(p)) : !sp && /безоруж|кулак|рукопашн/.test(this.low(a.name))) { d.light = 1; if (!w) d.fist = 1; }
    if (d.dmg[0] && main) d.bare = a.addMod !== false && mod > 0 ? this.add(String(main), String(mod), -1) : String(main);
    if (w?.mast && (c.mastery || []).some(n => this.low(n) === this.low(w.name))) d.mast = { k: this.MAST[this.low(w.mast)] || '', n: w.mast, dc: 8 + pb + mod, mod, type: d.dmg[0]?.type || '' };
    return d;
  },
  // действие уже ушло, а оружие лёгкое: второй удар бонусным действием, с приёмом «Быстрое» в том же действии. Модификатор к урону даёт только стиль
  second(t, c, d) {
    const T = VT.turn, u = c.turn; if (!d.light || !T.counts(t) || !T.on(t) || !atkBlocked(c)) return; const F = (c.features || []).map(f => this.low(f.name)); d.twin = F.some(n => /^мастер (боя )?(с )?(двумя|двойн)/.test(n));
    d.hand = !d.fist && !u.off && (d.mast?.k === 'nick' || u.nick) ? 'nick' : !u.bonus && (d.fist || !u.off || d.twin) ? 'bonus' : ''; if (d.hand && !d.fist && d.bare && !F.some(n => /^(боевой стиль: )?(сражение|бой) (с )?двумя оруж/.test(n))) this.strip(d);
  },
  strip(d) { if (d.bare) d.dmg = d.dmg.map((q, i) => i ? q : { ...q, dice: d.bare }); return d; },
  // «Улучшенный критический удар» Чемпиона: 19–20, «Превосходный»: 18–20
  critFrom(c) { const F = (c.features || []).map(f => this.low(f.name)); return F.some(n => /превосходн\S* крит/.test(n)) ? 18 : F.some(n => /улучшенн\S* крит/.test(n)) ? 19 : 20; },
  // преимущество и помеха из самого листа: эффекты, истощение
  auto(c, R, k) { const o = [], e = typeof edAutoDis === 'function' && edAutoDis(c, /^hit_|^satk/.test(k) ? 'hit_' : k); if (e) o.push(['dis', typeof e === 'string' ? e : 'истощение']); for (const n of R.adv?.[k] || []) o.push(['adv', n]); for (const n of R.dis?.[k] || []) o.push(['dis', n]); return o; },
  // урон по желанию, который герой добавляет к удару раз в ход: скрытая (коварная) атака
  plus(c, R) { const f = (c.features || []).find(f => /^(скрыт|ковар)\S* атак/.test(this.low(f.name))); if (!f) return []; const l = (c.classes || []).find?.(x => /плут/i.test(x.name || ''))?.lvl || R.lvl || num(c.level) || 1, m = (f.name + ' ' + (f.roll || '')).match(/(\d+)[кkdд]6/i); return [{ k: 'sneak', n: f.name.replace(/\s*\d+к6.*$/i, ''), dice: (m ? m[1] : Math.ceil(l / 2)) + 'к6', id: f.id }]; },

  /* ---------- заклинание ---------- */
  lib(s, old) {
    const X = this._ix ||= (() => { const o = { id: new Map(), n24: new Map(), n14: new Map(), en: new Map() }; for (const [L, k] of [[window.LIB24?.spells, 'n24'], [window.LIB?.spells, 'n14']]) for (const x of L || []) { o.id.set(x.id, x); o[k].set(this.low(x.name), x); if (x.en && !o.en.has(this.low(x.en))) o.en.set(this.low(x.en), x); } return o; })(), n = this.low(s.name).replace(/\s*[\[(].*$/, '').trim();
    return X.id.get(s.libId || s.id) || (old ? X.n14.get(n) || X.n24.get(n) : X.n24.get(n) || X.n14.get(n)) || (s.en && X.en.get(this.low(s.en))) || null;
  },
  // K: { dc, atk, atkDice, why, mod: мод. характеристики, pl: уровень заклинателя, lvl: ячейка, old, ref }
  // урон этих заклинаний случится потом или вовсе от неудачи: при сотворении кости не бросаются
  LATER: /^(alter self|meld into stone|dimension door|forbiddance|teleport|wish|ebon might|breath of eons|spike growth|consecration|combustion|conjure minor elementals|blistering scales|death armor)$/,
  cast(s, K) {
    const L = this.lib(s, K.old), full = String(s.desc || ''), desc = L?.desc || full.split(/\n*(?:На больших уровнях|Улучшение заговора)\./)[0], high = L?.higher || full.match(/(?:На больших уровнях|Улучшение заговора)\.\s*([\s\S]+)$/)?.[1] || '', q = this.low(desc), H = this.low(high), P = window.MobParse; let A = L ? L.auto || {} : { ...this.read(desc), ...(s.roll && s.rollFx !== 'heal' && s.rollFx !== 'temp' ? { mine: s.roll } : {}) };
    if (!A.attack) { const m = q.match(/соверш\S+ (?:бросок |(две|три) )?(дальнобойн|рукопашн)\S+ атак\S* заклинанием/); if (m) { A = { ...A, attack: m[2] === 'рукопашн' ? 'melee' : 'ranged' }; if (m[1]) A.two = m[1] === 'две' ? 2 : 3; } }
    const l0 = num(s.lvl ?? L?.lvl) || 0, lvl = Math.max(l0, num(K.lvl) || 0), up = lvl - l0, T = this.tier(K.pl || 1), range = s.range || L?.range || '', en = this.low(L?.en || s.en).replace(/[’‘`]/g, "'"), rng = this.ft(range);
    const d = { ref: K.ref, src: 'spell', name: s.name || L?.name || 'Заклинание', time: s.time || L?.time || 'action', rng, n: 1, lvl, l0, magic: true, weapon: false, conc: !!(s.conc ?? L?.conc), cond: [], more: [], dmg: [], hit: null, save: null, area: null, note: '', lib: L?.id || '', en, pick: /существ\S* (?:на ваш выбор|по вашему выбору)|на ваш выбор[^.]{0,20}существ|выбранн\S+ вами существ/.test(q) ? 1 : 0 };
    /* кости */
    let D = (A.dmg || []).map(x => { const t = this.type(x.type), or = t ? null : Object.keys(this.STEM).filter(k => this.STEM[k].test(q)); return { dice: x.dice, type: t || or?.[0] || '', ...(or?.length > 1 ? { or } : {}) }; }); if (A.mine && !D.length) D = [{ dice: A.mine, type: '' }]; else if (A.mine) D[0].dice = A.mine;
    // второй урон идёт вместе с первым, только если они в одной фразе через «и»
    const both = (i => { const m = [...q.matchAll(/\d+к\d+/g)]; for (; i < D.length; i++) { const a = m.find(x => x[0] === D[i - 1].dice), b = m.find(x => x[0] === D[i].dice && x.index > (a?.index ?? 1e9)); if (!a || !b) break; const w = q.slice(a.index, b.index); if (/[.;:]|или/.test(w) || !/ и /.test(w) || /^[^.,;]{0,60}(?:в конце|в начале|следующ)/.test(q.slice(b.index))) break; } return i; })(1);
    // урон, о котором сказано в стороне от спасброска и попадания, сам не бросается
    const near = x => { const i = q.indexOf(x.dice); if (i < 0 || !A.save) return true; const a = q.lastIndexOf('.', q.lastIndexOf('.', i) - 1) + 1, b = q.indexOf('.', i); return /спасброс|провал|успе|попада/.test(q.slice(a, b < 0 ? undefined : b)); };
    if (en === 'toll the dead') { D = [{ dice: '1к8', hurt: '1к12', type: 'некротический' }]; if (T > 1) D[0] = { ...D[0], dice: T + 'к8', hurt: T + 'к12' }; }
    else if (A.cantripScale && T > 1 && en !== 'eldritch blast') D = D.map((x, i) => i && i >= both ? x : { ...x, dice: this.add('', x.dice, T) });
    d.dmg = D.slice(0, en === 'toll the dead' ? 1 : Math.max(1, both)); if (d.dmg[0] && !near(d.dmg[0]) && D.length === 1) { d.more = d.dmg; d.dmg = []; } else d.more = D.slice(d.dmg.length); if (d.more.length && d.dmg.length === 1 && d.more[0].dice === d.dmg[0].dice && d.more[0].type !== d.dmg[0].type && !d.dmg[0].or) { const S = d.more.filter(x => x.dice === d.dmg[0].dice); d.dmg[0] = { ...d.dmg[0], or: [d.dmg[0].type, ...S.map(x => x.type)] }; d.more = d.more.filter(x => !S.includes(x)); } if (this.LATER.test(en)) { d.more = [...d.dmg, ...d.more]; d.dmg = []; }
    const ups = up ? H.match(/урон[^.]{0,60}?увелич\S+ на (\d+к\d+|\d+) за кажд\S+ уров/)?.[1] || A.upcast || '' : '', cold = /^урон холод|урон холод\S* увел/.test(H) && d.dmg[0]?.type !== 'холод'; if (ups && d.dmg[0] && !cold) { d.dmg[0] = { ...d.dmg[0], dice: this.add(d.dmg[0].dice, ups, up) }; if (/^весь урон|^и (?:урон|начальн)|обоих эффектов|оба урона/.test(H)) d.more = d.more.map(x => ({ ...x, dice: this.add(x.dice, ups, up) })); } else if (ups && cold && d.more[0]) d.more[0] = { ...d.more[0], dice: this.add(d.more[0].dice, ups, up) };
    /* лучи и дротики */
    const ray = q.match(/(?:^|[^а-я\d])(два|две|три|четыре|пять|\d+)\s+(?:[а-я]+\s+){0,2}(?:луч|дротик|поток|осколк)/); if (en === 'eldritch blast') d.rays = T; else if (A.two) d.rays = A.two; else if (ray && /дополнительн\S+ (?:[а-я]+ )?(?:луч|дротик|поток|осколк)/.test(H)) d.rays = this.cnt(ray[1]) + up;
    /* лечение и временные хиты */
    if (A.heal || s.rollFx === 'heal') { const own = s.rollFx === 'heal' && s.roll; d.heal = this.add(A.heal || own, String((A.heal ? A.healAddMod || /модификатор/.test(q) : s.rollAdd === 'spell') ? K.mod || 0 : 0)); const h = up ? H.match(/лечени\S*[^.]{0,80}?увелич\S+ на (\d+к\d+|\d+)|хит\S*[^.]{0,60}?увелич\S+ на (\d+к\d+|\d+)/) : null; if (h || (up && A.upcast && !ups)) d.heal = this.add(d.heal, h ? h[1] || h[2] : A.upcast, up); if (!A.save && !A.attack) d.dmg = []; }
    const tmp = q.match(/(?:получа\S+|дарует) (\d+(?:к\d+)?(?:\s*\+\s*\d+)?) временн\S+ хит/); if (tmp && !d.dmg.length) { const m = up ? H.match(/на (\d+)/) : null; d.tmp = this.add(tmp[1], m ? m[1] : '', up); }
    /* попадание, спасбросок, состояния */
    if (A.attack) { const melee = A.attack === 'melee'; d.hit = { mod: K.atk || 0, dice: K.atkDice || '', kind: melee ? 'melee' : 'ranged', reach: melee ? rng || 5 : 0, range: melee ? null : [rng || 60, rng || 60], cf: 20, why: K.why || [] }; }
    const C = P?.conds(desc) || {}; if (A.save) d.save = { ab: A.save, dc: K.dc || 10, half: /половин|вдвое меньш/.test(q.replace(/(?:наполовину|на половину)[^.]{0,30}укрыти\S*|укрыти\S*[^.]{0,20}(?:наполовину|на половину)/g, ' ')), cond: C.cond || [], ...(C.condMax ? { condMax: C.condMax } : {}), nocov: /(?:укрыти\S+[^.]{0,60}(?:не|нет)|(?:не|нет)[^.]{0,60}укрыти)/.test(q) ? 1 : 0 }; else if (C.cond) { d.cond = C.cond; if (C.condMax) d.condMax = C.condMax; } if (C.condIf) d.condIf = C.condIf;
    if (A.save && A.attack) { d.more.push(...(d.save.cond.length ? [] : [])); if (en === 'ice knife') { d.blast = { ab: A.save, dc: K.dc, r: 5 }; d.save = null; } }
    /* где и сколько */
    if (!A.attack && en !== 'magic missile') { d.area = this.area(range, desc); if (d.area && H) { const g = H.match(/радиус\S*[^.]{0,20}увелич\S+ на (\d+) фут/); if (g && up) d.area.size += +g[1] * up; } if (d.area?.self && d.area.size === 5 && !d.save && !d.heal) { d.area = null; d.more = [...d.dmg, ...d.more]; d.dmg = []; } }   // заговоры-клинки бьют оружием, их урон — прибавка
    if (!d.area || d.heal) { d.n = this.many(q.replace(/урон\S*[^.]*/g, ' ')); if (up && /дополнительн\S+ (?:[а-я]+ )?(?:существ|цел|гуманоид|звер|союзник)/.test(H) && /за кажд\S+ уров/.test(H)) d.n += up; } if (rng === 0 && !d.area) { if (d.save || d.dmg.length) d.rng = Infinity; else d.self = true; }   // кара «на себя» бьёт того, по кому попали
    if (/(?:^|[^а-я])(?:существ|гуманоид|союзник|звер[ьяю]|цел[ьи](?![а-я]))/.test(q.split('.').slice(0, 2).join('.'))) d.whom = 1;
    // чего из текста не понять: заклинание на себя, кара по тому, кого ударили, область меньше, чем её свет
    const X = VT.fxs?.T[en]; if (X?.self) { d.self = true; d.area = d.hit = null; } if (X?.tgt) { d.self = false; d.rng = Infinity; d.whom = 1; } if (X?.area) d.area = { ...d.area, ...X.area };
    const r = VT.rules.rounds(s.dur || L?.dur), t = VT.rules.dur(desc); d.dur = r ? { left: r, who: 'src', end: 'start', ...(t?.save ? { save: 1 } : {}), ...(t?.next && !d.conc ? t : {}) } : t; if (r) d.keep = r;
    return d;
  },
  // K для героя: числа берутся из листа
  ofHero(c, R, ref, lvl) { return { dc: (num(R.val.sdc) || 0) + (R.fx?.sdc || 0), atk: rollVal(R, 'satk'), atkDice: (R.fxd?.satk || []).join(''), why: this.auto(c, R, 'satk'), mod: num(R.val['mod_' + c.spellAb]) || 0, pl: R.lvl || num(c.level) || 1, old: c.edition !== '2024', ref, lvl }; },
  spell(c, R, s, lvl) {
    const d = this.cast(s, this.ofHero(c, R, 'sp:' + s.id, lvl)); d.id = s.id; if (s.fx?.mods?.length) d.fx = s.fx; return d;
  },
  // доступные ячейки для заклинания: [{ l: круг, n: осталось, free }]
  slots(c, R, s) {
    const l = num(s.lvl) || 0; if (!l) return []; const o = [], f = s.free ? Math.max(0, (s.free.n === 'pb' ? num(R.val.pb) || 2 : num(s.free.n) || 0) - (num(s.free.used) || 0)) : 0; if (f) o.push({ l, n: f, free: 1 }); c.slots.forEach((x, i) => { if (i + 1 >= l && x.max - x.used > 0) o.push({ l: i + 1, n: x.max - x.used }); }); return o;
  },

  /* ---------- умение героя ---------- */
  expr(c, R, x) { if (!x.roll) return ''; const k = x.rollAdd, a = !k ? 0 : k === 'lvl' ? R.lvl || num(c.level) || 0 : k === 'spell' ? num(R.val['mod_' + c.spellAb]) || 0 : num(R.val[k]) || 0; return x.roll + (a ? (a > 0 ? '+' : '−') + Math.abs(a) : ''); },
  feat(c, R, f, any) {
    const q = this.low(f.desc), A = this.read(f.desc), e = this.expr(c, R, f), P = window.MobParse, d = { ref: 'ft:' + f.id, id: f.id, src: 'feat', name: f.name, time: f.type || 'action', rng: 0, n: 1, magic: true, weapon: false, cond: [], more: [], dmg: [], hit: null, save: null, area: null, note: '', dur: VT.rules.dur(f.desc), pick: 0 }, max = num(f.max) || 0; if (max) d.use = { key: f.id, kind: 'feat', n: max - (f.used || 0) }; if (f.fx?.mods?.length) d.fx = f.fx;
    if (e && f.rollFx === 'heal') d.heal = e; else if (e && f.rollFx === 'temp') d.tmp = e;
    if (A.save && /сложност|(?:^|[^а-я])сл(?:[^а-я]|$)/.test(q)) {
      const ab = q.match(/(?:сл|сложност)[^.]{0,90}модификатор\S* (?:вашей |вашего )?(сил|лов|тел|инт|муд|хар)/)?.[1], pb = num(R.val.pb) || 0, md = k => num(R.val['mod_' + k]) || 0, C = P?.conds(f.desc) || {}, D = e && !f.rollFx ? [{ dice: e, type: A.dmg?.[0]?.type || this.type(q.match(/урон\S* [а-я ]{3,30}/)?.[0]) || '' }] : A.dmg || [];
      d.save = { ab: A.save, dc: ab ? 8 + pb + md(this.AB[ab]) : /заклинани/.test(q) && num(R.val.sdc) ? num(R.val.sdc) + (R.fx?.sdc || 0) : 8 + pb + Math.max(md('con'), md(c.spellAb || 'con')), half: /половин/.test(q), cond: C.cond || [], ...(C.condMax ? { condMax: C.condMax } : {}) }; d.dmg = D.slice(0, 1); d.area = this.area('На себя', f.desc); if (!d.area) { d.rng = +(q.match(/в пределах (\d+) фут/)?.[1] || 0) || 5; d.n = this.many(q); }
    }
    if (!d.save && !d.area) { const r = q.match(/(?:существ|союзник|цел)[^.]{0,60}в пределах (\d+) фут/); if (/касан|прикосн|касаетесь|наложени\S* рук|возложени\S* рук/.test(q)) d.rng = 5; else if (r) d.rng = +r[1]; else d.self = true; }
    return any || d.save || d.heal || d.tmp || d.dmg.length || d.fx ? d : null;
  },
  // зелье: лечит, даёт временные хиты или эффект тому, кто выпьет
  item(i) {
    const pot = i.cat === 'potion', own = /^зель/i.test(i.name || '') && this.low(i.desc).match(/(?:восстанавлива|возвраща|лечит|хит)[^.]{0,40}?(\d+к\d+(?:\s*\+\s*\d+)?)/)?.[1], heal = (pot && i.heal) || own || (pot && !itemMine(i) ? '2к4+2' : ''), fx = pot && i.fx?.mods?.length; if (!(pot || own) || itemCast(i).length || !(heal || num(i.thp) || fx)) return null;
    return { ref: 'it:' + i.id, id: i.id, src: 'item', name: i.name || 'Зелье', time: i.act || 'bonus', rng: 5, n: 1, magic: true, weapon: false, cond: [], more: [], dmg: [], hit: null, save: null, area: null, note: '', dur: null, use: { key: i.id, kind: 'item', n: num(i.qty) || 0 }, ...(heal ? { heal } : {}), ...(num(i.thp) ? { tmp: String(num(i.thp)) } : {}), ...(fx ? { fx: i.fx } : {}) };
  },

  /* ---------- обычные действия: Рывок, Захват, Засада… ---------- */
  // «Хитрое действие» плута и «Ловкое бегство» моба: то же самое бонусным действием
  quick(t, k, c) { if (!/^(dash|disengage|hide)$/.test(k) || (c ? c.turn?.bonus : t.bonus)) return false; return (c ? c.features : VT.mob.of(t)?.actions || []).some(f => { const n = this.low(f.name); return /^хитр\S* действи/.test(n) || (k !== 'dash' && /^(ловкое бегство|проворн\S* побег)/.test(n)); }); },
  std(t, k, c, R) {
    const S = VT.STD[k]; if (!S) return null; const g = c ? q => num(rollVal(R, q)) || 0 : VT.bonus.of(t) || (() => 0), pb = (c ? num(R.val.pb) : g('pb')) || 2, n = t.n || 1, d = { ref: 'std:' + k, src: 'std', std: k, name: S[0], time: this.quick(t, k, c) ? 'bonus' : 'action', rng: 5, n: 1, magic: false, weapon: false, cond: [], more: [], dmg: [], hit: null, save: null, area: null, note: S[2], dur: null };
    if (k === 'stand') { if (!(c ? c.conditions : t.cond || []).includes('Сбит с ног')) return null; d.time = 'free'; }
    if (k === 'escape') { const f = (t.fx || []).find(q => q.esc && q.cond), [q, N] = g('sk_athletics') >= g('sk_acrobatics') ? ['sk_athletics', 'Атлетика'] : ['sk_acrobatics', 'Акробатика']; if (!f) return null; d.free = f.id; d.check = { n: N, dc: f.esc }; d.hit = { mod: g(q), dice: c ? (R.fxd?.[q] || []).join('') : '', kind: 'self', reach: 0, range: null, cf: 99, why: c ? this.auto(c, R, q) : [] }; }
    // захват и толчок заменяют один удар из действия «Атака»; спасбросок цель выбирает сама
    if (k === 'grapple' || k === 'shove') { if (c) d.src = 'atk'; const dc = 8 + g('mod_str') + pb; d.save = { ab: 'str', alt: 'dex', dc, half: false, cond: [k === 'shove' ? 'Сбит с ног' : 'Схвачен'], condMax: n < 1 ? 'M' : n < 2 ? 'L' : n < 3 ? 'H' : '', nocov: 1, ...(k === 'grapple' ? { escape: dc } : {}) }; }
    else if (k !== 'help') { d.self = true; d.rng = 0; } if (k === 'hide') { d.check = { n: 'Скрытность', dc: 15 }; d.hit = { mod: g('sk_stealth'), dice: c ? (R.fxd?.sk_stealth || []).join('') : '', kind: 'self', reach: 0, range: null, cf: 99, why: c ? this.auto(c, R, 'sk_stealth') : [] }; d.cond = ['Невидим']; }
    return d;
  },

  /* ---------- способность моба ---------- */
  mob(m, e, ref) {
    const a = e.atk, S = e.save, tx = (typeof libMon !== 'undefined' && !libMon.stub && (e.desc || libMon.text?.(e))) || e.desc || '', q = this.low(tx).replace(/\[\[[^\]]*\]\]/g, ' '), conv = L => (L || []).map(x => ({ dice: x.dice || String(x.avg), type: x.type || '', ...(x.or ? { or: [x.type, ...x.or].filter(Boolean) } : {}) })), time = { action: 'action', bonus: 'bonus', reaction: 'reaction', legendary: 'leg' }[e.kind] || 'free', mg = (m.traits || []).some(t => /магическ\S* (?:оружи|атак)/.test(this.low(t.name)));
    const d = { ref, src: 'mob', name: e.name, time, rng: 0, n: 1, magic: !a || mg || /заклинани/.test(q.slice(0, 60)), weapon: !!a, mat: '', cond: e.cond || [], more: conv(e.dmgExtra), dmg: conv(e.dmg), hit: null, save: null, area: null, dur: VT.rules.dur(tx), note: '', pick: /существ\S* по (?:его|ее|своему|их) выбору|на (?:его|ее|свой) выбор/.test(q) ? 1 : 0, ...(e.condMax ? { condMax: e.condMax } : {}), ...(e.escape ? { escape: e.escape } : {}), ...(e.condIf ? { condIf: e.condIf } : {}) };
    if (a) d.hit = { mod: a.hit, dice: '', kind: a.mode || 'melee', reach: a.mode === 'ranged' ? 0 : a.reach || 5, range: a.range || null, cf: 20, why: [] };
    if (S) { d.save = { ab: S.ab, dc: S.dc, half: !!S.half, cond: S.cond || [], ...(S.condNext ? { next: S.condNext } : {}), ...(S.condMax ? { condMax: S.condMax } : {}), ...(S.escape ? { escape: S.escape } : {}), ...(S.condIf ? { condIf: S.condIf } : {}) }; if (a) d.save.dmg = conv(S.dmg); else d.dmg = [...d.dmg, ...conv(S.dmg)]; d.more.push(...conv(S.dmgExtra)); }
    if (S?.area) { d.area = { ...S.area, self: /cone|line|emanation/.test(S.area.shape) || !/в (?:точке |пределах )/.test(q) }; if (d.area.shape === 'line' && !d.area.width) d.area.width = 5; }
    const far = [...q.matchAll(/в пределах (\d+) ?ф/g)].map(x => +x[1]).filter(x => x !== S?.area?.size); if (!a && !d.area?.self) { d.rng = far[0] || (d.area ? 120 : 60); d.n = d.area ? 1 : this.many(q); } if (!a && !S && !d.dmg.length) {
      // лечит себя или того, кого касается
      const h = time !== 'free' && q.match(/(?:восстанавлива|возвраща|получа)\S*[^.]{0,60}?(?:\d+ \((\d+к\d+(?: ?[+−-] ?\d+)?)\)|(\d+)) (временн\S+ )?хит/); if (h) d[h[3] ? 'tmp' : 'heal'] = (h[1] || h[2]).replace(/ /g, '').replace('-', '−');
      if (h && (/касан|касается/.test(q) || (far[0] && !/^схвач|схвачено или очаров/.test(q)))) d.rng = /касан|касается/.test(q) ? 5 : far[0]; else { d.self = true; d.rng = 0; }
    }
    const kd = d.self && time === 'reaction' && q.match(/добавля\S+ (\d+) к кд/); if (kd) { if (/magic missile/i.test(tx)) d.en = 'shield'; else { d.parry = +kd[1]; if (/до начала \S+ следующего хода/.test(q)) d.long = 1; } }
    d.use = e.recharge ? { key: ref, kind: 'recharge', n: e.recharge } : e.rechargeRest ? { key: ref, kind: 'rest', n: 1 } : e.perDay ? { key: ref, kind: 'day', n: e.perDay } : e.kind === 'legendary' ? { key: 'leg', kind: 'leg', n: e.cost || 1 } : null; if (!d.use) delete d.use;
    if (e.multi) d.multi = e.multi.map(x => ({ n: x.n || 1, name: x.name })); else if (e.multiAny) d.any = { n: e.multiAny.n, of: e.multiAny.of }; else if (!a && !S && e.kind === 'action' && /^мультиатака/.test(this.low(e.name))) { const of = (m.actions || []).filter(z => z.atk && z.kind === 'action').map(z => z.name), w = q.match(/две|два(?!д)|дважды|три|трижды|четыре|пять|шесть/)?.[0]; if (of.length) d.any = { n: !w ? 2 : /^(?:две|два|дважды)/.test(w) ? 2 : /^три/.test(w) ? 3 : { четыре: 4, пять: 5, шесть: 6 }[w], of, loose: 1 }; } if (d.multi || d.any) { d.self = false; d.rng = Infinity; } if (e.conc) d.conc = true; if (e.when) d.when = e.when; if (e.lvl) d.lvl = e.lvl; return d;
  },
  // заклинание из статблока: своя сложность, свой бросок атаки
  mobSpell(m, e, i, ref) {
    const C = e.cast, x = C?.list?.[i]; if (!x) return null; const d = this.mobCast(m, C, x, this.lib({ id: x.id, name: x.name }), +(String(x.note || '').match(/(\d+)/)?.[1] || 0), ref); if (x.n) d.use = { key: ref, kind: 'day', n: x.n }; return d;
  },
  mobCast(m, C, x, L, v, ref) {
    const cr = typeof libMon !== 'undefined' && libMon.crv ? libMon.crv(m.cr) : num(m.cr) || 0, d = this.cast({ id: x.id, libId: x.id, name: x.name, lvl: L?.lvl ?? 0, range: L?.range, dur: L?.dur, conc: L?.conc, time: L?.time, desc: L?.desc }, { dc: C.dc, atk: C.hit ?? C.dc - 8, mod: Math.floor(((m.ab?.[C.ab] || 10) - 10) / 2), pl: L?.lvl ? 1 : v || Math.max(1, Math.min(20, cr)), lvl: L?.lvl ? v : 0, old: m.ed === '2014', ref });
    d.src = 'mob'; d.spell = 1; return d;
  },
  // «Творит …»: за действием моба стоит заклинание. Если их несколько, d.opts — список имён, выбранное идёт в ссылке: mob:a3:1
  entry(m, e, ref, n) {
    const d = this.mob(m, e, ref); if (e.cast || e.atk || e.save || e.dmg || e.multi || e.multiAny || d.any || d.time === 'free' || d.heal || d.tmp || d.en || d.parry) return d;
    const s = String(e.desc || libMon.text?.(e) || '').replace(/^Триггер:[^.]*\.\s*/, ''), i = s.search(/твор[ия]т/i), q = i < 0 || i > 90 ? '' : s.slice(i).split(/\.(?:\s|$)/)[0], L = [...q.matchAll(/\[\[([^\]|]*)\|([^\]]*)\]\]/g)]; if (!L.length) return d;
    const C = [...(m.actions || []), ...(m.traits || [])].find(z => z.cast)?.cast, dc = +q.match(/Сл (\d+)/)?.[1] || C?.dc; if (!dc) return d; if (L.length > 1 && n == null) { d.opts = L.map(z => z[2]); d.self = true; return d; }
    const z = L[n || 0], x = z && (C?.list?.find(y => y.en === z[1]) || { name: z[2] }), lb = x && this.lib({ id: x.id, name: x.name, en: z[1] }); if (!lb) return d; const o = this.mobCast(m, { ...C, dc, ...(C?.dc === dc ? {} : { hit: dc - 8 }) }, { id: lb.id, name: lb.name }, lb, +q.match(/на (\d)-м круге/)?.[1] || 0, n == null ? ref : ref + ':' + n);
    Object.assign(o, { name: e.name, via: lb.name, time: d.time }, /на себя/.test(q) ? { self: true, rng: 0, area: null, n: 1 } : {}); if (d.use) o.use = d.use; else delete o.use; return o;
  },

  /* ---------- по ссылке ---------- */
  // лист героя этой фишки: у ведущего из мира, у игрока — открытый свой
  hero(t) { const a = VT.actorOf(t); if (!VT.host) return a && a.id === VT.hero.id && VT.hero.c ? VT.hero.c : null; return a?.kind === 'pc' && a.char ? normalize(VT.clone(a.char)) : null; },
  // o: { c, R — уже посчитанный лист, lvl — круг ячейки, any — и то, где считать нечего }
  of(t, ref, o = {}) {
    const [k, id, n] = String(ref).split(':'), c = o.c || this.hero(t); let d = null;
    if (k === 'std') return this.std(t, id, c, c && (o.R || calc(c)));
    if (/^(atk|sp|ft|it)$/.test(k)) { if (!c) return null; const R = o.R || calc(c); if (k === 'atk') { const a = byId(c.attacks, id); d = a && this.atk(c, R, a); if (d) this.second(t, c, d); } else if (k === 'sp') { const s = byId(c.spells, id); d = s && this.spell(c, R, s, o.lvl); } else if (k === 'it') { const i = byId(c.items, id); d = i && this.item(i); } else { const f = byId(c.features, id); d = f && this.feat(c, R, f, o.any); } }
    else { const m = VT.mob.of(t), e = m && (id?.[0] === 't' ? m.traits : m.actions)?.[+id.slice(1)]; if (e) d = k === 'msp' ? this.mobSpell(m, e, +n, ref) : this.entry(m, e, k + ':' + id, n == null ? null : +n); }
    return d || null;
  },
  // есть ли что считать: бросок, спасбросок, урон, лечение, состояние
  acts: d => !!d && !!(d.std || d.hit || d.save || d.dmg.length || d.heal || d.tmp || d.cond.length || d.multi || d.any || d.opts || d.parry),
  // удары мультиатаки → список ссылок; из «любых» берём те, что достают
  parts(t, d, far) {
    const m = VT.mob.of(t); if (!m) return []; const find = n => { const q = this.low(n), L = m.actions || [], i = L.findIndex(e => this.low(e.name) === q), j = i < 0 ? L.findIndex(e => e.kind === 'action' && !e.multi && !e.multiAny && (this.low(e.name).startsWith(q.slice(0, 5)) || q.startsWith(this.low(e.name).slice(0, 5)))) : i; return j < 0 ? null : 'mob:a' + j; }, out = [];
    if (d.multi) { for (const x of d.multi) { const r = find(x.name); if (r) for (let i = 0; i < x.n; i++) out.push(r); } return out; }
    const L = (d.any?.of || []).map(find).filter(Boolean).map(r => [r, this.of(t, r)]).filter(x => x[1]?.hit), fit = L.filter(([, x]) => x.hit.kind !== 'ranged' ? far <= (x.hit.reach || 5) + .5 || (x.hit.range && far <= x.hit.range[0]) : far > 5.5 && far <= x.hit.range[0]), r = (fit[0] || L.find(([, x]) => x.hit.range) || L[0])?.[0]; if (r) for (let i = 0; i < (d.any.n || 1); i++) out.push(r); return out;
  },
  // полный текст действия обычными словами
  text(t, ref, c) {
    const [k, id, n] = String(ref).split(':'), of = L => byId(L || [], id); if (k === 'std') return VT.STD[id]?.[2] || ''; if (k === 'atk') return of(c?.attacks)?.notes || ''; if (k === 'sp') { const s = of(c?.spells); return s?.desc || (s && this.lib(s, c.edition !== '2024')?.desc) || ''; } if (k === 'ft') return of(c?.features)?.desc || ''; if (k === 'it') return of(c?.items)?.desc || '';
    const m = VT.mob.of(t), e = m && (id?.[0] === 't' ? m.traits : m.actions)?.[+id.slice(1)]; if (!e) return ''; if (k === 'msp') { const x = e.cast?.list?.[+n]; return (x && this.lib({ id: x.id, name: x.name })?.desc) || ''; } const L = this.entry(m, e, k + ':' + id, n == null ? null : +n).lib; return [String(e.desc || libMon.text?.(e) || '').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[|\]\]/g, ''), L && this.lib({ id: L })?.desc].filter(Boolean).join('\n\n');
  },
  // коротко, что сделает: для подсказок и панели действий
  brief(d) {
    const o = [], D = d.dmg.filter(x => !x.to && !x.off); if (d.opts) return 'на выбор: ' + d.opts.join(', '); if (d.parry) return `+${d.parry} к КД${d.long ? ' до своего хода' : ' против удара'}`; if (d.via) o.push(d.via + (d.lvl > d.l0 ? `, ${d.lvl} круг` : '')); if (d.check) return `${d.check.n} ${sg(d.hit.mod)} против Сл ${d.check.dc}`; if (d.hit) o.push(sg(d.hit.mod) + ' к попаданию'); if (d.save) o.push(`спасбросок ${this.ABN[d.save.ab]}${d.save.alt ? ' или ' + this.ABN[d.save.alt] : ''} Сл ${d.save.dc}`); if (D.length) o.push(D.map(x => `${x.dice} ${DMG[x.type]?.s || x.type || ''}`.trim()).join(' + ')); if (d.heal) o.push('лечение ' + d.heal); if (d.tmp) o.push('временные хиты ' + d.tmp); const C = [...d.cond, ...(d.save?.cond || [])]; if (C.length) o.push(C.join(', '));
    if (d.multi) o.push(d.multi.map(x => `${x.name}${x.n > 1 ? ' ×' + x.n : ''}`).join(' + ')); if (d.any) o.push(`${d.any.n} удара на выбор`); const A = d.area; if (A) o.push(`${{ cone: 'конус', line: 'линия', cube: 'куб', sphere: 'сфера', cylinder: 'цилиндр', emanation: 'вокруг себя' }[A.shape]} ${A.size} фт`);
    else if (d.hit) o.push(d.hit.range ? (d.hit.kind === 'both' ? `${d.hit.reach} или ` : '') + `${d.hit.range[0]}${d.hit.range[1] !== d.hit.range[0] ? '/' + d.hit.range[1] : ''} фт` : `${d.hit.reach} фт`); else if (d.rng > 0 && isFinite(d.rng)) o.push(d.rng + ' фт'); return o.join(', ');
  },
};
