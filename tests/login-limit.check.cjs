// 限制猜密碼、復原前備份的保留格測試。真正的後端程式＋模擬資料，不會連線。執行：node tests/login-limit.check.cjs
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), make = require('./save-hub.lib.cjs');
let P = 0, F = 0; const ok = (n, v, x) => { v ? P++ : F++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); };
const PW = 'secret12', A = 'device00aa', B = 'device00bb', C = 'device00cc';
function world() {
  const h = make(); h.user('amy', 5, 100); h.user('bob', 5, 100); h.user('boss', 1, 0, 0, 'super'); h.user('sir', 1, 0, 0, 'teacher'); const T = h.tabs[h.G('SH.user')]; h.row = n => T.find(r => r[0] === n);
  for (const n of ['amy', 'bob', 'boss', 'sir']) { h.row(n)[1] = 'salt'; h.row(n)[2] = h.G(`hash('salt', '${PW}')`); }
  h.vm.runInContext(fs.readFileSync(path.join(root, 'GAS/星語跨站世界.gs'), 'utf8'), h.ctx);
  h.raw = (action, o) => JSON.parse(h.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action }, o)) } }));
  h.login = (u, pw, dv) => h.raw('login', { username: u, password: pw || PW, dv }); h.bad = (u, n, dv) => { let r; for (let i = 0; i < n; i++) r = h.login(u, 'wrong-' + i, dv); return r; }; h.sec = s => h.tick(s * 1000); h.log = () => (h.tabs[h.G('SH.log')] || []).map(r => r.join('|')); return h;
}
const wait = (r, t) => !r.success && !r.token && r.message.includes('請等 ' + t);
{ // 基本：5 次 → 1 分鐘 → 5 分鐘 → 15 分鐘
  const h = world(), snap = JSON.stringify(h.row('amy')); let r = h.bad('amy', 2, A); ok('錯 2 次：和以前一樣的訊息', r.message === '帳號或密碼錯誤', r); r = h.bad('amy', 1, A); ok('錯 3 次：提醒還剩幾次', /再錯 2 次/.test(r.message), r); r = h.bad('amy', 2, A); ok('錯 5 次：等 60 秒', wait(r, '60 秒'), r);
  r = h.login('amy', PW, A); ok('暫停時正確密碼也不能登入', wait(r, '60 秒'), r); ok('輸錯密碼不會改到帳號資料', JSON.stringify(h.row('amy')) === snap); ok('別的帳號不受影響', h.login('bob', PW, A).success);
  h.sec(30); ok('倒數會減少', wait(h.login('amy', 'x', A), '30 秒')); h.sec(31); r = h.bad('amy', 2, A); ok('時間到可以再試，暫停期間的嘗試不計次', r.message === '帳號或密碼錯誤', r); r = h.bad('amy', 1, A); ok('再錯 3 次：5 分鐘', wait(r, '5 分鐘'), r);
  h.sec(301); r = h.bad('amy', 3, A); ok('再錯 3 次：15 分鐘', wait(r, '15 分鐘'), r); ok('GM 日誌有一筆，沒有密碼', h.log().filter(x => /登入連續失敗/.test(x) && /amy/.test(x)).length === 1 && !h.log().some(x => /wrong-/.test(x)), h.log()); h.sec(901); r = h.bad('amy', 3, A); ok('最多就是 15 分鐘', wait(r, '15 分鐘'), r);
  h.sec(901); ok('時間到，正確密碼可以登入', h.login('amy', PW, A).success); r = h.bad('amy', 1, A); ok('登入成功後重新計算', r.message === '帳號或密碼錯誤', r); h.bad('amy', 3, A); h.sec(21700); r = h.bad('amy', 1, A); ok('6 小時後歸零', r.message === '帳號或密碼錯誤', r);
}
{ // 登入過的裝置分開算
  const h = world(); ok('第一次登入：記住裝置', h.login('amy', PW, A).success && h.row('amy')[12] === A && h.tabs[h.G('SH.user')][0][12] === '登入裝置', h.row('amy')); let r = h.bad('amy', 5, B); ok('同學的裝置被暫停', wait(r, '60 秒'), r);
  ok('換一個裝置編號也逃不掉', wait(h.login('amy', 'x', C), '60 秒') && wait(h.login('amy', 'x'), '60 秒') && wait(h.login('amy', 'x', 'BAD ID!'), '60 秒')); ok('玩家自己的裝置照常登入', h.login('amy', PW, A).success); ok('自己登入後，同學的暫停不會被解除', wait(h.login('amy', 'x', B), '60 秒'));
  r = h.bad('amy', 5, A); ok('自己的裝置猜錯太多次一樣暫停', wait(r, '60 秒'), r); h.sec(61); for (let i = 0; i < 10; i++) h.login('amy', PW, 'device10' + i); ok('最多記 8 台，存檔和其他欄位不變', h.row('amy')[12].split(' ').length === 8 && h.row('amy')[11] === h.SID.amy, h.row('amy'));
  const n = h.row('amy')[12]; h.login('amy', PW, 'device109'); ok('同一台再登入：不重複寫', h.row('amy')[12] === n); ok('沒有裝置編號的舊網頁照樣登入', h.login('bob', PW).success && !h.row('bob')[12]);
}
{ // 不存在的帳號、同時很多次、快取壞掉
  const h = world(); let r = h.bad('nobody', 5, A); ok('不存在的帳號：反應一樣，看不出差別', wait(r, '60 秒'), r); ok('不存在的帳號：不寫日誌', (h.sec(61), h.bad('nobody', 3, A), h.sec(301), h.bad('nobody', 3, A), !h.log().some(x => /nobody/.test(x))));
  h.ctx.__k = "lg_x_amy"; h.G("(function(){ for (var i = 0; i < 30; i++) lgFail('amy', __k, true); })()"); r = h.login('amy', PW, A); ok('同時送 30 次：全部都算，直接 15 分鐘', wait(r, '15 分鐘'), r);
  const g = world(); g.ctx.__ubusy = true; r = g.bad('amy', 5, A); ok('備份正在用那把鎖：一樣會計算', wait(r, '6') || wait(r, '1'), r); g.ctx.__ubusy = false; const cs = g.ctx.CacheService; g.ctx.CacheService = { getScriptCache() { throw Error('x'); } }; ok('快取服務壞掉：正確密碼仍可登入，錯的仍擋下', g.login('amy', PW, A).success && !g.login('amy', 'nope123', A).success); g.ctx.CacheService = cs;
  g.G("var __ll = lgLearn; lgLearn = function () { throw new Error('x'); }"); ok('記不住裝置：照樣登入', g.login('bob', PW, A).success);
}
{ // GM 解除、重設密碼
  const h = world(); h.bad('amy', 5, A); let r = h.post('sir', 'adminLoginUnlock', { name: 'boss' }); ok('教師不能解除管理員', !r.success, r); r = h.post('bob', 'adminLoginUnlock', { name: 'amy' }); ok('一般玩家不能用', !r.success && wait(h.login('amy', PW, A), '60 秒'), r);
  r = h.post('boss', 'adminLoginUnlock', { name: 'amy' }); ok('GM 解除後馬上可以登入，有日誌', r.success && r.was === true && h.login('amy', PW, A).success && h.log().some(x => /解除登入限制/.test(x)), r); r = h.post('boss', 'adminLoginUnlock', { name: 'amy' }); ok('沒有被限制：說清楚', r.success && r.was === false, r);
  h.bad('amy', 5, A); r = h.post('boss', 'adminLoginUnlock', { name: 'amy' }); ok('登入過的裝置也解得開', r.was && h.login('amy', PW, A).success, r); h.bad('amy', 5, B); r = h.post('boss', 'adminResetPassword', { name: 'amy', password: 'newpass9' }); ok('重設密碼：同時解除限制', r.success && h.login('amy', 'newpass9', B).success, r); ok('舊密碼不能用', !h.login('amy', PW, B).success);
}
{ // 跨站綁定用同一套
  const h = world(), x = pw => h.raw('xwLink', { world: 'math', wid: 'w-123', wname: '小數', username: 'amy', password: pw }); let r; for (let i = 0; i < 5; i++) r = x('bad' + i + 'xx'); ok('跨站綁定：猜錯 5 次也暫停', wait(r, '60 秒') || wait(r, '1 分鐘') || wait(r, '59 秒') || wait(r, '5'), r); ok('兩邊一起算', wait(h.login('amy', 'x', B), '')); h.sec(61); r = x(PW); ok('正確密碼：照常綁定', r.success, r);
  h.G('lgAuth = undefined'); r = x('zzzzzz'); ok('主程式還是舊版：照原本的方式', r.message === '星語帳號或密碼錯誤', r); ok('?ver=1 看得到', JSON.stringify(JSON.parse(world().ctx.doGet({ parameter: { ver: '1' } })).lock) === '{"main":1,"hub":1,"xw":2}');
}
{ // 復原前備份：先用空格，滿了換最舊的
  const h = world(), U = 'amy', dv = 'device0001'; h.row('boss')[11] = ''; h.row('sir')[11] = ''; h.post(U, 'upload', { data: h.save(U), rev: 0, sq: -1, dv }); h.post('bob', 'upload', { data: h.save('bob'), rev: 0, sq: -1, dv }); for (const op of ['test', 'backup', 'copy']) h.post('boss', 'adminSave', { op }); ok('切換到 Firestore', h.post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success);
  const D = () => h.post(U, 'download'), slots = () => [0, 1, 2, 3, 4].map(i => { const d = h.FS.docs.get('players/' + h.SID[U] + '/hist/r' + i); return d ? +Object.values(d.f.sq)[0] : null; }), force = (n, extra) => { for (let i = 0; i < (extra || 0); i++) { const d = D(); h.post(U, 'upload', { data: Object.assign({}, d.data, { zodiac_learn_amy: '{"n":' + n + i + '}' }), rev: d.rev, sq: d.sq, dv }); } const d = D(); const r = h.post(U, 'upload', { data: Object.assign({}, d.data, { zodiac_learn_amy: '{"f":' + n + '}' }), rev: d.rev, sq: d.sq, dv, force: 1 }); return [d.sq, r]; };
  const kept = []; for (let i = 0; i < 5; i++) { const [q, r] = force(i, 4); if (!r.success) ok('強制覆蓋', false, r); kept.push(q); } ok('間隔都是 5（舊算法會全部擠在同一格）', new Set(kept.map(x => x % 5)).size === 1, kept); ok('5 次都留得住', slots().slice().sort((a, b) => a - b).join() === kept.join(), [kept, slots()]);
  const [q6] = force(6, 2); ok('第 6 次：只換掉最舊的', slots().slice().sort((a, b) => a - b).join() === kept.slice(1).concat(q6).join(), [kept, q6, slots()]); const [q7] = force(7, 0); ok('第 7 次：再換下一個最舊的', slots().slice().sort((a, b) => a - b).join() === kept.slice(2).concat(q6, q7).join(), slots());
  const at = h.post('boss', 'adminSave', { op: 'hist', name: U }), old = (at.hist || []).filter(x => /^r/.test(x.id)); let r = h.post('boss', 'adminSave', { op: 'restore', name: U, src: 'hist', id: 'r' + slots().indexOf(q7), reason: '測試', confirm: U }); ok('GM 復原：成功，內容正確', r.success && D().data.zodiac_learn_amy === '{"f":6}', [r, D().data.zodiac_learn_amy, at.message, old.length]); ok('復原前的版本也留下來了', slots().includes(q7) && slots().filter(x => x != null).length === 5, slots());
  const h2 = h; h2.G("var __gc2 = gdCall; gdCall = function (p, b) { if (b && b.mask && b.mask.fieldPaths.join() === 'at') throw new Error('讀不到'); return __gc2(p, b); }"); const [q8, r8] = force(8, 0); ok('讀不到格子清單：照原本的算法，備份還是有', r8.success && slots().includes(q8), [r8, slots()]);
}
console.log((F ? '❌ ' : '✅ ') + '登入限制、復原前備份：通過 ' + P + '，失敗 ' + F); process.exit(F ? 1 : 0);
