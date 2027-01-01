/* Player's Grimoire — ядро: правила, формулы, хранение, мелкие помощники.
   Хранение: localStorage, ключи с приставкой pg.
     pg.chars   — массив персонажей
     pg.cur     — id открытого персонажа
     pg.tags    — мета тегов { "тег": { icon, color, img } }
     pg.theme   — "scroll" | "forge"
   Обычные скрипты без сборки, работают с file://. */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sg = n => (n == null || n === '' || isNaN(n)) ? '' : (n >= 0 ? '+' : '−') + Math.abs(n);
const num = v => { if (v == null) return NaN; const s = String(v).trim().replace('−', '-').replace(',', '.'); return s === '' ? NaN : Number(s); };

/* ---------------- правила ---------------- */
const ABILS = [
  { k: 'str', n: 'Сила', s: 'СИЛ' },
  { k: 'dex', n: 'Ловкость', s: 'ЛОВ' },
  { k: 'con', n: 'Телосложение', s: 'ТЕЛ' },
  { k: 'int', n: 'Интеллект', s: 'ИНТ' },
  { k: 'wis', n: 'Мудрость', s: 'МДР' },
  { k: 'cha', n: 'Харизма', s: 'ХАР' },
];
const ABN = Object.fromEntries(ABILS.map(a => [a.k, a]));
const SKILLS = [
  ['athletics', 'Атлетика', 'str'],
  ['acrobatics', 'Акробатика', 'dex'], ['sleight', 'Ловкость рук', 'dex'], ['stealth', 'Скрытность', 'dex'],
  ['investigation', 'Анализ', 'int'], ['history', 'История', 'int'], ['arcana', 'Магия', 'int'], ['nature', 'Природа', 'int'], ['religion', 'Религия', 'int'],
  ['perception', 'Внимательность', 'wis'], ['survival', 'Выживание', 'wis'], ['medicine', 'Медицина', 'wis'], ['insight', 'Проницательность', 'wis'], ['animal', 'Уход за животными', 'wis'],
  ['performance', 'Выступление', 'cha'], ['intimidation', 'Запугивание', 'cha'], ['deception', 'Обман', 'cha'], ['persuasion', 'Убеждение', 'cha'],
].map(([k, n, a]) => ({ k, n, a }));
const CONDITIONS = ['Ослеплён', 'Очарован', 'Оглох', 'Испуган', 'Схвачен', 'Недееспособен', 'Невидим', 'Парализован', 'Окаменел', 'Отравлен', 'Сбит с ног', 'Опутан', 'Ошеломлён', 'Без сознания'];
const XP_TABLE = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const DIES = [6, 8, 10, 12];
const ACT_TYPES = { action: 'Действие', bonus: 'Бонусное', reaction: 'Реакция', free: 'Свободное', passive: 'Пассивное', other: 'Другое' };
const FEAT_SRC = ['Класс', 'Подкласс', 'Раса', 'Вид', 'Предыстория', 'Черта', 'Предмет', 'Другое'];
const SPELL_LV = ['Заговоры', '1 круг', '2 круг', '3 круг', '4 круг', '5 круг', '6 круг', '7 круг', '8 круг', '9 круг'];
// монеты: ключ, сокращение, название, цвета (блик, металл, тень), цена в медных. Электрум не используем.
const COINS = [
  ['cp', 'ММ', 'медные', ['#f6b98a', '#c2713c', '#6a3417'], 1],
  ['sp', 'СМ', 'серебряные', ['#ffffff', '#bfc5cf', '#646b78'], 10],
  ['gp', 'ЗМ', 'золотые', ['#fff2ad', '#e0ac35', '#7f5a10'], 100],
  ['pp', 'ПМ', 'платиновые', ['#ffffff', '#b9dde8', '#5f8796'], 1000],
];
const COIN = Object.fromEntries(COINS.map(([k, s, n, c, v]) => [k, { k, s, n, c, v }]));
// картинка монеты: металл с бликом, ободок, сокращение
function coinSvg(k, size = 26) {
  const { s, c: [l, m, d] } = COIN[k], g = 'cg-' + k;
  return `<svg class="coin-i" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><defs><radialGradient id="${g}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${l}"/><stop offset=".45" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></radialGradient></defs><circle cx="16" cy="16" r="15" fill="url(#${g})" stroke="${d}" stroke-width="1"/><circle cx="16" cy="16" r="11.6" fill="none" stroke="${d}" stroke-opacity=".55" stroke-width="1" stroke-dasharray="1.4 1.6"/><circle cx="16" cy="16" r="10" fill="${m}" fill-opacity=".35"/><text x="16" y="16" dy=".36em" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-weight="800" font-size="9.5" fill="${d}">${s}</text></svg>`;
}
const coinsCp = co => COINS.reduce((t, [k, , , , v]) => t + (num(co[k]) || 0) * v, 0);
// копейки → «3 ЗМ 5 СМ»
function coinsText(cp) {
  const out = []; for (const [k, s, , , v] of [...COINS].reverse()) { const n = Math.floor(cp / v); if (n) { out.push(n + ' ' + s); cp -= n * v; } }
  return out.join(' ') || '0';
}
// потратить amt монет вида cur: сначала этими же и мельче, потом размен крупной со сдачей
function coinsSpend(co, amt, cur) {
  const V = k => COIN[k].v, res = {}; COINS.forEach(([k]) => res[k] = num(co[k]) || 0);
  let rest = amt * V(cur);
  if (coinsCp(res) < rest) return { ok: false, need: rest - coinsCp(res) };
  const asc = COINS.map(x => x[0]), down = asc.filter(k => V(k) <= V(cur)).reverse();
  for (const k of down) { const n = Math.min(res[k], Math.floor(rest / V(k))); res[k] -= n; rest -= n * V(k); }
  // не хватило — размениваем крупные, начиная с ближайших (сначала золото, потом платину)
  for (const k of asc.filter(k => V(k) > V(cur))) {
    if (rest <= 0) break;
    const n = Math.min(res[k], Math.ceil(rest / V(k))); res[k] -= n; rest -= n * V(k);
  }
  const change = Math.max(0, -rest);
  let ch = change; for (const k of [...asc].reverse()) { const n = Math.floor(ch / V(k)); res[k] += n; ch -= n * V(k); }
  return { ok: true, coins: res, change };
}
// обменять amt монет from на to (лишнее, что не делится, остаётся)
function coinsExchange(co, amt, from, to) {
  const res = {}; COINS.forEach(([k]) => res[k] = num(co[k]) || 0);
  amt = Math.min(amt, res[from]);
  const got = Math.floor(amt * COIN[from].v / COIN[to].v), used = Math.ceil(got * COIN[to].v / COIN[from].v);
  if (!got || from === to) return { ok: false, coins: res };
  res[from] -= used; res[to] += got;
  return { ok: true, coins: res, got, used };
}

// виды урона: название, короткая подпись, цвет
const DMG_TYPES = [
  ['огонь', 'огонь', '#ff7a3d'], ['холод', 'холод', '#8fd3ff'], ['электричество', 'молния', '#6fb8ff'], ['звук', 'звук', '#d9c2ff'],
  ['кислота', 'кислота', '#9fd356'], ['яд', 'яд', '#6abf40'], ['некротический', 'некрот.', '#b48cf0'], ['излучение', 'свет', '#ffe27a'],
  ['психический', 'псих.', '#ff8fd0'], ['силовое поле', 'сила', '#c9a4ff'], ['колющий', 'колющ.', '#c9c5bd'], ['рубящий', 'рубящ.', '#c9c5bd'], ['дробящий', 'дробящ.', '#c9c5bd'],
];
const DMG = Object.fromEntries(DMG_TYPES.map(([n, s, col]) => [n, { s, col }]));
// дополнительные кости урона оружия (огонь, некротика и т.п.) — «+1к6 огонь»
// x.to — только по этим типам существ, x.sw — включается по желанию (пламя на клинке), x.off — сейчас выключено
const xdmgWhen = x => x.to?.length ? 'по цели: ' + x.to.join(', ').toLowerCase() : x.sw || '';
// какие кости войдут в урон; to — тип цели, если он известен (стол), тогда выключатель не важен
const xdmgOn = (a, to) => (a.extra || []).filter(x => x.dice && (to && x.to?.length ? x.to.includes(to) : !x.off));
const xdmgHtml = a => (a.extra || []).filter(x => x.dice).map(x => { const w = xdmgWhen(x), t = `${x.dice} ${x.type || ''}`; return `<${w ? `button type="button" data-act="xdmg-sw" data-v="${a.id}" data-n="${x.id}" aria-pressed="${!x.off}"` : 'span'} class="xdmg${x.off ? ' off' : ''}" style="--dc:${DMG[x.type]?.col || '#c9c5bd'}" title="${esc(w ? `${t}, ${w}. ${x.off ? 'Нажмите, чтобы добавить к урону' : 'Нажмите, чтобы убрать из урона'}` : 'Дополнительно: ' + t)}">+${esc(x.dice)}<i>${esc(DMG[x.type]?.s || x.type || '')}</i></${w ? 'button' : 'span'}>`; }).join('');
const xdmgText = a => xdmgOn(a).map(x => ` +${x.dice} ${DMG[x.type]?.s || x.type || ''}`).join('');

// эффекты на себя (виды, длительность, формулы) — в js/effects.js

/* ---------------- новый персонаж ---------------- */
function newChar(name = 'Новый персонаж') {
  return {
    id: uid(), v: 1, created: Date.now(), updated: Date.now(),
    name, cls: '', subclass: '', race: '', background: '', alignment: '', level: 1, xp: 0, portrait: '',
    edition: '2024',                  // основная редакция — 2024; старые персонажи остаются со своей
    ab: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: {}, skills: {},             // 1 — владение, 2 — экспертиза
    ov: {},                            // ручные значения поверх формул: ключ → число
    speed: 30, inspiration: false, exhaustion: 0, conditions: [],
    hp: { cur: null, temp: 0 }, hd: { die: 8, used: 0 }, death: { s: 0, f: 0 },
    turn: { action: false, bonus: false, reaction: false, round: 1 },
    attacks: [], actions: [],
    spellAb: 'int', slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })), spells: [],
    items: [], coins: { cp: 0, sp: 0, gp: 0, pp: 0 },
    profs: { armor: [], weapons: [], tools: [], languages: [] },
    features: [], journal: [], effects: [],
    bio: { age: '', height: '', weight: '', eyes: '', skin: '', hair: '', goal: '', appearance: '', traits: '', ideals: '', bonds: '', flaws: '', backstory: '', allies: '', notes: '' },
  };
}
// дополняет старые/импортированные данные недостающими полями
function normalize(c) {
  const d = newChar();
  for (const k in d) if (c[k] === undefined) c[k] = d[k];
  for (const k of ['ab', 'hp', 'hd', 'death', 'turn', 'coins', 'profs', 'bio']) c[k] = Object.assign({}, d[k], c[k]);
  while (c.slots.length < 9) c.slots.push({ max: 0, used: 0 });
  // 0.3: владения — списки; способности из «Боя» живут в особенностях
  for (const k in c.profs) if (typeof c.profs[k] === 'string') c.profs[k] = c.profs[k].split(/[,;\n]/).map(x => x.trim()).filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1));
  if (c.actions?.length) { c.features.push(...c.actions.map(a => ({ src: 'Класс', ...a }))); }
  c.actions = [];
  c.attacks.forEach(a => { if (a.active === undefined) a.active = true; if (!Array.isArray(a.extra)) a.extra = []; });
  // 0.4: электрума нет — 1 ЭМ = 5 СМ
  if (c.coins.ep != null) { c.coins.sp = (num(c.coins.sp) || 0) + (num(c.coins.ep) || 0) * 5; delete c.coins.ep; }
  if (c.edition !== '2024') c.edition = '2014';
  return c;
}

/* ---------------- формулы ----------------
   calc(c) возвращает { auto, val }: auto — что даёт формула, val — что действует (ручное или авто).
   Порядок важен: ручной модификатор влияет на навыки, ручной БМ — на всё. */
function calc(c) {
  if (typeof itemsSync === 'function') itemsSync(c);   // оружие в руках → атаки
  if (typeof edSync === 'function') edSync(c);             // библиотека под редакцию персонажа (2014 / 2024)
  if (typeof ftAutoTypes === 'function') ftAutoTypes(c);   // тип действия и заряды умений из библиотеки
  if (typeof edAutoCharges === 'function') edAutoCharges(c);   // 2024: заряды по таблице класса
  const auto = {}, val = {};
  const set = (k, a) => { auto[k] = a; const o = c.ov[k]; val[k] = (o != null && (typeof o === 'string' || !isNaN(o))) ? o : a; return val[k]; };
  const lvl = clamp(Math.floor(num(c.level)) || 1, 1, 20);
  let pb = set('pb', Math.ceil(lvl / 4) + 1);
  if (typeof fxPb === 'function') pb = val.pb = fxPb(c, pb, lvl);
  const abE = typeof fxAbil === 'function' ? fxAbil(c, lvl) : {};   // значения характеристик с эффектами
  for (const a of ABILS) set('mod_' + a.k, Math.floor(((abE[a.k] ?? (num(c.ab[a.k]) || 0)) - 10) / 2));
  for (const a of ABILS) set('save_' + a.k, val['mod_' + a.k] + (c.saves[a.k] ? pb : 0));
  for (const s of SKILLS) set('sk_' + s.k, val['mod_' + s.a] + pb * (c.skills[s.k] || 0));
  set('init', val.mod_dex);
  set('ac', (typeof itemsAC === 'function' ? itemsAC(c, val.mod_dex) : null) ?? 10 + val.mod_dex);   // надетые доспех и щит
  set('pp', 10 + val.sk_perception);
  set('pi', 10 + val.sk_insight);
  set('pv', 10 + val.sk_investigation);
  const die = num(c.hd.die) || 8, con = val.mod_con;
  // хиты: 1 уровень — максимум кости; дальше — выброшенное при повышении (c.hpGain[ур.]) или среднее
  let hp = die + con;
  for (let l = 2; l <= lvl; l++) hp += Math.max(1, (num(c.hpGain?.[l]) || die / 2 + 1) + con);   // прирост за уровень не меньше 1
  set('hpmax', Math.max(1, hp));
  set('hdtotal', lvl);
  const sa = c.spellAb && val['mod_' + c.spellAb] != null ? val['mod_' + c.spellAb] : 0;
  set('sdc', 8 + pb + sa);
  set('satk', pb + sa);
  set('carry', (abE.str ?? (num(c.ab.str) || 0)) * 15);
  c.attacks.forEach(a => {
    const m = a.ab && val['mod_' + a.ab] != null ? val['mod_' + a.ab] : 0;
    const add = m + (num(a.magic) || 0);
    set('hit_' + a.id, m + (a.prof ? pb : 0) + (num(a.magic) || 0));
    set('dmg_' + a.id, (a.dice || '') + (a.dice && a.addMod !== false && add ? (add > 0 ? '+' : '−') + Math.abs(add) : ''));
  });
  // эффекты на себя поверх формул и ручных значений
  const fx = { ac: 0, hpmax: 0, speed: 0 };
  for (const k of ['ac', 'hpmax']) val[k] = num(val[k]) || 0;
  val.speed = num(c.speed) || 0;
  const nextXp = XP_TABLE[lvl] ?? null;
  const R = { auto, val, fx, lvl, nextXp, prevXp: XP_TABLE[lvl - 1] || 0, abE };
  if (typeof fxCalc === 'function') fxCalc(c, R);
  if (typeof edCalc === 'function') edCalc(c, R);          // истощение по правилам редакции
  return R;
}
const FORMULA = {
  pb: 'Бонус мастерства: от уровня (2 на 1–4, 3 на 5–8 …)',
  init: 'Инициатива: модификатор Ловкости',
  ac: 'КД: надетый доспех (+ Ловкость по его правилу) и щит из инвентаря; без доспеха 10 + модификатор Ловкости. Можно вписать своё значение',
  pp: 'Пассивная Внимательность: 10 + навык Внимательность',
  pi: 'Пассивная Проницательность: 10 + навык Проницательность',
  pv: 'Пассивный Анализ: 10 + навык Анализ',
  hpmax: 'Максимум хитов: кость хитов + Тел на 1 уровне, затем за каждый уровень выброшенное (или среднее) значение кости + Тел, но не меньше +1',
  hdtotal: 'Костей хитов: по одной за уровень',
  sdc: 'Сл спасброска: 8 + бонус мастерства + модификатор базовой характеристики',
  satk: 'Бонус атаки заклинанием: бонус мастерства + модификатор базовой характеристики',
  carry: 'Грузоподъёмность: Сила × 15 фунтов',
};
const formulaOf = k => FORMULA[k]
  || (k.startsWith('mod_') ? `Модификатор: (${ABN[k.slice(4)].n} − 10) / 2, вниз` : '')
  || (k.startsWith('save_') ? `Спасбросок: модификатор + бонус мастерства, если есть владение` : '')
  || (k.startsWith('sk_') ? `Навык: модификатор характеристики + бонус мастерства (×2 при экспертизе)` : '');

/* ---------------- хранение ---------------- */
const Store = {
  load(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } },
  save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.error(e); toast('Не удалось сохранить: место в браузере закончилось. Уменьшите фото или удалите лишних персонажей.'); return false; } },
};

/* ---------------- всплывающие подсказки ---------------- */
function toast(msg, action) {
  let t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="tbtn">${esc(action.label)}</button>` : ''}`;
  t.hidden = false; t.classList.add('on');
  clearTimeout(toast.tm);
  if (action) $('.tbtn', t).onclick = () => { action.run(); t.classList.remove('on'); };
  toast.tm = setTimeout(() => t.classList.remove('on'), action ? 7000 : 3000);
}

/* картинка из файла → уменьшенный dataURL */
function readImage(file, max = 512, type = 'image/jpeg', q = .86) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const im = new Image();
      im.onerror = rej;
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        res(cv.toDataURL(type, q));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function pickFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}
function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------------- готовые списки владений ---------------- */
const PRESETS = {
  armor: [['Доспехи', ['Лёгкие доспехи', 'Средние доспехи', 'Тяжёлые доспехи', 'Щиты']]],
  weapons: [
    ['Категории', ['Простое оружие', 'Воинское оружие']],
    ['Простое', ['Боевой посох', 'Булава', 'Дубинка', 'Кинжал', 'Копьё', 'Лёгкий молот', 'Метательное копьё', 'Палица', 'Ручной топор', 'Серп', 'Лёгкий арбалет', 'Дротик', 'Короткий лук', 'Праща']],
    ['Воинское', ['Алебарда', 'Боевая кирка', 'Боевой молот', 'Боевой топор', 'Глефа', 'Двуручный меч', 'Длинное копьё', 'Длинный меч', 'Кнут', 'Короткий меч', 'Молот', 'Моргенштерн', 'Пика', 'Рапира', 'Секира', 'Скимитар', 'Трезубец', 'Цеп', 'Духовая трубка', 'Длинный лук', 'Ручной арбалет', 'Тяжёлый арбалет', 'Сеть']],
  ],
  tools: [
    ['Специальные', ['Воровские инструменты', 'Инструменты отравителя', 'Набор травника', 'Набор для грима', 'Набор для фальсификации', 'Инструменты навигатора']],
    ['Ремесленные', ['Инструменты алхимика', 'Инструменты пивовара', 'Инструменты каллиграфа', 'Инструменты плотника', 'Инструменты картографа', 'Инструменты сапожника', 'Инструменты повара', 'Инструменты стеклодува', 'Инструменты ювелира', 'Инструменты кожевника', 'Инструменты каменщика', 'Инструменты художника', 'Инструменты гончара', 'Инструменты кузнеца', 'Инструменты ремонтника', 'Инструменты ткача', 'Инструменты резчика по дереву']],
    ['Игровые наборы', ['Игральные кости', 'Игральные карты', 'Драконьи шахматы', 'Ставка трёх драконов']],
    ['Музыкальные', ['Барабан', 'Виола', 'Волынка', 'Лира', 'Лютня', 'Рожок', 'Свирель', 'Флейта', 'Цимбалы', 'Шалмей']],
    ['Транспорт', ['Наземный транспорт', 'Водный транспорт']],
  ],
  languages: [
    ['Стандартные', ['Общий', 'Дварфийский', 'Эльфийский', 'Великаний', 'Гномий', 'Гоблинский', 'Язык полуросликов', 'Орочий']],
    ['Экзотические', ['Бездны', 'Глубинная речь', 'Драконий', 'Инфернальный', 'Небесный', 'Первичный', 'Сильван', 'Подземный']],
    ['Особые', ['Воровской жаргон', 'Друидический', 'Язык жестов']],
  ],
};
const PROF_NAMES = { armor: 'Доспехи', weapons: 'Оружие', tools: 'Инструменты', languages: 'Языки' };

/* ---------------- что можно сделать в ход (подсказки) ----------------
   Играем зелья бонусным действием (как в правилах 2024), даже на листе 2014. */
const STD_ACTIONS = {
  action: [
    ['Атака', 'Удар оружием или без оружия, Захват или Толчок вместо удара'],
    ['Заклинание', 'Сотворить заклинание со временем «действие»'],
    ['Рывок', 'Дополнительное перемещение на скорость'],
    ['Отход', 'Перемещение не провоцирует атак'],
    ['Уклонение', 'Атаки по вам с помехой, спасброски Лов с преимуществом'],
    ['Засада', 'Проверка Скрытности, чтобы спрятаться'],
    ['Помощь', 'Союзник получает преимущество'],
    ['Поиск', 'Проверка Внимательности или Анализа'],
    ['Предмет', 'Использовать предмет или вещь окружения'],
    ['Подготовка', 'Отложить действие до условия, тратит реакцию'],
  ],
  bonus: [
    ['Зелье', 'Выпить или дать союзнику (правило стола, как в 2024)'],
    ['Атака второй рукой', 'Лёгким оружием, без модификатора к урону'],
  ],
  reaction: [
    ['Атака по возможности', 'Когда враг покидает вашу досягаемость'],
    ['Подготовленное действие', 'Срабатывает по условию'],
  ],
};
