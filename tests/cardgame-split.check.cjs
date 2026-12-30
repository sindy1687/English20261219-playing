// cardgame.js 拆分檢查：網頁載入順序、版本號、資料只取用一次、舊網頁補載入、兩份同步。執行：node tests/cardgame-split.check.cjs
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), full = require('./cg-src.cjs');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r/g, '');
const game = rd('js/cardgame.js'), data = rd('js/cardgame-data.js'), v = /cardgame-data\.js\?v=([\w-]+)/.exec(game)[1];
new vm.Script(full(path.join(root, 'js/cardgame.js'))); new vm.Script(game);
for (const f of ['index.html', 'gm.html']) { const h = rd(f), a = h.indexOf('js/cardgame-data.js?v=' + v + '"'), b = h.indexOf('js/cardgame.js?v='); assert(a > 0 && a < b, f + '：資料檔要先載入，版本號要和 cardgame.js 開頭一致'); }
const w = {}; w.window = w; vm.runInNewContext(data, w); const D = w.CG_DATA, names = [...data.matchAll(/\/\*@(\w+)\*\//g)].map(m => m[1]).filter(n => n !== 'end');
assert.deepEqual(Object.keys(D).sort(), names.slice().sort()); for (const n of names) assert(D[n] && typeof D[n] === 'object', n + ' 是空的');
const L = game.slice(game.indexOf('var CGD ='), game.indexOf('\n', game.indexOf('delete window.CG_DATA'))); // 舊網頁只載入 cardgame.js：同步補載入
const boot = have => { let n = 0; const c = { XMLHttpRequest: function () { this.open = (m, u, a) => { assert.equal(a, false); assert.equal(u, 'js/cardgame-data.js?v=' + v); }; this.send = () => { n++; this.responseText = data; }; } }; c.window = c; vm.createContext(c); if (have) vm.runInContext(data, c); vm.runInContext(L, c); assert.equal(Object.keys(c.CGD).length, names.length); assert(!('CG_DATA' in c), '取用後要收起來'); return n; };
assert.equal(boot(true), 0); assert.equal(boot(false), 1);
for (const f of ['js/cardgame.js', 'js/cardgame-data.js', 'index.html', 'gm.html']) assert.equal(rd('星語魔法學院/' + f), rd(f), f + ' 兩份不同步');
console.log('PASS: ' + names.length + ' 張資料表、載入順序、版本號、舊網頁補載入、兩份同步');
