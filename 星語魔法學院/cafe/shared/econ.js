/* 帳目：背包、流水、買賣、計價。所有咖啡幣變動都要經過 post()；同一個流水編號只會執行一次。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg;
  function stat() { return { inc: 0, ing: 0, waste: 0, other: 0, wage: 0, sold: 0, guests: 0, fail: 0, sat: 0, satN: 0, buy: 0, exp: 0 }; } // inc 營業收入、ing 售出料理的食材成本、waste 浪費的食材、other 家具等支出、buy 今天進貨花費（現金）
  function post(S, id, type, amt, ref) { // amt 正數收入、負數支出；餘額不足或編號重複＝false
    if (S.led.some(function (x) { return x[0] === id; })) return false; if (amt !== Math.round(amt)) throw new Error('金額必須是整數'); if (S.coin + amt < 0) return false;
    S.coin += amt; S.led.push([id, type, amt, S.coin, S.day.no, ref || '']); if (S.led.length > F.keepLedger) S.led.splice(0, S.led.length - F.keepLedger); return true;
  }
  function tx(S, p) { return p + '-' + S.day.no + '-' + (++S.seq); }
  /* 背包：ing[食材]＝[數量, 總成本]；fu[家具]＝數量 */
  function slots(bag) { var n = 0; Object.keys(bag.ing).forEach(function (k) { n += Math.ceil(bag.ing[k][0] / F.stack.ing); }); Object.keys(bag.fu).forEach(function (k) { n += Math.ceil(bag.fu[k] / F.stack.fu); }); return n; }
  function fits(S, ing, fu) { var b = { ing: {}, fu: Object.assign({}, S.bag.fu) }; Object.keys(S.bag.ing).forEach(function (k) { b.ing[k] = [S.bag.ing[k][0], 0]; }); Object.keys(ing || {}).forEach(function (k) { b.ing[k] = [(b.ing[k] ? b.ing[k][0] : 0) + ing[k], 0]; }); Object.keys(fu || {}).forEach(function (k) { b.fu[k] = (b.fu[k] || 0) + fu[k]; }); return slots(b) <= S.bag.max + (b.fu[F.wc.free] && S.wcg ? 1 : 0) + (F.wc.sup ? (F.pass && b.fu[F.pass.free] && S.pcg ? 1 : 0) + (b.fu[F.wc.sup.can] && S.sp ? 1 : 0) : 0) + (F.ware && S.dw ? F.ware.free.filter(function (k) { return b.fu[k]; }).length : 0); } // 送的洗手間、出餐櫃、垃圾桶、三座餐具設備不占背包格子
  function have(S, k) { return S.bag.ing[k] ? S.bag.ing[k][0] : 0; }
  function buyIng(S, cart) { // cart {食材: 數量}；回傳錯誤訊息，成功＝''
    var c = 0, bad = false; Object.keys(cart).forEach(function (k) { if (!C.ing[k] || !(cart[k] > 0) || cart[k] !== Math.floor(cart[k])) bad = true; else c += C.ing[k].price * cart[k]; });
    if (bad || !c) return '沒有可以購買的食材'; if (!fits(S, cart)) return '背包放不下了'; if (!post(S, tx(S, 'buy'), 'ing', -c, Object.keys(cart).map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    Object.keys(cart).forEach(function (k) { var b = S.bag.ing[k] = S.bag.ing[k] || [0, 0]; b[0] += cart[k]; b[1] += cart[k] * C.ing[k].price; }); S.day.s.buy += c; return '';
  }
  function takeIng(S, use) { // 扣食材，回傳成本（加權平均）；不夠＝-1，而且什麼都不扣
    var K = Object.keys(use), c = 0; if (K.some(function (k) { return have(S, k) < use[k]; })) return -1;
    K.forEach(function (k) { var b = S.bag.ing[k], v = b[0] === use[k] ? b[1] : Math.round(b[1] * use[k] / b[0]); b[0] -= use[k]; b[1] -= v; c += v; if (!b[0]) delete S.bag.ing[k]; }); return c;
  }
  function stockValue(S) { return Object.keys(S.bag.ing).reduce(function (s, k) { return s + S.bag.ing[k][1]; }, 0); }
  function deco(S) { var n = 0; S.items.forEach(function (i) { n += C.fu[i.k].deco || 0; }); ['floor', 'wall'].forEach(function (p) { n += C.skin[S.skin[p]].deco; }); return n; }
  function gain(S, dish) { return Math.round(C.rec(dish).exp * (1 + (S.lv - 1) * F.expLv)); }
  function addExp(S, n) { var up = 0; S.day.s.exp += n; if (S.lv >= F.maxLv) return 0; S.exp += n; while (S.lv < F.maxLv && S.exp >= C.need(S.lv)) { S.exp -= C.need(S.lv); S.lv++; up++; } if (S.lv >= F.maxLv) S.exp = 0; return up; }
  function mlv(S, dish) { var n = S.mast[dish] || 0, l = 0; F.master.forEach(function (x, i) { if (n >= x) l = i; }); return l; }
  /* 日曆統計：每天一筆，週和月由這裡加總。用台灣日期 */
  function date(ms) { return new Date(ms + F.tz * 3600000).toISOString().slice(0, 10); }
  function add(a, s) { Object.keys(s).forEach(function (k) { if (typeof s[k] === 'number') a[k] = (a[k] || 0) + s[k]; }); return a; }
  function toCal(S, s) { if (!S.wall) return; var d = date(S.wall), K; add(S.cal[d] = S.cal[d] || stat(), s); K = Object.keys(S.cal).sort(); while (K.length > F.keepCal) delete S.cal[K.shift()]; }
  function span(S, by) { // by：day、week（星期一開始）、month；進行中的營業日也算進今天。新的在前面
    var o = {}, put = function (d, s) { var t = new Date(d + 'T00:00:00Z'), k = by === 'month' ? d.slice(0, 7) : d; if (by === 'week') { t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); k = t.toISOString().slice(0, 10); } add(o[k] = o[k] || stat(), s); };
    Object.keys(S.cal).forEach(function (d) { put(d, S.cal[d]); }); if (S.wall && Object.keys(S.day.s).some(function (k) { return S.day.s[k]; })) put(date(S.wall), S.day.s); return Object.keys(o).sort().reverse().map(function (k) { return [k, o[k]]; });
  }
  /* 背包擴充、自動進貨、學院補助 */
  function nextBag(S) { return F.bag.filter(function (b) { return b[0] > S.bag.max; })[0] || null; }
  function bagUp(S, size) { var b = nextBag(S); if (!b) return '背包已經是最大的'; if (size !== b[0]) return '背包已經更新，請再確認一次'; if (S.lv < b[2]) return b[2] + ' 級才能擴充'; if (!post(S, 'bag-' + b[0], 'fu', -b[1], '')) return '咖啡幣不夠'; S.day.s.other += b[1]; S.bag.max = b[0]; return ''; }
  function wants(S, n) { var c = {}; C.sim.menu(S).concat(C.shop.makes(S)).forEach(function (d) { Object.keys(C.rec(d).use).forEach(function (k) { if (have(S, k) < n && !C.sw.off(S, 'ing', k)) c[k] = n - have(S, k); }); }); return c; } // 會用到的原料要補多少：點餐菜單，加上貨架要賣的自製商品（就算沒有放在菜單上）
  function restock(S, n, keep) { // 一種一種買，買不起或放不下就停在那裡；keep＝要留下來的錢。回傳買了幾種
    var U = C.pur, c = wants(S, 1e9), m = 0; Object.keys(c).forEach(function (k) { var r = U.line(S, 'ing', k, n), h = have(S, k); if (h < r[0]) c[k] = r[1] - h; else delete c[k]; }); Object.keys(c).sort(function (a, b) { return have(S, a) - have(S, b); }).forEach(function (k) { var q = U.most(S, keep, C.ing[k].price, c[k]), o = {}; if (q < 1) return; o[k] = q; if (!buyIng(S, o)) { m++; U.spend(S, q * C.ing[k].price); } }); return m;
  }
  function needAid(S) { return S.coin < F.aid.below && (C.biz.food(S) || !C.biz.stock(S)) && !C.sim.menu(S).some(function (d) { return C.sim.servings(S, d) > 0; }) && !S.guests.some(function (g) { return g.st === 'eat' || g.st === 'pay' || g.tab && g.tab.length; }) && S.aid !== S.day.no; }
  function aid(S) { if (!needAid(S)) return '現在不能領補助'; if (!post(S, 'aid-' + S.day.no, 'gift', F.aid.coin, '')) return '今天已經領過了'; S.aid = S.day.no; S.day.s.other -= F.aid.coin; return ''; }
  function net(s) { return s.inc - s.ing - s.waste - s.other - s.wage; }
  /* 家具 */
  function putBag(S, k) { S.bag.fu[k] = (S.bag.fu[k] || 0) + 1; }
  function place(S, k, x, y, d, buy) { // 背包有就用背包的，沒有就購買；回傳錯誤訊息
    var f = C.fu[k], it = { id: 'f' + (S.seq + 1), k: k, x: x, y: y, d: d }, e = !f ? '沒有這件家具' : f.st ? '樓梯要在「店鋪擴建」建造' : C.grid.canPlace(S, it); if (e) return e;
    if (S.bag.fu[k]) { if (!--S.bag.fu[k]) delete S.bag.fu[k]; } else { if (!buy) return '背包裡沒有這件家具'; if (S.lv < C.biz.lvF(S, k)) return f.lv + ' 級解鎖'; if (!post(S, tx(S, 'fu'), 'fu', -f.price, k)) return '咖啡幣不夠'; S.day.s.other += f.price; }
    it.id = 'f' + (++S.seq); if (f.shelf) C.shop.add(S, it); if (S.gearKept && S.gearKept[k]) { S.gear[it.id] = S.gearKept[k].sort().pop(); if (!S.gearKept[k].length) delete S.gearKept[k]; } S.items.push(it); S.lay++; S.tot.place++; return '';
  }
  function item(S, id) { return S.items.filter(function (i) { return i.id === id; })[0]; }
  function move(S, id, x, y, d) { var it = item(S, id), e; if (!it) return '找不到家具'; if (C.fu[it.k].st && C.grid.floor(x) !== C.grid.floor(it.x)) return '樓梯要留在同一層'; e = C.grid.canPlace(S, { id: id, k: it.k, x: x, y: y, d: d }, id); if (e) return e; it.x = x; it.y = y; it.d = d; S.lay++; return ''; }
  function store(S, id) { var it = item(S, id), a = {}, e; if (!it) return '找不到家具'; if (C.fu[it.k].st) return '樓梯不能收起來，可以移動位置'; a[it.k] = 1; if (!fits(S, null, a)) return '背包放不下了'; e = C.shop.busy(S, it); if (e) return e; C.shop.drop(S, it); if (S.gear && S.gear[id]) { S.gearKept = S.gearKept || {}; (S.gearKept[it.k] = S.gearKept[it.k] || []).push(S.gear[id]); delete S.gear[id]; } S.items.splice(S.items.indexOf(it), 1); S.lay++; putBag(S, it.k); delete S.dirty[id]; C.hy.forget(S, id); C.pass.purge(S); C.ware.gone(S, id); return ''; }
  /* 洗手間是必備設施。S.wcg＝1 表示送過了；送的那一座可以收回、移動，但不能賣 */
  function wcGift(S) { var k = F.wc.free; if (C.fu[k] && !S.wcg) { S.wcg = 1; putBag(S, k); } k = F.pass && F.pass.free; if (k && C.fu[k] && !S.pcg) { S.pcg = 1; putBag(S, k); } k = F.wc.sup; if (k && !S.sp) { S.sp = Object.assign({}, k.gift); if (C.fu[k.can]) putBag(S, k.can); } if (k && F.wc.op && S.sp.aroma === undefined) S.sp.aroma = k.gift.aroma; C.ware.gift(S); return S; } // 出餐櫃也送一座（S.pcg＝1 表示送過了）
  function wcKeep(S, k) { return (k === F.wc.free && S.wcg || F.pass && k === F.pass.free && S.pcg || F.wc.sup && k === F.wc.sup.can && S.sp || F.ware && S.dw && F.ware.free.indexOf(k) >= 0) && (S.bag.fu[k] || 0) + S.items.filter(function (i) { return i.k === k; }).length < 2 ? '這一座是送給每間店的，不能賣' : ''; }
  function wcNeed(S) { // 還缺洗手間就回傳原因；只在開始營業的時候檢查
    if (!F.wc.need || !C.fu[F.wc.free] || !C.biz.food(S)) return ''; var R = C.grid, L = R.role(S, 'wc'), e = R.entry(S), m; if (!L.length) return Object.keys(S.bag.fu).some(function (k) { return C.fu[k].role === 'wc'; }) ? '還沒有擺放洗手間，背包裡有一座可以用' : '還沒有擺放洗手間';
    return L.some(function (it) { return R.reach(S, it); }) ? '' : '洗手間的正面走不到';
  }
  function sell(S, k) { if (!S.bag.fu[k]) return '背包裡沒有這件家具'; if (wcKeep(S, k)) return wcKeep(S, k); var v = Math.floor(C.fu[k].price * F.sell); if (!--S.bag.fu[k]) delete S.bag.fu[k]; post(S, tx(S, 'sell'), 'sell', v, k); S.day.s.other -= v; return ''; }
  /* 設備升級：S.gear[家具編號]＝等級，沒寫就是 1 級；收進背包再擺出來，等級會留著 */
  function gear(S, id) { return S.gear && S.gear[id] || 1; }
  function gearFx(S, id) { return F.gear.fx[gear(S, id) - 1]; } // 製作、收銀的時間變成幾倍
  function canUp(r) { return F.gear.roles.indexOf(r) >= 0 || r === 'pass' && !!F.pass && !!F.pass.two; } // 出餐櫃升級＝多幾格（規則 25）
  function gearCost(S, id) { var it = item(S, id), l = gear(S, id); return it && canUp(C.fu[it.k].role) && l < F.gear.fx.length ? Math.round(C.fu[it.k].price * F.gear.cost[l - 1]) : 0; }
  function gearUp(S, id, lv) { // lv：畫面上看到要升到幾級，避免連點升兩次
    var c = gearCost(S, id), l = gear(S, id); if (!item(S, id)) return '找不到設備'; if (!c) return '已經是最高等級'; if (lv !== l + 1) return '設備已經更新，請再確認一次'; if (S.lv < F.gear.lv[l - 1]) return '店鋪 ' + F.gear.lv[l - 1] + ' 級才能升級'; if (!post(S, tx(S, 'gear'), 'fu', -c, item(S, id).k)) return '咖啡幣不夠'; S.day.s.other += c; S.gear = S.gear || {}; S.gear[id] = lv; return '';
  }
  function skin(S, k) { var s = C.skin[k]; if (!s) return '沒有這個樣式'; if (S.own.indexOf(k) < 0) { if (S.lv < s.lv) return s.lv + ' 級解鎖'; if (!post(S, tx(S, 'skin'), 'fu', -s.price, k)) return '咖啡幣不夠'; S.day.s.other += s.price; S.own.push(k); } S.skin[s.part] = k; return ''; }
  function unlocks(lv) { var o = []; Object.keys(C.fu).forEach(function (k) { if (C.fu[k].lv === lv && !C.fu[k].st) o.push(['fu', k, C.fu[k].name]); }); Object.keys(C.skin).forEach(function (k) { if (C.skin[k].lv === lv && C.skin[k].price) o.push(['skin', k, C.skin[k].name]); }); Object.keys(C.dish).forEach(function (k) { if (lv > 1 && C.dish[k].lv === lv) o.push(['dish', k, C.dish[k].name]); }); Object.keys(C.goods).forEach(function (k) { if (lv > 1 && Math.max(C.goods[k].lv, C.shop.from(C.goods[k].type)) === lv && !C.goods[k].dish) o.push(['goods', k, '可以進貨' + C.goods[k].name]); else if (lv > 1 && C.goods[k].whole && C.goods[k].lv === lv) o.push(['goods', k, '可以製作整顆' + C.goods[k].name]); }); Object.keys(C.job).forEach(function (k) { if (lv > 1 && C.job[k].lv === lv) o.push(['job', k, '可以僱用' + C.job[k].name]); }); F.staff.max.forEach(function (m) { if (lv > 1 && m[0] === lv) o.push(['max', m[1], '員工上限 ' + m[1] + ' 位']); }); F.bag.forEach(function (b) { if (b[2] === lv) o.push(['bag', b[0], '背包可擴充到 ' + b[0] + ' 格']); }); F.stages.forEach(function (s) { if (lv > 1 && s.lv === lv) o.unshift(['stage', s.key, '發展成' + s.name]); }); F.floors.list.forEach(function (f) { if (f.lv === lv) o.push(['floor', f.name, '可以蓋' + f.name]); }); F.land.tiers.forEach(function (t) { if (lv > 1 && t[0] === lv) o.push(['land', t[1], '營業面積可以擴到 ' + t[1] + ' 格']); }); return o; }
  function claim(S, id) { var q = C.quests.filter(function (x) { return x.id === id; })[0]; if (!q || S.quest[id] || (S.tot[q.k] || 0) < q.n) return '還沒完成'; if (!post(S, 'quest-' + id, 'gift', q.coin, id)) return '已經領過了'; S.day.s.other -= q.coin; S.quest[id] = 1; return ''; }
  /* 分區地板：S.zones＝[[花色, x, y, 寬, 長]…]，後鋪的在上面；沒鋪過就沒有這個欄位。不花錢、不加裝飾值、不影響走路 */
  function zoneOk(S, z) { return Array.isArray(z) && Object.prototype.hasOwnProperty.call(C.zones, z[0]) && rectOk(S, z); }
  function rectOk(S, z) { var int = function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }, f, x, y; if (!Array.isArray(z) || z.length !== 5 || !z.slice(1).every(int) || z[1] < 0 || z[2] < 0 || z[3] < 1 || z[4] < 1) return false; f = C.land.frame(S, C.grid.floor(z[1])); if (!f || z[1] < f[0] || z[1] + z[3] > f[0] + f[2] || z[2] + z[4] > f[3]) return false; for (y = z[2]; y < z[2] + z[4]; y++) for (x = z[1]; x < z[1] + z[3]; x++) if (C.grid.inside(S, x, y)) return true; return false; }
  function zone(S, k, x, y, w, h) { var z = [k, x, y, w, h], L = S.zones || []; if (!zoneOk(S, z)) return '這個範圍不能鋪地板'; L = L.filter(function (o) { return !(o[1] >= x && o[2] >= y && o[1] + o[3] <= x + w && o[2] + o[4] <= y + h); }); if (L.length >= F.zoneMax) return '最多鋪 ' + F.zoneMax + ' 塊，先移除一塊再鋪'; var had = hasBack(S.zones), e = S.zb === 1 && !S.race && backWhy(S, L.concat([z])); if (e) return '鋪在這裡，' + e + '。換個範圍，或先關掉「禁止客人進入」'; S.zones = L.concat([z]); backFix(S, had); return ''; } // 整塊被蓋住的舊地板順便拿掉
  function zoneDel(S, i) { if (!S.zones || !S.zones[i]) return '找不到這塊地板'; var had = hasBack(S.zones); S.zones.splice(i, 1); if (!S.zones.length) delete S.zones; backFix(S, had); return ''; }
  function zoneFit(S) { if (S.zb !== undefined && (S.zb !== 0 && S.zb !== 1 || !Array.isArray(S.zones))) delete S.zb; if (!S.zones) return; S.zones = (Array.isArray(S.zones) ? S.zones : []).filter(function (z) { return zoneOk(S, z); }).slice(0, F.zoneMax); if (!S.zones.length) delete S.zones; if (!hasBack(S.zones)) delete S.zb; } // 讀檔：看不懂的地板不要，不影響其他資料
  /* 後場禁止客人進入（規則 53）：S.zb＝1 開、0 店主自己關掉、沒有＝還沒決定。只看最上面那層地板；員工、店主、合作夥伴照走 */
  function isBack(k) { return !!F.back && F.back.indexOf(k) >= 0; }
  function hasBack(Z) { return (Z || []).some(function (z) { return z && (z[0] === 'kitchen' || z[0] === 'depot'); }); }
  function backMap(S) { if (!F.back || S.zb !== 1 || S.race || !S.zones) return null; var m = new Uint8Array(S.W * S.H), n = 0; S.zones.forEach(function (z) { var v = isBack(z[0]) ? 1 : 0, x, y; for (y = z[2]; y < Math.min(S.H, z[2] + z[4]); y++) for (x = z[1]; x < Math.min(S.W, z[1] + z[3]); x++) m[y * S.W + x] = v; }); m.forEach(function (v) { n += v; }); return n ? m : null; }
  function backWhy(S, Z) { // 開了以後，有沒有哪裡變成客人走不到；沒有＝空字串
    var at = function (b, n) { var r = C.grid.check(Object.assign({}, S, { zones: Z, zb: b, lay: n })); return r.err.concat(r.warn).filter(function (x) { return !x.q; }); }, key = function (x) { return x.t.replace(/（客人.*$/, '') + x.ids.join(); }, A = {}, B; at(0, 1).forEach(function (x) { A[key(x)] = 1; }); B = at(1, 2).filter(function (x) { return !A[key(x)]; })[0]; return B ? B.t.replace(/（客人.*$/, '') : '';
  }
  function backFix(S, had) { // 地板改過以後：第一次鋪就自動打開；會擋到客人就先不開
    if (!F.back || S.race) return; var on = S.zb === 1; if (!hasBack(S.zones)) delete S.zb; else if (on ? backWhy(S, S.zones) : !had && S.zb === undefined && !backWhy(S, S.zones)) { if (on) delete S.zb; else S.zb = 1; } if (on || S.zb === 1) S.lay++;
  }
  function backSet(S, v) { if (!F.back) return '雲端還沒更新，暫時不能使用'; if (v !== 0 && v !== 1) return '不正確的動作'; if (!hasBack(S.zones)) return '先鋪廚房地板或倉庫地板'; var e = v ? backWhy(S, S.zones) : ''; if (e) return '還不能開：' + e; S.zb = v; S.lay++; return ''; }
  /* 整份擺法一次換掉：L＝[[家具編號, x, y, d]…]，Z＝新的分區地板（0＝不改）。先在副本上全部檢查，任何一件不合格就什麼都不改；try＝只檢查 */
  function layout(S, L, Z, dry) {
    var R = C.grid, BAD = '不正確的擺法', by = {}, to = {}, T, e = '', a, b, k; if (!Array.isArray(L) || !L.length || L.length > S.items.length || Z && (!Array.isArray(Z) || Z.length > F.zoneMax)) return BAD; S.items.forEach(function (it) { by['#' + it.id] = it; });
    if (!L.every(function (q) { var it = Array.isArray(q) && q.length === 4 && typeof q[0] === 'string' && by['#' + q[0]]; if (!it || to['#' + q[0]] || !q.slice(1).every(function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0; }) || q[1] >= S.W || q[2] >= S.H || q[3] > 3 || C.fu[it.k].st || R.floor(q[1]) !== R.floor(it.x)) return false; to['#' + q[0]] = { id: it.id, k: it.k, x: q[1], y: q[2], d: q[3] }; return true; })) return BAD;
    T = { W: S.W, H: S.H, door: S.door, land: S.land, lay: 1, bag: S.bag, items: S.items.map(function (it) { return to['#' + it.id] || it; }) }; Object.keys(to).some(function (k) { return e = R.canPlace(T, to[k], to[k].id); }); if (e) return e;
    /* 打烊時只要放得下就好（復原成原本的擺法一定要能成功，開店前本來就會再檢查）；營業中和自動佈置要全部走得到 */
    if (dry || S.day.st !== 'closed') { a = R.stuck(S); b = R.stuck(T); k = Object.keys(b).filter(function (i) { return !(i in a); })[0]; if (k) return '會擋住通往' + C.fu[b[k]].name + '的路'; a = R.check(S); b = R.check(T); if (a.ok && !b.ok) return b.err[0].t; if (a.seats.length > b.seats.length) return '有椅子會不能坐'; if (!wcNeed(S) && wcNeed(T)) return wcNeed(T); }
    if (Z && !Z.every(function (z) { return zoneOk(T, z); })) return '這個範圍不能鋪地板';
    if (dry) return ''; var had = hasBack(S.zones); S.items.forEach(function (it) { var q = to['#' + it.id]; if (!q) return; it.x = q.x; it.y = q.y; it.d = q.d; }); if (Z) { if (Z.length) S.zones = Z.map(function (z) { return z.slice(); }); else delete S.zones; } S.lay++; backFix(S, had); return '';
  }
  C.econ = { backMap: backMap, backWhy: backWhy, backSet: backSet, hasBack: hasBack, rectOk: rectOk, layout: layout, zone: zone, zoneDel: zoneDel, zoneFit: zoneFit, wcGift: wcGift, wcKeep: wcKeep, wcNeed: wcNeed, gear: gear, gearFx: gearFx, gearCost: gearCost, gearUp: gearUp, canUp: canUp, stat: stat, post: post, tx: tx, slots: slots, fits: fits, have: have, buyIng: buyIng, takeIng: takeIng, stockValue: stockValue, deco: deco, addExp: addExp, mlv: mlv, net: net, place: place, move: move, store: store, sell: sell, skin: skin, unlocks: unlocks, claim: claim, item: item, gain: gain, date: date, toCal: toCal, span: span, nextBag: nextBag, bagUp: bagUp, wants: wants, restock: restock, needAid: needAid, aid: aid };
})(typeof window !== 'undefined' ? window : globalThis);
