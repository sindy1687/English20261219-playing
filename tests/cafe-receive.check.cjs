// 配送接收區（規則 30）。執行：node tests/cafe-receive.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const M = C.sim, P = C.shop, F = C.cfg, act = (S, ...a) => C.act(S, a), must = (S, ...a) => { const e = C.act(S, a); if (e) throw Error(JSON.stringify(a) + ' ' + e); };
  let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else { fail++; console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x)); } };
  const shop = seed => { const S = C.save.fresh(seed); S.lv = 40; S.coin = 1e5; S.bag.max = 100; S.W = S.H = 14; S.items = []; S.lay++; for (const a of [['register', 2, 12, 1], ['oven', 7, 0, 1], ['bar', 9, 0, 1], ['stove', 11, 0, 1], ['wc-wood', 13, 5, 1], ['pantry', 3, 0, 1], ['table-round', 7, 9, 0], ['chair-wood', 6, 9, 0], ['sh-tier', 2, 5, 1], ['flatcart', 10, 10, 0], ['flatcart', 12, 10, 0]]) must(S, 'place', ...a); S.menu = ['milktea', 'cocoa']; for (let i = 0; i < 3; i++) must(S, 'whup', F.shop.wh[i + 1][0]); return S; };
  const hire = (S, ...L) => L.forEach(k => must(S, 'hire', k, S.hire.find(x => x.k === k).name)), run = (S, n) => { for (let i = 0; i < n; i++) M.step(S); }, quiet = S => { S.day.st = 'open'; S.day.no = 9; S.hold = true; }, carts = S => S.items.filter(i => i.k === 'flatcart');
  const all = S => { let n = 0, v = 0; for (const k in S.shop.goods) { n += S.shop.goods[k][0]; v += S.shop.goods[k][1]; } P.list(S).forEach(it => P.sh(S, it.id).on.forEach(o => { if (o) { n++; v += o[1]; } })); P.ships(S).forEach(x => { n += x.n; v += x.cost; if (Object.values(x.cart).reduce((a, b) => a + b, 0) !== x.n || x.n < 1 || x.cost < 0) n = NaN; }); S.workers.forEach(w => (w.box || []).forEach(b => { n++; v += b[1]; })); return [n, v]; };
  const ship = S => { must(S, 'order', 'bulk', { teabag: 30, honeypot: 11 }); return S.coin; }, land = S => { for (let i = 0; i < 20000 && !P.landed(S).length; i++) { S.shop.ship.forEach(x => { if (x.sec - x.t > 1) x.t = x.sec - 1; }); M.step(S); } };
  const on = seed => { const S = shop(seed); must(S, 'recv', carts(S)[0].id); quiet(S); return S; };

  /* 1. 設定 */
  { const S = shop(1), h = C.hash(S), [a, b] = carts(S); ok('預設沒有接收區', !P.dock(S)); if (!S.shop) ok('沒有商店資料也能設定', true); ok('只有平板車可以', act(S, 'recv', P.list(S)[0].id) !== '' && act(S, 'recv', 'nope') !== '' && act(S, 'recv', 5) !== ''); must(S, 'recv', a.id); ok('設定好了', P.dock(S) === a); must(S, 'recv', b.id); ok('全店一座：改成另一座', P.dock(S) === b); const T = C.save.load(C.save.dump(S)); ok('重新整理後設定不變', C.hash(T) === C.hash(S) && P.dock(T).id === b.id); must(S, 'store', b.id); ok('收進背包就取消', !P.dock(S) && S.shop.rc === undefined); }
  { const S = shop(2), o = JSON.parse(C.save.dump(S)); o.shop = o.shop || {}; for (const v of ['zz', 5, {}, P.list(S)[0].id]) { o.shop.rc = v; const T = C.save.load(JSON.stringify(o)); ok('壞掉的設定讀檔時拿掉', T.shop.rc === undefined, v); } }

  /* 2. 送到和搬運：件數、成本都不變 */
  { const S = on(3); hire(S, 'stocker'); ship(S); const t0 = all(S); ok('訂了 41 件', t0[0] === 41); land(S); ok('送到後留在平板車上，還不能賣', P.landed(S).length === 1 && P.have(S, 'teabag') === 0 && C.events().some(e => e[0] === 'landed')); let same = true, most = 0, left = P.left(S); for (let i = 0; i < 8000 && (P.ships(S).length || S.workers.some(w => w.hl)); i++) { M.step(S); const t = all(S); if (t[0] !== 41 || t[1] !== t0[1] || P.left(S) !== left) same = false; S.workers.forEach(w => { if (w.hl) most = Math.max(most, w.box.length); }); } const ab = C.staff.list(S)[0].ab || 3; ok('搬運中件數、成本、倉庫空位都沒變', same); ok('一趟最多 12 + 能力×2 件', most > 0 && most <= 12 + 2 * ab, most); ok('全部搬進倉庫', P.have(S, 'teabag') === 30 && P.have(S, 'honeypot') === 11 && !P.ships(S).length); }
  { const S = on(4); ship(S); const t0 = all(S); land(S); C.events(); let i = 0; for (; i < 3000 && P.ships(S).length; i++) M.step(S); ok('90 秒沒有人搬，送貨員搬進倉庫', Math.abs(i * F.tick - 90) < 1 && P.have(S, 'teabag') === 30 && all(S).join() === t0.join() && C.events().some(e => e[0] === 'arrive'), i * F.tick); }
  { const S = on(5); ship(S); land(S); const id = P.landed(S)[0].id; ok('自己搬', act(S, 'job', 'fill', id) === ''); ok('同一批不會重複接', act(S, 'job', 'fill', id) !== ''); run(S, 900); ok('自己搬了一趟', P.have(S, 'teabag') + P.have(S, 'honeypot') > 0 && !S.jobs.length && all(S)[0] === 41, all(S)); }

  /* 3. 搬到一半發生的事 */
  const mid = seed => { const S = on(seed); hire(S, 'stocker'); ship(S); land(S); for (let i = 0; i < 4000 && !S.workers.some(w => w.hl); i++) M.step(S); if (!S.workers.some(w => w.hl)) throw Error('沒有人搬'); return S; };
  { const S = mid(6), T = C.save.load(C.save.dump(S)); run(S, 2000); run(T, 2000); ok('搬到一半重新整理：沒有多也沒有少', all(T)[0] === 41 && all(S)[0] === 41 && C.hash(S) === C.hash(T)); }
  { const S = mid(7), v = all(S)[1], it = carts(S)[0]; S.hold = true; const e = act(S, 'store', it.id); run(S, 2500); ok('搬到一半收走平板車：貨都在', all(S)[0] === 41 && all(S)[1] === v && !P.ships(S).length, [e, all(S)]); }
  { const S = mid(8); must(S, 'recv', ''); run(S, 1500); ok('搬到一半取消：剩下的直接進倉庫', all(S)[0] === 41 && !P.ships(S).length && !S.jobs.length); }
  { const S = mid(9), w = S.workers.find(x => x.hl); w.owe = 0; act(S, 'fire', w.id); run(S, 2500); ok('搬到一半解僱：貨都在', all(S)[0] === 41 && !P.ships(S).length, all(S)); }
  { const S = mid(10), a = F.recv; F.recv = 0; run(S, 2500); ok('功能關閉：貨都進倉庫', all(S)[0] === 41 && !P.ships(S).length && act(S, 'recv', carts(S)[0].id) !== '', all(S)); F.recv = a; }

  /* 4. 其他進貨方式、離開遊戲、走不到 */
  { const S = on(11); must(S, 'stock', { teabag: 5 }); ok('街角批發直接進倉庫', P.have(S, 'teabag') === 5 && !P.ships(S).length); ship(S); P.pass(S, 99999); ok('離開遊戲時送到：直接進倉庫', P.have(S, 'teabag') === 35 && !P.ships(S).length); }
  { const S = on(12); ship(S); land(S); P.pass(S, 5); ok('平板車上的貨，離開遊戲後也進倉庫', P.have(S, 'teabag') === 30 && !P.ships(S).length); }
  { const S = on(13), c = carts(S)[0]; for (const v of C.grid.V) { const x = c.x + v[0], y = c.y + v[1]; if (C.grid.free(S, x, y)) must(S, 'place', 'crate', x, y, 0); } ok('走不到就當作沒有', !P.dock(S)); ship(S); S.shop.ship[0].t = S.shop.ship[0].sec; run(S, 5); ok('走不到：直接進倉庫', P.have(S, 'teabag') === 30); }
  { const S = on(14); ship(S); land(S); ship(S); ship(S); ok('待搬的不算在路上的批數', act(S, 'order', 'bulk', { teabag: 20 }) === '' && act(S, 'order', 'bulk', { teabag: 20 }) !== ''); }

  /* 5. 順序、合作、舊雲端、後端 */
  { const S = on(15), id = P.list(S)[0].id; must(S, 'shset', id, -1, 'teabag'); ship(S); land(S); ok('貨架正缺：先搬', P.hauls(S)[0][1] < 0); S.shop.goods.teabag = [50, 500]; ok('不缺：先補貨架', P.hauls(S)[0][1] > 0); }
  { const S = on(16); S.hold = false; must(S, 'shset', P.list(S)[0].id, -1, 'teabag'); hire(S, 'stocker', 'cashier', 'barista', 'waiter'); S.day.st = 'closed'; const e = M.open(S); ship(S); run(S, 9000); ok('營業中：搬進來、上架、賣得出去', S.day.s.pcs > 0 && !P.landed(S).length, [e, S.day.s.pcs]); const T = C.save.load(C.save.dump(S)); M.close(S); M.close(T); for (let i = 0; i < 20000 && S.day.st !== 'closed'; i++) { M.step(S); M.step(T); } ok('打烊、重新讀檔結果相同', S.day.st === 'closed' && C.hash(S) === C.hash(T)); }
  { const K = C.coop; ok('合夥人可以搬、不能改設定', K.can('mate', 'job') && ['mate', 'staff', 'guest'].every(r => !K.can(r, 'recv'))); const S = on(17); ship(S); land(S); must(S, 'cojoin', 1, 'abc'); ok('一起經營的朋友可以搬', act(S, 'cojob', 1, 'fill', P.landed(S)[0].id) === '', act(S, 'cojob', 1, 'fill', P.landed(S)[0].id)); const j = S.jobs[0]; ok('工作名稱還是 fill（安全規則只認得這個）', j && /^fill:[a-z0-9-]{1,16}$/.test(j.key), j); }
  const code = fs.readFileSync(path.join(process.argv[2], 'GAS/星語咖啡館.gs'), 'utf8').replace(/\r/g, ''), rule = fs.readFileSync(path.join(process.argv[2], 'cafe/shared/shop.js'), 'utf8').replace(/\r/g, ''); ok('後端已經放入同一份規則', code.includes(rule) && code.includes('rules: 34,'));
  ok('網頁遇到舊雲端會關掉這個功能', fs.readFileSync(path.join(process.argv[2], 'cafe/client/cloud.js'), 'utf8').includes('if (rv < 30) C.cfg.recv = 0;'));
  console.log((fail ? '❌' : '✅') + ' 配送接收區：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
