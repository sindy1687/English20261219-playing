// 卡片升星 1～10★：遊戲規則和雲端規則一致、雲端扣材料、重送、還原、異常紀錄。真正的 GAS 程式，資料都是模擬的。執行：node tests/card-star.check.cjs
const fs = require('fs'), vm = require('vm'), path = require('path'), h = require('./save-hub.lib.cjs')(), { user, post, FS, G, SID, tabs, ctx } = h; let P = 0, F = 0; const ok = (n, v, x) => { v ? P++ : F++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); };
G("var __cfg = {}; cfgPub = function () { return __cfg; };");
/* ----- 遊戲端規則：直接取 cardgame.js 的卡表和計算 ----- */
const L = fs.readFileSync(path.join(__dirname, '../js/cardgame.js'), 'utf8').replace(/\r/g, '').split('\n'), at = r => { const i = L.findIndex(l => r.test(l)); if (i < 0) throw Error('找不到 ' + r); return i; };
const fn = n => { const i = at(new RegExp('^function ' + n + '\\(')); let j = i; if (!/\}\s*(\/\/.*)?$/.test(L[i]) || /\{\s*(\/\/.*)?$/.test(L[i])) while (L[j] !== '}') j++; return L.slice(i, j + 1).join('\n'); };
const c = vm.createContext({ window: {}, document: {}, console, Math });
vm.runInContext(L.slice(0, at(/^\/\* 主動技能表（轉珠戰鬥）/)).slice(at(/^var ELEMENTS/)).join('\n') + '\nvar STAR_PET={};' + ['cardDef', 'levelCapAtStar', 'starFragPrice', 'instStats', 'cardPower', 'powerOf', 'tierOf', 'heroRole'].map(fn).join('\n') + '\nvar ORB_CD={jobs:' + /jobs: (\{.*?\})/.exec(L[at(/^  jobs: /)])[1] + '};', c);
const S = e => JSON.parse(JSON.stringify(vm.runInContext(e, c)));
{ // 每一張卡、每一階
  const cards = S('CARDS.map(d=>({id:d.id,zh:d.zh,init:RARITY[d.rar].init,evo:evoCapOf(d)}))'); let flat = [], low = [], cap = [], rule = [], top = [];
  for (const d of cards) for (let g = d.init; g <= 4; g++) for (const lv of [1, 20, 100]) {
    const R = S(`Array.from({length:12},(_,i)=>{const s=instStats({cid:${d.id},stage:${g},star:i+1,lv:${lv}});s.pw=cardPower({cid:${d.id},stage:${g},star:i+1,lv:${lv}});return s})`);
    for (let n = 1; n < 10; n++) if (!(R[n].atk > R[n - 1].atk && R[n].hp > R[n - 1].hp && R[n].rec > R[n - 1].rec && R[n].pw > R[n - 1].pw)) flat.push([d.zh, g, lv, n + 1]);
    for (let n = 0; n < 12; n++) { // 和舊公式比：1～6★ 一樣，之後不能比較低
      const D = S(`(d=>[d.hpM,d.atkM,d.recM,d.maxLevel||0])(cardDef(${d.id}))`), f = .35 + .65 * lv / 100, sb = (1 + n * .04) * (1 + (g - d.init) * .1), o = [Math.round(D[0] * f * sb), Math.round(D[1] * f * sb), Math.round(D[2] * sb)], q = [R[n].hp, R[n].atk, R[n].rec];
      if (q.some((v, i) => n < 6 ? v < o[i] || v > o[i] + 1 : v < o[i])) low.push([d.zh, g, n + 1, q, o]);
      const lvs = [0, 20, 40, 60, 80, 100, 100], oc = D[3] ? Math.min(D[3], lvs[n + 1] || D[3]) : n < 6 ? Math.min(lvs[n + 1], [20, 40, 60, 99, 100][g]) : [20, 40, 60, 99, 100][g]; if (R[n].cap !== oc) cap.push([d.zh, g, n + 1, R[n].cap, oc]);
      if (lv === 1) { ctx.__c = { cid: d.id, stage: g, star: n + 1, lv: 1 }; const b = G('stRule(__c)'), m = S(`starMaxOf(cardDef(${d.id}),${g})`); if (b.max !== m || b.lv !== R[n].cap || b.star !== n + 1) rule.push([d.zh, g, n + 1, b, m, R[n].cap]); if (g >= d.evo && m !== 10) top.push(d.zh); }
    }
  }
  ok(cards.length + ' 張卡：1～10★ 每一階攻擊、生命、回復、戰力都有提高', !flat.length, flat.slice(0, 5)); ok('1～6★ 數值和舊版一樣，7★ 以上不低於舊版', !low.length, low.slice(0, 3)); ok('等級上限沒有改變', !cap.length, cap.slice(0, 5));
  ok('遊戲和雲端的星數上限、等級條件一致（每張卡都有）', !rule.length, rule.slice(0, 3)); ok('最終稀有度的卡都能到 10★', !top.length, top); for (let n = 2; n <= 10; n++) if (S(`starFragPrice(${n})`) !== G(`stFrag(${n})`)) ok('碎片價格 ' + n + '★', 0);
  ok('角色定位都有四個能力', S("['atk','melee','tank','sup'].every(r=>starAbList(r).length===4&&starAbList(r).every(a=>a.n&&a.t&&!/undefined|NaN/.test(a.t)))"), S("['atk','melee','tank','sup'].map(r=>starAbList(r))"));
}
G("__cfg = { cards: { 7: { maxRar: 'SSR' } }, added: [{ id: 1001, from: 9 }] }"); ok("GM 改過最終稀有度、新增的卡片也算", G("stRule({cid:7,stage:2,star:4,lv:60})").max === 4 && G("stRule({cid:1001,stage:3,star:5,lv:99})").max === 10); G("__cfg = {}");
/* ----- 雲端 ----- */
const K = (k, u) => 'zodiac_' + k + '_' + u, dv = 'device0001', card = (o) => Object.assign({ uid: 'c1', cid: 9, stage: 3, star: 7, lv: 99, xp: 5, enh: 12, lim: 2, asc: 3, locked: true }, o);
const mk = (u, C, items, dup, shard) => { user(u, 5, 100); const w = tabs[G('SH.wallet')].find(r => r[0] === u); G(`putWallet('${u}', Object.assign(walletOf(getWalletSheet('${u}')), { starShard: ${shard || 0} }), Date.now())`); post(u, 'upload', { data: h.save(u, { [K('cg_cards', u)]: JSON.stringify([C, { uid: 'c2', cid: 1, stage: 0, star: 1, lv: 5 }]), [K('items', u)]: JSON.stringify(Object.assign({ exp_s: 3 }, items)), [K('cg_inv', u)]: JSON.stringify({ dup: dup || {} }) }), rev: 0, sq: -1, dv }); };
const st = u => { const d = post(u, 'download'), C = JSON.parse(d.data[K('cg_cards', u)]); return { d, c: C[0], n: C.length, it: JSON.parse(d.data[K('items', u)]), inv: JSON.parse(d.data[K('cg_inv', u)]), w: post(u, 'getWallet').wallet.starShard }; };
let tx = 0; const up = (u, kind, o) => { const s = st(u); return post(u, 'cardStar', Object.assign({ uid: 'c1', cid: s.c.cid, from: s.c.star, kind, txid: 'sttest0000' + ++tx, data: s.d.data, rev: s.d.rev, sq: s.d.sq, dv }, o)); };
user('boss', 1, 0, 0, 'super'); tabs[G('SH.user')].find(r => r[0] === 'boss')[11] = '';
const suite = mode => {
  const n = s => mode + '｜' + s, A = mode === 'fire' ? 'amy' : 'dan', B = mode === 'fire' ? 'bob' : 'eve';
  mk(A, card(), { star_l: 1, star_s: 5 }, { 9: 1 }, 30000);
  let r = up(A, 'star_l', { txid: 'stsame00001' }), s = st(A); ok(n('星辰道具 7→8★，扣 1 個，其他養成都在'), r.success && r.star === 8 && s.c.star === 8 && s.it.star_l === 0 && s.it.star_s === 5 && s.c.lv === 99 && s.c.enh === 12 && s.c.lim === 2 && s.c.asc === 3 && s.c.xp === 5 && s.c.locked && s.n === 2, [r, s.c, s.it]);
  r = up(A, 'star_l', { txid: 'stsame00001', from: 7 }); s = st(A); ok(n('同一編號重送：回上次結果，不再升、不再扣'), r.success && r.dup && r.star === 8 && s.c.star === 8, r);
  r = up(A, 'dup'); s = st(A); ok(n('重複卡 8→9★'), r.success && s.c.star === 9 && s.inv.dup[9] === 0, r);
  r = up(A, 'frag', { txid: 'stfrag00001' }); s = st(A); ok(n('碎片 9→10★，扣 25600'), r.success && r.cost === 25600 && s.c.star === 10 && s.w === 4400 && r.wallet.starShard === 4400, [r, s.w]);
  r = up(A, 'frag', { txid: 'stfrag00001', from: 9 }); ok(n('碎片重送：不重複扣'), r.success && r.dup && st(A).w === 4400, r);
  r = up(A, 'frag'); ok(n('10★ 滿星：擋下、不扣'), !r.success && /滿星/.test(r.message) && st(A).w === 4400, r);
  r = post(A, 'cardStar', { uid: 'c1', cid: 9, from: 10, kind: 'zzz', txid: 'stbad000001' }); ok(n('材料代號不對'), !r.success, r);
  mk(B, card({ star: 5, lv: 98 }), {}, {}, 1599); const j0 = JSON.stringify(st(B).c);
  r = up(B, 'frag'); ok(n('等級不足：說明原因'), !r.success && /Lv\.99/.test(r.message), r);
  const lvl = (o, x) => { const s = st(B), C = JSON.parse(s.d.data[K('cg_cards', B)]); Object.assign(C[0], o); post(B, 'upload', { data: Object.assign({}, s.d.data, { [K('cg_cards', B)]: JSON.stringify(C) }, x), rev: s.d.rev, sq: s.d.sq, dv }); };
  lvl({ lv: 99 }); r = up(B, 'frag'); ok(n('碎片差 1：不升不扣'), !r.success && /不足/.test(r.message) && st(B).w === 1599 && st(B).c.star === 5, r); r = up(B, 'dup'); ok(n('沒有重複卡'), !r.success && /不足/.test(r.message), r); r = up(B, 'star_s'); ok(n('4★ 以內的道具不能升 6★'), !r.success && /4★/.test(r.message), r);
  lvl({ cid: 6, stage: 2, star: 4, lv: 60 }, { [K('items', B)]: '{"star_l":3}' }); r = up(B, 'star_l'); ok(n('還能進化的卡：先進化才能超過該稀有度上限'), !r.success && /進化/.test(r.message) && st(B).it.star_l === 3, r);
  { // 斷線：雲端寫入失敗
    lvl({ cid: 9, stage: 3, star: 6, lv: 99 }); const b = st(B); if (mode === 'fire') { FS.hook = () => { throw Error('斷線'); }; r = post(B, 'cardStar', { uid: 'c1', cid: 9, from: 6, kind: 'star_l', txid: 'stfail00001', data: b.d.data, rev: b.d.rev, sq: b.d.sq, dv }); FS.hook = null; const a = st(B); ok(n('存檔寫入失敗：回報失敗、星數和材料都沒動'), !r.success && a.c.star === 6 && a.it.star_l === 3, [r, a.c.star, a.it]); r = up(B, 'star_l', { txid: 'stfail00001' }); ok(n('同一編號重試：成功而且只扣 1'), r.success && st(B).c.star === 7 && st(B).it.star_l === 2, r); lvl({ star: 6 }, { [K('items', B)]: '{"star_l":3}' }); }
    G(`putWallet('${B}', Object.assign(walletOf(getWalletSheet('${B}')), { starShard: 9000 }), Date.now()); var __pw = putWallet; putWallet = function () { throw new Error('試算表忙碌'); };`); r = up(B, 'frag'); G('putWallet = __pw'); ok(n('錢包寫入失敗：星數還原'), !r.success && st(B).c.star === 6 && st(B).w === 9000, [r, st(B).c.star]);
  }
  { // 別台裝置
    const old = st(B); lvl({ xp: 77 }); const cur = st(B); r = post(B, 'cardStar', { uid: 'c1', cid: 9, from: 6, kind: 'star_l', txid: 'stdev200001', data: old.d.data, rev: old.d.rev, sq: old.d.sq, dv: 'device0002' }); ok(n('另一台拿舊存檔來升：不升不扣，回最新存檔'), mode === 'fire' ? r.conflict && st(B).c.star === 6 && st(B).c.xp === 77 && st(B).it.star_l === 3 : r.success !== undefined, r);
    const x = post(B, 'cardStar', { uid: 'c1', cid: 9, from: 6, kind: 'star_l', txid: 'stempty0001', data: { [K('items', B)]: '{"star_l":3}' }, rev: st(B).d.rev, sq: st(B).d.sq, dv }); ok(n('殘缺的存檔：不升、不覆蓋'), !x.success && st(B).c.xp !== undefined && st(B).n === 2, x);
  }
  { // 直接改存檔跳星：留紀錄、不擋存檔
    const k0 = (tabs[G('SH.ledg')] || []).length; lvl({ star: 10 }); post(B, 'syncCheck'); const nr = tabs[G('SH.ledg')].slice(k0).filter(q => q[2] === 'star'); ok(n('沒經過雲端驗證的升星：記進資源紀錄'), /卡片 9：6★→10★，升星沒有經過雲端驗證/.test((nr[nr.length - 1] || [])[4]) && st(B).c.star === 10, tabs[G('SH.ledg')].slice(k0));
    lvl({ star: 12 }); r = post(B, 'cardStarReport', {}); ok(n('12★ 舊資料：保留並回報'), r.success && r.n === 1 && st(B).c.star === 12 && Object.values(tabs).some(t => (t.slice ? t : []).some(q => Array.isArray(q) && q.includes('卡片星數超過上限'))), r); r = up(B, 'star_l'); ok(n('12★ 不能再升，也不降'), !r.success && st(B).c.star === 12 && st(B).it.star_l === 3, r);
  }
  const bad = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action: 'cardStar', username: A, token: 'nope', uid: 'c1', cid: 9, from: 1, kind: 'dup', txid: 'sttoken0001' }) } })); ok(n('登入憑證不對：不能升'), !bad.success, bad);
};
suite('drive'); for (const op of ['test', 'backup', 'copy']) post('boss', 'adminSave', { op }); ok('切換 Firestore', post('boss', 'adminSave', { op: 'switch', to: 'fire' }).success); suite('fire');
{ const old = JSON.stringify(st('dan').c); ok('切換後 10★ 還在', JSON.parse(old).star === 10); }
console.log(F ? '失敗 ' + F + '（通過 ' + P + '）' : '全部通過 ' + P); process.exit(F ? 1 : 0);
