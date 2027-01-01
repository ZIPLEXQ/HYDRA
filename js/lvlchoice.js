/* Выборы при повышении уровня (данные dnd.su, 5e 2014).
   Что требует выбора игрока на новом уровне:
   • подкласс (когда приходит уровень архетипа/пути/домена…);
   • увеличение характеристик: +2 к одной или +1 к двум (не выше 20), либо черта;
   • варианты из списка: боевой стиль, метамагия, предмет договора, таинственные воззвания (по таблице колдуна),
     боевые приёмы мастера боевых искусств;
   • компетентность: два навыка с владением (плут 1/6, бард 3/10, эксперт);
   • заклинания: новые известные заговоры и заклинания (по таблице класса), +2 в книгу волшебника, тайны магии барда;
   • прочие умения нового уровня, где в тексте есть «выберите» — поле «Ваш выбор».
   Выбранные варианты становятся отдельными особенностями (закрыты замком), «контейнер» с полным списком не добавляется. */
'use strict';

// варианты из текста: «### Название» или абзацы «Название. Текст»
function lcParseOpts(desc) {
  const t = String(desc || ''), cap = n => /^[А-ЯЁ\s,-]+$/.test(n) ? n[0] + n.slice(1).toLowerCase() : n;
  const h = t.split(/\n### /).slice(1).map(b => { const i = b.indexOf('\n'); return { name: cap((i < 0 ? b : b.slice(0, i)).trim()), desc: (i < 0 ? '' : b.slice(i)).trim() }; }).filter(o => o.name);
  if (h.length >= 3) return h;
  return t.split(/\n{2,}/).map(p => p.match(/^([А-ЯЁ][^.!?\n]{2,44})\.\s+([\s\S]+)/)).filter(Boolean).filter(m => m[1].split(/\s+/).length <= 6).map(m => ({ name: m[1].trim(), desc: m[2].trim() }));
}
const lcCol = (k, re, lvl) => { const i = k?.table?.cols.findIndex(h => re.test(h)); if (i == null || i < 0) return 0; return num(String(k.table.rows[lvl - 1]?.[i] || '').replace(/[^\d]/g, '')) || 0; };
const lcDelta = (k, re, nl) => Math.max(0, lcCol(k, re, nl) - (nl > 1 ? lcCol(k, re, nl - 1) : 0));
const lcMaxSpell = (k, nl) => { const row = k.slots && k.slots[nl - 1]; if (row) { let m = 0; row.forEach((n, i) => { if (n > 0) m = i + 1; }); return m; } const pk = k.pactSlots && k.pactSlots[nl - 1]; return pk ? pk.lvl : 0; };
const lcReq = d => { const m = String(d).match(/Требование:\s*(\d+)-й уровень/); return m ? +m[1] : 0; };

function lvlChoices(c, k, sb, nl) {
  if (!k) return [];
  const out = [], have = new Set(c.features.map(f => f.libId).filter(Boolean)), lowK = libLow(k.name);
  const feats = [...k.features.filter(f => f.lvl === nl).map(f => [f, 'Класс']), ...(sb ? sb.features.filter(f => f.lvl === nl).map(f => [f, 'Подкласс']) : [])];
  const opt = (id, title, from, n, opts) => { opts = opts.filter(o => !have.has(k.id + '|opt|' + o.name)); if (n > 0 && opts.length) out.push({ id, kind: 'opt', title, from, n: Math.min(n, opts.length), opts }); };
  const handled = new Set(), container = new Set();   // handled — без заметки; container — не добавлять как особенность
  // подкласс
  // уровень подкласса: самый частый первый уровень умений подклассов (Воин 3, Жрец 1, Друид 2…)
  const fl = {}; (k.subclasses || []).forEach(s => { const v = Math.min(...s.features.map(f => f.lvl)); if (isFinite(v)) fl[v] = (fl[v] || 0) + 1; });
  const subL = +Object.entries(fl).sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
  if (!sb && k.subclasses?.length && nl >= subL && subL)
    out.push({ id: 'sub', kind: 'sub', title: 'Подкласс', k, opts: k.subclasses.map(s => ({ id: s.id, name: s.name, desc: s.intro || '' })) });
  // увеличение характеристик
  if (k.features.some(f => f.lvl === nl && /^Увеличение характеристик/i.test(f.name))) out.push({ id: 'asi', kind: 'asi', title: 'Увеличение характеристик' });
  // 2024: стили боя — черты категории «Боевой стиль», варианты метамагии и т.п. — во вкладках класса (k.options)
  const e24 = c.edition === '2024';
  const kOpts = re => { const o = (k.options || []).find(x => re.test(x.name)); return o ? lcParseOpts(o.desc) : []; };
  const featOpts = cat => (typeof edFeats === 'function' ? edFeats(cat, nl) : []).map(x => ({ name: x.name, desc: x.desc, F: x }));   // F — черта библиотеки: прибавка и постоянные числа
  for (const [f, src] of feats) {
    const nm = f.name.trim();
    if (/^Боевой стиль/i.test(nm)) { handled.add(nm); container.add(nm); const o = lcParseOpts(f.desc); opt('style', 'Боевой стиль', nm, 1, o.length >= 3 ? o : featOpts('fighting_style')); }
    else if (/^Метамагия/i.test(nm)) { handled.add(nm); container.add(nm); const o = lcParseOpts(f.desc); opt('meta', 'Метамагия', nm, 2, o.length >= 3 ? o : kOpts(/метамаги/i)); }
    else if (/^Эпический дар/i.test(nm) && e24) { handled.add(nm); container.add(nm); opt('boon', 'Эпический дар', nm, 1, featOpts('epic_boon')); }
    else if (/^Оружейное мастерство/i.test(nm) && e24) { handled.add(nm); const W = (window.LIB24?.weapons || []).filter(w => w.mastery && !(c.mastery || []).includes(w.name)); const n = lcCol(k, /Оружейное мастерство/i, nl) || 2; out.push({ id: 'wm', kind: 'opt', title: 'Оружейное мастерство', from: nm, n: Math.min(n - (c.mastery || []).length, W.length), opts: W.map(w => ({ name: w.name, desc: `${w.mastery}: ${window.LIB24.mastery[w.mastery] || ''}` })) }); if (out.at(-1).n <= 0) out.pop(); }
    else if (/^Предмет договора/i.test(nm)) { handled.add(nm); container.add(nm); opt('pact', 'Предмет договора', nm, 1, lcParseOpts(f.desc)); }
  }
  // метамагия на 10 и 17 у чародея
  if (lowK === 'чародей' && (nl === 10 || nl === 17) && !out.some(x => x.id === 'meta')) { const f = k.features.find(x => /^Метамагия/i.test(x.name)); if (f) { const o = lcParseOpts(f.desc); opt('meta', e24 ? 'Метамагия: ещё варианты' : 'Метамагия: ещё вариант', f.name, e24 ? 2 : 1, o.length >= 3 ? o : kOpts(/метамаги/i)); } }
  // 2024: оружейное мастерство растёт по таблице (без отдельного умения на уровне)
  if (e24 && !out.some(x => x.id === 'wm')) { const d = lcDelta(k, /Оружейное мастерство/i, nl); const W = (window.LIB24?.weapons || []).filter(w => w.mastery && !(c.mastery || []).includes(w.name)); if (d && W.length) out.push({ id: 'wm', kind: 'opt', title: 'Оружейное мастерство: ещё оружие', n: Math.min(d, W.length), opts: W.map(w => ({ name: w.name, desc: `${w.mastery}: ${window.LIB24.mastery[w.mastery] || ''}` })) }); }
  // воззвания колдуна — по таблице
  const inv = lcDelta(k, /воззвани/i, nl);
  if (inv) { const o = (k.options || []).find(x => /воззвани/i.test(x.name)); if (o) { handled.add('Таинственные воззвания'); opt('inv', 'Таинственные воззвания', 'Таинственные воззвания', inv, lcParseOpts(o.desc).filter(x => lcReq(x.desc) <= nl)); } }
  // боевые приёмы мастера боевых искусств
  if (sb && /мастер боевых искусств|^мастер боя$/i.test(sb.name)) { const n = { 3: 3, 7: 2, 10: 2, 15: 2 }[nl]; const o = (k.options || []).find(x => /приём/i.test(x.name)); if (n && o) { handled.add('Боевое превосходство'); handled.add('Дополнительные боевые приёмы'); opt('man', 'Боевые приёмы', 'Боевые приёмы', n, lcParseOpts(o.desc.startsWith('### ') ? o.desc : o.desc.split(/\n### /)[0])); } }
  // компетентность
  const exp = feats.some(([f]) => /^Компетентность$/i.test(f.name.trim())) || (!e24 && ((lowK === 'плут' && nl === 6) || (lowK === 'бард' && nl === 10)));
  if (exp) { handled.add('Компетентность'); out.push({ id: 'exp', kind: 'exp', title: 'Компетентность', n: 2 }); }
  // заклинания
  const maxL = lcMaxSpell(k, nl), cl = lowK;
  const cants = lcDelta(k, /^(известные )?заговоры/i, nl);
  let spells = lcDelta(k, /(известные|подготовленные) заклинания/i, nl);   // 2024: все заклинатели готовят — новые по столбцу «Подготовленные»
  if (cl === 'волшебник' && nl > 1) spells = 2;
  if (cants) out.push({ id: 'cant', kind: 'spell', title: 'Новые заговоры', n: cants, lvMin: 0, lvMax: 0, cls: cl });
  if (spells && maxL) out.push({ id: 'spell', kind: 'spell', title: cl === 'волшебник' ? 'Заклинания в книгу' : 'Новые заклинания', n: spells, lvMin: 1, lvMax: maxL, cls: cl });
  if (!e24 && cl === 'бард' && [10, 14, 18].includes(nl)) { handled.add('Тайны магии'); out.push({ id: 'sec', kind: 'spell', title: 'Тайны магии (любой класс)', n: 2, lvMin: 0, lvMax: maxL, cls: '' }); }
  // прочее с выбором — заметка
  for (const [f, src] of feats) {
    const nm = f.name.trim();
    if (handled.has(nm) || libIsMeta(f) || !/выберите|на ваш выбор|по вашему выбору|выбираете/i.test(f.desc || '')) continue;
    out.push({ id: 'note|' + nm, kind: 'note', title: nm, desc: f.desc, src });
  }
  out.handled = container;
  return out;
}

/* ---------- вывод карточек выбора ---------- */
// черта 2024, выбранная на этом шаге, и что в ней ещё выбирает игрок (ftChips в js/edition.js); st.ftp — выбор по шагам
const lcFeat = (ch, v, c = App.cur) => typeof ftPut !== 'function' ? null : ch.kind === 'asi' ? (c.edition === '2024' && v?.feat?.trim() ? edFeatByName(v.feat.trim()) : null) : ch.kind === 'opt' && ch.n === 1 && v?.[0] ? ch.opts.find(o => o.name === v[0])?.F : null;
const lcFeatP = (ch, F, st, c = App.cur) => { const A = st.ftp ||= {}; return A[ch.id]?.id === F.id ? A[ch.id] : (A[ch.id] = { id: F.id, ...ftStart(c, F) }); };
const lcFeatRow = (ch, v, st, c) => { const F = lcFeat(ch, v, c); if (!F) return ''; const h = ftChips(c, F, lcFeatP(ch, F, st, c), x => `data-lc="${ch.id}" data-o="ftp:${x}"`), a = (F.perm || []).map(fxPermText).join(', '); return h || a ? `<div class="ft-pick">${h}${a ? `<p>В лист само попадёт: ${esc(a)}</p>` : ''}</div>` : ''; };
const lcFeatText = (ch, v, st) => { const F = lcFeat(ch, v), p = F && st.ftp?.[ch.id]; return p?.id === F?.id ? [...(p?.up || []).filter(a => a !== '-').map(a => ABN[a].s + ' +1'), ...(p?.res || [])].map(x => ', ' + x).join('') : ''; };
// full — в мастере повышения: полный текст выбранного (подкласс, варианты, заклинания, умение с выбором)
const lcFull = (name, desc, extra = '') => `<div class="lc-full"><div class="lc-fh"><b>${esc(name)}</b>${extra}</div><div class="lu-txt">${libText(desc || '') || '<p>Описания нет.</p>'}</div></div>`;
function lcHtml(ch, st, c, full = false) {
  const v = st.ch[ch.id];
  const head = (done, cnt = '') => `<div class="lc-h"><i class="lc-dot${done ? ' ok' : ''}"></i><b>${esc(ch.title)}</b>${cnt ? `<small>${cnt}</small>` : ''}</div>`;
  if (ch.kind === 'sub') {
    const pick = ch.opts.find(o => o.id === v);
    // в мастере повышения — тот же зал подклассов с плитками, что и в «Библиотеке»
    if (full && ch.k && typeof libSubHall === 'function') {
      const sb = ch.k.subclasses.find(s => s.id === v);
      return `<div class="lc lu-hall" style="--cc:${libArt(ch.k)[1]}">${head(!!v, v ? 'нажмите ещё раз, чтобы снять' : 'выберите один')}
        ${sb ? `<div class="lu-hall-pv">${libSubPreview(ch.k, sb).replace('<span class="lc-pv-hint">Нажмите на плитку, чтобы выбрать</span>', '')}</div>` : '<p class="lc-d">Выберите подкласс: его описание и умения появятся здесь и на следующих шагах.</p>'}
        <div class="lu-hall-g">${libSubHall(ch.k, ch.k.subclasses.filter(s => ch.opts.some(o => o.id === s.id)), v, s => `data-lc="${ch.id}" data-o="${esc(s.id)}"`)}</div>
        ${sb ? lcFull(sb.name, sb.intro) : ''}</div>`;
    }
    return `<div class="lc">${head(!!v)}<div class="lc-opts">${ch.opts.map(o => `<button class="lc-o${v === o.id ? ' on' : ''}" data-lc="${ch.id}" data-o="${esc(o.id)}" title="${esc(o.desc.slice(0, 300))}">${esc(o.name)}</button>`).join('')}</div>${full ? (pick ? lcFull(pick.name, pick.desc) : '<p class="lc-d">Выберите подкласс: его описание и умения появятся здесь и на следующих шагах.</p>') : pick?.desc ? `<p class="lc-d">${esc(pick.desc.slice(0, 260))}${pick.desc.length > 260 ? '…' : ''}</p>` : ''}</div>`;
  }
  if (ch.kind === 'asi') {
    const a = v || { pts: {}, feat: '' }, used = Object.values(a.pts).reduce((x, y) => x + y, 0);
    return `<div class="lc">${head(used === 2 || !!a.feat.trim(), a.feat.trim() ? 'черта' : `очков ${used} из 2`)}
      <div class="lc-asi${a.feat.trim() ? ' off' : ''}">${ABILS.map(x => { const sc = num(c.ab[x.k]) || 10, p = a.pts[x.k] || 0; return `<button class="lc-ab${p ? ' on' : ''}" data-lc="asi" data-o="${x.k}"${(used >= 2 && !p) || sc + p >= 20 && !p ? ' disabled' : ''}><span>${x.s}</span><b>${sc + p}</b>${p ? `<i>+${p}</i>` : ''}</button>`; }).join('')}
        <button class="icon lc-rs" data-lc="asi" data-o="" title="Сбросить">${ic('refresh')}</button></div>
      <label class="lc-feat"><span>или черта</span><input data-lcin="asi" value="${esc(a.feat)}" placeholder="Название черты" autocomplete="off"${c.edition === '2024' && typeof edFeats === 'function' ? ' list="lc-f24"' : ''}></label>
      ${c.edition === '2024' && typeof edFeats === 'function' ? `<datalist id="lc-f24">${edFeats('general', num(c.level) + 1).map(f => `<option value="${esc(f.name)}">${esc(f.req || '')}</option>`).join('')}</datalist>${(f => f ? `<p class="lc-d">${esc(f.desc.replace(/\n+/g, ' ').slice(0, 280))}…</p>` : '')(a.feat.trim() && edFeatByName(a.feat.trim()))}${lcFeatRow(ch, a, st, c)}` : ''}</div>`;
  }
  if (ch.kind === 'opt') {
    const sel = v || [], last = ch.opts.find(o => o.name === sel[sel.length - 1]);
    return `<div class="lc">${head(sel.length === ch.n, `${sel.length} из ${ch.n}`)}<div class="lc-opts">${ch.opts.map(o => { const on = sel.includes(o.name); return `<button class="lc-o${on ? ' on' : ''}" data-lc="${ch.id}" data-o="${esc(o.name)}"${!on && sel.length >= ch.n ? ' disabled' : ''} title="${esc(o.desc.slice(0, 320))}">${esc(o.name)}</button>`; }).join('')}</div>
      ${full ? (sel.map(n => ch.opts.find(o => o.name === n)).filter(Boolean).map(o => lcFull(o.name, o.desc)).join('') || '<p class="lc-d">Нажмите на вариант, чтобы выбрать его и прочитать полный текст.</p>')
        : last ? `<p class="lc-d"><b>${esc(last.name)}.</b> ${esc(last.desc.slice(0, 280))}${last.desc.length > 280 ? '…' : ''}</p>` : ''}${lcFeatRow(ch, sel, st, c)}</div>`;
  }
  if (ch.kind === 'exp') {
    const sel = v || [], prof = SKILLS.filter(s => (c.skills[s.k] || 0) === 1);
    return `<div class="lc">${head(sel.length === ch.n, `${sel.length} из ${ch.n}`)}<div class="lc-opts">${prof.map(s => { const on = sel.includes(s.k); return `<button class="lc-o${on ? ' on' : ''}" data-lc="exp" data-o="${s.k}"${!on && sel.length >= ch.n ? ' disabled' : ''}>${s.n}</button>`; }).join('') || '<p class="lc-d">Нет навыков с владением без компетентности.</p>'}</div>
      <p class="lc-d">Бонус мастерства удваивается для выбранных навыков.</p></div>`;
  }
  if (ch.kind === 'spell') {
    const sel = v || [], q = libLow(st.q[ch.id] || ''), known = new Set(c.spells.map(s => libLow(s.name)));
    const list = LIB.spells.filter(s => s.lvl >= ch.lvMin && s.lvl <= ch.lvMax && (!ch.cls || (s.classes || []).includes(ch.cls)) && !known.has(libLow(s.name)) && (!q || libLow(s.name).includes(q)))
      .sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name, 'ru'));
    return `<div class="lc">${head(sel.length === ch.n, `${sel.length} из ${ch.n}${ch.lvMax ? ` · до ${ch.lvMax} круга` : ''}`)}
      <input class="lc-q" data-lcq="${ch.id}" value="${esc(st.q[ch.id] || '')}" placeholder="Поиск по названию" autocomplete="off">
      ${sel.length ? `<div class="lc-sel">${sel.map(id => { const s = LIB.spells.find(x => x.id === id); return `<button class="lc-o on" data-lc="${ch.id}" data-o="${id}">${s.lvl || '✦'} · ${esc(s.name)} ${ic('x')}</button>`; }).join('')}</div>` : ''}
      <div class="lc-list">${list.slice(0, 120).map(s => { const on = sel.includes(s.id); return `<button class="lc-sp${on ? ' on' : ''}" data-lc="${ch.id}" data-o="${s.id}"${!on && sel.length >= ch.n ? ' disabled' : ''} title="${esc((s.desc || '').slice(0, 260))}"><span class="lv" style="--rh:${runeHue(s.lvl)}">${s.lvl || '✦'}</span>${esc(s.name)}<small>${esc(s.school || '')}</small></button>`; }).join('') || '<p class="lc-d">Ничего не найдено.</p>'}</div>
      ${full ? sel.map(id => LIB.spells.find(x => x.id === id)).filter(Boolean).map(s => lcFull(s.name, s.desc, `<small>${s.lvl ? s.lvl + ' круг' : 'заговор'}${s.school ? ' · ' + esc(s.school) : ''}</small>`)).join('') : ''}</div>`;
  }
  return `<div class="lc">${head(!!(v || '').trim())}${full ? `<div class="lu-txt">${libText(ch.desc)}</div>` : `<p class="lc-d">${esc(String(ch.desc).replace(/\n+/g, ' ').slice(0, 300))}${ch.desc.length > 300 ? '…' : ''}</p>`}
    <input class="lc-note" data-lcin="${esc(ch.id)}" value="${esc(v || '')}" placeholder="Ваш выбор" autocomplete="off"></div>`;
}

/* щелчок по варианту: true — нужно перерисовать */
function lcClick(b, st, chs, c) {
  const ch = chs.find(x => x.id === b.dataset.lc); if (!ch) return false;
  const o = b.dataset.o;
  if (o.startsWith('ftp:')) { const F = lcFeat(ch, st.ch[ch.id], c); if (F) ftPick(F, lcFeatP(ch, F, st, c), o.slice(4)); return !!F; }
  if (ch.kind === 'sub') st.ch.sub = st.ch.sub === o ? '' : o;
  else if (ch.kind === 'asi') {
    const a = st.ch.asi ||= { pts: {}, feat: '' };
    if (!o) a.pts = {};
    else { const used = Object.values(a.pts).reduce((x, y) => x + y, 0), sc = (num(c.ab[o]) || 10) + (a.pts[o] || 0); if (used < 2 && sc < 20) a.pts[o] = (a.pts[o] || 0) + 1; else delete a.pts[o]; }
  } else { const sel = st.ch[ch.id] ||= []; const i = sel.indexOf(o); i >= 0 ? sel.splice(i, 1) : sel.length < ch.n && sel.push(o); }
  return true;
}
const lcLeft = (chs, st) => chs.filter(ch => { const v = st.ch[ch.id], F = lcFeat(ch, v); if (F && ftMiss(App.cur, F, lcFeatP(ch, F, st)).length) return true; if (ch.kind === 'sub') return !v; if (ch.kind === 'asi') return !v || (Object.values(v.pts).reduce((x, y) => x + y, 0) < 2 && !v.feat.trim()); if (ch.kind === 'note') return !(v || '').trim(); return (v || []).length < ch.n; }).length;

/* ---------- применение выборов ---------- */
function lcApply(c, k, chs, st, nl) {
  let n = 0;
  const feat = (name, desc, key, src = 'Класс', lvl = nl) => { if (c.features.some(f => f.libId === key)) return; c.features.push({ id: uid(), libId: key, name, lvl, src, type: 'passive', max: '', used: 0, reset: 'long', desc }); n++; };
  for (const ch of chs) {
    const v = st.ch[ch.id]; if (!v || (Array.isArray(v) && !v.length)) continue;
    if (ch.kind === 'sub') {
      const s = k.subclasses.find(x => x.id === v); if (!s) continue;
      c.subclass = s.name;
      s.features.filter(f => f.lvl <= nl && !libIsMeta(f)).forEach(f => feat(f.name, `${f.lvl}-й уровень.\n\n${f.desc || ''}`, s.id + '|' + f.name, 'Подкласс', f.lvl));
    } else if (ch.kind === 'asi') {
      if (v.feat.trim()) {
        const F = lcFeat(ch, v, c), key = 'feat|' + v.feat.trim(), pre = `Черта, взятая на ${nl}-м уровне вместо увеличения характеристик.`;
        if (!F) feat(v.feat.trim(), pre, key, 'Черта');
        else { ftPut(c, F, lcFeatP(ch, F, st, c), { libId: c.features.some(f => f.libId === key) ? key + '|' + nl : key, lvl: nl, pre }); n++; }
      }
      else for (const a in v.pts) c.ab[a] = Math.min(20, (num(c.ab[a]) || 10) + v.pts[a]);
    } else if (ch.id === 'wm') { c.mastery = [...new Set([...(c.mastery || []), ...v])]; n += v.length; }
    else if (ch.kind === 'opt') {
      for (const name of v) { const o = ch.opts.find(x => x.name === name), key = k.id + '|opt|' + name; if (o?.F && typeof ftPut === 'function') { if (!c.features.some(f => f.libId === key)) { ftPut(c, o.F, ch.n === 1 ? lcFeatP(ch, o.F, st, c) : null, { libId: key, name: `${ch.title.replace(/:.*$/, '')}: ${o.name}`, src: 'Класс', lvl: nl }); n++; } } else if (o) feat(`${ch.title.replace(/:.*$/, '')}: ${o.name}`, o.desc, k.id + '|opt|' + o.name); }
    } else if (ch.kind === 'exp') v.forEach(s => { c.skills[s] = 2; });
    else if (ch.kind === 'spell') v.forEach(id => { const L = LIB.spells.find(x => x.id === id); if (L) c.spells.push(libSpellToSheet(L)); });
    else if (ch.kind === 'note') { const f = c.features.find(x => x.name === ch.title && x.libId?.endsWith('|' + ch.title)); if (f) f.desc = `Ваш выбор: ${v.trim()}\n\n${f.desc || ''}`; }
  }
  return n;
}
