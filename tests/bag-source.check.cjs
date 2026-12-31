// 卡片、道具、星數來源檢查（3-4，只觀察）。真正的後端程式＋模擬資料，不會連線。執行：node tests/bag-source.check.cjs
const make = require('./save-hub.lib.cjs'); let pass = 0, fail = 0; const ok = (n, v, x) => { v ? pass++ : fail++; console.log((v ? '  ok ' : '❌ ') + n, v ? '' : JSON.stringify(x)); };
const h = make(), { post, G } = h; G("var __cfg = {}; cfgPub = function () { return __cfg; };");
h.tick(864e5 + 4 * 36e5 - (h.now() % 864e5)); // 固定從台灣時間中午開始，免得剛好跨過午夜
const D = {}, card = (cid, star, uid) => ({ uid: uid || 'c' + cid, cid, stage: 0, star, lv: 1 });
const user = n => { h.user(n, 5, 1000, 100); D[n] = { cards: [card(1, 1)], inv: { ex: {}, dup: {}, mats: {}, cfrag: {} }, items: { exp_s: 5 }, rev: 0 }; up(n); };
const pack = n => h.save(n, { ['zodiac_cg_cards_' + n]: JSON.stringify(D[n].cards), ['zodiac_cg_inv_' + n]: JSON.stringify(D[n].inv), ['zodiac_items_' + n]: JSON.stringify(D[n].items) });
function up(n, f, src) { if (f) f(D[n]); h.tick(60000); const r = post(n, 'upload', { data: pack(n), rev: D[n].rev, src }); if (!r.success || r.conflict) throw Error(n + JSON.stringify(r).slice(0, 200)); D[n].rev = r.rev; return r; }
const rep = (o, who) => post(who || 'boss', 'adminSrc', { kind: 'bag', ...o }), row = n => rep().rows.find(x => x.name === n), led = n => h.tabs[G('SH.ledg')].filter(r => r[1] === n);
const tx = (n, kind, what, res) => h.ctx.txAdd(n, kind, what, 1, 0, '', '', 't' + Math.random(), res), pull = (n, a) => tx(n, 'summon', '', { pulls: a });
h.user('boss', 1, 0, 0, 'super'); h.user('art', 1, 0, 0, 'art');
let r = rep(); ok('沒有紀錄：空白、不出錯', r.success && r.kind === 'bag' && r.total === 0, r);
/* 召喚 */
user('amy'); ok('第一次上傳：不列入（沒有可以比較的）', !row('amy'));
pull('amy', [{ rar: 'SSR' }, { rar: 'N' }, { rar: 'N', item: true }]); up('amy', d => { d.cards.push(card(9, 4)); d.inv.dup[1] = 1; d.items.exp_s++; });
let a = row('amy'); ok('抽到 SSR 新角色＋N 重複卡：正常', a.lv === 0 && a.cards.find(c => c.r === 'SSR').ok === 1 && a.ids[0].id === 9, a); ok('資源紀錄寫下是哪一張卡', led('amy').some(x => x[2] === 'card:9' && x[3] === 1));
up('amy', d => { d.cards.push(card(10, 4)); }); a = row('amy'); ok('再多一張 SSR 沒有來源：標示', a.lv === 2 && /SSR 卡增加 2 張，查得到來源的只有 1 張/.test(a.why[0]), a); ok('只觀察：卡片還在雲端存檔裡', JSON.parse(post('amy', 'download').data.zodiac_cg_cards_amy).length === 3);
/* 換卡、星數 */
user('bob'); up('bob', d => { d.cards = [card(9, 4, 'x9')]; }); let b = row('bob'); ok('丟掉 N 換成 SSR（總數沒變）：看得到', b.lv === 2 && /SSR 卡增加 1 張/.test(b.why[0]), b);
user('cat'); pull('cat', [{ rar: 'SSR' }]); up('cat', d => { d.cards.push(card(9, 10)); }); let c = row('cat'); ok('新卡直接 10★：標示', c.lv === 2 && c.why.length === 1 && /卡片 9：新卡直接是 10★，初始應該是 4★/.test(c.why[0]), c);
user('dan'); up('dan', d => { d.cards[0].cid = 9; }); let d = row('dan'); ok('同一張卡改卡號：標示', d.why.some(x => /1 被換成卡片 9/.test(x)), d);
user('eve'); up('eve', x => { x.cards[0].star = 9; }, 'GM修改玩家・boss'); let e = row('eve'); ok('自稱 GM 也躲不過星數檢查', e && e.lv === 2 && /升星沒有經過雲端驗證/.test(e.why[0]) && !led('eve').some(x => /^GM/.test(x[4])), e);
/* 合法來源 */
user('fay'); h.ctx.mailAdd ? 0 : 0; h.tabs[G('SH.mail')].push(['m1', 'fay', '禮物', '', JSON.stringify([{ k: 'card:9', n: 1 }, { k: 'cf:10', n: 100 }, { k: 'wq_charm', n: 300 }]), '', new Date(h.now()), 'GM']); ok('領信成功', post('fay', 'claim', { ids: ['m1'] }).success);
up('fay', x => { x.cards.push(card(9, 4)); x.inv.cfrag[10] = 60; x.items.wq_charm = 300; }); ok('信件送的卡片、碎片、道具：正常', row('fay').lv === 0, row('fay'));
up('fay', x => { x.inv.cfrag = {}; x.cards.push(card(10, 4)); }); ok('碎片集滿合成角色：正常', row('fay').lv === 0, row('fay'));
user('gil'); tx('gil', 'tower', '', { card: 89 }); up('gil', x => { x.cards.push(card(89, 4)); }); ok('試煉塔限定卡：正常', row('gil').lv === 0, row('gil'));
user('hal'); pull('hal', [{ rar: 'SR', sh: 10 }]); up('hal', x => { x.inv.cfrag[7] = 10; }); ok('召喚到碎片：正常', row('hal').lv === 0, row('hal')); up('hal', x => { x.inv.cfrag[7] = 40; }); ok('碎片多出來：留意', row('hal').lv === 1, row('hal'));
user('ida'); up('ida', x => { x.inv.dup[9] = 1; }); up('ida', x => { x.inv.dup = {}; x.cards.push(card(9, 4)); }); ok('重複卡變成角色卡：只算 1 張', row('ida').cards[0].n === 1, row('ida'));
user('jim'); const w = post('jim', 'getWallet').wallet, W = { ...w, starShard: 5000 }; G("putWallet('jim', Object.assign({}, getWallet('jim').wallet, { starShard: 5000 }), Date.now(), getWallet('jim'), 'GM調整・boss', 't')"); post('jim', 'saveWallet', { wallet: { ...W, starShard: 3800, m: { id: 'aaaaaaaa1', b: W, t: [] } }, at: h.now(), log: [{ k: 'starShard', d: -1200, src: '卡牌遊戲：商店', at: h.now() }] });
up('jim', x => { x.cards.push(card(9, 4)); }); ok('用碎片在商店換角色：正常', row('jim').lv === 0, row('jim'));
/* 道具 */
user('kim'); for (let i = 0; i < 5; i++) up('kim', x => { x.items.evo_l = (x.items.evo_l || 0) + 4; }); let k = row('kim'); ok('道具分 5 次少量增加：當天加總看得到', k.lv === 1 && /一天增加約 240000/.test(k.why[0]), k);
user('leo'); tx('leo', 'buy', '道具｜evo_l｜20', { got: 20 }); up('leo', x => { x.items.evo_l = 20; }); ok('商店買的：正常', row('leo').lv === 0, row('leo'));
user('mia'); tx('mia', 'matst', '', { drops: [{ k: 'eh_fire', n: 150 }] }); up('mia', x => { x.items.eh_fire = 150; }); ok('素材關卡掉落：正常', row('mia').lv === 0, row('mia')); up('mia', x => { x.items.wq_potion = 150; }); ok('不能交易的道具一天多 150 個：留意', row('mia').lv === 1, row('mia'));
user('ned'); up('ned', x => { x.cards.push(card(77777, 4)); }); ok('不存在的卡號：標示、不出錯', row('ned').lv === 2 && /77777/.test(row('ned').why.join()), row('ned'));
const n0 = led('amy').length; h.ctx.ledgItems('amy', pack('amy'), { ...pack('amy'), zodiac_cg_cards_amy: JSON.stringify([...D.amy.cards, card(19, 10)]) }, 'GM修改玩家・boss', '', true); ok('GM 給的卡：有紀錄、不列入可疑', led('amy').length > n0 && row('amy').cards.find(x => x.r === 'SSR').n === 2);
/* 新舊存檔輪流上傳：同一批東西反覆減少又增加 */
user('oli'); pull('oli', Array(3).fill({ rar: 'SSR' })); for (let i = 0; i < 12; i++) { up('oli', x => { x.inv.dup[9] = 3; x.items.exp_s = 900; }); up('oli', x => { x.inv.dup = {}; x.items.exp_s = 5; }); }
let o = row('oli'); ok('反覆增減 12 次：卡片只算 3 張、道具只算 895 個，並標出反覆變動', o.cards.find(c => c.r === 'SSR').n === 3 && o.items.find(t => t.k === 'exp_s').n === 895 && o.flip > 10000 && !o.why.some(t => /SSR/.test(t)), o);
up('oli', x => { x.inv.dup[9] = 8; }); ok('反覆變動裡真的多出來的卡，仍然抓得到', /SSR 卡增加 8 張，查得到來源的只有 3 張/.test(row('oli').why.join()), row('oli')); ok('正常玩家沒有反覆變動的標示', !row('amy').flip && !row('kim').flip);
user('pia'); up('pia', x => { x.items.evo_l = 15; }); up('pia', x => { x.items.evo_l = 0; }); up('pia', x => { x.items.evo_l = 15; }); ok('用掉再補滿：至少算到最高的那一次', row('pia').items.find(t => t.k === 'evo_l').n === 15 && row('pia').lv === 1, row('pia'));
/* 存檔曾經大量減少 */
ok('正常玩家沒有「大量減少」', !row('amy').lost.length && !row('kim').lost.length && !row('oli').lost.length, row('oli'));
{ const I = { a1: 1, a2: 2, a3: 3, a4: 4, a5: 5 }, wipe = x => { x.cards = [card(1, 1)]; x.items = {}; }, full = x => { x.cards = [1, 2, 3, 4, 5].map(i => card(i, 1)); x.items = { ...I }; };
user('quin'); up('quin', full); up('quin', wipe); let q = row('quin'); ok('卡片 5 → 1、道具歸零：列出來，排最前面', q.lost.length === 1 && q.lost[0].cards.join() === '5,1' && q.lost[0].items === 5 && rep().rows[0].name === 'quin' && rep().lost === 1, q);
up('quin', full); q = row('quin'); ok('之後恢復：改列為已恢復', !q.lost.length && q.back === 1, q); up('quin', wipe); up('quin', x => { x.cards.push(card(2, 1)); x.items = { a1: 1 }; }); q = row('quin'); ok('重新開始一點點，不算恢復', q.lost.length === 1 && q.back === 1, q);
user('rose'); up('rose', full); up('rose', x => { x.items = {}; }); ok('只有道具歸零也列出', row('rose').lost[0].cards === null && row('rose').lost[0].items === 5); 
user('sam'); up('sam', x => { x.inv.dup = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }; }); up('sam', x => { x.inv.dup = {}; }); ok('分解重複卡不算', !row('sam').lost.length, row('sam')); user('tia'); up('tia', x => { x.items = { ...I }; }); up('tia', x => { x.items.a1 = 0; x.items.a2 = 1; }); ok('正常使用道具不算', !row('tia').lost.length, row('tia')); }
/* 空的卡片清單不能蓋掉雲端 */
{ const n = 'amy', before = post(n, 'download').data.zodiac_cg_cards_amy; for (const v of ['[]', '[ ]', '{}', 'null', '']) { const p = pack(n); p.zodiac_cg_cards_amy = v; const r = post(n, 'upload', { data: p, rev: D.amy.rev }); if (!r.shrink || post(n, 'download').data.zodiac_cg_cards_amy !== before) ok('擋下 ' + v, 0, r); } ok('卡片清單是空的（5 種寫法）：不覆蓋，請玩家選擇', post(n, 'download').data.zodiac_cg_cards_amy === before);
const p = pack(n); p.zodiac_cg_prog_amy = '{}'; ok('關卡進度是空的：不覆蓋', post(n, 'upload', { data: p, rev: D.amy.rev }).shrink); const e = pack(n); e.zodiac_cg_cards_amy = '[]'; let err = ''; try { const s = h.ctx.mktSync({ name: n, role: 'player' }, { data: e, rev: D.amy.rev }); } catch (x) { err = x.message; } ok('交易所同步也不能用空清單覆蓋', /不完整/.test(err), err);
h.user('new1', 1, 0, 0); const f = h.save('new1', { zodiac_cg_cards_new1: '[]', zodiac_cg_prog_new1: '{}' }); ok('新玩家還沒有卡片：可以正常存檔', post('new1', 'upload', { data: f, rev: 0 }).success && !post('new1', 'upload', { data: { ...f, zodiac_learn_new1: '{"n":2}' }, rev: 0 }).shrink); const g = pack(n); g.zodiac_cg_cards_amy = '[]'; const r = post(n, 'upload', { data: g, rev: D.amy.rev, force: 1 }); ok('玩家自己確認要覆蓋：仍然可以（原本的規則）', r.success && !r.shrink, r); up(n); }
/* 權限、只看不改 */
ok('玩家、沒有權限的管理員不能看', !rep({}, 'amy').success && !rep({}, 'art').success); const T = JSON.stringify(h.tabs); r = rep({ days: 30 }); ok('可疑的排前面；只看不改任何資料', r.rows[0].lv === 2 && r.rows[r.rows.length - 1].lv === 0 && JSON.stringify(h.tabs) === T);
G('var __n = 0, __c = cfgPub; cfgPub = function () { __n++; return __c(); };'); G('MKT_RAR_MEMO = null'); rep(); ok('打開頁面只讀遊戲設定 1～2 次（不是每張卡一次）', G('__n') <= 2, G('__n')); G('__n = 0'); h.ctx.ledgDiff('amy', { zodiac_cg_cards_amy: '[]' }, { zodiac_cg_cards_amy: JSON.stringify(Array.from({ length: 60 }, (_, i) => card(i + 1, 1, 'q' + i))) }, 's'); ok('一次多 60 張新卡：存檔只讀設定 1 次', G('__n') === 1, G('__n'));
{ const mid = Math.floor(h.now() / 864e5) * 864e5 + 16 * 36e5, f = h.ctx.dayMemo(), y = t => h.ctx.ymd(new Date(t)); ok('日期換算：台灣午夜前後分在不同天，和原本的算法一樣', f(mid - 1000) !== f(mid + 1000) && [-36e5, -1, 0, 1, 36e5].every(d => f(mid + d) === y(mid + d)), [f(mid - 1000), f(mid + 1000)]); }
/* 大量資料：模擬正式環境 14 人、5000 筆紀錄 */
{ const L = [], now = h.now(); for (let i = 0; i < 5000; i++) L.push({ at: now - i * 60000, name: ['amy', 'bob', 'cat'][i % 3], k: i % 2 ? 'item:dup:' + (i % 88 + 1) : 'item:exp_s', d: 1, src: '遊戲進度同步', note: '' }); let y = 0; const f0 = h.ctx.Utilities.formatDate; h.ctx.Utilities.formatDate = (...a) => { y++; return f0(...a); }; G('__n = 0'); const t = Date.now(); h.ctx.bagReport(L, 7, () => true); h.ctx.Utilities.formatDate = f0; ok('5000 筆：' + (Date.now() - t) + ' 毫秒，讀設定 ' + G('__n') + ' 次、換算日期 ' + y + ' 次', G('__n') <= 2 && y < 120); }
/* 速度：200 張卡、300 種重複卡的存檔 */
const big = x => ({ zodiac_cg_cards_z: JSON.stringify(Array.from({ length: 200 }, (_, i) => card(i % 88 + 1, 4, 'u' + i + (i > 197 ? x : '')))), zodiac_cg_inv_z: JSON.stringify({ dup: Object.fromEntries(Array.from({ length: 88 }, (_, i) => [i + 1, 3])), ex: {}, cfrag: {} }), zodiac_items_z: '{"exp_s":5}' }), A = big('a'), B = big('b'), t0 = Date.now(); for (let i = 0; i < 100; i++) h.ctx.ledgDiff('z', A, B, 's'); const ms = (Date.now() - t0) / 100; ok('存檔比對一次 ' + ms.toFixed(1) + ' 毫秒', ms < 30);
console.log(`\n${fail ? '❌' : '✅'} 卡片道具來源檢查：通過 ${pass}，失敗 ${fail}`); process.exit(fail ? 1 : 0);
