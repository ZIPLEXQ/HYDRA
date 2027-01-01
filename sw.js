/* Service worker сайта: лист работает без интернета, новая версия ставится по кнопке «Обновить».
   Список ASSETS заполняет release.ps1 по файлам в папке, руками не править. */
const VERSION = '1.1.0';
const CACHE = 'pg-' + VERSION;
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/books.css', 'css/brand.css', 'css/calm.css', 'css/fonts.css', 'css/gm.css', 'css/library.css', 'css/room.css', 'css/update.css', 'js/anim.js', 'js/app.js', 'js/books.js', 'js/combat.js', 'js/compat24.js', 'js/conc.js', 'js/core.js', 'js/defense.js', 'js/dice.js', 'js/edition.js', 'js/effects.js', 'js/fantasy-icons.js', 'js/gm.js', 'js/icons.js', 'js/items.js', 'js/levelup.js', 'js/library.js', 'js/lvlchoice.js', 'js/room.js', 'js/search.js', 'js/sheet.js', 'js/tags.js', 'js/update.js', 'js/vtt.js', 'data/classes.js', 'data/items.js', 'data/lib24.js', 'data/spells.js', 'fonts/CormorantSC-cyrillic-0ybmGD4kxqXBmOVLG30OGwsmdBQk_hfzwDM.woff2', 'fonts/CormorantSC-cyrillic-0ybmGD4kxqXBmOVLG30OGwsmEBUk_hfzwDM.woff2', 'fonts/CormorantSC-cyrillic-0ybmGD4kxqXBmOVLG30OGwsmWBMk_hfzwDM.woff2', 'fonts/CormorantSC-latin-0ybmGD4kxqXBmOVLG30OGwsmdBQk-hfz.woff2', 'fonts/CormorantSC-latin-0ybmGD4kxqXBmOVLG30OGwsmEBUk-hfz.woff2', 'fonts/CormorantSC-latin-0ybmGD4kxqXBmOVLG30OGwsmWBMk-hfz.woff2', 'fonts/Lora-cyrillic-0QI8MX1D_JOuMw_hLdO6T2wV9KnW-MoFoqt2nOeZ.woff2', 'fonts/Lora-cyrillic-0QIvMX1D_JOuMw77I-NP.woff2', 'fonts/Lora-latin-0QI8MX1D_JOuMw_hLdO6T2wV9KnW-MoFoq92nA.woff2', 'fonts/Lora-latin-0QIvMX1D_JOuMwr7Iw.woff2', 'icons/hydra-mask.png', 'icons/icon-192.png', 'icons/icon-256.png', 'icons/icon-512.png', 'icons/logo-64.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pg-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // всегда из сети
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    // картинки и прочее, чего нет в списке, тоже запоминаем для работы без сети
    if (r.ok && r.type === 'basic') c.put(req, r.clone());
    return r;
  }))));
});
