/* =========================================================================
   Разделы библиотеки: бестиарий, магические предметы, черты. Открываются из листа, поиска и со стола.
   Заклинания, классы, виды и черты уже в памяти; мобы и магические предметы грузятся по первому щелчку,
   поэтому лист персонажа их не ждёт и не качает.
   Черта из справочника записывается в «Особенности» целиком: текст, прибавка к характеристике, постоянные числа (ftPut в js/edition.js).
   ========================================================================= */
const libNeed = (() => {
  const P = {}, one = src => P[src] ||= new Promise((ok, no) => {
    const css = src.endsWith('.css'), el = document.createElement(css ? 'link' : 'script'), url = src + '?v=' + APP_VERSION;
    if (css) { el.rel = 'stylesheet'; el.href = url; } else el.src = url;
    el.onload = () => ok(); el.onerror = () => { el.remove(); delete P[src]; no(new Error('не загрузился файл ' + src)); }; document.head.append(el);
  });
  return (...f) => Promise.all(f.map(one));
})();
// заглушки: первый load() или open() подставляет на их место настоящий модуль
window.libMon = (() => {
  const get = () => libNeed('css/bestiary.css', 'js/bestiary.js');
  return { stub: true, load: () => get().then(() => window.libMon.load()), open: pre => get().then(() => window.libMon.open(pre)).catch(e => { console.error(e); toast('Бестиарий не загрузился. Проверьте интернет и попробуйте ещё раз'); }) };
})();

window.libMagic = (() => {
  const get = () => libNeed('css/bestiary.css', 'css/magic.css', 'js/bestiary.js').then(() => libNeed('js/magic.js'));
  return { stub: true, load: () => get().then(() => window.libMagic.load()), open: pre => get().then(() => window.libMagic.open(pre)).catch(e => { console.error(e); toast('Магические предметы не загрузились. Проверьте интернет и попробуйте ещё раз'); }) };
})();

/* ---------- черты ---------- */
const FEAT_CAT = {
  origin: ['Происхождение', '#e8c25a', '<path d="M12 21V11M12 11C12 6.500 8.500 4 4 4c0 4.500 3 7 8 7ZM12 14c0-3.500 2.800-6 8-6 0 4-3 6-8 6Z"/><path d="M7 21h10"/>', 1],
  general: ['Универсальные', '#8fb3ef', '<path d="m12 3 2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9Z"/>', 4],
  fighting_style: ['Боевой стиль', '#e88a8f', '<path d="M4 4l9.500 9.500M4 4v3l8 8M4 4h3l8 8M20 4l-6.500 6.500M20 4v3l-4 4M20 4h-3l-4 4M6 16l2 2M18 16l-2 2M5 19l2-2M19 19l-2-2"/>', 0],
  epic_boon: ['Эпический дар', '#c99cf5', '<path d="M4 18h16M5 15 3.500 7l5 3.500L12 5l3.500 5.500 5-3.500L19 15Z"/>', 19],
  dark_gift: ['Тёмный дар', '#7fc9a0', '<path d="M20 14.500A8 8 0 1 1 9.500 4 6.500 6.500 0 0 0 20 14.500Z"/><path d="M15 5.500h.01M18 8.500h.01"/>', 0],
  dragonmark: ['Драконья метка', '#4fd1c0', '<path d="M12 3c-3 3-3 6 0 9s3 6 0 9"/><path d="M12 7.500C9 5.500 6 6.500 4.500 9M12 16.500c3 2 6 1 7.500-1.500M12 12c3-2 6-2 8 0M12 12c-3 2-6 2-8 0"/>', 0],
};
const featIc = (k, cls = 'ls-sch') => { const d = FEAT_CAT[k]; return d ? `<svg class="${cls}" viewBox="0 0 24 24" style="--sc:${d[1]}" aria-hidden="true">${d[2]}</svg>` : ''; };
const featReq = f => String(f.req || '').replace(/^Требования:\s*/, '');
// абзац вида «Название.\nтекст» получает жирное начало, строки таблиц собираются в одну
const featText = t => libText(String(t || '').replace(/\n\| ?/g, ' | ')).replace(/<p>([^<]{2,70}\.)<br>/g, '<p><b>$1</b> ');
const FEATS = { q: '', cat: '', book: '', fit: false, sel: '' };   // окно открывается там, где его закрыли

function libFeats(pre = {}) {
  const c = App.cur, st = Object.assign(FEATS, pre), all = L24().feats, lvl = () => Math.max(1, num(c.level) || 1);
  if (!Object.keys(pre).length) st.q = '';
  let P = {}; const pk = f => P.id === f.id ? P : (P = { id: f.id, ...ftStart(c, f) });   // выбор внутри открытой черты
  const has = f => c.features.some(x => x.libId === f.id || libLow(x.name).replace(/^черта:\s*/, '') === libLow(f.name));
  const found = () => { const q = libLow(st.q).trim(); return all.filter(f => (!st.cat || f.cat === st.cat) && (!st.book || f.group === st.book) && (!st.fit || (f.lvl || 0) <= lvl()) && (!q || libLow(f.name).includes(q) || libLow(f.en).includes(q))); };
  const row = (f, i) => `<button class="ls-row${has(f) ? ' have' : ''}${st.sel === f.id ? ' sel' : ''}" data-ft="${f.id}" style="${i < 40 ? '--i:' + i : 'animation:none'}" title="${esc(f.name)} · ${esc(f.en)}"><span class="ls-lv" title="С какого уровня">${f.lvl || 1}</span>${featIc(f.cat)}<span class="ls-n">${esc(f.name)}</span>${has(f) ? `<span class="ls-ok">${ic('check')}</span>` : ''}</button>`;
  const list = () => {
    const r = found(); let i = 0; if (!r.length) return '<p class="mnote">Ничего не нашлось. Проверьте название или снимите фильтры.</p>';
    return Object.keys(FEAT_CAT).filter(k => r.some(f => f.cat === k)).map(k => { const a = r.filter(f => f.cat === k); return `<section class="ls-grp"><div class="ls-gh"><b>${FEAT_CAT[k][0]}</b><i></i><small>${a.length}</small></div><div class="ls-cols">${a.map(f => row(f, i++)).join('')}</div></section>`; }).join('');
  };
  const detail = () => {
    const f = all.find(x => x.id === st.sel); if (!f) return ''; const on = has(f), early = (f.lvl || 0) > lvl(), req = featReq(f), miss = ftMiss(c, f, pk(f)), chips = ftChips(c, f, pk(f), v => `data-ftp="${v}"`), auto = (f.perm || []).map(fxPermText).join(', ');
    return `<div class="ls-det" style="--sc:${FEAT_CAT[f.cat]?.[1] || 'var(--orn)'}">
      <div class="ls-det-h">${featIc(f.cat, 'ls-det-ic')}<div><b>${esc(f.name)}</b><small>${esc(FEAT_CAT[f.cat]?.[0] || 'Черта')} · ${esc(f.en)}</small></div><button class="icon" data-close-det="1" title="Закрыть">${ic('x')}</button></div>
      ${req ? `<div class="lib-params"><span><i>Нужно:</i> ${esc(req)}</span></div>` : ''}
      ${early ? `<p class="bk-warn">Черта с ${f.lvl}-го уровня, у персонажа сейчас ${lvl()}-й.</p>` : ''}
      <div class="ls-det-body">${featText(f.desc)}<p class="lib-src">${esc(f.src)}, редакция 2024 · <a href="${f.url}" target="_blank" rel="noopener">next.dnd.su</a></p></div>
      ${chips || auto ? `<div class="ft-pick">${chips}${auto ? `<p>В лист само попадёт: ${esc(auto)}</p>` : ''}</div>` : ''}
      <button class="lib-apply ls-add" data-ft-add="${f.id}"${miss.length ? ' disabled' : ''}>${miss.length ? `Выберите ${miss.join(' и ')}` : `${ic(on ? 'check' : 'plus')} ${on ? 'Уже в особенностях, записать ещё раз' : 'Записать в особенности'}`}</button></div>`;
  };
  const legend = () => Object.keys(FEAT_CAT).map(k => `<button class="ls-sbtn${st.cat === k ? ' on' : ''}" data-ft-cat="${k}">${featIc(k)}${FEAT_CAT[k][0]}</button>`).join('');
  const draw = () => `<div class="mbox lib ls-box">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> Черты <span class="lc-orn">✦</span></b><button class="icon" data-x="1" title="Закрыть">${ic('x')}</button></div>
      <div class="lib-filters"><input id="ft-q" placeholder="Поиск по названию…" value="${esc(st.q)}" autocomplete="off" aria-label="Поиск черты">
        <select id="ft-book" aria-label="Книги"><option value="">Все книги</option>${['Официальные', 'Сторонние книги'].map(g => `<option${st.book === g ? ' selected' : ''}>${g}</option>`).join('')}</select>
        <button class="bk-fit${st.fit ? ' on' : ''}" data-ft-fit="1" title="Скрыть черты, до которых персонаж ещё не дорос">${ic('check')}Доступные на ${lvl()}-м уровне</button></div>
      <div class="ls-legend" id="ft-legend">${legend()}</div>
      <div class="ls-stage${st.sel ? ' det-on' : ''}" id="ft-stage"><div class="lib-scroll ls-scroll" id="ft-list">${list()}</div><aside class="ls-side" id="ft-side">${detail()}</aside></div>
      <p class="mnote">Черты редакции 2024. Записанная черта попадает в «Особенности» вместе с текстом, а прибавка к характеристике, хиты, скорость и сопротивления сразу меняют лист.</p>
    </div>`;
  const relist = () => { const e = $('#ft-list'); if (e) { e.classList.add('still'); e.innerHTML = list(); } }, reside = () => { const e = $('#ft-side'); if (e) e.innerHTML = detail(); $('#ft-stage')?.classList.toggle('det-on', !!st.sel); };
  modal(draw, (e, { close }) => {
    const t = e.target; if (t.closest('[data-x]')) return close(); if (t.closest('a')) return;
    const pb = t.closest('[data-ftp]'); if (pb) { const f = all.find(x => x.id === st.sel), y = $('.ls-det-body')?.scrollTop || 0; ftPick(f, pk(f), pb.dataset.ftp); reside(); $('.ls-det-body').scrollTop = y; return; }
    const add = t.closest('[data-ft-add]');
    if (add) {
      const f = all.find(x => x.id === add.dataset.ftAdd); if (!f) return; const twice = c.features.some(x => x.libId === f.id);
      const id = uid(), got = ftPut(c, f, pk(f), { id, libId: twice ? f.id + '|' + uid() : f.id, lvl: f.cat === 'origin' ? 1 : lvl(), pre: featReq(f) ? 'Требования: ' + featReq(f) : '' }); P = {};
      App.touch(); App.render(); relist(); reside(); toast(`Записано в особенности: ${f.name}${got ? '. ' + got : ''}`, { label: 'Убрать', run() { ftOff(c, c.features.find(x => x.id === id)); c.features = c.features.filter(x => x.id !== id); App.touch(); App.render(); if ($('#ft-list')) { relist(); reside(); } } }); return;
    }
    if (t.closest('[data-close-det]')) { st.sel = ''; relist(); reside(); return; }
    if (t.closest('[data-ft-fit]')) { st.fit = !st.fit; t.closest('[data-ft-fit]').classList.toggle('on', st.fit); return relist(); }
    const k = t.closest('[data-ft-cat]'); if (k) { st.cat = st.cat === k.dataset.ftCat ? '' : k.dataset.ftCat; $('#ft-legend').innerHTML = legend(); return relist(); }
    const r = t.closest('[data-ft]'); if (r) { st.sel = st.sel === r.dataset.ft ? '' : r.dataset.ft; $$('.ls-row.sel').forEach(x => x.classList.remove('sel')); if (st.sel) r.classList.add('sel'); reside(); }
  }, { change: e => { if (e.target.id === 'ft-book') { st.book = e.target.value; relist(); } } });
  const q = $('#ft-q'); q.focus(); q.oninput = () => { st.q = q.value; relist(); };
  if (st.sel) $('.ls-row.sel')?.scrollIntoView({ block: 'center' });
}

/* ---------- окна библиотеки для кнопок листа ---------- */
Object.assign(ACTS, {
  'lib-feats'() { libFeats({}); return 'keep'; },
  'lib-mobs'() { libMon.open(); return 'keep'; },
  'lib-magic'() { libMagic.open(); return 'keep'; },
});
