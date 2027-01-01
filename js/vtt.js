/* Виртуальный стол: кнопка «Стол» и загрузка по требованию.
   Сам стол (js/vtt/*.js и css/vtt.css) приходит, только когда его открывают: остальным он ничего не стоит. */
'use strict';
const Vtt = {
  FILES: ['base', 'db', 'grid', 'sight', 'world', 'gl', 'stage', 'overlay', 'auras', 'ui', 'tools', 'acts', 'net', 'scenes', 'tokens', 'hero', 'chat', 'pics', 'mobs', 'find', 'rules', 'sky', 'tones', 'sound', 'turn', 'deed', 'fight', 'react', 'fxs', 'aim', 'bar', 'jukebox', 'traps', 'ground', 'vfx', 'vfxart', 'prefs', 'demo', 'hill', 'main'],
  _p: null,
  load() {
    return this._p ||= new Promise((ok, no) => {
      const q = '?v=' + APP_VERSION; let n = this.FILES.length + 2; const one = () => { if (!--n) ok(); }, bad = e => no(new Error('не загрузился файл ' + (e.target.src || e.target.href)));
      for (const c of ['fonts', 'vtt']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `css/${c}.css${q}`; l.onload = one; l.onerror = bad; document.head.appendChild(l); }
      for (const f of this.FILES) { const s = document.createElement('script'); s.src = `js/vtt/${f}.js${q}`; s.async = false; s.onload = one; s.onerror = bad; document.head.appendChild(s); }
    });
  },
  // opt: { code, url } — войти игроком, { room } — сесть за стол своей комнаты, { world } — открыть мир, { again } — вернуться туда, где были
  async open(opt = {}) {
    if (this.busy) return; this.busy = true; let el = $('#vtt'); if (!el) { el = document.createElement('div'); el.id = 'vtt'; document.body.appendChild(el); }
    const b = $('#btn-vtt'); b?.classList.add('wait');
    try { await this.load(); await VT.open(opt); } catch (e) { console.error(e); el.hidden = true; document.documentElement.classList.remove('vt-on'); toast('Стол не загрузился. Проверьте интернет и обновите страницу', { label: 'Обновить', run: () => location.reload() }); } finally { this.busy = false; b?.classList.remove('wait'); }
  },
  at() { return typeof VT !== 'undefined' && VT.on; },
  // комната передаёт столу его сообщения и свои новости (js/room.js)
  msg(o) {
    if (this.at()) return VT.net.msg(o); const d = o.d || {}; if (d.k !== 'open' || this.busy || this._s === d.s) return; this._s = d.s;
    toast(`Ведущий открыл виртуальный стол${d.name ? ' «' + d.name + '»' : ''}`, { label: 'Сесть за стол', run: () => this.open({ room: true }) });
  },
  room(o) { VT.net.room(o); }, state() { VT.net.state(); },
  // вернулись к листу: нарисовать то, что пропускали, пока стол был на экране
  closed() { App.render(); const gm = Room.st === 'on' && Room.role === 'gm'; if (typeof GM !== 'undefined') { if (GM.on && !gm && Room.st === 'off') GM.exit(); else if (GM.on) GM.draw(); else if (gm) GM.enter(); } Room.draw(); },
  init() {
    const b = document.createElement('button'); b.id = 'btn-vtt'; b.className = 'ghost'; b.title = 'Виртуальный стол: карты, фишки, свет и туман';
    b.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500z"/><path d="M9 3.500V18M15 6v14.500"/></svg><span class="bt">Стол</span>'; b.onclick = () => this.open(); $('.top').insertBefore(b, $('#btn-room') || $('#saved'));
    // ссылка-приглашение: …/HYDRA/#t=КОД
    const go = () => { const m = /^#t=([A-Za-z0-9]{4,12})(?:&u=([^&]+))?/.exec(location.hash); if (!m) return false; history.replaceState(null, '', location.pathname + location.search); this.open({ code: m[1].toUpperCase(), url: m[2] ? decodeURIComponent(m[2]) : '', link: true }); return true; };
    addEventListener('hashchange', go); if (!go() && sessionStorage.getItem('pg.vtt.on')) this.open({ again: true });
  },
};
// редактор мобов: приходит по первому щелчку вместе с бестиарием и разбором текста
window.MobEdit = (() => {
  const get = () => libNeed('css/bestiary.css', 'css/mobedit.css', 'js/bestiary.js', 'js/mobparse.js').then(() => libNeed('js/mobedit.js')).then(() => window.MobEdit), go = k => async (...a) => { try { return await (await get())[k](...a); } catch (e) { console.error(e); toast('Редактор мобов не загрузился. Проверьте интернет'); return null; } };
  return { stub: true, get, open: go('open'), import: go('import'), read: go('read') };
})();
Vtt.init();
