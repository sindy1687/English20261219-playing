/* 一起改價：一次調整很多貨架商品的售價。只是幫忙一件一件改，規則和單件改價相同（shprice，建議售價的 5 折～2 倍），不花錢也不改庫存。
 * 降價只會變便宜：已經更便宜的商品不動。「復原」只記得上一次，重新整理就沒有了。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, P = C.shop, scope = 'on', cut = 90, undo = null, CUT = [95, 90, 85, 80, 70, 60, 50];
  function S() { var v = C.app.vis(); return v ? v.S : C.app.S; }
  function may() { var r = C.co.role(); return r === 'host' || C.coop.can(r, 'shprice'); }
  function shown(s) { var o = {}; P.list(s).forEach(function (it) { P.sh(s, it.id).set.slice(0, P.cap(s, it.id)).forEach(function (k) { if (k && C.goods[k]) o[k] = 1; }); }); return o; }
  function pool(s) { var o = shown(s); return Object.keys(C.goods).filter(function (k) { return o[k] || P.have(s, k) > 0; }); } // 貨架上有設定，或倉庫有貨
  function goods(s, c) { var o = shown(s); return pool(s).filter(function (k) { return c === 'all' || (c === 'on' ? o[k] : C.goods[k].type === c); }); }
  function cost(k) { return C.goods[k].dish || C.goods[k].cut ? C.dishCost(k) : C.goods[k].cost; }
  function aim(k, c) { var l = P.limit(k); return Math.max(l[0], Math.min(l[1], Math.round(C.goods[k].price * c / 100))); }
  function plan(s, sc, c) { // [商品, 現在, 之後]：c＝100 恢復建議售價，其他只會變便宜
    return goods(s, sc).map(function (k) { return [k, P.price(s, k), aim(k, c)]; }).filter(function (x) { return c === 100 ? x[1] !== x[2] : x[2] < x[1]; });
  }
  function put(L) { var n = 0, e = ''; L.forEach(function (x) { if (e) return; e = C.app.act('shprice', x[0], x[2]); if (!e) n++; }); C.app.save(); return [n, e]; }
  function chip(a, v, t, on) { return '<button class="chip' + (on ? ' on' : '') + '" data-a="pz-' + a + '" data-v="' + v + '" aria-pressed="' + !!on + '">' + t + '</button>'; }
  function off(c) { return c === 100 ? '建議售價' : (c % 10 ? c : c / 10) + ' 折'; }
  function panel(s) {
    var K = pool(s), T = {}, L, low, keep; if (!K.length) return ['<p class="hint">貨架和倉庫都還沒有商品。先到「貨架」設定要賣什麼。</p>']; if (!may()) return ['<p class="hint">你的角色只能看，不能改售價。</p>'];
    K.forEach(function (k) { T[C.goods[k].type] = (T[C.goods[k].type] || 0) + 1; }); if (scope !== 'all' && scope !== 'on' && !T[scope]) scope = 'on'; L = plan(s, scope, cut); low = L.filter(function (x) { return x[2] < cost(x[0]); }).length; keep = goods(s, scope).length - L.length;
    return ['<h3>哪些商品？</h3><div class="wks">' + chip('sc', 'on', '貨架上在賣的（' + goods(s, 'on').length + '）', scope === 'on') + chip('sc', 'all', '全部（' + K.length + '）', scope === 'all') + Object.keys(C.goodsType).filter(function (t) { return T[t]; }).map(function (t) { return chip('sc', t, C.goodsType[t] + '（' + T[t] + '）', scope === t); }).join('') + '</div><h3>改成多少？<small>照建議售價計算</small></h3><div class="wks">' + CUT.map(function (c) { return chip('cut', c, off(c), cut === c); }).join('') + chip('cut', 100, '恢復建議售價', cut === 100) + '</div>' +
      (low ? '<p class="hint no">有 ' + low + ' 件會低於成本，賣一件賠一件。</p>' : '') + (L.length ? '<div class="tw"><table class="pzt"><tr><th>商品</th><th>現在</th><th>改成</th><th>成本</th></tr>' + L.map(function (x) { return '<tr><td><img class="gi" src="' + A.goods(x[0]) + '" alt="">' + C.goods[x[0]].name + '</td><td>' + x[1] + '</td><td><b' + (x[2] < cost(x[0]) ? ' class="no"' : '') + '>' + x[2] + '</b></td><td>' + Math.round(cost(x[0])) + '</td></tr>'; }).join('') + '</table></div>' : '<p class="hint">' + (cut === 100 ? '這些商品都已經是建議售價。' : '這些商品都已經是這個價格，或更便宜。想調高請先按「恢復建議售價」。') + '</p>') + (L.length && keep ? '<p class="hint">另外 ' + keep + ' 件' + (cut === 100 ? '已經是建議售價' : '已經更便宜') + '，不會動。</p>' : '') + '<p class="hint">降價後買得起的客人變多，也比較開心，但每件賺得比較少。已經拿在客人手上的商品照原本的價格結帳。菜單上的餐點不會變。</p>',
      (undo && undo.n === s.name ? '<button class="b" data-a="pz-undo">復原上一次</button>' : '') + '<button class="b go" data-a="pz-go"' + (L.length ? '' : ' disabled') + '>' + (L.length ? L.length + ' 件改成 ' + off(cut) : '沒有要改的') + '</button>'];
  }
  function click(a, v) {
    var s = S(), L, r, o; if (a === 'pz-sc') scope = v; else if (a === 'pz-cut') cut = +v; else if (a === 'pz-go') { L = plan(s, scope, cut); o = L.map(function (x) { return [x[0], x[2], x[1]]; }); r = put(L); if (r[0]) undo = { n: s.name, L: o.slice(0, r[0]) }; if (r[1]) C.ui.tip(r[1], 1); else { C.snd.play('pay'); C.ui.tip(r[0] + ' 件商品改好了'); } } else if (a === 'pz-undo' && undo) { r = put(undo.L); undo = null; C.ui.tip(r[1] || '恢復成上一次的售價了', r[1]); }
    C.ui.show('store', 'price');
  }
  C.price = { panel: panel, click: click, plan: plan, goods: goods, cost: cost };
})();
