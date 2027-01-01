/* =========================================================================
   Библиотека (dnd.su, 5e 2014): заклинания, классы, подклассы.
   Данные: data/spells.js, data/classes.js  → window.LIB.{spells,classes}
   Окна: libSpells() — выбрать и добавить заклинания; libClass() — класс/подкласс/умения.
   Подключается кнопками data-act="lib-spells" / data-act="lib-class".
   ========================================================================= */
const LIB = window.LIB || (window.LIB = {});
LIB.spells ||= []; LIB.classes ||= [];

const LIB_TIME = { action: 'Действие', bonus: 'Бонусное', reaction: 'Реакция', minute: '1 минута', '10min': '10 минут', hour: '1 час', other: 'Другое' };
const libLow = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
// текст карточки: абзацы, списки «• », подзаголовки «### »
const libText = t => esc(t || '').split(/\n{2,}/).map(p => p.startsWith('### ') ? `<h5>${p.slice(4)}</h5>` : `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

/* ---------- заклинание из библиотеки → заклинание листа ---------- */
function libSpellToSheet(L) {
  const s = { id: uid(), libId: L.id, name: L.name, lvl: L.lvl, time: L.time, range: L.range, dur: L.dur, conc: L.conc, ritual: L.ritual, prep: true };
  const head = [L.timeRaw && L.time === 'other' ? 'Время: ' + L.timeRaw : '', L.comp ? 'Компоненты: ' + L.comp : ''].filter(Boolean).join('\n');
  s.desc = [head, L.desc, L.higher ? (L.lvl ? 'На больших уровнях. ' : 'Улучшение заговора. ') + L.higher : ''].filter(Boolean).join('\n\n');
  const a = L.auto || {};
  if (a.heal) { s.roll = a.heal; s.rollFx = 'heal'; if (a.healAddMod) s.rollAdd = 'spell'; }
  else if (a.dmg && a.dmg.length) {
    s.roll = a.dmg[0].dice;
    // заговор: число костей по уровню персонажа на момент добавления (5/11/17)
    if (a.cantripScale) { const lv = num(App.cur.level) || 1, k = 1 + (lv >= 5) + (lv >= 11) + (lv >= 17); s.roll = s.roll.replace(/^(\d+)к/, (m, n) => (+n * k) + 'к'); }
  }
  return s;
}

/* ---------- окно заклинаний: плотная сетка по кругам ---------- */
// школы: свой контурный значок и цвет
const SCHOOLS = {
  'воплощение': ['#ff7a45', '<path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19"/><circle cx="12" cy="12" r="2.5"/>'],
  'вызов': ['#f2c14e', '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18M12 7a5 5 0 0 1 0 10M12 11a1 1 0 0 1 0 2"/>'],
  'иллюзия': ['#d65db1', '<path d="M3 9c3-3 6-3 9 0 3-3 6-3 9 0-1 5-4 7-6 7-1.5 0-2.3-1-3-2-.7 1-1.5 2-3 2-2 0-5-2-6-7Z"/><circle cx="8" cy="11" r="1"/><circle cx="16" cy="11" r="1"/>'],
  'некромантия': ['#7fd17a', '<path d="M12 3c-4.4 0-7 3-7 6.5 0 2.3 1.2 3.7 2.5 4.5V17h9v-3c1.3-.8 2.5-2.2 2.5-4.5C19 6 16.4 3 12 3Z"/><circle cx="9.3" cy="10" r="1.4"/><circle cx="14.7" cy="10" r="1.4"/><path d="M10 17v3M14 17v3M12 17v3"/>'],
  'ограждение': ['#5b9def', '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z"/><path d="M12 8v8M8.5 11.5h7"/>'],
  'очарование': ['#ff6f91', '<path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20Z"/><path d="M17 3l.6 1.4L19 5l-1.4.6L17 7l-.6-1.4L15 5l1.4-.6Z"/>'],
  'преобразование': ['#47c2b0', '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>'],
  'прорицание': ['#b07cf0', '<circle cx="12" cy="10" r="6.5"/><path d="M7 19h10M9 16.5 8 19M15 16.5l1 2.5"/><path d="M9.5 8.5a3 3 0 0 1 2.5-1.5"/>'],
};
const schoolIc = (sc, cls = 'ls-sch') => { const d = SCHOOLS[sc]; return d ? `<svg class="${cls}" viewBox="0 0 24 24" style="--sc:${d[0]}" aria-hidden="true">${d[1]}</svg>` : `<span class="${cls}"></span>`; };
const compFlags = comp => { const t = String(comp || '').replace(/\(.*$/, ''); return ['В', 'С', 'М'].map(x => new RegExp('(^|[\\s,])' + x + '($|[\\s,])').test(t) ? x : '·').join(''); };

function libSpells(pre = {}) {
  const c = App.cur;
  const st = { q: '', lvl: '', cls: libLow(c.cls).split(/[\s(]/)[0] || '', sch: '', sel: '' };
  if (pre.sel) Object.assign(st, { cls: '', sel: pre.sel });
  const classes = [...new Set(LIB.spells.flatMap(s => s.classes))].sort((a, b) => a.localeCompare(b, 'ru'));
  if (st.cls && !classes.includes(st.cls)) st.cls = '';
  const have = () => new Set(c.spells.map(s => s.libId).filter(Boolean));
  const filtered = () => {
    const q = libLow(st.q).trim();
    return LIB.spells.filter(s => (st.lvl === '' || s.lvl === +st.lvl) && (!st.cls || s.classes.includes(st.cls)) && (!st.sch || s.school === st.sch) && (!q || libLow(s.name).includes(q) || libLow(s.en).includes(q)));
  };
  const row = (s, H, i) => `<button class="ls-row${H.has(s.id) ? ' have' : ''}${st.sel === s.id ? ' sel' : ''}" data-sp="${s.id}" style="--i:${i}${i < 40 ? '' : ';animation:none'}" title="${esc(s.name)}${s.en ? ' · ' + esc(s.en) : ''}">
      <span class="ls-lv">${s.lvl}</span>${schoolIc(s.school)}<span class="ls-n">${esc(s.name)}</span>
      <span class="ls-mk">${s.conc ? '<i class="k" title="Концентрация"></i>' : ''}${s.ritual ? '<i class="r" title="Ритуал"></i>' : ''}</span>
      <span class="ls-cp">${compFlags(s.comp)}</span>${H.has(s.id) ? `<span class="ls-ok">${ic('check')}</span>` : ''}
    </button>`;
  const list = () => {
    const r = filtered(), H = have(); if (!r.length) return '<p class="mnote">Ничего не найдено.</p>';
    const by = {}; r.forEach(s => (by[s.lvl] ||= []).push(s));
    let i = 0;
    return Object.keys(by).sort((a, b) => a - b).map(l => `<section class="ls-grp">
        <div class="ls-gh"><b>${+l ? l + ' круг' : 'Заговоры'}</b><i></i><small>${by[l].length}</small></div>
        <div class="ls-cols">${by[l].map(s => row(s, H, Math.min(i++, 40))).join('')}</div>
      </section>`).join('');
  };
  const detail = () => {
    const s = LIB.spells.find(x => x.id === st.sel); if (!s) return '';
    const added = have().has(s.id), sc = SCHOOLS[s.school];
    return `<div class="ls-det" style="--sc:${sc ? sc[0] : 'var(--orn)'}">
      <div class="ls-det-h">${schoolIc(s.school, 'ls-det-ic')}<div><b>${esc(s.name)}</b><small>${s.lvl ? s.lvl + ' круг' : 'Заговор'}, ${esc(s.school)}${s.ritual ? ' (ритуал)' : ''} · ${esc(s.en)}</small></div><button class="icon" data-close-det="1" title="Закрыть">${ic('x')}</button></div>
      <div class="ls-det-tags">${s.conc ? '<span class="ls-chip k">Концентрация</span>' : ''}${s.ritual ? '<span class="ls-chip r">Ритуал</span>' : ''}<span class="ls-chip">${compFlags(s.comp).replace(/·/g, '')}</span></div>
      <div class="lib-params">${[['Время', s.timeRaw], ['Дистанция', s.range], ['Компоненты', s.comp], ['Длительность', s.dur], ['Классы', s.classes.join(', ')], ['Подклассы', s.subclasses.join(', ')]].filter(x => x[1]).map(([k, v]) => `<span><i>${k}:</i> ${esc(v)}</span>`).join('')}</div>
      <div class="ls-det-body">${libText(s.desc)}${s.higher ? `<p><b>${s.lvl ? 'На больших уровнях.' : 'Улучшение заговора.'}</b> ${esc(s.higher)}</p>` : ''}
        <p class="lib-src">${esc(s.src.join(', '))}${s.url ? ` · <a href="${s.url}" target="_blank" rel="noopener">dnd.su</a>` : ''}</p></div>
      <button class="lib-apply ls-add" data-add="${s.id}">${ic(added ? 'check' : 'plus')} ${added ? 'Уже в листе, добавить ещё' : 'Добавить в лист'}</button>
    </div>`;
  };
  const legend = () => `<div class="ls-legend">
      <span><b class="ls-lv">2</b> круг</span><span><b class="ls-cp">ВСМ</b> компоненты</span><span><i class="ls-mk1 k"></i> концентрация</span><span><i class="ls-mk1 r"></i> ритуал</span>
      <span class="ls-leg-sep"></span>
      ${Object.keys(SCHOOLS).map(k => `<button class="ls-sbtn${st.sch === k ? ' on' : ''}" data-sch="${k}" title="Показать только: ${k}">${schoolIc(k)}${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}
    </div>`;
  const draw = () => `<div class="mbox lib ls-box">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> Книга заклинаний <span class="lc-orn">✦</span></b><button class="icon" data-x="1">${ic('x')}</button></div>
      <div class="lib-filters">
        <input id="lib-q" placeholder="Поиск по названию…" value="${esc(st.q)}" autocomplete="off">
        <select id="lib-lvl"><option value="">Все круги</option>${SPELL_LV.map((n, i) => `<option value="${i}"${st.lvl === String(i) ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <select id="lib-cls"><option value="">Все классы</option>${classes.map(k => `<option${st.cls === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>
      </div>
      <div id="ls-legend">${legend()}</div>
      <div class="ls-stage${st.sel ? ' det-on' : ''}" id="ls-stage">
        <div class="lib-scroll ls-scroll" id="lib-list">${list()}</div>
        <aside class="ls-side" id="ls-side">${detail()}</aside>
      </div>
      <p class="mnote">dnd.su, ${typeof Ed !== 'undefined' && Ed.cur === '2024' ? 'редакция 2024. Заклинания без новой версии взяты из редакции 2014' : 'редакция 2014'}. Нажмите на заклинание, чтобы прочитать и добавить. Урон и лечение подставляются в «Бросок», если их удалось однозначно прочитать из текста.</p>
    </div>`;
  const relist = () => { const el = $('#lib-list'); if (el) el.innerHTML = list(); };
  const reside = () => { const el = $('#ls-side'); if (el) el.innerHTML = detail(); $('#ls-stage')?.classList.toggle('det-on', !!st.sel); };
  const relegend = () => { const el = $('#ls-legend'); if (el) el.innerHTML = legend(); };
  modal(draw, (e, { close }) => {
    if (e.target.closest('[data-x]')) return close();
    if (e.target.closest('a')) return;
    const add = e.target.closest('[data-add]');
    if (add) {
      const L = LIB.spells.find(s => s.id === add.dataset.add); if (!L) return;
      c.spells.push(libSpellToSheet(L)); App.touch(); App.render(); relist(); reside(); toast('Добавлено: ' + L.name);
      return;
    }
    if (e.target.closest('[data-close-det]')) { st.sel = ''; relist(); reside(); return; }
    const sb = e.target.closest('[data-sch]');
    if (sb) { st.sch = st.sch === sb.dataset.sch ? '' : sb.dataset.sch; relegend(); relist(); return; }
    const r = e.target.closest('[data-sp]');
    if (r) { st.sel = st.sel === r.dataset.sp ? '' : r.dataset.sp; $$('.ls-row.sel').forEach(x => x.classList.remove('sel')); if (st.sel) r.classList.add('sel'); reside(); }
  }, { change: e => { if (e.target.id === 'lib-lvl') st.lvl = e.target.value; if (e.target.id === 'lib-cls') st.cls = e.target.value; relist(); } });
  $('#modal').onmouseover = $('#modal').onpointermove = $('#modal').onpointerout = null;
  const q = $('#lib-q'); q.focus(); q.oninput = () => { st.q = q.value; relist(); };
}

/* ---------- окно класса ---------- */
// служебные умения (заклинательство, увеличение характеристик, выбор подкласса…) в лист не добавляются:
// их выбор делается в своё время (заклинания из Книги, характеристики вручную)
const LIB_META = /^(подкласс .*|умение подкласса|эпический дар|сотворение заклинаний|использование заклинаний|магия договора|увеличение характеристик|дополнительные заклинания.*|универсальность .*|мистическая универсальность|умение (пути|архетипа|домена|круга|коллегии|клятвы|традиции|ордена).*|боевой архетип|воинский архетип|архетип .*|монастырская традиция|потусторонний покровитель|божественный домен|орден .*|мистический орден|эзотерический орден|академия войны|академическая дисциплина|специализация|путь .*|школа .*)$/i;
const LIB_SUBC = /(Все (пути|архетипы|домены|круги|коллегии|клятвы|традиции|покровители|ордена|специализации)[^.]{0,80}(перечислены|описаны|представлены))|Ваш выбор (даёт|дает|обеспечит|предоставляет) вам умения/i;
const libIsMeta = f => LIB_META.test(String(f.name).trim()) || LIB_SUBC.test(f.desc || '');
function libClass(pre = {}) {
  const c = App.cur;
  const find = n => LIB.classes.find(k => libLow(k.name) === libLow(n) || (k.alias || []).some(a => libLow(a) === libLow(n)));
  const cur0 = find(c.cls);
  const st = { cls: cur0 ? cur0.id : '', sub: '', lvl: num(c.level) || 1, open: '', slots: true, hd: true };
  if (cur0) { const sb = cur0.subclasses.find(s => libLow(s.name) === libLow(c.subclass)); if (sb) st.sub = sb.id; }
  if (pre.cls) { st.cls = pre.cls; st.sub = pre.sub || ''; st.open = pre.open || ''; if (pre.lvl) st.lvl = Math.max(st.lvl, pre.lvl); }
  const K =() => LIB.classes.find(k => k.id === st.cls);
  // 2024: подкласс выбирается только с его уровня (3-го), до этого выбора нет — он придёт при повышении уровня
  const subOk = () => !(typeof is24 === 'function' && is24(c)) || st.lvl >= libSubLevel(K());
  const S = () => K()?.subclasses.find(s => s.id === st.sub);
  const featsUpTo = () => {
    const k = K(); if (!k) return [];
    const out = k.features.filter(f => f.lvl <= st.lvl && !libIsMeta(f)).map(f => ({ ...f, src: 'Класс', key: k.id + '|' + f.name }));
    const sb = S(); if (sb) out.push(...sb.features.filter(f => f.lvl <= st.lvl && !libIsMeta(f)).map(f => ({ ...f, src: 'Подкласс', key: sb.id + '|' + f.name })));
    return out.sort((a, b) => a.lvl - b.lvl);
  };
  const have = () => new Set(c.features.map(f => f.libId).filter(Boolean));
  st.chosen = have();
  const body = () => {
    const k = K(); if (!k) return '<p class="mnote">Выберите класс.</p>';
    const sb = S(), H = have(), fs = featsUpTo();
    const tb = k.table && k.table.rows[st.lvl - 1];
    const allOn = fs.length && fs.every(x => st.chosen.has(x.key));
    return `
      <div class="lib-params">${[['Кость хитов', k.hitDie ? 'к' + k.hitDie : ''], ['Спасброски', k.saves], ['Доспехи', k.armor], ['Оружие', k.weapons], ['Инструменты', k.tools], ['Навыки', k.skills]].filter(x => x[1]).map(([a, v]) => `<span><i>${a}:</i> ${esc(v)}</span>`).join('')}</div>
      ${tb ? `<div class="lib-tbl">${k.table.cols.map((h, i) => tb[i] && tb[i] !== '-' && tb[i] !== '—' && i !== 0 ? `<span><i>${esc(h)}</i>${esc(tb[i])}</span>` : '').join('')}</div>` : ''}
      ${sb && sb.intro ? `<details class="lib-intro"><summary>${esc(sb.name)}: описание · ${esc(sb.src)}</summary>${libText(sb.intro)}</details>` : ''}
      ${fs.length ? `<button class="lib-all${allOn ? ' on' : ''}" data-all="1"><span class="lib-pk${allOn ? ' on' : ''}">${allOn ? ic('check') : ''}</span>${allOn ? 'Снять все' : 'Выбрать все'} <small>${fs.filter(x => st.chosen.has(x.key)).length} из ${fs.length}</small></button>` : ''}
      <div class="lib-list">${fs.map(f => {
        const o = st.open === f.key, added = H.has(f.key), on = st.chosen.has(f.key);
        return `<div class="lib-row${o ? ' open' : ''}${on ? ' picked' : ''}" data-id="${esc(f.key)}">
          <div class="lib-main" data-tog="1"><button class="lib-pk${on ? ' on' : ''}" data-pk="${esc(f.key)}" title="${on ? 'Не добавлять' : 'Добавить в «Особенности»'}">${on ? ic('check') : ''}</button><span class="lib-lv">${f.lvl}</span>
            <span class="lib-n"><b>${esc(f.name)}</b><small>${f.src}${f.optional ? ' · опциональное (TCE)' : ''}</small></span>
            ${added ? `<span class="tag">в листе</span>` : ''}</div>
          ${o ? `<div class="lib-body">${libText(f.desc)}</div>` : ''}
        </div>`;
      }).join('') || '<p class="mnote">На этом уровне умений нет.</p>'}</div>
      <p class="mnote lib-pk-note">Отметьте галочкой умения, которые нужны в листе. Служебные пункты (заклинательство, увеличение характеристик, выбор подкласса) не показываются: заклинания выбираются в Книге заклинаний, характеристики правятся вручную.</p>
      ${k.options.length ? `<details class="lib-intro"><summary>Варианты класса: ${k.options.map(o => esc(o.name)).join(', ')}</summary>${k.options.map(o => `<h5>${esc(o.name)}</h5>${libText(o.desc)}`).join('')}</details>` : ''}`;
  };
  const grid = () => {
    let n = 0;
    const sec = (t, arr) => `<div class="lc-gh"><span>${t}</span><i></i><small>${arr.length}</small></div>
      <div class="lc-grid">${arr.map(x => libClassTile(x, x.id === st.cls, false, n++)).join('')}</div>`;
    const first = K() || LIB.classes[0];
    return `<div class="mbox lib lc-box">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> Зал классов <span class="lc-orn">✦</span></b><button class="icon" data-x="1">${ic('x')}</button></div>
      <div class="lc-stage">
        <aside class="lc-prev" id="lc-prev">${libClassPreview(first)}</aside>
        <div class="lib-scroll lc-pick">${sec('Официальные', LIB.classes.filter(x => !x.homebrew && !/sidekick/.test(x.id)))}${sec('Homebrew', LIB.classes.filter(x => x.homebrew))}${sec('Напарники', LIB.classes.filter(x => /sidekick/.test(x.id)))}</div>
      </div>
    </div>`;
  };
  const subGrid = () => {
    const k = K(), cur = S() || k.subclasses[0];
    const off = k.subclasses;
    return `<div class="mbox lib lc-box" style="--cc:${libArt(k)[1]}">
      <div class="mh lc-mh"><b><span class="lc-orn">✦</span> ${esc(k.name)}: выбор подкласса <span class="lc-orn">✦</span></b><button class="icon" data-x="1">${ic('x')}</button></div>
      <div class="lc-stage">
        <aside class="lc-prev" id="lc-prev">${libSubPreview(k, cur)}</aside>
        <div class="lib-scroll lc-pick">
          <div class="lc-sub-top"><button class="lc-back" data-pick="1">‹ Все классы</button><button class="lc-skip" data-nosub="1">Без подкласса</button></div>
          ${libSubHall(k, off, st.sub)}
        </div>
      </div>
    </div>`;
  };
  const draw = () => {
    const k = K();
    if (!k || st.pick) return grid();
    if (st.subPick && k.subclasses.length) return subGrid();
    return `<div class="mbox lib">
      <div class="mh"><b>Класс из библиотеки</b><button class="icon" data-x="1">${ic('x')}</button></div>
      <div class="lib-filters lc-head">
        <button class="lc-cur" data-pick="1" title="Сменить класс">${libClassTile(k, true, true)}<span><b>${esc(k.name)}</b><small>${k.homebrew ? 'Homebrew' : 'Официальный'} · сменить</small></span></button>
        ${k.subclasses.length && !subOk() ? `<span class="lc-cur off" title="В 2024 подкласс выбирается на ${libSubLevel(k)}-м уровне, при повышении уровня"><span class="lc-tile mini" style="--cc:${libArt(k)[1]}"><span class="lc-ic">${libSubLevel(k)}</span></span><span><b>Подкласс с ${libSubLevel(k)}-го уровня</b><small>выбор при повышении уровня</small></span></span>` : ''}
        ${k.subclasses.length && subOk() ? `<button class="lc-cur" data-subpick="1" title="Сменить подкласс">${S() ? libSubTile(k, S(), true, 0, true) : `<span class="lc-tile mini" style="--cc:${libArt(k)[1]}"><span class="lc-ic">?</span></span>`}<span><b>${S() ? esc(S().name) : 'Подкласс не выбран'}</b><small>${S() ? esc(S().src) + ' · сменить' : 'выбрать'}</small></span></button>` : ''}
        <label class="lc-lvl"><span>Уровень</span><input id="lc-lvl" type="number" min="1" max="20" value="${st.lvl}"></label>
      </div>
      <div class="lib-scroll" id="lc-body">${body()}</div>
      <div class="lib-foot">
        <label class="chk"><input type="checkbox" id="lc-slots"${st.slots ? ' checked' : ''}><span>Ячейки по таблице</span></label>
        <label class="chk"><input type="checkbox" id="lc-hd"${st.hd ? ' checked' : ''}><span>Кость хитов</span></label>
        <button class="lib-apply lc-applyb" data-apply="1"${k ? '' : ' disabled'}>${ic('check')} Применить к персонажу</button>
      </div>
      <p class="mnote">«Применить» запишет класс, подкласс и уровень, добавит отмеченные умения в «Особенности» и уберёт снятые. Механику умений лист сам не считает: бонусы включаются вручную через эффекты.</p>
    </div>`;
  };
  const rebody = () => { const el = $('#lc-body'); if (el) el.innerHTML = body(); };
  modal(draw, (e, { close, redraw }) => {
    if (e.target.closest('[data-x]')) return close();
    if (e.target.closest('[data-apply]')) { libApplyClass(K(), subOk() ? S() : null, st); close(); return; }
    const tile = e.target.closest('[data-cls]');
    if (tile) { if (tile.dataset.cls !== st.cls) { st.cls = tile.dataset.cls; st.sub = ''; st.open = ''; } st.pick = false; st.subPick = !st.sub && !!K()?.subclasses.length && subOk(); redraw(); return; }
    if (e.target.closest('[data-subpick]')) { if (subOk()) st.subPick = true; redraw(); return; }
    if (e.target.closest('[data-nosub]')) { st.sub = ''; st.subPick = false; redraw(); return; }
    if (e.target.closest('[data-pick]')) { st.pick = true; redraw(); return; }
    const sbt = e.target.closest('[data-sub]');
    if (sbt) { st.sub = sbt.dataset.sub; st.subPick = false; st.open = ''; redraw(); return; }
    if (e.target.closest('[data-all]')) { const fs = featsUpTo(), on = fs.every(x => st.chosen.has(x.key)); fs.forEach(x => on ? st.chosen.delete(x.key) : st.chosen.add(x.key)); rebody(); return; }
    const pk = e.target.closest('[data-pk]');
    if (pk) { const key = pk.dataset.pk; st.chosen.has(key) ? st.chosen.delete(key) : st.chosen.add(key); rebody(); return; }
    const t = e.target.closest('[data-tog]');
    if (t) { const id = t.closest('.lib-row').dataset.id; st.open = st.open === id ? '' : id; rebody(); }
  }, {
    change: (e, { redraw }) => {
      const id = e.target.id;
      if (id === 'lc-cls') { st.cls = e.target.value; st.sub = ''; st.open = ''; redraw(); }
      else if (id === 'lc-sub') { st.sub = e.target.value; rebody(); }
      else if (id === 'lc-lvl') { const was = subOk(); st.lvl = clamp(num(e.target.value) || 1, 1, 20); if (!subOk()) st.sub = ''; was !== subOk() ? redraw() : rebody(); }
      else if (id === 'lc-slots') st.slots = e.target.checked;
      else if (id === 'lc-hd') st.hd = e.target.checked;
    },
  });
  // плитки: предпросмотр при наведении и наклон за курсором
  const md = $('#modal');
  md.addEventListener('mouseover', e => { const t = e.target.closest('[data-sub]'), pv = $('#lc-prev'), k = LIB.classes.find(x => x.id === st.cls); if (!t || !pv || !k || pv.dataset.k === t.dataset.sub) return; pv.dataset.k = t.dataset.sub; pv.innerHTML = libSubPreview(k, k.subclasses.find(x => x.id === t.dataset.sub)); });
  md.onmouseover = e => { const t = e.target.closest('[data-cls]'), pv = $('#lc-prev'); if (!t || !pv || pv.dataset.k === t.dataset.cls) return; pv.dataset.k = t.dataset.cls; pv.innerHTML = libClassPreview(LIB.classes.find(x => x.id === t.dataset.cls)); };
  md.onpointermove = e => { const t = e.target.closest('.lc-tile[data-cls],.lc-tile[data-sub]'); if (!t) return; const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; t.style.setProperty('--rx', (y - .5) * -14 + 'deg'); t.style.setProperty('--ry', (x - .5) * 14 + 'deg'); t.style.setProperty('--mx', x * 100 + '%'); t.style.setProperty('--my', y * 100 + '%'); };
  md.onpointerout = e => { const t = e.target.closest('.lc-tile[data-cls],.lc-tile[data-sub]'); if (t && !t.contains(e.relatedTarget)) { t.style.removeProperty('--rx'); t.style.removeProperty('--ry'); } };
}

// плитка класса: картинка img/classes/<slug>.png, без неё — заглушка с буквой
const libClassSlug = k => k.id.replace(/^dndsu(24)?-class-(\d+-)?/, '').replace(/_/g, '-');
// значок (силуэт из fantasy-icons), цвет и короткая роль для плитки
const CLASS_ART = {
  barbarian: ['double-axe', '#e0533d', 'Ярость и стойкость в ближнем бою'], bard: ['laurel', '#d65db1', 'Магия слова, вдохновение, навыки'],
  cleric: ['sun', '#f2c14e', 'Божественная магия и исцеление'], druid: ['tree', '#5fb85a', 'Сила природы и дикий облик'],
  fighter: ['crossed-swords', '#c9a26b', 'Мастер оружия и доспехов'], monk: ['wind', '#4fc1c9', 'Ци, скорость, бой без оружия'],
  paladin: ['kite-shield', '#f0d27a', 'Клятва, божественная кара, аура'], ranger: ['bow', '#7ea64a', 'Охотник и следопыт дикой земли'],
  rogue: ['hood', '#8c8aa3', 'Скрытая атака и ловкость рук'], sorcerer: ['vortex', '#ff7a45', 'Врождённая магия и метамагия'],
  warlock: ['eye', '#9b5de5', 'Договор с потусторонним покровителем'], wizard: ['spellbook', '#5b8def', 'Книга заклинаний и учёность'],
  artificer: ['tools', '#e09b3d', 'Магия через изобретения'], 'blood-hunter': ['skull', '#c0303a', 'Гемокрафт и проклятия крови'],
  'expert-sidekick': ['key', '#b8a27a', 'Напарник: навыки и помощь'], 'spellcaster-sidekick': ['wand', '#7f9cf5', 'Напарник: магия'],
  'warrior-sidekick': ['round-shield', '#b08b5a', 'Напарник: бой'], 'the-lingering-soul': ['ghost', '#9fd6e8', 'Неупокоенный дух'],
  mystic: ['crystals', '#b07cf0', 'Псионика и сила разума'], magus: ['lightning', '#5ad1f0', 'Клинок и заклинание в одном ударе'],
  'alternate-fighter': ['helmet', '#c78f55', 'Воин с боевыми приёмами'], shaman: ['wolf', '#6fb38a', 'Духи предков и ритуалы'],
  'alternate-monk': ['moon', '#7bc8c2', 'Иной путь боевых искусств'], alchemist: ['potion', '#63d18b', 'Зелья, эликсиры и бомбы'],
  savant: ['scroll', '#d6c08a', 'Гений, исследователь, стратег'], warlord: ['banner', '#d64a4a', 'Командир на поле боя'],
  runekeeper: ['gem', '#47c2b0', 'Магия высеченных рун'], jaeger: ['crossbow', '#a47d4f', 'Охотник на чудовищ'],
};
const libArt = k => CLASS_ART[libClassSlug(k)] || ['star', '#c9a26b', ''];
const libIcon = (k, cls) => { const fi = libArt(k)[0]; return typeof FI !== 'undefined' && FI[fi] ? `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${FI[fi]}</svg>` : `<span class="${cls}">${esc((k.name || '?')[0])}</span>`; };
const libImg = k => `<img src="img/classes/${libClassSlug(k)}.png" alt="" loading="lazy" onload="this.parentNode.classList.add('has-img')" onerror="this.remove()">`;
// индивидуальная анимация класса: слой частиц .lc-fx + класс fx-<тип>
const CLASS_FX = { 'alternate-fighter': 'fighter', 'alternate-monk': 'monk', savant: 'wizard', 'expert-sidekick': 'sparkle', 'spellcaster-sidekick': 'sparkle', 'warrior-sidekick': 'fighter' };
const libFx = k => { const sl = libClassSlug(k); return CLASS_FX[sl] || (CLASS_ART[sl] ? sl : 'sparkle'); };
// доп. силуэты для отдельных классов (появляются из темноты)
const CLASS_FX_SIL = {};
const CLASS_FX_EXTRA = { ranger: '<q class="fx-radar"><q class="fx-eye"></q></q>' };
const libFxLayer = k => '<span class="lc-fx">' + [0, 1, 2, 3, 4, 5, 6, 7].map(n => '<i style="--n:' + n + '"></i>').join('') + [0, 1, 2, 3, 4, 5].map(n => '<b style="--n:' + n + '"></b>').join('')
  + (k && typeof FI !== 'undefined' ? (CLASS_FX_SIL[libFx(k)] || []).filter(x => FI[x]).map((x, n) => '<u class="fx-sil" style="--n:' + n + '"><svg viewBox="0 0 64 64">' + FI[x] + '</svg></u>').join('') + (CLASS_FX_SIL[libFx(k)] || CLASS_FX_EXTRA[libFx(k)] ? '<s class="fx-glint"></s>' : '') + (CLASS_FX_EXTRA[libFx(k)] || '') : '') + '</span>';
// значок подкласса: по ключевым словам названия, иначе значок класса
const SUB_ICONS = [[/берсерк|ярост/, 'skull'], [/фанати|рвени/, 'sun'], [/бушующ|джаггерн/, 'helmet'], [/предк/, 'ghost'], [/чемпион/, 'trophy'], [/мистический ловкач|чароде/, 'wand'], [/мистический рыцар|колдовск/, 'sword'], [/мастер боевых искусств|мастер боя/, 'crossed-swords'], [/открытой ладон|ладон/, 'wind'], [/монах|кулак/, 'wind'], [/искупл/, 'laurel'], [/мести|мщени/, 'skull'], [/древн/, 'tree'], [/преданн/, 'kite-shield'], [/огн|пламен|пиро|пепл|солнечн.*душ/, 'fire'], [/мороз|лёд|лед|зим|холод/, 'frost'], [/бур|гром|молни|шторм/, 'lightning'], [/смерт|могил|упокоен|некро|жнец/, 'reaper'],
  [/тен|сумер|ноч|тьм|мрак/, 'moon'], [/жизн|исцел|целит/, 'sprout'], [/свет|солн|рассвет|сия/, 'sun'], [/войн|битв|боев|чемпион|мастер боя/, 'crossed-swords'], [/знани|писц|учён|учен|мудр|лор|сказ/, 'scroll'],
  [/природ|земл|лес|друид|пастух|пастыр/, 'tree'], [/лун/, 'moon'], [/звер|тотем|волк/, 'wolf'], [/дракон|драконь/, 'dragon'], [/дик.* маги|хаос|безум/, 'vortex'], [/мор|вод|океан|глубин|волн/, 'wave'],
  [/ветр|воздух|небес|неб/, 'wind'], [/кузн|ремес|оружейн|артиллер|бронник|механ|заводн/, 'anvil'], [/обман|плут|вор|ассасин|шпион|сыщик|инквизит/, 'hood'], [/клинк|меч|самур|рыцар|кавалер/, 'sword'],
  [/лук|стрел|охотн|следопыт|снайпер/, 'bow'], [/щит|защит|страж|хранит|опек|предк/, 'round-shield'], [/глаз|прорица|судьб|провид|наблюд/, 'eye'], [/иллюз|обман|фантом/, 'eye'], [/демон|исчад|ад|бездн|изверг/, 'demon'],
  [/фе[йя]|архифе|грёз|грез|очаров/, 'flower'], [/гриб|спор/, 'mushroom'], [/звёзд|звезд|астрал/, 'star'], [/кристал|псион|разум|аберрант/, 'crystals'], [/великан|гигант/, 'mountains'], [/(^|\s)яд|отрав/, 'poison'],
  [/кров/, 'skull'], [/призрак|душ|дух|эфир/, 'ghost'], [/корол|корон|благород|клятва короны|завоеван/, 'crown'], [/паук/, 'spider'], [/нежит|мертв/, 'skull'], [/алхим|зель/, 'potion'], [/бомб|взрыв/, 'fire'],
  [/рун/, 'gem'], [/школа|книг|маги|волшеб/, 'spellbook'], [/порядк|закон|правосуд/, 'banner'], [/мира|мир$|гармон/, 'laurel'], [/хрон|времен/, 'hourglass'], [/гравит/, 'vortex'], [/сол|музык|песн|коллег/, 'laurel']];
// у каждого подкласса внутри класса свой значок: сначала по смыслу названия, затем по тексту описания,
// затем свободный из общего набора; значок самого класса не повторяется
const SUB_POOL = ['star', 'gem', 'crystals', 'eye', 'moon', 'sun', 'fire', 'frost', 'lightning', 'wind', 'wave', 'earth', 'vortex', 'skull', 'ghost', 'reaper', 'demon', 'dragon', 'wolf', 'bear', 'boar', 'deer', 'bat', 'snake', 'spider',
  'tree', 'pine', 'sprout', 'flower', 'mushroom', 'crown', 'laurel', 'trophy', 'banner', 'flag', 'castle', 'tower', 'mountains', 'cave', 'anvil', 'tools', 'hourglass', 'scroll', 'spellbook', 'wand', 'staff', 'potion', 'vial', 'flask',
  'ring', 'amulet', 'key', 'sword', 'scimitar', 'axe', 'hammer', 'mace', 'spear', 'trident', 'bow', 'crossbow', 'whip', 'throwing-star', 'round-shield', 'kite-shield', 'buckler', 'helmet', 'horned-helmet', 'knight-helmet', 'hood',
  'cloak', 'robe', 'gauntlet', 'boots', 'campfire', 'tent', 'chest', 'coins', 'treasure-chest', 'letter', 'slime', 'goblin', 'orc', 'poison', 'fish', 'apple', 'wheat', 'meat', 'water', 'quiver', 'arrow', 'crossed-arrows', 'double-axe', 'crossed-swords', 'money-bag', 'bracer', 'greaves', 'belt', 'leather-armor', 'plate-armor'];
const SUB_ICON_MAP = {};
// значки подклассов, подобранные вручную по смыслу (уникальны внутри класса)
const SUB_ICON_FIXED = {"dndsu-class-87-barbarian-primal.berserker":"skull","dndsu-class-87-barbarian-primal.totem-warrior":"wolf","dndsu-class-87-barbarian-primal.battlerager":"horned-helmet","dndsu-class-87-barbarian-primal.storm-herald":"wind","dndsu-class-87-barbarian-primal.ancestral-guardian":"ghost","dndsu-class-87-barbarian-primal.zealot":"sun","dndsu-class-87-barbarian-primal.wild-magic":"vortex","dndsu-class-87-barbarian-primal.beast":"bear","dndsu-class-87-barbarian-primal.giant":"mountains","dndsu-class-87-barbarian-hb.primal.depth":"wave","dndsu-class-87-barbarian-hb.primal.two-face":"eye","dndsu-class-87-barbarian-hb.primal.jaggernaut":"plate-armor","dndsu-class-87-barbarian-hb.primal.primordial-spirit":"deer","dndsu-class-87-barbarian-hb.primal.hex":"tree","dndsu-class-87-barbarian-hb.primal.ancestrals":"amulet","dndsu-class-87-barbarian-hb.primal.extrimal-explorer":"boots","dndsu-class-87-barbarian-hb.primal.doomseeker":"double-axe","dndsu-class-87-barbarian-hb.Earthbreaker":"earth","dndsu-class-87-barbarian-hb.Lightning-Vessel":"lightning","dndsu-class-88-bard-college.valor":"round-shield","dndsu-class-88-bard-college.lore":"scroll","dndsu-class-88-bard-college.swords":"sword","dndsu-class-88-bard-college.glamour":"flower","dndsu-class-88-bard-college.whispers":"hood","dndsu-class-88-bard-college.eloquence":"letter","dndsu-class-88-bard-college.creation":"star","dndsu-class-88-bard-college.spirits":"ghost","dndsu-class-88-bard-ua.college.satire":"goblin","dndsu-class-88-bard-ua.college.lorehold":"hourglass","dndsu-class-88-bard-ua.college.silverquill":"wand","dndsu-class-88-bard-hb.college.maestro":"trophy","dndsu-class-88-bard-hb.college.plakalshikov":"water","dndsu-class-88-bard-hb.college.keys":"key","dndsu-class-88-bard-hb.college.ancients":"tree","dndsu-class-88-bard-hb.college.tragedy":"eye","dndsu-class-88-bard-hb.college.adventurers":"boots","dndsu-class-88-bard-hb.college.requiem":"reaper","dndsu-class-88-bard-hb.college.fury":"fire","dndsu-class-88-bard-mhh.college.greenleaf":"sprout","dndsu-class-88-bard-mhh.college.entropy":"vortex","dndsu-class-88-bard-hb.college.Apocalypse":"demon","dndsu-class-88-bard-hb.college.road":"flag","dndsu-class-89-cleric-domain.tempest":"lightning","dndsu-class-89-cleric-domain.war":"crossed-swords","dndsu-class-89-cleric-domain.life":"sprout","dndsu-class-89-cleric-domain.knowledge":"scroll","dndsu-class-89-cleric-domain.trickery":"hood","dndsu-class-89-cleric-domain.nature":"tree","dndsu-class-89-cleric-domain.light":"sun","dndsu-class-89-cleric-domain.death":"skull","dndsu-class-89-cleric-domain.arcana":"wand","dndsu-class-89-cleric-domain.forge":"anvil","dndsu-class-89-cleric-domain.grave":"reaper","dndsu-class-89-cleric-domain.peace":"laurel","dndsu-class-89-cleric-domain.order":"banner","dndsu-class-89-cleric-domain.twilight":"star","dndsu-class-89-cleric-ps.oketra":"round-shield","dndsu-class-89-cleric-ps.ronas":"gauntlet","dndsu-class-89-cleric-ps.bontu":"crown","dndsu-class-89-cleric-ps.hazoret":"fire","dndsu-class-89-cleric-ua.domain.city":"castle","dndsu-class-89-cleric-ua.domain.warden":"kite-shield","dndsu-class-89-cleric-ua.domain.fate":"hourglass","dndsu-class-89-cleric-hb.domain.razum":"crystals","dndsu-class-89-cleric-hb.domain.verhovnih-vladik":"horned-helmet","dndsu-class-89-cleric-hb.domain.blood":"vial","dndsu-class-89-cleric-hb.domain.moon":"moon","dndsu-class-89-cleric-hb.domain.inquisition":"whip","dndsu-class-89-cleric-hb.domain.aspiration":"arrow","dndsu-class-89-cleric-hb.domain.elemental":"earth","dndsu-class-89-cleric-hb.domain.extermination":"double-axe","dndsu-class-89-cleric-mhh.domain.apocalypse":"demon","dndsu-class-89-cleric-mhh.domain.hunger":"meat","dndsu-class-89-cleric-mhh.domain.mountain":"mountains","dndsu-class-89-cleric-mhh.domain.dragon":"dragon","dndsu-class-89-cleric-mhh.domain.cat":"amulet","dndsu-class-89-cleric-mhh.domain.labyrinth":"key","dndsu-class-89-cleric-mhh.domain.moon":"wolf","dndsu-class-89-cleric-mhh.domain.clockwork":"tools","dndsu-class-89-cleric-mhh.domain.ocean":"wave","dndsu-class-89-cleric-mhh.domain.hunting":"bow","dndsu-class-89-cleric-mhh.domain.beer":"flask","dndsu-class-89-cleric-mhh.domain.prophecy":"eye","dndsu-class-89-cleric-mhh.domain.void":"vortex","dndsu-class-89-cleric-mhh.domain.travel":"boots","dndsu-class-89-cleric-mhh.domain.speed":"wind","dndsu-class-89-cleric-mhh.domain.justice":"hammer","dndsu-class-89-cleric-mhh.domain.darkness":"bat","dndsu-class-89-cleric-hb.domain.Guardian":"tower","dndsu-class-89-cleric-hb.domain.night":"cloak","dndsu-class-89-cleric-hb.domain.community":"campfire","dndsu-class-90-druid-circle.land":"earth","dndsu-class-90-druid-circle.moon":"moon","dndsu-class-90-druid-circle.shepherd":"deer","dndsu-class-90-druid-circle.dreams":"flower","dndsu-class-90-druid-circle.wildfire":"fire","dndsu-class-90-druid-circle.stars":"star","dndsu-class-90-druid-circle.spores":"mushroom","dndsu-class-90-druid-ua.circle.primal":"boar","dndsu-class-90-druid-ua.circle.twilights":"reaper","dndsu-class-90-druid-ua.circle.prismary":"wave","dndsu-class-90-druid-ua.circle.witherbloom":"potion","dndsu-class-90-druid-hb.circle.warforged":"anvil","dndsu-class-90-druid-hb.circle.arbitrator":"laurel","dndsu-class-90-druid-hb.circle.fertility":"wheat","dndsu-class-90-druid-hb.circle.infected":"poison","dndsu-class-90-druid-mhh.circle.stones":"crystals","dndsu-class-90-druid-hb.circle.Symbiosis":"sprout","dndsu-class-91-fighter-archetype.battlemaster":"crossed-swords","dndsu-class-91-fighter-archetype.eldritch-knigh":"wand","dndsu-class-91-fighter-archetype.champion":"trophy","dndsu-class-91-fighter-archetype.banneret":"banner","dndsu-class-91-fighter-archetype.cavalier":"spear","dndsu-class-91-fighter-archetype.arcane-archer":"bow","dndsu-class-91-fighter-archetype.samurai":"sword","dndsu-class-91-fighter-archetype.echo-knight":"hourglass","dndsu-class-91-fighter-archetype.psi-warrior":"crystals","dndsu-class-91-fighter-archetype.rune-knight":"gem","dndsu-class-91-fighter-ua.martial-archetype.skirmisher":"throwing-star","dndsu-class-91-fighter-ua.martial-archetype.scout":"boots","dndsu-class-91-fighter-hb.martial-archetype.renegate":"hood","dndsu-class-91-fighter-hb.martial-archetype.gunslinger":"crossbow","dndsu-class-91-fighter-hb.martial-archetype.bone-knight":"skull","dndsu-class-91-fighter-hb.martial-archetype.vigilante":"mace","dndsu-class-91-fighter-hb.martial-archtype.war-master":"knight-helmet","dndsu-class-91-fighter-hb.martial-archtype.viet-mastery":"trident","dndsu-class-91-fighter-mhh.martial-archetype.edjet":"goblin","dndsu-class-91-fighter-mhh.martial-archetype.clanking-mercenary":"plate-armor","dndsu-class-91-fighter-mhh.martial-archetype.ghost-knight":"ghost","dndsu-class-91-fighter-mhh.martial-archetype.griffon-knight":"flag","dndsu-class-91-fighter-mhh.martial-archetype.sword-dancer":"scimitar","dndsu-class-91-fighter-mhh.martial-archetype.shieldbearer":"kite-shield","dndsu-class-91-fighter-hb.martial-archetype.Blood-Archer":"arrow","dndsu-class-91-fighter-hb.martial-archetype.Living-Nightmare":"demon","dndsu-class-91-fighter-hb.martial-archetype.Scofflaw":"axe","dndsu-class-93-monk-tradition.open-hand":"gauntlet","dndsu-class-93-monk-tradition.shadow":"hood","dndsu-class-93-monk-tradition.four-elements":"vortex","dndsu-class-93-monk-tradition.long-death":"skull","dndsu-class-93-monk-tradition.kensei":"staff","dndsu-class-93-monk-tradition.drunken-master":"flask","dndsu-class-93-monk-tradition.sun-soul":"sun","dndsu-class-93-monk-tradition.astral-body":"star","dndsu-class-93-monk-tradition.mercy":"potion","dndsu-class-93-monk-tradition.ascending-dragon":"dragon","dndsu-class-93-monk-ua.monastic-tradition.serenity":"water","dndsu-class-93-monk-hb.monastic-tradition.living-weapon":"sword","dndsu-class-93-monk-hb.monastic-tradition.silver-fist":"bracer","dndsu-class-93-monk-hb.monastic-tradition.cobalt-soul":"gem","dndsu-class-93-monk-hb.monastic-tradition.spikes":"throwing-star","dndsu-class-93-monk-hb.monastic-tradition.lead-crown":"crown","dndsu-class-93-monk-hb.monastic-tradition.pride":"laurel","dndsu-class-93-monk-hb.monastic-tradition.Fire-Dancer":"fire","dndsu-class-94-paladin-oath.devotion":"kite-shield","dndsu-class-94-paladin-oath.ancients":"tree","dndsu-class-94-paladin-oath.vengeance":"crossed-swords","dndsu-class-94-paladin-oath.oathbreaker":"demon","dndsu-class-94-paladin-oath.crown":"crown","dndsu-class-94-paladin-oath.redemption":"laurel","dndsu-class-94-paladin-oath.conquest":"gauntlet","dndsu-class-94-paladin-oath.glory":"trophy","dndsu-class-94-paladin-oath.watchers":"eye","dndsu-class-94-paladin-ua.oath.treachery":"hood","dndsu-class-94-paladin-hb.oath.participle":"amulet","dndsu-class-94-paladin-hb.oath.open-sea":"wave","dndsu-class-94-paladin-hb.oath.veneration":"sun","dndsu-class-94-paladin-hb.oath.pestilence":"poison","dndsu-class-94-paladin-hb.oath.eagerness":"fire","dndsu-class-94-paladin-mhh.oath.radiance":"star","dndsu-class-94-paladin-mhh.oath.thunder":"lightning","dndsu-class-94-paladin-hb.oath.Eldritch-Hunt":"bow","dndsu-class-97-ranger-archetype.hunter":"bow","dndsu-class-97-ranger-archetype.beast-master":"wolf","dndsu-class-97-ranger-archetype.horizon-walker":"vortex","dndsu-class-97-ranger-archetype.gloom-stalker":"hood","dndsu-class-97-ranger-archetype.monster-slayer":"spear","dndsu-class-97-ranger-archetype.fey-wanderer":"flower","dndsu-class-97-ranger-archetype.swarmkeeper":"spider","dndsu-class-97-ranger-archetype.drakewarden":"dragon","dndsu-class-97-ranger-ua.archetype.primal-guardian":"tree","dndsu-class-97-ranger-hb.archetype.field-marshal":"banner","dndsu-class-97-ranger-hb.archetype.plant-master":"sprout","dndsu-class-97-ranger-hb.archetype.dragon-slayer-conclave":"axe","dndsu-class-97-ranger-ua.archetype.green-reaper":"reaper","dndsu-class-97-ranger-ua.archetype.vermin-lord":"snake","dndsu-class-97-ranger-mhh.archetype.vampire-slayer":"bat","dndsu-class-97-ranger-mhh.archetype.zobecker-scout":"boots","dndsu-class-97-ranger-hb.archetype.Lunar-Warden":"moon","dndsu-class-97-ranger-hb.archetype.Torturer-Conclave":"whip","dndsu-class-99-rogue-archetype.thief":"money-bag","dndsu-class-99-rogue-archetype.assasin":"poison","dndsu-class-99-rogue-archetype.arcane-trickster":"wand","dndsu-class-99-rogue-archetype.swashbuckler":"sword","dndsu-class-99-rogue-archetype.mastermind":"scroll","dndsu-class-99-rogue-archetype.scout":"boots","dndsu-class-99-rogue-archetype.inquisitive":"eye","dndsu-class-99-rogue-archetype.phantom":"ghost","dndsu-class-99-rogue-archetype.soulknife":"crystals","dndsu-class-99-rogue-hb.archetype.wild-card":"vortex","dndsu-class-99-rogue-hb.archetype.divine-messenger":"sun","dndsu-class-99-rogue-hb.archetype.dark-petitioner":"demon","dndsu-class-99-rogue-ua.archetype.high-road-rider":"cloak","dndsu-class-99-rogue-ua.archetype.harbringer-of-misfortune":"skull","dndsu-class-99-rogue-mhh.archetype.duelist":"scimitar","dndsu-class-99-rogue-mhh.archetype.fixer":"coins","dndsu-class-99-rogue-mhh.archetype.whisper":"hood","dndsu-class-99-rogue-hb.archetype.Blade-of-radiance":"star","dndsu-class-99-rogue-hb.archetype.Shadow":"moon","dndsu-class-101-sorcerer-origin.draconic":"dragon","dndsu-class-101-sorcerer-origin.wild-magic":"vortex","dndsu-class-101-sorcerer-origin.divine-soul":"sun","dndsu-class-101-sorcerer-origin.shadow":"wolf","dndsu-class-101-sorcerer-origin.storm":"lightning","dndsu-class-101-sorcerer-origin.aberrant-mind":"eye","dndsu-class-101-sorcerer-origin.clockwork-soul":"tools","dndsu-class-101-sorcerer-origin.lunar-sorcery":"moon","dndsu-class-101-sorcerer-piromant":"campfire","dndsu-class-101-sorcerer-mag_prizmari":"wand","dndsu-class-101-sorcerer-mag_kvandriksa":"crystals","dndsu-class-101-sorcerer-dusha_velikana":"mountains","dndsu-class-101-sorcerer-dusha_feniksa":"fire","dndsu-class-101-sorcerer-magiya_kamnya":"earth","dndsu-class-101-sorcerer-magiya_morya":"wave","dndsu-class-101-sorcerer-ditya_run":"gem","dndsu-class-101-sorcerer-iskra_praroditelya":"star","dndsu-class-101-sorcerer-zeljonaya_krov":"sprout","dndsu-class-101-sorcerer-otmechennyj_porchej":"poison","dndsu-class-101-sorcerer-polubog":"crown","dndsu-class-101-sorcerer-presleduyemiy":"ghost","dndsu-class-101-sorcerer-proklyatiy_rod":"skull","dndsu-class-101-sorcerer-mhh.bloodline.mazeborn":"key","dndsu-class-101-sorcerer-mhh.bloodline.shadow":"hood","dndsu-class-101-sorcerer-hb.bloodline.Scion-of-Madness":"slime","dndsu-class-104-warlock-patron.archfey":"flower","dndsu-class-104-warlock-patron.fiend":"demon","dndsu-class-104-warlock-patron.great-old-one":"eye","dndsu-class-104-warlock-patron.undying":"skull","dndsu-class-104-warlock-patron.hexblade":"sword","dndsu-class-104-warlock-patron.celestial":"sun","dndsu-class-104-warlock-patron.fathomless":"wave","dndsu-class-104-warlock-patron.genie":"ring","dndsu-class-104-warlock-patron.undead":"reaper","dndsu-class-104-warlock-ua.patron.seeker":"star","dndsu-class-104-warlock-ua.patron.raven-queen":"bat","dndsu-class-104-warlock-ua.patron.lorehold":"hourglass","dndsu-class-104-warlock-ua.patron.silverquill":"letter","dndsu-class-104-warlock-ua.patron.witherbloom":"potion","dndsu-class-104-warlock-ua.patron.ghost-machine":"tools","dndsu-class-104-warlock-hb.patron.all-knowing":"spellbook","dndsu-class-104-warlock-hb.patron.great-equalizer":"amulet","dndsu-class-104-warlock-hb.patron.primordial-vampire":"vial","dndsu-class-104-warlock-hb.patron.parasite":"snake","dndsu-class-104-warlock-mhh.patron.great-machine":"anvil","dndsu-class-104-warlock-mhh.patron.genie-lord":"crown","dndsu-class-104-warlock-mhh.patron.light-eater":"moon","dndsu-class-104-warlock-hb.patron.Void":"vortex","dndsu-class-105-wizard-tradition.evocation":"fire","dndsu-class-105-wizard-tradition.conjuration":"wand","dndsu-class-105-wizard-tradition.illusion":"eye","dndsu-class-105-wizard-tradition.necromancy":"skull","dndsu-class-105-wizard-tradition.abjuration":"round-shield","dndsu-class-105-wizard-tradition.enchantment":"flower","dndsu-class-105-wizard-tradition.transmutation":"potion","dndsu-class-105-wizard-tradition.divination":"crystals","dndsu-class-105-wizard-tradition.war-magic":"crossed-swords","dndsu-class-105-wizard-tradition.chronurgy":"hourglass","dndsu-class-105-wizard-tradition.graviturgy":"vortex","dndsu-class-105-wizard-tradition.scribes":"scroll","dndsu-class-105-wizard-tradition.bladesinging":"sword","dndsu-class-105-wizard-ua.tradition.artificer":"anvil","dndsu-class-105-wizard-ua.tradition.inventor":"tools","dndsu-class-105-wizard-ua.tradition.quandrix":"gem","dndsu-class-105-wizard-ua.tradition.lorehold":"treasure-chest","dndsu-class-105-wizard-ua.tradition.prismary":"wave","dndsu-class-105-wizard-ua.tradition.silverquill":"letter","dndsu-class-105-wizard-ua.tradition.onomancy":"key","dndsu-class-105-wizard-ua.tradition.knowledge-master":"spellbook","dndsu-class-105-wizard-ua.tradition.psionic":"star","dndsu-class-105-wizard-ua.tradition.rune-crafter":"hammer","dndsu-class-105-wizard-ua.tradition.teurg":"sun","dndsu-class-105-wizard-ua.tradition.technomancy":"lightning","dndsu-class-105-wizard-hb.tradition.school-of-ancients":"amulet","dndsu-class-105-wizard-hb.tradition.bloodmagic":"vial","dndsu-class-105-wizard-hb.tradition.academy-philosopher":"laurel","dndsu-class-105-wizard-hb.tradition.plague-doctor":"poison","dndsu-class-105-wizard-hb.tradition.school-of-sangromancy":"bat","dndsu-class-105-wizard-mhh.tradition.angelic-scribe":"robe","dndsu-class-105-wizard-mhh.tradition.doom-croaker":"demon","dndsu-class-105-wizard-mhh.tradition.elven-magic":"tree","dndsu-class-105-wizard-mhh.tradition.geomancy":"earth","dndsu-class-105-wizard-mhh.tradition.dragon-masks":"dragon","dndsu-class-105-wizard-mhh.tradition.elementalist":"wind","dndsu-class-105-wizard-mhh.tradition.necrophagy":"meat","dndsu-class-105-wizard-mhh.tradition.ring-warden":"ring","dndsu-class-105-wizard-mhh.tradition.clockwork":"chest","dndsu-class-105-wizard-mhh.tradition.illumination":"moon","dndsu-class-105-wizard-mhh.tradition.entropy":"slime","dndsu-class-105-wizard-hb.tradition.Osteomancer":"reaper","dndsu-class-137-artificer-specialist.alchemist":"potion","dndsu-class-137-artificer-specialist.artillerist":"crossbow","dndsu-class-137-artificer-specialist.battlesmith":"hammer","dndsu-class-137-artificer-specialist.armorer":"plate-armor","dndsu-class-137-artificer-hb.specialists.forge-master":"anvil","dndsu-class-137-artificer-hb.specialists.dissident":"hood","dndsu-class-137-artificer-hb.specialists.creation-master":"tools","dndsu-class-137-artificer-hb.specialists.conduit":"vortex","dndsu-class-195-blood_hunter-orden_prizrachnyh_ubijts":"ghost","dndsu-class-195-blood_hunter-orden_oskvernjonnyh_dush":"demon","dndsu-class-195-blood_hunter-orden_mutantov":"vial","dndsu-class-202-the_lingering_soul-zov_poltergejsta":"vortex","dndsu-class-202-the_lingering_soul-zov_prizraka":"ghost","dndsu-class-202-the_lingering_soul-zov_duhovnogo_zaschitnika":"round-shield","dndsu-class-208-mystic-orden_avatara":"sun","dndsu-class-208-mystic-orden_bessmertnyh":"laurel","dndsu-class-208-mystic-orden_vu_dzen":"eye","dndsu-class-208-mystic-orden_duhovnogo_lezviya":"sword","dndsu-class-208-mystic-orden_probuzhdjonnyh":"crystals","dndsu-class-208-mystic-orden_strannikov":"boots","dndsu-class-277-magus-orden_demiurgov":"wand","dndsu-class-277-magus-orden_misticheskih_luchnikov":"bow","dndsu-class-277-magus-orden_tantsorov_klinka":"scimitar","dndsu-class-277-magus-orden_zatmeniya":"moon","dndsu-class-277-magus-orden_cheshui":"dragon","dndsu-class-277-magus-orden_strazhej":"round-shield","dndsu-class-277-magus-orden_charobortsev":"gauntlet","dndsu-class-382-alternate_fighter-6":"gauntlet","dndsu-class-382-alternate_fighter-martial-archetype.champion":"knight-helmet","dndsu-class-382-alternate_fighter-8":"wolf","dndsu-class-382-alternate_fighter-martial-archetype.captain":"banner","dndsu-class-382-alternate_fighter-10":"wand","dndsu-class-382-alternate_fighter-12":"kite-shield","dndsu-class-382-alternate_fighter-13":"bow","dndsu-class-382-alternate_fighter-martial-archetype.master-at-arms":"crossed-swords","dndsu-class-382-alternate_fighter-16":"crystals","dndsu-class-382-alternate_fighter-martial-archetype.arcane-knight":"sword","dndsu-class-382-alternate_fighter-20":"scroll","dndsu-class-382-alternate_fighter-21":"hood","dndsu-class-382-alternate_fighter-22":"anvil","dndsu-class-382-alternate_fighter-archetype.Ronin":"scimitar","dndsu-class-382-alternate_fighter-25":"gem","dndsu-class-382-alternate_fighter-27":"chest","dndsu-class-382-alternate_fighter-archetype.knight-Errant":"horned-helmet","dndsu-class-382-alternate_fighter-martial-archtype.marksman":"crossbow","dndsu-class-382-alternate_fighter-31":"moon","dndsu-class-382-alternate_fighter-32":"round-shield","dndsu-class-389-shaman-spirituality.curse-binder":"skull","dndsu-class-389-shaman-spirituality.spirit-warrior":"ghost","dndsu-class-389-shaman-spirituality.witch-doctor":"sprout","dndsu-class-389-shaman-spirituality.wild-heart":"wolf","dndsu-class-391-alternate_monk-tradition.wu-jen":"eye","dndsu-class-391-alternate_monk-tradition.reaper":"throwing-star","dndsu-class-391-alternate_monk-tradition.drunken-fist":"flask","dndsu-class-391-alternate_monk-tradition.open-hand":"gauntlet","dndsu-class-391-alternate_monk-tradition.radiance":"sun","dndsu-class-391-alternate_monk-tradition.shadow-arts":"hood","dndsu-class-391-alternate_monk-tradition.wuxia":"sword","dndsu-class-395-alchemist-amorist":"flower","dndsu-class-395-alchemist-apotekarij":"potion","dndsu-class-395-alchemist-bezumnyj_bombometatel":"fire","dndsu-class-395-alchemist-dinamo_inzhener":"lightning","dndsu-class-395-alchemist-issledovatel":"scroll","dndsu-class-395-alchemist-ksenohimik":"crystals","dndsu-class-395-alchemist-master_yadov":"poison","dndsu-class-395-alchemist-miksolog":"flask","dndsu-class-395-alchemist-mutagenetik":"vial","dndsu-class-395-alchemist-razvodchik_slizi":"slime","dndsu-class-395-alchemist-strelok":"crossbow","dndsu-class-401-savant-discipline.archaeologist":"treasure-chest","dndsu-class-401-savant-discipline.physician":"potion","dndsu-class-401-savant-discipline.naturalist":"sprout","dndsu-class-401-savant-discipline.investigator":"eye","dndsu-class-401-savant-discipline.tactician":"banner","dndsu-class-401-savant-discipline.culinarian":"meat","dndsu-class-401-savant-discipline.orator":"letter","dndsu-class-401-savant-discipline.philosopher":"laurel","dndsu-class-401-savant-discipline.rune-scribe":"gem","dndsu-class-401-savant-11":"tower","dndsu-class-403-warlord-academy.schemes":"hood","dndsu-class-403-warlord-academy.chivalry":"spear","dndsu-class-403-warlord-academy.claws":"wolf","dndsu-class-403-warlord-academy.navigators":"wave","dndsu-class-403-warlord-academy.counsel":"scroll","dndsu-class-403-warlord-academy.gallantry":"round-shield","dndsu-class-403-warlord-academy.zeal":"sun","dndsu-class-403-warlord-academy.order":"banner","dndsu-class-403-warlord-academy.ferocity":"axe","dndsu-class-403-warlord-academy.liberty":"flag","dndsu-class-403-warlord-academy.dread":"skull","dndsu-class-403-warlord-academy.tactics":"crossed-swords","dndsu-class-419-runekeeper-dialect.dethek":"anvil","dndsu-class-419-runekeeper-dialect.jotun":"mountains","dndsu-class-419-runekeeper-dialect.iokharic":"star","dndsu-class-419-runekeeper-dialect.fiendish":"demon","dndsu-class-419-runekeeper-dialect.supernal":"sun","dndsu-class-419-runekeeper-dialect.ghukliak":"goblin","dndsu-class-472-jaeger-JAEGER.Absolute":"sun","dndsu-class-472-jaeger-JAEGER.Heretic":"skull","dndsu-class-472-jaeger-JAEGER.Marauder":"axe","dndsu-class-472-jaeger-JAEGER.Salvation":"kite-shield","dndsu-class-472-jaeger-JAEGER.Sanguine":"vial"};
function libSubIconName(k, sb) {
  if (SUB_ICON_FIXED[sb.id] && typeof FI !== "undefined" && FI[SUB_ICON_FIXED[sb.id]]) return SUB_ICON_FIXED[sb.id];
  if (!SUB_ICON_MAP[k.id]) {
    const has = x => typeof FI !== 'undefined' && FI[x];
    const used = new Set([libArt(k)[0]]), map = {};
    const order = [...k.subclasses].sort((a, b) => (a.group === 'Официальные' ? 0 : 1) - (b.group === 'Официальные' ? 0 : 1));
    for (const s of order) {
      const byName = SUB_ICONS.filter(([re]) => re.test(libLow(s.name))).map(x => x[1]);
      const byText = SUB_ICONS.filter(([re]) => re.test(libLow((s.intro || '').slice(0, 400)))).map(x => x[1]);
      const fi = [...byName, ...byText, ...SUB_POOL].find(x => has(x) && !used.has(x)) || libArt(k)[0];
      used.add(fi); map[s.id] = fi;
    }
    SUB_ICON_MAP[k.id] = map;
  }
  return SUB_ICON_MAP[k.id][sb.id] || libArt(k)[0];
}
const libSubIcon = (k, sb) => { const fi = libSubIconName(k, sb);
  return typeof FI !== 'undefined' && FI[fi] ? `<svg class="lc-sic" viewBox="0 0 64 64" aria-hidden="true">${FI[fi]}</svg>` : libIcon(k, 'lc-sic'); };
// зал подклассов по разделам (официальные, UA, сторонние, homebrew; в 2024 — ещё разделы «2014 · …»).
// attr(sb) — атрибуты плитки вместо data-sub (окно повышения уровня передаёт свои)
function libSubHall(k, subs, cur, attr) {
  let n = 0; const G0 = ['Официальные', 'Homebrew-класс', 'Unearthed Arcana', 'Сторонние книги', 'Homebrew'], G = [...G0, ...G0.map(g => '2014 · ' + g)];
  const title = { '2014 · Официальные': 'Из 2014 (совместимость: умения до 3-го уровня — на 3-м)', 'Homebrew-класс': 'Подклассы', 'Unearthed Arcana': 'Unearthed Arcana (пробные материалы)', 'Сторонние книги': 'Сторонние книги', Homebrew: 'Homebrew (фанатские)' };
  return G.map(g => { const arr = subs.filter(x => (x.group || 'Официальные') === g); if (!arr.length) return '';
    return `<div class="lc-gh${g === 'Официальные' || g === 'Homebrew-класс' ? '' : ' unoff'}"><span>${title[g] || g}</span><i></i><small>${arr.length}</small></div>
    <div class="lc-grid">${arr.map(sb => { const t = libSubTile(k, sb, sb.id === cur, n++); return attr ? t.replace(`data-sub="${sb.id}"`, attr(sb)) : t; }).join('')}</div>`; }).join('');
}
// уровень, на котором класс берёт подкласс: самый частый первый уровень умений подклассов (2014: жрец 1, друид 2, воин 3; 2024: у всех 3)
function libSubLevel(k) {
  const fl = {}; (k?.subclasses || []).forEach(s => { const v = Math.min(...s.features.map(f => f.lvl)); if (isFinite(v)) fl[v] = (fl[v] || 0) + 1; });
  return +Object.entries(fl).sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
}
function libSubTile(k, sb, on, i = 0, mini) {
  const col = libArt(k)[1], img = `<img src="img/subclasses/${sb.id.replace(/^dndsu-class-/, '')}.png" alt="" loading="lazy" onload="this.parentNode.classList.add('has-img')" onerror="this.remove()">`;
  if (mini) return `<span class="lc-tile mini" style="--cc:${col}">${libSubIcon(k, sb).replace('lc-sic', 'lc-ic')}${img}</span>`;
  return `<button class="lc-tile lc-subt${on ? ' on' : ''}" data-sub="${sb.id}" style="--cc:${col};--i:${i}" title="${esc(sb.name)} · ${esc(sb.src)}">
    <span class="lc-glow"></span>${libSubIcon(k, sb).replace('lc-sic', 'lc-ic')}${img}
    <span class="lc-name">${esc(sb.name)}</span><span class="lc-hd lc-src">${esc(libSrcShort(sb.src))}</span></button>`;
}
const libSrcShort = s => ({ "Player's Handbook": 'PHB', "Xanathar’s Guide to Everything": 'XGE', "Tasha’‎s Cauldron of Everything": 'TCE', "Sword Coast Adventurer’s Guide": 'SCAG', "Dungeon Master’s Guide": 'DMG', "Dungeon Master Guide": 'DMG' })[s] || (s.length > 14 ? s.split(/\s+/).map(w => w[0]).join('').replace(/[^A-Za-zА-Яа-я]/g, '').slice(0, 5).toUpperCase() : s);
function libSubPreview(k, sb) {
  if (!sb) return '';
  const col = libArt(k)[1];
  const intro = String(sb.intro || '').replace(/\s+/g, ' ').slice(0, 260);
  return `<div class="lc-pv" style="--cc:${col}">
    <div class="lc-pv-art"><span class="lc-glow"></span>${libSubIcon(k, sb).replace('lc-sic', 'lc-ic')}</div>
    <b class="lc-pv-n">${esc(sb.name)}</b><small class="lc-pv-en">${esc(k.name)} · ${esc(sb.src)}</small>${sb.group && !/^(Официальные|Homebrew-класс)$/.test(sb.group) ? `<span class="lc-pv-grp">${esc(sb.group)}</span>` : ""}
    ${intro ? `<p class="lc-pv-desc">${esc(intro)}${sb.intro.length > 260 ? '…' : ''}</p>` : ''}
    <dl>${sb.features.slice(0, 7).map(f => `<dt>${f.lvl} ур.</dt><dd>${esc(f.name)}</dd>`).join('')}</dl>
    <span class="lc-pv-hint">Нажмите на плитку, чтобы выбрать</span>
  </div>`;
}
function libSubTiles(k, cur, still) {
  if (!k.subclasses.length) return '';
  const col = libArt(k)[1];
  return `<div class="lc-subs${still ? " still" : ""}" style="--cc:${col}"><div class="lc-subs-h">Подкласс<small>${cur ? 'нажмите ещё раз, чтобы снять' : 'выберите один'}</small></div>
    <div class="lc-sgrid">${k.subclasses.map((sb, i) => `<button class="lc-stile${sb.id === cur ? ' on' : ''}" data-sub="${sb.id}" style="--i:${i}" title="${esc(sb.name)} · ${esc(sb.src)}">
      <span class="lc-glow"></span>${libSubIcon(k, sb)}<img src="img/subclasses/${sb.id.replace(/^dndsu-class-/, '')}.png" alt="" loading="lazy" onload="this.parentNode.classList.add('has-img')" onerror="this.remove()">
      <b>${esc(sb.name)}</b><small>${esc(sb.src)}</small></button>`).join('')}</div></div>`;
}
function libClassTile(k, on, mini, i = 0) {
  const col = libArt(k)[1];
  if (mini) return `<span class="lc-tile mini" style="--cc:${col}">${libIcon(k, 'lc-ic')}${libImg(k)}</span>`;
  return `<button class="lc-tile fx-${libFx(k)}${on ? ' on' : ''}" data-cls="${k.id}" style="--cc:${col};--i:${i}" title="${esc(k.name)}${k.en ? ' · ' + esc(k.en) : ''}">
    <span class="lc-glow"></span>${libFxLayer(k)}${libIcon(k, 'lc-ic')}${libImg(k)}
    <span class="lc-name">${esc(k.name)}</span>${k.hitDie ? `<span class="lc-hd">к${k.hitDie}</span>` : ''}
  </button>`;
}
function libClassPreview(k) {
  if (!k) return '';
  const [, col, role] = libArt(k), short = t => esc(String(t || '').replace(/\s*\(.*?\)/g, '').slice(0, 90));
  return `<div class="lc-pv" style="--cc:${col}">
    <div class="lc-pv-art fx-${libFx(k)}"><span class="lc-glow"></span>${libFxLayer(k)}${libIcon(k, 'lc-ic')}${libImg(k)}</div>
    <b class="lc-pv-n">${esc(k.name)}</b><small class="lc-pv-en">${esc(k.en || '')}${k.homebrew ? ' · Homebrew' : ''}</small>
    ${role ? `<p class="lc-pv-role">${role}</p>` : ''}
    <dl>${[['Кость хитов', k.hitDie ? 'к' + k.hitDie : ''], ['Спасброски', short(k.saves)], ['Доспехи', short(k.armor)], ['Подклассов', k.subclasses.length || '']].filter(x => x[1]).map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join('')}</dl>
    <span class="lc-pv-hint">Нажмите на плитку, чтобы выбрать</span>
  </div>`;
}

function libApplyClass(k, sb, st) {
  if (!k) return;
  const c = App.cur;
  App.snap('Класс из библиотеки применён');
  c.cls = k.name; c.subclass = sb ? sb.name : c.subclass; c.level = st.lvl;
  if (st.hd && k.hitDie) c.hd.die = k.hitDie;
  if (st.slots) {
    const row = k.slots && k.slots[st.lvl - 1];
    if (row) c.slots.forEach((s, i) => { s.max = row[i] || 0; s.used = Math.min(s.used || 0, s.max); });
    const pk = k.pactSlots && k.pactSlots[st.lvl - 1];
    if (pk && pk.n) c.slots.forEach((s, i) => { s.max = i + 1 === pk.lvl ? pk.n : 0; s.used = Math.min(s.used || 0, s.max); });
  }
  // умения из библиотеки: st.chosen — выбранные ключи. Без st.chosen (вызов извне, например повышение уровня)
  // умения не трогаем, только обновляем счётчики уже добавленных.
  let n = 0, del = 0;
  const row = k.table && k.table.rows[st.lvl - 1];
  // счётчик использований: только если в таблице класса есть столбец с тем же названием (Ярость, Очки ци…)
  const uses = name => {
    if (!row) return '';
    const w = libLow(name).split(/\s+/)[0]; if (w.length < 3) return '';
    const i = k.table.cols.findIndex((h, j) => j > 2 && libLow(h).startsWith(w));
    const v = i >= 0 ? row[i] : ''; return /^\d+$/.test(v) ? +v : '';
  };
  const reset = d => /коротк\S* или (продолжительн|долг)\S* отдых|короткий отдых|короткого отдыха/i.test(d) ? 'short' : /(продолжительн|долг)\S* отдых/i.test(d) ? 'long' : 'none';
  const all = [...k.features.map(f => [f, 'Класс', k.id + '|' + f.name]), ...(sb ? sb.features.map(f => [f, 'Подкласс', sb.id + '|' + f.name]) : [])];
  if (st.chosen) {
    // убрать библиотечные умения, которые сняли, и умения другого класса/подкласса
    const before = c.features.length;
    const cur = new Set(all.map(x => x[2]));
    c.features = c.features.filter(x => !x.libId || (st.chosen.has(x.libId) && cur.has(x.libId)));
    del = before - c.features.length;
    const H = new Set(c.features.map(x => x.libId).filter(Boolean));
    for (const [f, src, key] of all) {
      if (!st.chosen.has(key) || H.has(key)) continue;
      const max = uses(f.name);
      c.features.push({ id: uid(), libId: key, name: f.name, src, type: 'passive', max, used: 0, reset: max ? reset(f.desc) : 'long', desc: `${f.lvl}-й уровень.

${f.desc}` }); n++;
    }
  }
  for (const [f, , key] of all) { const ex = c.features.find(x => x.libId === key), max = uses(f.name); if (ex && max) ex.max = max; }
  App._undo.msg = `${k.name}${sb ? ' · ' + sb.name : ''}, ${st.lvl} ур.` + (st.chosen ? `: умений добавлено ${n}${del ? ', убрано ' + del : ''}` : '');
  App.touch(); App.render();
}

/* ---------- мягкий фон шапки персонажа под класс ---------- */
function libHeroFx() {
  const hero = document.querySelector('#sheet .hero'); if (!hero || !App.cur) return;
  const n = libLow(App.cur.cls).trim();
  const k = n && (LIB.classes.find(x => libLow(x.name) === n) || LIB.classes.find(x => n.startsWith(libLow(x.name))));
  let L = hero.querySelector(':scope > .hero-fx');
  if (!k) { L?.remove(); return; }
  const fx = libFx(k), col = libArt(k)[1];
  if (L && L.dataset.fx === fx) return;
  L?.remove();
  L = document.createElement('div');
  L.className = 'hero-fx fx-' + fx; L.dataset.fx = fx; L.style.setProperty('--cc', col); L.setAttribute('aria-hidden', 'true');
  L.innerHTML = libFxLayer(k);
  hero.prepend(L);
}
(() => {
  const sh = document.getElementById('sheet'); if (!sh) return;
  let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(libHeroFx, 0); }).observe(sh, { childList: true, subtree: true });
  document.addEventListener('input', e => { if (e.target.dataset?.k === 'cls') { clearTimeout(t); t = setTimeout(libHeroFx, 250); } });
})();

Object.assign(ACTS, {
  'lib-spells'() { libSpells(); return 'keep'; },
  'lib-class'() { libClass(); return 'keep'; },
});
