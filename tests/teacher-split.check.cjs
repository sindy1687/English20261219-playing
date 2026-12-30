// 信箱（mailbox.js）和 GM 後台（teacher.js）拆分檢查。執行：node tests/teacher-split.check.cjs
const fs = require('fs'), path = require('path'), assert = require('assert'), root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
for (const d of ['', '星語魔法學院/']) {
  const home = rd(d + 'index.html'), gm = rd(d + 'gm.html'), mb = rd(d + 'js/mailbox.js'), tc = rd(d + 'js/teacher.js');
  assert(home.includes('js/mailbox.js?v='), d + '首頁要載入 mailbox.js'); assert(!home.includes('js/teacher.js'), d + '首頁不能載入 GM 後台');
  assert(gm.indexOf('js/mailbox.js?v=') > 0 && gm.indexOf('js/mailbox.js?v=') < gm.indexOf('js/teacher.js?v='), d + 'gm.html 要先載入 mailbox.js');
  // GM 後台要用的共用工具，mailbox.js 都有提供
  const core = new Set([...mb.match(/window\.ZCore = \{([^\n]*)\};/)[1].matchAll(/(\w+): /g)].map(m => m[1])), head = tc.slice(tc.indexOf('  var C = window.ZCore'), tc.indexOf('  var PKEY')), need = [...head.matchAll(/\bC\.(\w+)/g)].map(m => m[1]);
  assert(need.length > 15); need.forEach(n => assert(core.has(n), 'ZCore 少了 ' + n));
  ['toast', 'login', 'local'].forEach(n => assert(tc.includes('C.gm.' + n + ' = '), 'GM 沒有提供 ' + n));
  // 舊頁面補載時的版本號要和 gm.html 一致
  for (const f of ['mailbox', 'teacher']) { const v = s => s.match(new RegExp('js/' + f + '\\.js\\?v=([\\w-]+)'))[1]; assert.strictEqual(v(tc), v(gm), f + ' 版本號不一致'); }
  assert(Buffer.byteLength(mb) < 60000, 'mailbox.js 變太大，GM 的東西請放 teacher.js');
}
for (const f of ['js/mailbox.js', 'js/teacher.js', 'gm.html', 'index.html']) assert.strictEqual(rd(f), rd('星語魔法學院/' + f), '兩份不同步：' + f);
console.log('PASS: 學生首頁不載入 GM 後台、載入順序、共用工具齊全、版本號一致、兩份同步');
