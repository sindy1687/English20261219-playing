// 有聲書後端測試：載入真正的「星語魔法學院雲端.gs」＋「星語有聲書.gs」，試算表用記憶體模擬，故事讀專案裡的 data/audiobooks。
// 執行：node tests/audiobook.check.cjs [專案資料夾]　不會連線到任何正式資料。
const fs = require('fs'), path = require('path'), root = process.argv[2] || path.join(__dirname, '..');
const src = fs.readFileSync(path.join(__dirname, 'guild-backend.check.cjs'), 'utf8').split('/* ---- 1. ')[0].replace("process.argv[2] || path.join(__dirname, '..')", JSON.stringify(root));
const { user, ctx, tabs, vm, tick, ok, res } = new Function('require', '__dirname', 'process', src + ';return {user,ctx,tabs,vm,ok,tick:ms=>{now+=ms},res:()=>[pass,fail]}')(require, __dirname, process);
let web = {}, down = 0, gets = 0; ctx.UrlFetchApp = { fetch: u => { gets++; const f = u.replace(/^.*data\/audiobooks\//, '').split('?')[0], p = path.join(root, 'data/audiobooks', f), t = web[f] || (fs.existsSync(p) && fs.readFileSync(p, 'utf8')); return { getResponseCode: () => down ? 500 : t ? 200 : 404, getContentText: () => t || '' }; } };
const gs = fs.readFileSync(path.join(root, 'GAS/星語有聲書.gs'), 'utf8'); vm.runInContext(gs, ctx);
const js = path.join(root, 'js/audiobook.js'), cut = s => (/\/\* ab-plan 開始[\s\S]*?ab-plan 結束 \*\//.exec(s) || [''])[0].replace(/^[ \t]+/gm, '');
if (fs.existsSync(js)) ok('遊戲和雲端的出題程式一模一樣', cut(gs) && cut(gs).replace(/\r/g, "") === cut(fs.readFileSync(js, 'utf8').replace(/\r/g, '')) );
const IDX = JSON.parse(fs.readFileSync(path.join(root, 'data/audiobooks/index.json'))).books, B = Object.fromEntries(IDX.map(b => [b.id, JSON.parse(fs.readFileSync(path.join(root, 'data/audiobooks', b.id + '.json')))]));
const post = (u, action, o = {}) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, username: u, token: 'tok-' + u, ...o }) } }));
const right = q => q.t === 'sq' || q.t === 'od' ? q.tk.map((x, i) => i) : q.t === 'sa' ? q.ref : q.a, wrong = q => q.t === 'sq' || q.t === 'od' ? q.tk.map((x, i) => i).reverse() : q.t === 'sa' ? 'zzz' : q.a ? 0 : 1;
let T = 0; const play = (u, id, o = {}) => { // 走完一次測驗；bad：故意答錯幾題
  const v = IDX.find(b => b.id === id).v, bk = B[id], s = post(u, 'abStart', { id, v, nv: o.nv }); if (!s.success) return s; const qs = ctx.abPlan(bk, s.seed, s.nv); tick((o.wait ?? 90) * 1000);
  return post(u, 'abSubmit', { id, sid: s.sid, txid: o.txid || 'tx-' + (++T), sec: 200, ans: qs.map((q, i) => i < (o.bad || 0) ? wrong(q) : right(q)), sh: o.sh === undefined ? bk.shadow.map(() => 3) : o.sh, cp: o.cp === undefined ? bk.questions.w.map(w => w.a) : o.cp, ...o.x });
};
const rows = n => (tabs[n] || []).slice(1), coin = u => { const h = tabs['錢包'] && rows('錢包').find(r => r[0] === u); return h ? h[3] : 0; };
/* 1. 題庫：每本書、很多種子，題目都合理 */
let bad = [], types = new Set();
for (const b of Object.values(B)) for (let k = 0; k < 300; k++) for (const nv of [0, 1]) {
  const qs = ctx.abPlan(b, k * 7919 + 13, nv), want = [0, 8, 10, 10, 12, 12, 14][b.difficulty]; qs.forEach(q => types.add(q.t));
  if (qs.length !== want) bad.push(b.bookId + ' 題數 ' + qs.length); if (new Set(qs.map(q => q.id)).size !== qs.length) bad.push(b.bookId + ' 重複題 ' + qs.map(q => q.id));
  if (JSON.stringify(qs) !== JSON.stringify(ctx.abPlan(b, k * 7919 + 13, nv))) bad.push('同一個種子結果不同');
  qs.forEach(q => { if (q.o && (new Set(q.o.map(x => x.toLowerCase())).size !== q.o.length || q.o.length < 3 || q.a < 0)) bad.push(b.bookId + q.id + ' 選項 ' + q.o); if (!ctx.abGrade(q, right(q)) || ctx.abGrade(q, wrong(q)) || ctx.abGrade(q, null)) bad.push(b.bookId + q.id + ' 批改'); if (!b.sentences[q.e]) bad.push(q.id + ' 線索'); if (nv && (q.say || /^l[wf]/.test(q.t))) bad.push('沒有語音卻出聽力題'); });
}
ok('18 本書 × 300 種子 × 有無語音', !bad.length, [...new Set(bad)].slice(0, 8)); ok('十種題型都有出現', ['ez', 'ze', 'lw', 'lf', 'q', 'w', 'tf', 'sq', 'od', 'sa'].every(t => types.has(t)), [...types]);
/* 2. 獎勵：首次完成、首次三星各一次 */
for (const u of ['amy', 'bob', 'cat', 'dan']) user(u);
let c0 = coin('amy'), r = play('amy', 'ab1-1', { sh: [] }); ok('100 分但沒有跟讀：2 星、100 金幣、20 EXP、沒有星願券', r.success && r.star === 2 && r.coin === 100 && r.xp === 20 && !r.ticket && coin('amy') === c0 + 100 && r.wallet.starCoin === coin('amy'), r);
r = play('amy', 'ab1-1'); ok('補完跟讀：3 星，星願券 5 寄到信箱，金幣不再發', r.star === 3 && r.three && !r.first && !r.coin && r.ticket === 5 && coin('amy') === c0 + 100 && rows('訊息').length === 1 && rows('訊息')[0][1] === 'amy' && JSON.parse(rows('訊息')[0][4])[0].k === 'wishTicket' && JSON.parse(rows('訊息')[0][4])[0].n === 5, r);
for (let i = 0; i < 3; i++) r = play('amy', 'ab1-1'); ok('再玩 3 次都不再發獎', !r.first && !r.three && !r.coin && !r.xp && rows('訊息').length === 1 && coin('amy') === c0 + 100);
r = play('bob', 'ab1-1', { bad: 2 }); ok('8 題錯 2 題＝75 分：沒通過、不發獎', !r.pass && r.star === 0 && !r.first && !coin('bob') && r.res.filter(x => !x).length === 2 && !rows('閱讀作答紀錄').some(x => x[1] === 'bob'), r);
r = play('bob', 'ab1-1', { bad: 1 }); ok('88 分：1 星、首次獎勵', r.star === 1 && r.coin === 100); ok('之前沒通過不影響首次獎勵；通過才記一篇閱讀', rows('閱讀作答紀錄').filter(x => x[1] === 'bob').length === 1);
r = play('cat', 'ab1-2', { cp: [0, 0, 0, 0, 0, 0] }); ok('故事理解的答案不對：最多 2 星', r.star === 2, r);
const RW = { 1: [100, 20, 5], 2: [200, 35, 10], 3: [350, 50, 15], 4: [500, 80, 20], 5: [750, 120, 30], 6: [1000, 180, 50] };
for (const l of [2, 3, 4, 5, 6]) { const a = coin('dan'); r = play('dan', 'ab' + l + '-1'); ok('等級 ' + l + ' 獎勵金額', r.star === 3 && r.coin === RW[l][0] && r.xp === RW[l][1] && r.ticket === RW[l][2] && coin('dan') === a + RW[l][0], r); }
/* 3. 防作弊 */
r = play('cat', 'ab2-1', { wait: 5 }); ok('作答太快：拒絕', !r.success && /太快/.test(r.message), r);
c0 = coin('cat'); r = play('cat', 'ab2-1', { x: { coin: 999999, star: 3, sc: 100, first: true, rw: [9e9] }, bad: 10 }); ok('自己報分數和金額沒有用', r.success && r.sc === 0 && coin('cat') === c0, r);
{ const v = IDX[3].v, s = post('cat', 'abStart', { id: 'ab2-1', v }); tick(9e4); const qs = ctx.abPlan(B['ab2-1'], s.seed, 0), body = { id: 'ab2-1', sid: s.sid, ans: qs.map(right), sh: [], cp: [], sec: 100 };
  ok('別人不能用我的測驗編號', !post('bob', 'abSubmit', { ...body, txid: 'z1' }).success); ok('題數不對：拒絕', !post('cat', 'abSubmit', { ...body, ans: body.ans.slice(1), txid: 'z2' }).success);
  const a = post('cat', 'abSubmit', { ...body, txid: 'z3' }), b = post('cat', 'abSubmit', { ...body, txid: 'z3' }), c = post('cat', 'abSubmit', { ...body, txid: 'z4' });
  ok('網路重送同一筆：只發一次', a.first && b.dup && b.coin === a.coin && coin('cat') === c0 + 200, [a, b]); ok('換一個交易編號再交同一份：回傳上次結果，不再發獎', c.dup && c.sc === a.sc && coin('cat') === c0 + 200, c); }
ok('沒登入不能讀、不能交', !post('nobody', 'abInfo').success && !JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action: 'abStart', username: 'amy', token: 'x', id: 'ab1-1' }) } })).success);
ok('不存在的書、奇怪的編號', !post('amy', 'abStart', { id: 'ab9-9', v: 'x' }).success && !post('amy', 'abStart', { id: '../x', v: 'x' }).success);
ok('版本不同：請玩家重新整理', /重新整理/.test(post('amy', 'abStart', { id: 'ab1-1', v: 'old' }).message));
{ const s = post('amy', 'abStart', { id: 'ab1-3', v: IDX[2].v }); tick(3 * 3600e3); ok('測驗放太久會過期', /過期/.test(post('amy', 'abSubmit', { id: 'ab1-3', sid: s.sid, txid: 'e1', ans: [] }).message)); }
r = post('amy', 'abInfo'); ok('換裝置讀得到成績', r.success && r.books['ab1-1'].s === 3 && r.books['ab1-1'].paid === 1 && r.books['ab1-1'].p3 === 1 && !r.books['ab1-2'], r);
{ user('eve'); let n = 0, m; for (let i = 0; i < 45; i++) { m = play('eve', 'ab1-1'); if (m.success) n++; } ok('每天交卷上限 40 次', n === 40 && /上限/.test(m.message), [n, m]); }
{ const g = gets; play('dan', 'ab3-2'); play('dan', 'ab3-2'); play('dan', 'ab3-2'); ok('同一本書只讀網站一次（有快取）', gets - g <= 2, gets - g); down = 1; r = post('dan', 'abStart', { id: 'ab5-2', v: IDX.find(b => b.id === 'ab5-2').v }); down = 0; ok('網站讀不到：清楚的錯誤訊息', !r.success && /稍後再試/.test(r.message), r); }
ok('測驗紀錄分頁', rows('有聲書測驗紀錄').length > 50 && tabs['有聲書測驗紀錄'][0].length === 13 && rows('有聲書測驗紀錄').every(x => x.length === 13) && rows('有聲書進度').every(x => x.length === 10)); ok('閱讀每日任務讀得到有聲書', ctx.rqCalc && ctx.rlogRows(n => n === 'dan').length > 0);
ok('檢查函式', vm.runInContext('有聲書檢查()', ctx) === true);
const [p, f] = res(); console.log((f ? '❌ ' : '✅ ') + '有聲書後端：通過 ' + p + '，失敗 ' + f); process.exit(f ? 1 : 0);
