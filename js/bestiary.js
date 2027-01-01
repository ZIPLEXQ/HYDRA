/* =========================================================================
   Бестиарий: мобы и НИП для ведущего.
   Данные: data/bestiary.js → window.LIB_MON, силуэты фишек: data/mon-icons.js → window.LIB_MON_IC.
   Грузятся только по запросу (libMon.load()), лист персонажа их не ждёт.
   Описание записи собирается из чисел (libMon.text), поэтому после правки цифр текст не расходится с ними.
   Свои мобы ведущего (libMon.mine) лежат в IndexedDB этого компьютера и никуда не отправляются.
   ========================================================================= */
window.libMon = (() => {
  'use strict';
  /* ---------- слова ---------- */
  const GEN = { 'огонь': 'урона огнём', 'холод': 'урона холодом', 'электричество': 'урона электричеством', 'звук': 'урона звуком', 'кислота': 'урона кислотой', 'яд': 'урона ядом', 'некротический': 'некротического урона', 'излучение': 'урона излучением', 'психический': 'психического урона', 'силовое поле': 'урона силовым полем', 'колющий': 'колющего урона', 'рубящий': 'рубящего урона', 'дробящий': 'дробящего урона' };
  const ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const ABK = { str: 'СИЛ', dex: 'ЛОВ', con: 'ТЕЛ', int: 'ИНТ', wis: 'МУД', cha: 'ХАР' };
  const ABG = { str: 'Силы', dex: 'Ловкости', con: 'Телосложения', int: 'Интеллекта', wis: 'Мудрости', cha: 'Харизмы' };
  const ABN = { str: 'Сила', dex: 'Ловкость', con: 'Телосложение', int: 'Интеллект', wis: 'Мудрость', cha: 'Харизма' };
  const SKN = { athletics: 'Атлетика', acrobatics: 'Акробатика', sleight: 'Ловкость рук', stealth: 'Скрытность', investigation: 'Анализ', history: 'История', arcana: 'Магия', nature: 'Природа', religion: 'Религия', perception: 'Внимательность', survival: 'Выживание', medicine: 'Медицина', insight: 'Проницательность', animal: 'Уход за животными', performance: 'Выступление', intimidation: 'Запугивание', deception: 'Обман', persuasion: 'Убеждение' };
  const SIZE = { T: 'Крошечный', S: 'Маленький', M: 'Средний', L: 'Большой', H: 'Огромный', G: 'Громадный' }, SORD = 'TSMLHG';
  // тип: род слова, цвет и контурный значок
  const TYPES = {
    'Аберрация': ['f', '#9a78e0', '<path d="M3 9.500c3-4.500 15-4.500 18 0-3 4.500-15 4.500-18 0Z"/><circle cx="12" cy="9.500" r="1.900"/><path d="M7.500 13.300c0 3-2.500 2.700-2.500 6M12 14v6.500M16.500 13.300c0 3 2.500 2.700 2.500 6"/>'],
    'Великан': ['m', '#b08a5e', '<path d="M4 20.500 12.700 10"/><path d="M11.500 8.500C12 4.500 16.500 2 19.500 4c2.700 2.700.5 7.500-3.500 8.300-2.500.4-4.800-1.300-4.500-3.800Z"/><path d="M15.300 6.800h.01M17.800 8.700h.01M14.800 9.700h.01"/>'],
    'Гуманоид': ['m', '#8fa3bd', '<circle cx="12" cy="7.500" r="3.700"/><path d="M4.800 20.500c0-4.200 3-6.700 7.200-6.700s7.200 2.500 7.200 6.700"/>'],
    'Дракон': ['m', '#d8604a', '<path d="M3 17.500C4 9.500 10 4.500 21 4c-2 2-2.500 4.200-2 6.300-2.200-.4-3.800.2-4.700 2-2-.6-3.700.1-4.600 2.300-2.200-.4-4.500.5-6.700 2.900Z"/><path d="M21 4l-6.700 8.300M21 4 9.700 14.600"/>'],
    'Зверь': ['m', '#9ab050', '<path d="M12 12c-3 0-5.500 3-5.500 5.200 0 1.800 1.500 2.600 3 2.200 1.600-.4 3.400-.4 5 0 1.500.4 3-.4 3-2.200C17.500 15 15 12 12 12Z"/><circle cx="5.800" cy="10.700" r="1.500"/><circle cx="9.600" cy="6.500" r="1.700"/><circle cx="14.400" cy="6.500" r="1.700"/><circle cx="18.200" cy="10.700" r="1.500"/>'],
    'Исчадие': ['n', '#e0584f', '<path d="M5.500 3c-1.800 4.300-.3 7.700 2.900 9M18.500 3c1.800 4.300.3 7.700-2.900 9"/><path d="M8 12.500c-.2-2.200 1.700-3.500 4-3.500s4.200 1.300 4 3.500c-.2 3.800-1.500 8.500-4 8.500s-3.800-4.700-4-8.500Z"/><path d="m10 13.700 1.200.9M14 13.700l-1.200.9"/>'],
    'Конструкт': ['m', '#96a2b0', '<rect x="6" y="7.500" width="12" height="10.500" rx="2"/><path d="M12 7.500V4M9.500 4h5M6 11.500H3.800v3.500H6M18 11.500h2.200v3.500H18M9 21h6M9.500 11.700h.01M14.500 11.700h.01M10 15h4"/>'],
    'Небожитель': ['m', '#e8c25a', '<ellipse cx="12" cy="4.800" rx="4" ry="1.600"/><path d="M12 9.500v11M12 11.500c-2-2.700-5.500-3-9-1.500.5 4.300 4 6.800 9 6.300M12 11.500c2-2.700 5.500-3 9-1.500-.5 4.300-4 6.800-9 6.300"/>'],
    'Нежить': ['f', '#7fc9a0', '<path d="M12 3c-4.400 0-7 3-7 6.500 0 2.300 1.200 3.700 2.500 4.500v3h9v-3c1.300-.8 2.500-2.200 2.500-4.500C19 6 16.400 3 12 3Z"/><circle cx="9.300" cy="10" r="1.400"/><circle cx="14.700" cy="10" r="1.400"/><path d="M10 17v3M14 17v3"/>'],
    'Растение': ['n', '#6fbf5f', '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15Z"/><path d="M4 20 14 10"/>'],
    'Слизь': ['f', '#a5c93d', '<path d="M12 3.500c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11Z"/><path d="M9 14.500a3 3 0 0 0 3 3"/>'],
    'Фея': ['f', '#e58ac0', '<path d="M12 7.500v11M12 10.500C10 5 4 4 3.500 7.500 3 11 8 13.500 12 12.500M12 10.500C14 5 20 4 20.500 7.500 21 11 16 13.500 12 12.500M12 12.500c-3 .5-6 2.500-5 5 1 2.300 4 1.700 5-1.500M12 12.500c3 .5 6 2.500 5 5-1 2.300-4 1.700-5-1.500"/>'],
    'Чудовище': ['n', '#d99a4a', '<path d="M7 4c1.200 6 0 11-2.500 16M12.500 3c1.200 7 0 12.500-2.500 18M18.500 4c1.200 6 0 11-2.500 16"/>'],
    'Элементаль': ['m', '#f0823c', '<path d="M12 21c-4 0-6.500-2.700-6.500-6.300 0-3.500 2.500-5 3.500-8.700 2 1 2.500 2.700 2.500 4.500 1.500-1 2-4.500 1.500-7.500 3.500 2.500 5.500 6.500 5.500 11.200C18.500 18 16 21 12 21Z"/>'],
  };
  const typeIc = (t, cls = 'ls-sch') => { const d = TYPES[t]; return d ? `<svg class="${cls}" viewBox="0 0 24 24" style="--sc:${d[1]}" aria-hidden="true">${d[2]}</svg>` : ''; };
  const TPL = { 'Зверь': 'зверей', 'Нежить': 'нежити', 'Гуманоид': 'гуманоидов', 'Чудовище': 'чудовищ', 'Аберрация': 'аберраций', 'Исчадие': 'исчадий', 'Элементаль': 'элементалей', 'Дракон': 'драконов', 'Конструкт': 'конструктов', 'Растение': 'растений', 'Слизь': 'слизей', 'Фея': 'фей', 'Великан': 'великанов', 'Небожитель': 'небожителей' };
  const MODE = { melee: 'Рукопашная атака', ranged: 'Дальняя атака', both: 'Рукопашная или дальняя атака' };
  const CNT = ['', 'одну атаку', 'две атаки', 'три атаки', 'четыре атаки', 'пять атак', 'шесть атак', 'семь атак', 'восемь атак'];
  const CF = { 'Ослеплён': 'ослеплена', 'Очарован': 'очарована', 'Оглох': 'оглохла', 'Испуган': 'испугана', 'Схвачен': 'схвачена', 'Недееспособен': 'недееспособна', 'Невидим': 'невидима', 'Парализован': 'парализована', 'Окаменел': 'окаменела', 'Отравлен': 'отравлена', 'Сбит с ног': 'сбита с ног', 'Опутан': 'опутана', 'Ошеломлён': 'ошеломлена', 'Без сознания': 'без сознания' };
  const KIND = [['action', 'Действия'], ['bonus', 'Бонусные действия'], ['reaction', 'Реакции'], ['legendary', 'Легендарные действия'], ['lair', 'Действия логова']];
  const CRS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))], crv = c => ({ '1/8': .125, '1/4': .25, '1/2': .5 })[c] ?? +c;
  const sgn = n => (n < 0 ? '−' : '+') + Math.abs(n), cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const nice = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0'), low = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[’`]/g, "'");
  const gen = (adj, g) => g === 'm' ? adj : adj.replace(/[ыио]й$/, x => g === 'f' ? (x === 'ий' ? 'яя' : 'ая') : (x === 'ий' ? 'ее' : 'ое')).replace(/(Маленьк|Больш)(яя|ее)$/, (_, a, b) => a + (b === 'яя' ? 'ая' : a === 'Больш' ? 'ое' : 'ое'));

  /* ---------- текст записи из чисел ---------- */
  const dmg = d => (d.dice ? `${d.avg} (${d.dice})` : d.avg) + ' ' + (d.or ? 'урона на выбор: ' + [d.type, ...d.or].join(', ') : GEN[d.type] || 'урона');
  const dmgs = a => (a || []).map(dmg).join(' и ');
  const area = a => ({
    cone: `каждое существо в конусе ${a.size} фт`,
    line: `каждое существо на линии длиной ${a.size} фт${a.width ? ` и шириной ${a.width} фт` : ''}`,
    emanation: `каждое существо в эманации ${a.size} фт`,
    cube: `каждое существо в кубе ${a.size} фт`,
    sphere: `каждое существо в сфере радиусом ${a.size} фт`,
    cylinder: `каждое существо в цилиндре радиусом ${a.size} фт${a.height ? ` и высотой ${a.height} фт` : ''}`,
  })[a.shape] || '';
  function atkText(a) {
    const at = [a.reach ? `досягаемость ${a.reach} фт` : '', a.range ? `дистанция ${a.range[0] === a.range[1] ? a.range[0] : a.range.join('/')} фт` : ''].filter(Boolean).join(' или ');
    return `${MODE[a.mode] || 'Атака'} ${sgn(a.hit)}${at ? ', ' + at : ''}.`;
  }
  // состояние от попадания, если для него нет своих слов
  const condText = e => {
    if (!e.cond?.length) return '';
    return `Цель${e.condMax && e.condMax !== 'G' ? ` размера ${SIZE[e.condMax]} и меньше` : ''} ${e.cond.map(c => (CF[c] || c.toLowerCase()) + (c === 'Схвачен' && e.escape ? ` (Сл ${e.escape})` : '')).join(' и ')}.`;
  };
  // имя способности в винительном падеже: «применяет „Хватку теней“»
  const acc = s => {
    const w = s.split(' ');
    for (let i = 0; i < w.length; i++) {
      if (/[ая]я$/.test(w[i]) && i + 1 < w.length) { w[i] = w[i].replace(/ая$/, 'ую').replace(/яя$/, 'юю'); continue; }
      if (/[ая]$/.test(w[i]) && !/^(объятия|заклинания|щупальца|кольца|крылья|копья|лезвия|чувства|пламя|время|имя)$/i.test(w[i])) w[i] = w[i].replace(/а$/, 'у').replace(/я$/, 'ю');
      break;
    }
    return w.join(' ');
  };
  const multiText = e => {
    const one = x => x.use ? `${x.n > 1 ? { 2: 'дважды ', 3: 'трижды ' }[x.n] || '' : ''}применяет «${acc(x.name)}»` : `${CNT[x.n] || x.n + ' атак'} «${x.name}»`;
    if (e.multiAny) return `Совершает ${CNT[e.multiAny.n]} «${e.multiAny.of.join('» или «')}» в любом сочетании.`;
    const hit = e.multi.filter(x => !x.use).map(one), use = e.multi.filter(x => x.use).map(one);
    return cap([hit.length ? 'совершает ' + hit.join(' и ') : '', ...use].filter(Boolean).join(' и ')) + '.';
  };
  const cells = n => n + (n % 10 === 1 && n % 100 !== 11 ? ' ячейка' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? ' ячейки' : ' ячеек');
  // c.slots { круг: ячеек }: моб творит заклинания из ячеек, тогда у заклинаний указан круг lv; иначе n раз в день
  const castText = c => {
    const by = {}, L = c.slots; (c.list || []).forEach(s => (by[L ? s.lv || 0 : s.n || 0] ||= []).push(s));
    const head = n => L ? (+n ? `${n}-й круг (${cells(L[n] || 0)})` : 'Заговоры') : +n ? n + '/день каждое' : 'По желанию';
    const one = s => { const n = [s.lvl ? s.lvl + '-й круг' : '', s.note || ''].filter(Boolean).join(', '); return `${s.plain ? s.name : `[[${s.en || s.name}|${s.name || s.en}]]`}${n ? ` (${n})` : ''}`; };
    const num = [c.dc ? 'Сл ' + c.dc : '', c.hit != null ? 'атака ' + sgn(c.hit) : ''].filter(Boolean).join(', ');
    return `Творит заклинания${c.no ? ' без ' + c.no + ' компонентов' : ''}, характеристика ${ABN[c.ab] || ''}${num ? ` (${num})` : ''}.`
      + Object.keys(by).sort((a, b) => L ? a - b : (+b || 99) - (+a || 99)).map(n => `\n${head(n)}: ${by[n].map(one).join(', ')}.`).join('');
  };
  function text(e) {
    if (typeof e.raw === 'string') return e.raw;   // текст из чужого набора не раскладывается на поля, числа для бросков лежат рядом
    const x = typeof e.tx === 'string' ? { a: e.tx } : e.tx || {}, out = [];
    if (x.m || e.multi || e.multiAny) out.push(x.m || multiText(e));
    if (e.cast) out.push(castText(e.cast));
    if (x.p) out.push(x.p);
    if (e.atk) { out.push(atkText(e.atk)); const t = [e.dmg?.length ? dmgs(e.dmg) + '.' : '', x.h || condText(e)].filter(Boolean).join(' '); if (t) out.push('Попадание: ' + t); }
    if (e.save) {
      const s = e.save, who = x.t || (s.area ? area(s.area) : ''), fail = [s.dmg?.length ? dmgs(s.dmg) + '.' : '', x.f || condText(s)].filter(Boolean).join(' '), ok = [s.half ? 'половина урона.' : '', x.s || ''].filter(Boolean).join(' ');
      out.push(`Спасбросок ${ABG[s.ab]} Сл ${s.dc}${who ? ': ' + who : ''}.`); if (fail) out.push('Провал: ' + fail); if (ok) out.push('Успех: ' + ok);
    }
    if (x.a) out.push(x.a);
    // «цель совершает спасбросок. Спасбросок Силы Сл 13: цель попадания.» короче одним предложением
    return out.join(' ').replace(/ \n/g, '\n').replace(/(соверш(?:ает|ить)) спасбросок\. Спасбросок ([А-Я][а-я]+) Сл (\d+): цель попадания(?: с разбега)?(?=[.,])/, '$1 спасбросок $2 Сл $3').trim();
  }
  // пометка после названия: круг заклинания, перезарядка, число применений, цена легендарного действия, облик
  const mark = e => [e.lvl != null ? (e.lvl ? e.lvl + '-й круг' : 'заговор') : '', e.conc ? 'концентрация' : '', e.recharge ? (e.recharge === 6 ? 'перезарядка 6' : `перезарядка ${e.recharge}–6`) : '', e.rechargeRest ? 'перезарядка после отдыха' : '',
    e.perDay ? `${e.perDay}/день${e.perDayLair ? `, в логове ${e.perDayLair}/день` : ''}` : '', e.cost > 1 ? `стоит ${e.cost} действия` : '', e.when ? (e.when === 'bloodied' ? 'пока ранен' : 'пока не ранен') : '', e.only || ''].filter(Boolean).join(', ');

  /* ---------- данные ---------- */
  let P = null, PI = null, LIST = [], MINE = [], PICS = new Map(), BY = new Map();
  const mod = v => Math.floor((v - 10) / 2);
  // недостающие поля заполняются, чтобы дальше их можно было читать без проверок
  function fix(m) {
    m.size ||= ['M']; m.tags ||= []; m.traits ||= []; m.actions ||= []; m.speed ||= { walk: 30 }; m.sk ||= {}; m.senses ||= {}; m.token ||= {}; m.cr = String(m.cr ?? '0'); m.pb ||= 2; m.hp ||= { avg: 1 };
    m.def = { res: [], imm: [], vul: [], cimm: [], ...m.def }; m.ab ||= {}; m.save ||= {}; for (const a of ABS) { m.ab[a] ??= 10; m.save[a] ??= mod(m.ab[a]); }
    m.init ??= mod(m.ab.dex); m.senses.pp ??= 10 + (m.sk.perception ?? mod(m.ab.wis));
    for (const e of m.traits) e.kind ||= 'trait'; for (const e of m.actions) e.kind ||= 'action'; for (const e of [...m.traits, ...m.actions]) e.desc = text(e);
    Object.defineProperty(m, '_q', { value: low([m.name, m.en, m.aka || '', m.type, m.tags.join(' '), (m.labels || []).join(' '), m.type === 'Гуманоид' ? 'нип нпс npc' : '', m.elite ? 'элитный elite' : ''].join(' ')), configurable: true }); return m;
  }
  const index = () => { BY = new Map([...LIST, ...MINE].map(m => [m.id, m])); };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + (typeof APP_VERSION !== 'undefined' ? '?v=' + APP_VERSION : ''); s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error('не загрузился файл ' + src)); }; document.head.append(s); });
  const icons = () => window.LIB_MON_IC ? Promise.resolve(window.LIB_MON_IC) : (PI ||= script('data/mon-icons.js').then(() => window.LIB_MON_IC).catch(e => { PI = null; throw e; }));
  const load = () => P ||= Promise.all([window.LIB_MON ? 0 : script('data/bestiary.js'), icons(), mine.all(), pics.all()]).then(() => { LIST = window.LIB_MON.mobs; LIST.forEach(fix); index(); return api; }).catch(e => { P = null; throw e; });
  const all = () => [...MINE, ...LIST], get = id => BY.get(id) || null;

  /* ---------- поиск ---------- */
  // f: { type, size, crMin, crMax, ed, mine, tag, label, sort: 'cr'|'name', limit }
  function find(q = '', f = {}) {
    const w = low(q).trim(), ws = w.split(/\s+/).filter(Boolean), min = f.crMin != null && f.crMin !== '' ? crv(f.crMin) : -1, max = f.crMax != null && f.crMax !== '' ? crv(f.crMax) : 99, out = [];
    for (const m of all()) {
      if (f.type && m.type !== f.type || f.size && !m.size.includes(f.size) || f.ed && m.ed !== f.ed || f.mine && !m.mine || f.tag && !m.tags.includes(f.tag) || f.label && !m.labels?.includes(f.label)) continue;
      const c = crv(m.cr); if (c < min || c > max) continue;
      if (!w) { out.push([m, 0]); continue; }
      const n = low(m.name), i = n.indexOf(w), s = n === w ? 0 : i === 0 ? 1 : i > 0 && /[\s-]/.test(n[i - 1]) ? 2 : i > 0 ? 3 : ws.every(x => m._q.includes(x)) ? 4 : -1;
      if (s >= 0) out.push([m, s]);
    }
    out.sort((a, b) => a[1] - b[1] || (f.sort === 'name' ? 0 : crv(a[0].cr) - crv(b[0].cr)) || a[0].name.localeCompare(b[0].name, 'ru'));
    const r = out.map(x => x[0]); return f.limit ? r.slice(0, f.limit) : r;
  }

  /* ---------- фишка ---------- */
  const hex = c => { const n = parseInt(String(c).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, k) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const path = m => window.LIB_MON_IC?.[m.token?.icon] || window.LIB_MON_IC?.character || '';
  // отдельная картинка фишки (для стола и холста): строка svg
  function tokenSvg(m, px = 256) {
    const c = /^#[0-9a-f]{6}$/i.test(m.token?.color || '') ? m.token.color : '#66788a', d = path(m);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${px}" height="${px}"><defs><radialGradient id="b" cx=".36" cy=".28" r=".9"><stop offset="0" stop-color="${mix(c, '#ffffff', .28)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, '#000000', .6)}"/></radialGradient><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3b4"/><stop offset=".45" stop-color="#8f6d38"/><stop offset=".7" stop-color="#d9bb80"/><stop offset="1" stop-color="#6d5128"/></linearGradient></defs><circle cx="256" cy="256" r="252" fill="url(#r)"/><circle cx="256" cy="256" r="230" fill="#150f09"/><circle cx="256" cy="256" r="222" fill="url(#b)"/><g transform="translate(256 256) scale(.64) translate(-256 -256)"><path d="${d}" fill="#000" fill-opacity=".45" transform="translate(6 16)"/><path d="${d}" fill="#fbf1dc"/></g></svg>`;
  }
  const tokenUrl = (m, px) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(tokenSvg(m, px));
  // та же фишка внутри страницы, рисуется стилями
  const token = (m, cls = '') => { const u = imgUrl(m); return `<span class="mon-tk ${cls}" style="--mc:${esc(m.token?.color || '#66788a')}">${u ? `<img src="${esc(u)}" alt="" loading="lazy" draggable="false">` : `<svg viewBox="0 0 512 512" aria-hidden="true"><path d="${path(m)}"/></svg>`}</span>`; };
  const URLS = new Map();
  const picOf = m => m.img || PICS.get(m.id)?.img || m.token?.img || null;   // Blob, строка или ничего
  const imgUrl = m => { const b = picOf(m); if (!b) return ''; if (typeof b === 'string') return b; const o = URLS.get(m.id); if (o?.b === b) return o.u; if (o) URL.revokeObjectURL(o.u); const u = URL.createObjectURL(b); URLS.set(m.id, { b, u }); return u; };

  /* ---------- карточка (статблок) ---------- */
  const kindLine = m => {
    const g = TYPES[m.type]?.[0] || 'm', sz = m.size.map(s => SIZE[s] || SIZE.M), al = !m.align || /^(без|любое)/.test(m.align) ? m.align || '' : m.align.split(' ').map(w => w.replace(/[ыо]й$/, g === 'f' ? 'ая' : g === 'n' ? 'ое' : '$&')).join(' ');
    const many = k => low(SIZE[k]).replace(/ий$/, 'их').replace(/[ыо]й$/, 'ых').replace(/ольшых/, 'ольших') + ' ' + (TPL[m.type] || '');
    const t = m.swarm ? `${sz[0]} рой ${many(m.swarmOf || 'T')}` : m.group ? `${gen(sz[0], 'f')} группа ${many(m.swarmOf || 'M')}` : sz.map((s, i) => i ? low(gen(s, g)) : gen(s, g)).join(' или ') + ' ' + low(m.type);
    return `${t}${m.tags.length ? ` (${m.tags.join(', ')})` : ''}${al ? ', ' + al : ''}`;
  };
  const ft = (n, l) => n ? `${l}${n}\u00a0фт` : '';
  const speedLine = m => { const s = m.speed; return [`${s.walk || 0}\u00a0фт`, ft(s.climb, 'лазание\u00a0'), ft(s.fly, 'полёт\u00a0') + (s.fly && s.hover ? ' (парение)' : ''), ft(s.swim, 'плавание\u00a0'), ft(s.burrow, 'копание\u00a0')].filter(Boolean).join(', ') + (m.speedNote ? ` (${m.speedNote})` : ''); };
  const senseLine = m => { const s = m.senses; return [ft(s.true, 'истинное зрение\u00a0'), ft(s.blind, 'слепое зрение\u00a0'), ft(s.dark, 'тёмное зрение\u00a0'), ft(s.tremor, 'чувство вибрации\u00a0'), 'пассивная внимательность\u00a0' + s.pp].filter(Boolean).join(', ') + (m.senseNote ? ` (${m.senseNote})` : ''); };
  // [[en|имя]] → ссылка на заклинание; к20 и кости урона → кнопка броска
  const rich = t => esc(t).replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, en, n) => `<button type="button" class="mc-sp" data-mon-sp="${en}">${n || en}</button>`)
    .replace(/(?:Рукопашная|Дальняя|Рукопашная или дальняя) атака ([+−]\d+)/g, (s, h) => s.replace(h, `<button type="button" class="mc-rl" data-mon-roll="к20${h.replace('−', '-')}" data-k="hit" data-l="попадание" title="Бросить на попадание">${h}</button>`))
    .replace(/(\(?)\b(\d+к\d+(?:[+-]\d+)?)(\)?)/g, (s, a, d, z) => `<span class="mc-nb">${a}<button type="button" class="mc-rl" data-mon-roll="${d}" data-k="dice" title="Бросить ${d}">${d}</button>${z}</span>`).replace(/(^|[\s>])(Попадание|Провал|Успех|По желанию|Заговоры|\d+\/день каждое|\d-й круг \(\d+ яче[а-я]+\)):/g, '$1<em>$2:</em>').replace(/\n/g, '<br>');
  const entry = (e, at) => { const k = mark(e); return `<div class="mc-e"${typeof at === 'string' ? ` data-e="${at}"` : ''}><b>${esc(e.name)}${k ? ` <i>(${esc(k)})</i>` : ''}.</b> ${rich(e.desc)}</div>`; };
  const drag = m => `draggable="true" data-vtt="mob:${esc(m.id)}"`;
  function card(id, opt = {}) {
    const m = typeof id === 'object' ? id : get(id); if (!m) return '';
    const row = (n, v) => v ? `<div><dt>${n}</dt><dd>${v}</dd></div>` : '', list = a => esc(a.join(', ')), sk = [...Object.entries(m.sk).map(([k, v]) => `${SKN[k] || k}\u00a0${sgn(v)}${m.skDie?.[k] ? `\u00a0(+${esc(m.skDie[k])})` : ''}`), m.skNote ? esc(m.skNote) : ''].filter(Boolean).join(', ');
    return `<article class="mon-card" data-mon="${esc(m.id)}" style="--mc:${esc(m.token.color || '#66788a')}">
      <header class="mc-h"><span class="mc-av" ${drag(m)} title="Перетащите фишку на карту">${token(m, 'big')}</span>
        <div class="mc-t"><h3>${esc(m.name)}</h3><p>${esc(kindLine(m))}</p>${m.en ? `<small>${esc(m.en)}</small>` : ''}</div>${opt.head || ''}</header>
      <div class="mc-n"><div><b>${m.ac}</b><span>КД</span></div><div class="hp"><b>${m.hp.avg}</b><span>хиты${m.hp.dice ? ` · <button type="button" class="mc-rl" data-mon-roll="${esc(m.hp.dice)}" data-k="hp" data-l="хиты" title="Бросить хиты">${esc(m.hp.dice)}</button>` : ''}</span></div><div><b><button type="button" class="mc-rl" data-mon-roll="к20${m.init < 0 ? m.init : '+' + m.init}" data-k="init" data-l="инициатива" title="Бросить инициативу">${sgn(m.init)}</button></b><span>инициатива</span></div><div><b>${esc(m.cr)}</b><span>опасность</span></div></div>
      <div class="mc-ab">${ABS.map(a => `<div title="${ABN[a]} ${m.ab[a]}"><i>${ABK[a]} <b>${m.ab[a]}</b></i><button type="button" class="mc-rl" data-mon-roll="к20${mod(m.ab[a]) < 0 ? mod(m.ab[a]) : '+' + mod(m.ab[a])}" data-k="check" data-l="проверка ${ABG[a]}" title="Проверка ${ABG[a]}">${sgn(mod(m.ab[a]))}</button><button type="button" class="mc-rl sv${m.save[a] !== mod(m.ab[a]) ? ' pr' : ''}" data-mon-roll="к20${m.save[a] < 0 ? m.save[a] : '+' + m.save[a]}" data-k="save" data-l="спасбросок ${ABG[a]}" title="Спасбросок ${ABG[a]}">${sgn(m.save[a])}</button></div>`).join('')}<em>мод.</em><em class="s">спас.</em></div>
      <dl class="mc-dl">${row('Скорость', esc(speedLine(m)))}${row('Навыки', sk)}${row('Уязвимости', list(m.def.vul))}${row('Сопротивления', list(m.def.res))}${row('Иммунитеты', list([...m.def.imm, ...m.def.cimm.map(c => c.toLowerCase())]))}${m.defNote ? row('Защита', rich(cap(m.defNote))) : ''}${row('Чувства', esc(senseLine(m)))}${row('Языки', esc(m.langs || 'нет'))}${row('Снаряжение', esc(m.gear || ''))}${row('Опыт', `${nice(m.xp || 0)}${m.xpLair ? ` (в логове ${nice(m.xpLair)})` : ''}, бонус мастерства\u00a0+${m.pb}`)}${m.elite ? row('Элитный', `считается за двух мобов опасности\u00a0${esc(m.cr)}`) : ''}</dl>
      ${m.traits.length ? `<section><h4>Особенности</h4>${m.traits.map((e, i) => entry(e, 't' + i)).join('')}</section>` : ''}
      ${KIND.map(([k, t]) => { const a = m.actions.filter(e => e.kind === k); return a.length ? `<section class="k-${k}"><h4>${t}</h4>${k === 'legendary' ? `<p class="mc-lg">Применений: ${m.legendary?.n || 3}${m.legendary?.lair ? ` (в логове ${m.legendary.lair})` : ''}. Одно тратится сразу после хода другого существа, в начале своего хода моб восстанавливает все.</p>` : ''}${a.map(e => entry(e, 'a' + m.actions.indexOf(e))).join('')}</section>` : ''; }).join('')}
      ${m.note ? `<section><h4>Заметка</h4><div class="mc-e">${esc(m.note).replace(/\n/g, '<br>')}</div></section>` : ''}
      <footer>${m.mine ? 'Мой моб, хранится на этом компьютере' : `${esc(m.src || '')}${m.ed ? `, ${m.ed === 'a5e' ? 'Level Up (A5E)' : 'редакция ' + esc(m.ed)}` : ''} · CC-BY-4.0, текст пересказан по-русски`}</footer>
    </article>`;
  }

  /* ---------- база этого компьютера: свои мобы и поставленные картинки ---------- */
  let DB = null;
  const db = () => DB ||= new Promise((ok, no) => { const r = indexedDB.open('hydra-lib', 1); r.onupgradeneeded = () => { for (const n of ['mobs', 'pics']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { DB = null; no(r.error); }; });
  const inDb = (store, mode, f) => db().then(d => new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }));
  const told = () => { index(); document.dispatchEvent(new CustomEvent('hydra-mobs')); };
  const pics = {
    async all() { try { PICS = new Map((await inDb('pics', 'readonly', s => s.getAll()) || []).map(x => [x.id, x])); } catch (e) { console.error(e); PICS = new Map(); } },
    // картинка моба: у своего лежит в нём самом, у книжного отдельно
    async set(id, img) { const m = get(id); if (!m) return; if (m.mine) return mine.save({ ...m, img }); const o = { id, img, at: Date.now() }; await inDb('pics', 'readwrite', s => s.put(o)); PICS.set(id, o); told(); },
    async del(id) { const m = get(id); if (m?.mine) return mine.save({ ...m, img: null }); await inDb('pics', 'readwrite', s => s.delete(id)); PICS.delete(id); told(); },
    // файл → картинка не больше 1024 пикселей
    async shrink(file, max = 1024) { const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('картинка не сохранилась')), 'image/webp', .9)); },
  };

  /* ---------- свои мобы: только этот компьютер ---------- */
  const mine = (() => {
    const run = (mode, f) => inDb('mobs', mode, f), clone = m => { const { desc, ...r } = m; return r; };
    const bare = m => { const o = { ...m, traits: (m.traits || []).map(clone), actions: (m.actions || []).map(clone), mine: true }; delete o._q; return o; };
    const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
    const blob = s => fetch(s).then(r => r.blob());
    const PIC = ['img', 'art'];   // img кадр для фишки, art полная картинка моба
    async function all() { if (typeof indexedDB === 'undefined') return MINE; try { MINE = (await run('readonly', s => s.getAll()) || []).map(fix); } catch (e) { console.error(e); MINE = []; } index(); return MINE; }
    async function save(m) { const o = bare({ ...m, id: m.mine && m.id ? m.id : 'my-' + uid(), at: Date.now() }); await run('readwrite', s => s.put(o)); const x = fix(structuredClone(o)), i = MINE.findIndex(y => y.id === x.id); i < 0 ? MINE.push(x) : MINE[i] = x; told(); return x; }
    async function del(id) { await run('readwrite', s => s.delete(id)); MINE = MINE.filter(m => m.id !== id); told(); }
    async function pack(ids) { const l = await all(), out = []; for (const m of l) if (!ids || ids.includes(m.id)) { const o = bare(m); for (const k of PIC) if (o[k] instanceof Blob) o[k] = await b64(o[k]); out.push(o); } return JSON.stringify({ kind: 'hydra-mobs', ver: 1, mobs: out }); }
    async function exportFile(ids) { const u = URL.createObjectURL(new Blob([await pack(ids)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = 'Мои мобы.hydramobs'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    // повторный импорт того же файла обновляет мобов, а не плодит копии
    async function importFile(file) {
      let d; try { d = JSON.parse(typeof file === 'string' ? file : await file.text()); } catch { throw new Error('Файл не читается: это не набор мобов'); }
      const l = Array.isArray(d) ? d : d?.mobs; if (!Array.isArray(l) || !l.length) throw new Error('В файле нет мобов');
      let n = 0; const ok = l.filter(m => m && typeof m === 'object' && m.name); await all();
      for (const m of ok) { const o = { ...m, mine: true, id: /^my-[\w-]+$/.test(m.id || '') ? m.id : 'my-' + uid() }; for (const k of PIC) if (typeof o[k] === 'string' && o[k].startsWith('data:')) o[k] = await blob(o[k]); await run('readwrite', s => s.put(bare({ ...o, at: Date.now() }))); n++; }
      await all(); told(); return n;
    }
    return { all, get: id => MINE.find(m => m.id === id) || null, save, del, pack, export: exportFile, import: importFile };
  })();

  /* ---------- строка списка ---------- */
  const row = (m, o = {}) => `<div role="button" tabindex="0" class="ls-row mon-row${o.sel ? ' sel' : ''}" data-mon-id="${esc(m.id)}" ${drag(m)}${o.i < 40 ? ` style="--i:${Math.min(o.i, 16)}"` : ' style="animation:none"'} title="${esc([m.name, m.en, low(m.type) + ', опасность ' + m.cr + (m.elite ? ', элитный' : '')].filter(Boolean).join(' · '))}"><span class="ls-lv">${esc(m.cr)}</span>${token(m)}<span class="ls-n">${esc(m.name)}</span>${m.mine && !o.own ? '<span class="mon-my">мой</span>' : ''}${typeIc(m.type)}</div>`;

  /* ---------- окно «Бестиарий» ---------- */
  const EDITOR = true;   // редактор мобов: js/mobedit.js
  const CREDITS = [
    ['Мобы, НИП и магические предметы', 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.', 'Переведено на русский, тексты пересказаны заново, цифры прежние.'],
    ['Мобы и НИП с пометкой Level Up (A5E)', 'This work includes material taken from the A5E System Reference Document (A5ESRD) by EN Publishing and available at A5ESRD.com, based on Level Up: Advanced 5th Edition, available at www.levelup5e.com. The A5ESRD is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.', 'Переведено на русский, тексты пересказаны заново и подогнаны под термины 2024 года.'],
    ['Силуэты на фишках', 'Icons made by Carl Olsen, Caro Asercion, Cathelineau, DarkZaitzev, Delapouite, Faithtoken, Kier Heyl, Lorc, Sbed, Skoll, Sparker, available at https://game-icons.net, licensed under Creative Commons Attribution 3.0, https://creativecommons.org/licenses/by/3.0/.', 'Контуры упрощены, цвета свои.'],
  ];
  const sources = b => popover(b, 'monp', () => `<div class="pk-body mon-src"><b>Источники и лицензии</b>${CREDITS.map(([t, e, r]) => `<h5>${t}</h5><p lang="en">${esc(e).replace(/https:\/\/[\w./-]*[\w/]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)}</p><p>${r}</p>`).join('')}</div>`, () => {});
  const LAST = { q: '', type: '', size: '', min: '', max: '', src: '', label: '', sort: 'cr', sel: '' };   // окно открывается там, где его закрыли
  let WIN = null;
  function open(pre = {}) {
    const st = Object.assign(LAST, pre), ready = () => !!LIST.length;
    const found = () => find(st.q, { type: st.type, size: st.size, crMin: st.min, crMax: st.max, ed: st.src === 'mine' ? '' : st.src, mine: st.src === 'mine', label: st.src === 'mine' ? st.label : '', sort: st.sort });
    const list = () => {
      if (!ready()) return '<p class="mon-wait">Открываю бестиарий…</p>';
      const r = found(), own = st.src === 'mine'; let i = 0;   // среди одних своих пометка «мой» не нужна
      if (!r.length) return st.src === 'mine' && !MINE.length ? `<div class="mon-none"><b>Своих мобов пока нет</b><p>Нажмите «Импорт» и выберите файл набора .hydramobs. Мобы останутся на этом компьютере, в сеть они не уходят.</p></div>` : `<div class="mon-none"><b>Никого не нашлось</b><p>Проверьте имя или <button type="button" class="mon-lnk" data-mon-clear="1">сбросьте фильтры</button>.</p></div>`;
      if (st.q.trim()) return `<div class="ls-cols">${r.map(m => row(m, { sel: m.id === st.sel, i: i++, own })).join('')}</div>`;
      const by = new Map(); for (const m of r) { const k = st.sort === 'name' ? m.name[0].toUpperCase().replace('Ё', 'Е') : m.cr; by.has(k) ? by.get(k).push(m) : by.set(k, [m]); }
      return [...by].map(([k, a]) => `<section class="ls-grp"><div class="ls-gh"><b>${st.sort === 'name' ? esc(k) : 'Опасность ' + esc(k)}</b><i></i><small>${a.length}</small></div><div class="ls-cols">${a.map(m => row(m, { sel: m.id === st.sel, i: i++, own })).join('')}</div></section>`).join('');
    };
    const side = () => {
      const m = get(st.sel); if (!m) return ''; const p = !!picOf(m), b = (a, icn, t, tip) => `<button type="button" class="mon-b" data-mon-do="${a}" title="${tip}">${ic(icn)}${t}</button>`;
      return `<div class="ls-det mon-det" style="--sc:${esc(m.token.color || 'var(--orn)')}">${card(m, { head: `<button type="button" class="icon mon-x" data-mon-do="unsel" title="Закрыть статблок">${ic('x')}</button>` })}
        <div class="mon-acts">${EDITOR ? b('edit', 'edit', m.mine ? 'Изменить' : 'Изменить копию', m.mine ? 'Открыть в редакторе' : 'Сделать своего моба на основе этого') : ''}${b('pic', 'image', p ? 'Сменить картинку' : 'Поставить картинку', 'Своя картинка вместо силуэта, останется на этом компьютере')}${p ? b('nopic', 'refresh', 'Вернуть силуэт', 'Убрать картинку') : ''}${m.mine ? b('del', 'trash', 'Удалить', 'Удалить из моих мобов') : ''}</div></div>`;
    };
    const opt = (v, t, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(t)}</option>`;
    const types = () => Object.keys(TYPES).map(t => `<button type="button" class="ls-sbtn${st.type === t ? ' on' : ''}" data-mon-type="${t}" title="Только этот тип">${typeIc(t)}${t === 'Гуманоид' ? 'НИП и гуманоиды' : t}</button>`).join('');
    const eds = () => { const n = {}; for (const m of LIST) n[m.ed] = (n[m.ed] || 0) + 1; return [['2024', 'SRD 5.2.1 (2024)'], ['a5e', 'Level Up (A5E)'], ['2014', 'SRD 5.1 (2014)']].filter(([k]) => n[k]).map(([k, t]) => opt(k, `${t}: ${n[k]}`, st.src)).join(''); };
    // папки и метки своих мобов, например «Акт 4»: список виден, только когда открыты свои и метки у них есть
    const labels = () => [...new Set(MINE.flatMap(m => m.labels || []))].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
    const labSel = () => { const a = labels(); if (!a.includes(st.label)) st.label = ''; return `<select id="mon-label" aria-label="Метка"${st.src === 'mine' && a.length ? '' : ' hidden'}><option value="">Все метки</option>${a.map(x => opt(x, x, st.label)).join('')}</select>`; };
    const draw = () => `<div class="mbox lib ls-box mon-box">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> Бестиарий <span class="lc-orn">✦</span></b><span class="mon-hb">${EDITOR ? `<button type="button" data-mon-do="new" title="Собрать своего моба">${ic('plus')}<span>Новый моб</span></button>` : ''}<button type="button" data-mon-do="import" title="Загрузить набор своих мобов из файла">${ic('import')}<span>Импорт</span></button>${MINE.length ? `<button type="button" data-mon-do="export" title="Сохранить моих мобов в файл">${ic('export')}<span>Экспорт</span></button>` : ''}</span><button class="icon" data-x="1" title="Закрыть">${ic('x')}</button></div>
      <div class="lib-filters">
        <input id="mon-q" placeholder="Имя, тип или «нип»" value="${esc(st.q)}" autocomplete="off" spellcheck="false" aria-label="Поиск моба">
        <label class="mon-cr"><span>Опасность от</span><select id="mon-min"><option value="">любой</option>${CRS.map(c => opt(c, c, st.min)).join('')}</select><span>до</span><select id="mon-max"><option value="">любой</option>${CRS.map(c => opt(c, c, st.max)).join('')}</select></label>
        <select id="mon-size" aria-label="Размер"><option value="">Любой размер</option>${[...SORD].map(k => opt(k, SIZE[k], st.size)).join('')}</select>
        <select id="mon-src" aria-label="Откуда"><option value="">Все книги и мои</option>${eds()}${opt('mine', 'Мои мобы' + (MINE.length ? ': ' + MINE.length : ''), st.src)}</select>
        ${labSel()}
        <select id="mon-sort" aria-label="Порядок">${opt('cr', 'По опасности', st.sort)}${opt('name', 'По имени', st.sort)}</select>
      </div>
      <div class="ls-legend" id="mon-types">${types()}</div>
      <div class="ls-stage${get(st.sel) ? ' det-on' : ''}" id="mon-stage"><div class="lib-scroll ls-scroll" id="mon-list">${list()}</div><aside class="ls-side" id="mon-side">${side()}</aside></div>
      <p class="mnote mon-foot"><span id="mon-n"></span><span>Строку и фишку можно тянуть на карту стола.</span><button type="button" class="mon-lnk" data-mon-do="src">Источники и лицензии</button></p>
    </div>`;
    const count = () => { const e = $('#mon-n'); if (e && ready()) { const n = found().length; e.textContent = n === all().length ? `Всего ${n}` : `Найдено ${n} из ${all().length}`; } };
    const relist = () => { const e = $('#mon-list'); if (e) { e.classList.add('still'); e.innerHTML = list(); e.scrollTop = 0; } count(); };
    const reside = () => { const e = $('#mon-side'); if (!e) return; if (!get(st.sel)) st.sel = ''; e.innerHTML = side(); $('#mon-stage').classList.toggle('det-on', !!st.sel); };
    const sel = (id, see) => { st.sel = id; $$('.mon-row.sel').forEach(x => x.classList.remove('sel')); const e = id ? $(`.mon-row[data-mon-id="${CSS.escape(id)}"]`) : null; e?.classList.add('sel'); if (see) e?.scrollIntoView({ block: 'nearest' }); reside(); };
    const step = d => { const a = $$('.mon-row').map(x => x.dataset.monId), i = a.indexOf(st.sel); if (a.length) sel(a[i < 0 ? (d > 0 ? 0 : a.length - 1) : clamp(i + d, 0, a.length - 1)], true); };
    const DO = {
      unsel: () => sel(''), new: () => MobEdit.open(null), edit: () => MobEdit.open(get(st.sel)), export: () => mine.export(),
      async import() { if (EDITOR) return MobEdit.import(); const f = await pickFile('.hydramobs,.json,application/json'); if (!f) return; try { const n = await mine.import(f); st.src = 'mine'; st.q = ''; st.type = ''; redraw(); toast('Мобов добавлено: ' + n); } catch (e) { toast(e.message); } },
      async pic() { const id = st.sel, f = await pickFile('image/*'); if (!f) return; try { await pics.set(id, await pics.shrink(f)); } catch (e) { console.error(e); toast('Эта картинка не открылась, попробуйте другую'); } },
      nopic: () => pics.del(st.sel),
      async del() { const m = get(st.sel); if (!m?.mine) return; await mine.del(m.id); toast('Удалён: ' + m.name, { label: 'Вернуть', run: () => mine.save(m) }); },
      src: b => sources(b),
    };
    const bind = () => { const q = $('#mon-q'); if (!q) return; q.focus(); q.setSelectionRange(q.value.length, q.value.length); q.oninput = () => { st.q = q.value; relist(); }; q.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter') { const r = $('.mon-row'); if (r) sel(r.dataset.monId, true); } }; count(); if (st.sel) $('.mon-row.sel')?.scrollIntoView({ block: 'center' }); };
    const M = modal(draw, (e, { close }) => {
      const t = e.target; if (t.closest('[data-x]')) return close(); if (t.closest('a,.mc-rl,.mc-sp')) return;
      const d = t.closest('[data-mon-do]'); if (d) return void DO[d.dataset.monDo]?.(d);
      if (t.closest('[data-mon-clear]')) { Object.assign(st, { q: '', type: '', size: '', min: '', max: '', src: '', label: '' }); return redraw(); }
      const y = t.closest('[data-mon-type]'); if (y) { st.type = st.type === y.dataset.monType ? '' : y.dataset.monType; $('#mon-types').innerHTML = types(); return relist(); }
      const r = t.closest('.mon-row'); if (r) sel(st.sel === r.dataset.monId ? '' : r.dataset.monId);
    }, {
      change: e => { const k = { 'mon-min': 'min', 'mon-max': 'max', 'mon-size': 'size', 'mon-src': 'src', 'mon-label': 'label', 'mon-sort': 'sort' }[e.target.id]; if (k) { st[k] = e.target.value; if (k === 'src') $('#mon-label').hidden = st.src !== 'mine' || !labels().length; relist(); } },
      enter: e => { const r = e.target.closest?.('.mon-row'); if (r) sel(r.dataset.monId); },
    });
    const redraw = () => { M.redraw(); bind(); };
    $('#modal').onmouseover = $('#modal').onpointermove = $('#modal').onpointerout = null;
    WIN = redraw; bind();
    if (!ready()) load().then(() => { if ($('.mon-box')) redraw(); }).catch(e => { console.error(e); const l = $('#mon-list'); if (l) l.innerHTML = '<div class="mon-none"><b>Бестиарий не загрузился</b><p>Проверьте интернет и откройте окно ещё раз.</p></div>'; });
    return M;
  }
  document.addEventListener('hydra-mobs', () => { if ($('.mon-box') && WIN) { const y = $('#mon-list')?.scrollTop || 0, k = $('.mon-det')?.scrollTop || 0; WIN(); const l = $('#mon-list'), d = $('.mon-det'); if (l) l.scrollTop = y; if (d) d.scrollTop = k; } });

  /* ---------- броски, заклинания и перетаскивание: работают в любой карточке, и в окне, и на столе ---------- */
  function spellPop(b) {
    const en = low(b.dataset.monSp), from = l => (l?.spells || []).find(s => low(s.en) === en), s = from(window.LIB24) || from(window.LIB); if (!s) return toast('Этого заклинания нет в библиотеке');
    popover(b, 'monp', () => `<div class="pk-body mon-src"><b>${esc(s.name)}</b><small>${s.lvl ? s.lvl + ' круг' : 'Заговор'}, ${esc(s.school)}${s.conc ? ', концентрация' : ''}</small><div class="lib-params">${[['Время', s.timeRaw], ['Дистанция', s.range], ['Компоненты', s.comp], ['Длительность', s.dur]].filter(x => x[1]).map(([k, v]) => `<span><i>${k}:</i> ${esc(v)}</span>`).join('')}</div>${libText(s.desc)}</div>`, () => {});
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-mon-roll],[data-mon-sp]'); if (!b) return; if (b.dataset.monSp) return spellPop(b);
    const c = b.closest('[data-mon]'), m = c && get(c.dataset.mon), at = b.closest('[data-e]')?.dataset.e || '', en = m && at ? (at[0] === 't' ? m.traits : m.actions)[+at.slice(1)] : null;
    const label = [m?.name, [en?.name, b.dataset.l].filter(Boolean).join(', ')].filter(Boolean).join(': '), x = { expr: b.dataset.monRoll, kind: b.dataset.k, label, mob: m, entry: en, el: b };
    if (api.onRoll && api.onRoll(x)) return;   // стол может забрать бросок себе
    rollShow(label, x.expr);
  });
  document.addEventListener('dragstart', e => {
    const el = e.target.closest?.('[data-vtt^="mob:"]'), m = el && get(el.dataset.vtt.slice(4)); if (!m) return;
    e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/x-hydra', el.dataset.vtt); e.dataTransfer.setData('text/plain', m.name);
    const k = el.querySelector('.mon-tk'); if (k) e.dataTransfer.setDragImage(k, k.offsetWidth / 2, k.offsetHeight / 2);
    if (document.documentElement.classList.contains('vt-on')) setTimeout(() => document.documentElement.classList.add('lib-drag'));   // окно уступает место карте
  });
  document.addEventListener('dragend', () => document.documentElement.classList.remove('lib-drag'));

  // ready: данные уже в памяти. Сам модуль может быть загружен раньше них, его берут и магические предметы
  const api = { get ready() { return LIST.length > 0; }, open, row, picOf, pics, typeIc, TYPES, load, icons, all, get, find, card, text, mark, token, tokenSvg, tokenUrl, imgUrl, fix, mine, crv, CRS, SIZE, SORD, KIND, GEN, ABG, ABN, ABK, SKN, sgn, kindLine, speedLine, senseLine, entry, rich, sources };
  return api;
})();
