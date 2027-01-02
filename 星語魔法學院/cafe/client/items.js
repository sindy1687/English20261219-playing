/* 商品經營設定（規則 27）的畫面：每種商品自己的開關、成本、庫存、今天賣出。規則在 shared/shop.js 的 C.sw；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, P = C.shop, W = C.sw, E = C.econ, D = document, kind = 'item', cat = 'all', q = '', page = 0, N = 12;
  function esc(t) { return C.ui.esc(t); } function ready() { return !!F.sw; }
  function S() { var v = C.app.vis(); return v ? v.S : C.app.S; }
  function may(t) { var r = C.co.role(); return r === 'host' || C.coop.can(r, t === 'menu' ? 'menu' : 'sw') && (t === 'menu' || t === 'disp' || t === 'shelf'); } // 合夥人只能改菜單和販售
  var NAME = { make: '可以製作', menu: '點餐菜單', disp: '展示櫃販售', shelf: '一般貨架販售', auto: '自動製作', fill: '自動補貨', buy: '自動進貨', ing: '自動進貨' };
  function on(s, t, k) { return t === 'menu' ? s.menu.indexOf(k) >= 0 : !W.off(s, t, k); }
  function info(k) { var d = C.dish[k], g = C.goods[k]; return { name: (d || g).name, lv: d ? d.lv : C.biz.lvG(S(), k), pic: d ? A.dish[k] : A.goods(k), cost: d || g.dish ? C.dishCost(k) : g.cost, price: d ? d.price : g.price }; }
  function cats() { var o = { all: '全部' }; Object.keys(C.dishCat).forEach(function (t) { o['d-' + t] = C.dishCat[t]; }); Object.keys(C.goodsType).forEach(function (t) { o['g-' + t] = C.goodsType[t]; }); return o; }
  function all(s) { // 料理和貨架商品，自己做的那 21 種只列一次
    var w = q.trim().toLowerCase(), L = Object.keys(C.dish).concat(Object.keys(C.goods).filter(function (k) { return !C.dish[k] && !C.goods[k].bday; })); L = L.filter(function (k) { var t = cat.slice(2), d = C.dish[k], g = C.goods[k]; return (cat === 'all' || (cat[0] === 'd' ? d && d.cat === t : g && g.type === t)) && (!w || info(k).name.toLowerCase().indexOf(w) >= 0); });
    return L.sort(function (a, b) { var x = info(a).lv, y = info(b).lv; return (s.lv < x) - (s.lv < y) || x - y; });
  }
  function ings(s) { var w = q.trim().toLowerCase(); return Object.keys(C.ing).filter(function (k) { return !w || C.ing[k].name.toLowerCase().indexOf(w) >= 0; }); }
  function sw(s, t, k, name) { var o = on(s, t, k); return '<button class="chip isw' + (o ? ' on' : '') + '" data-a="it-sw" data-v="' + k + '" data-n="' + t + '" role="switch" aria-checked="' + o + '" aria-label="' + name + NAME[t] + '"' + (may(t) ? '' : ' disabled') + '>' + (t === 'auto' && C.goods[k] && C.goods[k].cut ? '自動切片' : NAME[t]) + '<b>' + (o ? '開' : '關') + '</b></button>'; }
  function where(s, k) { // 放在哪些櫃子
    var o = {}; P.list(s).forEach(function (it) { if (P.sh(s, it.id).set.slice(0, P.cap(s, it.id)).indexOf(k) >= 0) { var n = C.fu[it.k].name; o[n] = (o[n] || 0) + 1; } }); return Object.keys(o).map(function (n) { return n + (o[n] > 1 ? '×' + o[n] : ''); }).join('、');
  }
  function row(s, k) {
    var i = info(k), d = C.dish[k], g = C.goods[k], lk = s.lv < i.lv, c = g ? P.count(s, k) : null, t = W.today(s, k), w = g ? where(s, k) : '', cook = d ? Object.keys(s.orders).filter(function (o) { return s.orders[o].dish === k && s.orders[o].st === 'cook'; }).length : 0, L = [], warn = '';
    if (lk) return '<article class="lock"><img src="' + i.pic + '" alt="" loading="lazy"><div><b>' + i.name + '</b><small>店鋪 ' + i.lv + ' 級解鎖</small></div></article>';
    if (d) L.push('make', 'menu'); else if (W.can('make', k)) L.push('make'); else if (C.slice(k)) L.push('menu'); ['disp', 'shelf', 'auto', 'fill', 'buy'].forEach(function (x) { if (W.can(x, k)) L.push(x); }); if (d && W.off(s, 'make', k) && !C.stock.servings(s, k)) warn = on(s, 'menu', k) || w ? '設定成不製作，客人點不到，貨架賣完也不會再做' : ''; if (!warn && g && F.biz && !C.biz.types(k).some(function (t) { return !C.biz.off(s, t); })) warn = C.biz.types(k).map(function (t) { return C.bizType[t].name; }).join('、') + '現在關著，客人不會買';
    return '<article><img src="' + i.pic + '" alt="" loading="lazy"><div><b>' + i.name + '</b><small>成本 ' + i.cost + '・' + (d && g ? '點餐售價 ' + d.price + '・貨架售價 ' + P.price(s, k) : '售價 ' + (g ? P.price(s, k) : i.price)) + '</small>' + (d || g.whole ? '<p>' + C.ui.use(C.rec(k).use) + '</p>' : g.cut ? '<p>1 顆' + C.goods[g.cut].name + '切 ' + F.cake.cut + ' 片</p>' : '') +
      '<small>' + (g ? '倉庫 ' + c.wh + '・貨架 ' + c.shelf + (c.box ? '・搬運中 ' + c.box : '') + (c.ship ? '・路上 ' + c.ship : '') + '・' : '') + (d || g.whole ? '製作中 ' + (cook + (c ? c.bake : 0)) + '・' : '') + '今天賣出 ' + (d && g ? '點餐 ' + t[0] + '、貨架 ' + t[1] : t[0] + t[1]) + '</small>' + C.stock.stat(s, k) + (g ? '<small>' + (w ? '放在 ' + w : '還沒有放進任何櫃子') + '</small>' : '') + (warn ? '<small class="no">' + warn + '</small>' : '') + '<div class="wks iws">' + L.map(function (x) { return sw(s, x, k, i.name); }).join('') + '</div>' + C.stock.chips(s, k) + '</div></article>';
  }
  function used(k) { return Object.keys(C.dish).concat(Object.keys(C.goods).filter(function (g) { return C.goods[g].whole || F.bday && C.goods[g].bday; })).filter(function (d) { return C.rec(d).use[k]; }); }
  function irow(s, k) { var i = C.ing[k], u = used(k); return '<article><img src="' + A.ing[k] + '" alt="" loading="lazy"><div><b>' + i.name + '</b><small>單價 ' + i.price + '・庫存 ' + E.have(s, k) + '</small><small>' + (u.length ? '用在 ' + u.slice(0, 5).map(function (d) { return C.rec(d).name; }).join('、') + (u.length > 5 ? ' 等 ' + u.length + ' 種' : '') : '還沒有料理用到') + '</small><div class="wks iws">' + sw(s, 'ing', k, i.name) + '</div></div></article>'; }
  function list(s) {
    var L = kind === 'ing' ? ings(s) : all(s), m = Math.max(1, Math.ceil(L.length / N)); page = Math.max(0, Math.min(m - 1, page)); if (!L.length) return '<p class="hint">找不到符合的商品。</p>';
    return '<div class="li itl">' + L.slice(page * N, page * N + N).map(function (k) { return kind === 'ing' ? irow(s, k) : row(s, k); }).join('') + '</div>' + (m > 1 ? '<div class="rw itp"><button class="b" data-a="it-page" data-v="-1"' + (page ? '' : ' disabled') + '>上一頁</button><span>' + (page + 1) + ' / ' + m + '</span><button class="b" data-a="it-page" data-v="1"' + (page < m - 1 ? '' : ' disabled') + '>下一頁</button></div>' : '');
  }
  function panel(s) {
    if (!ready()) return ['<p class="hint">雲端還沒更新，暫時不能使用。</p>']; var c = cats(), tab = function (v, t) { return '<button data-a="it-kind" data-v="' + v + '"' + (kind === v ? ' class="on"' : '') + '>' + t + '</button>'; };
    return ['<div class="tabs s2">' + tab('item', '料理和商品') + tab('ing', '原料') + '</div><div class="itf"><input id="itq" type="search" value="' + esc(q) + '" placeholder="搜尋名稱" aria-label="搜尋名稱">' + (kind === 'item' ? '<select id="itc" aria-label="分類">' + Object.keys(c).map(function (k) { return '<option value="' + k + '"' + (k === cat ? ' selected' : '') + '>' + (k[0] === 'd' ? '料理：' : k[0] === 'g' ? '貨架：' : '') + c[k] + '</option>'; }).join('') + '</select>' : '') + '</div><p class="hint">' + (kind === 'ing' ? '關掉自動進貨後，店長不會自己買這種原料，「補到 20／40」也會跳過。到「商店」仍然可以自己買。' : '每個開關只管自己那一項。關掉販售後，櫃子裡的商品會留著，客人不會拿；原料照樣可以買。') + (C.co.role() === 'host' ? '' : '合夥人只能改菜單和販售。') + '</p><div id="itl">' + list(s) + '</div>'];
  }
  function again() { var b = D.getElementById('itl'); if (b) b.innerHTML = list(S()); }
  function click(a, v, b) {
    if (a === 'it-kind') { kind = v; page = 0; q = ''; return C.ui.show('store', 'item'); } if (a === 'it-page') { page += +v; again(); b = D.getElementById('itl'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'start' }); return; } if (a === 'it-open') { kind = 'item'; cat = 'all'; page = 0; q = info(v).name; return C.ui.show('store', 'item'); }
    if (a !== 'it-sw') return; var t = b.dataset.n, s = S(), o = on(s, t, v), x = t === 'menu' ? C.app.act('menu', v) : C.app.act('sw', t, v, o ? 0 : 1); if (x) return C.ui.tip(x, 1); C.app.save(); again(); C.ui.tip((t === 'ing' ? C.ing[v].name : info(v).name) + NAME[t] + '：' + (o ? '關' : '開'));
  }
  D.addEventListener('input', function (e) { if (e.target.id === 'itq' && !e.isComposing) { q = e.target.value; page = 0; again(); } }); D.addEventListener('compositionend', function (e) { if (e.target.id === 'itq') { q = e.target.value; page = 0; again(); } }); D.addEventListener('change', function (e) { if (e.target.id === 'itc') { cat = e.target.value; page = 0; again(); } });
  C.items = { panel: panel, click: click, again: again, ready: ready };
})();
