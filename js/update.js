/* Версия приложения и уведомление об обновлениях.
   Программа для Windows (Electron): обновление скачивается из GitHub Releases в фоне,
   по кнопке «Обновить и перезапустить» ставится новая версия.
   Сайт (GitHub Pages): service worker держит копию для работы без сети, новая версия ставится по кнопке «Обновить».
   Копия, открытая с диска: сверяемся с сайтом и предлагаем открыть его или скачать архив. */
'use strict';

const APP_VERSION = '1.1.0';
const UPDATE = {
  pages: 'https://ziplexq.github.io/HYDRA/',
  repo: 'https://github.com/ZIPLEXQ/HYDRA',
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
    UPD.mac = D.platform === 'darwin';
    D.on('upd:available', d => { if (!UPD.listen) toast(`Скачиваю новую версию ${d.version}…`); });
    D.on('upd:progress', d => { UPD.percent = d.percent; UPD.listen?.({ state: 'downloading', version: UPD.want, percent: d.percent }); });
    D.on('upd:error', d => { if (UPD.listen && !UPD.ready) UPD.listen({ state: 'error', message: d.message }); });
    const onReady = UPD.reshow = async d => {
      UPD.ready = d;
      // нажали «Проверить обновления» в настройках — ставим сразу и перезапускаем
      if (UPD.listen && !UPD.mac) { desktopInstall(UPD.listen, d.version); return; }
      const info = await fetchVersionInfo(UPDATE.pages);
      const notes = info && info.version === d.version ? info.notes : null;
      // Mac: программа без подписи Apple не может обновить себя сама, новую версию скачивают со страницы
      if (D.platform === 'darwin') {
        showUpdateBar({ version: d.version, notes, buttons: [{ label: 'Скачать новую версию', fn: () => D.install() }] });
        return;
      }
      showUpdateBar({
        version: d.version, notes,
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

/* Обновление по кнопке «Проверить обновления» в настройках.
   set(s) получает состояние: checking, downloading (percent), installing, latest, manual, offline, error.
   Программа и сайт сами скачивают новую версию, ставят её и перезапускаются. */
function desktopInstall(set, version) {
  set({ state: 'installing', version });
  updSaveNow();
  setTimeout(() => window.pgDesktop.install(), 700);
}

async function runUpdate(set) {
  if (UPD.mode === 'desktop') {
    const D = window.pgDesktop;
    // Mac: без подписи Apple программа не ставит обновление сама, даём ссылку на скачивание
    if (UPD.mac) {
      set({ state: 'checking' });
      let r = null;
      try { r = await D.check(); } catch { }
      const info = await fetchVersionInfo(UPDATE.pages);
      const latest = (r && r.ok && r.latest) || (info && info.version);
      if (!latest) return set({ state: 'offline' });
      if (verNewer(latest, APP_VERSION)) return set({ state: 'manual', version: latest, notes: info && info.version === latest ? info.notes : null });
      return set({ state: 'latest', version: APP_VERSION });
    }
    if (UPD.ready) return desktopInstall(set, UPD.ready.version);
    set({ state: 'checking' });
    UPD.listen = set;
    let r = null;
    try { r = await D.check(); } catch { }
    if (UPD.ready) return; // успело скачаться во время проверки — уже ставится
    if (r && r.ok) {
      const cur = r.current || APP_VERSION;
      if (!r.latest || !verNewer(r.latest, cur)) { UPD.listen = null; return set({ state: 'latest', version: cur }); }
      UPD.want = r.latest;
      return set({ state: 'downloading', version: r.latest, percent: UPD.percent || 0 });
    }
    UPD.listen = null;
    const info = await fetchVersionInfo(UPDATE.pages);
    if (!info) return set({ state: 'offline' });
    if (verNewer(info.version, APP_VERSION)) return set({ state: 'manual', version: info.version, notes: info.notes, message: r && r.error });
    return set({ state: 'latest', version: APP_VERSION });
  }
  if (UPD.mode === 'sw') {
    const reg = UPD.reg;
    if (!reg) return set({ state: 'error' });
    set({ state: 'checking' });
    if (!reg.waiting) { try { await reg.update(); } catch { return set({ state: navigator.onLine ? 'error' : 'offline' }); } }
    const info = await fetchVersionInfo('./');
    if (!reg.waiting && reg.installing) {
      set({ state: 'downloading', version: info?.version });
      const w = reg.installing;
      await new Promise(res => {
        const t = setTimeout(res, 90000);
        w.addEventListener('statechange', () => { if (w.state === 'installed' || w.state === 'redundant') { clearTimeout(t); res(); } });
      });
    }
    if (reg.waiting && navigator.serviceWorker.controller) {
      set({ state: 'installing', version: info?.version });
      updSaveNow();
      setTimeout(() => reg.waiting?.postMessage('skip'), 500); // после смены версии страница перезагрузится сама
      return;
    }
    if (!info) return set({ state: navigator.onLine ? 'error' : 'offline' });
    return set({ state: 'latest', version: APP_VERSION });
  }
  set({ state: 'checking' });
  const info = await fetchVersionInfo(UPDATE.pages);
  if (!info) return set({ state: 'offline' });
  if (verNewer(info.version, APP_VERSION)) return set({ state: 'manual', version: info.version, notes: info.notes });
  return set({ state: 'latest', version: APP_VERSION });
}

/* ---------- окно настроек ---------- */
function openSettings() {
  const where = { desktop: UPD.mac ? 'Программа для macOS' : 'Программа для Windows', sw: 'Сайт (работает и без интернета)', file: 'Копия, открытая с диска' }[UPD.mode];
  let st = { state: 'idle' };
  const busy = () => ['checking', 'downloading', 'installing'].includes(st.state);
  const status = () => {
    const v = st.version ? ` ${esc(st.version)}` : '';
    switch (st.state) {
      case 'checking': return `<p class="st-line"><span class="st-spin"></span>Проверяю обновления…</p>`;
      case 'downloading': {
        const p = st.percent;
        return `<p class="st-line"><span class="st-spin"></span>Скачиваю версию${v}${p != null ? ` · ${p}%` : '…'}</p>` +
          (p != null ? `<div class="st-bar"><i style="width:${Math.max(2, Math.min(100, p))}%"></i></div>` : '');
      }
      case 'installing': return `<p class="st-line"><span class="st-spin"></span>Устанавливаю версию${v} и перезапускаю…</p>`;
      case 'latest': return `<p class="st-line ok">${ic('check')} У вас последняя версия${v}</p>`;
      case 'offline': return `<p class="st-line bad">Нет связи с сервером обновлений. Проверьте интернет и попробуйте ещё раз.</p>`;
      case 'error': return `<p class="st-line bad">Не получилось обновиться${st.message ? `: ${esc(st.message)}` : ''}. Попробуйте ещё раз чуть позже.</p>`;
      case 'manual': return `<p class="st-line">Вышла версия${v}.${UPD.mac ? ' Скачайте новый .dmg и перетащите HYDRA в «Программы» с заменой, персонажи сохранятся.' : UPD.mode === 'desktop' ? ' Обновить автоматически не вышло — скачайте установщик, персонажи сохранятся.' : ''}</p>` +
        (st.notes?.length ? `<ul class="st-notes">${st.notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '') +
        `<div class="st-row">${UPD.mode === 'file' ? `<button data-site="1">Открыть сайт</button>` : ''}<button class="primary" data-dl="1">${UPD.mac ? 'Скачать для Mac' : 'Скачать программу'}</button></div>`;
      default: return '';
    }
  };
  const draw = () => `<div class="mbox setbox">
    <div class="mh"><b>Настройки</b><button class="icon" data-x="1" title="Закрыть">${ic('x')}</button></div>
    <section class="st-sec">
      <h4>Оформление</h4>
      <label class="rm-sw st-sw"><span>Анимации</span><input type="checkbox" role="switch" id="st-anim"${Anim.on ? ' checked' : ''}><i></i></label>
      <p class="mnote st-hint">Если приложение подтормаживает, выключите: движение, живой фон и эффекты пропадут, а броски, хиты и всё остальное будут работать как прежде.</p>
      <div class="st-spd${Anim.on ? '' : ' off'}"><span>Бросок кубов</span><div class="seg">${[['slow', 'Обычный'], ['fast', 'Быстрый'], ['now', 'Сразу']].map(([k, n]) => `<button type="button" data-spd="${k}" class="${Anim.spd === k ? 'on' : ''}"${Anim.on ? '' : ' disabled'}>${n}</button>`).join('')}</div></div>
    </section>
    <section class="st-sec">
      <h4>Обновления</h4>
      <div class="st-ver"><span>Версия</span><b>${esc(APP_VERSION)}</b><span class="st-where">${where}</span></div>
      <p class="mnote st-hint">${UPD.mode === 'file' ? 'Новые версии выходят на сайте и в программах для Windows и macOS.' : UPD.mac ? 'Когда выходит новая версия, программа сообщит об этом и даст ссылку на скачивание.' : 'Новая версия скачивается сама, а по кнопке ставится сразу: персонаж сохранится, приложение перезапустится.'}</p>
      <div class="st-status">${status()}</div>
      <button class="primary st-check" data-check="1"${busy() ? ' disabled' : ''}>${ic('refresh')} Проверить обновления</button>
    </section>
  </div>`;
  // без анимаций результат и так виден сразу, выбор скорости приглушён
  const spdDraw = () => { $('.st-spd')?.classList.toggle('off', !Anim.on); $$('.st-spd button').forEach(b => { b.disabled = !Anim.on; b.classList.toggle('on', b.dataset.spd === Anim.spd); }); };
  const m = modal(draw, (e, { close }) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) { UPD.listen = null; close(); }
    else if (b.dataset.spd) { Anim.setSpd(b.dataset.spd); spdDraw(); }
    else if (b.dataset.site) window.open(UPDATE.pages, '_blank');
    else if (b.dataset.dl) window.open(UPDATE.repo + '/releases/latest', '_blank');
    else if (b.dataset.check && !busy()) runUpdate(set);
  }, { change: e => { if (e.target.id === 'st-anim') { Anim.set(e.target.checked); spdDraw(); } } });
  const set = s => {
    st = s;
    if (!document.querySelector('#modal .setbox')) { // окно закрыли — дальше только полоска внизу
      if (UPD.listen === set) UPD.listen = null;
      return;
    }
    m.redraw();
  };
}

if (document.readyState === 'complete') initUpdates(); else addEventListener('load', () => initUpdates());
