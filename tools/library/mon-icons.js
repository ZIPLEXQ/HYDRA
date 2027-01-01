/* Силуэты фишек: берём выбранные в tokens.js значки game-icons.net и ужимаем контуры в data/mon-icons.js.
   node tools/library/mon-icons.js <папка с svg, имена вида автор__значок.svg> */
'use strict';
const fs = require('fs'), path = require('path');
function minPath(d, p = 0) {
  const k = 10 ** p, out = []; let x = 0, y = 0, sx = 0, sy = 0, ex = 0, ey = 0;   // x,y точные координаты; ex,ey после округления
  const f = v => { v = Math.round(v * k) / k; return String(v).replace(/^(-?)0\./, '$1.'); };
  const N = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  const re = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi; let m;
  while ((m = re.exec(d))) {
    const c = m[1], C = c.toUpperCase(), rel = c !== C, n = N[C]; let a = [];
    if (C === 'A') { const r = /\s*,?\s*([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)\s*,?\s*([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)\s*,?\s*([+-]?(?:\d*\.\d+|\d+))\s*,?\s*([01])\s*,?\s*([01])\s*,?\s*([+-]?(?:\d*\.\d+|\d+))\s*,?\s*([+-]?(?:\d*\.\d+|\d+))/g; let q; while ((q = r.exec(m[2]))) a.push(...q.slice(1, 8).map(Number)); }
    else a = (m[2].match(/[+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?/gi) || []).map(Number);
    if (C === 'Z') { out.push('z'); x = sx; y = sy; ex = Math.round(sx * k) / k; ey = Math.round(sy * k) / k; continue; }
    for (let i = 0, first = true; i < a.length; i += n, first = false) {
      const s = a.slice(i, i + n), op = C === 'M' && !first ? 'L' : C; let abs;
      if (op === 'H') { abs = [rel ? x + s[0] : s[0]]; x = abs[0]; }
      else if (op === 'V') { abs = [rel ? y + s[0] : s[0]]; y = abs[0]; }
      else if (op === 'A') { abs = [s[0], s[1], s[2], s[3], s[4], rel ? x + s[5] : s[5], rel ? y + s[6] : s[6]]; x = abs[5]; y = abs[6]; }
      else { abs = s.map((v, j) => rel ? v + (j % 2 ? y : x) : v); x = abs[abs.length - 2]; y = abs[abs.length - 1]; }
      const rx = ex, ry = ey, R = v => Math.round(v * k) / k; let args;
      if (op === 'H') { args = [R(abs[0]) - rx]; ex = R(abs[0]); }
      else if (op === 'V') { args = [R(abs[0]) - ry]; ey = R(abs[0]); }
      else if (op === 'A') { args = [f(s[0]), f(s[1]), f(s[2]), s[3], s[4], R(abs[5]) - rx, R(abs[6]) - ry]; ex = R(abs[5]); ey = R(abs[6]); }
      else { args = abs.map((v, j) => R(v) - (j % 2 ? ry : rx)); ex = R(x); ey = R(y); }
      if (op === 'M') { sx = x; sy = y; }
      if (/[LHV]/.test(op) && args.every(v => Math.abs(v) < 1e-9)) continue;
      out.push(op.toLowerCase() + args.map(v => typeof v === 'string' ? v : f(v)).join(' ').replace(/ -/g, '-'));
    }
  }
  return out.join('').replace(/^m/, 'M');
}
const [, , DIR] = process.argv, { TYPE, RULES, EXTRA, nameOf } = require('./tokens.js'), ROOT = path.join(__dirname, '../..');
const WHO = { lorc: 'Lorc', delapouite: 'Delapouite', 'caro-asercion': 'Caro Asercion', cathelineau: 'Cathelineau', skoll: 'Skoll', darkzaitzev: 'DarkZaitzev', faithtoken: 'Faithtoken', sbed: 'Sbed', sparker: 'Sparker', 'carl-olsen': 'Carl Olsen', 'kier-heyl': 'Kier Heyl' };
const keys = [...new Set([...Object.values(TYPE).map(x => x[0]), ...RULES.map(x => x[1]), ...EXTRA])].sort(), out = {}, who = new Set();
for (const k of keys) {
  const f = path.join(DIR, k.replace('/', '__') + '.svg'); if (!fs.existsSync(f)) { console.log('нет файла', k); continue; }
  const p = [...fs.readFileSync(f, 'utf8').matchAll(/<path[^>]*? d="([^"]+)"/g)].map(x => x[1]).filter(d => !/^M0 0h512v512H0z$/.test(d));
  if (p.length !== 1) console.log('контуров', p.length, k); out[nameOf(k)] = p.map(x => minPath(x)).join(''); who.add(WHO[k.split('/')[0]] || k.split('/')[0]);
}
if (Object.keys(out).length !== keys.length) console.log('имена значков совпали у разных авторов или чего-то нет:', keys.length - Object.keys(out).length);
const js = `/* Силуэты для фишек мобов, поле 512×512. Icons made by ${[...who].join(', ')}, https://game-icons.net,
   Creative Commons Attribution 3.0 (https://creativecommons.org/licenses/by/3.0/). Контуры упрощены, цвета свои. Собрано tools/library/mon-icons.js. */
window.LIB_MON_IC=${JSON.stringify(out).replace(/","/g, '",\n"')};\n`;
fs.writeFileSync(path.join(ROOT, 'data/mon-icons.js'), js); console.log(`значков ${Object.keys(out).length}, ${(js.length / 1024).toFixed(0)} КБ, авторы: ${[...who].join(', ')}`);
