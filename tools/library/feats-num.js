/* Черты 2024: числа для листа персонажа. Прибавку к характеристике species.js читает из текста черты сам.
   PERM — что черта меняет всегда (формулы как в js/effects.js); if 'armor' — только в доспехе.
   PICK — сопротивление на выбор: сколько видов урона и из каких. */
'use strict';
const PERM = {
  'Alert': [['init', '+БМ']],
  'Tough': [['hpmax', '+УР*2']],
  'Speedy': [['speed', '+10']],
  'Athlete': [['spd_climb', 'СКОР']],
  'Skulker': [['vis_blind', '10']],
  'Blind Fighting': [['vis_blind', '10']],
  'Defense': [['ac', '+1', '', 'armor']],
  'Boon of Fortitude': [['hpmax', '+40']],
  'Boon of Speed': [['speed', '+30']],
  'Boon of Truesight': [['vis_true', '60']],
  'Boon of the Furious Storm': [['res', 'звук'], ['res', 'электричество']],
  'Boon of the Soul Drinker': [['res', 'холод'], ['res', 'некротический']],
  'Aberrant Anatomy': [['vis_blind', '15']],
  'Child of the Sea': [['spd_swim', 'СКОР']],
  'Mark of Storm': [['res', 'электричество']],
  'Mark of Passage': [['speed', '+5']],
  'Transmuted Anatomy': [['speed', '+5']],
};
const PICK = {
  'Boon of Energy Resistance': { n: 2, of: ['звук', 'излучение', 'кислота', 'некротический', 'огонь', 'психический', 'холод', 'электричество', 'яд'] },
  'Dragonscarred': { n: 1, of: ['кислота', 'огонь', 'холод', 'электричество', 'яд'] },
  'Portal Jumper': { n: 1, of: ['некротический', 'психический', 'излучение'] },
  'Spell Resistant': { n: 1, of: ['некротический', 'психический', 'звук', 'излучение'] },
};

const AB = [['str', /^Сил/], ['dex', /^Ловкост/], ['con', /^Телосложени/], ['int', /^Интеллект/], ['wis', /^Мудрост/], ['cha', /^Харизм/]], ALL = AB.map(a => a[0]);
// «Увеличьте значение вашей Силы или Ловкости на 1, но не выше 20» → { of: ['str', 'dex'], cap: 20 }
function upOf(desc) {
  const m = String(desc).match(/Увеличьте значение ([^.]*?) на (1|2 или двух из ваших характеристик на 1)(?:, но не выше (\d+)| при максимуме (\d+)|\.)/); if (!m) return null;
  if (m[2] !== '1') return { of: ALL, cap: 20, n: 2 };
  const cap = +(m[3] || m[4] || 20);
  if (/^одной из ваших характеристик/.test(m[1])) return { of: ALL, cap };
  if (/^выбранной характеристики/.test(m[1])) return { of: ALL, cap, save: 1 };       // «Устойчивый»: ещё и владение спасброском
  if (/^характеристики, выбранной/.test(m[1])) return { of: ['int', 'wis', 'cha'], cap };
  const of = m[1].replace(/^ваш\S+\s+/, '').split(/,\s*|\s+или\s+/).map(w => AB.find(a => a[1].test(w))?.[0]);
  if (of.some(a => !a)) throw new Error('Не разобрал прибавку: ' + m[0]);
  return { of: ALL.filter(a => of.includes(a)), cap };
}

module.exports = { PERM, PICK, upOf };
