/* Версия приложения и уведомление об обновлениях.
   Программа для Windows (Electron): обновление скачивается из GitHub Releases в фоне,
   по кнопке «Обновить и перезапустить» ставится новая версия.
   Сайт (GitHub Pages): service worker держит копию для работы без сети, новая версия ставится по кнопке «Обновить».
   Копия, открытая с диска: сверяемся с сайтом и предлагаем открыть его или скачать архив. */
'use strict';

const APP_VERSION = '1.0.0';
const UPDATE = {
  pages: 'https://ziplexq.github.io/players-grimoire/',
  repo: 'https://github.com/ZIPLEXQ/players-grimoire',
};

const verNum = v => String(v || '0').split('.').map(x => parseInt(x) || 0);
function verNewer(a, b) { const A = verNum(a), B = verNum(b); for (let i = 0; i < 3; i++) { if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0); } return false; }

async function fetchVersionInfo(base) {
  try {
    const r = await fetch(base + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// перед перезапуском сохраняем персонажа
function updSaveNow() { try { if (typeof App !== 'undefined' && App.flush) App.flush(); } catch { } }

function showUpdateBar({ version, notes, buttons }) {
  let bar = document.getElementById('upd-bar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'upd-bar'; bar.className = 'upd-bar'; document.body.appendChild(bar); }
  const list = (notes || []).slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('');
  bar.innerHTML = `<div class="upd-main"><b>✦ Доступна новая версия ${esc(version || '')}</b>` +
    (list ? `<button class="upd-more" type="button">Что нового</button>` : '') +
    buttons.map((b, i) => `<button class="${i === 0 ? 'primary' : ''}" data-ub="${i}" type="button">${esc(b.label)}</button>`).join('') +
    `<button class="upd-x" type="button" title="Напомнить позже">✕</button></div>` +
    (list ? `<ul class="upd-notes" hidden>${list}</ul>` : '');
  bar.hidden = false;
  UPD.buttons = buttons; UPD.barVersion = version; UPD.barNotes = notes;
  bar.onclick = e => {
    if (e.target.closest('.upd-x')) { bar.hidden = true; return; }
    if (e.target.closest('.upd-more')) { const u = bar.querySelector('.upd-notes'); u.hidden = !u.hidden; return; }
    const b = e.target.closest('[data-ub]'); if (b) buttons[+b.dataset.ub].fn();
  };
}

/* mode: 'desktop' — программа для Windows, 'sw' — сайт, 'file' — копия с диска. */
const UPD = { mode: 'file', reg: null, offer: null, ready: null, show: null };

async function initUpdates() {
  if (window.pgDesktop) {
    const D = window.pgDesktop;
    UPD.mode = 'desktop';
    D.on('upd:available', d => toast(`Скачиваю новую версию ${d.version}…`));
    const onReady = UPD.reshow = async d => {
      UPD.ready = d;
      const info = await fetchVersionInfo(UPDATE.pages);
      showUpdateBar({
        version: d.version, notes: info && info.version === d.version ? info.notes : null,
        buttons: [{
          label: 'Обновить и перезапустить', fn: () => {
            updSaveNow();
            const bar = document.getElementById('upd-bar');
            if (bar) bar.querySelector('.upd-main').innerHTML = '<b>✦ Устанавливаю обновление…</b><span class="upd-spin"></span>';
            setTimeout(() => D.install(), 400);
          },
        }],
      });
    };
    D.on('upd:ready', onReady);
    return;
  }
  const online = location.protocol === 'https:' || localStorage.getItem('pg.swtest') === '1';
  if (online && 'serviceWorker' in navigator) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    const reg = await navigator.serviceWorker.register('sw.js').catch(e => { console.warn('SW', e); return null; });
    if (!reg) return;
    UPD.mode = 'sw'; UPD.reg = reg;
    const offer = UPD.offer = async () => {
      if (!reg.waiting || !navigator.serviceWorker.controller) return;
      const info = await fetchVersionInfo('./');
      showUpdateBar({
        version: info?.version, notes: info?.notes,
        buttons: [{ label: 'Обновить', fn: () => { updSaveNow(); reg.waiting?.postMessage('skip'); } }],
      });
    };
    offer();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed') offer(); });
    });
    const check = () => reg.update().catch(() => { });
    setInterval(check, 20 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    return;
  }
  // копия с диска: сверяемся с сайтом
  if (!UPDATE.pages || location.protocol === 'http:') return; // локальный просмотр через tools/serve.js
  UPD.show = info => {
    showUpdateBar({
      version: info.version, notes: info.notes,
      buttons: [
        { label: 'Открыть сайт', fn: () => window.open(UPDATE.pages, '_blank') },
        { label: 'Скачать программу', fn: () => window.open(UPDATE.repo + '/releases/latest', '_blank') },
      ],
    });
    document.querySelector('#upd-bar .upd-x').onclick = () => { localStorage.setItem('pg.skipVer', info.version); document.getElementById('upd-bar').hidden = true; };
  };
  const check = async () => {
    const info = await fetchVersionInfo(UPDATE.pages);
    if (!info || !verNewer(info.version, APP_VERSION)) return;
    if (localStorage.getItem('pg.skipVer') === info.version) return;
    UPD.show(info);
  };
  check(); setInterval(check, 60 * 60 * 1000);
}

/* Проверка по кнопке (на будущее, для настроек). Возвращает { state, version, notes }:
   available, downloading, latest, manual, offline, error. */
async function checkUpdatesNow() {
  if (UPD.mode === 'desktop') {
    const D = window.pgDesktop;
    if (UPD.ready) { UPD.reshow(UPD.ready); return { state: 'available', version: UPD.ready.version }; }
    let r = null;
    try { r = await D.check(); } catch { }
    if (r && r.ok) {
      const cur = r.current || APP_VERSION;
      if (r.latest && verNewer(r.latest, cur)) return { state: 'downloading', version: r.latest };
      return { state: 'latest', version: cur };
    }
    const info = await fetchVersionInfo(UPDATE.pages);
    if (!info) return { state: 'offline' };
    if (verNewer(info.version, APP_VERSION)) return { state: 'manual', version: info.version, notes: info.notes };
    return { state: 'latest', version: APP_VERSION };
  }
  if (UPD.mode === 'sw') {
    const reg = UPD.reg;
    if (!reg) return { state: 'error' };
    if (!reg.waiting) { try { await reg.update(); } catch { return { state: navigator.onLine ? 'error' : 'offline' }; } }
    const info = await fetchVersionInfo('./');
    if (reg.waiting) { UPD.offer?.(); return { state: 'available', version: info?.version, notes: info?.notes }; }
    if (info && verNewer(info.version, APP_VERSION)) return { state: 'downloading', version: info.version, notes: info.notes };
    return { state: 'latest', version: APP_VERSION };
  }
  const info = await fetchVersionInfo(UPDATE.pages);
  if (!info) return { state: 'offline' };
  if (verNewer(info.version, APP_VERSION)) { UPD.show?.(info); return { state: 'available', version: info.version, notes: info.notes }; }
  return { state: 'latest', version: APP_VERSION };
}

if (document.readyState === 'complete') initUpdates(); else addEventListener('load', () => initUpdates());
