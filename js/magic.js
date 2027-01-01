/* =========================================================================
   Магические предметы: справочник, карточка и запись в инвентарь.
   Данные: data/magic.js → window.LIB_MAGIC { bases, items }, грузятся по первому открытию.
   Ключ предмета: id[~основа[~вариант[~заклинание]]], например «mi-flame-tongue~item-weapon-длинный-меч».
   libMagic.make(ключ) собирает готовый предмет инвентаря: числа, заряды, эффекты и текст уже внутри него,
   поэтому листу персонажа и столу этот файл потом не нужен.
   ========================================================================= */
window.libMagic = (() => {
  'use strict';
  const low = libLow, cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  /* ---------- слова и значки ---------- */
  const RAR = { c: 'Обычный', u: 'Необычный', r: 'Редкий', v: 'Очень редкий', l: 'Легендарный', a: 'Артефакт' }, RORD = 'curvla';
  const rarWord = (r, g) => r === 'a' ? 'артефакт' : low(RAR[r]).replace(/[ыи]й$/, x => g === 'f' ? 'ая' : g === 'n' ? 'ое' : x);
  const P = {   // контурные значки, которых нет в js/icons.js
    belt: '<path d="M2.500 9.500h6M15.500 9.500h6v5h-6M8.500 14.500h-6v-5"/><rect x="8.500" y="7" width="7" height="10" rx="1.500"/><path d="M12 12h6"/>',
    eyes: '<circle cx="6.800" cy="13.500" r="3.800"/><circle cx="17.200" cy="13.500" r="3.800"/><path d="M10.500 12.500c1-.8 2-.8 3 0M3.300 12 5 6.500l2-.5M20.700 12 19 6.500l-2-.5"/>',
    music: '<path d="M4 4.500c-.5 8.500 5 14.500 14.500 15.500"/><path d="M8 3.500c0 5 4 8.500 12 8.500"/><path d="M4 4.500 8 3.500M18.500 20c-1.500-2.500-.8-6 1.500-8 1.200 2.800.6 6-1.500 8ZM6 13.500l3.500-3.500"/>',
    cards: '<rect x="9.500" y="3.500" width="10" height="14" rx="1.600" transform="rotate(9 14.500 10.500)"/><path d="M7.800 6 5 6.700a1.500 1.500 0 0 0-1.100 1.900l2.700 10a1.500 1.500 0 0 0 1.900 1l4.500-1.300"/><path d="m14.600 7.600 1.900 2.900-2.700 2.700-1.900-2.900Z"/>',
    cube: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9Z"/><path d="m4 7.500 8 4.500 8-4.500M12 12v9"/>',
    figure: '<path d="M7 17.500c0-4 3-5 3-8L6.500 11 5 8.500 9.500 4.500 10 3l2.500 1.500c3 1 4.500 4 4.500 8v5"/><path d="M5.500 20.500h13v-3h-13ZM11 7.500h.01"/>',
    mirror: '<ellipse cx="12" cy="9" rx="5.500" ry="6.500"/><path d="M12 15.500V21M9 21h6M9.500 9.500 13 5.500M11.500 11.500l3-3.500"/>',
    rod: '<path d="M4 20 14.500 9.500"/><path d="m14 5 1-2 2 1.500 2.500-.5-.5 2.500 1.500 2-2 1-2.500 1.500-2.500-1-.5-2.500Z"/><path d="m6 15.500 2.500 2.500"/>',
    tie: '<circle cx="8.800" cy="12" r="5.300"/><circle cx="15.200" cy="12" r="5.300"/>',
  };
  const ICN = { boots: 'boots', cloak: 'cloak', gloves: 'gauntlet', head: 'helmet', neck: 'amulet', book: 'book', bag: 'backpack', bottle: 'vial', dust: 'sparkles', light: 'lantern', fly: 'wind', orb: 'orb', gem: 'gem', rope: 'rope', feather: 'feather', potion: 'potion', ring: 'ring', staff: 'staff', wand: 'wand', scroll: 'scroll', shield: 'shield', armor: 'armor', weapon: 'swords', wondrous: 'sparkles' };
  const WIC = [[/кинжал/, 'dagger'], [/меч|рапира|скимитар/, 'sword'], [/булава|моргенштерн|палица|дубинка|цеп/, 'mace'], [/топор|секира|алебарда|глефа|серп/, 'axe'], [/молот|кирка/, 'hammer'], [/копье|пика|трезубец|дротик/, 'spear'], [/арбалет-/, 'crossbow'], [/лук$/, 'bow'], [/кнут/, 'whip'], [/праща/, 'sling'], [/посох/, 'staff'], [/стрелы|болты|иглы|снаряды|трубка/, 'arrow']];
  const icn = (k, cls = 'i') => P[k] ? `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>` : ic(ICN[k] || k, cls);
  // у оружия значок по виду: меч, лук, топор
  const iconOf = (m, base) => { const b = base || (m.base?.length === 1 ? m.base[0] : ''); return m.ic === 'weapon' && b ? (WIC.find(([r]) => r.test(b)) || [0, 'swords'])[1] : m.ic; };
  const TYPES = { weapon: ['Оружие', 'n', 'Оружие'], armor: ['Доспех', 'm', 'Доспехи и щиты'], potion: ['Зелье', 'n', 'Зелья и масла'], ring: ['Кольцо', 'n', 'Кольца'], rod: ['Жезл', 'm', 'Жезлы'], staff: ['Посох', 'm', 'Посохи'], wand: ['Волшебная палочка', 'f', 'Палочки'], scroll: ['Свиток', 'm', 'Свитки'], wondrous: ['Чудесный предмет', 'm', 'Чудесные предметы'] };
  const VS = { Dragon: ['Дракон', 'драконам'], Giant: ['Великан', 'великанам'], Fiend: ['Исчадие', 'исчадиям'], Undead: ['Нежить', 'нежити'] };
  const nice = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const tone = m => m.rarity.length === 1 ? RAR_COL[RAR[m.rarity]] : 'var(--orn2)';

  /* ---------- данные ---------- */
  let LIST = [], BY = new Map(), Pr = null;
  function init() {
    const { bases, items } = window.LIB_MAGIC;
    for (const m of items) {
      if (typeof m.base === 'number') m.base = bases[m.base];
      m._q = low([m.name, m.en, m.aka || '', TYPES[m.type][0], TYPES[m.type][2], m.sum, (m.vars || []).map(v => [v.n, v.name].join(' ')).join(' ')].join(' '));
    }
    LIST = items; BY = new Map(items.map(m => [m.id, m]));
  }
  const load = () => Pr ||= (window.LIB_MAGIC ? Promise.resolve() : libNeed('data/magic.js')).then(() => { init(); return api; }).catch(e => { Pr = null; throw e; });
  const get = key => BY.get(String(key || '').split('~')[0]) || null;

  // f: { type, rar, att: 'y'|'n', sort: 'rar'|'type'|'name', limit }
  function find(q = '', f = {}) {
    const w = low(q).trim(), ws = w.split(/\s+/).filter(Boolean), out = [];
    for (const m of LIST) {
      if (f.type && m.type !== f.type || f.rar && !m.rarity.includes(f.rar) || f.att && !!m.attune !== (f.att === 'y')) continue;
      if (!w) { out.push([m, 0]); continue; }
      const n = low(m.name), i = n.indexOf(w), s = n === w ? 0 : i === 0 ? 1 : i > 0 && /[\s-]/.test(n[i - 1]) ? 2 : i > 0 ? 3 : ws.every(x => m._q.includes(x)) ? 4 : -1;
      if (s >= 0) out.push([m, s]);
    }
    const rk = m => m.rarity.length > 1 ? -1 : RORD.indexOf(m.rarity), tk = Object.keys(TYPES);
    out.sort((a, b) => a[1] - b[1] || (f.sort === 'name' ? 0 : f.sort === 'type' ? tk.indexOf(a[0].type) - tk.indexOf(b[0].type) : rk(a[0]) - rk(b[0])) || a[0].name.localeCompare(b[0].name, 'ru'));
    const r = out.map(x => x[0]); return f.limit ? r.slice(0, f.limit) : r;
  }

  /* ---------- выбор: из чего сделан, какой вариант, какое заклинание на свитке ---------- */
  const baseRow = id => LIB.items.find(x => x.id === id);
  function pick(key, o = {}) {
    const [id, b, v, sp] = String(key).split('~'), m = get(id); if (!m) return null;
    const list = m.base || (m.as ? [m.as] : null), want = o.base || b;
    const L = list ? baseRow(list.includes(want) ? want : ['item-weapon-длинный-меч', 'item-armor-кольчуга'].find(x => list.includes(x)) || list[0]) : null;
    const vi = m.vars ? clamp(+(o.v ?? v) || 0, 0, m.vars.length - 1) : -1, vr = m.vars?.[vi] || null;
    const S = m.type === 'scroll' && (o.sp || sp) ? LIB.spells.find(s => s.id === (o.sp || sp) && s.lvl === vi) || null : null;
    return { m, L, vr, vi, S, key: [id, m.base?.length > 1 ? L.id : '', vr ? vi : '', S ? S.id : ''].join('~').replace(/~+$/, '') };
  }

  /* ---------- предмет инвентаря ---------- */
  const plain = t => t.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/^\*([^*]+)\*/gm, '$1');
  const cells = l => l.slice(1).split(/\|(?![^[]*\]\])/);
  // свой текст варианта стоит первым, а если это таблица, то последним
  const linesOf = (m, vr, L = m.desc.split('\n')) => { const own = vr?.desc ? vr.desc.split('\n') : []; return own[0]?.[0] === '|' ? [...L, ...own] : [...own, ...L]; };
  // текст для инвентаря: про другие варианты и выбор мастера ничего не остаётся, «одному виду урона» становится точным
  function bodyOf(m, vr, vi) {
    if (!vr) return linesOf(m);
    const L = m.desc.split('\n'), tb = L.filter(l => l[0] === '|'), w = low(vr.name).split(/[\s,]+/)[0].slice(0, 6), mine = tb.length === m.vars.length ? tb[vi] : tb.find(l => low(cells(l).join(' ')).includes(w));
    const c = mine ? cells(mine) : [], last = c[c.length - 1] || '', dull = vr.heal || DMG[last.split(',')[0]] || /^Сила \d/.test(last) || low(last).replace(/, [а-я ]*(обычный|редкий|легендарный)$/, '') === low(vr.name);
    const res = /сопротивление [а-яё]+( урону| полю)?/i.exec(vr.s || ''), set = vr.fx?.map(x => /^=(\d+)$/.exec(x.v)?.[1]).find(Boolean), plus = /^\+\d$/.exec(vr.name), other = m.vars.filter(x => x !== vr).map(x => low(x.name));
    const sub = t => {
      t = t.replace(/(^|[.!?] )[^.!?]*(?:выбирает мастер|бросок 1к\d+)[^.!?]*\./g, (s, a) => a.trim());
      if (res) t = t.replace(/сопротивление одному виду урона(?: по виду дракона|: [^.]*)?/, low(res[0]));
      if (set) t = t.replace(/равна значению (?:зелья|пояса)/, 'равна ' + set);
      if (vr.heal) t = t.replace('хиты. Сколько, зависит от его редкости.', vr.heal + ' хитов.');
      if (plus) t = t.replace(/:? \+1 \([^)]*\), \+2 \([^)]*\) или \+3 \([^)]*\)/, ' ' + vr.name);
      return t.trim();
    };
    return linesOf(m, vr, L.map(l => l[0] === '|' ? (l === mine && !dull ? '|' + (/^[\d–-]+$/.test(c[0]) && c.length > 1 ? c.slice(1) : c).map((x, i) => i ? x : cap(x)).join('|') : '') : other.includes(low(/^\*([^*]+)\.\*/.exec(l)?.[1] || '')) ? '' : sub(l)).filter(Boolean));
  }
  const textOf = ({ m, vr, vi, S }) => [...bodyOf(m, vr, vi).map(l => l[0] === '|' ? cells(plain(l)).join(': ') : plain(l)), S && `${S.name}. ${S.lvl ? S.lvl + ' круг' : 'Заговор'}, ${S.school}. ${[S.timeRaw, S.range, S.dur].filter(Boolean).join(', ')}.\n${S.desc}`].filter(Boolean).join('\n');
  // цена: по редкости (SRD 5.2.1, «Magic Item Rarities and Values»), расходуемое вдвое дешевле, свиток — двойная цена переписывания, к оружию и доспеху добавляется цена основы
  const COST = { c: 100, u: 400, r: 4000, v: 40000, l: 200000 }, SCROLL = [30, 50, 200, 300, 2000, 3000, 20000, 25000, 30000, 100000];
  function price({ m, L, vr, vi }) {
    const r = vr?.rarity || (m.rarity.length === 1 ? m.rarity : ''); if (m.type === 'scroll' && vr && m.vars.length === 10) return nice(SCROLL[vi]) + ' зм'; if (!COST[r]) return '';
    const g = /^([\d ]+) (зм|см|мм)/.exec(L && m.base ? L.cost : ''), ammo = L?.cat === 'gear', base = g && !ammo ? +g[1].replace(/ /g, '') / { зм: 1, см: 10, мм: 100 }[g[2]] : 0;
    return nice(Math.round((COST[r] / (m.one ? 2 : 1) / (ammo && m.vars?.length === 3 ? 10 : 1) + base))) + ' зм';
  }
  // тег ставится, если такой у человека уже есть
  const TAG = { potion: ['Зелья', 'Зелье'], scroll: ['Свитки', 'Свиток'], ring: ['Кольца', 'Кольцо', 'Украшения'], staff: ['Посохи', 'Посох'], wand: ['Палочки', 'Палочка'], rod: ['Жезлы', 'Жезл'], weapon: ['Оружие'], armor: ['Доспех', 'Доспехи'] }, TAG_ANY = ['Магия', 'Магическое', 'Магические предметы', 'Магический предмет'];
  function nameOf({ m, L, vr, S }) {
    const b = L && m.base?.length > 1 ? low(L.name).replace(/ \(\d+\)/, '') : '';
    if (S) return 'Свиток: ' + S.name;
    if (vr?.n) return vr.n;
    if (/^\+\d$/.test(vr?.name || '')) return `${m.base ? L.name.replace(/ \(\d+\)/, '') : m.name} ${vr.name}`;
    const x = [b, vr?.name].filter(Boolean).join(', ');
    return m.name + (x ? ` (${x})` : '');
  }
  // dry — только посмотреть: случайные заряды не бросаются
  function make(key, o = {}) {
    const p = pick(key, o); if (!p) return null;
    const { m, L, vr, S } = p, r = vr?.rarity || m.rarity[0], ammo = L?.cat === 'gear', oil = /^Oil /.test(m.en), bonus = vr?.b || m.bonus || '', ch = vr?.ch || m.ch;
    const i = L ? tplFromLib(L) : { id: uid(), name: '', qty: 1, w: m.w || '', fav: false, eq: false, tags: [], desc: '', cat: m.type === 'potion' && !oil ? 'potion' : 'gear' };
    Object.assign(i, { name: nameOf(p), tpl: p.key, cost: price(p), desc: textOf(p), act: m.act ?? (m.type === 'potion' && !oil ? 'bonus' : S ? (/^(action|bonus|reaction)$/.test(S.time) ? S.time : '') : ''), fav: !!m.one });
    if (ammo) { const n = +(L.name.match(/\((\d+)\)/) || [])[1] || 1; i.w = Math.round((num(L.w) || 0) / n * 100) / 100 || ''; i.qty = /^\+\d$/.test(vr?.name || '') ? 10 : 1; i.fav = true; }
    if (i.wp) { i.base = L.name; if (m.dt) i.wp.type = m.dt; if (m.fin && !i.wp.props.includes('фехтовальное')) i.wp.props.push('фехтовальное'); if (m.dist) { i.wp.dist = m.dist; if (!i.wp.props.includes('метательное')) i.wp.props.push('метательное'); } }
    if (i.ar && m.light) Object.assign(i.ar, { stealth: false, str: 0 });
    if (i.cat === 'potion') { i.heal = vr?.heal || ''; if (m.thp) i.thp = m.thp; }
    const tag = [...(ammo ? ['Боеприпасы'] : TAG[m.type] || []), ...TAG_ANY].find(t => Tags.meta[t]); if (tag && !i.tags.length) i.tags = [tag];
    i.mg = { on: true, rarity: RAR[r], attune: !!m.attune, bonus: bonus ? String(bonus) : '', props: [vr?.s || m.sum, m.by && 'Настройка: ' + m.by].filter(Boolean).join('. ') };
    if (ch) i.mg.ch = { max: ch.roll && !o.dry ? rollDice(ch.roll).total : ch.max, used: 0, reset: ch.reset, regain: ch.regain || '' };
    const cast = vr?.cast || m.cast; if (cast) i.mg.cast = cast.map(x => ({ ...x })); else if (S) i.mg.cast = [{ en: S.en, name: S.name, lvl: S.lvl }];
    if (m.up) i.mg.up = m.up;
    if (m.use) i.mg.fx = { mods: m.use.mods.map(x => ({ id: uid(), ...x })), dur: m.use.dur || '' };
    if (!m.one && !ch && !ammo && i.act) { i.mg.free = true; if (cast || m.use) i.fav = true; }   // применяется сколько угодно, сам предмет не тратится
    if (vr?.dc || m.dc) i.mg.dc = vr?.dc || m.dc; if (vr?.hit || m.hit) i.mg.hit = vr?.hit || m.hit;
    if (m.x) i.mg.extra = [{ dice: m.x.dice, type: m.x.type === '=' ? i.wp?.type || '' : m.x.type, ...(m.x.vs ? { to: m.x.vs.map(t => VS[t][0]) } : {}), ...(m.x.sw ? { sw: m.x.sw } : {}) }];
    const fx = [...(m.fx || []), ...(vr?.fx || [])]; if (fx.length) i.fx = { mods: fx.map(x => ({ id: uid(), ...x })), dur: m.dur || '' };
    return i;
  }

  /* ---------- карточка ---------- */
  const rich = t => libMon.rich(t.replace(/(\d+к\d+) ([+-]) (\d+)/g, '$1$2$3'));
  const body = L => {
    let h = '', tb = [];
    const flush = () => { if (tb.length) h += `<dl class="mg-tb">${tb.map(r => `<div><dt>${esc(r[0])}</dt><dd>${rich(r.slice(1).join(', '))}</dd></div>`).join('')}</dl>`; tb = []; };
    for (const l of L) { if (l[0] === '|') { tb.push(cells(l)); continue; } flush(); const s = /^\*([^*]+)\*\s*/.exec(l); h += `<p>${s ? `<b>${esc(s[1])}</b> ` : ''}${rich(s ? l.slice(s[0].length) : l)}</p>`; }
    flush(); return h;
  };
  function madeOf(m) {
    if (!m.base) return ''; const all = (c, f = () => 1) => LIB.items.filter(x => x.cat === c && f(x)).length, B = m.base.map(baseRow), n = B.length, c = B[0].cat;
    if (n === 1) return low(B[0].name);
    if (c === 'weapon') return n >= all('weapon') - 1 ? 'любое' : n >= all('weapon', x => x.range === 'melee') - 1 && B.every(x => x.range === 'melee') ? 'любое рукопашное' : B.map(x => low(x.name)).join(', ');
    if (c === 'armor') { const k = new Set(B.map(x => x.kind)), w = { light: 'лёгкий', medium: 'средний', heavy: 'тяжёлый' }; return n > 4 ? (k.size === 3 ? 'любой' : [...k].map(x => w[x]).join(' или ')) : B.map(x => low(x.name)).join(', '); }
    return 'стрелы, болты, иглы или снаряды';
  }
  const typeLine = (m, vr) => {
    const sh = m.type === 'armor' && m.base.every(x => x.endsWith('щит')), am = m.base?.[0].startsWith('item-gear'), [t, g] = sh ? ['Щит', 'm'] : am ? ['Боеприпасы', 'x'] : TYPES[m.type], mo = sh ? '' : madeOf(m), rs = vr ? [vr.rarity] : [...m.rarity];
    return `${t}${mo ? ` (${mo})` : ''}, ${rs.map(r => am ? low(RAR[r]).replace(/[ыи]й$/, x => x[0] === 'и' ? 'ие' : 'ые') : rarWord(r, g)).join(' или ')}${m.attune ? `, нужна настройка${m.by ? `: ${m.by}` : ''}` : ''}`;
  };
  function stats(m, i) {
    const o = [], w = i.wp, b = num(i.mg.bonus) || 0, ch = i.mg.ch;
    if (w) { o.push([w.dmg + (b ? '+' + b : ''), w.type]); for (const x of i.mg.extra || []) o.push(['+' + x.dice, x.to ? 'по ' + m.x.vs.map(t => VS[t][1]).join(' и ') : x.type]); if (b) o.push(['+' + b, 'к попаданию']); }
    else if (i.ar) o.push([itemStat(i).replace(/^КД /, '').replace(' + Лов (макс. 2)', '+Лов до 2').replace(' + Лов', '+Лов'), i.ar.kind === 'shield' ? 'к КД' : 'КД']);
    else if (b) o.push(['+' + b, 'атака и урон']);
    if (i.heal) o.push([i.heal, 'лечит']);
    if (ch) o.push([m.ch?.roll || ch.max, ch.max === 1 ? (ch.reset === 'short' ? 'раз за отдых' : 'раз в день') : 'зарядов'], ...(ch.max > 1 && ch.reset !== 'none' ? [[ch.regain || 'все', 'на рассвете']] : []));
    if (i.mg.dc) o.push([i.mg.dc, 'сложность']); if (i.mg.hit) o.push(['+' + i.mg.hit, 'атака']);
    if (i.cost) o.push([i.cost.replace(/ зм$/, ''), i.qty > 1 ? 'зм за штуку' : 'зм']); else if (i.mg.rarity === RAR.a) o.push(['—', 'бесценно']);
    return o;
  }
  const opt = (v, t, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
  const GRP = [['Простое рукопашное', x => x.kind === 'simple' && x.range === 'melee'], ['Простое дальнобойное', x => x.kind === 'simple' && x.range !== 'melee'], ['Воинское рукопашное', x => x.kind === 'martial' && x.range === 'melee'], ['Воинское дальнобойное', x => x.kind === 'martial' && x.range !== 'melee'], ['Лёгкий доспех', x => x.kind === 'light'], ['Средний доспех', x => x.kind === 'medium'], ['Тяжёлый доспех', x => x.kind === 'heavy'], ['', x => x.cat === 'gear']];
  function picker({ m, L, vi, S }) {
    const h = [];
    if (m.base?.length > 1) { const B = m.base.map(baseRow); h.push(`<label class="mg-f"><span>${L.cat === 'armor' ? 'Какой доспех' : L.cat === 'gear' ? 'Какие боеприпасы' : 'Какое оружие'}</span><select data-mg-base="1">${GRP.map(([g, f]) => { const a = B.filter(f), o = a.map(x => opt(x.id, x.name, L.id)).join(''); return a.length ? (g ? `<optgroup label="${g}">${o}</optgroup>` : o) : ''; }).join('')}</select></label>`); }
    if (m.vars) h.push(`<div class="mg-vars" role="group" aria-label="Вариант">${m.vars.map((v, i) => `<button type="button" class="mg-v${i === vi ? ' on' : ''}" data-mg-v="${i}" aria-pressed="${i === vi}" title="${esc(RAR[v.rarity] + (v.s ? '. ' + v.s : ''))}" style="--rc:${RAR_COL[RAR[v.rarity]]}">${m.rarity.length > 1 ? '<i></i>' : ''}${esc(v.name)}</button>`).join('')}</div>`);
    if (m.type === 'scroll') h.push(`<label class="mg-f"><span>Заклинание</span><select data-mg-sp="1"><option value="">Выберу потом</option>${LIB.spells.filter(s => s.lvl === vi).map(s => opt(s.id, s.name, S?.id)).join('')}</select></label>`);
    return h.length ? `<div class="mg-pick">${h.join('')}</div>` : '';
  }
  const drag = k => `draggable="true" data-vtt="item:${esc(k)}"`;
  // o: { base, v, sp — выбор; head — html в углу шапки; pick: false — без выбора варианта }
  function card(key, o = {}) {
    const p = pick(key, o); if (!p) return ''; const { m, vr } = p, i = make(p.key, { dry: true }), st = stats(m, i), r = vr?.rarity || (m.rarity.length === 1 ? m.rarity : '');
    const say = f => f?.mods.filter(fxValid).map(x => fxModText(x).replace(/ =/, ' не меньше ') + (x.if ? ' ' + FX_IF[x.if] : '')).join(', ') || '', til = f => { const d = f?.dur && FX_DUR.find(x => x[0] === f.dur); return d ? ' на ' + d[1].replace('1 минута', '1 минуту') : ''; };
    const fx = [[say(i.fx), m.type === 'potion' ? 'Кнопка «Выпить» включит' + til(i.fx) : 'Пока надето, лист учитывает'], [say(i.mg.fx), 'Кнопка применения включит' + til(i.mg.fx)]].filter(x => x[0]);
    return `<article class="mon-card mg-card" data-mg="${esc(p.key)}" data-rl="${esc(i.name)}" style="--rc:${r ? RAR_COL[RAR[r]] : 'var(--orn2)'}">
      <header class="mc-h"><span class="mg-med" ${drag(p.key)}>${icn(iconOf(m, m.base && p.L?.id))}</span><div class="mc-t"><h3>${esc(i.name)}</h3><p>${esc(typeLine(m, vr))}</p><small>${esc([i.name.startsWith(m.name) ? '' : m.name, m.en.replace(/, \+1, \+2, or \+3/, '')].filter(Boolean).join(' · '))}</small></div>${o.head || ''}</header>
      ${o.pick === false ? '' : picker(p)}
      ${st.length ? `<div class="mg-n">${st.map(([v, t]) => `<div><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>` : ''}
      <div class="mg-body">${body(linesOf(m, vr))}</div>
      ${fx.map(([t, h]) => `<p class="mg-fx">${ic('sparkles')}<span><b>${h}:</b> ${esc(t)}.</span></p>`).join('')}
      <footer>SRD 5.2.1, редакция 2024 · CC-BY-4.0, текст пересказан по-русски</footer>
    </article>`;
  }

  /* ---------- строка списка ---------- */
  const row = (m, o = {}) => `<div role="button" tabindex="0" class="ls-row mg-row${o.sel ? ' sel' : ''}" data-mg-id="${esc(m.id)}" ${drag(m.id)} style="--rc:${tone(m)};${o.i < 40 ? '--i:' + Math.min(o.i, 16) : 'animation:none'}" title="${esc([m.name, m.en].join(' · '))}"><span class="mg-ic">${icn(iconOf(m))}</span><span class="mg-t"><b>${esc(m.name)}</b><small>${esc(m.sum)}</small></span>${m.attune ? `<span class="mg-tie" title="Нужна настройка">${icn('tie')}</span>` : ''}</div>`;

  /* ---------- окно «Магические предметы» ---------- */
  const LAST = { q: '', type: '', rar: '', att: '', sort: 'rar', sel: '', pk: {} };   // окно открывается там, где его закрыли
  function open(pre = {}) {
    const st = Object.assign(LAST, pre), ready = () => !!LIST.length, found = () => find(st.q, st), pk = () => st.pk[st.sel] ||= {};
    const list = () => {
      if (!ready()) return '<p class="mon-wait">Открываю магические предметы…</p>';
      const r = found(); let i = 0; const rows = a => a.map(m => row(m, { sel: m.id === st.sel, i: i++ })).join('');
      if (!r.length) return '<div class="mon-none"><b>Такого предмета нет</b><p>Проверьте название или <button type="button" class="mon-lnk" data-mg-clear="1">сбросьте фильтры</button>.</p></div>';
      if (st.q.trim()) return `<div class="ls-cols">${rows(r)}</div>`;
      const by = new Map(), key = m => st.sort === 'name' ? m.name[0].toUpperCase().replace('Ё', 'Е') : st.sort === 'type' ? m.type : m.rarity.length > 1 ? '*' : m.rarity;
      for (const m of r) { const k = key(m); by.has(k) ? by.get(k).push(m) : by.set(k, [m]); }
      const T = k => st.sort === 'name' ? k : st.sort === 'type' ? TYPES[k][2] : k === '*' ? 'Разной редкости' : k === 'a' ? 'Артефакты' : RAR[k].replace(/[ыи]й$/, x => x[0] === 'и' ? 'ие' : 'ые');
      return [...by].map(([k, a]) => `<section class="ls-grp"><div class="ls-gh"><b>${esc(T(k))}</b><i></i><small>${a.length}</small></div><div class="ls-cols">${rows(a)}</div></section>`).join('');
    };
    const side = () => {
      const m = get(st.sel); if (!m) return '';
      return `<div class="ls-det mon-det" style="--sc:${tone(m)}">${card(m.id, { ...pk(), head: `<button type="button" class="icon mon-x" data-mg-do="unsel" title="Закрыть карточку">${ic('x')}</button>` })}
        <button type="button" class="lib-apply ls-add" data-mg-do="add">${ic('plus')} Записать в инвентарь</button></div>`;
    };
    const legend = () => Object.entries(TYPES).map(([k, t]) => `<button type="button" class="ls-sbtn${st.type === k ? ' on' : ''}" data-mg-type="${k}">${icn(k, 'ls-sch')}${t[2]}</button>`).join('');
    const gems = () => [...RORD].map(k => `<button type="button" class="ls-sbtn mg-gem${st.rar === k ? ' on' : ''}" data-mg-rar="${k}" style="--rc:${RAR_COL[RAR[k]]}"><i></i>${RAR[k]}</button>`).join('');
    const draw = () => `<div class="mbox lib ls-box mon-box mg-box">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> Магические предметы <span class="lc-orn">✦</span></b><button class="icon" data-x="1" title="Закрыть">${ic('x')}</button></div>
      <div class="lib-filters">
        <input id="mg-q" placeholder="Название или свойство: «полёт», «сила», «+1»" value="${esc(st.q)}" autocomplete="off" spellcheck="false" aria-label="Поиск магического предмета">
        <select id="mg-att" aria-label="Настройка">${opt('', 'Любая настройка', st.att)}${opt('n', 'Без настройки', st.att)}${opt('y', 'С настройкой', st.att)}</select>
        <select id="mg-sort" aria-label="Порядок">${opt('rar', 'По редкости', st.sort)}${opt('type', 'По типу', st.sort)}${opt('name', 'По названию', st.sort)}</select>
      </div>
      <div class="ls-legend"><div class="mg-lg" id="mg-types">${legend()}</div><div class="mg-lg" id="mg-rars">${gems()}</div></div>
      <div class="ls-stage${get(st.sel) ? ' det-on' : ''}" id="mg-stage"><div class="lib-scroll ls-scroll" id="mg-list">${list()}</div><aside class="ls-side" id="mg-side">${side()}</aside></div>
      <p class="mnote mon-foot"><span id="mg-count"></span><span class="mg-key">${icn('tie')} нужна настройка</span><button type="button" class="mon-lnk" data-mg-do="src">Источники и лицензии</button></p>
    </div>`;
    const count = () => { const e = $('#mg-count'); if (e && ready()) { const n = found().length; e.textContent = n === LIST.length ? `Всего ${n}` : `Найдено ${n} из ${LIST.length}`; } };
    const relist = () => { const e = $('#mg-list'); if (e) { e.classList.add('still'); e.innerHTML = list(); e.scrollTop = 0; } count(); };
    const reside = keep => { const e = $('#mg-side'), y = keep ? $('.mg-box .ls-det')?.scrollTop || 0 : 0; if (!e) return; e.innerHTML = side(); e.classList.toggle('still', !!keep); if (y) $('.mg-box .ls-det').scrollTop = y; $('#mg-stage').classList.toggle('det-on', !!get(st.sel)); };
    const sel = (id, see) => { st.sel = id; $$('.mg-row.sel').forEach(x => x.classList.remove('sel')); const e = id && $(`.mg-row[data-mg-id="${CSS.escape(id)}"]`); if (e) { e.classList.add('sel'); if (see) e.scrollIntoView({ block: 'nearest' }); } reside(); };
    const step = d => { const a = $$('.mg-row').map(x => x.dataset.mgId), i = a.indexOf(st.sel); if (a.length) sel(a[i < 0 ? (d > 0 ? 0 : a.length - 1) : clamp(i + d, 0, a.length - 1)], true); };
    const DO = {
      unsel: () => sel(''), src: b => libMon.sources(b),
      add() {
        const p = pick(st.sel, pk()), i = make(p.key); if (!i || api.onAdd?.(i, p.key)) return;
        App.cur.items.push(i); App.touch(); App.render(); toast('Записано в инвентарь: ' + i.name + (i.qty > 1 ? ', ' + i.qty + ' шт.' : ''), { label: 'Убрать', run() { App.cur.items = App.cur.items.filter(x => x.id !== i.id); App.touch(); App.render(); } });
      },
    };
    const bind = () => { const q = $('#mg-q'); if (!q) return; q.focus(); q.setSelectionRange(q.value.length, q.value.length); q.oninput = () => { st.q = q.value; relist(); }; q.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter') { const r = $('.mg-row'); if (r) sel(r.dataset.mgId, true); } }; count(); if (st.sel) $('.mg-row.sel')?.scrollIntoView({ block: 'center' }); };
    const M = modal(draw, (e, { close }) => {
      const t = e.target; if (t.closest('[data-x]')) return close(); if (t.closest('a,.mc-rl,.mc-sp')) return;
      const d = t.closest('[data-mg-do]'); if (d) return void DO[d.dataset.mgDo]?.(d);
      if (t.closest('[data-mg-clear]')) { Object.assign(st, { q: '', type: '', rar: '', att: '' }); return redraw(); }
      const v = t.closest('[data-mg-v]'); if (v) { const o = pk(); o.v = +v.dataset.mgV; delete o.sp; return reside(true); }
      const y = t.closest('[data-mg-type]'); if (y) { st.type = st.type === y.dataset.mgType ? '' : y.dataset.mgType; $('#mg-types').innerHTML = legend(); return relist(); }
      const g = t.closest('[data-mg-rar]'); if (g) { st.rar = st.rar === g.dataset.mgRar ? '' : g.dataset.mgRar; $('#mg-rars').innerHTML = gems(); return relist(); }
      const r = t.closest('.mg-row'); if (r) sel(st.sel === r.dataset.mgId ? '' : r.dataset.mgId);
    }, {
      change: e => { const t = e.target, k = { 'mg-att': 'att', 'mg-sort': 'sort' }[t.id]; if (k) { st[k] = t.value; return relist(); } if (t.dataset.mgBase) { pk().base = t.value; reside(true); } else if (t.dataset.mgSp) { pk().sp = t.value; reside(true); } },
      enter: e => { const r = e.target.closest?.('.mg-row'); if (r) sel(r.dataset.mgId); },
    });
    const redraw = () => { M.redraw(); bind(); };
    $('#modal').onmouseover = $('#modal').onpointermove = $('#modal').onpointerout = null;
    bind();
    if (!ready()) load().then(() => { if ($('.mg-box')) redraw(); }).catch(e => { console.error(e); const l = $('#mg-list'); if (l) l.innerHTML = '<div class="mon-none"><b>Предметы не загрузились</b><p>Проверьте интернет и откройте окно ещё раз.</p></div>'; });
    return M;
  }
  document.addEventListener('dragstart', e => {
    const el = e.target.closest?.('[data-vtt^="item:"]'), m = el && get(el.dataset.vtt.slice(5)); if (!m) return;
    e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/x-hydra', el.dataset.vtt); e.dataTransfer.setData('text/plain', m.name);
    const k = el.querySelector('.mg-ic') || el; e.dataTransfer.setDragImage(k, k.offsetWidth / 2, k.offsetHeight / 2);
    if (document.documentElement.classList.contains('vt-on')) setTimeout(() => document.documentElement.classList.add('lib-drag'));   // окно уступает место карте
  });

  const api = { get ready() { return LIST.length > 0; }, open, load, all: () => LIST, get, find, pick, make, card, row, icn, iconOf, tone, TYPES, RAR, RORD, onAdd: null };
  return api;
})();
