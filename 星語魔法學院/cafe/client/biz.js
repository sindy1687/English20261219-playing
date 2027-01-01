/* 營業項目（規則 31）的畫面：店鋪擴建 → 營業項目。規則在 shared/shop.js 的 C.biz；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, B = C.biz, T = C.bizType;
  function ready() { return !!F.biz; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 只有店主能改
  function link(t) { return '<button class="b" data-a="bz-open">' + t + '</button>'; }
  function count(s, t) { var n = 0, a = 0; if (t === 'cafe') return '可以點的料理 ' + Object.keys(C.dish).filter(function (k) { return s.lv >= C.dish[k].lv; }).length + ' 道'; Object.keys(C.goods).forEach(function (k) { if (B.types(k).indexOf(t) < 0) return; a++; if (s.lv >= B.lvG(s, k)) n++; }); return '商品 ' + a + ' 種，現在能賣 ' + n + ' 種'; }
  function row(s, t) {
    var q = T[t], o = q.on && !B.off(s, t), h = s.bz && s.bz.hot === t, own = boss(); return '<article class="' + (o ? 'on' : '') + '"><img src="' + A.biz[t] + '" alt=""><div><b>' + q.name + '</b><small>' + q.tip + '</small>' + (q.on ? '<small>' + count(s, t) + '</small>' : '') + '</div>' + (!q.on ? '<i>準備中</i>' : (t === 'cafe' ? '' : '<button class="chip' + (h ? ' on' : '') + '" data-a="bz-hot" data-v="' + t + '" aria-pressed="' + h + '"' + (o && own ? '' : ' disabled') + '>' + (h ? '主打中' : '主打') + '</button>') + '<button class="sw' + (o ? ' on' : '') + '" data-a="bz-type" data-v="' + t + '" role="switch" aria-checked="' + o + '" aria-label="' + q.name + '"' + (own ? '' : ' disabled') + '><i></i></button>') + '</article>';
  }
  function kit(s) { // 不做餐飲的店：說明和基本貨架
    var K = F.biz.kit, n = Math.max(0, K.n - B.racks(s)), low = K.goods.some(function (k) { return s.lv < C.goods[k].lv; }) || K.shelf.some(function (k) { return s.lv < C.fu[k].lv; }); return '<div class="pay bzk"><b>現在不做餐飲</b><small>不需要烤爐、吧台、座位和洗手間，沒有人會來點餐，來買東西的客人變成 ' + F.biz.flow + ' 倍。菜單會留著。' + (F.rep ? '有補貨員或店長的時候，離開遊戲也會繼續賣貨架上設定的商品，淨利算 ' + Math.round(F.rep.off.rate * 100) + '%。' : '離開遊戲的時候，這種店還沒有收入。') + '</small>' + (low ? '<small>基本貨架（' + K.shelf.map(function (k) { return C.fu[k].name; }).join('、') + '）' + (n ? '還能提早買 ' + n + ' 座，分別在建造的「貨架」「蛋糕櫃」「冷藏櫃」' : '提早買的 ' + K.n + ' 座已經用完') + '；基本商品現在就能進貨：' + K.goods.map(function (k) { return C.goods[k].name; }).join('、') + '。</small>' : '') + (boss() && n && low ? '<button class="b go" data-a="bz-rack">去買貨架</button>' : '') + '</div>';
  }
  function panel(s) { return (B.food(s) ? '' : kit(s)) + '<p class="hint">可以同時開好幾種。關掉的店，客人不再買那一類；商品、庫存、貨架都會留著，打開就繼續賣。「主打」只能選一種，客人更常挑那一類，總客人數不變。' + (boss() ? '' : '只有店主可以改。') + '</p><div class="sts bzl">' + Object.keys(T).map(function (t) { return row(s, t); }).join('') + '</div>'; }
  function noFood(s) { return B.food(s) ? '' : '<div class="pay"><b>現在不做餐飲</b><small>這份菜單會留著，但是沒有客人會來點餐。到「營業項目」打開「咖啡館」就能恢復。</small>' + link('營業項目') + '</div>'; }
  function why(s, it, k) { // 因為營業項目而不賣的原因；沒有＝''
    if (!F.biz || B.sells(s, it, k)) return ''; var b = B.zone(s, it); return b && B.off(s, b) ? '這一區是「' + T[b].name + '」，現在關著，客人不會拿' : C.goods[k].name + '是「' + B.types(k).map(function (t) { return T[t].name; }).join('、') + '」的商品，現在關著，客人不會拿';
  }
  function zoneLine(s, it) { var b = B.zone(s, it); return b ? '<p class="hint">這座貨架在「' + T[b].name + '」的區域，這一類商品排在前面。</p>' : ''; }
  function click(a, v) {
    var e = '', s = C.app.S; if (a === 'bz-open') return C.ui.show('lv', 'biz'); if (!boss()) return C.ui.tip('只有店主可以改', 1);
    if (a === 'bz-rack') { C.ui.shut(); C.build.cat('shelf'); if (!C.build.on()) C.build.start(s); C.build.click('bk-find'); C.build.click('bk-f', 'un'); return; } // 只列出現在買得到的
    if (a === 'bz-type') e = C.app.act('biz', 'type', v, B.off(s, v) ? 1 : 0); else if (a === 'bz-hot') e = C.app.act('biz', 'hot', s.bz && s.bz.hot === v ? '' : v);
    if (e) C.ui.tip(e, 1); else { C.snd.play('put'); C.app.save(); } C.ui.show('lv', 'biz');
  }
  C.shops = { ready: ready, panel: panel, noFood: noFood, why: why, zoneLine: zoneLine, click: click };
})();
