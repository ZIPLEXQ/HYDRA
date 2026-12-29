/* =========================================================================
   Глобальный поиск (Ctrl+K или «/»): лист персонажа + библиотека dnd.su.
   Ищет по названиям (сначала) и по тексту описаний. Enter или щелчок — перейти.
   ========================================================================= */
const GS_TABS = { spell: 'spells', attack: 'attacks', feat: 'feats', item: 'inv', journal: 'journal' };
const GS_GROUPS = [
  ['char', 'В листе персонажа'], ['lspell', 'Заклинания (библиотека)'], ['lclass', 'Классы и подклассы'], ['lfeat', 'Умения классов'],
];
let GS_IDX = null, GS_CLOSE = null;
// индекс библиотеки строится один раз
function gsLibIndex() {
  if (GS_IDX) return GS_IDX;
  const out = [];
  for (const s of LIB.spells) out.push({ g: 'lspell', name: s.name, sub: `${s.lvl ? s.lvl + ' круг' : 'заговор'} · ${s.school}${s.en ? ' · ' + s.en : ''}`, text: s.desc, sch: s.school, go: () => libSpells({ sel: s.id }) });
  for (const k of LIB.classes) {
    out.push({ g: 'lclass', name: k.name, sub: `класс${k.homebrew ? ' · Homebrew' : ''}${k.en ? ' · ' + k.en : ''}`, text: '', cls: k, go: () => libClass({ cls: k.id }) });
    for (const f of k.features) out.push({ g: 'lfeat', name: f.name, sub: `${k.name}, ${f.lvl} ур.`, text: f.desc, go: () => libClass({ cls: k.id, open: k.id + '|' + f.name, lvl: f.lvl }) });
    for (const sb of k.subclasses) {
      out.push({ g: 'lclass', name: sb.name, sub: `подкласс · ${k.name} · ${sb.src}`, text: sb.intro, cls: k, go: () => libClass({ cls: k.id, sub: sb.id }) });
      for (const f of sb.features) out.push({ g: 'lfeat', name: f.name, sub: `${sb.name} (${k.name}), ${f.lvl} ур.`, text: f.desc, go: () => libClass({ cls: k.id, sub: sb.id, open: sb.id + '|' + f.name, lvl: f.lvl }) });
    }
  }
  out.forEach(x => { x.ln = libLow(x.name); x.lt = libLow(x.text); });
  return (GS_IDX = out);
}
function gsCharIndex(c) {
  const out = [], add = (k, arr, nm, sub, txt) => (arr || []).forEach(x => out.push({ g: 'char', kind: k, id: x.id, name: nm(x) || 'Без названия', sub: sub(x), text: txt(x) || '' }));
  add('spell', c.spells, x => x.name, x => 'заклинание · ' + (x.lvl ? x.lvl + ' круг' : 'заговор'), x => x.desc);
  add('attack', c.attacks, x => x.name, x => 'атака' + (x.dice ? ' · ' + x.dice : ''), x => x.desc || x.notes);
  add('feat', c.features, x => x.name, x => 'особенность' + (x.src ? ' · ' + x.src : ''), x => x.desc);
  add('item', c.items, x => x.name, x => 'предмет' + (x.qty > 1 ? ' · ×' + x.qty : '') + ((x.tags || []).length ? ' · ' + x.tags.join(', ') : ''), x => x.desc);
  add('journal', c.journal, x => x.title, x => 'журнал' + (x.date ? ' · ' + x.date : ''), x => x.text);
  out.forEach(x => { x.ln = libLow(x.name); x.lt = libLow(x.text); });
  return out;
}
// подсветка совпадения
function gsMark(t, q) {
  const s = String(t || ''), i = libLow(s).indexOf(q);
  return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length));
}
function gsSnippet(text, q) {
  const s = String(text || '').replace(/\s+/g, ' '), i = libLow(s).indexOf(q); if (i < 0) return '';
  const a = Math.max(0, i - 50), part = (a ? '…' : '') + s.slice(a, i + q.length + 70) + '…';
  return gsMark(part, q);
}
function gsFind(q) {
  const all = [...gsCharIndex(App.cur), ...gsLibIndex()], res = {};
  for (const x of all) {
    let score = x.ln === q ? 0 : x.ln.startsWith(q) ? 1 : x.ln.includes(q) ? 2 : x.lt.includes(q) ? 3 : -1;
    if (score < 0) continue;
    (res[x.g] ||= []).push({ x, score });
  }
  for (const g in res) res[g].sort((a, b) => a.score - b.score || a.x.name.localeCompare(b.x.name, 'ru'));
  return res;
}
function gsGo(x) {
  const md = $('#modal');
  if (x.g === 'char') {
    GS_CLOSE?.();
    App.tab = GS_TABS[x.kind]; Store.save('pg.tab', App.tab);
    if (x.kind !== 'journal') OPEN.add(x.id);
    App.render();
    setTimeout(() => {
      const el = $(`[data-v="${x.id}"]`)?.closest('.row,.jr,section') || $(`[data-k^="journal.${x.id}."]`);
      if (el) { el.scrollIntoView({ block: 'center', behavior: Anim.scroll }); el.classList.add('gs-flash'); setTimeout(() => el.classList.remove('gs-flash'), 1600); }
    }, 30);
    return;
  }
  GS_CLOSE?.(); x.go();
  setTimeout(() => { const el = $('.lib-row.open') || $('.ls-row.sel'); el?.scrollIntoView({ block: 'center' }); }, 60);
}
function globalSearch() {
  if (!$('#modal').hidden) return;
  let q = '', sel = 0, flat = [];
  const LIM = { char: 12, lspell: 12, lclass: 8, lfeat: 10 };
  const results = () => {
    flat = [];
    if (q.length < 2) return `<div class="gs-empty"><p>Введите хотя бы две буквы.</p><p>Ищет по листу персонажа (заклинания, атаки, особенности, предметы, журнал) и по всей библиотеке: ${LIB.spells.length} заклинаний, ${LIB.classes.length} классов, их подклассы и умения.</p><p class="gs-keys"><kbd>↑</kbd><kbd>↓</kbd> выбрать · <kbd>Enter</kbd> открыть · <kbd>Esc</kbd> закрыть</p></div>`;
    const r = gsFind(q);
    // группы с точными совпадениями названий выше; лист персонажа при равенстве первым
    const best = g => Math.min(...r[g].map(y => y.score));
    const html = GS_GROUPS.filter(([g]) => r[g]).sort((a, b) => best(a[0]) - best(b[0])).map(([g, title]) => {
      const items = r[g], shown = items.slice(0, LIM[g]);
      return `<div class="gs-grp"><div class="gs-gh">${title}<small>${items.length}</small></div>${shown.map(({ x, score }) => {
        const i = flat.push(x) - 1;
        const icn = x.g === 'lspell' ? schoolIc(x.sch, 'gs-ic sch') : x.g === 'lclass' ? `<span class="gs-ic cls" style="--cc:${libArt(x.cls)[1]}">${libIcon(x.cls, 'gs-fi')}</span>` : `<span class="gs-ic">${ic({ spell: 'book', attack: 'sword', feat: 'star', item: 'bag', journal: 'scroll' }[x.kind] || 'star')}</span>`;
        return `<button class="gs-it${i === sel ? ' on' : ''}" data-i="${i}">${icn}<span class="gs-t"><b>${gsMark(x.name, q)}</b><small>${esc(x.sub)}</small>${score === 3 ? `<em>${gsSnippet(x.text, q)}</em>` : ''}</span></button>`;
      }).join('')}${items.length > shown.length ? `<div class="gs-more">ещё ${items.length - shown.length}, уточните запрос</div>` : ''}</div>`;
    }).join('');
    return html || '<div class="gs-empty"><p>Ничего не найдено.</p></div>';
  };
  const draw = () => `<div class="mbox gs-box">
      <div class="gs-in"><svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="gs-q" placeholder="Искать везде: заклинание, умение, предмет, класс…" autocomplete="off"><kbd>Esc</kbd></div>
      <div class="gs-res" id="gs-res">${results()}</div>
    </div>`;
  const rerender = () => { $('#gs-res').innerHTML = results(); };
  const move = d => { if (!flat.length) return; sel = (sel + d + flat.length) % flat.length; $$('.gs-it').forEach(b => b.classList.toggle('on', +b.dataset.i === sel)); $(`.gs-it[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); };
  const { close } = modal(draw, e => { const b = e.target.closest('.gs-it'); if (b) gsGo(flat[+b.dataset.i]); });
  GS_CLOSE = close;
  const inp = $('#gs-q'); inp.focus();
  inp.oninput = () => { q = libLow(inp.value).trim(); sel = 0; rerender(); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter' && flat[sel]) { e.preventDefault(); gsGo(flat[sel]); }
  };
  return close;
}
// горячие клавиши и кнопка в шапке
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if (((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'л' || e.code === 'KeyK')) || (e.key === '/' && !typing)) { e.preventDefault(); globalSearch(); }
});
(() => {
  const top = document.querySelector('header.top'), sp = top?.querySelector('.spacer'); if (!top || !sp || $('#btn-search')) return;
  const b = document.createElement('button');
  b.id = 'btn-search'; b.className = 'gs-btn'; b.title = 'Поиск по листу и библиотеке (Ctrl+K)';
  b.innerHTML = `<svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><span class="bt">Поиск</span><kbd>Ctrl K</kbd>`;
  b.onclick = () => globalSearch();
  sp.after(b);
})();
