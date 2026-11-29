/* Свободные броски: кнопка-кубик в правом нижнем углу.
   Набор кубов щелчками (правый щелчок убирает), модификатор, преимущество/помеха для одиночного к20,
   история последних бросков. Броски показываются анимацией Anim.dice. */
'use strict';

const DiceBox = {
  FACES: [4, 6, 8, 10, 12, 20, 100],
  pool: {}, mod: 0, adv: '', hist: [], open: false,

  init() {
    const w = document.createElement('div'); w.id = 'dicebox';
    w.innerHTML = `<div class="db-panel" hidden></div><button class="db-fab" title="Бросить кубы">${this.d20()}</button>`;
    document.body.appendChild(w);
    this.el = w; this.panel = $('.db-panel', w);
    $('.db-fab', w).onclick = () => this.toggle();
    w.addEventListener('click', e => this.click(e));
    w.addEventListener('contextmenu', e => { const b = e.target.closest('[data-f]'); if (!b) return; e.preventDefault(); this.add(+b.dataset.f, -1); });
    w.addEventListener('input', e => { if (e.target.id === 'db-mod') { this.mod = Math.trunc(num(e.target.value) || 0); $('.db-expr', this.panel).textContent = this.expr(); } });
    document.addEventListener('mousedown', e => { if (this.open && !w.contains(e.target) && !e.target.closest('#dice-tray')) this.toggle(false); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && this.open) this.toggle(false); });
  },
  d20: () => `<svg viewBox="0 0 24 24"><path d="M12 2.5l8.3 4.8v9.4L12 21.5l-8.3-4.8V7.3z"/><path d="M12 7.5l4.5 7.5h-9zM3.7 7.3 12 7.5l8.3-.2M7.5 15l-3.8 1.7M16.5 15l3.8 1.7M12 21.5V15"/></svg>`,
  toggle(on = !this.open) { this.open = on; this.panel.hidden = !on; this.el.classList.toggle('on', on); if (on) this.draw(); },
  add(f, n) { const v = Math.max(0, Math.min(20, (this.pool[f] || 0) + n)); v ? this.pool[f] = v : delete this.pool[f]; if (this.count() !== 1 || !this.pool[20]) this.adv = ''; this.draw(); },
  count() { return Object.values(this.pool).reduce((a, b) => a + b, 0); },
  expr() {
    const p = this.FACES.filter(f => this.pool[f]).map(f => `${this.pool[f]}к${f}`).join(' + ');
    return (p || '—') + (this.mod ? (this.mod > 0 ? ' + ' : ' − ') + Math.abs(this.mod) : '');
  },
  draw() {
    const one20 = this.count() === 1 && this.pool[20];
    this.panel.innerHTML = `
      <div class="db-h"><b>Броски</b><button class="icon" data-db="clear" title="Очистить набор">${ic('refresh')}</button></div>
      <div class="db-faces">${this.FACES.map(f => `<button class="db-f${this.pool[f] ? ' on' : ''}" data-f="${f}" title="Добавить к${f} · правый щелчок — убрать"><span>к${f}</span>${this.pool[f] ? `<i>${this.pool[f]}</i>` : ''}</button>`).join('')}</div>
      <div class="db-row"><span class="db-expr">${this.expr()}</span>
        <label class="db-mod"><span>мод.</span><input id="db-mod" type="number" step="1" value="${this.mod || ''}" placeholder="0"></label></div>
      <div class="db-row">
        <span class="db-adv${one20 ? '' : ' off'}" title="Только для одного к20"><button data-adv="adv" class="${this.adv === 'adv' ? 'on' : ''}">Преимущество</button><button data-adv="dis" class="${this.adv === 'dis' ? 'on' : ''}">Помеха</button></span></div>
      <button class="primary db-go" data-db="roll"${this.count() ? '' : ' disabled'}>${ic('d20')}Бросить</button>
      ${this.hist.length ? `<div class="db-hist">${this.hist.map(h => `<div><span>${esc(h.e)}</span><small>${esc(h.d)}</small><b>${h.t}</b></div>`).join('')}</div>` : ''}`;
  },
  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled || b.classList.contains('db-fab')) return;
    if (b.dataset.f) return this.add(+b.dataset.f, 1);
    if (b.dataset.adv) { if (!(this.count() === 1 && this.pool[20])) return; this.adv = this.adv === b.dataset.adv ? '' : b.dataset.adv; return this.draw(); }
    if (b.dataset.db === 'clear') { this.pool = {}; this.mod = 0; this.adv = ''; return this.draw(); }
    if (b.dataset.db === 'roll') this.roll();
  },
  roll() {
    const r = f => 1 + Math.floor(Math.random() * f), dice = [];
    let note = '';
    if (this.adv && this.count() === 1 && this.pool[20]) {
      const a = r(20), b = r(20), keep = this.adv === 'adv' ? Math.max(a, b) : Math.min(a, b);
      dice.push({ f: 20, r: keep }, { f: 20, r: keep === a ? b : a, col: '#55525c' });
      note = (this.adv === 'adv' ? 'преимущество' : 'помеха') + `: ${a} и ${b}`;
      const t = keep + this.mod;
      this.push(this.expr(), note, t);
      return Anim.dice('Бросок к20', dice, this.mod, t, note);
    }
    for (const f of this.FACES) for (let i = 0; i < (this.pool[f] || 0); i++) dice.push({ f, r: r(f) });
    const t = dice.reduce((s, d) => s + d.r, 0) + this.mod;
    note = dice.length > 1 ? dice.map(d => d.r).join(' + ') : '';
    this.push(this.expr(), note, t);
    Anim.dice(this.expr(), dice, this.mod, t, '');
  },
  push(e, d, t) { this.hist.unshift({ e, d, t }); this.hist = this.hist.slice(0, 5); this.draw(); },
};
document.addEventListener('DOMContentLoaded', () => DiceBox.init());
