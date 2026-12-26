/* 把 games/list.js 的設定和各遊戲的 rules.js 寫進 GAS/星辰遊樂園.gs。改過遊戲規則、星數或新增遊戲後執行：node tools/同步遊樂園規則.cjs */
const fs = require('fs'), path = require('path'), ROOT = process.argv[2] && process.argv[2] !== '--check' ? process.argv[2] : path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const w = {}; new Function('window', rd('games/list.js'))(w); const G = {};
w.PARK_GAMES.forEach(g => { const o = { cat: g.cat, check: g.check, min: g.min, stars: g.stars }; if (g.check === 'limit') { o.rate = g.rate; o.cap = g.cap; } if (g.sum) o.sum = 1; if (g.diff && g.check === 'limit') o.diff = 1; if (g.modes) o.modes = g.modes.map(m => m[0]); G[g.id] = o; });
const code = ['games/shared/rng.js'].concat(w.PARK_GAMES.filter(g => g.check === 'replay').map(g => 'games/' + g.id + '/rules.js')).map(rd).join('');
const f = 'GAS/星辰遊樂園.gs', old = rd(f), nw = old.replace(/(\/\* pk-rules 開始[^\n]*\n)[\s\S]*?(\/\* pk-rules 結束 \*\/)/, (_, a, b) => a + 'var PK_GAMES = ' + JSON.stringify(G) + ';\n' + code + b);
const f2 = 'GAS/星辰多人遊戲.gs', old2 = rd(f2), code2 = (w.PARK_MULTI || []).map(g => rd('games/' + g.id + '/rules.js')).join(''), nw2 = old2.replace(/(\/\* mp-rules 開始[^\n]*\n)[\s\S]*?(\/\* mp-rules 結束 \*\/)/, (_, a, b) => a + code2 + b);
const f3 = 'GAS/星語同樂會.gs', old3 = rd(f3), nw3 = old3.replace(/(\/\* pt-rules 開始[^\n]*\n)[\s\S]*?(\/\* pt-rules 結束 \*\/)/, (_, a, b) => a + rd('games/party/rules.js') + b);
if (process.argv.includes('--check')) { console.log(old === nw && old2 === nw2 && old3 === nw3 ? '✅ 一致' : '❌ 不一致，請執行 node tools/同步遊樂園規則.cjs'); process.exit(old === nw && old2 === nw2 && old3 === nw3 ? 0 : 1); }
if (old3 !== nw3) fs.writeFileSync(path.join(ROOT, f3), nw3); if (old2 !== nw2) fs.writeFileSync(path.join(ROOT, f2), nw2); if (old !== nw) fs.writeFileSync(path.join(ROOT, f), nw); console.log('已同步 ' + Object.keys(G).length + ' 款遊戲');
