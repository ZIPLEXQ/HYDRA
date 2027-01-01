/* Комната партии: лента бросков всех игроков, карточки персонажей, открытые разделы листов.
   Связь — WebSocket с сервером комнаты (rooms/room-server.js у хоста за туннелем cloudflared/ngrok).
   Игрок сам решает, что видят другие: c.roomShare = { abil, inv, spells, feats, bio }.
   Хранение: pg.room — адрес, код, имя; pg.roomPid — постоянный id этого устройства. */
'use strict';

const RM_SHARE = [
  ['abil', 'Характеристики и навыки', 'shield'],
  ['inv', 'Инвентарь и монеты', 'backpack'],
  ['spells', 'Заклинания и ячейки', 'book'],
  ['feats', 'Особенности и умения', 'star'],
  ['bio', 'Описание и предыстория', 'feather'],
];
const RM_DOT = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/></svg>';
const RM_EYEOFF = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const RM_LINK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>';
// постоянный адрес облачных комнат (Cloudflare Workers); пусто — облако ещё не выложено
const RM_CLOUD = 'https://pg-rooms.pg-rooms.workers.dev';
const RM_DOOR = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4H6v16h8M10 12h11M18 9l3 3-3 3"/></svg>';

const Room = {
  ws: null, st: 'off',          // off | wait | on
  you: '', role: 'player', members: new Map(), log: [],
  get feed() { return this.log.filter(r => r.kind !== 'upd'); },   // без служебных правок карточек виртуального стола
  open: false, view: 'feed', priv: false, unread: 0,
  cfg: { mode: 'cloud', url: '', code: '', name: '', auto: false },
  _made: null,
  _snap: '', _retry: 0, _rt: 0, _err: '',

  init() {
    this.cfg = Object.assign(this.cfg, Store.load('pg.room', {}));
    this.pid = Store.load('pg.roomPid', '');
    if (!this.pid) { this.pid = uid() + uid(); Store.save('pg.roomPid', this.pid); }
    // кнопка в шапке, перед «Сохранено»
    const b = document.createElement('button');
    b.id = 'btn-room'; b.className = 'ghost rm-btn'; b.title = 'Комната партии: броски и персонажи друзей';
    b.innerHTML = `${ic('users')}<span class="bt">Комната</span><i class="rm-st"></i><b class="rm-cnt" hidden></b>`;
    b.onclick = () => this.toggle();
    $('.top').insertBefore(b, $('#saved'));
    const d = document.createElement('aside'); d.id = 'room'; d.className = 'rm'; d.hidden = true;
    document.body.appendChild(d);
    d.addEventListener('click', e => this.click(e));
    d.addEventListener('change', e => this.change(e));
    d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.rm-join input')) this.connect(); });
    // каждый бросок листа уходит в комнату
    const orig = Anim.dice;
    Anim.dice = function (label, dice, mod, total, note) { const r = orig.apply(this, arguments); Room.sendRoll(label, dice, mod, total, note); return r; };
    setInterval(() => this.pushChar(), 1500);
    if (this.cfg.auto && this.cfg.url && this.cfg.code) this.connect();
    this.drawBtn();
  },

  /* ---------- связь ---------- */
  cloud() { return Store.load('pg.roomCloud', '') || RM_CLOUD; },
  base() { return this.cfg.mode === 'own' ? this.cfg.url : this.cloud(); },
  httpUrl(u) {
    u = String(u || '').trim(); if (!u) return '';
    if (!/^[a-z]+:\/\//i.test(u)) u = (/^(localhost|127\.|192\.168\.|10\.)/.test(u) ? 'http://' : 'https://') + u;
    return u.replace(/^ws/i, 'http').replace(/\/+$/, '');
  },
  // свой сервер принимает любой путь, облако — /ws?code=… (по коду находит комнату)
  wsUrl() { const h = this.httpUrl(this.base()); return h && h.replace(/^http/i, 'ws') + '/ws?code=' + encodeURIComponent(this.cfg.code); },
  readForm() {
    const f = $('#room .rm-join'); if (!f) return;
    const v = n => $(`[name=${n}]`, f)?.value.trim();
    if ($('[name=url]', f)) this.cfg.url = v('url');
    this.cfg.code = (v('code') || '').toUpperCase(); this.cfg.name = v('name') || '';
  },
  async create() {
    this.readForm();
    const h = this.httpUrl(this.base()); if (!h) { this._err = 'Облако ещё не подключено'; return this.draw(); }
    this._err = ''; this._busy = true; this.draw();
    try {
      const r = await fetch(h + '/new'), o = await r.json();
      if (!r.ok || !o.code) throw new Error(o.error || 'ошибка');
      this._made = o; this.cfg.code = o.gm; this.cfg.gm = o.gm; Store.save('pg.room', this.cfg);
    } catch (e) { this._err = 'Не удалось создать комнату: ' + (e.message || 'нет связи'); }
    this._busy = false; this.draw();
  },
  copy(t, b) { navigator.clipboard?.writeText(t).then(() => { if (b) { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1200); } }, () => {}); },
  connect() {
    this.readForm();
    if (!this.base()) { this._err = this.cfg.mode === 'own' ? 'Укажите адрес сервера' : 'Облако ещё не подключено, выберите «Свой сервер»'; return this.draw(); }
    if (!this.cfg.code) { this._err = 'Введите код комнаты'; return this.draw(); }
    this._made = null;
    this.cfg.auto = true; Store.save('pg.room', this.cfg);
    this._err = ''; this._retry = 0; this.dial();
  },
  dial() {
    clearTimeout(this._rt);
    try { this.ws?.close(); } catch {}
    let ws;
    try { ws = new WebSocket(this.wsUrl()); } catch { this._err = 'Неверный адрес'; this.st = 'off'; return this.draw(); }
    this.ws = ws; this.st = 'wait'; this.draw();
    ws.onopen = () => { this._snap = ''; ws.send(JSON.stringify({ t: 'hello', code: this.cfg.code, pid: this.pid, name: this.cfg.name || (this.gmCode() ? 'Ведущий' : App.cur.name) || 'Игрок', char: this.gmCode() ? null : this.snapshot() })); };
    ws.onmessage = e => { let o; try { o = JSON.parse(e.data); } catch { return; } this.onMsg(o); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.cfg.auto) { this.st = 'off'; return this.draw(); }
      // переподключение: 1, 2, 4 … 20 с
      this.st = 'wait'; this.draw();
      this._rt = setTimeout(() => this.dial(), Math.min(20000, 1000 * 2 ** this._retry++));
    };
  },
  leave() {
    this.cfg.auto = false; Store.save('pg.room', this.cfg);
    clearTimeout(this._rt); const ws = this.ws; this.ws = null; try { ws?.close(); } catch {}
    this.st = 'off'; this.members.clear(); this.log = []; this.table = null; this.role = 'player';
    if (typeof GM !== 'undefined') GM.exit();
    this.draw();
  },
  gmCode() { return this.cfg.code.includes('-'); },   // код ведущего: КОД-СЕКРЕТ
  vt() { return typeof Vtt !== 'undefined' && Vtt.at(); },   // открыт виртуальный стол: он занимает весь экран, комнату рисовать незачем
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); },
  onMsg(o) {
    if (o.t === 'v') { if (typeof Vtt !== 'undefined') Vtt.msg(o); return; }   // сообщения виртуального стола
    if (o.t === 'welcome') {
      this.st = 'on'; this._retry = 0; this.you = o.you; this.role = o.role;
      this.members = new Map(o.members.map(m => [m.pid, m])); this.log = o.log || []; this.table = o.table || null;
      this._snap = '';   // дошлём свежий снимок (портрет мог догрузиться после hello)
      if (this.role === 'gm' && typeof GM !== 'undefined' && !this.vt()) { this.toggle(false); GM.enter(); }
    } else if (o.t === 'member') this.members.set(o.m.pid, o.m);
    else if (o.t === 'gone') this.members.delete(o.pid);
    else if (o.t === 'roll') {
      this.log.push(o.r); if (this.log.length > 300) this.log.shift();
      if (o.r.pid !== this.you && this.role !== 'gm' && !this.vt()) { if (!this.open || this.view !== 'feed') this.unread++; this.pop(o.r); }
    } else if (o.t === 'cleared') this.log = [];
    else if (o.t === 'table') this.table = o.table || null;
    else if (o.t === 'error') { this._err = o.msg; this.cfg.auto = false; Store.save('pg.room', this.cfg); }
    this.draw();
    if (this.vt()) return Vtt.room(o);
    if (this.role === 'gm' && typeof GM !== 'undefined') GM.update(o.t);
  },

  /* ---------- что уходит другим ---------- */
  share(c = App.cur) { return Object.assign({ abil: true, inv: false, spells: false, feats: false, bio: false }, c.roomShare || {}); },
  thumb(src) {
    if (!src) return '';
    if (this._th?.src === src) return this._th.out;
    // уменьшаем портрет до 256 px, чтобы не гонять мегабайты
    this._th = { src, out: '' };
    const im = new Image();
    im.onload = () => { const k = Math.min(1, 256 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); this._th = { src, out: cv.toDataURL('image/jpeg', .82) }; };
    im.src = src; return '';
  },
  snapshot() {
    const c = App.cur; if (!c) return null;
    const R = App.R || calc(c), v = R.val, sh = this.share(c), short = t => String(t || '').slice(0, 1200);
    const s = {
      id: c.id, name: c.name || 'Без имени', cls: c.cls, sub: c.subclass, race: c.race, lvl: R.lvl, img: this.thumb(c.portrait),
      hp: { cur: c.hp.cur ?? v.hpmax, max: v.hpmax, tmp: num(c.hp.temp) || 0 }, ac: v.ac, speed: v.speed, init: v.init, pp: v.pp, pi: v.pi, pv: v.pv, sdc: c.spells.length ? v.sdc : null,
      cond: c.conditions || [], exh: c.exhaustion || 0, conc: c.conc?.name || '', death: c.death,
      fx: (c.effects || []).map(e => e.name).filter(Boolean), insp: !!c.inspiration, share: Object.keys(sh).filter(k => sh[k]),
    };
    if (sh.abil) s.abil = {
      ab: ABILS.map(a => [a.k, num(c.ab[a.k]) || 0, v['mod_' + a.k], v['save_' + a.k], !!c.saves[a.k]]),
      sk: SKILLS.map(k => [k.n, v['sk_' + k.k], c.skills[k.k] || 0]), pb: v.pb,
    };
    if (sh.inv) s.inv = { items: c.items.map(i => [i.name || '…', (isNaN(num(i.qty)) ? 1 : num(i.qty)), !!i.eq, short(i.desc)]), coins: c.coins };
    if (sh.spells) s.spells = { list: c.spells.map(x => [x.name || '…', num(x.lvl) || 0, !!x.prep, !!x.conc, short(x.desc)]), slots: c.slots.map(x => [num(x.max) || 0, num(x.used) || 0]), dc: v.sdc, atk: v.satk };
    if (sh.feats) s.feats = c.features.map(f => [f.name || '…', f.src || '', short(f.desc)]);
    if (sh.bio) { const b = c.bio; s.bio = Object.fromEntries(['appearance', 'traits', 'ideals', 'bonds', 'flaws', 'backstory'].map(k => [k, short(b[k])]).filter(x => x[1])); }
    return s;
  },
  pushChar() {
    if (this.st !== 'on' || this.role === 'gm') return;
    const s = this.snapshot(), j = JSON.stringify(s);
    if (j !== this._snap) { this._snap = j; this.send({ t: 'char', char: s }); }
  },
  sendRoll(label, dice, mod, total, note) {
    if (this.vt() && VT.w) return VT.chat.roll(label, dice, mod, total, note);   // за виртуальным столом у бросков своя лента
    if (this.st !== 'on') return;
    this.send({ t: 'roll', roll: { label: String(label || 'Бросок').slice(0, 120), dice: (dice || []).slice(0, 40).map(d => ({ f: d.f, r: d.r })), mod: mod || 0, total, note: String(note || '').slice(0, 200), char: this.as || (this.role === 'gm' ? 'Ведущий' : App.cur.name || ''), priv: this.priv } });
  },

  /* ---------- вид ---------- */
  toggle(on = !this.open) {
    if (on && this.role === 'gm' && this.st !== 'off') return GM.show();
    this.open = on; document.body.classList.toggle('rm-open', on);
    $('#room').hidden = !on; if (on && this.view === 'feed') this.unread = 0;
    this.draw();
  },
  drawBtn() {
    const b = $('#btn-room'); if (!b) return;
    b.classList.toggle('on', this.open);
    $('.rm-st', b).dataset.st = this.st;
    const n = $('.rm-cnt', b); n.hidden = !this.unread; n.textContent = this.unread > 9 ? '9+' : this.unread;
    b.title = this.st === 'on' ? `Комната: ${[...this.members.values()].filter(m => m.online).length} в сети` : this.st === 'wait' ? 'Комната: подключаюсь…' : 'Комната партии: броски и персонажи друзей';
  },
  draw() {
    this.drawBtn(); if (this.vt()) return Vtt.state();
    const d = $('#room'); if (!d || !this.open) return;
    const keep = $('.rm-feed', d), atBottom = !keep || keep.scrollHeight - keep.scrollTop - keep.clientHeight < 40;
    d.innerHTML = `<div class="rm-h"><b>${ic('users')}Комната партии</b>
        <span class="rm-state" data-st="${this.st}">${RM_DOT}${{ on: 'в сети', wait: 'подключаюсь…', off: 'не подключено' }[this.st]}</span>
        <button class="icon" data-rm="close" title="Скрыть панель">${ic('x')}</button></div>
      ${this.st === 'off' ? this.drawJoin() : this.drawRoom()}`;
    const f = $('.rm-feed', d); if (f && atBottom) f.scrollTop = f.scrollHeight;
  },
  drawJoin() {
    const c = this.cfg, own = c.mode === 'own', mk = this._made;
    return `<div class="rm-join">
      <div class="seg rm-mode"><button class="${own ? '' : 'on'}" data-rm="mode" data-v="cloud">Облако</button><button class="${own ? 'on' : ''}" data-rm="mode" data-v="own">Свой сервер</button></div>
      ${own ? `<label><span>Адрес сервера</span><input name="url" value="${esc(c.url)}" placeholder="https://….trycloudflare.com" spellcheck="false"></label>` : ''}
      <div class="rm-row"><label><span>Код комнаты</span><input name="code" value="${esc(c.code)}" placeholder="ABCDEF" maxlength="16" spellcheck="false" class="rm-code"></label>
      <label class="grow"><span>Имя игрока</span><input name="name" value="${esc(c.name)}" placeholder="${esc(App.cur.name || 'Игрок')}"></label></div>
      ${mk ? `<div class="rm-made"><b>${ic('check')}Комната создана</b>
        <div><span>Игрокам</span><code>${esc(mk.code)}</code><button class="icon" data-rm="copy" data-v="${esc(mk.code)}" title="Скопировать">${ic('copy')}</button></div>
        <div><span>Ведущему</span><code>${esc(mk.gm)}</code><button class="icon" data-rm="copy" data-v="${esc(mk.gm)}" title="Скопировать">${ic('copy')}</button></div>
        <small>Код ведущего уже вписан выше. Игрокам его не показывайте.</small></div>` : ''}
      ${this._err ? `<div class="rm-err">${ic('alert')}${esc(this._err)}</div>` : ''}
      <button class="primary" data-rm="join">${RM_DOOR}Войти в комнату</button>
      ${own ? '' : `<button class="ghost" data-rm="create"${this._busy ? ' disabled' : ''}>${ic('plus')}${this._busy ? 'Создаю…' : 'Создать новую комнату'}</button>`}
      <p class="rm-hint">Заходите с текущим персонажем. Другие увидят его карточку и ваши броски, остальное открываете сами.</p>
      ${own ? `<details class="rm-how"><summary>${ic('question')}Как запустить свой сервер</summary>
        <ol><li>Хост запускает <code>tools\\room.cmd</code> в папке HYDRA. Откроются два окна: комната (покажет код игроков и код ведущего) и туннель.</li>
        <li>В окне туннеля появится адрес <code>https://….trycloudflare.com</code>. Его и код раздайте игрокам.</li>
        <li>Ведущий входит со своим кодом. Вместо cloudflared можно <code>ngrok http 7777</code>.</li></ol>
      </details>` : `<p class="rm-hint">Облако работает всегда, адрес постоянный. Ведущий создаёт комнату и раздаёт код игрокам, комната хранится, пока ей пользуются.</p>`}</div>`;
  },
  drawRoom() {
    const tabs = [['feed', 'Броски', 'dice'], ['party', 'Партия', 'users'], ['share', 'Мой лист', 'eye']];
    const body = this.view === 'party' ? this.drawParty() : this.view === 'share' ? this.drawShare() : this.drawFeed();
    return `<div class="rm-tabs">${tabs.map(([k, n, i]) => `<button class="${this.view === k ? 'on' : ''}" data-rm="view" data-v="${k}">${ic(i)}${n}${k === 'party' ? `<small>${[...this.members.values()].filter(m => m.online && m.role !== 'gm').length}</small>` : ''}</button>`).join('')}</div>${body}
      <div class="rm-foot"><span class="rm-who">${this.role === 'gm' ? '<em>Ведущий</em>' : esc(this.cfg.name || App.cur.name || 'Игрок')}</span>
        ${this.role === 'gm' && this.cfg.code.includes('-') ? `<button class="ghost rm-pcode" data-rm="copy" data-v="${esc(this.cfg.code.split('-')[0])}" title="Скопировать код для игроков">${ic('copy')}${esc(this.cfg.code.split('-')[0])}</button>` : ''}
        ${this.role === 'gm' ? `<button class="ghost" data-rm="clear" title="Очистить ленту бросков у всех">${ic('trash')}</button>` : ''}
        <button class="ghost" data-rm="leave" title="Выйти из комнаты">${RM_DOOR}Выйти</button></div>`;
  },
  drawFeed() {
    const L = this.feed;
    const row = r => {
      const m = this.members.get(r.pid), mine = r.pid === this.you, img = m?.char?.img;
      const t = new Date(r.at), tm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
      const d20 = (r.dice || []).filter(x => x.f === 20), crit = d20.length === 1 && d20[0].r === 20, fail = d20.length === 1 && d20[0].r === 1;
      return `<div class="rm-roll${mine ? ' mine' : ''}${r.priv ? ' priv' : ''}${crit ? ' crit' : fail ? ' fail' : ''}">
        <span class="rm-av">${img ? `<img src="${img}" alt="">` : ic('user')}</span>
        <div class="rm-rb"><div class="rm-rh"><b>${esc(r.char || r.who)}</b>${r.priv ? `<span class="rm-pv" title="Видят только вы и ведущий">${RM_EYEOFF}</span>` : ''}<time>${tm}</time></div>
          <div class="rm-rl">${esc(r.label || r.text)}</div>
          <div class="rm-rd">${(r.dice || []).slice(0, 12).map(x => `<i class="${x.f === 20 && x.r === 20 ? 'c' : x.f === 20 && x.r === 1 ? 'f' : ''}" title="к${x.f}">${x.r}</i>`).join('')}${(r.dice || []).length > 12 ? '<i>…</i>' : ''}${r.mod ? `<span>${r.mod > 0 ? '+' : '−'}${Math.abs(r.mod)}</span>` : ''}</div>
          ${r.note ? `<div class="rm-rn">${esc(r.note)}</div>` : ''}</div>
        <span class="rm-tot">${esc(r.total ?? '')}</span></div>`;
    };
    return `<div class="rm-feed">${L.length ? L.map(row).join('') : `<div class="empty">Бросков пока нет. Бросьте что-нибудь в листе, и это увидят все.</div>`}</div>
      <label class="rm-privsw" title="Бросок увидят только вы и ведущий"><input type="checkbox" data-rm="priv"${this.priv ? ' checked' : ''}>${RM_EYEOFF}Скрытые броски (только ведущему)</label>`;
  },
  drawParty() {
    const ms = [...this.members.values()].sort((a, b) => (b.online - a.online) || (a.role === 'gm') - (b.role === 'gm'));
    if (!ms.length) return '<div class="empty">Никого нет</div>';
    const T = this.table, ini = T?.init?.length ? `<div class="rm-ini"><div class="rm-ini-h">${ic('hourglass')}Инициатива<span>раунд ${T.round || 1}</span></div>
      ${T.init.map((x, i) => `<span class="${i === T.turn ? 'on' : ''}${x.pc ? ' pc' : ''}">${esc(x.name)}</span>`).join('')}</div>` : '';
    return `<div class="rm-party">${ini}${ms.map(m => {
      const c = m.char, me = m.pid === this.you;
      if (m.role === 'gm' || !c) return `<div class="rm-pc rm-gm${m.online ? '' : ' away'}"><span class="rm-av">${ic(m.role === 'gm' ? 'crown' : 'user')}</span><div class="rm-pt"><b>${esc(m.name)}</b><small>${m.role === 'gm' ? 'Ведущий' : 'без персонажа'}</small></div><i class="rm-on" title="${m.online ? 'в сети' : 'не в сети'}"></i></div>`;
      const hp = c.hp, pct = hp.max ? Math.max(0, Math.min(100, hp.cur / hp.max * 100)) : 0, tp = hp.max ? Math.min(100, hp.tmp / hp.max * 100) : 0;
      const lv = pct > 50 ? 'hi' : pct > 25 ? 'mid' : 'low';
      const chips = [...(c.cond || []), ...(c.exh ? [`Истощение ${c.exh}`] : []), ...(c.conc ? [`Конц.: ${c.conc}`] : []), ...(c.fx || [])];
      return `<button class="rm-pc${m.online ? '' : ' away'}${me ? ' me' : ''}" data-rm="sheet" data-v="${m.pid}" title="${me ? 'Так вас видят другие' : 'Открыть лист'}">
        <span class="rm-av">${c.img ? `<img src="${c.img}" alt="">` : ic('user')}</span>
        <div class="rm-pt"><b>${esc(c.name)}</b><small>${esc([c.race, [c.cls, c.lvl].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || m.name)}</small>
          <div class="rm-hp" data-lv="${hp.cur <= 0 ? 'down' : lv}"><i style="width:${pct}%"></i>${tp ? `<i class="t" style="width:${tp}%"></i>` : ''}</div>
          <div class="rm-st2"><span title="Хиты">${ic('heart')}${hp.cur}/${hp.max}${hp.tmp ? ` <em>+${hp.tmp}</em>` : ''}</span><span title="Класс доспеха">${ic('shield')}${esc(c.ac)}</span><span title="Пассивная Внимательность">${ic('eye')}${esc(c.pp)}</span></div>
          ${chips.length ? `<div class="rm-chips">${chips.slice(0, 6).map(x => `<span>${esc(x)}</span>`).join('')}${chips.length > 6 ? `<span>+${chips.length - 6}</span>` : ''}</div>` : ''}</div>
        <i class="rm-on" title="${m.online ? 'в сети' : 'не в сети'}"></i></button>`;
    }).join('')}</div>`;
  },
  drawShare() {
    const sh = this.share();
    return `<div class="rm-share"><p class="rm-hint">Карточку персонажа (хиты, КД, состояния) и броски видят все. Что ещё открыть партии:</p>
      ${RM_SHARE.map(([k, n, i]) => `<label class="rm-sw"><span>${ic(i)}${n}</span><input type="checkbox" data-rm="share" data-v="${k}"${sh[k] ? ' checked' : ''}><i></i></label>`).join('')}
      <p class="rm-hint">Ведущий видит то же, что и игроки. Настройка своя у каждого персонажа.</p>
      <button class="ghost" data-rm="sheet" data-v="${this.you}">${ic('eye')}Посмотреть, как видят другие</button></div>`;
  },

  /* лист другого игрока: только то, что он открыл */
  sheet(pid) {
    const m = this.members.get(pid), c = m?.char; if (!c) return;
    const sg2 = n => (n >= 0 ? '+' : '−') + Math.abs(n);
    const sec = (t, i, html) => `<section class="rv-s"><h4>${ic(i)}${t}</h4>${html}</section>`;
    const more = (t, d) => d ? `<details><summary>${esc(t)}</summary><p>${esc(d)}</p></details>` : `<div class="rv-l">${esc(t)}</div>`;
    const closed = RM_SHARE.filter(([k]) => !c.share.includes(k)).map(x => x[1]);
    const html = () => `<div class="mbox rv"><div class="rv-h">
        <span class="rm-av big">${c.img ? `<img src="${c.img}" alt="">` : ic('user')}</span>
        <div class="rv-hb"><h3>${esc(c.name)}</h3><small>${esc([c.race, c.cls && `${c.cls}${c.sub ? ` (${c.sub})` : ''} ${c.lvl}`].filter(Boolean).join(' · '))}${m.name && m.name !== c.name ? ` · игрок ${esc(m.name)}` : ''}</small>
          ${[...(c.cond || []), ...(c.conc ? ['Концентрация: ' + c.conc] : [])].length ? `<div class="rm-chips">${[...(c.cond || []), ...(c.conc ? ['Концентрация: ' + c.conc] : [])].map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
          <div class="rv-stats">${[['Хиты', `${c.hp.cur}/${c.hp.max}${c.hp.tmp ? ` +${c.hp.tmp}` : ''}`], ['КД', c.ac], ['Скорость', c.speed], ['Иниц.', sg2(num(c.init) || 0)], ['Вним.', c.pp]].map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div></div>
        <button class="icon" data-x="close">${ic('x')}</button></div>
      ${c.abil ? sec('Характеристики', 'shield', `<div class="rv-ab">${c.abil.ab.map(([k, s, md, sv, p]) => `<div><small>${ABN[k].s || ABN[k].n}</small><b>${sg2(md)}</b><span>${s}</span><em class="${p ? 'p' : ''}" title="Спасбросок">спас ${sg2(sv)}</em></div>`).join('')}</div>
        <div class="rv-sk">${c.abil.sk.map(([n, v, p]) => `<span class="${p ? 'p' + p : ''}">${esc(n)} <b>${sg2(v)}</b></span>`).join('')}</div>`) : ''}
      ${c.inv ? sec('Инвентарь', 'backpack', `<div class="rv-coins">${COINS.map(([k, s]) => `<span>${coinSvg(k, 16)}${num(c.inv.coins?.[k]) || 0}</span>`).join('')}</div>${c.inv.items.length ? c.inv.items.map(([n, q, e, d]) => more(`${n}${q !== 1 ? ` × ${q}` : ''}${e ? ' · надето' : ''}`, d)).join('') : '<div class="rv-l dim">пусто</div>'}`) : ''}
      ${c.spells ? sec('Заклинания', 'book', `<div class="rv-slots">Сл ${c.spells.dc} · атака ${sg2(num(c.spells.atk) || 0)}${c.spells.slots.map(([mx, u], i) => mx ? ` · ${i + 1} круг: ${mx - u}/${mx}` : '').join('')}</div>${c.spells.list.length ? c.spells.list.slice().sort((a, b) => a[1] - b[1]).map(([n, l, p, k, d]) => more(`${l ? l + ' · ' : 'заговор · '}${n}${k ? ' (К)' : ''}${p ? '' : ' · не подготовлено'}`, d)).join('') : '<div class="rv-l dim">нет</div>'}`) : ''}
      ${c.feats ? sec('Особенности', 'star', c.feats.length ? c.feats.map(([n, s, d]) => more(`${n}${s ? ' · ' + s : ''}`, d)).join('') : '<div class="rv-l dim">нет</div>') : ''}
      ${c.bio ? sec('Описание', 'feather', Object.entries(c.bio).map(([k, v]) => more({ appearance: 'Внешность', traits: 'Черты характера', ideals: 'Идеалы', bonds: 'Привязанности', flaws: 'Слабости', backstory: 'Предыстория' }[k], v)).join('') || '<div class="rv-l dim">не заполнено</div>') : ''}
      ${closed.length ? `<p class="rv-closed">${RM_EYEOFF}Скрыто игроком: ${closed.join(', ').toLowerCase()}</p>` : ''}</div>`;
    modal(html, (e, { close }) => { if (e.target.closest('[data-x="close"]')) close(); });
  },

  /* всплывашка о чужом броске, когда панель закрыта */
  pop(r) {
    if (this.open && this.view === 'feed') return;
    let box = $('#rm-pops'); if (!box) { box = document.createElement('div'); box.id = 'rm-pops'; document.body.appendChild(box); }
    const e = document.createElement('div'); e.className = 'rm-pop' + (r.priv ? ' priv' : '');
    e.innerHTML = `<b>${esc(r.char || r.who)}</b><span>${esc(r.label || r.text)}</span><em>${esc(r.total ?? '')}</em>`;
    e.onclick = () => { this.view = 'feed'; this.toggle(true); };
    box.appendChild(e); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 300); }, 4500);
  },

  click(e) {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    const a = b.dataset.rm;
    if (a === 'close') this.toggle(false);
    else if (a === 'join') this.connect();
    else if (a === 'create') this.create();
    else if (a === 'mode') { this.readForm(); this.cfg.mode = b.dataset.v; this._err = ''; this._made = null; Store.save('pg.room', this.cfg); this.draw(); }
    else if (a === 'copy') this.copy(b.dataset.v, b);
    else if (a === 'leave') this.leave();
    else if (a === 'view') { this.view = b.dataset.v; if (this.view === 'feed') this.unread = 0; this.draw(); }
    else if (a === 'sheet') { if (b.dataset.v === this.you) this.members.set(this.you, Object.assign({}, this.members.get(this.you), { char: this.snapshot() })); this.sheet(b.dataset.v); }
    else if (a === 'clear') this.send({ t: 'clear' });
  },
  change(e) {
    const el = e.target;
    if (el.dataset.rm === 'priv') this.priv = el.checked;
    if (el.dataset.rm === 'share') { const c = App.cur; c.roomShare = Object.assign(this.share(c), { [el.dataset.v]: el.checked }); App.touch(); this.pushChar(); }
  },
};

Room.init();
