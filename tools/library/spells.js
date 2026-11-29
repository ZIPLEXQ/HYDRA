// Parse dnd.su spell pages -> data/spells.js  (usage: node spells.js <htmlDir> <out.js> <report.txt>)
const fs = require('fs'), path = require('path');
const [dir, out, rep] = process.argv.slice(2);
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const strip = s => ent(s.replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').trim();
// html block -> plain text with paragraphs, bullet lists and simple tables
function toText(h) {
  h = h.replace(/<tr[^>]*>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<li[^>]*>/g, '\n• ').replace(/<\/(p|div|h\d|ul|ol|table)>/g, '\n\n').replace(/<br\s*\/?>/g, '\n');
  return ent(h.replace(/<[^>]+>/g, '')).split('\n').map(l => l.replace(/[ \t]+/g, ' ').replace(/\s*\|\s*$/, '').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n\n•/g, '\n•').trim();
}
const SCH = ['воплощение', 'преобразование', 'ограждение', 'вызов', 'очарование', 'иллюзия', 'некромантия', 'прорицание'];
const DT = { 'огнём': 'огонь', 'огня': 'огонь', 'холодом': 'холод', 'холода': 'холод', 'электричеством': 'электричество', 'кислотой': 'кислота', 'ядом': 'яд', 'звуком': 'звук', 'излучением': 'излучение', 'некротической энергией': 'некротическая энергия', 'психической энергией': 'психическая энергия', 'силовым полем': 'силовое поле', 'дробящий': 'дробящий', 'колющий': 'колющий', 'рубящий': 'рубящий', 'дробящего': 'дробящий', 'колющего': 'колющий', 'рубящего': 'рубящий' };
const AB = { 'Силы': 'str', 'Ловкости': 'dex', 'Телосложения': 'con', 'Интеллекта': 'int', 'Мудрости': 'wis', 'Харизмы': 'cha' };
const res = [], report = { auto: 0, text: 0, noDmgWithDice: [] };
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  const card = s.slice(s.indexOf("class='paper-1 card active"), s.indexOf('<section class="comments-block'));
  if (!card) { console.error('no card', f); continue; }
  const title = strip((card.match(/data-copy="([^"]*)"/) || [])[1] || '');
  const m = title.match(/^(.*?)\s*\[(.*)\]$/) || [, title, ''];
  const src = [...card.matchAll(/class='source-plaque' title="([^"]*)">([^<]*)</g)].map(x => x[2]).filter(x => x !== 'PH24');
  const field = n => { const r = card.match(new RegExp('<strong>' + n + ':</strong>([\\s\\S]*?)</li>')); return r ? strip(r[1]) : ''; };
  const head = strip((card.match(/<li class="size-type-alignment">([\s\S]*?)<\/li>/) || [])[1] || '');
  const lvl = /заговор/i.test(head) ? 0 : +(head.match(/^(\d+)/) || [])[1] || 0;
  const school = SCH.find(x => head.toLowerCase().includes(x)) || '';
  const timeRaw = field('Время накладывания'), dur = field('Длительность');
  const time = /бонусн/i.test(timeRaw) ? 'bonus' : /реакц/i.test(timeRaw) ? 'reaction' : /^1 действие/i.test(timeRaw) ? 'action'
    : /^1 минута/i.test(timeRaw) ? 'minute' : /^10 минут/i.test(timeRaw) ? '10min' : /^1 час/i.test(timeRaw) ? 'hour' : 'other';
  const descH = (card.match(/<div itemprop="description">([\s\S]*?)<\/div><\/li>/) || [])[1] || '';
  let desc = toText(descH), higher = '';
  const hi = desc.search(/На больших уровнях\.|Улучшение заговора\./);
  if (hi >= 0) { higher = desc.slice(hi).replace(/^(На больших уровнях|Улучшение заговора)\.\s*/, ''); desc = desc.slice(0, hi).trim(); }
  const sp = {
    id: 'dndsu-spell-' + f.replace('.html', ''), name: m[1].trim(), en: m[2].trim(), src, lvl, school,
    ritual: /ритуал/i.test(head), time, timeRaw, range: field('Дистанция'), comp: field('Компоненты'), dur,
    conc: /концентрац/i.test(dur), classes: field('Классы').split(/,\s*/).filter(Boolean),
    subclasses: field('Подклассы').split(/,\s*(?![^()]*\))/).filter(Boolean), desc, higher,
    url: 'https://dnd.su' + ((card.match(/data-cardlink='([^']*)'/) || [])[1] || ''),
  };
  // --- unambiguous auto-mechanics only ---
  const auto = {};
  const dm = [...desc.matchAll(/(\d+к\d+(?:\s*\+\s*\d+)?)\s+(?:урона\s+)?(огнём|холодом|электричеством|кислотой|ядом|звуком|излучением|некротической энергией|психической энергией|силовым полем|(?:дробящего|колющего|рубящего)(?= урона))/g)];
  if (!dm.length) { const u = desc.match(/(\d+к\d+)\s+урона/); if (u) dm.push([u[0], u[1], '']); }
  if (dm.length) auto.dmg = [...new Map(dm.map(x => [x[1] + x[2], { dice: x[1].replace(/\s/g, ''), type: DT[x[2]] || 'на выбор' }])).values()];
  const sv = desc.match(/спасброс\S*\s+(Силы|Ловкости|Телосложения|Интеллекта|Мудрости|Харизмы)/);
  if (sv) auto.save = AB[sv[1]];
  if (/(рукопашную|дальнобойную) атаку заклинанием/.test(desc)) auto.attack = /рукопашную атаку заклинанием/.test(desc) ? 'melee' : 'ranged';
  const hl = desc.match(/восстанавлива\S*[^.]*?(\d+к\d+)[^.]*?хит/) || desc.match(/восстанавлива\S*[^.]*?хит[^.]*?(\d+к\d+)/) || desc.match(/(\d+к\d+)[^.]{0,40}хитов[^.]{0,30}восстанавлива/);
  if (hl && !/урон/.test(hl[0])) { auto.heal = hl[1]; if (/модификатор\S* (вашей )?базовой характеристики/.test(hl[0] + desc.slice(desc.indexOf(hl[0]) + hl[0].length, desc.indexOf(hl[0]) + hl[0].length + 80))) auto.healAddMod = true; }
  const up = higher.match(/увеличивается на (\d+к\d+) за каждый уровень ячейки/);
  if (up) auto.upcast = up[1];
  if (lvl === 0 && /5-го уровня/.test(desc + higher) && /11-го/.test(desc + higher) && /17-го/.test(desc + higher)) auto.cantripScale = true;
  if (Object.keys(auto).length) { sp.auto = auto; report.auto++; } else report.text++;
  if (!auto.dmg && /\d+к\d+ урона/.test(desc)) report.noDmgWithDice.push(sp.name);
  res.push(sp);
}
res.sort((a, b) => a.lvl - b.lvl || a.name.localeCompare(b.name, 'ru'));
fs.writeFileSync(out, '// Сгенерировано из dnd.su (5e 2014). Не редактировать вручную: пересобирается скриптом.\nwindow.LIB = window.LIB || {};\nwindow.LIB.spells = ' + JSON.stringify(res) + ';\n');
const byL = {}; res.forEach(s => byL[s.lvl] = (byL[s.lvl] || 0) + 1);
fs.writeFileSync(rep, `Заклинаний: ${res.length}\nПо уровням: ${JSON.stringify(byL)}\nС автомеханикой: ${report.auto}\nТолько текст: ${report.text}\nЕсть кость урона, но тип не распознан (${report.noDmgWithDice.length}):\n${report.noDmgWithDice.join('\n')}\n`);
console.log(fs.readFileSync(rep, 'utf8').split('\n').slice(0, 5).join('\n'));
