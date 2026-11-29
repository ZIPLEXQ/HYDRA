/* Подклассы 2014 в классах 2024: что заменено, что переименовать, что проверить с Мастером.
   Общий файл для браузера (edition.js) и для отчёта (tools/library/compat24.js).
   compat24Adapt(sb14, cls24) → копия подкласса с поправленным текстом и полем compat = { fixed: [], check: [] }. */
'use strict';
(function (G) {
  // подклассы 2014, у которых есть версия 2024 (в том числе под другим названием) — в режиме 2024 скрыты
  const SUPERSEDED = {
    Artificer: ['specialist.alchemist', 'specialist.artillerist', 'specialist.battlesmith', 'specialist.armorer'],
    Barbarian: ['primal.berserker', 'primal.totem-warrior', 'primal.battlerager', 'primal.zealot', 'primal.wild-magic'],
    Bard: ['college.valor', 'college.lore', 'college.glamour', 'college.spirits'],
    Cleric: ['domain.war', 'domain.life', 'domain.knowledge', 'domain.trickery', 'domain.light', 'domain.grave', 'domain.arcana'],
    Druid: ['circle.land', 'circle.moon', 'circle.stars'],
    Fighter: ['archetype.battlemaster', 'archetype.eldritch-knigh', 'archetype.champion', 'archetype.banneret', 'archetype.arcane-archer', 'archetype.psi-warrior'],
    Monk: ['tradition.open-hand', 'tradition.shadow', 'tradition.four-elements', 'tradition.mercy'],
    Paladin: ['oath.devotion', 'oath.ancients', 'oath.vengeance', 'oath.glory'],
    Ranger: ['archetype.hunter', 'archetype.beast-master', 'archetype.gloom-stalker', 'archetype.fey-wanderer'],
    Rogue: ['archetype.thief', 'archetype.assasin', 'archetype.arcane-trickster', 'archetype.phantom', 'archetype.soulknife'],
    Sorcerer: ['origin.draconic', 'origin.wild-magic', 'origin.shadow', 'origin.aberrant-mind', 'origin.clockwork-soul'],
    Warlock: ['patron.archfey', 'patron.fiend', 'patron.great-old-one', 'patron.celestial', 'patron.undead'],
    Wizard: ['tradition.evocation', 'tradition.conjuration', 'tradition.illusion', 'tradition.necromancy', 'tradition.abjuration', 'tradition.enchantment', 'tradition.transmutation', 'tradition.divination', 'tradition.bladesinging'],
  };
  // переименования в тексте: [что, на что, пояснение]; class — только для этого класса (en)
  const RENAME = [
    { re: /Использовани(е|я|ю|ем) заклинаний/g, to: 'Сотворени$1 заклинаний', why: '«Использование заклинаний» → «Сотворение заклинаний»' },
    { re: /продолжительн(ый|ого|ом|ым) отдых/gi, to: (m, e) => ({ 'ый': 'Долгий', 'ого': 'Долгого', 'ом': 'Долгом', 'ым': 'Долгим' })[e.toLowerCase()] + ' отдых', why: '«продолжительный отдых» → «Долгий отдых»' },
    { class: 'Monk', re: /(очк[а-яё]*) ци(?![а-яё])/gi, to: (m, w) => w + ' сосредоточенности', why: '«очки ци» → «очки сосредоточенности» (Фокус)' },
    { class: 'Monk', re: /(^|[^А-Яа-яЁё])Ци([^А-Яа-яЁё]|$)/g, to: '$1Сосредоточенность$2', why: '«Ци» → «Сосредоточенность»' },
    { class: 'Monk', re: /Отражение снарядов/g, to: 'Отражение атак', why: '«Отражение снарядов» → «Отражение атак»' },
    { class: 'Cleric', re: /Божественн(ый|ого|ым|ом) канал(а|ом|е)?/g, to: (m) => m.replace(/Божественн\S+ канал\S*/, 'Проведение божественности'), why: '«Божественный канал» → «Проведение божественности»' },
    { class: 'Paladin', re: /Божественн(ый|ого|ым|ом) канал(а|ом|е)?/g, to: (m) => m.replace(/Божественн\S+ канал\S*/, 'Проведение божественности'), why: '«Божественный канал» → «Проведение божественности»' },
    { class: 'Cleric', re: /Уничтожени(е|я) нежити/g, to: 'Испепелени$1 нежити', why: '«Уничтожение нежити» → «Испепеление нежити»' },
    { class: 'Rogue', re: /Скрыт(ая|ой|ую) атак(а|и|у|ой)/g, to: (m, a, b) => ({ 'ая': 'Коварная', 'ой': 'Коварной', 'ую': 'Коварную' })[a] + ' атак' + b, why: '«Скрытая атака» → «Коварная атака»' },
    { class: 'Bard', re: /Вдохновени(е|я|ем|ю) барда/g, to: 'Бардовск$1 вдохновени$1', why: '«Вдохновение барда» → «Бардовское вдохновение»', fix: s => s.replace(/Бардовске вдохновение/g, 'Бардовское вдохновение').replace(/Бардовскя вдохновения/g, 'Бардовского вдохновения').replace(/Бардовскем вдохновением/g, 'Бардовским вдохновением').replace(/Бардовскю вдохновению/g, 'Бардовскому вдохновению') },
    { class: 'Fighter', re: /(?<![а-яё])Упорн(ый|ого|ым)(?![а-яё])/g, to: 'Неукротим$1', why: '«Упорный» → «Неукротимый»' },
    { class: 'Paladin', re: /Наложени(е|я|ем) рук/g, to: 'Возложени$1 рук', why: '«Наложение рук» → «Возложение рук»' },
    { class: 'Paladin', re: /Божественн(ая|ой|ую) кар(а|ы|у|ой)/g, to: (m, a, b) => 'Кар' + b + ' Паладина', why: '«Божественная кара» → «Кара Паладина» (теперь заклинание бонусным действием)' },
    { class: 'Warlock', re: /Предмет(а|ом)? договора/g, to: 'Воззвани$1 договора', why: '«Предмет договора» → воззвание договора', fix: s => s.replace(/Воззвани договора/g, 'Воззвание договора').replace(/Воззвания договора/g, 'Воззвания договора').replace(/Воззваниом договора/g, 'Воззванием договора') },
  ];
  // упоминания того, чего в классе 2024 нет или что работает иначе: Мастеру на проверку
  const CHECK = [
    { class: 'Ranger', re: /Предпочтительн\S* противник|Исследовател\S* природы|Первозданн\S* осведомлённост|Изначальн\S* осведомлённост/i, why: 'ссылается на умения следопыта 2014, которых в 2024 нет (Избранный враг теперь — бесплатная «Метка охотника»)' },
    { class: 'Barbarian', re: /Сильн\S* критическ/i, why: '«Сильный критический удар» в 2024 заменён «Жестоким ударом»' },
    { class: 'Druid', re: /Дик\S* облик/i, why: '«Дикий облик» в 2024 другой: формы по таблице, временные хиты, число использований по таблице класса' },
    { class: 'Warlock', re: /Договор\S* клинка|Предмет\S* договора/i, why: 'договор клинка в 2024 — воззвание «Договор клинка», выбирается вместо предмета договора' },
    { class: 'Artificer', re: /инфузи/i, why: 'инфузии 2014 в 2024 заменены «Репликами магических предметов» (схемы)' },
    { re: /Божественн\S* кар/i, why: 'кара в 2024 — заклинание «Божественная кара» бонусным действием, раз в ход' },
  ];
  // умение подкласса 2014 повторяет (целиком или частично) умение класса 2024 — пометка для Мастера, ничего не убираем
  const DUP = [
    { class: 'Cleric', name: /^(Бонусн|Дополнительн)\S* владени/i, re: /тяжёл\S* доспех|воинск\S* оружи/i, feat: 'Божественный орден: Защитник (воинское оружие и тяжёлые доспехи)' },
    { class: 'Cleric', name: /^(Дополнительный заговор|Послушник природы)$/i, feat: 'Божественный орден: Чудотворец (дополнительный заговор)' },
    { class: 'Druid', re: /говорить с животными|разговор с животными|Звери могут понять вашу речь/i, feat: 'Друидический (Разговор с животными всегда подготовлен)' },
    { class: 'Druid', re: /поиск фамильяра|найти фамильяра/i, feat: 'Дикий спутник (Поиск фамильяра за Дикий облик)' },
    { class: 'Druid', name: /владени/i, re: /средн\S* доспех|воинск\S* оружи/i, feat: 'Природный орден: Страж (воинское оружие и средние доспехи)' },
    { class: 'Monk', name: /^Путь кэнсея$/i, feat: 'Боевые искусства (оружие монаха в 2024: любое простое и воинское рукопашное со свойством «Лёгкое»)' },
    { class: 'Warlock', re: /Харизм\S*[^.]{0,80}(бросков|броски|броскам) атаки[^.]{0,60}оружи|оружи[^.]{0,60}(бросков|броски|броскам) атаки[^.]{0,40}Харизм/i, feat: 'воззвание «Договор клинка» (атаки оружием через Харизму)' },
    { class: 'Paladin', re: /(найти|призыв\S*) скакуна/i, feat: 'Верный скакун («Призыв скакуна» всегда подготовлен)' },
    { class: 'Ranger', re: /метк\S* охотника/i, feat: 'Избранный враг («Метка охотника» всегда подготовлена, бесплатные сотворения)' },
  ];
  const DUP_NOTE = f => `ВНИМАНИЕ — ДУБЛИРУЕТ ОСОБЕННОСТЬ КЛАССА ПОЛНОСТЬЮ ИЛИ ЧАСТИЧНО («${f}»), ПРОВЕРИТЬ С МАСТЕРОМ.`;
  // умения подкласса 2014, ставшие умениями класса 2024 — не добавляются
  const DROP = [
    { class: 'Cleric', name: /^(Божественный удар|Могущественное колдовство|Мощное колдовство)$/i, why: 'заменено умением класса 2024 «Благословленные удары» (7-й уровень)' },
  ];

  function adapt(sb, cls) {
    const en = cls.en, fixed = new Set(), check = [], dropped = [];
    const fix = t => {
      let s = String(t || '');
      for (const r of RENAME) { if (r.class && r.class !== en) continue; r.re.lastIndex = 0; if (r.re.test(s)) { r.re.lastIndex = 0; s = s.replace(r.re, r.to); if (r.fix) s = r.fix(s); fixed.add(r.why); } }
      return s;
    };
    const feats = [];
    for (const f of sb.features) {
      const d = DROP.find(x => (!x.class || x.class === en) && x.name.test(f.name.trim()));
      if (d) { dropped.push(`«${f.name}» (${f.lvl} ур.): ${d.why}`); continue; }
      const nf = { ...f, name: fix(f.name), desc: fix(f.desc) };
      const why = CHECK.filter(x => (!x.class || x.class === en) && x.re.test(x.name ? f.name.trim() : f.name + ' ' + f.desc)).map(x => x.why);
      if (f.lvl < 3) { nf.lvl = 3; nf.desc = `В 2014 — ${f.lvl}-й уровень; в 2024 подкласс берётся на 3-м.\n\n` + nf.desc; fixed.add('умения 1–2-го уровня перенесены на 3-й'); }
      if (why.length) { nf.desc = `⚠ Совместимость 2014 → 2024, проверьте с Мастером: ${why.join('; ')}.\n\n` + nf.desc; why.forEach(w => check.push(`«${nf.name}» (${nf.lvl} ур.): ${w}`)); }
      const dup = DUP.filter(x => (!x.class || x.class === en) && (!x.name || x.name.test(f.name.trim())) && (!x.re || x.re.test(f.name + ' ' + f.desc)));
      if (dup.length) { nf.dup = dup.map(x => x.feat); nf.desc = dup.map(x => '⚠ ' + DUP_NOTE(x.feat)).join('\n') + '\n\n' + nf.desc; dup.forEach(x => check.push(`«${nf.name}» (${nf.lvl} ур.): дублирует умение класса «${x.feat}»`)); }
      feats.push(nf);
    }
    dropped.forEach(x => fixed.add('снято: ' + x));
    const compat = { fixed: [...fixed], check };
    const note = [compat.fixed.length && 'Адаптировано под 2024: ' + compat.fixed.join('; ') + '.', check.length && `Проверить с Мастером (${check.length}): ` + check.join(' · ')].filter(Boolean).join('\n\n');
    return { ...sb, intro: (note ? note + '\n\n' : '') + fix(sb.intro || ''), features: feats, compat };
  }
  const superseded = (sb, cls) => (SUPERSEDED[cls.en] || []).some(s => sb.id.endsWith('-' + s));
  const api = { compat24Adapt: adapt, compat24Superseded: superseded, COMPAT24: { SUPERSEDED, RENAME, CHECK, DROP, DUP } };
  Object.assign(G, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
