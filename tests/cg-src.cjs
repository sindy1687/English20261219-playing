// 測試共用：把 js/cardgame-data.js 的資料代回 js/cardgame.js，還原成單一檔案的內容（和拆分前逐字相同）。
const fs = require('fs'), path = require('path');
module.exports = file => {
  const rd = f => fs.readFileSync(f, 'utf8').replace(/\r/g, ''), data = rd(path.join(path.dirname(file), 'cardgame-data.js')), blk = {};
  data.replace(/\/\*@(\w+)\*\/\n([\s\S]*?)\n(?=\/\*@|\n\/\* =====)/g, (m, n, t) => { blk[n] = t; return m; });
  const used = new Set();
  const src = rd(file).replace(/^\/\* 卡片、道具、關卡資料放在[^\n]*\nvar CGD = [^\n]*\ndelete window\.CG_DATA;[^\n]*\n/m, '')
    .replace(/var (\w+) = CGD\.(\w+);/g, (m, a, b) => { if (a !== b || !blk[a] || used.has(a)) throw Error('資料表對不上：' + m); used.add(a); return blk[a]; });
  const lost = Object.keys(blk).filter(n => !used.has(n)); if (lost.length) throw Error('資料表沒有被遊戲使用：' + lost.join('、'));
  if (/\bCGD\b/.test(src)) throw Error('還有沒代回的 CGD');
  return src;
};
