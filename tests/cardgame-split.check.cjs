// cardgame.js 拆分檢查：載入順序、版本號、共用工具都有交到、取用後收起來、舊網頁補載入、兩份同步。執行：node tests/cardgame-split.check.cjs
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), full = require('./cg-src.cjs');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r/g, ''), game = rd('js/cardgame.js');
const parts = [...game.matchAll(/cgPart\('(CG_\w+)', '(cardgame-\w+)', '([\w-]+)'\)/g)].map(m => ({ g: m[1], f: 'js/' + m[2] + '.js', v: m[3] }));
assert.deepEqual(parts.map(p => p.f).sort(), ['battle', 'data', 'orbs', 'rules', 'shop', 'summon', 'wq'].map(n => 'js/cardgame-' + n + '.js'));
new vm.Script(full(path.join(root, 'js/cardgame.js'))); new vm.Script(game);
for (const f of ['index.html', 'gm.html']) { const h = rd(f), b = h.indexOf('js/cardgame.js?v='); for (const p of parts) { const a = h.indexOf(p.f + '?v=' + p.v + '"'); assert(a > 0 && a < b, f + '：' + p.f + ' 要先載入，版本號要和 cardgame.js 裡一致'); } }
const L = game.slice(game.indexOf('function cgPart('), game.indexOf('var CGD ='));
for (const p of parts) for (const have of [true, false]) { // 有先載入：直接用；舊網頁只載入 cardgame.js：同步補載入
  let n = 0; const c = { XMLHttpRequest: function () { this.open = (m, u, a) => { assert.equal(a, false); assert.equal(u, p.f + '?v=' + p.v); }; this.send = () => { n++; this.responseText = rd(p.f); }; } }; c.window = c; vm.createContext(c);
  if (have) vm.runInContext(rd(p.f), c); vm.runInContext(L + 'var R = cgPart(' + JSON.stringify(p.g) + ',' + JSON.stringify(p.f.slice(3, -3)) + ',' + JSON.stringify(p.v) + ')', c); assert(c.R); assert(!(p.g in c), p.g + ' 取用後要收起來'); assert.equal(n, have ? 0 : 1);
  if (p.g === 'CG_DATA') { const names = [...rd(p.f).matchAll(/\/\*@(\w+)\*\//g)].map(m => m[1]).filter(x => x !== 'end'); assert.deepEqual(Object.keys(c.R).sort(), names.slice().sort()); for (const x of names) assert(c.R[x] && typeof c.R[x] === 'object', x + ' 是空的'); }
  else { // 模組要的每個名稱，cardgame.js 都有交
    const src = rd(p.f), call = game.slice(game.indexOf("cgPart('" + p.g)), give = call.slice(call.indexOf('({'), call.indexOf('\n});')), got = new Set([...give.matchAll(/([\w$]+): \1(?![\w$])/g), ...give.matchAll(/get (\w+)\(\)/g)].map(m => m[1])), want = new Set([...src.matchAll(/(?<![\w$.])K\.([\w$]+)/g)].map(m => m[1])); want.delete('名稱');
    assert(want.size > 10); assert.deepEqual([...want].filter(x => !got.has(x)), [], p.f + ' 缺少共用工具'); assert.deepEqual([...got].filter(x => !want.has(x)), []);
  }
}
for (const f of ['js/cardgame.js', ...parts.map(p => p.f), 'index.html', 'gm.html']) assert.equal(rd('星語魔法學院/' + f), rd(f), f + ' 兩份不同步');
console.log('PASS: 7 個拆分檔的載入順序、版本號、共用工具、舊網頁補載入、兩份同步');
