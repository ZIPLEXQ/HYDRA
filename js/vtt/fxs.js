/* Эффекты со сроком на фишках: состояния, метки, прибавки к броскам, «следующая атака с преимуществом».
     t.fx = [{ id, name, src: чья фишка наложила, aid: каким действием, cond: состояние,
               left: сколько ходов осталось (нет — пока не снимут), at: чьи ходы считаем, end: 'start' | 'end',
               sv: { ab, dc } — повторяет спасбросок в конце своего хода, conc: держится на концентрации src, bad: вредит,
               on: 'adv' | 'dis' — так бьют по цели, my — так бьёт сама, by — только для этой фишки, once — на один раз, from — только от таких существ,
               atk, save, vs: кости к своей атаке, спасброску и к чужой атаке по ней («+1к4»), ac, acs, spd, spx: числа,
               sadv: { dex | '*': 'adv' | 'dis' }, sab: { dex: '−2' }, mark: кости урона от фишки by, add: кости к своим ударам, type,
               res, imm, vul: [виды урона], nh: не лечится, k: 'dodge', note,
               lum: источник света (sky.js); с x и y он стоит на карте, а не ходит за фишкой }]
   У героя прибавки к числам живут в его листе (c.effects): так их видят и броски самого листа. */
'use strict';
VT.fxs = {
  /* что заклинание вешает на цель, по английскому имени: тексты в редакциях разные, а имя одно.
     mods — как в эффектах листа: [вид, значение, цель]; good — спасбросок не нужен; nodmg — урон не сейчас, а потом; u — свой срок;
     lum — светится цель, own — светится сам заклинатель, pt — свет, тьма или туман в выбранной точке; self — заклинание на себя;
     tgt — на того, кого ударили; area — поправка к области, прочитанной из текста */
  T: {
    'bless': { mods: [['atk', '+1к4'], ['satk', '+1к4'], ['save', '+1к4']], good: 1 }, 'bane': { mods: [['atk', '-1к4'], ['satk', '-1к4'], ['save', '-1к4']] },
    'faerie fire': { on: 'adv', lum: { b: 0, d: 10, c: '#b48cff', a: .8, an: 'pulse' } }, 'guiding bolt': { on: 'adv', once: 1, u: { left: 1, who: 'src', end: 'end', next: 1 } }, 'shining smite': { tgt: 1, on: 'adv', lum: { b: 5, d: 5, c: '#ffe9a8', a: .5 } },
    'light': { lum: { b: 20, d: 40, c: '#e8f0ff', a: .3 }, good: 1 }, 'continual flame': { lum: { b: 20, d: 40, c: '#ff9a4a', a: .5, an: 'torch' }, good: 1 }, 'produce flame': { own: { b: 20, d: 40, c: '#ff8438', a: .6, an: 'torch' } }, 'flame blade': { self: 1, nodmg: 1, lum: { b: 10, d: 20, c: '#ff7a2e', a: .65, an: 'torch' } },
    'dancing lights': { pt: { b: 0, d: 20, c: '#ffe08a', a: .6, an: 'pulse' } }, 'daylight': { pt: { b: 60, d: 120, c: '#fff6e0', a: .2 } }, 'moonbeam': { pt: { b: 0, d: 10, c: '#9fc0ff', a: .8 } }, 'flaming sphere': { area: { size: 5 }, pt: { b: 20, d: 40, c: '#ff7a2e', a: .65, an: 'torch' } }, 'dawn': { pt: { b: 30, d: 30, c: '#ffe2a0', a: .4 } },
    'darkness': { pt: { veil: 'dark', d: 15, c: '#120a1c' } }, 'maddening darkness': { pt: { veil: 'dark', d: 60, c: '#120a1c' } }, 'hunger of hadar': { pt: { veil: 'dark', d: 20, c: '#0a0f16' } }, 'fog cloud': { pt: { veil: 'mist', d: 20, c: '#aeb9bf' } }, 'stinking cloud': { pt: { veil: 'mist', d: 20, c: '#aaa850' } }, 'cloudkill': { pt: { veil: 'mist', d: 20, c: '#86a552' } }, 'incendiary cloud': { pt: { veil: 'mist', d: 20, c: '#c0602c' } },
    'holy weapon': { lum: { b: 30, d: 60, c: '#fff0c0', a: .4 }, good: 1 }, 'crown of stars': { own: { b: 30, d: 60, c: '#dfe8ff', a: .4, an: 'pulse' } }, 'sunbeam': { area: { shape: 'line', size: 60, width: 5 }, own: { b: 30, d: 60, c: '#fff0c0', a: .35 } }, 'investiture of flame': { own: { b: 30, d: 60, c: '#ff7a2e', a: .6, an: 'torch' } }, 'fount of moonlight': { own: { b: 20, d: 40, c: '#9fc0ff', a: .6 } },
    'vicious mockery': { my: 'dis', once: 1, u: { left: 1, who: 'tgt', end: 'end', next: 1 } }, 'frostbite': { my: 'dis', once: 1, u: { left: 1, who: 'tgt', end: 'end', next: 1 } },
    'mind sliver': { mods: [['save', '-1к4']], once: 1, u: { left: 1, who: 'src', end: 'end', next: 1 } }, 'ray of frost': { mods: [['speed', '-10']], u: { left: 1, who: 'src', end: 'start', next: 1 } },
    'chill touch': { nh: 1, u: { left: 1, who: 'src', end: 'end', next: 1 } }, 'shocking grasp': { note: 'без реакций', u: { left: 1, who: 'tgt', end: 'start', next: 1 } },
    'hunter\'s mark': { mark: '1к6', type: 'силовое поле', nodmg: 1 }, 'hex': { mark: '1к6', type: 'некротический', nodmg: 1 }, 'divine favor': { add: '1к4', type: 'излучение', nodmg: 1, good: 1 },
    'blur': { on: 'dis' }, 'blade ward': { vs: '-1к4' }, 'protection from evil and good': { on: 'dis', from: ['аберрация', 'исчадие', 'небожитель', 'нежить', 'фея', 'элементаль'] },
    'shield of faith': { mods: [['ac', '+2']] }, 'shield': { mods: [['ac', '+5']], u: { left: 1, who: 'tgt', end: 'start', next: 1 } }, 'mage armor': { mods: [['ac', '=13+ЛОВ']] }, 'barkskin': { mods: [['ac', '=17']] },
    'haste': { mods: [['ac', '+2'], ['speed', '×2'], ['adv', '', 'sv_dex'], ['note', 'Дополнительное действие']], good: 1 }, 'slow': { mods: [['ac', '-2'], ['speed', '×0.5'], ['sv_dex', '-2'], ['note', 'Действие или бонусное, без реакций']] },
    'longstrider': { mods: [['speed', '+10']] }, 'fly': { mods: [['spd_fly', '60']] }, 'spider climb': { mods: [['spd_climb', '=СКОР']] }, 'darkvision': { mods: [['vis_dark', '150']] }, 'pass without trace': { mods: [['sk_stealth', '+10']] },
    'invisibility': { mods: [['cond', 'Невидим']], note: 'до атаки или заклинания' }, 'greater invisibility': { mods: [['cond', 'Невидим']] },
    'heroism': { mods: [['cimm', 'Испуган'], ['note', 'Временные хиты каждый ход']] }, 'aid': { f: d => [['hpmax', '+' + 5 * Math.max(1, d.lvl - 1)]], good: 1 }, 'beacon of hope': { mods: [['adv', '', 'sv_wis']], good: 1 },
    'stoneskin': { mods: [['res', 'дробящий'], ['res', 'колющий'], ['res', 'рубящий']] }, 'warding bond': { mods: [['ac', '+1'], ['save', '+1'], ['note', 'Сопротивление всему урону']] }, 'magic weapon': { mods: [['atk', '+1'], ['dmg', '+1']] },
    'foresight': { mods: [['adv', '', 'check'], ['adv', '', 'save'], ['adv', '', 'atk']], on: 'dis' }, 'holy aura': { mods: [['adv', '', 'save']], on: 'dis', good: 1 }, 'otto\'s irresistible dance': { my: 'dis', on: 'adv' },
    'sanctuary': { note: 'чтобы ударить, нужен спасбросок Мудрости', good: 1 }, 'enlarge/reduce': { note: 'увеличен или уменьшен', nodmg: 1, good: 1 }, 'fire shield': { self: 1, note: 'ответный урон 2к8', nodmg: 1, lum: { b: 10, d: 20, c: '#ff8438', a: .6, an: 'torch' } }, 'crusader\'s mantle': { note: 'союзники рядом: +1к4 к урону', nodmg: 1 },
    'elemental weapon': { mods: [['atk', '+1'], ['dmg', '+1к4']], nodmg: 1 }, 'armor of agathys': { note: 'ударивший вблизи получает урон холодом' }, 'mirror image': { note: 'три двойника' }, 'blindness/deafness': { cond: 'Ослеплён' },
  },
  nm: m => Array.isArray(m) ? { k: m[0], v: m[1] ?? '', ...(m[2] ? { t: m[2] } : {}) } : m,
  // обычные действия
  STD: {
    disengage: { note: 'не провоцирует атак', u: { left: 1, who: 'now', end: 'end' } }, dodge: { k: 'dodge', on: 'dis', u: { left: 1, who: 'src', end: 'start', next: 1 } },
    ready: { note: 'ждёт своего часа', u: { left: 1, who: 'src', end: 'start', next: 1 } }, help: { on: 'adv', once: 1, bad: 1, u: { left: 1, who: 'src', end: 'start', next: 1 } },
  },
  // шаблон эффекта этого действия: сначала то, что задано в листе, затем таблица и готовые примеры листа
  tpl(d) {
    if (d.std) return this.STD[d.std] || null; if (d.parry) return d.long ? { mods: [['ac', '+' + d.parry]], u: { left: 1, who: 'tgt', end: 'start', next: 1 } } : null; const e = this.T[d.en], own = d.fx?.mods?.length ? { mods: d.fx.mods, f: null, dur: d.fx.dur } : null, p = !e && !own && d.src === 'spell' ? FX_PRESETS.find(q => q.name === d.name) : null; if (e || own || p) return { ...(p ? { mods: p.mods, dur: p.dur } : {}), ...e, ...own };
    return (d.src === 'spell' || d.spell) && d.keep && !d.hit && !d.save && !d.dmg.length && !d.heal && !d.tmp && !d.cond.length && !d.area && (d.self || d.whom) ? { note: 'действует' } : null;
  },
  // прибавки листа → флаги фишки моба
  flags(L) {
    const o = {}, no = [], sg1 = v => /^[+−-]/.test(v) ? v : '+' + v;
    for (const { k, v: V, t } of L) {
      const v = String(V ?? '').trim(); if (k === 'atk' || k === 'save') o[k] = (o[k] || '') + sg1(v); else if (k === 'satk') continue; else if (/^sv_/.test(k)) (o.sab ||= {})[k.slice(3)] = sg1(v);
      else if (k === 'ac') { if (v[0] === '=') o.acs = parseInt(v.slice(1)) || 0; else o.ac = (o.ac || 0) + (parseInt(v.replace('−', '-')) || 0); } else if (k === 'speed') { if (/^[×x*х]/i.test(v)) o.spx = parseFloat(v.slice(1)) || 1; else o.spd = (o.spd || 0) + (parseInt(v.replace('−', '-')) || 0); }
      else if (/^(res|imm|vul)$/.test(k)) (o[k] ||= []).push(v); else if (k === 'cond') o.cond = v; else if ((k === 'adv' || k === 'dis') && /^(save|sv_)/.test(t || '')) (o.sadv ||= {})[t === 'save' ? '*' : t.slice(3)] = k; else if ((k === 'adv' || k === 'dis') && t === 'atk') o.my = k; else if (k === 'dmg') o.add = (o.add || '') + sg1(v); else if (k === 'note') no.push(v);
    }
    if (no.length) o.note = no.join(', '); return o;
  },

  /* ---------- срок ---------- */
  // правило из текста → чьи ходы считаем. «До конца следующего хода», начатое в этот же ход, ждёт ещё один конец
  clock(u, src, tgt) { if (!u?.left) return {}; const cur = VT.turn.cur()?.tok, at = u.who === 'tgt' ? tgt : u.who === 'now' ? cur || src : src; return { left: u.left + (u.end === 'end' && u.next && cur === at ? 1 : 0), at, end: u.end || 'start' }; },
  left: f => f.left == null ? '' : f.left > 100 ? (f.left >= 600 ? Math.round(f.left / 600) + ' ч' : Math.round(f.left / 10) + ' мин') : f.left === 1 ? (f.end === 'end' ? 'до конца хода' : 'до хода') : f.left + ' р.',

  /* ---------- повесить и снять; x — VT.Tx ---------- */
  give(x, id, f) {
    const t = x.tok(id); if (!t) return ''; const e = { id: uid(), ...f }; t.fx = [...(t.fx || []).filter(q => !(q.name === e.name && (q.cond || '') === (e.cond || '') && (!e.by || q.by === e.by))), e];
    if (e.cond) { const c = x.char(id), L = c ? c.conditions : t.cond || []; if (!L.includes(e.cond)) x.cond(id, [...L, e.cond]); } return e.id;
  },
  off(x, id, fid) {
    const t = x.tok(id), f = t?.fx?.find(q => q.id === fid); if (!f) return null; t.fx = t.fx.filter(q => q !== f);
    if (f.cond && !t.fx.some(q => q.cond === f.cond)) { const c = x.char(id); x.cond(id, (c ? c.conditions : t.cond || []).filter(n => n !== f.cond)); } return f;
  },
  /* состояния правят руками, L — что остаётся: вместе со снятым уходят записи и прибавки листа, которые его держали */
  conds(x, id, L) {
    const t = x.tok(id), c = x.char(id), was = x.cond(id), own = c ? c.conditions : was, gone = was.filter(n => !L.includes(n)), held = [];
    if (c) for (const e of c.effects.filter(e => e.mods?.some(m => m.k === 'cond' && gone.includes(m.v)))) { fxRemove(c, e.id, true); held.push({ conc: e.conc || e.cs, src: e.conc ? id : e.by, name: e.name }); }
    x.cond(id, L.filter(n => own.includes(n) || !was.includes(n))); for (const f of [...(t.fx || [])]) if (f.cond && gone.includes(f.cond)) { this.off(x, id, f.id); held.push(f); } for (const f of held) this.idle(x, f);
  },
  // сняли последнее, что держалось на концентрации: держать больше нечего
  idle(x, f) {
    if (!f.conc || !f.src || !x.s.tokens[f.src]) return; const c = x.char(f.src), a = x.actor(f.src); if ((c ? c.conc?.name : x.tok(f.src).conc) !== f.name || c?.effects.some(e => e.conc)) return;
    for (const q of Object.values(x.s.tokens)) { const w = x.T.get(q.id)?.t || q, h = x.actor(q.id), e = h && (x.C.get(h.id)?.c || h.char)?.effects; if (w.fx?.some(z => z.conc && z.src === f.src) || e?.some(z => z.cs && z.by === f.src)) return; } this.drop(x, f.src);
  },
  // эффект действия d по строке r; что повесили, пишем в r.did, чтобы вернуть при отмене
  put(x, A, r, d) {
    const e = this.tpl(d); if (!e) return; const c = x.char(r.id), did = r.did, self = r.id === A.tok, L = (e.f ? e.f(d) : e.mods || []).map(this.nm), u = e.u || (d.keep ? { left: d.keep, who: 'src', end: 'start' } : d.dur), F = {};
    for (const k of ['k', 'on', 'my', 'once', 'mark', 'add', 'type', 'from', 'nh', 'vs', 'cond', 'bad', 'lum']) if (e[k] !== undefined) F[k] = e[k]; if (e.mark) F.by = A.tok; if (e.note && (d.std || !(c && !L.length))) F.note = e.note;
    if (c && !d.std && (L.length || (e.note && !Object.keys(F).length))) {
      c.effects = c.effects.filter(q => q.name !== d.name); const was = new Set(c.effects.map(q => q.id)); fxAdd(c, d.name, { dur: !d.keep && e.dur ? e.dur : u?.left ? String(u.left) : '', mods: [...L, ...(L.length ? [] : [{ k: 'note', v: e.note }])] }, self && d.conc);
      const q = c.effects.find(z => !was.has(z.id)); if (q) { q.by = A.tok; if (self && d.id && /^(spell|feat|item)$/.test(d.src)) q.sid = d.id; if (!self && d.conc) q.cs = 1; (did.eff ||= []).push([x.actor(r.id).id, q.id]); if (!r.got.includes(d.name)) r.got.push(d.name); }
    }
    if (!c) { const m = this.flags(L); Object.assign(F, m, m.add && F.add ? { add: F.add + m.add } : {}); }
    if (Object.keys(F).length) { did.fx.push(this.give(x, r.id, { name: d.name, src: A.tok, aid: A.id, ...(d.conc ? { conc: 1 } : {}), ...(d.save || d.hit ? { bad: 1 } : {}), ...F, ...this.clock(u, A.tok, r.id) })); const n = F.cond || d.name; if (!r.got.includes(n)) r.got.push(n); }
  },
  /* свет на самом заклинателе или в точке области: записан на его фишке, поэтому гаснет по сроку, вместе с концентрацией и при отмене */
  spot(x, A, d, p) {
    const e = d.src === 'spell' || d.spell ? this.T[d.en] : null, l = e?.pt || e?.own; if (!l || (e.pt && p.area?.x == null)) return;
    this.give(x, A.tok, { name: d.name, src: A.tok, aid: A.id, ...(d.conc ? { conc: 1 } : {}), lum: { ...l, ...(e.pt ? { x: p.area.x, y: p.area.y } : {}), ...(l.veil && d.area ? { d: d.area.size } : {}) }, ...this.clock(d.keep ? { left: d.keep, who: 'src', end: 'start' } : d.dur, A.tok, A.tok) });
  },
  // заклинание только ставит свет или завесу: те, кто рядом, ему не цели
  bare(d) { const e = this.T[d.en]; return !!(d.glow || e?.pt && !d.save && !d.dmg.length && !d.hit); },
  // заклинание только светит или затемняет, считать в нём нечего: работает и при «Только кубы», и без «Применить»
  lit(d) { const e = (d?.src === 'spell' || d?.spell) && this.T[d.en]; return !!e && !!(e.lum || e.own || e.pt) && !d.hit && !d.dmg.length && (!d.save || !!e.good); },
  // пламя в ладони и звёзды над головой можно зажечь и без удара: тогда цель — сам заклинатель
  lone(d) { return d?.hit && this.T[d.en]?.own ? { ...d, glow: 1, hit: null, save: null, dmg: [], more: [], rays: 0 } : null; },
  // состояние от действия: со сроком и повторным спасброском, если они есть в тексте
  cond(x, A, r, n, d) {
    const t = x.tok(r.id), c = x.char(r.id), own = c ? c.conditions : t.cond || [], had = own.includes(n), u = d.dur || (d.keep ? { left: d.keep, who: 'src', end: 'start' } : null), sv = u?.save && d.save ? { ab: d.save.ab, dc: d.save.dc } : null, esc = d.escape || d.save?.escape;
    const keep = u || d.conc || n === 'Схвачен' || esc || d.check; r.got.push(n);
    if (keep) { const id = this.give(x, r.id, { name: d.name, cond: n, src: A.tok, aid: A.id, ...(r.id === A.tok ? {} : { bad: 1 }), ...(sv ? { sv } : {}), ...(esc ? { esc } : {}), ...(d.conc ? { conc: 1 } : {}), ...this.clock(u, A.tok, r.id) }); r.did.fx.push(id); if (!had) r.did.cond.push(n); } else if (!had) { x.cond(r.id, [...own, n]); r.did.cond.push(n); }
  },
  /* концентрация прервана: с целей сходит всё, что на ней держалось. did — куда записать снятое */
  drop(x, id, did = {}) {
    const t = x.tok(id), c = x.char(id), name = c ? c.conc?.name : t?.conc; if (!name) return ''; const cc = did.cc = { id, fx: [], eff: [] };
    if (c) { cc.conc = VT.clone(c.conc); for (const e of c.effects) if (e.conc) cc.eff.push([x.actor(id).id, VT.clone(e)]); concDrop(c); } else { cc.conc = t.conc; t.conc = ''; }
    for (const q of Object.values(x.s.tokens)) {
      const w = x.T.get(q.id)?.t || q; for (const f of [...(w.fx || [])]) if (f.conc && f.src === id) { this.off(x, q.id, f.id); cc.fx.push([q.id, f]); }
      const a = x.actor(q.id); if (a && (x.C.get(a.id)?.c || a.char).effects?.some(e => e.cs && e.by === id)) { const h = x.sheet(a.id); for (const e of h.effects.filter(e => e.cs && e.by === id)) { cc.eff.push([a.id, VT.clone(e)]); fxRemove(h, e.id, true); } }
    }
    return name;
  },
  undrop(x, cc) {
    const t = x.tok(cc.id), c = x.char(cc.id); if (c) c.conc = cc.conc; else if (t) t.conc = cc.conc; for (const [id, f] of cc.fx) if (x.tok(id)) { this.give(x, id, f); x.tok(id).fx.at(-1).id = f.id; } for (const [aid, e] of cc.eff) { const h = x.sheet(aid); if (h && !h.effects.some(q => q.id === e.id)) h.effects.push(e); }
  },

  /* ---------- ход начался или кончился ---------- */
  tick(x, id, ph) {
    for (const q of Object.values(x.s.tokens)) {
      if (!(x.T.get(q.id)?.t || q).fx?.length) continue; const t = x.tok(q.id), C = x.cond(q.id);
      for (const f of [...t.fx]) {
        if (f.cond && !C.includes(f.cond)) { t.fx = t.fx.filter(z => z !== f); continue; }   // состояние уже сняли руками
        const T = VT.turn, e = T.of(f.at); if ((e && !T.skip(e) ? f.at : q.id) !== id || f.end !== ph || f.left == null) continue;   // тот, чей ход считали, пал или ушёл: считаем по ходам самой фишки
        if (f.left > 1) f.left--; else { this.off(x, q.id, f.id); this.idle(x, f); if (f.left <= 1 && !f.once) x.say(`${t.name}: «${f.cond || f.name}» закончилось`); }
      }
      if (!t.fx.length) delete t.fx;
    }
  },
  /* прошло n раундов сразу (часы мира): у фишек сцены, затем у листов героев */
  pass(x, n) {
    for (const q of Object.values(x.s?.tokens || {})) {
      if (n >= 600 && q.conc && !x.actor(q.id)) x.tok(q.id).conc = ''; if (!q.fx?.some(f => f.left != null)) continue; const t = x.tok(q.id);
      for (const f of [...t.fx]) if (f.left != null) { if (f.left > n) f.left -= n; else { this.off(x, q.id, f.id); this.idle(x, f); x.say(`${t.name}: «${f.cond || f.name}» закончилось`); } } if (!t.fx.length) delete t.fx;
    }
  },
  passHero(x, n) {
    for (const a of Object.values(VT.w.actors)) {
      if (a.kind !== 'pc' || !a.char || !(a.char.conc?.left != null || a.char.effects?.some(e => e.left != null))) continue; const c = x.sheet(a.id), say = s => x.say(`${a.name}: «${s}» закончилось`), k = c.conc;
      if (k?.left != null) { k.left -= n; if (k.left <= 0) { concDrop(c); say(k.name); } } for (const e of [...c.effects]) if (e.left != null) { e.left -= n; if (e.left <= 0) { fxRemove(c, e.id, true); if (e.name !== k?.name) say(e.name); } }
    }
  },
  // бой окончен: то, что держалось до ближайшего хода, больше не нужно
  rest(x) { for (const q of Object.values(x.s?.tokens || {})) for (const f of [...(q.fx || [])]) if (f.left != null && f.left <= 2) { this.off(x, q.id, f.id); this.idle(x, f); } },
  // тех, кто держал, на карте больше нет: их концентрация и хватка кончились
  orphan(x, ids) { for (const q of Object.values(x.s.tokens)) if (!ids.includes(q.id)) for (const f of [...(q.fx || [])]) if (ids.includes(f.src) && (f.cond === 'Схвачен' || (f.conc && !x.s.tokens[f.src]?.actor))) this.off(x, q.id, f.id); },
  // одноразовое истрачено: fn решает, какие записи снять
  use(x, id, fn) { const w = x.T.get(id)?.t || x.s.tokens[id]; for (const f of [...(w?.fx || [])]) if (f.once && fn(f)) this.off(x, id, f.id); },

  // своё же заклинание на себе игрок вправе прекратить сам
  mine: (t, f) => f.src === t.id && !f.bad && !f.cond,
  // значки на карточке фишки. Снять может ведущий, свои — и игрок
  chips(t, own) { return (t.fx || []).filter(f => !f.cond || f.left != null).map(f => `<button class="fx-c${f.bad ? ' bad' : ''}" data-a="fxOff" data-v="${t.id}" data-n="${f.id}"${own && (VT.host || this.mine(t, f)) ? '' : ' disabled'} data-tip="${esc(f.cond ? `${f.cond}: ${f.name}` : f.name)}" data-sub="${esc([f.note, this.left(f) && 'осталось: ' + this.left(f), f.sv && `спасбросок ${VT.deed.ABN[f.sv.ab]} Сл ${f.sv.dc} в конце хода`, f.conc && 'держится на концентрации', own && (VT.host || this.mine(t, f)) && 'щелчок снимает'].filter(Boolean).join(', '))}">${VT.i(f.cond ? VT.CI[f.cond]?.[0] || 'star' : 'star')}<span>${esc(f.cond || f.name)}</span>${f.left != null && f.left <= 100 ? `<b>${f.left}</b>` : ''}</button>`).join(''); },
};
VT.turn.start.push((x, t) => VT.fxs.tick(x, t.id, 'start')); VT.turn.end.push((x, t) => { VT.fight.again(x, t.id); VT.fxs.tick(x, t.id, 'end'); });

VT.acts.fxoff = function ({ sid, tok, id }, by) { const t = VT.w.scenes[sid]?.tokens[tok], q = t?.fx?.find(f => f.id === id); if (!q || !(VT.isGm(by) || (VT.owns(t, by) && VT.fxs.mine(t, q)))) return; const x = new VT.Tx(sid); if (q.conc && q.src === tok) VT.fxs.drop(x, tok); const f = VT.fxs.off(x, tok, id) || q; VT.fxs.idle(x, q); x.done('снято: ' + (f.cond || f.name), { by }); };
// концентрацию прерывает сам хозяин или ведущий
VT.acts.unconc = function ({ sid, tok }, by) { const t = VT.w.scenes[sid]?.tokens[tok]; if (!t || !VT.owns(t, by)) return; const x = new VT.Tx(sid), n = VT.fxs.drop(x, tok); if (n) x.done(`концентрация прервана: ${n}`, { by }); };
Object.assign(VT.ui.A, { fxOff(b) { VT.act('fxoff', { tok: b.dataset.v, id: b.dataset.n }); }, unconc(b) { VT.act('unconc', { tok: b.dataset.v }); } });

/* ================= обычные действия: Рывок, Отход, Уклонение… ================= */
VT.STD = {
  dash: ['Рывок', 'boot', 'Ещё одна скорость на этот ход'], disengage: ['Отход', 'exit', 'До конца хода ваше движение не провоцирует атак'], dodge: ['Уклонение', 'shield', 'До начала вашего хода по вам бьют с помехой, спасброски Ловкости с преимуществом'],
  help: ['Помощь', 'hand', 'Следующая атака союзника по выбранному врагу рядом с вами получит преимущество'], grapple: ['Захват', 'web', 'Цель рядом: спасбросок Силы или Ловкости или Схвачен'], shove: ['Толчок', 'prone', 'Цель рядом: спасбросок Силы или Ловкости или Сбит с ног'],
  hide: ['Засада', 'hide', 'Спрятаться: проверка Скрытности против Сл 15'], ready: ['Подготовка', 'play', 'Отложить действие и сделать его реакцией'],
  stand: ['Встать', 'stand', 'Тратит половину скорости'], escape: ['Вырваться', 'escape', 'Атлетика или Акробатика против Сл захвата'],   // видны, только когда есть от чего
};
/* считается там же, где удары: deed.js std(), эффект — VT.fxs.STD */
