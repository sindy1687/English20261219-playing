/* 星語魔法咖啡館：擴建土地的工地佈置（只有畫面）。node tests/cafe-site.check.cjs。不連網、不碰任何存檔。 */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'cafe');
for (const f of ['config', 'ingredients', 'dishes', 'furniture', 'people', 'assets', 'grid', 'econ', 'land', 'staff', 'sim', 'shop', 'offline', 'save', 'act']) (0, eval)(fs.readFileSync(path.join(R, 'shared', f + '.js'), 'utf8')); (0, eval)(fs.readFileSync(path.join(R, 'client/site.js'), 'utf8'));
const C = globalThis.CAFE, T = C.site; let ok = 0, no = 0; const is = (v, t, x) => { v ? ok++ : (no++, console.log('❌ ' + t + (x === undefined ? '' : '　' + JSON.stringify(x)))); };
is(T.keys.length === 10 && T.keys.every(k => C.assets.site[k] && fs.existsSync(path.join(R, 'img/si-' + k + '.webp'))), '10 款圖都在');
is([0, .33, .34, .66, .67, 1].map(p => T.stage({ t: p * 100, sec: 100 })).join('') === '001122', '進度分三段');
const WANT = [['brick', 'lamp', 'sign', 'toolbox', 'wood'], ['barrow', 'brick', 'lamp', 'sign', 'tower', 'wood'], ['lamp', 'paint', 'sign', 'toolbox', 'tower']];
for (const size of [8, 10, 12, 20]) { const S = C.save.fresh(3); S.W = S.H = size; S.lay++; const before = C.save.dump(S), inside = (x, y) => C.grid.inside(S, x, y); let lots = 0;
  for (const id of C.land.near(S)) { const r = C.land.rect(S, id), c = []; for (let y = r[1]; y < r[1] + 4; y++) for (let x = r[0]; x < r[0] + 4; x++) if (!inside(x, y)) c.push([x, y]); const back = c.some(q => inside(q[0] + 1, q[1]) || inside(q[0], q[1] + 1)); lots++;
    for (let st = 0; st < 3; st++) { const P = T.plan(c, inside, st, back), used = {}; let bad = 0; P.forEach(p => { for (let b = 0; b < p.s[1]; b++) for (let a = 0; a < p.s[0]; a++) { const k = (p.x + a) + ',' + (p.y + b); if (used[k] || !c.some(q => q.join() === k)) bad++; used[k] = 1; } }); is(!bad, size + ' ' + id + ' 階段 ' + st + '：都在工地裡、沒有重疊', P); is(JSON.stringify(P) === JSON.stringify(T.plan(c, inside, st, back)), '每次結果相同'); if (c.length === 16) is(P.map(p => p.k).sort().join() === WANT[st].join(), '階段 ' + st + ' 的東西和確認的表一樣', P.map(p => p.k)); } }
  is(lots > 0 && C.save.dump(S) === before, size + '×' + size + '：不會改到存檔'); }
console.log((no ? '❌' : '✅') + ' 工地佈置：通過 ' + ok + '，失敗 ' + no); process.exit(no ? 1 : 0);
