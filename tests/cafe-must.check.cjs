// 洗手間是必備設施：沒擺不能開始營業、每間店送一座、送的不能賣；用真正的後端程式走一遍。執行：node tests/cafe-must.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT; globalThis.WC_NEED = 1;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const E = C.econ, spotFor = S => { for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) for (let d = 0; d < 2; d++) if (!C.grid.canPlace(S, { id: '', k: 'wc-wood', x, y, d }) && !C.grid.blocks(S, { id: '', k: 'wc-wood', x, y, d }) && C.grid.spots(S, { id: 'q', k: 'wc-wood', x, y, d }).length) return [x, y, d]; };
  /* 規則 */
  { const S = C.save.fresh(3); ok('新店送一座', S.bag.fu['wc-wood'] === 1 && S.coin === 5000); ok('沒擺不能營業，會提示背包裡有', /還沒有擺放洗手間，背包裡有/.test(C.act(S, ['open'])) && S.day.st === 'closed'); ok('送的不能從背包賣', /不能賣/.test(C.act(S, ['sellbag', 'wc-wood'])) && S.bag.fu['wc-wood'] === 1);
    const p = spotFor(S); ok('擺出來不用錢', C.act(S, ['place', 'wc-wood', ...p]) === '' && S.coin === 5000); const it = S.items.at(-1); ok('擺出來也不能賣，而且留在原位', /不能賣/.test(C.act(S, ['sell', it.id])) && S.items.includes(it)); ok('可以收回', C.act(S, ['store', it.id]) === '' && S.bag.fu['wc-wood'] === 1); C.act(S, ['place', 'wc-wood', ...p]); ok('擺好就能營業', C.act(S, ['open']) === '' && S.day.st === 'open'); ok('讀檔不會再送', !C.save.load(C.save.dump(S)).bag.fu['wc-wood']);
    const T = C.save.fresh(3); T.bag.fu['wc-wood'] = 2; ok('自己多買的可以賣，送的留著', C.act(T, ['sellbag', 'wc-wood']) === '' && /不能賣/.test(C.act(T, ['sellbag', 'wc-wood']))); }
  { const S = C.save.fresh(4); delete S.wcg; S.bag.fu = {}; S.lv = 12; const t = C.save.dump(S), L = C.save.load(t); ok('舊存檔讀進來送一座，其他都不變', L.bag.fu['wc-wood'] === 1 && L.wcg === 1 && (() => { const q = JSON.parse(C.save.dump(L)); delete q.wcg; q.bag.fu = {}; return JSON.stringify(q) === t; })()); C.save.load(C.save.dump(L)); ok('讀第二次不會再送', C.save.load(C.save.dump(L)).bag.fu['wc-wood'] === 1);
    L.bag.max = E.slots(L.bag) - 1; ok('背包滿的店：送的不占格子，還能收家具', C.act(L, ['store', L.items.find(i => i.k === 'plant' || i.k === 'chair-wood').id]) !== undefined && E.fits(L, null, {})); L.wcg = 1; }
  { const S = C.save.fresh(5); S.lv = 12; S.coin = 1e5; S.bag.fu = {}; const p = spotFor(S); C.act(S, ['place', 'wc-star', ...p]); ok('擺星月洗手間也算', C.act(S, ['open']) === ''); }
  { const S = C.save.fresh(6); S.W = S.H = 12; S.lay++; C.act(S, ['place', 'wc-wood', 11, 11, 0]); ok('門對著牆：提示走不到', /正面走不到/.test(C.act(S, ['open']))); C.cfg.wc.need = 0; ok('把規定關掉就照舊', C.act(S, ['open']) === ''); C.cfg.wc.need = 1; }
  for (const k of Object.keys(C.cfg.race.kinds)) { const S = C.race.make(k, 11); ok('競賽 ' + k + ' 照常開始', S.day.st === 'open'); }
  { const S = C.save.fresh(8); ok('沒有洗手間的店照樣可以參觀', C.street.visit(S, 5).day.st === 'open'); const m = C.fu['wc-wood'], ps = C.cfg.pass, sp = C.cfg.wc.sup, dw = C.cfg.ware; C.cfg.ware = 0; C.cfg.pass = 0; C.cfg.wc.sup = 0; delete C.fu['wc-wood']; const T = C.save.fresh(8); ok('雲端還沒更新：不送、不擋', !T.wcg && !Object.keys(T.bag.fu).length && C.act(T, ['open']) === ''); C.fu['wc-wood'] = m; C.cfg.pass = ps; C.cfg.wc.sup = sp; C.cfg.ware = dw; }
  { const S = C.save.fresh(9); C.sim.open(S); ok('正在營業的店不受影響', C.sim.passable(S) && C.grid.check(S).ok); }
  /* 真正的後端：舊玩家更新後第一次進來 */
  user('amy', 20, 100); user('gmgm', 1, 0, 0, 'super'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' }); adm('gmgm', 'cfg', { cfg: { testers: ['amy'], open: true } });
  let a = new Page('amy'), j = a.open(); ok('進得去', j.success, j.message); const k = P0 + SID.amy, D0 = FS.docs.get(k), old = JSON.parse(D0.f.state.stringValue); delete old.wcg; old.bag.fu = { plant: 2 }; old.coin = 3210; D0.f.state.stringValue = JSON.stringify(old); D0.f.coin = { integerValue: '3210' };
  a = new Page('amy'); j = a.open(); ok('舊玩家：背包多一座，錢和家具不變', a.S.bag.fu['wc-wood'] === 1 && a.S.bag.fu.plant === 2 && a.S.coin === 3210 && JSON.stringify(a.S.items) === JSON.stringify(old.items));
  a.act('open'); a.play(20, busy); j = a.send(); ok('沒擺就營業：網頁和雲端都不讓開，結果一致', j.success && !j.state && !j.reject && state('amy').S.day.st === 'closed', j);
  a.act('place', 'wc-wood', ...spotFor(a.S)); a.act('buy', { flour: 10, sugar: 6, tea: 6, milk: 6 }); a.act('open'); a.play(240, busy); j = a.send(); ok('擺好後營業 4 分鐘：雲端重算完全一樣', j.success && !j.state && !j.reject && state('amy').S.day.s.sold > 0, j); const w = a.S.items.filter(i => i.k === 'wc-wood').length; a = new Page('amy'); a.open(); ok('重新進來不會再送', !a.S.bag.fu['wc-wood'] && a.S.items.filter(i => i.k === 'wc-wood').length === w && w === 1);
  console.log((fail ? '❌' : '✅') + ' 洗手間必備：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
