/* Лист персонажа: разметка и обработка действий.
   Привязка полей:
     data-k="путь"   — обычное поле (ab.str, hp.temp, items.<id>.name …); data-t="n" число, "b" флажок
     data-ov="ключ"  — поле с формулой: пустое показывает авто-значение, вписанное число его заменяет
     data-ovs        — то же для текста (урон атаки)
     data-fmt="sign" — показывать со знаком (+3)
     data-act="…"    — кнопка-действие, см. ACTS */
'use strict';

const EDIT = new Set();             // строки, где имя сейчас редактируется
const OPEN = new Set();             // раскрытые строки (атаки, способности, заклинания, предметы)
let TAGF = '';                      // фильтр инвентаря по тегу

/* ---------- мелкие куски разметки ---------- */
const ovIn = (k, cls = '', fmt = 'sign') => `<input class="ov ${cls}" data-ov="${k}" data-fmt="${fmt}" inputmode="numeric" autocomplete="off">`;
const fld = (path, val, cls = '', ph = '', t = '') => `<input class="${cls}" data-k="${path}" ${t ? `data-t="${t}"` : ''} value="${esc(val ?? '')}" placeholder="${esc(ph)}" autocomplete="off" ${t === 'n' ? 'inputmode="numeric"' : ''}>`;
const area = (path, val, ph = '', cls = '') => `<textarea class="${cls}" data-k="${path}" placeholder="${esc(ph)}" rows="2">${esc(val ?? '')}</textarea>`;
const pips = (n, on, act, extra = '', cls = '') => Array.from({ length: n }, (_, i) => `<button class="pip ${cls}${i < on ? ' on' : ''}" data-act="${act}" data-n="${i + 1}" ${extra}></button>`).join('');
const sel = (path, val, opts) => `<select data-k="${path}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const H = (t, extra = '') => `<div class="ph"><span class="ph-t">${t}</span>${extra}</div>`;
const abOpts = [['', '—'], ...ABILS.map(a => [a.k, a.s])];

// класс персонажа из библиотеки: цвет рамки фото и значок
const ptClass = c => {
  if (typeof LIB === 'undefined' || !LIB.classes || typeof libArt !== 'function') return null;
  const n = libLow(c.cls).trim(); if (!n) return null;
  const k = LIB.classes.find(x => libLow(x.name) === n) || LIB.classes.find(x => n.startsWith(libLow(x.name)));
  return k ? { k, col: libArt(k)[1] } : null;
};
// две стрелки вверх, бегут снизу вверх
const LVL_UP_IC = '<span class="lu-ic" aria-hidden="true"><svg class="a1" viewBox="0 0 24 24"><path d="M6 19l6-6 6 6"/></svg><svg class="a2" viewBox="0 0 24 24"><path d="M6 11l6-6 6 6"/></svg></span>';

/* ================= разметка ================= */
function sheetHtml(c) {
  App.R = calc(c);
  return `${heroHtml(c)}${stripHtml(c)}
  <div class="sheet">
    <aside class="left">${abilsHtml(c)}</aside>
    <section class="panel mainp">${tabsHtml(c)}</section>
  </div>`;
}

function heroHtml(c) {
  return `<section class="panel hero">
    <div class="portrait${c.portrait ? ' has' : ''}${ptClass(c) ? ' cls' : ''}"${ptClass(c) ? ` style="--pc:${ptClass(c).col}" title="${esc(ptClass(c).k.name)}"` : ''}>
      ${ptClass(c) ? `<span class="pt-ci">${typeof libIcon === 'function' ? libIcon(ptClass(c).k, 'pt-cico') : ''}</span>` : ''}
      ${c.portrait ? `<div class="pt-frame pt-move" title="Тяните — сдвинуть фото, колесо — приблизить, двойной щелчок — сбросить"><div class="pt-in"><img class="pt-img" src="${c.portrait}" alt="" draggable="false" onload="ptApply()"></div></div>
      <div class="pt-tools"><button class="icon" data-act="portrait" title="Заменить фото">${ic('camera')}</button><button class="icon" data-act="portrait-del" title="Убрать фото">${ic('x')}</button></div>`
      : `<button class="pt-frame" data-act="portrait" title="Загрузить фото персонажа"><span class="pt-empty">${ic('camera')}<small>Фото</small></span></button>`}
      <label class="lvl" title="Уровень">${fld('level', c.level, 'lvl-in', '1', 'n')}</label>
    </div>
    <div class="who">
      <div class="name-row"><input class="name" data-k="name" value="${esc(c.name)}" placeholder="Имя персонажа" autocomplete="off">${ic('edit', 'i name-pen')}</div>
      <div class="ids">
        <label><span>Класс</span>${fld('cls', c.cls, '', '—')}</label>
        <label><span>Подкласс</span>${fld('subclass', c.subclass, '', '—')}</label>
        <label class="ed-lbl"><span>${is24(c) ? 'Вид' : 'Раса'}</span>${fld('race', c.race, '', '—')}<button class="icon ed-pick" data-act="ed-origin" data-v="sp" title="Вид из библиотеки 2024: особенности и скорость">${ic('book')}</button></label>
        <label class="ed-lbl"><span>Предыстория</span>${fld('background', c.background, '', '—')}${is24(c) ? '<button class="icon ed-pick" data-act="ed-origin" data-v="bg" title="Предыстория 2024: прибавки к характеристикам, черта, навыки">' + ic('book') + '</button>' : ''}</label>
        <label><span>Мировоззрение</span><button class="al-btn${c.alignment ? '' : ' empty'}" data-act="align">${esc(c.alignment || 'Выбрать')}</button></label>
        <button class="lib-book" data-act="lib-class" title="Класс и подкласс из библиотеки dnd.su"${ptClass(c) ? ` style="--bc:${ptClass(c).col}"` : ''}><span class="bk" aria-hidden="true"><i class="bk-back"></i><i class="bk-pages"></i><i class="bk-glow"></i><i class="bk-pg p1"></i><i class="bk-pg p2"></i><i class="bk-pg p3"></i><i class="bk-cover"><b class="bk-band"></b>${ptClass(c) && typeof libIcon === 'function' ? libIcon(ptClass(c).k, 'bk-emb') : '<svg class="bk-emb" viewBox="0 0 24 24"><path d="M12 4l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.3l5-.7z"/></svg>'}<b class="bk-band b2"></b></i><i class="bk-spark s1"></i><i class="bk-spark s2"></i><i class="bk-spark s3"></i></span><small>Библиотека</small></button>
      </div>
      <div class="xp">
        <div class="xp-box" title="Опыт"><span class="lbl">Опыт</span><input class="xp-in" data-k="xp" data-t="n" value="${esc(c.xp)}" inputmode="numeric"><button class="xp-add" data-act="xp-calc" title="Прибавить или отнять опыт">${ic('plus')}</button></div>
        <div class="xpb">
          <div class="xpb-top"><span class="xpb-l" data-out="xpl"></span><span class="xpb-m" data-out="xpm"></span><span class="xpb-r" data-out="xpr"></span></div>
          <div class="bar xp-bar"><i data-bar="xp"></i></div>
        </div>
        <button class="lvlup" data-act="lvlup" title="Повысить уровень">${LVL_UP_IC}<span>LVL UP</span></button>
      </div>
    </div>
    <div class="vitals">
      <div class="acsh" title="${esc(FORMULA.ac)}">
        <span class="lbl">КД</span>${ovIn('ac', 'big', 'num')}${ic('shield', 'i ac-i')}<b class="fxt" data-fxt="ac"></b>
      </div>
      <div class="hpb">
        <div class="hp-top"><span class="lbl">${ic('heart')} Хиты</span>
          <div class="hp-ctl"><button class="dmg" data-act="dmg">${ic('minus')}Урон</button><input id="hp-amt" value="1" inputmode="numeric"><button class="heal" data-act="heal">${ic('plus')}Лечение</button></div>
        </div>
        <div class="hp-nums">
          <label class="hp-cur">${fld('hp.cur', c.hp.cur ?? '', 'big', '', 'n')}<span>текущие</span></label>
          <em>/</em>
          <label class="hp-max" title="${esc(FORMULA.hpmax)}">${ovIn('hpmax', 'big', 'num')}<span>максимум <b class="fxt" data-fxt="hpmax"></b></span></label>
          <div class="hp-down" aria-live="polite"><svg class="hd-sk" viewBox="0 0 48 48"><path class="sk-b" d="M24 4C13.5 4 6.5 11.5 6.5 21c0 6 2.8 10.2 7 12.6V38c0 1.6 1.2 2.8 2.8 2.8h2.4v-4.3h3v4.3h4.6v-4.3h3v4.3h2.4c1.6 0 2.8-1.2 2.8-2.8v-4.4c4.2-2.4 7-6.6 7-12.6C41.5 11.5 34.5 4 24 4z"/><ellipse class="sk-e" cx="17.2" cy="22" rx="4.3" ry="4.8"/><ellipse class="sk-e" cx="30.8" cy="22" rx="4.3" ry="4.8"/><path class="sk-n" d="M24 27.5l-2.6 4.6h5.2z"/></svg>
            <div class="hd-tx"><b data-out="downst">Без сознания</b><small data-out="downds"></small></div>
            <button class="hd-roll" data-act="death-roll" title="Бросить спасбросок от смерти: 10+ успех, 1 — два провала, 20 — 1 хит">${ic('d20')}Спасбросок</button></div>
          <label class="hp-tmp">${fld('hp.temp', c.hp.temp || '', 'big', '0', 'n')}<span>временные</span></label>
        </div>
        <div class="bar hp-bar" title="Колесо — ±1 хит, тяните или щёлкните — выставить хиты"><s data-bar="hpghost"></s><i data-bar="hp"></i><b data-bar="tmp"></b></div>
      </div>
      <div class="mini">
        <div class="mini-h"><span class="lbl">Кости хитов</span>${sel('hd.die', c.hd.die, DIES.map(d => [d, 'к' + d]))}</div>
        <div class="hd-row"><b data-out="hdleft"></b><em>/</em>${ovIn('hdtotal', 'sm', 'num')}</div>
        <div class="pips" data-pips="hd"></div>
      </div>
      <div class="mini ds-box">
        <div class="mini-h"><span class="lbl">${ic('skull')} Спасброски от смерти</span></div>
        <div class="ds"><span>Успехи</span><div class="pips">${pips(3, c.death.s, 'ds', '', 'ok')}</div></div>
        <div class="ds"><span>Провалы</span><div class="pips">${pips(3, c.death.f, 'df', '', 'bad')}</div></div>
      </div>
    </div>
  </section>`;
}

// что сейчас действует (видно с любой вкладки): концентрация и временные эффекты с остатком ходов
function liveFxHtml(c) {
  const k = c.conc, es = (c.effects || []).filter(e => !(k && e.conc && e.name === k.name));
  if (!k && !es.length) return '';
  return `<span class="live-fx"><span class="lbl">Активно</span>
    ${k ? `<span class="lf conc" title="Концентрация. Урон — спасбросок Телосложения">${CONC_IC}<b>${esc(k.name)}</b><em>${concLeft(k)}</em></span>` : ''}
    ${es.map(e => { const dn = (e.mods || []).some(m => /^[-−]/.test(String(m.v).trim())); return `<span class="lf${dn ? ' dn' : ''}" title="${esc((e.mods || []).map(fxModText).join(', '))}">${ic('hourglass')}<b>${esc(e.name)}</b>${fxDurText(e) ? `<em>${fxDurText(e)}</em>` : ''}</span>`; }).join('')}</span>`;
}
function stripHtml(c) {
  const st = (k, n, i, fmt = 'sign') => `<div class="panel st" title="${esc(formulaOf(k))}">${ic(i)}<div>${ovIn(k, 'big', fmt)}<span>${n} <b class="fxt" data-fxt="${k}"></b></span></div></div>`;
  return `<section class="strip">
    ${st('pb', 'Бонус мастерства', 'star')}
    ${st('init', 'Инициатива', 'bolt')}
    <div class="panel st spd">${ic('steps')}<div>${fld('speed', c.speed, 'big', '30', 'n')}<span>Скорость, фт <b class="fxt" data-fxt="speed"></b></span>${speedXHtml(c)}</div></div>
    <div class="panel st pas">${ic('eye')}<div class="pas3">
      <label title="${esc(FORMULA.pp)}">${ovIn('pp', '', 'num')}<span>Пасс. Внимат.</span></label>
      <label title="${esc(FORMULA.pi)}">${ovIn('pi', '', 'num')}<span>Пасс. Проницат.</span></label>
      <label title="${esc(FORMULA.pv)}">${ovIn('pv', '', 'num')}<span>Пасс. Анализ</span></label>
      ${visionCell(c)}
    </div></div>
    <button class="panel st insp${c.inspiration ? ' on' : ''}" data-act="insp" title="${is24(c) ? 'Героическое вдохновение: перебросить любую к20. Даёт Мастер; люди получают его после долгого отдыха' : 'Вдохновение: преимущество на один бросок'}">${ic('insp')}<div><b>${c.inspiration ? 'Есть' : 'Нет'}</b><span>${is24(c) ? 'Героич. вдохн.' : 'Вдохновение'}</span></div></button>
    <div class="panel st conds">
      <div class="cond-h"><span class="lbl">Состояния</span>${liveFxHtml(c)}<span class="exh" title="${esc(typeof edExhText === 'function' ? edExhText(c) : '')}"><span class="lbl">Истощение</span>${pips(6, c.exhaustion, 'exh', '', 'sq')}</span></div>
      <div class="cond-list">${CONDITIONS.map(n => `<button class="cond${c.conditions.includes(n) ? ' on' : ''}${(c.def?.cimm || []).includes(n) ? ' imm" title="Иммунитет: это состояние на персонажа не действует' : ''}" data-act="cond" data-v="${esc(n)}">${n}</button>`).join('')}</div>
    </div>
  </section>`;
}

// итог броска: значение по формуле + эффекты (у КД и хитов эффекты уже внутри)
const rollVal = (R, k) => (num(R.val[k]) || 0) + (['ac', 'hpmax'].includes(k) ? 0 : R.fx?.[k] || 0);
function abilsHtml(c) {
  // модификаторы, спасброски и навыки больше не вписываются вручную: старые ручные значения снимаются
  for (const k of Object.keys(c.ov || {})) if (/^(mod|save|sk)_/.test(k)) Reflect.deleteProperty(c.ov, k);
  const card = a => `<div class="panel ab">
      <div class="ab-h">${a.n}</div>
      <div class="ab-top">
        <button class="ab-mod chk" data-act="chk" data-k="mod_${a.k}" data-n="Проверка: ${a.n}" title="Бросить проверку ${a.n} · Shift — с преимуществом, Ctrl — с помехой"><b data-rv="mod_${a.k}"></b></button>
        <label class="ab-sc">${fld('ab.' + a.k, c.ab[a.k], '', '10', 'n')}<span>значение</span></label>
      </div>
      <div class="ab-row sv"><button class="dot${c.saves[a.k] ? ' p' : ''}" data-act="save" data-v="${a.k}" title="Владение спасброском"></button><button class="chk rb" data-act="chk" data-k="save_${a.k}" data-n="Спасбросок: ${a.n}" tabindex="-1" data-rv="save_${a.k}"></button><button class="chk" data-act="chk" data-k="save_${a.k}" data-n="Спасбросок: ${a.n}" title="Бросить спасбросок · Shift — с преимуществом, Ctrl — с помехой">Спасбросок</button></div>
      ${SKILLS.filter(s => s.a === a.k).map(s => `<div class="ab-row"><button class="dot ${['', 'p', 'e'][c.skills[s.k] || 0]}" data-act="skill" data-v="${s.k}" title="Нет → владение → экспертиза"></button><button class="chk rb" data-act="chk" data-k="sk_${s.k}" data-n="${s.n}" tabindex="-1" data-rv="sk_${s.k}"></button><button class="chk" data-act="chk" data-k="sk_${s.k}" data-n="${s.n}" title="Бросить проверку · Shift — с преимуществом, Ctrl — с помехой">${s.n}</button></div>`).join('')}
    </div>`;
  return `<div class="abcols"><div>${ABILS.slice(0, 3).map(card).join('')}${profsHtml(c)}</div><div>${ABILS.slice(3).map(card).join('')}${guardHtml(c)}</div></div>`;
}

/* эффекты и защита — рядом с владениями */
function guardHtml(c) {
  return `<section class="panel profs guard">${H('Эффекты и защита')}
    ${concBar(c, 'gd')}
    <div class="pf"><div class="pf-h"><span class="lbl">${ic('sparkles')}Эффекты</span><button class="icon pf-add fx-addb" data-act="fx-add" title="Добавить эффект">${ic('plus')}</button></div>
      <div class="pf-chips gd-fx">${fxChips(c) || '<span class="pf-none">—</span>'}</div></div>
    <div class="pf"><div class="pf-h"><span class="lbl">${ic('shield')}Защита</span><button class="icon pf-add df-addb" data-act="def" title="Сопротивления, иммунитеты и уязвимости">${ic(defCount(c) ? 'edit' : 'plus')}</button></div>
      <div class="pf-chips gd-df"><span class="df-list">${defChips(c)}</span></div></div>
  </section>`;
}

function profsHtml(c) {
  return `<section class="panel profs">${H('Владения и языки')}
    ${Object.keys(PROF_NAMES).map(k => `<div class="pf">
      <div class="pf-h"><span class="lbl">${PROF_NAMES[k]}</span><button class="icon pf-add" data-act="prof-pick" data-v="${k}" title="Выбрать из списка">${ic('plus')}</button></div>
      <div class="pf-chips">${c.profs[k].map(n => `<span class="pf-chip">${esc(n)}<button data-act="prof-del" data-v="${k}" data-n="${esc(n)}" title="Убрать">${ic('x')}</button></span>`).join('') || `<span class="pf-none">—</span>`}</div>
    </div>`).join('')}
  </section>`;
}

const TABS = [['combat', 'Бой', 'swords'], ['attacks', 'Атаки', 'sword'], ['spells', 'Заклинания', 'book'], ['inv', 'Инвентарь', 'bag'], ['feats', 'Особенности', 'star'], ['journal', 'Журнал', 'scroll'], ['notes', 'Заметки', 'edit'], ['bio', 'Описание', 'feather']];
function tabsHtml(c) {
  const t = App.tab;
  return `<nav class="tabs">${TABS.map(([k, n, i]) => `<button class="tab${k === t ? ' on' : ''}" data-act="tab" data-v="${k}">${ic(i)}${n}</button>`).join('')}</nav>
  <div class="pane">${{ combat: combatHtml, attacks: attacksHtml, spells: spellsHtml, inv: invHtml, feats: featsHtml, journal: journalHtml, notes: notesHtml, bio: bioHtml }[t](c)}</div>`;
}
const empty = t => `<p class="empty">${t}</p>`;
// имя строки: щелчок раскрывает описание; карандаш справа включает переименование
const nameCell = (path, id, val) => EDIT.has(id) || App.focusNew === path || !val
  ? fld(path, val, 'nm nm-edit', 'Название').replace('<input ', `<input data-eid="${id}" `)
  : `<button class="nm-btn${OPEN.has(id) ? ' on' : ''}" data-act="open" data-v="${id}" title="Показать описание"><span>${esc(val)}</span>${ic('down')}</button>`;
const editBtn = id => `<button class="icon more" data-act="rename" data-v="${id}" title="Переименовать">${ic('edit')}</button>`;
const nameOpen = (id, val, has = true) => has ? `<button class="ca-nm nm-btn${OPEN.has(id) ? ' on' : ''}" data-act="open" data-v="${id}"><span>${esc(val || 'Без названия')}</span></button>` : `<span class="ca-nm">${esc(val || 'Без названия')}</span>`;
const more = (id, has = true) => has ? `<button class="icon more${OPEN.has(id) ? ' on' : ''}" data-act="open" data-v="${id}" title="Подробнее">${ic('down')}</button>` : '<span class="more-sp"></span>';
const spoil = (id, text) => OPEN.has(id) && text ? `<div class="spoil">${esc(text)}</div>` : '';
const typeTag = t => t && t !== 'passive' ? `<span class="tag t-${t}">${ACT_TYPES[t] || SP_TIME[t] || t}</span>` : '';
/* Заряды особенности — значки по смыслу (силуэты, как у тегов): Ярость — медведь, Рёв леонина — лев,
   Второе дыхание — крест… Свой значок — f.chgIcon (поле «Значок зарядов» в форме). Ничего не подошло — искра.
   Есть заряд — значок цвета типа действия, потрачен — тёмный контур. Больше 10 — один значок и счётчик. */
const CHG_CI = {
  "cross": "<path d=\"M24 6h16v18h18v16H40v18H24V40H6V24h18z\"/>",
  "lion": "<g transform=\"translate(4.5 4) scale(.86)\"><path fill-rule=\"evenodd\" d=\"M26.1 9.2 Q38.0 0.0 37.9 9.2 Q52.6 6.6 48.2 14.7 Q62.5 19.2 54.9 24.3 Q65.4 35.0 56.3 36.0 Q61.8 50.9 52.2 46.9 Q50.7 63.9 43.4 54.7 Q34.3 69.8 32.0 57.5 Q16.9 66.7 20.6 54.7 Q3.6 55.3 11.8 46.9 Q-2.2 39.3 7.7 36.0 Q0.0 23.1 9.1 24.3 Q8.3 9.3 15.8 14.7 Q22.0 1.0 26.1 9.2 Z M32 14 C38 14 41 15 43 17 C44 13 50 13 50 19 C50 22 48 23 47 24 C49 28 50 32 49 37 C48 44 42 52 32 52 C22 52 16 44 15 37 C14 32 15 28 17 24 C16 23 14 22 14 19 C14 13 20 13 21 17 C23 15 26 14 32 14 Z M32 17 C37 17 40 18 42 20 C43 17 47 17 47 20 C47 22 45 24 45 25 C46 28 47 32 46 36 C45 42 40 49 32 49 C24 49 19 42 18 36 C17 32 18 28 19 25 C19 24 17 22 17 20 C17 17 21 17 22 20 C24 18 27 17 32 17 Z M23 30 Q26.5 27 30 30 Q26.5 32 23 30 Z M34 30 Q37.5 27 41 30 Q37.5 32 34 30 Z M28 37 L36 37 L32 41.5 Z M31.3 41 L32.7 41 L32.7 44 Q35 46.5 38 45 L38.5 46.3 Q35 48.3 32 46.2 Q29 48.3 25.5 46.3 L26 45 Q29 46.5 31.3 44 Z\"/></g>",
  "note": "<path d=\"M22 10l30-6v36.5a9 7.5 0 1 1-5-6.6V17l-20 4v26.5a9 7.5 0 1 1-5-6.6z\"/>",
  "clover": "<circle cx=\"21.5\" cy=\"21.5\" r=\"11\"/><circle cx=\"42.5\" cy=\"21.5\" r=\"11\"/><circle cx=\"21.5\" cy=\"40\" r=\"11\"/><circle cx=\"42.5\" cy=\"40\" r=\"11\"/><path d=\"M30 38h4l8 22h-4.5z\"/>",
  "fist": "<path d=\"M16 26c0-3 2-5 5-5s5 2 5 5v-4c0-3 2-5 5-5s5 2 5 5v2c0-3 2-5 5-5s5 2 5 5v3c0-3 2-5 5-5s5 2 5 5v14c0 10-8 18-18 18h-6c-8 0-14-6-14-14v-9c0-3 2-5 5-5h4z\"/>",
  "spark": "<path d=\"M32 4l6 20 20 8-20 8-6 20-6-20-20-8 20-8z\"/>"
};
const CHG_AUTO = [
  [/второе дыхание|исцел|лечен|наложение рук|целител|восстановление сил/i, 'cross'], [/рёв|рев|рык|леонин/i, 'lion'], [/ярост|берсерк/i, 'bear'],
  [/дыхани|дракон/i, 'dragon'], [/песнь клинка/i, 'sword'], [/вдохновени|песнь|песня|бард/i, 'note'], [/^ци$|^ки$|боевые искусства|шквал|удар/i, 'fist'],
  [/удач|везен|везуч/i, 'clover'], [/источник магии|чародей|метамаг/i, 'crystals'], [/всплеск|гнев бури|молни|гром/i, 'lightning'],
  [/божествен|канал|свет|небесн|солн/i, 'sun'], [/чувств|взгляд|зрени|глаз/i, 'eye'], [/дикий облик|облик|звер/i, 'wolf'], [/упорн|стойк|защит|щит/i, 'round-shield'],
  [/превосходств|приём|боев/i, 'crossed-swords'], [/туман|исчезн|ветер|шаг/i, 'wind'], [/природ|завес|лес|друид/i, 'tree'], [/восстановлен|книг|магическ/i, 'spellbook'],
  [/фей|чары|очаров/i, 'star'], [/огонь|пламя|адск/i, 'fire'], [/яд/i, 'poison'], [/смерт|некро|неутомим/i, 'skull'], [/камен|гор/i, 'mountains'], [/гениальн|разум|интеллект/i, 'gem'],
];
const chgIcon = f => f.chgIcon || (CHG_AUTO.find(([re]) => re.test(String(f.name || '').replace(/^[^:]+:\s*/, ''))) || [])[1] || 'spark';
const chgSvg = k => { const p = CHG_CI[k] || (typeof FI !== 'undefined' && FI[k]) || CHG_CI.spark; return `<svg class="fi" viewBox="0 0 64 64">${p}</svg>`; };
const usesPips = (f, act = 'feat-pip') => {
  const max = num(f.max) || 0; if (!max) return '';
  const left = Math.max(0, max - (num(f.used) || 0)), t = ['action', 'bonus', 'reaction', 'free'].includes(f.type) ? f.type : 'other', d = `data-act="${act}" data-v="${f.id}"`, CHG_IC = chgSvg(chgIcon(f));
  if (max > 10) return `<span class="chg ${t} big" title="Зарядов: ${left} из ${max}"><button class="icon" ${d} data-n="${left}" title="Потратить"${left ? '' : ' disabled'}>${ic('minus')}</button><i class="chg-i${left ? ' on' : ''}">${CHG_IC}</i><b>${left}</b><small>/${max}</small><button class="icon" ${d} data-n="${left + 1}" title="Вернуть"${left < max ? '' : ' disabled'}>${ic('plus')}</button></span>`;
  return `<span class="chg ${t}" title="Зарядов: ${left} из ${max}. Щелчок по значку — потратить или вернуть">${Array.from({ length: max }, (_, i) => `<button class="chg-i${i < left ? ' on' : ''}" ${d} data-n="${i + 1}">${CHG_IC}</button>`).join('')}</span>`;
};

/* Бой — в js/combat.js */
const slotHtml = (c, i) => { const s = c.slots[i]; return s && s.max > 0 ? `<div class="slot" style="--rh:${runeHue(i + 1)}" title="Ячейки ${i + 1} круга: ${s.max - s.used} из ${s.max}"><span>${i + 1}</span><div class="pips">${pips(s.max, s.max - s.used, 'slot', `data-l="${i}"`, 'mana')}</div></div>` : ''; };
const slotsHtml = c => `<div class="slots">${c.slots.map((s, i) => slotHtml(c, i)).join('')}</div>`;
/* Атака тратит действие. Дополнительная атака: несколько атак за одно действие
   (воин — 3 с 11-го и 4 с 20-го уровня). c.turn.atkLeft — сколько атак этого действия ещё осталось. */
function atkPerAction(c) {
  if (c.multi != null) return Math.max(1, num(c.multi) || 1);
  return atkAuto(c);
}
function atkAuto(c) {
  if (!(c.features || []).some(f => /дополнительн\S* атак/i.test(f.name || ''))) return 1;
  const l = num(c.level) || 1;
  return /воин/i.test(c.cls || '') ? (l >= 20 ? 4 : l >= 11 ? 3 : 2) : 2;
}
const atkBlocked = c => !!(c.turn.action && !(c.turn.atkLeft > 0));
const ATK_NO = 'Действие уже потрачено: атаковать нельзя. Снимите отметку «Действие» или начните новый ход';
function atkSpend(c) {
  const t = c.turn, per = atkPerAction(c);
  if (!t.action) { t.action = true; t.atkLeft = per - 1; return per > 1 ? `атака 1 из ${per}` : 'действие потрачено'; }
  if (t.atkLeft > 0) { t.atkLeft--; return `атака ${per - t.atkLeft} из ${per}`; }
  return 'действие уже потрачено';
}
// индикатор мультиатаки: мечи по числу атак за действие, светятся оставшиеся
function multiHtml(c) {
  const per = atkPerAction(c), t = c.turn, left = !t.action ? per : (t.atkLeft || 0);
  return `<button class="multi-b${per > 1 ? ' on' : ''}" data-act="multi" title="${per > 1 ? `Мультиатака: ${per} атаки за действие, осталось ${left}` : 'Мультиатака выключена: одна атака за действие'}">${ic('swords')}${per > 1 ? `<span class="ma-p">${Array.from({ length: per }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span>` : ''}</button>`;
}
function multiPicker(anchor) {
  const c = App.cur, auto = atkAuto(c);
  popover(anchor, 'pk turnm', () => `<div class="pk-h">Мультиатака <small>· атак за одно действие</small></div><div class="pk-body ma-opts">
    ${[[null, `Авто${auto > 1 ? ` (${auto})` : ' (выкл.)'}`, 'По умению «Дополнительная атака»'], [1, 'Выкл.', 'Одна атака'], [2, '2', ''], [3, '3', ''], [4, '4', '']].map(([v, n, h]) => `<button class="tm-opt${(c.multi ?? null) === v ? ' on' : ''}" data-ma="${v ?? ''}" title="${h}"><b>${n}</b></button>`).join('')}</div>`,
  (e, p) => { const b = e.target.closest('[data-ma]'); if (!b) return; const v = b.dataset.ma; if (v === '') Reflect.deleteProperty(c, 'multi'); else c.multi = +v; App.touch(); p.close(); App.render(); });
}
// почему нельзя сотворить: ячеек этого круга (и выше) нет вовсе — или все потрачены
// заклинание вида: несколько раз без ячейки до долгого отдыха, s.free = { n: 1 | 'pb', used }
const spFreeMax = s => !s.free ? 0 : s.free.n === 'pb' ? num(App.R?.val?.pb) || 2 : num(s.free.n) || 0;
const spFreeLeft = s => Math.max(0, spFreeMax(s) - (num(s.free?.used) || 0));
const spellNoSlotText = (c, s) => { const l = num(s.lvl) || 0; return (s.free ? 'Без ячейки можно будет после долгого отдыха. ' : '') + (c.slots.slice(l - 1).some(x => num(x.max) > 0) ? `Ячейки ${l} круга и выше потрачены. Восстановятся после отдыха` : `У персонажа нет ячеек ${l} круга и выше. Задайте их кнопкой «Ячейки» во вкладке «Заклинания»`); };
const spellNoSlot = (c, s) => { const l = num(s.lvl) || 0; return l > 0 && !spFreeLeft(s) && !c.slots.slice(l - 1).some(x => x.max - x.used > 0); };

/* что можно сделать за действие / бонусное / реакцию */
function turnMenu(anchor, type) {
  const c = App.cur, R = App.R;
  const mine = [];
  if (type === 'action') c.attacks.filter(a => a.active !== false).forEach(a => mine.push(['atk', a.id, 'Атака: ' + (a.name || '…'), atkBlocked(c) ? 'действие потрачено' : `${sg(R.val['hit_' + a.id])} · ${R.val['dmg_' + a.id] || ''}${xdmgText(a)}`, atkBlocked(c)]));
  c.spells.filter(s => s.prep !== false && (s.time || 'action') === type).forEach(s => mine.push(['spell', s.id, s.name || '…', s.lvl ? `${s.lvl} круг${spellNoSlot(c, s) ? ' · нет ячеек' : spFreeLeft(s) ? ' · без ячейки' : ''}` : 'заговор', spellNoSlot(c, s)]));
  c.features.filter(f => f.type === type).forEach(f => { const max = num(f.max) || 0, left = max - (f.used || 0); mine.push(['feat', f.id, f.name || '…', max ? `осталось ${left} из ${max}` : 'способность', max && left <= 0]); });
  c.items.filter(i => (i.fav || itemCh(i)) && i.act === type).forEach(i => itemCh(i) ? mine.push(['item', i.id, i.name || '…', `зарядов ${itemChLeft(i)} из ${num(i.mg.ch.max)}`, !itemChLeft(i)]) : mine.push(['item', i.id, i.name || '…', i.mg?.on && i.mg.free ? 'предмет не тратится' : `осталось ${i.qty ?? 0}`, (num(i.qty) || 0) <= 0]));
  const row = ([k, id, n, sub, off]) => `<button class="tm-opt" data-act="do" data-k="${k}" data-id="${esc(id)}" data-v="${type}"${off ? ' disabled' : ''}><b>${esc(n)}</b><small>${esc(sub)}</small></button>`;
  popover(anchor, 'pk turnm', () => `
    <div class="pk-h">${{ action: 'Действие', bonus: 'Бонусное действие', reaction: 'Реакция' }[type]}${c.turn[type] ? ' <span class="tag">потрачено</span>' : ''}</div>
    <div class="pk-body">
      ${mine.length ? `<div class="stk-g">Ваше</div>${mine.map(row).join('')}` : ''}
      <div class="stk-g">Всем доступно</div>${STD_ACTIONS[type].map(([n, d]) => row(['std', n, n, d])).join('')}
    </div>`, () => {});
}

/* ---------- Фото в рамке: тянуть, колесо — масштаб, двойной щелчок — сброс ----------
   c.ptPos = { cx, cy, z }: точка фото (0…1) в центре рамки и приближение. В процентах — не зависит от размера рамки. */
function ptApply() {
  const im = $('#sheet .pt-img'); if (!im || !im.naturalWidth) return;
  const p = App.cur.ptPos || (App.cur.ptPos = { cx: .5, cy: .5, z: 1 });
  const r = im.naturalWidth / im.naturalHeight, w = 100 * p.z * Math.max(1, r), h = 100 * p.z * Math.max(1, 1 / r);
  // не даём краю фото уйти внутрь рамки
  p.cx = clamp(p.cx, 50 / w, 1 - 50 / w); p.cy = clamp(p.cy, 50 / h, 1 - 50 / h);
  Object.assign(im.style, { width: w + '%', height: h + '%', left: (50 - p.cx * w) + '%', top: (50 - p.cy * h) + '%' });
  im._wh = [w, h];
}
function ptBind() {
  const fr = $('#sheet .pt-move'); if (!fr) return;
  let st = null;
  fr.addEventListener('pointerdown', e => { if (e.button) return; st = { x: e.clientX, y: e.clientY, p: { ...App.cur.ptPos } }; fr.setPointerCapture(e.pointerId); fr.classList.add('drag'); });
  fr.addEventListener('pointermove', e => {
    if (!st) return;
    const im = $('#sheet .pt-img'), F = fr.firstElementChild.clientWidth, [w, h] = im._wh || [100, 100];
    App.cur.ptPos.cx = st.p.cx - (e.clientX - st.x) / (F * w / 100);
    App.cur.ptPos.cy = st.p.cy - (e.clientY - st.y) / (F * h / 100);
    ptApply();
  });
  const end = () => { if (!st) return; st = null; fr.classList.remove('drag'); App.touch(); };
  fr.addEventListener('pointerup', end); fr.addEventListener('pointercancel', end);
  fr.addEventListener('wheel', e => {
    e.preventDefault();
    const p = App.cur.ptPos; p.z = clamp(p.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 1, 4); ptApply(); App.touch();
  }, { passive: false });
  fr.addEventListener('dblclick', () => { App.cur.ptPos = { cx: .5, cy: .5, z: 1 }; ptApply(); App.touch(); });
}

/* ---------- Броски способностей и заклинаний ----------
   x.roll — кости («1к10», «2к4+2»), x.rollAdd — что прибавить (lvl, spell, мод. характеристики),
   x.rollFx — что сделать с результатом: '' только бросок, heal — лечение, temp — временные хиты. */
const ROLL_FX = [['', 'Только бросок'], ['heal', 'Лечение хитов'], ['temp', 'Временные хиты']];
const rollAddOpts = () => [['', 'Ничего'], ['lvl', 'Уровень'], ['spell', 'Мод. заклинаний'], ...ABILS.map(a => ['mod_' + a.k, 'Мод. ' + a.s])];
function rollAddVal(c, k) {
  const R = App.R; if (!k) return 0;
  if (k === 'lvl') return R.lvl || num(c.level) || 0;
  if (k === 'spell') return R.val['mod_' + c.spellAb] || 0;
  return R.val[k] || 0;
}
function rollLabel(c, x) {
  if (!x.roll) return '';
  const a = rollAddVal(c, x.rollAdd);
  return x.roll + (a ? (a > 0 ? '+' : '−') + Math.abs(a) : '');
}
// «2к6+3» → { total, text: "4+2+3" }
function rollDice(expr) {
  const terms = String(expr).replace(/\s/g, '').replace(/−/g, '-').match(/[+-]?[^+-]+/g) || [];
  let total = 0, mod = 0; const parts = [], dice = [];
  for (const t of terms) {
    const sign = t[0] === '-' ? -1 : 1, body = t.replace(/^[+-]/, ''), m = body.match(/^(\d*)[кkdд](\d+)$/i);
    if (m) { const n = Math.min(+m[1] || 1, 50), f = +m[2]; for (let i = 0; i < n; i++) { const r = 1 + Math.floor(Math.random() * f); total += sign * r; dice.push({ f, r }); parts.push((sign < 0 ? '−' : '') + r); } }
    else if (!isNaN(+body) && body !== '') { total += sign * +body; mod += sign * +body; parts.push((sign < 0 ? '−' : '') + body); }
  }
  return { total, mod, dice, text: parts.join('+').replace(/\+−/g, '−') };
}
// бросить и применить; возвращает строку для сообщения
function rollApply(c, x) {
  if (!x.roll) return '';
  const lbl = rollLabel(c, x), r = rollDice(lbl), v = Math.max(0, r.total);
  Anim.dice(x.name || 'Бросок', r.dice, r.mod, r.total, x.rollFx === 'heal' ? 'лечение' : x.rollFx === 'temp' ? 'временные хиты' : '');
  let out = `${lbl} = ${r.text}${r.text.includes('+') || r.text.includes('−') ? ' = ' + r.total : ''}`;
  if (x.rollFx === 'heal') {
    const max = App.R.val.hpmax, cur = c.hp.cur ?? max, nv = Math.min(max, cur + v);
    c.hp.cur = nv >= max ? null : nv; out += ` · хиты ${cur} → ${nv}`;
  } else if (x.rollFx === 'temp') {
    const t = num(c.hp.temp) || 0; c.hp.temp = Math.max(t, v); out += t >= v ? ` · временные остались ${t} (больше)` : ` · временные ${v}`;
  }
  return out;
}
const rollTag = (c, x) => (x.fx?.mods?.length ? `<span class="rollt fx-on" title="Эффект на себя: ${esc(x.fx.mods.map(fxModText).join(', '))}">${ic('sparkles')}</span>` : '') + (x.roll ? `<span class="rollt${x.rollFx ? ' fx-' + x.rollFx : ''}" title="Бросается при сотворении">${ic('dice')}${esc(rollLabel(c, x))}</span>` : '');
const rollChip = (c, x, act, id) => !x.roll && x.fx?.mods?.length ? `<button class="rollb fx-on" data-act="${act}" data-v="${id}" title="Применить эффект">${ic('sparkles')}<b>Применить</b></button>` : x.roll ? `<button class="rollb${x.rollFx ? ' fx-' + x.rollFx : ''}" data-act="${act}" data-v="${id}" title="Бросить${x.rollFx === 'heal' ? ' и вылечиться' : x.rollFx === 'temp' ? ' и получить временные хиты' : ''}">${ic('dice')}<b>${esc(rollLabel(c, x))}</b>${x.rollFx === 'heal' ? ic('heart') : x.rollFx === 'temp' ? ic('shield') : ''}</button>` : '';
const rollFields = (p, x) => `<label><span>Бросок</span>${fld(p + 'roll', x.roll || '', 'sm', '1к10')}</label>
      <label><span>Прибавить</span>${sel(p + 'rollAdd', x.rollAdd || '', rollAddOpts())}</label>
      <label><span>Результат</span>${sel(p + 'rollFx', x.rollFx || '', ROLL_FX)}</label>`;

/* ---------- Полоска хитов: колесо ±1, тянуть/щёлкнуть — выставить ---------- */
function hpBind() {
  const bar = $('#sheet .hp-bar'); if (!bar) return;
  const c = App.cur, max = () => App.R.val.hpmax || 1, cur = () => c.hp.cur ?? max();
  const setHp = v => { v = clamp(Math.round(v), 0, max()); if (v === cur()) return; c.hp.cur = v === max() ? null : v; refresh(); App.touch(); tip(); };
  const tip = () => { bar.dataset.tip = `${cur()} / ${max()}`; };
  const at = e => { const r = bar.getBoundingClientRect(); return (e.clientX - r.left) / r.width * max(); };
  let drag = false;
  bar.addEventListener('mouseenter', tip);
  bar.addEventListener('wheel', e => { e.preventDefault(); setHp(cur() + (e.deltaY < 0 || e.deltaX > 0 ? 1 : -1)); }, { passive: false });
  bar.addEventListener('pointerdown', e => { if (e.button) return; drag = true; bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); setHp(at(e)); });
  bar.addEventListener('pointermove', e => { if (drag) setHp(at(e)); });
  const end = () => { drag = false; bar.classList.remove('drag'); };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
}

/* ---------- Кошелёк: потратить / получить / обменять ---------- */
function coinCalc(anchor) {
  const c = App.cur, st = { cur: 'gp', from: 'gp', to: 'sp', msg: '', bad: false };
  const pick = (name, sel) => `<div class="cc-pick">${COINS.map(([k, s]) => `<button class="cc-c${sel === k ? ' on' : ''}" data-cc-${name}="${k}" title="${s}">${coinSvg(k, 22)}</button>`).join('')}</div>`;
  const apply = (coins, msg) => {
    App.snap(msg); Object.assign(c.coins, coins);
    COINS.forEach(([k]) => { const el = $(`#sheet input[data-k="coins.${k}"]`); if (el) el.value = c.coins[k] || ''; });
    App.touch(); st.msg = msg; st.bad = false;
  };
  popover(anchor, 'pk coinc', () => `
    <div class="pk-h cc-h"><span>Кошелёк</span><small>всего <b>${(coinsCp(c.coins) / 100).toLocaleString('ru', { maximumFractionDigits: 2 })} ЗМ</b></small></div>
    <div class="pk-body">
      <div class="cc-row"><input class="cc-n" id="cc-amt" inputmode="numeric" placeholder="Сколько" autocomplete="off">${pick('cur', st.cur)}</div>
      <div class="cc-row cc-btns"><button data-cc="spend">${ic('minus')}Потратить</button><button data-cc="gain">${ic('plus')}Получить</button></div>
      <div class="stk-g">Обмен</div>
      <div class="cc-row"><input class="cc-n" id="cc-ex" inputmode="numeric" placeholder="Сколько" autocomplete="off">${pick('from', st.from)}</div>
      <div class="cc-row"><span class="cc-to">на</span>${pick('to', st.to)}<button data-cc="ex">Обменять</button></div>
      ${st.msg ? `<div class="cc-msg${st.bad ? ' bad' : ''}">${esc(st.msg)}</div>` : ''}
    </div>`, (e, p) => {
    const t = e.target.closest('button'); if (!t) return;
    const val = id => Math.max(0, Math.floor(num($('#' + id).value) || 0)), keep = { a: $('#cc-amt').value, x: $('#cc-ex').value };
    for (const n of ['cur', 'from', 'to']) if (t.dataset['cc' + n[0].toUpperCase() + n.slice(1)]) st[n] = t.dataset['cc' + n[0].toUpperCase() + n.slice(1)];
    const a = t.dataset.cc, s = COIN[st.cur].s;
    if (a === 'spend' || a === 'gain') {
      const n = val('cc-amt');
      if (!n) { st.msg = 'Впишите сумму'; st.bad = true; }
      else if (a === 'gain') { apply({ [st.cur]: (num(c.coins[st.cur]) || 0) + n }, `Получено ${n} ${s}`); keep.a = ''; }
      else {
        const r = coinsSpend(c.coins, n, st.cur);
        if (!r.ok) { st.msg = `Не хватает ${coinsText(r.need)}`; st.bad = true; }
        else { apply(r.coins, `Потрачено ${n} ${s}` + (r.change ? ` · сдача ${coinsText(r.change)}` : '')); keep.a = ''; }
      }
    }
    if (a === 'ex') {
      const n = val('cc-ex'), f = COIN[st.from], to = COIN[st.to], have = num(c.coins[st.from]) || 0;
      if (st.from === st.to) { st.msg = 'Выберите разные монеты'; st.bad = true; }
      else if (!n) { st.msg = 'Впишите, сколько менять'; st.bad = true; }
      else if (n > have) { st.msg = `Есть только ${have} ${f.s}`; st.bad = true; }
      else {
        const r = coinsExchange(c.coins, n, st.from, st.to);
        if (!r.ok) { st.msg = `Мало для обмена: 1 ${to.s} = ${to.v / f.v} ${f.s}`; st.bad = true; }
        else { apply(r.coins, `Обмен: ${r.used} ${f.s} → ${r.got} ${to.s}`); keep.x = ''; }
      }
    }
    p.redraw(); $('#cc-amt').value = keep.a; $('#cc-ex').value = keep.x;
  });
  setTimeout(() => $('#cc-amt')?.focus(), 0);
}

/* ---------- Атаки (полный список) ---------- */
function attacksHtml(c) {
  return `<section class="blk">${H('Атаки', `${is24(c) ? `<button class="ph-add" data-act="ed-mastery" title="Оружейное мастерство 2024: виды оружия с открытыми приёмами">${ic('swords')}Мастерство${(c.mastery || []).length ? ' ' + c.mastery.length : ''}</button>` : ''}<button class="ph-add" data-act="add-atk">${ic('plus')}Атака</button>`)}
    ${c.attacks.length ? `<div class="atk-head${c.attacks.some(a => (a.extra || []).some(x => x.dice)) ? ' has-x' : ''}"><span title="Показывать в бою">Бой</span><span>Название</span><span>Попадание</span><span>Урон</span><span>Вид урона</span><span>Дистанция</span><span></span></div>` : ''}
    <div class="rows${c.attacks.some(a => (a.extra || []).some(x => x.dice)) ? ' has-x' : ''}">${c.attacks.map(a => atkRow(c, a)).join('') || empty('Атак пока нет. Добавьте оружие или заговор: попадание и урон посчитаются сами.')}</div>
  </section>`;
}
function atkRow(c, a) {
  const o = OPEN.has(a.id), p = `attacks.${a.id}.`;
  return `<div class="row atk${o ? ' open' : ''}">
    <div class="atk-main">
      <button class="flag${a.active !== false ? ' on' : ''}" data-act="atk-active" data-v="${a.id}" title="Показывать в бою">${ic('swords')}</button>
      ${nameCell(p + 'name', a.id, a.name)}
      <span class="roll" title="Модификатор характеристики + бонус мастерства (если владеете) + магический бонус">${ovIn('hit_' + a.id)}</span>
      <span class="dmgc"><span class="roll dmg" title="Кость + модификатор характеристики + магический бонус">${ovIn('dmg_' + a.id, '', 'text').replace('class="ov', 'data-ovs="1" class="ov')}</span>${xdmgHtml(a)}${typeof edMasteryChip === 'function' ? edMasteryChip(c, a) : ''}</span>
      ${fld(p + 'type', a.type, 'dim', 'колющий')}
      ${fld(p + 'range', a.range, 'dim', '5 фт')}
      ${editBtn(a.id)}
    </div>
    ${o ? `<div class="row-more">
      <label><span>Характеристика</span>${sel(p + 'ab', a.ab, abOpts)}</label>
      <label class="chk"><input type="checkbox" data-k="${p}prof" data-t="b"${a.prof ? ' checked' : ''}><span>Владение</span></label>
      <label><span>Маг. бонус</span>${fld(p + 'magic', a.magic || '', 'sm', '0', 'n')}</label>
      <label><span>Кость урона</span>${fld(p + 'dice', a.dice, 'sm', '1к8')}</label>
      <label class="chk"><input type="checkbox" data-k="${p}addMod" data-t="b"${a.addMod !== false ? ' checked' : ''}><span>+ модификатор к урону</span></label>
      <div class="wide xd-list"><span class="lbl">Доп. урон</span>
        ${(a.extra || []).map(x => `<span class="xd-row" style="--dc:${DMG[x.type]?.col || '#c9c5bd'}">${fld(p + 'extra.' + x.id + '.dice', x.dice, 'sm xd-dice', '1к6')}${sel(p + 'extra.' + x.id + '.type', x.type, DMG_TYPES.map(([n]) => [n, n]))}${xdmgWhen(x) ? `<small>${esc(xdmgWhen(x))}</small>` : ''}<button class="icon" data-act="del-xdmg" data-v="${a.id}" data-n="${x.id}" title="Убрать">${ic('x')}</button></span>`).join('')}
        <button class="ph-add" data-act="add-xdmg" data-v="${a.id}" title="Кость урона от магии, яда, способности…">${ic('plus')}Доп. урон</button>
      </div>
      <label class="wide"><span>Заметки</span>${fld(p + 'notes', a.notes, '', 'Свойства, эффекты')}</label>
      ${a.item ? '<p class="wide it-note">Атака оружием из инвентаря: название, кость, вид урона и магический бонус берутся из предмета.</p>' : ''}
      <button class="danger" data-act="del-atk" data-v="${a.id}">${ic('trash')}Удалить</button>
    </div>` : ''}
  </div>`;
}

/* ---------- Заклинания ---------- */
function spellsHtml(c) {
  return `<section class="blk spells">
    <div class="sp-head">
      <label class="pill"><span>Базовая</span>${sel('spellAb', c.spellAb, abOpts.slice(1))}</label>
      <label class="pill" title="${esc(FORMULA.sdc)}"><span>Сл спасброска</span>${ovIn('sdc', '', 'num')}</label>
      <label class="pill" title="${esc(FORMULA.satk)}"><span>Бонус атаки</span>${ovIn('satk')}</label>
      ${slotsHtml(c)}
      <span class="sp-btns"><button class="ph-add" data-act="slots-edit">${ic('gear')}Ячейки</button><button class="ph-add" data-act="lib-spells" title="Добавить из библиотеки dnd.su">${ic('book')}Библиотека</button><button class="ph-add" data-act="add-spell">${ic('plus')}Заклинание</button></span>
    </div>
    ${OPEN.has('slots') ? `<div class="slot-edit">${c.slots.map((s, i) => `<label><span>${i + 1} кр.</span>${fld(`slots.${i}.max`, s.max || '', '', '0', 'n')}</label>`).join('')}<small>Сколько ячеек каждого круга. Пустые круги не показываются.</small></div>` : ''}
    ${concBar(c, 'sp')}
    ${spellList(c)}
  </section>`;
}
function spellList(c) {
  if (!c.spells.length) return empty('Заклинаний пока нет. Горящая руна показывает заклинание в бою, «Сотворить» сама тратит ячейку и действие.');
  const by = {};
  c.spells.forEach(s => (by[s.lvl || 0] = by[s.lvl || 0] || []).push(s));
  return Object.keys(by).sort((a, b) => a - b).map(l => `<div class="sp-lv"><div class="sp-lv-h">${SPELL_LV[l]}</div><div class="rows">${by[l].map(s => spellRow(c, s)).join('')}</div></div>`).join('');
}
/* руна подготовки: знак зависит от круга — чем выше круг, тем сложнее знак;
   цвет от голубого (заговор) к фиолетовому (9 круг) */
const RUNES = [
  'M12 5v14M9 8l3-3 3 3',                                                        // заговор
  'M12 3v18M12 9l5-4.5',                                                         // 1
  'M12 3v18M12 9 7 4.5M12 9l5-4.5',                                              // 2
  'M12 3v18M12 8 7 4M12 8l5-4M12 16l-5 4M12 16l5 4',                             // 3
  'M12 3l7 9-7 9-7-9zM12 7.5v9M9.5 12h5',                                        // 4
  'M4.5 19.5 12 4l7.5 15.5zM12 9.5v7M9.2 13.5 12 16.5l2.8-3',                     // 5
  'M12 3.5a8.5 8.5 0 1 0 .01 0M12 6.5v11M12 10.5 8.6 7.6M12 10.5l3.4-2.9M8.6 17.5l3.4-3 3.4 3', // 6
  'M12 2.5l9.5 9.5-9.5 9.5L2.5 12zM12 6v12M12 10 9 7.5M12 10l3-2.5M9 16.5l3-2.5 3 2.5', // 7
  'M12 2.5a9.5 9.5 0 1 0 .01 0M12 5.5l6.5 6.5-6.5 6.5L5.5 12zM12 2.5v19M2.5 12h19', // 8
  'M12 2a10 10 0 1 0 .01 0M6.3 6.3h11.4v11.4H6.3zM12 3.9l8.1 8.1-8.1 8.1L3.9 12zM12 9.8a2.2 2.2 0 1 0 .01 0', // 9
];
const runeHue = l => 185 + l * 12;
const runeBtn = (s, l) => `<button class="prep rune${s.prep !== false ? ' on' : ''}" data-act="prep" data-v="${s.id}" data-l="${l}" style="--rh:${runeHue(l)}" title="${s.prep !== false ? 'Подготовлено, показывается в бою. Нажмите, чтобы погасить' : 'Не подготовлено. Нажмите, чтобы зажечь руну'}"><svg class="rn-r" viewBox="0 0 24 24"><circle class="rn-ring" cx="12" cy="12" r="11.5"/></svg><svg class="rn-s" viewBox="0 0 24 24"><path class="rn-g" d="${RUNES[clamp(l, 0, 9)]}"/></svg></button>`;
/* значок круга в стиле рун */
const lvBadge = l => `<span class="lv" style="--rh:${runeHue(l)}" title="${l ? l + ' круг' : 'Заговор'}">${l || '✦'}</span>`;

function spellRow(c, s) {
  const o = OPEN.has(s.id), p = `spells.${s.id}.`, l = num(s.lvl) || 0;
  const cn = App.cur.conc?.sid === s.id || App.cur.effects.some(e => e.sid === s.id);
  return `<div class="row sp${o ? ' open' : ''}${s.prep === false ? ' unprep' : ''}${cn ? ' concing' : ''}">
    <div class="sp-main">
      ${runeBtn(s, l)}
      ${nameCell(p + 'name', s.id, s.name)}
      ${typeTag(s.time || 'action')}
      <span class="sp-meta">${[s.range, s.dur].filter(Boolean).map(esc).join(' · ')}</span>
      ${spellLiveTag(App.cur, s) || (s.conc ? '<span class="tag">Конц.</span>' : '')}${s.ritual ? '<span class="tag">Ритуал</span>' : ''}${s.free ? `<span class="tag sp-free${spFreeLeft(s) ? '' : ' off'}" title="Столько раз до долгого отдыха можно сотворить без ячейки">Без ячейки ${spFreeLeft(s)}/${spFreeMax(s)}</span>` : ''}${rollTag(c, s)}
      <button class="use" data-act="cast" data-v="${s.id}"${spellNoSlot(c, s) ? ` data-noslot="1" title="${esc(spellNoSlotText(c, s))}"` : ''}>Сотворить</button>
      ${editBtn(s.id)}
    </div>
    ${o ? `<div class="row-more">
      <label><span>Круг</span>${sel(p + 'lvl', l, SPELL_LV.map((n, i) => [i, n]))}</label>
      <label><span>Время</span>${sel(p + 'time', s.time || 'action', [['action', 'Действие'], ['bonus', 'Бонусное'], ['reaction', 'Реакция'], ['minute', '1 минута'], ['10min', '10 минут'], ['hour', '1 час'], ['other', 'Другое']])}</label>
      <label><span>Дистанция</span>${fld(p + 'range', s.range, 'sm', '60 фт')}</label>
      <label><span>Длительность</span>${fld(p + 'dur', s.dur, 'sm', 'Мгновенно')}</label>
      <label class="chk"><input type="checkbox" data-k="${p}conc" data-t="b"${s.conc ? ' checked' : ''}><span>Концентрация</span></label>
      <label class="chk"><input type="checkbox" data-k="${p}ritual" data-t="b"${s.ritual ? ' checked' : ''}><span>Ритуал</span></label>
      ${rollFields(p, s)}
      ${fxFields(p, s)}
      <label class="wide"><span>Описание</span>${area(p + 'desc', s.desc, 'Эффект, урон, спасбросок')}</label>
      <button class="danger" data-act="del-spell" data-v="${s.id}">${ic('trash')}Удалить</button>
    </div>` : ''}
  </div>`;
}
const SP_TIME = { minute: '1 минута', '10min': '10 минут', hour: '1 час', other: 'Другое' };

/* ---------- Инвентарь ---------- */
function invHtml(c) {
  const used = new Set(); c.items.forEach(i => (i.tags || []).forEach(t => used.add(t)));
  if (TAGF && !used.has(TAGF)) TAGF = '';
  const list = c.items.filter(i => !TAGF || (i.tags || []).includes(TAGF));
  return `
  <section class="blk inv-top">
    <div class="coins">${COINS.map(([k, s, n]) => `<label class="coin" title="${s} — ${n}">${coinSvg(k)}${fld('coins.' + k, c.coins[k] || '', '', '0', 'n')}</label>`).join('')}<button class="coin-calc" data-act="coin-calc" title="Кошелёк: потратить, получить, разменять">${ic('scales')}</button></div>
    <div class="load"><span class="lbl">${ic('weight')} Вес</span><div class="bar"><i data-bar="load"></i></div><small><b data-out="load"></b> / </small><label class="carry" title="${esc(FORMULA.carry)}">${ovIn('carry', 'sm', 'num')}<span>фнт</span></label></div>
  </section>
  <section class="blk">${H('Предметы' + itemAttune(c), `<button class="ph-add" data-act="tagman">${ic('tag')}Теги</button><button class="ph-add" data-act="item-tpl" title="Оружие, доспехи, зелья, яды и снаряжение из «Книги игрока»">${ic('book')}Шаблоны</button><button class="ph-add" data-act="add-item">${ic('plus')}Предмет</button>`)}
    ${used.size ? `<div class="tagf"><button class="tg-f${!TAGF ? ' on' : ''}" data-act="tagf" data-v="">Все</button>${[...used].sort((a, b) => a.localeCompare(b, 'ru')).map(t => `<button class="tg-f${TAGF === t ? ' on' : ''}" data-act="tagf" data-v="${esc(t)}">${Tags.icon(t)}${esc(t)}</button>`).join('')}</div>` : ''}
    ${list.length ? `<div class="inv-head"><span></span><span>Предмет</span><span>Теги</span><span>Кол-во</span><span>Вес</span><span></span></div>` : ''}
    <div class="rows">${list.map(i => itemRow(i)).join('') || empty(TAGF ? 'С этим тегом предметов нет.' : 'Инвентарь пуст. Звёздочка выносит предмет в «Бой», щит отмечает надетое.')}</div>
  </section>`;
}
function itemRow(i) {
  const o = OPEN.has(i.id), p = `items.${i.id}.`;
  return `<div class="row it${o ? ' open' : ''}" data-dnd="items" data-id="${i.id}">
    <div class="it-main">
      <span class="it-flags">${GRIP}<button class="flag${i.fav ? ' on' : ''}" data-act="fav" data-v="${i.id}" title="Показывать в бою (расходники)">${ic('star')}</button><button class="flag${i.eq ? ' on' : ''}" data-act="equip" data-v="${i.id}" title="${i.cat === 'weapon' ? 'В руках: атака появится в «Бою»' : i.cat === 'armor' ? 'Надето: учитывается в КД' : 'Надето / в руках'}">${ic('shield')}</button></span>
      <span class="it-nm">${nameCell(p + 'name', i.id, i.name)}${itemBadge(i)}${itemChHtml(i)}</span>
      <span class="it-tags">${(i.tags || []).map(t => Tags.chip(t)).join('')}<button class="icon tg-add" data-act="tagpick" data-v="${i.id}" title="Теги">${ic('tag')}</button></span>
      <span class="qty"><button class="icon" data-act="qty" data-v="${i.id}" data-n="-1">${ic('minus')}</button>${fld(p + 'qty', i.qty ?? 1, 'q', '1', 'n')}<button class="icon" data-act="qty" data-v="${i.id}" data-n="1">${ic('plus')}</button></span>
      ${fld(p + 'w', i.w || '', 'w', '0', 'n')}
      ${editBtn(i.id)}
    </div>
    ${o ? `<div class="row-more">
      ${itemFields(i, p)}
      <label><span>Использование в бою</span>${sel(p + 'act', i.act || '', [['', 'Нет'], ['action', 'Действие'], ['bonus', 'Бонусное'], ['reaction', 'Реакция']])}</label>
      <label class="wide"><span>Описание</span>${area(p + 'desc', i.desc, 'Свойства, заряды, история предмета')}</label>
      <button class="danger" data-act="del-item" data-v="${i.id}">${ic('trash')}Удалить</button>
    </div>` : ''}
  </div>`;
}

/* ---------- Особенности и способности ----------
   Группировка: по источнику или по типу действия; внутри группы — по уровню получения.
   Особенности из библиотеки (f.libId) закрыты замком: правка только после f.unlock. */
const FT_GROUPS = [['src', 'Источник'], ['act', 'Действие'], ['tag', 'Теги']];
const FT_ACT = [['action', 'Действие'], ['bonus', 'Бонусное действие'], ['reaction', 'Реакция'], ['free', 'Свободное'], ['other', 'Другое'], ['passive', 'Пассивные']];
// теги особенностей — общие с предметами (Tags: значок, цвет, свои теги)
const ftAllTags = c => [...new Set(c.features.flatMap(f => f.tags || []))].sort((a, b) => a.localeCompare(b, 'ru'));
let FT_GROUP = Store.load('pg.ftg', 'src'); if (!FT_GROUPS.some(g => g[0] === FT_GROUP)) FT_GROUP = 'src';
// уровень, на котором получена особенность: f.lvl, иначе из текста библиотеки «7-й уровень.»
const ftLvl = f => num(f.lvl) || num((String(f.desc || '').match(/^(\d{1,2})-й уровень/) || [])[1]) || (['Раса', 'Вид', 'Предыстория'].includes(f.src) ? 1 : 0);
const ftSort = list => list.map((f, i) => [f, i]).sort((a, b) => (ftLvl(a[0]) || 99) - (ftLvl(b[0]) || 99) || a[1] - b[1]).map(x => x[0]);

function featsHtml(c) {
  const g = FT_GROUP;
  let groups;
  if (g === 'act') groups = FT_ACT.map(([k, n]) => [n, c.features.filter(f => (FT_ACT.some(x => x[0] === f.type) ? f.type : 'passive') === k)]);
  else if (g === 'tag') groups = [...ftAllTags(c).map(t => [t, c.features.filter(f => (f.tags || []).includes(t)), 1]), ['Без тегов', c.features.filter(f => !(f.tags || []).length)]];
  else groups = FEAT_SRC.map(s => [s, c.features.filter(f => (FEAT_SRC.includes(f.src) ? f.src : 'Другое') === s)]);
  groups = groups.filter(x => x[1].length).map(([n, l, t]) => [n, ftSort(l), t]);
  const seg = `<span class="seg ft-seg" title="Группировать">${FT_GROUPS.map(([k, n]) => `<button class="${g === k ? 'on' : ''}" data-act="ft-group" data-v="${k}">${n}</button>`).join('')}</span>`;
  return `<section class="blk">${H('Особенности и способности', `${seg}<button class="ph-add" data-act="lib-feats" title="Выбрать черту из справочника">${ic('book')}Черта</button><button class="ph-add" data-act="add-feat">${ic('plus')}Особенность</button>`)}
    ${groups.map(([s, list, tag]) => `<div class="ft-g"><div class="sp-lv-h">${tag ? FTags.chip(s) : s}<small>${list.length}</small></div><div class="rows">${list.map(f => featRow(f)).join('')}</div></div>`).join('') || empty('Классовые, расовые и пассивные особенности. Если у способности есть тип действия, она появится в подсказках хода.')}
  </section>`;
}
function featRow(f) {
  const o = OPEN.has(f.id), p = `features.${f.id}.`, lock = !!f.libId && !f.unlock;
  const lockB = f.libId ? `<button class="icon ft-lock${lock ? ' on' : ''}" data-act="ft-lock" data-v="${f.id}" title="${lock ? 'Получено от класса — закрыто от правки. Нажмите, чтобы открыть' : 'Открыто для правки. Нажмите, чтобы закрыть'}">${ic(lock ? 'lock' : 'unlock')}</button>` : '';
  return `<div class="row ft${o ? ' open' : ''}${lock ? ' locked' : ''}">
    <div class="ft-main">${ftLvl(f) ? `<span class="ft-lv" title="Получено на ${ftLvl(f)}-м уровне">${ftLvl(f)}</span>` : '<span class="ft-lv none" title="Уровень не указан"></span>'}${typeTag(f.type) || '<span class="tag">Пассивная</span>'}${lock ? nameOpen(f.id, f.name) : nameCell(p + 'name', f.id, f.name)}<span class="it-tags fttg">${(f.tags || []).map(t => FTags.chip(t)).join('')}<button class="icon tg-add" data-act="ft-tagpick" data-v="${f.id}" title="Теги">${ic('tag')}</button></span>${f.perm?.length ? `<span class="rollt fx-on" title="Действует всегда: ${esc(f.perm.map(fxPermText).join(', '))}">${ic('sparkles')}</span>` : ''}${spellLiveTag(App.cur, f)}${rollChip(App.cur, f, 'feat-roll', f.id)}${usesPips(f)}${lockB}${lock ? '' : editBtn(f.id)}</div>
    ${o ? `<fieldset class="row-more"${lock ? ' disabled' : ''}>
      <label><span>Источник</span>${sel(p + 'src', FEAT_SRC.includes(f.src) ? f.src : 'Другое', FEAT_SRC.map(x => [x, x]))}</label>
      <label><span>Тип</span>${sel(p + 'type', f.type || 'passive', [['passive', 'Пассивная'], ['action', 'Действие'], ['bonus', 'Бонусное'], ['reaction', 'Реакция'], ['free', 'Свободное'], ['other', 'Другое']])}</label>
      <label><span>Уровень</span>${fld(p + 'lvl', f.lvl || ftLvl(f) || '', 'sm', '—', 'n')}</label>
      <label><span>Зарядов</span>${fld(p + 'max', f.max || '', 'sm', '—', 'n')}</label>
      ${num(f.max) ? `<label><span>Значок зарядов</span><button class="chg-pick" data-act="chg-icon" data-v="${f.id}" title="Выбрать значок зарядов">${chgSvg(chgIcon(f))}</button></label>` : ''}
      <label><span>Восстановление</span>${sel(p + 'reset', f.reset || 'long', [['short', 'Короткий отдых'], ['long', 'Долгий отдых'], ['none', 'Вручную']])}</label>
      ${rollFields(p, f)}
      ${fxFields(p, f)}
      ${f.perm?.length ? `<div class="wide ft-perm"><span class="lbl">${ic('sparkles')} Действует всегда</span>${f.perm.map(m => `<b>${esc(fxPermText(m))}</b>`).join('')}${lock ? '' : `<button class="ph-add" data-act="ft-perm-off" data-v="${f.id}" title="Текст останется, числа листа перестанут меняться">Отключить</button>`}</div>` : ''}
      <label class="wide"><span>Описание</span>${area(p + 'desc', f.desc, 'Что делает')}</label>
      <button class="danger" data-act="del-feat" data-v="${f.id}">${ic('trash')}Удалить</button>
    </fieldset>` : ''}
  </div>`;
}

/* ---------- Журнал ---------- */
function journalHtml(c) {
  const list = [...c.journal].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `<section class="blk">${H('Журнал приключений', `<button class="ph-add" data-act="add-jr">${ic('plus')}Запись</button>`)}
    <div class="rows">${list.map(j => `<div class="row jr">
      <div class="jr-main"><input type="date" data-k="journal.${j.id}.date" value="${esc(j.date)}">${fld(`journal.${j.id}.title`, j.title, 'nm', 'Сессия, событие')}<button class="icon danger" data-act="del-jr" data-v="${j.id}">${ic('trash')}</button></div>
      ${area(`journal.${j.id}.text`, j.text, 'Что произошло')}
    </div>`).join('') || empty('Записи по сессиям: кого встретили, что нашли, кому должны.')}</div>
  </section>`;
}

/* ---------- Заметки: свои записи без дат (c.notes), новые сверху, порядок — перетаскиванием ---------- */
function notesHtml(c) {
  const list = c.notes ||= [];
  return `<section class="blk">${H('Заметки', `<button class="ph-add" data-act="add-note">${ic('plus')}Заметка</button>`)}
    <div class="rows">${list.map(n => `<div class="row jr nt" data-dnd="notes" data-id="${n.id}">
      <div class="jr-main">${GRIP}${fld(`notes.${n.id}.title`, n.title, 'nm', 'Заголовок')}<button class="icon danger" data-act="del-note" data-v="${n.id}" title="Удалить заметку">${ic('trash')}</button></div>
      ${area(`notes.${n.id}.text`, n.text, 'Текст заметки')}
    </div>`).join('') || empty('Свои записи: планы, догадки, имена, списки, что угодно.')}</div>
  </section>`;
}

/* ---------- Перетаскивание строк за ручку (предметы, заметки) ----------
   Строка: data-dnd="<массив персонажа>" data-id. Тянем за .grip, линия показывает место, отпустили — порядок сохранён.
   С фильтром по тегу переставляется относительно видимых соседей. */
const GRIP = `<span class="grip" title="Перетащите, чтобы переставить"><svg class="i" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg></span>`;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest?.('.grip'), row = g?.closest('[data-dnd]');
  if (!row || e.button) return;
  e.preventDefault();
  const key = row.dataset.dnd, box = row.parentElement, id = row.dataset.id;
  let tgt = null, after = false;
  const clear = () => box.querySelectorAll('.dnd-b,.dnd-a').forEach(x => x.classList.remove('dnd-b', 'dnd-a'));
  row.classList.add('dragging'); document.body.classList.add('dnd-on');
  const move = ev => {
    const rows = [...box.children].filter(r => r.dataset.dnd === key && r !== row);
    clear(); tgt = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; }) || null; after = false;
    if (!tgt && rows.length) { tgt = rows.at(-1); after = true; }
    tgt?.classList.add(after ? 'dnd-a' : 'dnd-b');
  };
  const up = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    clear(); row.classList.remove('dragging'); document.body.classList.remove('dnd-on');
    const arr = App.cur?.[key]; if (!tgt || !Array.isArray(arr)) return;
    const from = arr.findIndex(x => x.id === id); if (from < 0) return;
    const [it] = arr.splice(from, 1); let to = arr.findIndex(x => x.id === tgt.dataset.id);
    if (to < 0) { arr.splice(from, 0, it); return; }
    arr.splice(to + (after ? 1 : 0), 0, it);
    if (arr.indexOf(it) !== from) { App.touch(); App.render(); }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});

/* ---------- Описание ---------- */
function bioHtml(c) {
  const b = c.bio, p = 'bio.';
  const sm = (k, n) => `<label><span class="lbl">${n}</span>${fld(p + k, b[k], '', '—')}</label>`;
  const big = (k, n, ph = '') => `<label><span class="lbl">${n}</span>${area(p + k, b[k], ph)}</label>`;
  return `<section class="blk bio">
    <div class="bio-photo">
      <button class="bp-frame" data-act="portrait" title="Загрузить фото">${c.portrait ? `<img src="${c.portrait}" alt="">` : `<span class="pt-empty">${ic('camera')}<small>Загрузить фото</small></span>`}</button>
      ${c.portrait ? `<button class="ph-add bp-del" data-act="portrait-del">${ic('x')}Убрать фото</button>` : ''}
    </div>
    <div class="bio-main">
      <div class="bio-sm">${sm('age', 'Возраст')}${sm('height', 'Рост')}${sm('weight', 'Вес')}${sm('eyes', 'Глаза')}${sm('skin', 'Кожа')}${sm('hair', 'Волосы')}</div>
      <label><span class="lbl">Цель</span>${fld(p + 'goal', b.goal, '', 'Чего персонаж хочет добиться')}</label>
      <div class="bio-g2">${big('appearance', 'Внешность', 'Как выглядит, чем запоминается')}${big('backstory', 'Предыстория', 'Откуда родом, что привело к приключениям')}</div>
      <div class="bio-g4">${big('traits', 'Черты характера')}${big('ideals', 'Идеалы')}${big('bonds', 'Привязанности')}${big('flaws', 'Слабости')}</div>
      <div class="bio-g2">${big('allies', 'Союзники и организации')}${big('notes', 'Заметки')}</div>
    </div>
  </section>`;
}

/* выбор владений из готового списка */
function profPicker(anchor, k) {
  const c = App.cur, list = c.profs[k];
  const { p } = popover(anchor, 'pk profp', () => `
    <div class="pk-h">${PROF_NAMES[k]}</div>
    <div class="pk-body">${PRESETS[k].map(([g, xs]) => `<div class="stk-g">${g}</div><div class="pk-chips">${xs.map(x => `<button class="pk-chip${list.includes(x) ? ' on' : ''}" data-x="${esc(x)}">${list.includes(x) ? ic('check') : ''}${esc(x)}</button>`).join('')}</div>`).join('')}
      ${list.filter(x => !PRESETS[k].some(([, xs]) => xs.includes(x))).length ? `<div class="stk-g">Свои</div><div class="pk-chips">${list.filter(x => !PRESETS[k].some(([, xs]) => xs.includes(x))).map(x => `<button class="pk-chip on" data-x="${esc(x)}">${ic('check')}${esc(x)}</button>`).join('')}</div>` : ''}
    </div>
    <div class="pk-new"><input id="pf-new" placeholder="Своё: впишите и Enter"><button data-add="1">${ic('plus')}</button></div>`,
  (e, { redraw }) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x != null) { const x = b.dataset.x; c.profs[k] = c.profs[k].includes(x) ? c.profs[k].filter(y => y !== x) : [...c.profs[k], x]; }
    else if (b.dataset.add) { const v = $('#pf-new', p).value.trim(); if (v && !c.profs[k].includes(v)) c.profs[k].push(v); }
    else return;
    App.touch(); App.renderKeepPop(); redraw();
    if (b.dataset.add) $('#pf-new', p)?.focus();
  });
  p.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'pf-new') { e.preventDefault(); $('[data-add]', p).click(); } };
}

/* ================= обновление вычисляемого без перерисовки ================= */
function refresh() {
  const c = App.cur, R = calc(c), root = $('#sheet');
  App.R = R;
  for (const el of $$('[data-ov]', root)) {
    const k = el.dataset.ov, fmt = el.dataset.fmt, a = R.auto[k], o = c.ov[k];
    const f = v => fmt === 'sign' && typeof v === 'number' ? sg(v) : (v ?? '');
    const d = R.fx?.[k] || 0, sfx = R.fxs?.[k] || '';
    el.placeholder = f(typeof a === 'number' ? a + d : a && sfx ? a + sfx : a);
    el.classList.toggle('fxon', !!sfx);
    if (!sfx) el.classList.toggle('fxon', !!d); el.classList.toggle('fxdn', d < 0);
    if (d) el.dataset.fxt = `С эффектами: ${d > 0 ? '+' : ''}${d}`;
    if (document.activeElement !== el) el.value = o != null ? f(typeof o === 'number' ? o + d : o + sfx) : '';
    el.classList.toggle('man', o != null);
    el.title = o != null ? `Вписано вручную. Формула дала бы ${f(a) || '—'}. Очистите поле, чтобы вернуть формулу.` : (formulaOf(k) || (k.startsWith('hit_') ? 'Попадание: модификатор + бонус мастерства + магический бонус' : k.startsWith('dmg_') ? 'Урон: кость + модификатор + магический бонус' : ''));
    if (d || sfx) el.title += (el.title ? '\n' : '') + `Эффекты: ${sfx || ((d > 0 ? '+' : '') + d)}${R.fxBy?.[k] ? ` (${R.fxBy[k].join(', ')})` : ''}`;
  }
  // значения-кнопки бросков (модификатор, спасбросок, навык): только показ, правится значение характеристики
  for (const el of $$('[data-rv]', root)) { const k = el.dataset.rv, d = R.fx?.[k] || 0; el.textContent = sg(rollVal(R, k)); el.classList.toggle('fxon', !!d); el.closest('.ab-mod')?.classList.toggle('fxon', !!d); }
  const hpMax = R.val.hpmax, cur = c.hp.cur ?? hpMax, tmp = num(c.hp.temp) || 0;
  const curIn = $('[data-k="hp.cur"]', root);
  if (curIn) { curIn.placeholder = hpMax; if (document.activeElement !== curIn) curIn.value = c.hp.cur ?? ''; }
  const bar = (k, pct) => { const e = $(`[data-bar="${k}"]`, root); if (e) e.style.width = clamp(pct, 0, 100) + '%'; };
  Anim.hpWatch(c, cur, tmp);
  // пока печатают в поле хитов, полоска стоит; двигается после Enter или щелчка мимо поля
  const typing = document.activeElement?.matches?.('[data-k="hp.cur"],[data-k="hp.temp"],[data-ov="hpmax"]');
  if (!typing) {
    const hpPct = cur / hpMax * 100;
    bar('hp', hpPct); bar('hpghost', hpPct); bar('tmp', tmp / hpMax * 100);
    const hb = $('.hp-bar', root); if (hb) hb.dataset.lv = hpPct > 50 ? 'hi' : hpPct > 25 ? 'mid' : 'low';
    $('.hpb', root)?.classList.toggle('low', cur <= hpMax / 4);
    // 0 хитов: череп, тёмные края, спасброски от смерти
    const down = hpMax > 0 && cur <= 0, d = c.death || { s: 0, f: 0 }, st = d.f >= 3 ? 'dead' : d.s >= 3 ? 'stable' : 'dying';
    const hpb = $('.hpb', root);
    if (hpb) { hpb.classList.toggle('down', down); hpb.dataset.ds = down ? st : ''; }
    $('.ds-box', root)?.classList.toggle('on', down);
    const put = (k, v) => { const e = $(`[data-out="${k}"]`, root); if (e) e.textContent = v; };
    if (down) {
      put('downst', { dead: 'Мёртв', stable: 'Стабилизирован', dying: 'При смерти' }[st]);
      put('downds', st === 'dying' ? `успехи ${d.s} из 3 · провалы ${d.f} из 3` : st === 'stable' ? 'без сознания, 1 хит через 1к4 часа' : 'три провала спасброска');
    }
  }
  const nx = R.nextXp, xp = num(c.xp) || 0;
  bar('xp', nx ? (xp - R.prevXp) / (nx - R.prevXp) * 100 : 100);
  const out = (k, v) => { const e = $(`[data-out="${k}"]`, root); if (e) e.textContent = v; };
  out('sdc', R.val.sdc); out('satk', sg(R.val.satk));
  // скорость под эффектом: в поле — итог (зелёный/красный), при правке — своё значение
  { const sp = $('[data-k="speed"]', root), d = R.fx.speed || 0;
    if (sp && document.activeElement !== sp) { sp.value = d ? R.val.speed : (c.speed ?? ''); sp.classList.toggle('fxon', !!d); sp.classList.toggle('fxdn', d < 0); sp.title = d ? `С эффектами: ${R.val.speed} (своё ${num(c.speed) || 30}). Щёлкните, чтобы изменить своё` : ''; } }
  // таймер рядом с изменённым параметром: сколько ходов ещё действует
  for (const el of $$('[data-fxt]', root)) {
    const k = el.dataset.fxt, es = (c.effects || []).filter(e => (e.mods || []).some(m => m.k === k)), d = R.fx?.[k] || 0;
    const lefts = es.map(e => e.left).filter(x => x != null), t = lefts.length ? fxDurText({ left: Math.min(...lefts) }) : es.length ? fxDurText(es[0]) || '' : '';
    el.innerHTML = es.length && t ? `${ic('hourglass')}${t}` : '';
    el.classList.toggle('dn', d < 0); el.title = es.length ? 'Временно: ' + es.map(e => `${e.name}${fxDurText(e) ? ' (' + fxDurText(e) + ')' : ''}`).join(', ') : '';
  }
  // шкала этапа: от порога текущего уровня до порога следующего
  { const out = (k, v) => { const e = $(`[data-out="${k}"]`, root); if (e) e.innerHTML = v; };
    const pv = R.prevXp, n = x => x.toLocaleString('ru'), got = Math.max(0, xp - pv), need = nx ? nx - pv : 0;
    out('xpl', `<i>Ур. ${R.lvl}</i>${n(pv)}`);
    out('xpr', nx ? `<i>Ур. ${R.lvl + 1}</i>${n(nx)}` : '<i>Ур. 20</i>максимум');
    out('xpm', nx ? (xp >= nx ? `<b>Хватает на ${R.lvl + 1} уровень</b>` : `<b>${n(got)}</b> из ${n(need)} · ${Math.floor(got / need * 100)}%`) : `<b>${n(xp)}</b>`);
    $('.xpb', root)?.classList.toggle('full', !!nx && xp >= nx); }
  // кнопка видна всегда (можно повысить по вехам без опыта); когда опыта хватает — светится
  const lu = $('[data-act="lvlup"]', root);
  if (lu) { const ready = !!(nx && xp >= nx); lu.hidden = R.lvl >= 20; lu.classList.toggle('ready', ready); lu.title = ready ? 'Опыта хватает на следующий уровень' : 'Повысить уровень без опыта (по вехам)'; }
  const hdT = R.val.hdtotal, used = clamp(num(c.hd.used) || 0, 0, hdT);
  out('hdleft', hdT - used);
  const hp = $('[data-pips="hd"]', root);
  if (hp) hp.innerHTML = pips(Math.min(hdT, 20), hdT - used, 'hd', '', 'dia');
  const load = c.items.reduce((s, i) => s + (num(i.w) || 0) * (num(i.qty) || 0), 0);
  out('load', +load.toFixed(2));
  if (typeof fxRefresh === 'function') fxRefresh(c, R, root);
  bar('load', load / (R.val.carry || 1) * 100);
  $('[data-bar="load"]', root)?.classList.toggle('over', load > R.val.carry);
}

/* ================= ввод ================= */
function setPath(c, path, v) {
  const ps = path.split('.');
  let o = c;
  for (let i = 0; i < ps.length - 1; i++) {
    const k = ps[i];
    o = Array.isArray(o) ? (o.find(x => x.id === k) ?? o[k]) : o[k];
    if (o == null) return;
  }
  o[ps[ps.length - 1]] = v;
}
function onInput(e) {
  const el = e.target, c = App.cur;
  if (el.dataset.ov != null) {
    const k = el.dataset.ov, raw = el.value.trim();
    if (el.dataset.ovs) { if (raw) c.ov[k] = raw; else delete c.ov[k]; }
    else { const n = num(raw); if (raw === '' || isNaN(n)) delete c.ov[k]; else c.ov[k] = n; }
  } else if (el.dataset.k) {
    const t = el.dataset.t;
    let v = t === 'b' ? el.checked : el.value;
    if (t === 'n') { const n = num(v); v = v.trim() === '' || isNaN(n) ? (el.dataset.k === 'hp.cur' ? null : '') : n; }
    setPath(c, el.dataset.k, v);
    if (el.dataset.k === 'name') App.drawChars();
  } else return;
  if (el.tagName === 'TEXTAREA') grow(el);
  App.touch();
  refresh();
}
// поля, от которых зависит разметка: перерисовка после завершения ввода
function onChange(e) {
  const el = e.target, k = el.dataset.k || '';
  if (el.tagName === 'SELECT' || el.type === 'checkbox' || /^slots\.\d+\.max$|\.max$|^level$|\.qty$/.test(k)) App.render();
}
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

/* ================= действия ================= */
const byId = (arr, id) => arr.find(x => x.id === id);
// преимущество и помеха вместе гасят друг друга (по правилам — сколько бы их ни было)
function rollAdvMix(e, extra) {
  const l = [e.shiftKey ? 'adv' : (e.ctrlKey || e.altKey || e.metaKey) ? 'dis' : '', ...extra].filter(Boolean);
  const a = l.includes('adv'), d = l.includes('dis');
  return a && !d ? 'adv' : d && !a ? 'dis' : '';
}
const ACTS = {
  async portrait() {
    const f = await pickFile('image/*'); if (!f) return;
    try { App.cur.portrait = await readImage(f, 1200); App.cur.ptPos = { cx: .5, cy: .5, z: 1 }; App.touch(); App.render(); } catch { toast('Не удалось прочитать картинку'); }
  },
  'portrait-del'() { App.snap('Фото убрано'); App.cur.portrait = ''; },
  insp() { App.cur.inspiration = !App.cur.inspiration; },
  save(b) { const s = App.cur.saves; s[b.dataset.v] = s[b.dataset.v] ? 0 : 1; },
  skill(b) { const s = App.cur.skills; s[b.dataset.v] = ((s[b.dataset.v] || 0) + 1) % 3; },
  exh(b) { const n = +b.dataset.n, c = App.cur; c.exhaustion = c.exhaustion === n ? n - 1 : n; },
  cond(b) { const c = App.cur, v = b.dataset.v; c.conditions = c.conditions.includes(v) ? c.conditions.filter(x => x !== v) : [...c.conditions, v]; },
  // проверка, спасбросок или навык: к20 + значение; Shift — преимущество, Ctrl/Alt — помеха; эффекты добавляют свои
  chk(b) {
    const mod = rollVal(App.R, b.dataset.k), e = CHK_EV;
    const auto = typeof edAutoDis === 'function' ? edAutoDis(App.cur, b.dataset.k) : '';
    const adv = rollAdvMix(e, [auto && 'dis', fxAdv(App.R, b.dataset.k)]);
    const r1 = 1 + Math.floor(Math.random() * 20), r2 = adv ? 1 + Math.floor(Math.random() * 20) : 0;
    const keep = adv === 'adv' ? Math.max(r1, r2) : adv === 'dis' ? Math.min(r1, r2) : r1;
    const dice = [{ f: 20, r: keep }]; if (adv) dice.push({ f: 20, r: keep === r1 ? r2 : r1, col: '#55525c' });
    const xd = fxRollDice(App.R, b.dataset.k);
    Anim.dice(b.dataset.n, [...dice, ...xd.dice], mod, keep + mod + xd.sum, [adv && `${adv === 'adv' ? 'преимущество' : 'помеха'}: ${r1} и ${r2}`, xd.text && 'эффекты ' + xd.text].filter(Boolean).join(' · '));
    return 'keep';
  },
  'death-roll'() {
    const c = App.cur, d = c.death ||= { s: 0, f: 0 }, r = 1 + Math.floor(Math.random() * 20);
    App.snap('Спасбросок от смерти');
    let note;
    if (r === 20) { c.hp.cur = 1; c.death = { s: 0, f: 0 }; note = 'приходит в себя: 1 хит'; }
    else if (r === 1) { d.f = Math.min(3, d.f + 2); note = 'два провала'; }
    else if (r >= 10) { d.s = Math.min(3, d.s + 1); note = d.s >= 3 ? 'успех · стабилизирован' : 'успех'; }
    else { d.f = Math.min(3, d.f + 1); note = 'провал'; }
    if (c.death.f >= 3) note += ' · мёртв';
    App._undo && (App._undo.msg = `Спасбросок от смерти: ${r}, ${note}`);
    Anim.dice('Спасбросок от смерти', [{ f: 20, r }], 0, r, note);
  },
  ds(b) { const d = App.cur.death, n = +b.dataset.n; d.s = d.s === n ? n - 1 : n; },
  df(b) { const d = App.cur.death, n = +b.dataset.n; d.f = d.f === n ? n - 1 : n; },
  hd(b) { const c = App.cur, T = App.R.val.hdtotal, n = +b.dataset.n, left = T - (c.hd.used || 0); c.hd.used = T - (left === n ? n - 1 : n); },
  dmg() { const c = App.cur, a = Math.max(0, num($('#hp-amt').value) || 0), max = App.R.val.hpmax; let cur = c.hp.cur ?? max, t = num(c.hp.temp) || 0; const fromT = Math.min(t, a); t -= fromT; cur = Math.max(0, cur - (a - fromT)); c.hp.cur = cur; c.hp.temp = t; concHurt(c, a); },
  heal() { const c = App.cur, a = Math.max(0, num($('#hp-amt').value) || 0), max = App.R.val.hpmax; c.hp.cur = Math.min(max, (c.hp.cur ?? max) + a); if (c.hp.cur > 0) c.death = { s: 0, f: 0 }; },
  tab(b) { App.tab = b.dataset.v; Store.save('pg.tab', App.tab); },
  turn(b) { const t = App.cur.turn; t[b.dataset.v] = !t[b.dataset.v]; if (b.dataset.v === 'action') t.atkLeft = 0; },
  newturn() { const t = App.cur.turn; t.action = t.bonus = t.reaction = false; t.atkLeft = 0; t.round = (t.round || 1) + 1; const g = fxTick(App.cur); if (g.length) toast('Закончилось: ' + g.join(', ')); },
  round(b) { const t = App.cur.turn; t.round = Math.max(1, (t.round || 1) + +b.dataset.v); if (+b.dataset.v > 0) { const g = fxTick(App.cur); if (g.length) toast('Закончилось: ' + g.join(', ')); } },
  open(b) { const v = b.dataset.v; OPEN.has(v) ? OPEN.delete(v) : OPEN.add(v); },
  'slots-edit'() { OPEN.has('slots') ? OPEN.delete('slots') : OPEN.add('slots'); },
  slot(b) { const s = App.cur.slots[+b.dataset.l], n = +b.dataset.n, left = s.max - s.used; s.used = s.max - (left === n ? n - 1 : n); },
  'add-atk'() { const a = { id: uid(), name: '', ab: 'str', prof: true, magic: '', dice: '1к6', type: '', range: '', addMod: true }; App.cur.attacks.push(a); OPEN.add(a.id); App.focusNew = `attacks.${a.id}.name`; },
  'add-xdmg'(b) { const a = App.cur.attacks.find(x => x.id === b.dataset.v); if (!a) return; (a.extra ||= []).push({ id: uid(), dice: '1к6', type: 'огонь' }); App.focusNew = `attacks.${a.id}.extra.${a.extra.at(-1).id}.dice`; },
  'xdmg-sw'(b) { const x = App.cur.attacks.find(y => y.id === b.dataset.v)?.extra.find(y => y.id === b.dataset.n); if (!x) return 'keep'; if (x.off) delete x.off; else x.off = true; },
  'del-xdmg'(b) { const a = App.cur.attacks.find(x => x.id === b.dataset.v); if (a) a.extra = (a.extra || []).filter(x => x.id !== b.dataset.n); },
  rename(b) { EDIT.add(b.dataset.v); App.focusNew = ''; setTimeout(() => { const e = $(`[data-eid="${b.dataset.v}"]`); if (e) { e.focus(); e.select(); } }, 0); },
  'del-atk'(b) { App.snap('Атака удалена'); App.cur.attacks = App.cur.attacks.filter(x => x.id !== b.dataset.v); },
  'feat-pip'(b) { const f = byId(App.cur.features, b.dataset.v), max = num(f.max) || 0, n = +b.dataset.n, left = max - (f.used || 0); f.used = max - (left === n ? n - 1 : n); },
  'atk-active'(b) { const a = byId(App.cur.attacks, b.dataset.v); a.active = a.active === false; },
  'turn-menu'(b) { turnMenu(b, b.dataset.v); return 'keep'; },
  'coin-calc'(b) { coinCalc(b); return 'keep'; },
  'prof-pick'(b) { profPicker(b, b.dataset.v); return 'keep'; },
  'prof-del'(b) { const c = App.cur, k = b.dataset.v; c.profs[k] = c.profs[k].filter(x => x !== b.dataset.n); },
  do(b) {
    const c = App.cur, k = b.dataset.k, id = b.dataset.id, type = b.dataset.v;
    let msg = '';
    if (k === 'feat' || k === 'spell') App.snap('');
    if (k === 'spell') { const r = castSpell(c, byId(c.spells, id)); if (r === false) { App._undo = null; return; } msg = r; }
    else if (k === 'feat') { const f = byId(c.features, id), max = num(f.max) || 0; if (max) f.used = Math.min(max, (f.used || 0) + 1); msg = f.name + (f.roll ? ': ' + rollApply(c, f) : '') + (f.fx?.mods?.length ? ' · ' + fxAdd(c, f.name, f.fx, false, f.id).replace(/^[^:]*: /, '') : ''); }
    else if (k === 'item') { const i = byId(c.items, id); const pot = i.cat === 'potion'; if (!pot && itemAsk(i)) { itemMenu($(`[data-act="turn-menu"][data-v="${type}"]`) || b, i); return 'keep'; } App.snap(''); msg = pot ? itemDrink(c, i) : itemApply(c, i); }
    else if (k === 'atk' && atkBlocked(c)) { closePop(); toast(ATK_NO); return 'keep'; }
    else if (k === 'atk') { msg = 'Атака: ' + (byId(c.attacks, id)?.name || ''); if (type === 'action') { const n = atkSpend(c); if (n) msg += ' · ' + n; } }
    else msg = id;
    c.turn[type] = true;
    closePop();
    const tm = `${{ action: 'Действие', bonus: 'Бонусное', reaction: 'Реакция' }[type]}: ${msg}`;
    if (App._undo?.pending) App._undo.msg = tm; else toast(tm);
  },
  // попадание: Shift — преимущество, Ctrl — помеха; натуральная 20 — крит: следующий бросок урона этой атаки удваивает кости
  'roll-hit'(b) {
    if (atkBlocked(App.cur)) { toast(ATK_NO); return 'keep'; }
    const c = App.cur, a = byId(c.attacks, b.dataset.v), h = rollVal(App.R, 'hit_' + a.id), e = CHK_EV;
    const adv = rollAdvMix(e, [typeof edAutoDis === 'function' && edAutoDis(c, 'hit_') && 'dis', fxAdv(App.R, 'hit_' + a.id)]);
    const r1 = 1 + Math.floor(Math.random() * 20), r2 = adv ? 1 + Math.floor(Math.random() * 20) : 0, keep = adv === 'adv' ? Math.max(r1, r2) : adv === 'dis' ? Math.min(r1, r2) : r1;
    const dice = [{ f: 20, r: keep }]; if (adv) dice.push({ f: 20, r: keep === r1 ? r2 : r1, col: '#55525c' });
    c.turn.crit = keep === 20 ? a.id : '';
    const xd = fxRollDice(App.R, 'hit_' + a.id);
    const note = [atkSpend(c), adv && `${adv === 'adv' ? 'преимущество' : 'помеха'}: ${r1} и ${r2}`, xd.text && 'эффекты ' + xd.text, keep === 20 && 'КРИТ: урон с удвоенными костями', keep === 1 && 'промах'].filter(Boolean).join(' · ');
    Anim.dice(`${a.name}: попадание`, [...dice, ...xd.dice], h, keep + h + xd.sum, note);
    App.touch(); App.render(); return 'keep';
  },
  multi(b) { multiPicker(b); return 'keep'; },
  'roll-dmg'(b) {
    const a = byId(App.cur.attacks, b.dataset.v), main = App.R.val['dmg_' + a.id] || '';
    const crit = App.cur.turn.crit === a.id; if (crit) { App.cur.turn.crit = ''; App.touch(); }
    const dbl = t => crit ? String(t).replace(/(\d*)([кkdд])(\d+)/gi, (m, n, k, f) => (2 * (+n || 1)) + 'к' + f) : t;   // крит: кости вдвое, модификатор один раз
    const ex = xdmgOn(a), r = rollDice(dbl(main)), xs = ex.map(x => ({ x, r: rollDice(dbl(x.dice)) }));
    const total = r.total + xs.reduce((s, y) => s + y.r.total, 0);
    Anim.dice(`${a.name}: урон`, [...r.dice, ...xs.flatMap(y => y.r.dice.map(d => ({ ...d, col: DMG[y.x.type]?.col })))], r.mod, total, [a.type, ...xs.map(y => `${y.r.total} ${y.x.type}`)].filter(Boolean).join(' · '));
    return 'keep';
  },
  'feat-roll'(b) {
    const c = App.cur, f = byId(c.features, b.dataset.v), max = num(f.max) || 0;
    if (max && (f.used || 0) >= max) { toast(`${f.name}: заряды кончились`); return 'keep'; }
    App.snap('');
    if (max) f.used = (f.used || 0) + 1;
    if (['action', 'bonus', 'reaction'].includes(f.type)) c.turn[f.type] = true;
    App._undo.msg = `${f.name || 'Бросок'}: ${[f.roll && rollApply(c, f), f.fx?.mods?.length && fxAdd(c, f.name, f.fx, false, f.id).replace(/^[^:]*: /, 'эффект ')].filter(Boolean).join(' · ')}`;
  },
  'add-spell'() { const s = { id: uid(), name: '', lvl: 0, time: 'action', range: '', dur: '', conc: false, ritual: false, prep: true, desc: '' }; App.cur.spells.push(s); OPEN.add(s.id); App.focusNew = `spells.${s.id}.name`; },
  'del-spell'(b) { App.snap('Заклинание удалено'); App.cur.spells = App.cur.spells.filter(x => x.id !== b.dataset.v); },
  prep(b) { const s = byId(App.cur.spells, b.dataset.v), id = s.id; s.prep = s.prep === false; const on = s.prep; setTimeout(() => $(`#sheet .rune[data-v="${id}"]`)?.classList.add(on ? 'ign' : 'fade'), 0); },
  cast(b) { const c = App.cur; App.snap(''); const r = castSpell(c, byId(c.spells, b.dataset.v)); if (r === false) { App._undo = null; return; } App._undo.msg = 'Сотворено: ' + r; },
  'add-item'() { const i = { id: uid(), name: '', qty: 1, w: '', fav: false, eq: false, tags: TAGF ? [TAGF] : [], desc: '' }; App.cur.items.push(i); App.focusNew = `items.${i.id}.name`; },
  'del-item'(b) { App.snap('Предмет удалён'); App.cur.items = App.cur.items.filter(x => x.id !== b.dataset.v); },
  fav(b) { const i = byId(App.cur.items, b.dataset.v); i.fav = !i.fav; },
  equip(b) { const i = byId(App.cur.items, b.dataset.v); i.eq = !i.eq; },
  qty(b) { const i = byId(App.cur.items, b.dataset.v); i.qty = Math.max(0, (num(i.qty) || 0) + +b.dataset.n); },
  'chg-icon'(b) {
    const f = byId(App.cur.features, b.dataset.v), groups = [['По смыслу', Object.keys(CHG_CI).join(' ')], ...(typeof FI_GROUPS !== 'undefined' ? FI_GROUPS : [])];
    popover(b, 'stk', () => `<div class="pk-h">Значок зарядов «${esc(f.name || '')}»</div><div class="pk-body">${groups.map(([g, l]) => `<div class="stk-g">${g}</div><div class="stk-grid">${l.split(' ').map(k => `<button class="stk${chgIcon(f) === k ? ' on' : ''}" data-ci="${k}" title="${k}">${chgSvg(k)}</button>`).join('')}</div>`).join('')}</div>
      <div class="pk-foot"><button data-ci="">Подобрать по названию</button></div>`,
    (e, p) => { const x = e.target.closest('[data-ci]'); if (!x) return; f.chgIcon = x.dataset.ci; App.touch(); p.close(); App.render(); });
    return 'keep';
  },
  'ft-tagpick'(b) { const f = byId(App.cur.features, b.dataset.v); tagPicker(b, f, () => { App.touch(); App.render(); }, 'Теги особенности', FTags); return 'keep'; },
  tagpick(b) { const i = byId(App.cur.items, b.dataset.v); tagPicker(b, i, () => { App.touch(); App.render(); }); return 'keep'; },
  tagf(b) { TAGF = b.dataset.v; },
  tagman() { openTagManager(); return 'keep'; },
  'add-feat'() { const f = { id: uid(), name: '', lvl: num(App.cur.level) || 1, src: 'Класс', type: 'passive', max: '', used: 0, reset: 'long', desc: '' }; OPEN.add(f.id); App.cur.features.push(f); App.focusNew = `features.${f.id}.name`; },
  'del-feat'(b) { App.snap('Особенность удалена'); const c = App.cur, back = ftOff(c, byId(c.features, b.dataset.v)); c.features = c.features.filter(x => x.id !== b.dataset.v); if (back) App._undo.msg = 'Особенность удалена, ' + back; },
  'add-jr'() { const j = { id: uid(), date: new Date().toISOString().slice(0, 10), title: '', text: '' }; App.cur.journal.push(j); App.focusNew = `journal.${j.id}.title`; },
  'add-note'() { const n = { id: uid(), title: '', text: '' }; (App.cur.notes ||= []).unshift(n); App.focusNew = `notes.${n.id}.title`; },
  'del-note'(b) { App.snap('Заметка удалена'); App.cur.notes = (App.cur.notes || []).filter(x => x.id !== b.dataset.v); },
  'del-jr'(b) { App.snap('Запись удалена'); App.cur.journal = App.cur.journal.filter(x => x.id !== b.dataset.v); },
};
// сотворить: тратит ячейку (своего круга или выше) и действие нужного типа
function castSpell(c, s) {
  const l = num(s.lvl) || 0, free = l > 0 && spFreeLeft(s) > 0;
  let msg = s.name || 'Заклинание';
  if (free) { s.free.used = (num(s.free.used) || 0) + 1; msg += ', без ячейки' + (spFreeLeft(s) ? `, ещё так можно ${spFreeLeft(s)}` : ''); }
  else if (l > 0) {
    const slot = c.slots.slice(l - 1).find(x => x.max - x.used > 0);
    if (!slot) { toast(spellNoSlotText(c, s)); return false; }
    slot.used++;
    const k = c.slots.indexOf(slot) + 1;
    msg += k > l ? `, ячейка ${k} круга (ячеек ${l} круга нет)` : `, ячейка ${k} круга`;
  }
  if (['action', 'bonus', 'reaction'].includes(s.time || 'action')) c.turn[s.time || 'action'] = true;
  if (typeof edCastNote === 'function') msg += edCastNote(c, s, free);
  if (s.roll) msg += ': ' + rollApply(c, s);
  if (s.conc) msg += concStart(c, s);
  c.effects = c.effects.filter(e => e.sid !== s.id);  // повторное сотворение — счёт заново
  const selfFx = !s.fx?.mods?.length && !s.conc && /себя/i.test(s.range || '') && concRounds(s.dur) > 0 ? { dur: String(concRounds(s.dur)), mods: [{ k: 'note', v: s.dur }] } : null;
  const fx = s.fx?.mods?.length ? s.fx : selfFx;
  if (fx) { const m = fxAdd(c, s.name, fx, s.conc); if (m) { const e = c.effects[c.effects.length - 1]; e.sid = s.id; if (!selfFx) msg += ' · эффект ' + m.replace(/^[^:]*: /, ''); } }
  return msg;
}
function closePop() { if (!$('#pop').hidden) $('#pop')._close?.(); }

let CHK_EV = {};
document.addEventListener('click', e => { CHK_EV = { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey }; }, true);
const ROW_MAIN = '.it-main,.atk-main,.sp-main,.ft-main,.ca-main,.ci-main,.cs-main,.cr-main';
async function onClick(e) {
  const b = e.target.closest('[data-act]');
  // щелчок по пустому месту строки раскрывает её, как по названию
  if (!b) {
    const m = e.target.closest(ROW_MAIN);
    if (m && !e.target.closest('input,select,textarea,label,a,.pips,.qty')) {
      const id = m.dataset.row || m.querySelector('[data-act="open"]')?.dataset.v || (m.closest('.row')?.querySelector('[data-act="rename"]')?.dataset.v);
      if (id) { OPEN.has(id) ? OPEN.delete(id) : OPEN.add(id); App.render(); }
    }
    return;
  }
  if (b.disabled) return;
  const f = ACTS[b.dataset.act]; if (!f) return;
  const r = await f(b);
  if (r === 'keep') return;
  if (b.closest('#pop')) closePop();
  App.touch(); App.render();
}

/* особенности: группировка, замок, теги */
Object.assign(ACTS, {
  'ft-group'(b) { FT_GROUP = b.dataset.v; Store.save('pg.ftg', FT_GROUP); },
  'ft-perm-off'(b) { const f = byId(App.cur.features, b.dataset.v); if (!f) return 'keep'; App.snap(`«${f.name}» больше не меняет числа листа`); delete f.perm; },
  'ft-lock'(b) { const f = byId(App.cur.features, b.dataset.v); f.unlock = !f.unlock; if (!f.unlock) EDIT.delete(f.id); },
});

/* ---------- зрение: c.vision = { dark, blind, tremor, true } в футах ---------- */
// своё значение и от эффектов: берётся большее
const fxMerge = (own, fx) => { const v = { ...(own || {}) }; for (const k in fx || {}) v[k] = typeof fx[k] === 'boolean' ? v[k] || fx[k] : Math.max(num(v[k]) || 0, fx[k]); return v; };
const VISION = [['dark', 'Тёмное зрение', 'Тёмное'], ['blind', 'Слепое зрение', 'Слепое'], ['tremor', 'Чувство вибраций', 'Вибрации'], ['true', 'Истинное зрение', 'Истинное']];
function visionCell(c) {
  const v = fxMerge(c.vision, App.R?.vis), on = VISION.filter(([k]) => num(v[k]) > 0);
  const first = on[0], more = on.length - 1;
  return `<button class="vis-c" data-act="vision" title="${on.length ? esc(on.map(([k, n]) => `${n} ${v[k]} фт`).join(', ')) : 'Особое зрение: тёмное, слепое, истинное, чувство вибраций'}">
    <b>${first ? num(v[first[0]]) : '—'}${more > 0 ? `<i>+${more}</i>` : ''}</b><span>${first ? first[2] + ' зр.' : 'Зрение'}</span></button>`;
}
function visionPicker(anchor) {
  const c = App.cur; c.vision ||= {};
  popover(anchor, 'pk visp', () => `<div class="pk-h">Зрение и чувства</div><div class="pk-body">
    ${VISION.map(([k, n]) => { const r = num(c.vision[k]) || 0; return `<div class="vp-row${r ? ' on' : ''}"><b>${n}</b>
      <span class="vp-r">${[0, 10, 30, 60, 120].map(x => `<button class="${r === x ? 'on' : ''}" data-vk="${k}" data-vr="${x}">${x || 'нет'}</button>`).join('')}<input data-vin="${k}" value="${r && ![10, 30, 60, 120].includes(r) ? r : ''}" placeholder="своё" inputmode="numeric"></span></div>`; }).join('')}
    <p class="vp-note">Дальность в футах. Тёмное зрение — во тьме как в тусклом свете, без цветов.</p></div>`,
  (e, p) => { const b = e.target.closest('[data-vk]'); if (!b) return; c.vision[b.dataset.vk] = +b.dataset.vr; App.touch(); p.redraw(); refresh(); swapIn($('#sheet .vis-c'), visionCell(c)); });
  $('#pop').oninput = e => { const k = e.target.dataset.vin; if (!k) return; c.vision[k] = Math.max(0, Math.trunc(num(e.target.value) || 0)); App.touch(); swapIn($('#sheet .vis-c'), visionCell(c)); };
}
const htmlEl = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
// обновить элемент на месте (кнопка-якорь открытого окна не теряется)
const swapIn = (el, h) => { if (!el) return; const n = htmlEl(h); el.className = n.className; el.title = n.title; el.innerHTML = n.innerHTML; };

/* ---------- мировоззрение из двух частей: порядок, затем мораль ---------- */
const AL_LAW = [['L', 'Законный', 'Законно'], ['N', 'Нейтральный', 'Нейтрально'], ['C', 'Хаотичный', 'Хаотично']];
const AL_MOR = [['G', 'Добрый', 'добрый', 'добрая'], ['N', 'Нейтральный', 'нейтральный', 'нейтральная'], ['E', 'Злой', 'злой', 'злая']];
function alignText(l, m, fem) {
  if (!l || !m) return '';
  if (l === 'N' && m === 'N') return fem ? 'Нейтральная' : 'Нейтральный';
  const L = AL_LAW.find(x => x[0] === l)[2], M = AL_MOR.find(x => x[0] === m)[fem ? 3 : 2];
  return `${L}-${M}`;
}
function alignParse(t) {
  t = String(t || '').toLowerCase();
  const fem = /(ая|ное)$/.test(t.trim());
  if (/^нейтральн(ый|ая)$/.test(t.trim()) || /истинно/.test(t)) return { l: 'N', m: 'N', fem };
  const l = /^законн/.test(t) ? 'L' : /^хаотичн/.test(t) ? 'C' : /^нейтральн/.test(t) ? 'N' : '';
  const m = /добр/.test(t) ? 'G' : /зл/.test(t) ? 'E' : /-нейтральн/.test(t) ? 'N' : '';
  return { l, m, fem };
}
function alignPicker(anchor) {
  const c = App.cur, st = alignParse(c.alignment);
  const set = () => { const t = alignText(st.l, st.m, st.fem); if (t) { c.alignment = t; App.touch(); anchor.textContent = t; anchor.classList.remove('empty'); } };
  popover(anchor, 'pk alp', () => `<div class="pk-h">Мировоззрение</div><div class="pk-body">
    <div class="stk-g">1. Отношение к порядку</div><div class="al-row">${AL_LAW.map(([k, n]) => `<button class="${st.l === k ? 'on' : ''}" data-al="l" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="stk-g">2. Мораль</div><div class="al-row">${AL_MOR.map(([k, n]) => `<button class="${st.m === k ? 'on' : ''}" data-al="m" data-v="${k}"${st.l ? '' : ' disabled'}>${n}</button>`).join('')}</div>
    <div class="al-foot"><span class="seg"><button class="${st.fem ? '' : 'on'}" data-al="g" data-v="">он</button><button class="${st.fem ? 'on' : ''}" data-al="g" data-v="1">она</button></span>
      <b>${esc(alignText(st.l, st.m, st.fem) || '—')}</b><button class="icon" data-al="x" title="Очистить">${ic('trash')}</button></div></div>`,
  (e, p) => {
    const b = e.target.closest('[data-al]'); if (!b || b.disabled) return;
    const k = b.dataset.al;
    if (k === 'l') { st.l = b.dataset.v; } else if (k === 'm') { st.m = b.dataset.v; } else if (k === 'g') { st.fem = !!b.dataset.v; }
    else if (k === 'x') { st.l = st.m = ''; c.alignment = ''; App.touch(); anchor.textContent = 'Выбрать'; anchor.classList.add('empty'); }
    set(); p.redraw(); if (k === 'm') setTimeout(() => p.close(), 250);
  });
}
Object.assign(ACTS, {
  vision(b) { visionPicker(b); return 'keep'; },
  align(b) { alignPicker(b); return 'keep'; },
});

/* ---------- тип действия и заряды по умолчанию у умений из библиотеки ----------
   Умение с ограниченным числом использований получает подходящий тип (Ярость — бонусное, Дикий облик — действие…),
   а не «пассивное». Известные умения 5e 2014 — по таблице (тип, сколько раз, когда восстанавливается),
   прочие — по тексту («бонусным действием», «реакцией», «действием»). Срабатывает один раз (f.auto),
   дальше тип и заряды правит игрок. */
const FT_MOD = (c, a) => Math.floor(((num(c.ab?.[a]) || 10) - 10) / 2);
const FT_KNOWN = {
  'Ярость': { t: 'bonus' },
  'Второе дыхание': { t: 'bonus', max: () => 1, r: 'short' },
  'Всплеск действий': { t: 'free', max: l => (l >= 17 ? 2 : 1), r: 'short' },
  'Упорный': { t: 'free', max: l => (l >= 17 ? 3 : l >= 13 ? 2 : 1), r: 'long' },
  'Божественное чувство': { t: 'action', max: (l, c) => 1 + Math.max(0, FT_MOD(c, 'cha')), r: 'long' },
  'Наложение рук': { t: 'action' },
  'Божественная кара': { t: 'passive' }, 'Боевой стиль': { t: 'passive' }, 'Предмет договора': { t: 'passive' }, 'Искусный исследователь': { t: 'passive' }, 'Первичный спутник': { t: 'passive' }, 'Спутник следопыта': { t: 'passive' },
  'Божественный канал': { t: 'action', max: (l, c) => (/жрец/i.test(c.cls || '') ? (l >= 18 ? 3 : l >= 6 ? 2 : 1) : 1), r: 'short' },
  'Дикий облик': { t: 'action', max: () => 2, r: 'short' },
  'Вдохновение барда': { t: 'bonus', max: (l, c) => Math.max(1, FT_MOD(c, 'cha')), r: l => (l >= 5 ? 'short' : 'long') },
  'Ци': { t: 'bonus', max: l => l, r: 'short' },
  'Источник магии': { t: 'bonus', max: l => l, r: 'long' },
  'Удача': { t: 'free', max: () => 1, r: 'short' },
  'Божественное вмешательство': { t: 'action', max: () => 1, r: 'long' },
  'Магическое восстановление': { t: 'other', max: () => 1, r: 'long' },
  'Естественное восстановление': { t: 'other', max: () => 1, r: 'long' },
  'Песнь клинка': { t: 'bonus', max: () => 2, r: 'short' },
  'Природная завеса': { t: 'bonus', max: l => 2 + Math.floor((l - 1) / 4), r: 'long' },
  'Гнев бури': { t: 'reaction', max: (l, c) => Math.max(1, FT_MOD(c, 'wis')), r: 'long' },
  'Фейское присутствие': { t: 'action', max: () => 1, r: 'short' },
  'Туманное исчезновение': { t: 'reaction', max: () => 1, r: 'short' },
  'Проблеск гениальности': { t: 'reaction', max: (l, c) => Math.max(1, FT_MOD(c, 'int')), r: 'long' },
  'Боевое превосходство': { t: 'other', max: l => (l >= 15 ? 6 : l >= 7 ? 5 : 4), r: 'short' },
};
const FT_LIMIT = /(коротк\S*|продолжительн\S*|длительн\S*) отдых|раз в день|число раз, равное|количество раз, равное/i;
function ftGuessType(desc) {
  // только начало текста и не списки вариантов (стили боя, предметы договора и т.п.)
  if (/\n### /.test(desc || '')) return '';
  const t = String(desc || '').slice(0, 450);
  const m = t.match(/(бонусн\S* действи\S*|реакци\S*|действием)[^.]{0,50}?(можете|может)|(можете|может)[^.]{0,60}?(бонусн\S* действи\S*|реакци\S*|действием)|(совершается|совершая|тратя|потратив) (бонусн\S* действи\S*|действие)/i);
  if (!m) return '';
  const w = (m[1] || m[4] || m[6] || '').toLowerCase();
  return /^бонусн/.test(w) ? 'bonus' : /^реакц/.test(w) ? 'reaction' : 'action';
}
function ftAutoTypes(c) {
  const l = num(c.level) || 1;
  for (const f of c.features || []) {
    // заряды, выставленные здесь, растут с уровнем (Ци, Всплеск действий…)
    if (f.autoMax && f.autoL !== l) { const k = FT_KNOWN[f.name.trim()]; if (k?.max) { f.max = k.max(l, c); if (typeof k.r === 'function') f.reset = k.r(l); } f.autoL = l; }
    // виды 2024: заряды по бонусу мастерства и кости по уровню, f.grow = { max: 'pb', roll: [[уровень, «1к10»], …] }
    if (f.grow && f.grow.l !== l) { if (f.grow.max === 'pb') f.max = Math.ceil(l / 4) + 1; const r = f.grow.roll?.filter(x => x[0] <= l).at(-1); if (r) f.roll = r[1]; f.grow.l = l; }
    if (!f.libId || f.auto) continue;
    f.auto = 1;
    if (f.type && f.type !== 'passive') continue;
    const base = String(f.name || '').replace(/^[^:]+:\s*/, '').trim();
    const k = FT_KNOWN[f.name.trim()] || FT_KNOWN[base];
    const desc = String(f.desc || '').replace(/^\d+-й уровень\.\s*/, '');
    if (k) {
      f.type = k.t;
      if (k.max && !num(f.max)) { f.max = k.max(l, c); f.autoMax = 1; f.autoL = l; }
      if (k.r) f.reset = typeof k.r === 'function' ? k.r(l) : k.r;
    } else if (num(f.max) > 0 || FT_LIMIT.test(desc)) {
      const t = ftGuessType(desc); if (t) f.type = t;
    }
  }
}

/* ---------- калькулятор опыта: прибавить или отнять введённое ---------- */
function xpCalc(anchor) {
  const c = App.cur; let amt = '';
  const nx = () => XP_TABLE.find(x => x > (num(c.xp) || 0));
  const apply = sgn => {
    const v = Math.trunc(num(amt) || 0); if (!v) return;
    const was = num(c.xp) || 0, now = Math.max(0, was + sgn * v);
    App.snap(`Опыт ${sgn > 0 ? '+' : '−'}${v.toLocaleString('ru')}: ${now.toLocaleString('ru')}`);
    c.xp = now;
    const R = calc(c); if (R.nextXp && now >= R.nextXp && was < R.nextXp) App._undo.msg += ` · хватает на ${R.lvl + 1} уровень`;
    closePop(); App.touch(); App.render();
  };
  popover(anchor, 'pk xpc', () => {
    const v = Math.trunc(num(amt) || 0), cur = num(c.xp) || 0;
    return `<div class="pk-h">Опыт</div>
    <div class="pk-body">
      <input id="xpc-in" value="${esc(amt)}" placeholder="Сколько опыта" inputmode="numeric" autocomplete="off">
      <div class="xpc-q">${[50, 100, 200, 450, 700, 1100].map(q => `<button data-xq="${q}">+${q}</button>`).join('')}</div>
      <p class="xpc-pv">${v ? `${cur.toLocaleString('ru')} → <b>${(cur + v).toLocaleString('ru')}</b>${nx() && cur + v >= nx() ? ' · новый уровень' : ''}` : `Сейчас ${cur.toLocaleString('ru')}${nx() ? `, до следующего уровня ${(nx() - cur).toLocaleString('ru')}` : ''}`}</p>
      <div class="xpc-b"><button data-xa="-1">${ic('minus')}Отнять</button><button class="primary" data-xa="1">${ic('plus')}Прибавить</button></div>
    </div>`;
  }, (e, p) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.xq) { amt = String((Math.trunc(num(amt) || 0)) + +b.dataset.xq); p.redraw(); $('#xpc-in')?.focus(); }
    else if (b.dataset.xa) apply(+b.dataset.xa);
  });
  const pop = $('#pop');
  pop.oninput = e => { if (e.target.id !== 'xpc-in') return; amt = e.target.value.replace(/[^\d]/g, ''); const pos = e.target.selectionStart; const pv = $('.xpc-pv', pop), v = Math.trunc(num(amt) || 0), cur = num(c.xp) || 0; if (pv) pv.innerHTML = v ? `${cur.toLocaleString('ru')} → <b>${(cur + v).toLocaleString('ru')}</b>${nx() && cur + v >= nx() ? ' · новый уровень' : ''}` : `Сейчас ${cur.toLocaleString('ru')}`; void pos; };
  pop.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'xpc-in') apply(1); };
  setTimeout(() => $('#xpc-in')?.focus(), 0);
}
ACTS['xp-calc'] = b => { xpCalc(b); return 'keep'; };

/* ---------- другие скорости: c.speeds = { swim, climb, fly, burrow, hover } в футах; видны только заданные ---------- */
const SPEEDS = [['swim', 'Плавание', 'wave', 'плав.'], ['climb', 'Лазание', 'mountain', 'лаз.'], ['fly', 'Полёт', 'feather', 'полёт'], ['burrow', 'Копание', 'cave', 'коп.']];
function speedXHtml(c) {
  const v = fxMerge(c.speeds, App.R?.spd), on = SPEEDS.filter(([k]) => num(v[k]) > 0);
  return `<button class="spd-x${on.length ? '' : ' none'}" data-act="speeds" title="${on.length ? esc(on.map(([k, n]) => `${n} ${v[k]} фт${k === 'fly' && v.hover ? ' (парение)' : ''}`).join(', ')) : 'Плавание, лазание, полёт, копание'}">${on.length ? on.map(([k, , i]) => `<i>${ic(i)}${num(v[k])}</i>${k === 'fly' && v.hover ? `<i class="spd-hvi" title="Парение">${ic('wind')}</i>` : ''}`).join('') : `${ic('plus')}ещё`}</button>`;
}
function speedPicker(anchor) {
  const c = App.cur; c.speeds ||= {};
  const walk = () => num(c.speed) || 30;
  const upd = () => { App.touch(); swapIn($('#sheet .spd-x'), speedXHtml(c)); };
  popover(anchor, 'pk visp spdp', () => `<div class="pk-h">Скорости</div><div class="pk-body">
    ${SPEEDS.map(([k, n, i]) => { const r = num(c.speeds[k]) || 0, w = walk(), h = Math.floor(w / 2); return `<div class="vp-row${r ? ' on' : ''}"><b>${ic(i)}${n}</b>
      <span class="vp-r"><button class="${!r ? 'on' : ''}" data-sk="${k}" data-sv="0">нет</button><button class="${r === h ? 'on' : ''}" data-sk="${k}" data-sv="${h}" title="Половина скорости ходьбы">${h}</button><button class="${r === w ? 'on' : ''}" data-sk="${k}" data-sv="${w}" title="Равна скорости ходьбы">${w}</button><input data-sin="${k}" value="${r && r !== w && r !== h ? r : ''}" placeholder="своё" inputmode="numeric"></span></div>`; }).join('')}
    <label class="spd-hv"><input type="checkbox" data-shv="1"${c.speeds.hover ? ' checked' : ''}>${ic('wind')}<span>Парение: не падает, если скорость полёта стала 0</span></label>
    <p class="vp-note">В футах. Без особой скорости лазание и плавание стоят 2 фута за каждый фут.</p></div>`,
  (e, p) => { const b = e.target.closest('[data-sk]'); if (!b) return; c.speeds[b.dataset.sk] = +b.dataset.sv; p.redraw(); upd(); });
  const pop = $('#pop');
  pop.oninput = e => { const k = e.target.dataset.sin; if (!k) return; const v = c.speeds[k] = Math.max(0, Math.trunc(num(e.target.value) || 0)); $$(`[data-sk="${k}"]`, pop).forEach(b => b.classList.toggle('on', +b.dataset.sv === v)); e.target.closest('.vp-row')?.classList.toggle('on', !!v); upd(); };
  pop.onchange = e => { if (e.target.dataset.shv) { c.speeds.hover = e.target.checked; upd(); } };
}
ACTS.speeds = b => { speedPicker(b); return 'keep'; };
