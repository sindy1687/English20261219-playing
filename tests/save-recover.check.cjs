// 存檔救援測試：主程式版本不符、檔案損壞／不見、舊格式、Cloudflare 內容不符、跨裝置。全部是模擬資料。執行：node tests/save-recover.check.cjs
const make = require('./save-hub.lib.cjs'); let P = 0, F = 0; const ok = (n, v, x) => { v ? P++ : F++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 600)); };
function world() { const h = make(); for (const n of ['amy', 'bob', 'cat']) h.user(n, 5, 100); h.user('boss', 1, 0, 0, 'super'); const T = h.tabs[h.G('SH.user')]; T.find(r => r[0] === 'boss')[11] = '';
  h.row = n => T.find(r => r[0] === n); h.gm = (op, o) => h.post('boss', 'adminSave', Object.assign({ op }, o)); h.file = n => h.drive.f['玩家存檔/' + n]; h.kept = () => Object.keys(h.drive.f['備份/復原前保留'] || {});
  h.hash = d => { h.ctx.__d = d; return h.G('saveHash(__d)'); }; h.fs = n => h.FS.docs.get('players/' + h.SID[n]); h.seed = (n, o) => { (h.drive.f['玩家存檔/' + n] = {})['存檔.json'] = JSON.stringify(Object.assign({ at: new Date(h.now() - 1e6).toISOString(), rev: 2, data: h.save(n) }, o)); h.row(n)[9] = new Date(h.now() - 1e6); h.row(n)[10] = 2; };
  h.steps = () => ['test', 'backup', 'copy'].map(x => h.gm(x)); h.snap = () => JSON.stringify([h.drive.f, [...h.FS.docs]]); return h; }

{ // 1. 你遇到的情況：主程式還是舊版
  const h = world(); h.seed('amy'); h.seed('bob'); h.G('loadSaveDrive = undefined; writeSaveDrive = undefined; SAVE_MAIN_VER = undefined'); const before = h.snap(), t = h.gm('test');
  ok('舊主程式：自我測試要擋下並說出缺什麼', t.success && !t.ok && /loadSaveDrive/.test(JSON.stringify(t.list)) && /舊版/.test(JSON.stringify(t.list)), t);
  for (const op of ['backup', 'copy', 'warm', 'switch', 'resync', 'cfall', 'restore']) { const r = h.gm(op, { to: 'fire', name: 'amy' }); ok('舊主程式：' + op + ' 停用、訊息看得懂', !r.success && /版本不一致/.test(r.message), r); }
  ok('舊主程式：GM 頁仍打得開，列出問題', (g => g.success && g.deps.length === 2)(h.gm('get'))); ok('舊主程式：什麼都沒有被改動', h.snap() === before && !h.props.SV_MODE);
  const v = JSON.parse(world().ctx.doGet({ parameter: { ver: '1' } })); ok('網址 ?ver=1 看得到部署版本', v.main === 5 && v.hub === 5 && v.missing.length === 0 && Object.keys(v).join() === 'success,main,hub,park,chat,mkt,bak,buy,key,acc,src,learn,social,title,lock,fast,missing', v);
}
{ // 2. 現有玩家的各種存檔格式
  const h = world(); h.seed('amy'); h.drive.f['玩家存檔'] = { 'bob.json': JSON.stringify({ at: '2026-01-02T00:00:00.000Z', data: h.save('bob') }) }; h.row('bob')[9] = new Date(); h.row('cat')[11] = ''; // amy：沒有序號；bob：最早的單一檔案；cat：沒玩過也沒有星語 ID
  const [t, b, c] = h.steps(); ok('舊格式：測試、備份、比對都成功', t.ok && b.ok === 3 && !b.bad.length && c.ok === 2 && c.skip === 1 && !c.bad.length, [t, b, c]); ok('沒有星語 ID 的玩家會補發，不會漏掉', /^\d{6}$/.test(h.row('cat')[11]) && b.total === 3);
  const bk = Object.entries(h.drive.f).find(([k]) => /存檔升級前備份/.test(k))[1], one = JSON.parse(Object.entries(bk).find(([k]) => /^bob_/.test(k))[1]); ok('備份檔有 ID、大小、雜湊碼、內容', one.sid === h.SID.bob && one.check.drive.h === h.hash(h.save('bob')) && one.check.drive.sz > 50 && h.hash(one.drive.data) === one.check.drive.h, one.check);
  ok('切換後兩種舊格式都讀得到', h.gm('switch', { to: 'fire' }).success && ['amy', 'bob'].every(n => h.hash(h.post(n, 'download').data) === h.hash(h.save(n)))); ok('全新帳號仍可以開始玩', Object.keys(h.post('cat', 'download').data).length === 0);
}
{ // 3. 檔案損壞或不見：不能當成空白，也不能切換
  for (const [w, brk] of [['損壞', h => h.file('amy')['存檔.json'] = '{"at":"x","da'], ['內容是空的', h => h.file('amy')['存檔.json'] = ''], ['不見', h => delete h.drive.f['玩家存檔/amy']], ['舊檔損壞', h => { delete h.drive.f['玩家存檔/amy']; h.drive.f['玩家存檔'] = { 'amy.json': '{壞' }; }]]) {
    const h = world(); h.seed('amy', { at: new Date(h.now() - 1e6).toISOString() }); h.seed('bob'); h.steps(); const good = h.hash(h.save('amy')); brk(h); const doc = JSON.stringify(h.fs('amy').f);
    const d = h.post('amy', 'download'), up = h.post('amy', 'upload', { data: { ['zodiac_character_amy']: '{}' }, rev: 0, dv: 'device0009', sq: -1 }); ok(w + '：下載回報錯誤，不給空白存檔', !d.success && !d.data, d); ok(w + '：空白資料也傳不上去', !up.success, up);
    const b = h.gm('backup'), c = h.gm('copy'); ok(w + '：備份和比對標示失敗', b.bad.length === 1 && b.ok === 2 && c.bad.length === 1, [b, c]); const s = h.gm('switch', { to: 'fire' }); ok(w + '：不能切換', !s.success && !h.props.SV_MODE, s); ok(w + '：Firestore 好的那份沒被動到', JSON.stringify(h.fs('amy').f) === doc);
    const r = h.gm('restore', { name: 'amy', src: 'fs', reason: '檔案' + w, confirm: 'amy' }), d2 = h.post('amy', 'download'); ok(w + '：老師可以從 Firestore 救回來', r.success && h.hash(d2.data) === good && d2.rev >= 3, [r, d2.rev]); ok(w + '：原始內容有保留', h.kept().some(k => /^損壞_amy/.test(k)), h.kept());
    const [, b2, c2] = h.steps(); ok(w + '：修好後可以切換', !b2.bad.length && !c2.bad.length && h.gm('switch', { to: 'fire' }).success, [b2, c2]);
  }
}
{ // 4. 比對要抓得到異常
  const h = world(); h.seed('amy'); h.seed('bob'); h.steps(); h.fs('amy').f.un = { stringValue: 'bob' }; ok('星語 ID 對到別的帳號：不覆蓋', /別的帳號/.test(h.gm('copy').bad[0].m)); h.fs('amy').f.un = { stringValue: 'amy' };
  h.fs('amy').f.at = { stringValue: '2027-12-31T00:00:00.000Z' }; h.fs('amy').f.h = { stringValue: 'other' }; ok('Firestore 比較新：不覆蓋', /比 Google Drive 新/.test(h.gm('copy').bad[0].m)); h.seed('amy', { data: { zodiac_x_someone: '1' } }); ok('內容是別人的：備份標示失敗', /不屬於/.test((h.gm('backup').bad[0] || {}).m)); ok('比對失敗時不能切換', !h.gm('switch', { to: 'fire' }).success);
  const g = world(); g.seed('amy'); g.steps(); g.user('newbie', 1, 0); ok('備份後有新玩家：要重做', /新玩家/.test(g.gm('switch', { to: 'fire' }).message)); g.steps(); g.drive.down = true; const x = g.gm('backup'); ok('備份中途出錯：上次的成功作廢', !(x.success && !x.bad.length) && !g.gm('switch', { to: 'fire' }).success); g.drive.down = false; const y = g.steps(); ok('重做後可以切換', g.gm('switch', { to: 'fire' }).success, y);
}
{ // 5. 每日自動備份：一位壞掉不能拖垮全部
  const h = world(); h.seed('amy'); h.seed('bob'); h.file('amy')['存檔.json'] = '{壞'; h.G("cfgPub = function () { return {}; }; makeBackup('測試', 'manual')"); const f = Object.entries(h.drive.f['備份']).find(([k]) => /^手動備份/.test(k)), s = f && JSON.parse(f[1]); ok('整份備份照常完成，並記下是誰失敗', s && s.saves.bob && !s.saves.amy && s.failed.length === 1 && /amy/.test(s.failed[0]), s && s.failed);
  h.G('readBackup = function () { return ' + JSON.stringify({ at: 'x', saves: { amy: { data: h.save('amy') }, bob: { data: {} } }, sheets: {} }) + '; }'); const r = h.post('boss', 'adminRestore', { id: 'x', part: 'player', name: 'amy', reason: '測試' }); ok('從整份備份還原損壞的玩家', r.success && h.hash(h.post('amy', 'download').data) === h.hash(h.save('amy')), r);
  ok('備份裡是空白的：拒絕還原', !h.post('boss', 'adminRestore', { id: 'x', part: 'player', name: 'bob', reason: '測試' }).success && h.post('bob', 'download').success);
}
{ // 「備份與還原」頁還原單一玩家：先留一份目前的，留不成就不准覆蓋
  const h = world(); for (const n of ['amy', 'bob', 'cat']) h.seed(n); h.steps(); h.gm('switch', { to: 'fire' }); const k = 'zodiac_drill_amy';
  const up = v => { const c = h.post('amy', 'download'); return h.post('amy', 'upload', { data: Object.assign({}, c.data, { [k]: v }), rev: c.rev, sq: c.sq, dv: 'pc00000001' }); }; up('A'); const A = h.post('amy', 'download').data, bob = h.hash(h.post('bob', 'download').data); up('B');
  h.ctx.__s = JSON.stringify({ at: 'x', saves: { amy: { data: A } }, sheets: {} }); h.G('readBackup = function () { return JSON.parse(__s); }'); const go = () => h.post('boss', 'adminRestore', { id: 'x', part: 'player', name: 'amy', reason: '演練' });
  h.G('__sub = subFolder; subFolder = function () { throw new Error("雲端硬碟忙碌"); }'); let r = go(); ok('保留檔寫不進去：不還原、存檔不動', !r.success && h.post('amy', 'download').data[k] === 'B', r); h.G('subFolder = __sub');
  r = go(); ok('還原單一玩家：回到備份內容', r.success && h.post('amy', 'download').data[k] === 'A', r); ok('其他玩家不受影響', h.hash(h.post('bob', 'download').data) === bob);
  const f = h.drive.f['備份/復原前保留'] || {}, x = Object.keys(f).filter(n => /^amy_/.test(n)).map(n => JSON.parse(f[n])); ok('還原前的存檔有保留', x.length === 1 && x[0].data[k] === 'B' && 'wallet' in x[0], Object.keys(f));
  const hi = h.gm('one', { name: 'amy' }).hist.find(y => /^還原前/.test(y.why)); r = hi && h.gm('restore', { name: 'amy', src: 'hist', id: hi.id, reason: '還原錯了', confirm: 'amy' }); ok('還原錯了可以再復原回去', r && r.success && h.post('amy', 'download').data[k] === 'B', r);
}
{ // 6. Cloudflare：推送後讀回比對；跨裝置、歷史、復原
  const h = world(), cf = {}; let bend = 0, seenKey = 0; h.props.CF_URL = 'https://cf.test'; h.props.CF_KEY = 'k'.repeat(30); const real = h.ctx.UrlFetchApp.fetch;
  h.ctx.UrlFetchApp.fetch = (u, o) => { if (!u.startsWith('https://cf.test')) return real(u, o); const q = new URL(u), R = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b) }), id = q.searchParams.get('uid'); if (o.headers.Authorization !== 'Bearer ' + h.props.CF_KEY) return R(403, { success: false, message: '沒有權限' }); seenKey++;
    if (q.pathname === '/admin/put') { const b = JSON.parse(o.payload); cf[b.uid] = b; return R(200, { success: true }); } if (q.pathname === '/admin/get') { const b = cf[id]; return b ? R(200, Object.assign({ success: true }, b, bend ? { sq: 99 } : {})) : R(404, { success: false, message: '沒有這一份備份' }); }
    if (q.pathname === '/admin/list') return R(200, { success: true, list: Object.values(cf).map(b => ({ uid: b.uid, sq: b.sq, h: b.h, bat: 1 })) }); if (q.pathname === '/admin/usage') return R(200, { success: true, players: Object.keys(cf).length, days: [], errs: [], lim: {} }); return R(200, { success: true, list: [] }); };
  h.seed('amy'); h.seed('bob'); let r = h.gm('cfall'); ok('第二備份：推送並讀回一致，空白的略過', r.ok === 2 && r.skip === 1 && !r.bad.length, r); bend = 1; r = h.gm('cfall'); ok('讀回不一致：標示失敗', r.bad.length === 2 && /不一致/.test(r.bad[0].m), r); bend = 0;
  h.steps(); ok('切換成功', h.gm('switch', { to: 'fire' }).success); h.gm('warm'); const k = 'zodiac_learn_amy';
  let a = h.post('amy', 'download'); r = h.post('amy', 'upload', { data: Object.assign({}, a.data, { [k]: '{"n":50}' }), rev: a.rev, sq: a.sq, dv: 'phone00001' }); ok('手機存檔', r.success && r.sq === a.sq + 1, r); const pc = h.post('amy', 'download'); ok('電腦讀到同一份', pc.data[k] === '{"n":50}' && pc.sq === r.sq);
  h.gm('cfone', { name: 'amy' }); h.tick(864e5); h.post('amy', 'upload', { data: Object.assign({}, pc.data, { [k]: '{"n":60}' }), rev: pc.rev, sq: pc.sq, dv: 'pc00000001' }); const o = h.gm('one', { name: 'amy' }), hi = o.hist.find(x => x.src === 'hist'); ok('隔天有歷史版本', !!hi, o);
  r = h.gm('restore', { name: 'amy', src: 'hist', id: hi.id, reason: '測試', confirm: 'amy' }); ok('復原歷史版本', r.success && h.post('amy', 'download').data[k] === '{"n":50}', r); r = h.gm('restore', { name: 'amy', src: 'cf', reason: '測試', confirm: 'amy' }); ok('從 Cloudflare 復原', r.success && h.post('amy', 'download').data[k] === '{"n":50}', r);
  h.fs('amy').f.data = { stringValue: '{}' }; ok('Firestore 內容壞掉：拒絕讀取', !h.post('amy', 'download').success); r = h.gm('restore', { name: 'amy', src: 'cf', reason: '測試', confirm: 'amy' }); ok('Firestore 正式存檔壞掉也救得回來', r.success && h.post('amy', 'download').data[k] === '{"n":50}', r);
  h.file('amy')['存檔.json'] = '{壞'; r = h.gm('drive'); ok('Drive 副本壞掉：每小時備份會補好，壞的先保留', !r.bad && JSON.parse(h.file('amy')['存檔.json']).data[k] === '{"n":50}' && h.kept().filter(x => /^損壞_amy/.test(x)).length >= 1, r); r = h.gm('switch', { to: 'drive' }); ok('可以退回 Drive，內容一致', r.success && h.props.SV_MODE === 'drive' && h.post('amy', 'download').data[k] === '{"n":50}', r);
  ok('金鑰不會出現在 GM 頁或玩家收到的資料', seenKey > 5 && !JSON.stringify([h.gm('get'), h.gm('one', { name: 'amy' }), h.post('amy', 'upload', { data: h.post('amy', 'download').data, sq: 999, dv: 'pc00000001', rev: 99 })]).includes('kkkk'));
}
console.log((F ? '❌' : '✅') + ' 存檔救援：通過 ' + P + '，失敗 ' + F); process.exit(F ? 1 : 0);
