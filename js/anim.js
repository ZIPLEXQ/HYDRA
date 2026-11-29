/* Анимации: хиты (лечение — зелёные крестики, урон — тряска и красное свечение)
   и броски кубов на экране. Без внешних библиотек, работает офлайн. */
'use strict';

const Anim = {
  reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
  _hp: null,

  /* вызывается из refresh(): сравниваем хиты с прошлым разом */
  hpWatch(c, cur, tmp) {
    const prev = this._hp;
    // пока печатают в поле хитов — не дёргаем; анимация после выхода из поля
    const a = document.activeElement;
    if (prev && prev.id === c.id && a && a.matches?.('[data-k="hp.cur"],[data-k="hp.temp"],[data-ov="hpmax"]')) return;
    this._hp = { id: c.id, cur, tmp };
    if (!prev || prev.id !== c.id) return;
    const d = (cur + tmp) - (prev.cur + prev.tmp);
    if (d > 0) this.heal(d, cur > prev.cur); else if (d < 0) this.hurt(-d);
  },

  heal(n, real) {
    const box = $('#sheet .hpb'); if (!box) return;
    this.pulse(box, 'fx-heal');
    this.floatNum(box, '+' + n, real ? 'heal' : 'tmp');
    if (this.reduce) return;
    const k = Math.min(10, 3 + Math.round(n / 3)), r = box.getBoundingClientRect();
    for (let i = 0; i < k; i++) {
      const x = document.createElement('i');
      x.className = 'hp-cross' + (real ? '' : ' tmp');
      const s = 10 + Math.random() * 10;
      Object.assign(x.style, {
        left: r.left + 20 + Math.random() * (r.width - 40) + 'px', top: r.top + r.height * (.45 + Math.random() * .4) + 'px',
        width: s + 'px', height: s + 'px', animationDelay: Math.random() * .25 + 's',
        '--dx': (Math.random() * 40 - 20) + 'px', '--dy': -(50 + Math.random() * 60) + 'px', '--rot': (Math.random() * 90 - 45) + 'deg',
      });
      document.body.appendChild(x);
      setTimeout(() => x.remove(), 1500);
    }
  },

  hurt(n) {
    const box = $('#sheet .hpb'); if (!box) return;
    this.pulse(box, 'fx-hurt');
    this.floatNum(box, '−' + n, 'hurt');
  },

  pulse(el, cls) { el.classList.remove('fx-heal', 'fx-hurt'); void el.offsetWidth; el.classList.add(cls); clearTimeout(el._fxT); el._fxT = setTimeout(() => el.classList.remove(cls), 700); },

  // цифра вылетает из случайной точки над полоской хитов (не из одного места)
  floatNum(box, txt, kind) {
    const bar = $('.hp-bar', box) || $('.hp-cur', box) || box, r = bar.getBoundingClientRect(), e = document.createElement('b');
    e.className = 'hp-float ' + kind; e.textContent = txt;
    const last = this._fx ?? -1; let t;
    do t = .08 + Math.random() * .84; while (Math.abs(t - last) < .18);   // не рядом с прошлой
    this._fx = t;
    Object.assign(e.style, {
      left: r.left + r.width * t + 'px', top: r.top - 14 - Math.random() * 22 + 'px',
      '--dx': (Math.random() * 36 - 18) + 'px', '--rot': (Math.random() * 14 - 7) + 'deg',
    });
    document.body.appendChild(e); setTimeout(() => e.remove(), 1300);
  },

  /* ---------- кубы ----------
     dice: [{ f: граней, r: выпало, col? }], mod — прибавка, total — итог.
     Табличка снизу посередине; кубы крутятся на своём месте, цифры мелькают,
     потом по очереди встают на результат с толчком и вспышкой. */
  dice(label, dice, mod, total, note) {
    let tray = $('#dice-tray');
    if (!tray) { tray = document.createElement('div'); tray.id = 'dice-tray'; document.body.appendChild(tray); tray.onclick = () => tray.classList.remove('on'); }
    $('#dice-stage')?.remove();
    const shown = dice.slice(0, 8), more = dice.length - shown.length;
    tray.innerHTML = `<div class="dt-h">${esc(label)}</div>
      <div class="dt-dice">${shown.map((d, i) => `<span class="die d${[4, 6, 8, 10, 12, 20].includes(d.f) ? d.f : 'x'}" style="--i:${i}${d.col ? `;--acc:${d.col}` : ''}"><b>${d.r}</b><small>к${d.f}</small></span>`).join('')}${more > 0 ? `<span class="dt-more">+${more}</span>` : ''}</div>
      <div class="dt-sum">${mod ? `<span>${mod > 0 ? '+' : '−'}${Math.abs(mod)}</span>` : ''}<b>${total}</b>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
    tray.classList.remove('on', 'rolling'); void tray.offsetWidth; tray.classList.add('on', 'rolling');
    const els = $$('.die', tray);
    // каждый куб крутится чуть дольше предыдущего и встаёт на результат
    const t0 = performance.now(), dur = this.reduce ? 0 : 900, gap = this.reduce ? 0 : 110;
    let last = 0;
    const tick = () => {
      const t = performance.now() - t0, flip = t - last > 70;
      if (flip) last = t;
      let busy = false;
      els.forEach((el, i) => {
        const d = shown[i], end = dur + i * gap;
        if (t < end) { busy = true; if (flip) el.firstChild.textContent = 1 + Math.floor(Math.random() * d.f); return; }
        if (el.classList.contains('land')) return;
        el.firstChild.textContent = d.r; el.classList.add('land');
        if (d.f === 20 && d.r === 20) el.classList.add('crit');
        if (d.f === 20 && d.r === 1) el.classList.add('fail');
      });
      if (busy) cancelAnimationFrame(tray._raf), tray._raf = requestAnimationFrame(tick);
      else tray.classList.remove('rolling');
    };
    cancelAnimationFrame(tray._raf); tray._raf = requestAnimationFrame(tick);
    clearTimeout(tray._t); tray._t = setTimeout(() => tray.classList.remove('on'), 3600 + shown.length * gap);
  },
};

/* бросок по строке вида «1к20+7» с анимацией, без изменений листа (атака, урон) */
function rollShow(label, expr, note) {
  const r = rollDice(expr);
  Anim.dice(label, r.dice, r.mod, r.total, note);
  return r;
}
