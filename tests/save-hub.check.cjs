// 雲端存檔後端測試：真正的 GAS 程式，所有資料都是模擬的。執行：node tests/save-hub.check.cjs
const h = require('./save-hub.lib.cjs')(), { user, ok, post, props, drive, FS, G, SID, save, ctx } = h, dv1 = 'device0001', dv2 = 'device0002', D = u => JSON.parse(drive.f['玩家存檔/' + u]['存檔.json']);
const fdoc = (u, p = '') => { const d = FS.docs.get('players/' + SID[u] + p); if (!d) return null; ctx.__f = JSON.stringify(d.f); return JSON.parse(G('JSON.stringify(gdObj(JSON.parse(__f)))')); };
const K = (k, u) => 'zodiac_' + k + '_' + u, up = (u, data, o) => post(u, 'upload', Object.assign({ data, rev: 0, dv: dv1 }, o)), hash = d => { ctx.__d = d; return G('saveHash(__d)'); };
user('amy', 5, 100); user('bob', 5, 100); user('cat', 5, 0); user('boss', 1, 0, 0, 'super'); h.tabs[G('SH.user')].find(r => r[0] === 'boss')[11] = '';
for (const mode of ['drive', 'fire']) {
  if (mode === 'fire') {
    ok('沒做完檢查不能切換', !post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success); ok('學生不能用管理功能', !post('amy', 'adminSave', { op: 'get' }).success);
    const t = post('boss', 'adminSave', { op: 'test' }); ok('自我測試全部通過（含超過 1 MB）', t.ok && t.list.length >= 4 && !FS.docs.has('players/svtest0'), t); const b = post('boss', 'adminSave', { op: 'backup' }); ok('完整備份', b.success && b.next === null && b.bad.length === 0 && Object.keys(drive.f).some(k => /存檔升級前備份/.test(k)), b);
    FS.docs.delete('players/' + SID.bob); const c = post('boss', 'adminSave', { op: 'copy' }); ok('複製並比對一致（補上缺的鏡像）', c.success && c.bad.length === 0 && fdoc('bob').h === hash(D('bob').data), c);
    const before = JSON.stringify(D('amy').data); FS.docs.get('players/' + SID.amy).f.data = { stringValue: '{}' }; // 切換後第一次讀：鏡像被弄壞也以 Drive 為準
    ok('切換到 Firestore', post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success && props.SV_MODE === 'fire' && ctx.ScriptApp.T.length === 2); ok('還沒轉換的玩家：仍讀 Drive 正本', JSON.stringify(post('amy', 'download').data) === before);
    const w = post('boss', 'adminSave', { op: 'warm' }); ok('補完轉換，內容不變', w.success && w.bad.length === 0 && fdoc('amy').fm === 1 && JSON.stringify(JSON.parse(fdoc('amy').data)) === before, w);
    drive.down = true;
  }
  const u = mode === 'drive' ? 'amy' : 'bob', a = save(u), sq0 = mode === 'fire' ? post(u, 'download').sq : -1; let r = up(u, a, { sq: sq0 });
  ok(mode + '：存檔成功' + (mode === 'fire' ? '（Drive 故障中）' : ''), r.success && r.sq === Math.max(0, sq0) + (mode === 'fire' ? 0 : 1) && !!r.same === (mode === 'fire') && !r.diverged, r); const s1 = r.sq;
  ok(mode + '：Firestore 有同一份、四個舊欄位都在', (f => f.h === hash(a) && f.sq === s1 && f.rev === 0 && f.at && JSON.stringify(JSON.parse(f.data)) === JSON.stringify(a))(fdoc(u)));
  ok(mode + '：間隔 ' + r.iv, mode === 'drive' ? r.iv === 600 : r.iv === 45);
  r = up(u, save(u, { [K('cg_cards', u)]: '[9]' }), { sq: -1, dv: dv2 }); ok(mode + '：新裝置沒看過雲端，不能覆蓋', r.diverged && r.sq === s1 && r.data[K('cg_cards', u)] === '[1,2,3]' && fdoc(u).h === hash(a), r);
  const a2 = save(u, { [K('cg_cards', u)]: '[1,2,3,4]' }); r = post(u, 'uploadPatch', { set: { [K('cg_cards', u)]: '[1,2,3,4]' }, del: [], h: hash(a2), rev: 0, sq: s1, dv: dv2 }); ok(mode + '：看過最新版的裝置可以只傳變動', r.success && r.sq === s1 + 1, r);
  r = up(u, save(u, { [K('learn', u)]: '{"n":2}' }), { sq: s1 }); ok(mode + '：第一台還停在舊版 → 請它合併，不覆蓋', r.diverged && r.data[K('cg_cards', u)] === '[1,2,3,4]', r);
  r = post(u, 'uploadPatch', { set: {}, del: [], h: 'x', rev: 0, sq: s1, dv: dv1 }); ok(mode + '：只傳變動也一樣擋', r.diverged);
  r = up(u, a2, { sq: s1, dv: dv2 }); ok(mode + '：回應遺失後重送，不會誤判衝突', r.success && !r.diverged, r); const s2 = r.sq;
  r = up(u, { [K('character', u)]: '{}' }, { sq: s2, dv: dv2 }); ok(mode + '：空白存檔擋下', r.shrink && fdoc(u).h === hash(a2), r); r = up(u, {}, { sq: s2, dv: dv2 }); ok(mode + '：完全空的也擋', r.shrink);
  r = up(u, Object.assign(save('cat'), a2), { sq: s2, dv: dv2 }); ok(mode + '：別人的存檔項目不會混進來', r.success && !Object.keys(JSON.parse(fdoc(u).data)).some(k => /_cat$/.test(k)), r);
  r = up(u, a2, { dv: undefined }); ok(mode + '：舊版網頁（沒有序號）照常', r.success && !r.diverged, r);
  if (mode === 'drive') { drive.down = true; ok('Drive 模式壞掉：回報失敗、不會說成功', !up(u, a2, { dv: dv2 }).success); drive.down = false; ok('存檔檔案損壞：丟錯，不當成空白', (() => { const f = drive.f['玩家存檔/' + u], o = f['存檔.json']; f['存檔.json'] = '{壞'; const x = post(u, 'download'); f['存檔.json'] = o; return !x.success; })()); up('bob', save('bob'), { sq: -1 }); up('cat', save('cat'), { sq: -1 }); }
}
{ // fire 模式其他情況
  let r = post('bob', 'download'), s = r.sq; const good = fdoc('bob').h; FS.down = 5; r = up('bob', save('bob', { x: 1 }), { sq: s }); ok('Firestore 故障：失敗且原資料不動', !r.success && fdoc('bob').h === good, r); FS.down = 5; ok('Firestore 讀不到：不回傳空白存檔', !post('bob', 'download').success); FS.down = 0; h.cache.clear();
  drive.down = false; const t = G('svTick()'); ok('每小時補一份到 Drive', t.done && hash(D('bob').data) === good && D('bob').sq === s, t);
  const f = FS.docs.get('players/' + SID.bob).f, o = f.h; f.h = { stringValue: 'bad' }; ok('雜湊碼不合：拒絕讀取', /修復/.test(post('bob', 'download').message)); f.h = o;
  const d2 = post('bob', 'download'); h.tick(864e5); r = up('bob', Object.assign({}, d2.data, { [K('learn', 'bob')]: '{"n":7}' }), { sq: d2.sq }); const one = post('boss', 'adminSave', { op: 'one', name: 'bob' }); ok('隔天存檔會留前一天的版本', r.success && one.hist.length === 1 && /^d\d$/.test(one.hist[0].id), one.hist);
  ok('復原要原因和帳號確認', !post('boss', 'adminSave', { op: 'restore', name: 'bob', src: 'hist', id: one.hist[0].id, reason: 'x' }).success); r = post('boss', 'adminSave', { op: 'restore', name: 'bob', src: 'hist', id: one.hist[0].id, reason: '測試', confirm: 'bob' }); const f3 = fdoc('bob');
  ok('復原：內容回到歷史版本、版本 +1、復原前的有保留', r.success && f3.h === hash(d2.data) && f3.rev === 1 && Object.keys(drive.f['備份/復原前保留']).length === 1 && post('boss', 'adminSave', { op: 'one', name: 'bob' }).hist.some(x => /^r/.test(x.id)), r); ok('玩家用舊版本上傳：改收雲端的', up('bob', save('bob'), { sq: d2.sq + 1 }).conflict);
  const big = {}; for (let i = 0; i < 5; i++) big['zodiac_big' + i + '_cat'] = '星'.repeat(120000); let c = post('cat', 'download'); r = up('cat', Object.assign({}, c.data, big), { sq: c.sq }); ok('1.8 MB 存檔：分段存、讀回一致', r.success && fdoc('cat').pn >= 2 && fdoc('cat').data === '' && hash(post('cat', 'download').data) === fdoc('cat').h, r); const pn = fdoc('cat').pn; r = up('cat', c.data, { sq: r.sq, force: 1 }); ok('變小後清掉多的分段，強制覆蓋前有保留', r.success && fdoc('cat').pn === 0 && !FS.docs.has('players/' + SID.cat + '/parts/' + (pn - 1)) && Object.keys(drive.f['備份/復原前保留']).length === 2, r);
  up('amy', save('amy', { [K('learn', 'amy')]: '{"n":88}' }), { sq: post('amy', 'download').sq }); drive.down = true; ok('Drive 壞掉時不能退回 Drive 模式', !post('boss', 'adminSave', { op: 'switch', to: 'drive' }).success && props.SV_MODE === 'fire'); drive.down = false;
  props.SV_DRV = '2000-01-01T00:00:00.000Z'; ok('退回 Drive：先補齊再切換，資料完整', post('boss', 'adminSave', { op: 'switch', to: 'drive' }).success && props.SV_MODE === 'drive' && D('amy').data[K('learn', 'amy')] === '{"n":88}' && ['amy', 'bob', 'cat'].every(n => hash(D(n).data) === fdoc(n).h) && !ctx.ScriptApp.T.some(t => t.getHandlerFunction() === 'svTickRun'));
  const g = post('boss', 'adminSave', { op: 'get' }); ok('GM 清單', g.success && g.list.length === 3 && g.list.every(x => x.fs && x.sid) && g.errs.length > 0 && !/"tok-|private_key/.test(JSON.stringify(g)), g); ok('匯出', post('boss', 'adminSave', { op: 'export', name: 'amy' }).file.h === hash(D('amy').data));
  up('amy', save('amy', { [K('learn', 'amy')]: '{"n":99}' }), { sq: post('amy', 'download').sq }); for (const op of ['test', 'backup', 'copy']) post('boss', 'adminSave', { op }); ok('可以再切過去，拿到 Drive 期間的新進度', post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success && post('amy', 'download').data[K('learn', 'amy')] === '{"n":99}');
  props['FBU_' + new Date(h.now() + 288e5).toISOString().slice(0, 10)] = JSON.stringify({ fs: 16000 }); h.cache.clear(); ok('用量 80%：存檔間隔拉長', post('amy', 'upload', { data: post('amy', 'download').data, rev: 0, dv: dv1, sq: 999 }).iv === 300);
}
const [p, f] = h.res(); console.log((f ? '❌' : '✅') + ' 雲端存檔後端：通過 ' + p + '，失敗 ' + f); process.exit(f ? 1 : 0);
