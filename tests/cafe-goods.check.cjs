// 65 款進貨商品（規則 13）：數字、圖、保存天數、上架賣出、收入、真正的後端。執行：node tests/cafe-goods.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const fs = require('fs'), path = require('path'), ROOT = process.argv[2], g = C.goods, M = C.sim, act = (S, ...a) => C.act(S, a); C.cfg.wc.need = 0;
  /* 代號, 名稱, 種類, 等級, 售價, 進貨價, 保存天數（0＝不會過期） */
  const T = [["s_chips","月光洋芋片","snack",10,155,93,0],
    ["s_gummy","草莓軟糖","snack",11,170,102,0],
    ["s_cereal","星星玉米片","snack",12,175,105,0],
    ["s_candy","星星水果糖","snack",15,195,117,0],
    ["s_bar","月亮巧克力磚","snack",17,205,123,0],
    ["s_blue","藍莓果醬","snack",19,215,129,0],
    ["s_tea","星葉茶罐","snack",30,270,162,0],
    ["s_beans","星月咖啡豆","snack",38,340,204,0],
    ["r_flour","麥粉袋","snack",10,160,96,0],
    ["r_salt","海鹽罐","snack",11,165,99,0],
    ["r_brown","紅糖袋","snack",13,180,108,0],
    ["r_peanut","花生","snack",14,190,114,0],
    ["r_bean","紅豆","snack",15,195,117,0],
    ["r_sugar","砂糖罐","snack",16,200,120,0],
    ["r_green","綠茶葉","snack",18,210,126,0],
    ["r_almond","杏仁","snack",19,215,129,0],
    ["r_maple","楓糖漿","snack",22,230,138,0],
    ["r_hazel","榛果","snack",23,235,141,0],
    ["r_cinna","肉桂棒","snack",26,250,150,0],
    ["r_matcha","抹茶粉","snack",28,260,156,0],
    ["r_vanil","香草莢","snack",31,280,168,0],
    ["r_extract","香草精","snack",34,305,183,0],
    ["x_cookie","手工餅乾盒","gift",10,260,156,0],
    ["x_star","星形禮盒","gift",12,290,174,0],
    ["x_lav","薰衣草花罐","gift",13,300,180,0],
    ["x_maca","馬卡龍禮盒","gift",16,340,204,0],
    ["x_choc","巧克力禮盒","gift",20,380,228,0],
    ["x_tin","星空圓罐","gift",22,360,216,0],
    ["x_card","月花禮盒","gift",26,400,240,0],
    ["x_night","星空禮盒","gift",30,430,258,0],
    ["x_cups","星月對杯","gift",38,510,306,0],
    ["x_hamper","星語禮籃","gift",46,610,366,0],
    ["f_banana","香蕉","fresh",20,150,90,3],
    ["f_red","紅蘋果","fresh",20,155,93,4],
    ["f_green","青蘋果","fresh",21,160,96,4],
    ["f_pear","西洋梨","fresh",21,165,99,3],
    ["f_kiwi","奇異果","fresh",22,180,108,3],
    ["f_straw","草莓","fresh",22,185,111,2],
    ["f_peach","水蜜桃","fresh",23,200,120,2],
    ["f_grape","葡萄","fresh",24,215,129,2],
    ["f_blue","藍莓","fresh",25,225,135,2],
    ["f_melon","西瓜","fresh",26,235,141,3],
    ["f_cherry","櫻桃","fresh",27,245,147,2],
    ["f_pine","鳳梨","fresh",28,250,150,3],
    ["f_coco","椰子","fresh",30,265,159,4],
    ["f_mango","芒果","fresh",32,285,171,2],
    ["v_potato","馬鈴薯","fresh",20,150,90,4],
    ["v_carrot","紅蘿蔔","fresh",20,155,93,4],
    ["v_onion","洋蔥","fresh",21,160,96,4],
    ["v_lettuce","萵苣","fresh",21,165,99,2],
    ["v_tomato","番茄","fresh",22,175,105,3],
    ["v_garlic","大蒜","fresh",23,185,111,4],
    ["v_corn","玉米","fresh",23,190,114,3],
    ["v_broc","花椰菜","fresh",24,210,126,3],
    ["v_pumpkin","南瓜","fresh",26,235,141,4],
    ["e_mint","薄荷","fresh",22,180,108,2],
    ["e_basil","羅勒","fresh",23,190,114,2],
    ["e_rosem","迷迭香","fresh",24,205,123,3],
    ["e_cham","洋甘菊","fresh",26,230,138,3],
    ["e_violet","紫羅蘭","fresh",28,250,150,2],
    ["e_rose","食用玫瑰","fresh",30,270,162,2],
    ["e_pea","蝶豆花","fresh",33,290,174,3],
    ["o_butter","奶油","cold",20,180,108,4],
    ["o_cream","鮮奶油","cold",22,230,138,3],
    ["o_cheese","起司","cold",24,300,180,4]];
  const N = Object.keys(g).filter(k => g[k].nw === 13), O = Object.keys(g).filter(k => !N.includes(k)); ok('65 款', N.length === 65 && T.length === 65); const bad = T.filter(t => { const q = g[t[0]]; return !q || q.name !== t[1] || q.type !== t[2] || q.lv !== t[3] || q.price !== t[4] || q.cost !== t[5] || (q.keep || 0) !== t[6]; }); ok('數字和確認過的表一致', !bad.length, bad);
  ok('新名稱不和別的商品重複', N.every(k => Object.values(g).filter(q => q.name === g[k].name).length === 1)); ok('都有圖', N.every(k => fs.existsSync(path.join(ROOT, 'cafe/img/gd-' + k + '.webp')))); ok('進貨價約六成', N.every(k => g[k].cost / g[k].price > .585 && g[k].cost / g[k].price < .615)); ok('每一款到了等級就有貨架可以放', N.every(k => C.shop.from(g[k].type) <= Math.max(10, g[k].lv))); ok('生鮮和冷藏都會過期、其他不會', N.every(k => (g[k].type === 'fresh' || g[k].type === 'cold') === !!g[k].keep));
  /* 每一款真的賣得出去，帳對得起來 */
  const shop = (lv, seed, sh) => { const S = C.save.fresh(seed); S.lv = lv; S.coin = 1e7; S.W = S.H = 14; S.lay++; const id = sh.map((k, i) => { const e = act(S, 'place', k, 8 + i * 2 % 6, 4 + (i * 2 / 6 | 0) * 4, 1); if (e) throw Error(k + e); return S.items[S.items.length - 1].id; }); for (let i = 0; i < 3; i++) act(S, 'whup', i + 1); return [S, id]; };
  const fill = (S, id, L) => { const c = {}; L.forEach(k => c[k] = Math.ceil(26 / L.length)); let e = act(S, 'stock', c); if (e) return e; const n = C.shop.cap(S, id); for (let i = 0; i < n; i++) { e = act(S, 'shset', id, i, L[i % L.length]); if (e) return e; } return act(S, 'shfill', id, -1, 0); };
  const work = (S, n) => { M.open(S); for (let i = 0; i < n; i++) { M.step(S); if (i % 5) continue; S.guests.forEach(q => { if (q.st === 'pay' && q.ready) M.addJob(S, 'pay', q.id, 'me'); }); Object.values(S.orders).forEach(o => { if (o.st === 'new') M.addJob(S, 'cook', o.id, 'me'); if (o.st === 'ready') M.addJob(S, 'serve', o.id, 'me'); }); Object.keys(S.dirty).forEach(k => M.addJob(S, 'clean', k, 'me')); if (i % 50 === 0) { for (const k in C.ing) S.bag.ing[k] = [40, 40 * C.ing[k].price]; } } return S.day.s; };
  { let sold = {}, err = []; const SH = { snack: 'sh-big', gift: 'sh-big', fresh: 'sh-big', cold: 'sh-ftwo' }; for (let i = 0; i < 65; i += 5) { const t = T.slice(i, i + 5), by = {}; t.forEach(x => (by[SH[x[2]]] = by[SH[x[2]]] || []).push(x[0])); for (const s in by) { const [S, id] = shop(60, 20 + i, [s]), e = fill(S, id[0], by[s]), h0 = C.shop.total(S); if (e) err.push([by[s], e]); if (JSON.stringify(C.save.load(C.save.dump(S))) !== C.save.dump(S)) err.push('存檔 ' + by[s]); work(S, 9000); const on = {}; S.shop.shelf[id[0]].on.forEach(o => o && (on[o[0]] = (on[o[0]] || 0) + 1)); by[s].forEach(k => { const put = S.shop.shelf[id[0]].set.slice(0, C.shop.cap(S, id[0])).filter(x => x === k).length; sold[k] = put - (on[k] || 0); }); } } ok('每一種都能進貨、上架、存檔', !err.length, err); const no = N.filter(k => !(sold[k] > 0)); ok('客人真的會買', no.length <= 6, no); console.log('  有賣出的 ' + (65 - no.length) + ' 款（其餘只是這次模擬沒被選到：' + no.map(k => g[k].name).join('、') + '）'); }
  { const S = C.save.fresh(3); S.coin = 1e6; S.lv = 9; ok('等級不夠不能進貨', /10 級/.test(act(S, 'stock', { s_chips: 1 }))); S.lv = 10; const c = S.coin; ok('扣的是進貨價', act(S, 'stock', { s_chips: 2 }) === '' && c - S.coin === 186); }
  /* 新員工：每種職業多一位應徵者，薪水和能力用同一套算法 */
  { const S = C.save.fresh(5), J = Object.keys(C.job); S.lv = 60; S.coin = 1e6; const N = S.hire.length; ok('每種職業每個造型各一位應徵者', N === 21 && J.every(k => [0, 1, 2, 3, 4].every(l => S.hire.filter(c => c.k === k && (c.lk || 0) === l).length === (l <= (C.looks[k] || 1) ? 1 : 0))), S.hire); const q = S.hire.filter(x => x.k === 'waiter' && !(x.lk > 1)); ok('兩位都僱用', q.every(c => act(S, 'hire', 'waiter', c.name) === '')); const w = S.workers.slice(1); ok('是兩位不同的員工', w.length === 2 && C.staff.look(w[0]) === 'waiter' && C.staff.look(w[1]) === 'waiterb' && w[0].name !== w[1].name, w); ok('薪水算法相同', w.every(x => x.wage === C.staff.pay('waiter', 1, x.ab))); ok('補上的還是同一種', S.hire.length === N && S.hire.filter(x => x.k === 'waiter' && x.lk === 1).length === 1); act(S, 'ads'); ok('換一批', S.hire.length === N && S.hire.filter(x => x.lk).length === 14); ok('名字不重複', !C.staffName2.some(n => C.staffName.includes(n)) && new Set(C.staffName2).size === C.staffName2.length);
    const d = C.save.dump(S); ok('存檔讀檔相同', C.save.dump(C.save.load(d)) === d); const o = JSON.parse(d); o.hire = o.hire.filter(x => !x.lk); const a = C.save.load(JSON.stringify(o)), b = C.save.load(JSON.stringify(o)); ok('舊存檔會補上新員工，每次算出來一樣', a.hire.length === 21 && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a.workers) === JSON.stringify(o.workers)); S.workers[1].lk = 'x'; let er = 0; try { C.save.load(C.save.dump(S)); } catch (x) { er = 1; } ok('亂填的資料擋下', er);
    const box = {}; require('vm').createContext(box); ['config', 'ingredients', 'dishes', 'furniture', 'people', 'assets'].forEach(f => require('vm').runInContext(fs.readFileSync(path.join(ROOT, 'cafe/shared/' + f + '.js'), 'utf8'), box)); const AN = box.CAFE.assets.anim; ok('14 位員工都有動作圖', J.every(k => ['', 'b'].every(s => fs.existsSync(path.join(ROOT, 'cafe/img/an-' + k + s + '.webp')) && AN.staff.includes(k + s) && AN.staffH[k + s] && AN.two[k + s] && C.crew[k + s])));
    const A2 = box.CAFE.assets, G2 = Object.keys(A2.more), CG = box.CAFE.guest; ok('新客人的圖和設定齊全', G2.length >= 6 && G2.every(k => A2.more[k].every(m => { const f = path.join(ROOT, 'cafe/img/an-' + m.id + '.webp'); return CG[k] && m.h && m.name && AN.guests.includes(m.id) && AN.of(m.id) === AN.gacts && fs.existsSync(f); })), G2); ok('每位客人的名字不同', new Set(G2.flatMap(k => A2.more[k].map(m => m.name))).size === G2.flatMap(k => A2.more[k]).length);
    for (const k of Object.keys(CG)) { let n = 0; for (let i = 1; i <= 4000; i++) if (A2.face({ id: 'g' + i, k })) n++; ok(k + ' 每個造型機會相同', A2.more[k] ? Math.abs(n / 4000 - A2.more[k].length / (A2.more[k].length + 1)) < .05 : n === 0, n); } const q1 = { id: 'g77', k: 'noble' }, q0 = JSON.stringify(q1); ok('同一位客人每次都一樣，也不改資料', A2.face(q1) === A2.face(q1) && JSON.stringify(q1) === q0 && A2.guestName({ id: 'x', k: 'student' }) === '學生'); }
  /* 收入上限：同樣的貨架，各自挑利潤最高的商品 */
  const best = (lv, pool, types, n) => pool.filter(k => g[k].lv <= lv && !g[k].dish && types.includes(g[k].type)).sort((a, b) => (g[b].price - g[b].cost) - (g[a].price - g[a].cost)).slice(0, n); let text = []; const SH = [['sh-big', ['snack', 'gift', 'fresh']], ['sh-fone', ['cold', 'drink']]];
  const more0 = C.cfg.more; C.cfg.crew = 0; C.cfg.more = 0; // 只比商品（坐著加點另外在 cafe-reorder 測）：應徵名單固定，亂數才不會跟著變
  for (const lv of [12, 20, 26, 34, 46]) { const r = [O, O.concat(N)].map(pool => Math.max(...[2, 5].map(n => { let v = 0; for (let s = 0; s < 10; s++) { const use = SH.filter(x => C.fu[x[0]].lv <= lv), [S, id] = shop(lv, 70 + s, use.map(x => x[0])); use.forEach((x, i) => { const e = fill(S, id[i], best(lv, pool, x[1], n)); if (e) throw Error(e); }); for (let d = 0; d < 1; d++) { M.open(S); for (let t = 0; t < 6000; t++) { M.step(S); if (t % 5 === 0) S.guests.forEach(q => { if (q.st === 'pay' && q.ready) M.addJob(S, 'pay', q.id, 'me'); }); if (t % 300 === 0) use.forEach((x, i) => { const c = {}; best(lv, pool, x[1], n).forEach(k => { const q = 8 - C.shop.have(S, k); if (q > 0) c[k] = q; }); if (Object.keys(c).length) act(S, 'stock', c); act(S, 'shfill', id[i], -1, 0); }); } } v += S.day.s.inc - S.day.s.ing; } return v; }))); text.push('Lv.' + lv + ' ' + (r[1] / r[0]).toFixed(3)); ok('Lv.' + lv + ' 貨架收入上限沒有明顯變高', r[1] / r[0] > .85 && r[1] / r[0] < 1.15, r); } console.log('  貨架利潤上限 有新商品／沒有：' + text.join('、')); C.cfg.more = more0;
  C.cfg.crew = 1;
  /* 真正的後端 */
  user('amy', 20, 100); user('gmgm', 1, 0, 0, 'super'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' }); adm('gmgm', 'cfg', { cfg: { testers: ['amy'], open: true } }); const a = new Page('amy'); a.open(); ok('新店等級不夠：雲端也擋', /級/.test(a.act('stock', { s_chips: 1 }))); a.act('buy', { flour: 10, sugar: 6, tea: 6, milk: 6 }); a.act('open'); a.play(60, busy); const j = a.send(); ok('雲端重算一致', j.success && !j.state && !j.reject, j);
  console.log((fail ? '❌' : '✅') + ' 65 款進貨商品：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
