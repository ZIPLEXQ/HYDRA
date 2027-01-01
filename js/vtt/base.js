/* Виртуальный стол (VTT). Файлы js/vtt/*.js грузит js/vtt.js, и только когда стол открыли.
   Всё живёт в одном объекте VT, чтобы не мешать остальному листу.
     base  — общие помощники, события, значки
     db    — хранилище на этом устройстве (IndexedDB)
     grid  — клетки, привязка, расстояния, путь
     sight — стены: обзор, свет, столкновения
     world — мир: сцены, фишки, правки, отмена, автосохранение
     gl    — отрисовка карты, света и тумана (WebGL2)
     stage — камера, кадры, анимации, подписи поверх карты
     net   — связь ведущего и игроков через комнату
     tools — инструменты мыши и клавиш
     ui, find, hero, chat, prefs — окна и панели
     demo  — пример сцены, main — вход и выход */
'use strict';
const VT = {
  on: false,            // стол открыт
  host: true,           // этот экран хранит мир и решает (ведущий)
  me: '',               // мой id (pid комнаты)
  w: null,              // мир
  mods: {},
};

/* ---------- события ---------- */
VT.subs = {};
VT.sub = (n, f) => { (VT.subs[n] ||= []).push(f); return f; };
Object.defineProperty(VT, 'motion', { get: () => !VT.pref.potato && !Anim.reduce });   // анимации включены (общая настройка приложения)
VT.emit = (n, a) => { for (const f of VT.subs[n] || []) try { f(a); } catch (e) { console.error('VT', n, e); } };

/* ---------- мелочи ---------- */
VT.clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
VT.lerp = (a, b, t) => a + (b - a) * t;
VT.ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
VT.easeOut = t => 1 - (1 - t) ** 3;
VT.thr = (ms, f) => { let t = 0, last = 0, args; const run = () => { t = 0; last = performance.now(); f(...args); }; return (...a) => { args = a; const d = performance.now() - last; if (d >= ms && !t) run(); else t ||= setTimeout(run, Math.max(0, ms - d)); }; };
VT.deb = (ms, f) => { let t = 0; const g = (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; g.now = (...a) => { clearTimeout(t); f(...a); }; return g; };
VT.plural = (n, a, b, c) => { n = Math.abs(n) % 100; const d = n % 10; return n > 10 && n < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };
VT.hex = c => { const m = /^#?([0-9a-f]{6})/i.exec(c || ''); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
VT.rgba = (c, a) => { const [r, g, b] = VT.hex(c); return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`; };
VT.css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
VT.typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'range' || a.isContentEditable); };
VT.img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('картинка не открылась')); i.src = src; });
VT.fmtFt = n => String(Math.round(n * 10) / 10).replace('.', ',');
// отпечаток содержимого: одинаковая картинка хранится и отправляется один раз
VT.hash = async buf => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf)); return [...h.slice(0, 12)].map(x => x.toString(16).padStart(2, '0')).join(''); };

/* ---------- значки: контур 24×24, та же толщина, что у листа ---------- */
VT.I = {
  arrow: '<path d="M5 3l14 8-6 1.8L10 19z"/>',
  ruler: '<path d="M3 16.5 16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M10 9.5l2.8 2.8M13 6.500l2 2"/>',
  wall: '<path d="M3 5h18v14H3zM3 9.700h18M3 14.300h18M9 5v4.700M15 9.700v4.600M8 14.300V19M16 14.300V19M15 5v0"/>',
  door: '<path d="M6 21V4.500A1.500 1.500 0 0 1 7.500 3h9A1.500 1.500 0 0 1 18 4.500V21M3.500 21h17"/><path d="M14.500 12v1.500"/>',
  pen: '<path d="M4 20l1.200-4.500L16 4.700a1.900 1.900 0 0 1 2.700 0l.600.600a1.900 1.900 0 0 1 0 2.700L8.500 18.800z"/><path d="M14 6.700l3.300 3.300"/>',
  dooropen: '<path d="M6 21V4.500A1.500 1.500 0 0 1 7.500 3H16M3.500 21h17M18 21V6"/><path d="M6 4l7 3v14l-7-1"/><path d="M10.500 13v1.500"/>',
  doorlock: '<rect x="5.500" y="11" width="13" height="9.500" rx="1.800"/><path d="M8.500 11V7.500a3.500 3.500 0 0 1 7 0V11M12 14.800v2"/>',
  window: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16"/>',
  veil: '<path d="M4 4h16M6 4c0 6-1 10-2 16M10 4c0 6-.5 10-1 16M14 4c0 6 .5 10 1 16M18 4c0 6 1 10 2 16"/>',
  secret: '<path d="M6 21V4.500A1.500 1.500 0 0 1 7.500 3h9A1.500 1.500 0 0 1 18 4.500V21" stroke-dasharray="2.500 2.500"/><path d="M3.500 21h17"/><path d="M10.300 9.500a1.900 1.900 0 1 1 2.600 1.800c-.6.300-.9.700-.9 1.500M12 15.400v.01"/>',
  torch: '<path d="M10 13h4l-.8 8h-2.400z"/><path d="M12 3c.5 2.200 3 3 3 5.600A3 3 0 0 1 12 11.500a3 3 0 0 1-3-2.900c0-1.500 1-2.100 1.300-3.100.5.900 1.100 1.200 1.100 1.200 0-1.800.6-3 .6-3.700z"/>',
  fog: '<path d="M7 14.500a4 4 0 1 1 .8-7.900A5 5 0 0 1 17.500 8 3.300 3.300 0 0 1 17 14.500"/><path d="M4 18h10M17 18h3M7 21h9"/>',
  reveal: '<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  hide: '<path d="M3 3l18 18M10.600 5.700A10 10 0 0 1 12 5.500c6.400 0 10 6.500 10 6.500a17 17 0 0 1-3.200 3.900M6.600 6.900A16.500 16.500 0 0 0 2 12s3.600 6.500 10 6.500c1.800 0 3.400-.5 4.700-1.200M9.900 9.900a3 3 0 0 0 4.200 4.200"/>',
  brush: '<path d="M14.500 5.500 19 3l2 2-2.500 4.500-7 7L7.500 12.500z"/><path d="M7.500 12.500c-2.500.3-3 2.500-3 4.500 0 1.500-1 2.500-2 3 4 1 8-.5 9-3.500"/>',
  poly: '<path d="M5 8l8-4 7 6-3 9-10 1z"/><circle cx="5" cy="8" r="1.400"/><circle cx="13" cy="4" r="1.400"/><circle cx="20" cy="10" r="1.400"/><circle cx="17" cy="19" r="1.400"/><circle cx="7" cy="20" r="1.400"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  circle: '<circle cx="12" cy="12" r="8.500"/>',
  ping: '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="5.500"/><circle cx="12" cy="12" r="9.500" stroke-dasharray="3 3"/>',
  grid: '<path d="M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>',
  hexg: '<path d="M12 2.500l4 2.300v4.700L12 11.800 8 9.500V4.800zM8 9.500l4 2.300v4.700l-4 2.300-4-2.300v-4.700zM16 9.500l4 2.300v4.700l-4 2.300-4-2.300"/>',
  map: '<path d="M3 6l6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500z"/><path d="M9 3.500V18M15 6v14.500"/>',
  scenes: '<rect x="3" y="5" width="13" height="10" rx="1.500"/><path d="M7 19h11.500A1.500 1.500 0 0 0 20 17.500V9M3 12l3.500-3 3 2.500L12 9l4 3.500"/>',
  token: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.500 18.500c1-3 3-4 5.500-4s4.500 1 5.500 4"/>',
  chat: '<path d="M4 5h16v11H10l-4.500 4V16H4z"/><path d="M8 9h8M8 12h5"/>',
  swords: '<path d="M4 3.500l12.500 12.500M20 3.500L7.500 16M13.500 18.500l5-5M5.500 13.500l5 5M17 17l3.500 3.500M7 17l-3.500 3.500"/>',
  heroes: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c.4-4 2.800-6 6-6s5.600 2 6 6M15.500 5.200a3.200 3.200 0 0 1 0 5.800M17 14.300c2.300.6 3.700 2.500 4 5.700"/>',
  tome: '<path d="M12 6c-2-1.700-4.700-2.300-8.500-2.300V18.500c3.800 0 6.500.6 8.500 2.200 2-1.600 4.700-2.200 8.500-2.200V3.700C16.700 3.700 14 4.300 12 6zM12 6v14.700"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20.500 20.500 16 16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  play: '<path d="M7 4.500l12 7.500-12 7.500z"/>',
  crown: '<path d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z"/>',
  users: '<circle cx="9" cy="8.500" r="3.500"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .7 3.200 2.600 3.500 5.500"/>',
  link: '<path d="M10 14a4.500 4.500 0 0 0 6.400 0l3.200-3.200a4.500 4.500 0 0 0-6.400-6.400L12 5.600M14 10a4.500 4.500 0 0 0-6.400 0l-3.200 3.200a4.500 4.500 0 0 0 6.400 6.400l1.200-1.200"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.500A1.500 1.500 0 0 0 14.500 4h-9A1.500 1.500 0 0 0 4 5.500v9A1.500 1.500 0 0 0 5.500 16H8"/>',
  trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>',
  lock: '<rect x="5" y="11" width="14" height="9.500" rx="2"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/>',
  unlock: '<rect x="5" y="11" width="14" height="9.500" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.600-1.700"/>',
  heart: '<path d="M12 20s-8-4.800-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.200 12 20 12 20z"/>',
  shield: '<path d="M12 3l7 3v5c0 4.500-3 8-7 10-4-2-7-5.500-7-10V6z"/>',
  boot: '<path d="M8.700 4.300c.1 3 1.500 4.600 3.600 4.600h1.600c.6 0 1 .2 1.300.8l2.700 5.100c.3.600.700.900 1.200 1.100l2 .8c1 .4 1.400 1.100 1.400 2 0 .9-.7 1.500-1.600 1.500h-5.300c-.9 0-1.600-.2-2.300-.7L3.400 12c-.8-.6-.8-1.500-.2-2.100l.9-.8c0-2.300 1.500-4.200 4.600-4.800Z"/><path d="M4.100 9.300 16 17.300c.5.3.9.4 1.500.4h4.800M11.700 8.800l3 5.300c.5 1 1.200 1.300 2.200 1.300h1.500M13.700 10.900l2.200-.6M14.800 13l2.200-.6M8.600 12l1.700-.9M1.700 15.700h3.600M4.400 18h2.500M9 20.200h4"/>',
  sheet: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 14.500h7M9 18h4"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.700"/><path d="M4 17l5-4.500 3.500 3 3.500-4 4.500 5"/>',
  folder: '<path d="M3 6.500A1.500 1.500 0 0 1 4.500 5H9l2 2.500h8.500A1.500 1.500 0 0 1 21 9v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18z"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12H9"/>', redo: '<path d="M16 5l4 4-4 4"/><path d="M20 9H10a6 6 0 0 0 0 12h5"/>',
  fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M5.300 18.700 7 17M17 7l1.700-1.700"/>',
  moon: '<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
  d20: '<path d="M12 2.500l8.300 4.800v9.400L12 21.500l-8.300-4.800V7.300z"/><path d="M12 7.500l4.500 7.500h-9zM3.700 7.300 12 7.500l8.300-.2M7.500 15l-3.800 1.700M16.500 15l3.800 1.700M12 21.500V15"/>',
  exit: '<path d="M14 4H6v16h8M10 12h11M18 9l3 3-3 3"/>', chev: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', dots: '<circle cx="5.500" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="18.500" cy="12" r=".9"/>',
  import: '<path d="M12 3v11M8 10.500l4 4 4-4M4 17v3h16v-3"/>', export: '<path d="M12 15V4M8 7.500l4-4 4 4M4 17v3h16v-3"/>',
  sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  send: '<path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>', whisper: '<path d="M4 5h16v11H10l-4.500 4V16H4z"/><path d="M8 10.500h.01M12 10.500h.01M16 10.500h.01" stroke-width="2.400"/>',
  ask: '<path d="M12 2.500l8.300 4.800v9.400L12 21.500l-8.300-4.800V7.300z"/><path d="M9.700 9.700a2.400 2.400 0 1 1 3.300 2.200c-.700.300-1 .800-1 1.600M12 16.300v.01"/>',
  note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.500 8.500h7M8.500 12h4"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1.800v4M12 18.200v4M1.800 12h4M18.200 12h4"/>',
  boltc: '<path d="M13 3 5 13.500h5.500L9.500 21 19 9.500h-6z"/>',
  zone: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><path d="M9 12h6M12 9v6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .9-1 1.700M12 16.500v.01"/>',
  leg: '<path d="M4 19c3 0 3-4 6-4s3 4 6 4 4-3 4-3M4 13c2-4 5-8 8-8s5 3 5 6"/>',
};
VT.i = (n, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${VT.I[n] || (typeof UI !== 'undefined' && UI[n]) || ''}</svg>`;

/* ---------- настройки этого устройства (pg.vtt), правила стола лежат в мире (w.cfg) ---------- */
VT.PREF = {
  potato: false,        // «Режим картошки»: выключить всё, что не нужно для игры
  look: 'atlas',        // оформление: atlas | forge | plain
  cursor: 'blade',      // blade | glove | sys
  glass: 88,            // плотность панелей, %
  scale: 100,           // размер интерфейса, %
  hints: true,          // подсказки клавиш внизу
  pan: 'right',         // чем двигать карту: right | left
  zoomSpeed: 1, invertZoom: false,
  fps: 60, texMax: 8192, soft: true, flicker: true, moveSpeed: 1, bars: 'always', names: 'always', stFx: 'move',
  side: 'feed', sideOpen: true, confirm: true, autoFollow: true,
  turnCam: 'all', turnSel: true, turnBan: true,   // чей ход: камера (off | mine | all), выбрать фишку, надпись «Ваш ход»
  pops: true,           // чужие броски всплывают, когда лента закрыта
  bar: true, barNum: true, pins: {},   // панель действий внизу, цифры на кнопках, что закреплено: { ид героя или моба: [ссылки] }
  gmAsk: true, multi: 'pick', aimPre: false, dmg: 'btn', dmgT: 1600, dieAt: 'mid',   // ведущему: спрашивать перед ударом; мультиатака: pick — сам выбираю удары и цели, auto — только цель; подставлять цель: прошлую или единственную рядом
  hideRolls: false,     // ведущий бросает только себе
  volume: 70,
  keys: {},
};
// Кадры не ограничиваем: то, что человек двигает сам, должно идти плавно, а остальное меняется сразу, без движения.
// «Режим картошки»: эти значения ложатся поверх выбранных, сами настройки остаются как были и вернутся вместе с ним. Вместе с движением (VT.motion) и тенями панелей (#vtt.low)
VT.LOW = { fps: 60, texMax: 4096, soft: false, flicker: false, stFx: 'off', glass: 100, look: 'plain' };
VT.mine = Object.assign({}, Store.load('pg.vtt', {}));   // что выбрал человек
VT.pref = Object.assign({}, VT.PREF, VT.mine, VT.mine.potato ? VT.LOW : {});   // что действует
VT.setPref = (k, v) => {
  VT.mine[k] = v; const d = {}; for (const x in VT.mine) if (JSON.stringify(VT.mine[x]) !== JSON.stringify(VT.PREF[x])) d[x] = VT.mine[x]; Store.save('pg.vtt', d);
  if (k === 'potato') for (const x in VT.LOW) VT.pref[x] = v ? VT.LOW[x] : VT.mine[x] ?? VT.PREF[x]; if (!(VT.pref.potato && k in VT.LOW) || k === 'potato') VT.pref[k] = v; VT.emit('pref', k);
};
