// 快速存檔測試：只等 Firestore、錢包一起送、後續工作排隊補做。真正的 GAS 程式，資料都是模擬的。執行：node tests/save-fast.check.cjs
const h = require('./save-hub.lib.cjs')(), { user, post, props, FS, G, SID, save, ctx, tabs, drive } = h; let P = 0, F = 0; const ok = (n, v, x) => { v ? P++ : F++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 700)); };
user('amy', 5, 100); user('bob', 5, 100); user('boss', 1, 0, 0, 'super'); tabs[G('SH.user')].find(r => r[0] === 'boss')[11] = ''; const dv = 'device0001', K = k => 'zodiac_' + k + '_amy', key = 'SVL_' + SID.amy;
const reads = {}; for (const f of ['findUser', 'rankRead', 'getWalletSheet', 'mktBagRow', 'ttRowsOf']) { G(`var __o_${f} = ${f}; ${f} = function (a) { __hit('${f}'); return __o_${f}(a); };`.replace(/^/, '')); } ctx.__hit = f => reads[f] = (reads[f] || 0) + 1;
const coin = n => (G("getWalletSheet('" + n + "')") || { wallet: {} }).wallet.starCoin, ledg = () => (tabs[G('SH.ledg')] || []).slice(1), late = () => [...FS.docs.keys()].filter(k => /\/late\//.test(k)), job = () => props[key] && JSON.parse(props[key]);
post('amy', 'upload', { data: save('amy', { [K('items')]: '{"exp_s":1}' }), rev: 0, sq: -1, dv }); for (const op of ['test', 'backup', 'copy']) post('boss', 'adminSave', { op }); ok('切換', post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success); post('boss', 'adminSave', { op: 'warm' });
let d = post('amy', 'download'), D = d.data; post('amy', 'syncCheck'); post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv }); // 身分已在快取
{ // 只做必要的事
  Object.keys(reads).forEach(k => delete reads[k]); drive.down = true; D = Object.assign({}, D, { [K('items')]: '{"exp_s":4}', [K('stats')]: '{"lv":6}' }); const n0 = FS.calls, r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv, src: 'logout' }); drive.down = false;
  ok('登出存檔成功，Drive 壞掉也不影響', r.success && r.sq === d.sq + 1 && r.pf && r.pf.t >= 0, r); ok('回覆前完全不讀寫試算表', Object.keys(reads).length === 0, reads); ok('Firestore 只跑兩趟（讀、寫）', FS.calls - n0 === 2, FS.calls - n0); ok('後續工作有排隊', job() && job().s === 1 && job().c === 1 && job().L.length === 1, job()); d = r;
  const L0 = ledg().length; post('amy', 'syncCheck'); ok('每分鐘同步補做：等級、排行榜、資源紀錄', tabs[G('SH.user')].find(r => r[0] === 'amy')[8] === 6 && G("rankFind('amy')").lv === 6 && ledg().length === L0 + 1 && ledg().at(-1)[3] === 3, ledg().at(-1)); post('amy', 'syncCheck'); ok('資源紀錄不會重複記', ledg().length === L0 + 1);
}
{ // 重複內容不重寫
  const n = FS.docs.get('players/' + SID.amy).v; let r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv }); ok('內容相同：不重寫、序號不變', r.same === 1 && r.sq === d.sq && FS.docs.get('players/' + SID.amy).v === n, r); r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq - 1, dv }); ok('回應遺失後重送：只算一次', r.success && r.sq === d.sq && !r.diverged, r);
}
const W = (id, w, b, t) => ({ starCoin: w, starGem: 0, wishTicket: 0, starShard: 0, m: { id, b: { starCoin: b }, t: t || [] } });
{ // 錢包和存檔同一筆
  D = Object.assign({}, D, { [K('learn')]: '{"n":9}' }); const at = h.now(); let r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv, src: 'logout', wallet: W('aaaaaaaa1', 150, 100), at, log: [{ k: 'starCoin', d: 50, src: '單字冒險', at }] }); d = r;
  ok('錢包先進 Firestore，回覆收到的編號', r.success && r.wq === 'aaaaaaaa1' && late().length === 1 && coin('amy') === 100, r); r = post('amy', 'getWallet'); ok('換裝置登入讀錢包：金幣已經加上', r.wallet.starCoin === 150 && late().length === 0, r); ok('來源有記到', ledg().some(x => x[4] === '單字冒險' && x[3] === 50));
  r = post('amy', 'saveWallet', { wallet: W('aaaaaaaa1', 150, 100), at, log: [] }); ok('同一編號重送：不重複加', r.wallet.starCoin === 150, r); r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv, wallet: W('aaaaaaaa2', 180, 150), at: h.now(), log: [] }); ok('存檔沒變、只有錢包：也收', r.same && r.wq === 'aaaaaaaa2');
  r = post('amy', 'saveWallet', { wallet: W('aaaaaaaa3', 200, 150, [{ id: 'aaaaaaaa2', w: { starCoin: 180 } }]), at: h.now(), log: [] }); ok('排隊的還沒記就又賺：最後餘額正確', coin('amy') === 200 && post('amy', 'getWallet').wallet.starCoin === 200, r);
}
{ // 別台裝置存過：存檔不收，錢包也不收（退回給玩家端）
  const r = post('amy', 'upload', { data: Object.assign({}, D, { [K('learn')]: '{"n":1}' }), rev: 0, sq: 0, dv: 'device0002', wallet: W('bbbbbbbb1', 300, 200), at: h.now(), log: [] }); ok('衝突：不覆蓋、錢包退回', r.diverged && !r.wq && late().length === 0 && coin('amy') === 200, r); const e = post('amy', 'upload', { data: { [K('character')]: '{}' }, rev: 0, sq: d.sq, dv, src: 'logout' }); ok('空白存檔照樣擋下', e.shrink, e);
}
{ // 寫入失敗：什麼都不留
  const j0 = props[key]; h.cache.set('x', { v: 1, t: 0 }); let r; FS.hook = () => { throw Error('斷線'); }; r = post('amy', 'upload', { data: Object.assign({}, D, { [K('items')]: '{"exp_s":9}' }), rev: 0, sq: d.sq, dv, src: 'logout', wallet: W('cccccccc1', 260, 200), at: h.now(), log: [] }); ok('寫入失敗：回報失敗、排隊還原、金幣不動', !r.success && props[key] === j0 && late().length === 0 && post('amy', 'getWallet').wallet.starCoin === 200, r);
}
{ // 關掉網頁：由排程做完
  D = Object.assign({}, D, { [K('stats')]: '{"lv":7}' }); const r = post('amy', 'upload', { data: D, rev: 0, sq: d.sq, dv, src: 'logout', wallet: W('dddddddd1', 270, 200), at: h.now(), log: [] }); h.tick(120000); const got = {}; props.CF_URL = 'https://cf.test'; props.CF_KEY = 'k'.repeat(30); const real = ctx.UrlFetchApp.fetch; let cfDown = true;
  ctx.UrlFetchApp.fetch = (u, o) => { if (!u.startsWith('https://cf.test')) return real(u, o); const R = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b) }); if (cfDown) return R(500, {}); if (/put/.test(u)) { got.b = JSON.parse(o.payload); return R(200, { success: true }); } return R(200, Object.assign({ success: true }, got.b)); };
  G('svLateRun()'); ok('玩家不在線：排程補做錢包和等級，Cloudflare 失敗會留著重試', r.success && coin('amy') === 270 && G("rankFind('amy')").lv === 7 && job() && job().c === 1 && !job().s, job()); cfDown = false; G('svLateRun()'); ok('下一次補上 Cloudflare，排隊清空', got.b && got.b.sq === r.sq && !job() && late().length === 0, job()); d = r;
  ok('兩個排程都在', ['svTickRun', 'svLateRun'].every(n => ctx.ScriptApp.T.some(t => t.getHandlerFunction() === n)));
}
{ // 統計、權限
  post('amy', 'savePf', { pc: { lo: 2300, to: 1, dp: 2, rt: 1800 }, pend: 3 }); let g = post('boss', 'adminSave', { op: 'get' }).perf; ok('GM 效能統計', g.week.lo_last === 2300 && g.week.sv_n >= 3 && g.week.sv_to === 1 && g.week.sv_dup >= 4 && g.wait === 1 && g.week.cf_n === 1, g); post('amy', 'savePf', { pc: { lo: 'x', to: -5, rt: 1e12 } }); g = post('boss', 'adminSave', { op: 'get' }).perf; ok('亂填的數字不會弄壞統計', g.week.lo_n === 1 && g.week.sv_to === 1 && g.week.rt_last === 120000, g);
  post('amy', 'upload', { data: Object.assign({}, D, { [K('learn')]: '{"n":77}' }), rev: 0, sq: d.sq, dv }); post('amy', 'syncCheck'); ok('補傳成功後「尚未同步」歸零', post('boss', 'adminSave', { op: 'get' }).perf.wait === 0);
  const bad = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action: 'upload', username: 'amy', token: 'nope', data: D }) } })); ok('登入憑證不對：不能存', !bad.success && /過期/.test(bad.message)); const t = tabs[G('SH.user')].find(r => r[0] === 'bob'); post('bob', 'upload', { data: save('bob'), rev: 0, sq: -1, dv }); t[1] = 's'; post('boss', 'adminResetPassword', { name: 'bob', password: 'newpass1' }); ok('重設密碼後舊憑證馬上失效', !post('bob', 'upload', { data: save('bob'), rev: 0, sq: 99, dv }).success);
}
{ // 退回 Drive 前先清空排隊
  post('amy', 'upload', { data: Object.assign({}, D, { [K('learn')]: '{"n":88}' }), rev: 0, sq: 999, dv, src: 'logout', wallet: W('eeeeeeee1', 300, 270), at: h.now(), log: [] }); const r = post('boss', 'adminSave', { op: 'switch', to: 'drive' }); ok('退回 Drive：排隊先做完，進度和金幣都在', r.success && coin('amy') === 300 && late().length === 0 && post('amy', 'download').data[K('learn')] === '{"n":88}', r);
  const x = post('amy', 'upload', { data: Object.assign({}, D, { [K('learn')]: '{"n":89}' }), rev: 0, sq: 9999, dv, wallet: W('ffffffff1', 310, 300), at: h.now(), log: [] }); ok('Drive 模式：錢包和存檔一起送也照常', x.success && x.wpush && coin('amy') === 310, x);
}
console.log((F ? '❌' : '✅') + ' 快速存檔：通過 ' + P + '，失敗 ' + F); process.exit(F ? 1 : 0);
