// 貨幣來源檢查（3-3，只觀察）。真正的後端程式＋模擬資料，不會連線。執行：node tests/currency-source.check.cjs
const make = require('./save-hub.lib.cjs'); let pass = 0, fail = 0; const ok = (n, v, x) => { v ? pass++ : fail++; console.log((v ? '  ok ' : '❌ ') + n, v ? '' : JSON.stringify(x)); };
const h = make(); for (const n of ['amy', 'bob', 'cat', 'dan', 'eve']) h.user(n, 5, 1000, 100); h.user('boss', 1, 1000, 0, 'super'); h.user('art', 1, 0, 0, 'art');
let q = 0; const wal = n => h.post(n, 'getWallet').wallet, add = (n, d, log) => { const b = wal(n), w = { ...b }; Object.keys(d).forEach(k => w[k] = (+w[k] || 0) + d[k]); return h.post(n, 'saveWallet', { wallet: { ...w, m: { id: 'src' + String(++q).padStart(8, '0'), b, t: [] } }, at: h.now(), log: log.map(x => ({ at: h.now(), ...x })) }); };
const rep = (o, who) => h.post(who || 'boss', 'adminSrc', o || {}), row = (r, n) => r.rows.find(x => x.name === n), led = n => h.tabs[h.G('SH.ledg')].filter(r => r[1] === n);
let r = rep(); ok('還沒有紀錄：空白、不出錯', r.success && r.total === 0 && r.since === 0 && r.stat.length === 4, r);
/* 正常玩家 */
add('amy', { starCoin: 300, starGem: 5 }, [{ k: 'starCoin', d: 200, src: '星辰守護戰' }, { k: 'starCoin', d: 100, src: '單字冒險' }, { k: 'starGem', d: 5, src: '每日簽到' }]);
r = rep(); let a = row(r, 'amy'); ok('正常：加總對、沒有標示', a.lv === 0 && a.sum.starCoin === 300 && a.sum.starGem === 5 && a.src.length === 3 && !r.bad && !r.warn, a);
ok('紀錄的備註寫玩家端和筆數', led('amy').every(x => /^玩家端・1 筆$/.test(x[7])), led('amy'));
add('amy', { starCoin: -100 }, [{ k: 'starCoin', d: -100, src: '卡牌遊戲：商店' }]); ok('花費不算增加', row(rep(), 'amy').sum.starCoin === 300);
/* 分很多次增加 */
const logN = () => (h.tabs[h.G('SH.log')] || []).filter(x => x[3] === '錢包異常增加').length, n0 = logN(); for (let i = 0; i < 4; i++) add('bob', { starCoin: 9000 }, [{ k: 'starCoin', d: 9000, src: '遊戲內' }]);
let b = row(rep(), 'bob'); ok('分 4 次加 36000：原本的提醒抓不到，這裡看得到', logN() === n0 && b.lv === 2 && b.sum.starCoin === 36000 && /一天增加 36000/.test(b.why[0]), b);
ok('只觀察：錢沒有被擋或扣', wal('bob').starCoin === 37000);
/* 假冒、沒有來源、不認得 */
add('cat', { starGem: 50 }, [{ k: 'starGem', d: 50, src: '郵件獎勵' }]); let c = row(rep(), 'cat'); ok('自稱郵件獎勵：標示', c.lv === 2 && /自稱「郵件獎勵」/.test(c.why[0]), c);
add('dan', { starCoin: 70 }, []); let d = row(rep(), 'dan'); ok('沒有來源：留意', d.lv === 1 && /沒有標示來源/.test(d.why[0]), d);
add('dan', { starCoin: 5 }, [{ k: 'starCoin', d: 5, src: '<b>怪名稱</b>' }]); ok('不認得的來源：留意', row(rep(), 'dan').why.some(x => /不在名單/.test(x)));
add('eve', { starCoin: 40 }, [{ k: 'starCoin', d: 20, src: '第 12 關　單字卡' }, { k: 'starCoin', d: 20, src: '星辰迷宮 第 3 關' }]); ok('單字卡、星辰迷宮是認得的來源', row(rep(), 'eve').lv === 0, row(rep(), 'eve'));
/* 離線很多天 */
const t = h.now(); add('eve', { starCoin: 300 }, [0, 1, 2].map(i => ({ k: 'starCoin', d: 100, src: '單字冒險', at: t - i * 864e5 }))); let e = row(rep(), 'eve'); ok('離線 3 天一起上傳：標出跨 3 天', e.span === 3 && e.lv === 0, e);
/* 雲端自己發的不算 */
const before = JSON.stringify(row(rep(), 'amy')); h.G("putWallet('amy', Object.assign({}, getWallet('amy').wallet, { starCoin: 99999 }), Date.now(), getWallet('amy'), '郵件獎勵', 'tx1')"); ok('真正由雲端發的郵件獎勵不列入', JSON.stringify(row(rep(), 'amy')) === before);
h.G("ledgAdd([{ name: 'amy', k: 'starCoin', d: 88888, src: '遊戲內', bal: 1 }])"); ok('更新前沒有標記的舊紀錄不列入', JSON.stringify(row(rep(), 'amy')) === before);
/* 權限 */
add('boss', { starCoin: 90000 }, [{ k: 'starCoin', d: 90000, src: '遊戲內' }]); ok('管理員自己的帳號不列入', !row(rep(), 'boss'));
ok('玩家不能看', !rep({}, 'amy').success); ok('沒有權限的管理員不能看', !rep({}, 'art').success); ok('登入憑證不對不能看', !JSON.parse(h.ctx.doPost({ postData: { contents: JSON.stringify({ action: 'adminSrc', username: 'boss', token: 'x' }) } })).success);
/* 排序、統計、天數 */
r = rep(); ok('可疑的排前面', r.rows[0].lv === 2 && r.rows[r.rows.length - 1].lv === 0 && r.bad === 2 && r.warn === 1 && r.total === 5, r.rows.map(x => [x.name, x.lv]));
const st = r.stat.find(x => x.k === 'starCoin'); ok('統計：人次、中間值、最高', st.n === 4 && st.mid === 300 && st.max === 36000 && st.ref === 30000, st);
const N = JSON.stringify(h.tabs); rep({ days: 999 }); ok('天數最多 30；只看不改任何資料', rep({ days: 999 }).days === 30 && JSON.stringify(h.tabs) === N);
ok('版本號', JSON.parse(h.ctx.doGet({ parameter: { ver: '1' } })).src === 2);
console.log(`\n${fail ? '❌' : '✅'} 貨幣來源檢查：通過 ${pass}，失敗 ${fail}`); process.exit(fail ? 1 : 0);
