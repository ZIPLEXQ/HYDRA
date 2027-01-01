/* Повышение уровня: кнопка появляется, когда опыта хватает.
   Окно-мастер по шагам: хиты (среднее или бросок), затем каждое новое умение с полным текстом, выборы рядом со своим умением, итог.
   Выброшенное значение хранится в c.hpGain[уровень] — по нему считается максимум хитов (core.js). */
'use strict';

function lvlLibClass(c) {
  if (typeof LIB === 'undefined' || !LIB.classes || typeof libLow !== 'function') return {};
  const k = LIB.classes.find(x => libLow(x.name) === libLow(c.cls || '') || (x.alias || []).some(a => libLow(a) === libLow(c.cls || '')));   // 2024: «Изобретатель» → «Артефактор»
  const sb = k && k.subclasses.find(s => libLow(s.name) === libLow(c.subclass || ''));
  return { k, sb };
}

function openLevelUp() {
  const c = App.cur, R = App.R, lvl = R.lvl, nl = lvl + 1;
  if (nl > 20) return;
  const die = num(c.hd.die) || 8, con = num(R.val.mod_con) || 0, avg = die / 2 + 1;   // прирост (кость + Тел.) не меньше 1
  const { k, sb } = lvlLibClass(c);
  const meta = f => typeof libIsMeta === 'function' && libIsMeta(f);
  const all = k ? [...k.features.filter(f => f.lvl === nl).map(f => [f, 'Класс · ' + k.name]), ...(sb ? sb.features.filter(f => f.lvl === nl).map(f => [f, 'Подкласс · ' + sb.name]) : [])] : [];
  const feats = all.filter(([f]) => !meta(f)).map(([f]) => f.name);
  const st = { mode: 'avg', roll: 0, lib: !!k, ch: {}, q: {}, pg: 0, det: {} };
  // выборы; подкласс, выбранный в этом же окне, добавляет свои (например, боевые приёмы мастера)
  const base = k ? lvlChoices(c, k, sb, nl) : [];
  let chs = base, chSub = '';
  const syncChs = () => {
    if (!k || (st.ch.sub || '') === chSub) return;
    chSub = st.ch.sub || ''; const s = chSub && k.subclasses.find(x => x.id === chSub);
    if (!s) { chs = base; return; }
    const all = lvlChoices(c, k, s, nl), ex = all.filter(ch => !base.some(b => b.id === ch.id));
    chs = [...base, ...ex]; chs.handled = new Set([...(base.handled || []), ...(all.handled || [])]);
  };
  const gain = () => Math.max(1, (st.mode === 'roll' ? st.roll : avg) + con);
  const sgn = n => (n < 0 ? ' − ' : ' + ') + Math.abs(n);
  const txt = t => (typeof libText === 'function' ? libText(t) : `<p>${esc(t || '')}</p>`);

  // страницы мастера: хиты → (подкласс и его умения) → умения уровня по одному, выбор рядом со своим умением → прочие выборы → итог
  const pages = () => {
    const P = [{ t: 'hp', name: 'Хиты' }];
    if (!st.lib || !k) return P;
    const used = new Set();
    const link = f => { const n = f.name.trim(); return chs.find(ch => !used.has(ch) && (ch.from === n || ch.id === 'note|' + n || (ch.kind === 'asi' && /^Увеличение характеристик/i.test(n)) || (ch.kind === 'exp' && /^Компетентность/i.test(n)) || (ch.id === 'man' && /^(Боевое превосходство|Дополнительные боевые приёмы)/i.test(n)))); };
    const put = (f, src) => { const ch = link(f); if (ch) { used.add(ch); P.push({ t: 'ch', ch, f, name: ch.title }); } else if (!meta(f)) P.push({ t: 'feat', f, src, name: f.name }); };
    const sub = chs.find(ch => ch.kind === 'sub');
    if (sub) {
      used.add(sub); P.push({ t: 'ch', ch: sub, name: 'Подкласс' });
      const s = st.ch.sub && k.subclasses.find(x => x.id === st.ch.sub);
      if (s) s.features.filter(f => f.lvl <= nl).forEach(f => put(f, 'Подкласс · ' + s.name));
    }
    for (const [f, src] of all) put(f, src);
    chs.filter(ch => !used.has(ch)).forEach(ch => P.push({ t: 'ch', ch, name: ch.title }));
    P.push({ t: 'sum', name: 'Итог' });
    return P;
  };
  const chDone = ch => !lcLeft([ch], st);

  const hpPage = () => `<div class="lu-sec"><div class="lu-h">Хиты · кость к${die}, Телосложение ${sg(con)}${con < 0 ? ' · прирост не меньше 1' : ''}</div>
      <div class="lu-opts">
        <button class="lu-opt${st.mode === 'avg' ? ' on' : ''}" data-lu="avg"${st.roll ? ' disabled' : ''}><b>Среднее</b><span>${avg}${sgn(con)}</span><em>+${Math.max(1, avg + con)}</em></button>
        <button class="lu-opt lu-r${st.mode === 'roll' ? ' on' : ''}" data-lu="roll"${st.roll ? ' disabled' : ''}><b>${st.roll ? 'Выпало' : 'Бросить к' + die}</b>
          ${st.roll ? `<span>${st.roll}${sgn(con)}</span><em>+${gain()}</em>` : `<span class="lu-die">${ic('d20')}</span><em>?</em>`}</button>
      </div>
      <p class="lu-note">${st.roll ? 'Бросок сделан, переигрывать нельзя.' : 'Бросок может дать больше или меньше среднего. Выбрав бросок, отменить его нельзя.'}</p>
    </div>
    ${k ? `<label class="lu-lib"><input type="checkbox" id="lu-lib"${st.lib ? ' checked' : ''}><span><b>Из библиотеки: ${esc(k.name)}${sb ? ' · ' + esc(sb.name) : ''}</b>
      <small>${feats.length ? 'Новые умения: ' + feats.map(esc).join(', ') : 'Новых умений на этом уровне нет'}${chs.length ? `. Нужно выбрать: ${chs.length}` : ''}. Дальше каждое умение откроется с полным текстом.</small></span></label>` : ''}`;

  const featPage = p => `<div class="lu-ph"><small>${esc(p.src)} · ${p.f.lvl}-й уровень</small><h3>${esc(p.name)}</h3></div>
    <div class="lu-txt">${txt(p.f.desc) || '<p>Описания нет.</p>'}</div>`;

  const chPage = (p, i) => {
    const intro = p.f && p.ch.kind !== 'note' ? String(p.f.desc || '').split(/\n### /)[0].trim() : '';
    return `<div class="lu-ph"><small>Выбор · ${nl}-й уровень${p.f ? ' · ' + esc(p.f.name) : ''}</small><h3>${esc(p.ch.title)}</h3></div>
      ${intro ? `<div class="lu-det${st.det[i] ? ' open' : ''}"><button class="lu-dt" data-lu="det" data-i="${i}">${ic('down')}Текст умения «${esc(p.f.name)}»</button>${st.det[i] ? `<div class="lu-txt">${txt(intro)}</div>` : ''}</div>` : ''}
      ${lcHtml(p.ch, st, c, true)}`;
  };

  const sumPage = P => {
    const rows = P.filter(p => p.t !== 'hp' && p.t !== 'sum').map(p => {
      if (p.t === 'feat') return `<li><i class="lc-dot ok"></i><b>${esc(p.name)}</b><small>${esc(p.src.split(' · ')[0])}</small></li>`;
      const v = st.ch[p.ch.id], ok = chDone(p.ch);
      let what = '';
      if (p.ch.kind === 'sub') what = k.subclasses.find(s => s.id === v)?.name || '';
      else if (p.ch.kind === 'asi') what = v?.feat?.trim() ? 'черта: ' + v.feat.trim() + lcFeatText(p.ch, v, st) : Object.entries(v?.pts || {}).map(([a, n]) => `${ABILS.find(x => x.k === a).s} +${n}`).join(', ');
      else if (p.ch.kind === 'exp') what = (v || []).map(s => SKILLS.find(x => x.k === s)?.n).join(', ');
      else if (p.ch.kind === 'spell') what = (v || []).map(id => LIB.spells.find(x => x.id === id)?.name).join(', ');
      else if (p.ch.kind === 'note') what = v || '';
      else what = (v || []).join(', ') + lcFeatText(p.ch, v, st);
      return `<li><i class="lc-dot${ok ? ' ok' : ''}"></i><b>${esc(p.ch.title)}</b><small>${esc(what) || 'не выбрано'}</small></li>`;
    });
    return `<div class="lu-ph"><small>Итог</small><h3>Уровень ${nl}</h3></div>
      <ul class="lu-sum"><li><i class="lc-dot ok"></i><b>Хиты</b><small>+${gain()} к максимуму${st.mode === 'roll' ? ' (бросок)' : ''}</small></li>${rows.join('')}</ul>`;
  };

  const draw = () => {
    syncChs();
    const P = pages(); st.pg = clamp(st.pg, 0, P.length - 1);
    const p = P[st.pg], last = st.pg === P.length - 1, left = st.lib ? lcLeft(chs, st) : 0;
    const dot = (q, i) => `<button class="lu-st${i === st.pg ? ' on' : ''}${q.t === 'ch' && chDone(q.ch) ? ' ok' : ''}${q.t === 'ch' && !chDone(q.ch) ? ' need' : ''}" data-lu="go" data-i="${i}" title="${esc(q.name)}"></button>`;
    const body = p.t === 'hp' ? hpPage() : p.t === 'feat' ? featPage(p) : p.t === 'ch' ? chPage(p, st.pg) : sumPage(P);
    return `<div class="mbox lvlbox"><div class="lu-body">
      <div class="lu-top${st.pg ? ' sm' : ''}"><span class="lu-from">${lvl}</span><span class="lu-arr">${ic('chev')}</span><span class="lu-to">${nl}</span><small>уровень${c.cls ? ' · ' + esc(c.cls) : ''}</small></div>
      ${P.length > 1 ? `<div class="lu-steps">${P.map(dot).join('')}<small>${st.pg + 1} из ${P.length}</small></div>` : ''}
      ${body}
    </div>
    <div class="lu-foot">${last && left ? `<small class="lu-left">Не выбрано: ${left}. Можно повысить и так, недостающее добавите вручную.</small>` : ''}<button data-x="1">Отмена</button>${st.pg ? `<button data-lu="prev">${ic('chev', 'i lu-back')}Назад</button>` : ''}${last
      ? `<button class="primary" data-lu="ok"${st.mode === 'roll' && !st.roll ? ' disabled' : ''}>${ic('plus')}Повысить до ${nl}</button>`
      : `<button class="primary" data-lu="next"${p.t === 'hp' && st.mode === 'roll' && !st.roll ? ' disabled' : ''}>Далее${ic('chev')}</button>`}</div>
  </div>`;
  };
  let M;
  const rd = (top = false) => { const bd = $('#modal .lu-body'), y = top ? 0 : bd?.scrollTop || 0, f = document.activeElement, fk = f?.dataset?.lcq || f?.dataset?.lcin, pos = f?.selectionStart;
    M.redraw(); const nb = $('#modal .lu-body'); if (nb) nb.scrollTop = y;
    if (fk) { const el = $(`#modal [data-lcq="${fk}"],#modal [data-lcin="${fk}"]`); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} } } };
  M = modal(draw, (e, { close }) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.x) return close();
    if (b.dataset.lc) { if (lcClick(b, st, chs, c)) rd(); return; }
    const v = b.dataset.lu;
    if (v === 'avg') { st.mode = 'avg'; rd(); }
    else if (v === 'roll') {
      st.mode = 'roll'; st.roll = 1 + Math.floor(Math.random() * die);
      Anim.dice(`Кости хитов, ${nl} уровень`, [{ f: die, r: st.roll }], con, Math.max(1, st.roll + con), 'к максимуму хитов');
      rd();
      const em = $('.lu-opt.lu-r em'); if (em) { em.style.animationDelay = Anim.diceT[0] * .7 + 'ms'; em.classList.add('lu-pop'); }
    }
    else if (v === 'next') { st.pg++; rd(true); }
    else if (v === 'prev') { st.pg--; rd(true); }
    else if (v === 'go') { st.pg = +b.dataset.i; rd(true); }
    else if (v === 'det') { st.det[b.dataset.i] = !st.det[b.dataset.i]; rd(); }
    else if (v === 'ok') { close(); levelUpApply(nl, st, gain(), k, sb, chs); }
  }, { change: e => { if (e.target.id === 'lu-lib') { st.lib = e.target.checked; rd(); } } });
  $('#modal').oninput = e => {
    const t = e.target;
    if (t.dataset.lcq) { st.q[t.dataset.lcq] = t.value; rd(); }
    else if (t.dataset.lcin === 'asi') { (st.ch.asi ||= { pts: {}, feat: '' }).feat = t.value; if (t.value.trim()) st.ch.asi.pts = {}; rd(); }
    else if (t.dataset.lcin) { st.ch[t.dataset.lcin] = t.value; rd(); }
  };
}

function levelUpApply(nl, st, gain, k, sb, chs = []) {
  const c = App.cur;
  App.snap('Уровень повышен');
  c.level = nl;
  c.hpGain ||= {};
  if (st.mode === 'roll') c.hpGain[nl] = st.roll; else delete c.hpGain[nl];
  if (c.hp.cur != null && c.hp.cur !== '') c.hp.cur = (num(c.hp.cur) || 0) + gain;
  let n = 0;
  if (st.lib && k) {
    // только умения ровно нового уровня; уже добавленные (по libId) не дублируем
    const H = new Set(c.features.map(f => f.libId).filter(Boolean));
    const meta = f => typeof libIsMeta === 'function' && libIsMeta(f);
    const skip = chs.handled || new Set();
    const add = (f, src, key) => { if (H.has(key) || meta(f) || skip.has(f.name.trim())) return; c.features.push({ id: uid(), libId: key, name: f.name, lvl: f.lvl, src, type: 'passive', max: '', used: 0, reset: 'long', desc: `${f.lvl}-й уровень.\n\n${f.desc || ''}` }); n++; };
    k.features.filter(f => f.lvl === nl).forEach(f => add(f, 'Класс', k.id + '|' + f.name));
    if (sb) sb.features.filter(f => f.lvl === nl).forEach(f => add(f, 'Подкласс', sb.id + '|' + f.name));
    const row = k.slots && k.slots[nl - 1];
    if (row) c.slots.forEach((s, i) => { s.max = row[i] || 0; s.used = Math.min(s.used || 0, s.max); });
    const pk = k.pactSlots && k.pactSlots[nl - 1];
    if (pk && pk.n) c.slots.forEach((s, i) => { s.max = i + 1 === pk.lvl ? pk.n : 0; s.used = Math.min(s.used || 0, s.max); });
    n += lcApply(c, k, chs, st, nl);
  }
  const sp = typeof edSpeciesUp === 'function' ? edSpeciesUp(c, nl) : [];   // заклинания вида 2024 на 3-м и 5-м уровнях
  App._undo.msg = `Уровень ${nl}: +${gain} к максимуму хитов${n ? ` · новых умений ${n}` : ''}${sp.length ? ` · заклинание вида: ${sp.join(', ')}` : ''}`;
  App.touch(); App.render();
  Anim.levelUp(nl, gain);
}

Anim.levelUp = function (nl, gain) {
  const badge = $('#sheet .lvl'); if (!badge) return;
  badge.classList.remove('lvl-fx'); void badge.offsetWidth; badge.classList.add('lvl-fx');
  setTimeout(() => badge.classList.remove('lvl-fx'), 1800);
  const r = badge.getBoundingClientRect(), t = document.createElement('div');
  t.className = 'lvl-banner'; t.innerHTML = `<b>Уровень ${nl}</b><small>+${gain} к максимуму хитов</small>`;
  Object.assign(t.style, { left: r.left + r.width / 2 + 'px', top: r.top - 10 + 'px' });
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  if (this.reduce) return;
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('i'); s.className = 'lvl-spark';
    const a = (i / 14) * Math.PI * 2, d = 46 + Math.random() * 40;
    Object.assign(s.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px', '--dx': Math.cos(a) * d + 'px', '--dy': Math.sin(a) * d + 'px', animationDelay: Math.random() * .15 + 's' });
    document.body.appendChild(s); setTimeout(() => s.remove(), 1400);
  }
};

ACTS.lvlup = () => { openLevelUp(); return 'keep'; };
