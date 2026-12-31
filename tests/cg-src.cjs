// 測試共用：把拆出去的 cardgame-data／wq／shop／summon／battle／rules／orbs 代回 js/cardgame.js，還原成單一檔案的內容（和拆分前逐字相同）。
const fs = require('fs'), path = require('path');
module.exports = file => {
  const rd = n => fs.readFileSync(n ? path.join(path.dirname(file), 'cardgame-' + n + '.js') : file, 'utf8').replace(/\r/g, ''), blk = {}, used = new Set();
  let src = rd().replace(/^\/\* 拆出去的檔案[\s\S]*?\nvar CGD = [^\n]*\n/m, '');
  for (const n of ['wq', 'shop', 'summon']) { // 程式：取 @body～@end，K.名稱 換回原本的名稱
    const m = /\/\*@body\*\/\n([\s\S]*)\n\/\*@end\*\//.exec(rd(n)), re = new RegExp('/\\*@' + n + '\\*/ var \\w+ = cgPart\\([^\\n]*\\n[\\s\\S]*?\\n\\}\\);'); if (!m || !re.test(src)) throw Error('找不到拆分記號：' + n);
    src = src.replace(re, () => m[1].replace(/\bK\.(\w+)/g, '$1'));
  }
  { // 轉珠戰鬥流程：分成五段，各自放回原位
    const t = rd('battle'), re = /\/\*@battle\*\/ var FLOW = cgPart\([\s\S]*?\/\*@battle-out\*\/\n/; if (!re.test(src)) throw Error('找不到拆分記號：battle'); src = src.replace(re, '');
    for (let n = 1; n <= 5; n++) { const m = new RegExp('/\\*@body' + n + '\\*/\n([\\s\\S]*?)/\\*@end' + n + '\\*/').exec(t), at = new RegExp('/\\*@battle' + n + '\\*/[^\\n]*\\n'); if (!m || !at.test(src)) throw Error('找不到拆分記號：battle' + n); src = src.replace(at, () => m[1].replace(/\bK\.(\w+)/g, '$1')); }
  }
  { // 轉珠戰鬥規則：分成兩段，各自放回原位
    const t = rd('rules'), b = n => { const m = new RegExp('/\\*@body' + n + '\\*/\n([\\s\\S]*?)\n/\\*@end' + n + '\\*/').exec(t); if (!m) throw Error('找不到拆分記號：rules' + n); return m[1].replace(/\bK\.(\w+)/g, '$1'); };
    for (const [n, re] of [['', /\/\*@rules\*\/ var RULES = cgPart\([\s\S]*?\/\*@rules-out\*\//], ['2', /\/\*@rules2\*\/[^\n]*/]]) { if (!re.test(src)) throw Error('找不到拆分記號：rules' + n); src = src.replace(re, () => b(n)); }
  }
  { const re = /cgPart\('CG_ORBS'[^)]*\)/; if (!re.test(src)) throw Error('找不到拆分記號：orbs'); src = src.replace(re, () => '(function () { var window = {};\n' + rd('orbs') + '\nreturn window.CG_ORBS; })()'); } // 盤面機關：整份放進來
  rd('data').replace(/\/\*@(\w+)\*\/\n([\s\S]*?)\n(?=\/\*@|\n\/\* =====)/g, (m, n, t) => { blk[n] = t; return m; });
  src = src.replace(/var (\w+) = CGD\.(\w+);/g, (m, a, b) => { if (a !== b || !blk[a] || used.has(a)) throw Error('資料表對不上：' + m); used.add(a); return blk[a]; });
  const lost = Object.keys(blk).filter(n => !used.has(n)); if (lost.length) throw Error('資料表沒有被遊戲使用：' + lost.join('、'));
  if (/\b(CGD|cgPart)\b/.test(src)) throw Error('還有沒代回的內容');
  return src;
};
