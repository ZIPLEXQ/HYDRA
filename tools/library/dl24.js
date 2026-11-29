/* Скачивание страниц редакции 2024 (5.5e) с next.dnd.su — по одному запросу в 1,5 секунды.
   node tools/library/dl24.js <папка>
   Кладёт: <папка>/{classes,spells,feats,backgrounds,species,weapons}/<slug>.html и индексы *.html.
   Уже скачанное не перекачивает. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const OUT = process.argv[2]; if (!OUT) { console.error('usage: node dl24.js <dir>'); process.exit(1); }
const BASE = 'https://next.dnd.su';
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 5000) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync('curl', ['-sL', '--retry', '3', '-o', file, url]);
  return true;
}
const slug = l => l.replace(/^\/[a-z]+\//, '').replace(/\/$/, '').replace(/[\/]/g, '_');
(async () => {
  const idx = {};
  for (const p of ['class', 'spells', 'feats', 'backgrounds', 'species', 'equipment']) {
    if (get(`${BASE}/${p}/`, path.join(OUT, p + '.html'))) await sleep(1500);
    idx[p] = fs.readFileSync(path.join(OUT, p + '.html'), 'utf8');
  }
  const list = n => JSON.parse(idx[n].match(/window\.LIST = (\{[\s\S]*?\});\s*(<\/script>|window)/)[1]).cards.map(c => c.link);
  const links = (n, re) => [...new Set([...idx[n].matchAll(re)].map(m => m[1]))];
  const jobs = [];
  // основные классы + изобретатель (без сторонних: pugilist, wow)
  for (const k of ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard', 'artificer']) jobs.push(['classes', '/class/' + k]);
  list('spells').forEach(l => jobs.push(['spells', l]));
  list('feats').forEach(l => jobs.push(['feats', l]));
  links('backgrounds', /href='(\/backgrounds\/\d+[^']*)'/g).forEach(l => jobs.push(['backgrounds', l]));
  links('species', /href="(\/species\/[a-z-]+)"/g).forEach(l => jobs.push(['species', l]));
  // оружие: группы «… оружие» в индексе снаряжения
  const eq = idx.equipment, re = /id='([a-z_]*weapon)'[\s\S]*?(?=id='[a-z_]+' |<\/div>\s*<\/div>\s*<\/div>\s*<\/div>)/g;
  links('equipment', /data-letter='[a-z_]*weapon'>\s*<a href='(\/equipment\/[^']+)'/g).forEach(l => jobs.push(['weapons', l]));
  console.log('jobs', jobs.length, Object.entries(jobs.reduce((o, [k]) => (o[k] = (o[k] || 0) + 1, o), {})));
  let n = 0;
  for (const [dir, l] of jobs) {
    if (get(BASE + l, path.join(OUT, dir, slug(l) + '.html'))) { n++; if (n % 25 === 0) console.log(n, dir, l); await sleep(1500); }
  }
  console.log('done, downloaded', n);
})();
