/* 各店報表（規則 32）的畫面：經營報表 →「各店」。數字由 shared/shop.js 的 C.rep 記錄和分攤，這裡只讀、不改存檔。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, T = C.bizType, span = 'now', see = '';
  function ready() { return !!F.rep; }
  function n(v) { return C.ui.n(v); }
  function li(t, v, c) { return '<li><span>' + t + '</span><b class="' + (c || '') + '">' + v + '</b></li>'; }
  function neg(v) { return v ? '－' + n(v) : '0'; }
  function pc(v) { return Math.round(v * 100) + '%'; }
  function lim(v) { return Math.max(0, Math.min(1, v)); }
  /* 每種店只看用得到的項目。回傳 [名稱, 0～1 分, 說明]；還沒有資料＝null */
  var ITEM = {
    food: function (a) { return ['料理品質', a.d ? a.f / a.d / 100 : null, a.d ? '平均 ' + Math.round(a.f / a.d) + ' 分' : '']; },
    speed: function (a) { return ['上菜速度', a.d ? a.v / a.d / 100 : null, a.d ? '平均 ' + Math.round(a.v / a.d) + ' 分' : '']; },
    seat: function (a, w, x) { return ['座位', a.g + x.seat ? a.g / (a.g + x.seat) : null, x.seat ? x.seat + ' 位等不到座位' : '沒有人等不到座位']; },
    kind: function (a, w) { var k = Object.keys(w.kind).length; return ['商品種類', lim(k / 8), '架上有 ' + k + ' 種']; },
    miss: function (a) { return ['不缺貨', a.n + a.m ? a.n / (a.n + a.m) : null, '缺貨 ' + a.m + ' 次']; },
    pay: function (a) { var q = a.g ? a.q / a.g : 0; return ['結帳速度', a.g ? lim(1 - (q - 15) / 45) : null, a.g ? '平均 ' + Math.round(q) + ' 秒' : '']; },
    full: function (a, w) { return ['庫存充足', w.cap ? w.on / w.cap : null, '架上 ' + w.on + '／' + w.cap + ' 件']; },
    price: function (a) { var r = a.n ? a.r / a.n : 0; return ['價格', a.n ? lim(1 - (r - 100) / 60) : null, a.n ? '建議售價的 ' + Math.round(r) + '%' : '']; }
  };
  var USE = { cafe: ['food', 'speed', 'seat'], store: ['kind', 'miss', 'pay'], grocery: ['full', 'price', 'miss'], paper: ['kind', 'full'] };
  function marks(t, a, w, x) { return '<ul class="rvb rpm">' + (USE[t] || ['kind', 'miss', 'price']).map(function (k) { var v = ITEM[k](a, w, x), o = v[1]; return '<li><span>' + v[0] + '</span><i><u class="' + (o === null ? '' : o >= 0.7 ? 'yes' : o < 0.4 ? 'no' : '') + '" style="width:' + (o === null ? 0 : Math.round(lim(o) * 100)) + '%"></u></i><b>' + (o === null ? '—' : pc(lim(o))) + '</b><small>' + (o === null ? '還沒有資料' : v[2]) + '</small></li>'; }).join('') + '</ul>'; }
  function top(o) { var K = Object.keys(o || {}).sort(function (a, b) { return o[b][1] - o[a][1] || o[b][0] - o[a][0] || (a < b ? -1 : 1); }).slice(0, F.rep.top); return K.length ? '<ol class="rpt">' + K.map(function (k) { var g = C.goods[k] || C.dish[k]; return g ? '<li><img src="' + (C.dish[k] ? A.dish[k] : A.goods(k)) + '" alt=""><span>' + g.name + '</span><small>' + n(o[k][0]) + ' 件</small><b>' + n(o[k][1]) + '</b></li>' : ''; }).join('') + '</ol>' : '<p class="hint">這段時間沒有排行資料。</p>'; }
  function card(t, a, w, q, x) {
    var on = see === t, h = '<article class="rps' + (on ? ' on' : '') + '"><button data-a="rp-see" data-v="' + t + '" aria-expanded="' + on + '"><img src="' + A.biz[t] + '" alt=""><span><b>' + T[t].name + '</b><small>收入 ' + n(a.i) + '・' + n(a.n) + ' 件・客人 ' + n(a.g) + ' 位</small></span><span class="rpn"><small>淨利</small><b class="' + (a.net < 0 ? 'no' : 'yes') + '">' + n(a.net) + '</b></span><i aria-hidden="true">' + (on ? '▾' : '▸') + '</i></button>'; if (!on) return h + '</article>';
    return h + '<div><ul class="sheet two">' + li('營業收入', '＋' + n(a.i)) + li(t === 'cafe' ? '食材成本' : '商品成本', neg(a.c)) + li('分攤的薪水', neg(a.p)) + li(t === 'cafe' ? '做失敗的餐點' : '過期丟掉', neg(a.w)) + li('滿意度', a.g ? Math.round(a.s / a.g) + '%' : '—') + (t === 'cafe' ? '' : li('缺貨次數', n(a.m), a.m ? 'no' : '') + li('上架率', w.cap ? pc(w.on / w.cap) : '—')) + li('每格收入' + (x.days > 1 ? '（每天）' : ''), w.area ? n(Math.round(a.i / x.days / w.area)) : '—') + li('使用面積', w.area ? n(Math.round(w.area * 10) / 10) + ' 格' : '—') + '</ul><h3>評價項目</h3>' + marks(t, a, w, x) + '<h3>商品排行</h3>' + top(q) + '</div></article>';
  }
  function panel(s) {
    if (!ready()) return '<p class="hint">雲端還沒更新，暫時不能使用。</p>'; var live = s.day.st !== 'closed', H = s.hist, L = span === 'now' ? [live ? s.day.s : H[H.length - 1]] : H.slice(live ? -6 : -7).concat(live ? [s.day.s] : []), o = C.rep.sum(L), W = C.rep.now(s), none = { cap: 0, on: 0, kind: {}, area: 0 }, K = Object.keys(o.t).filter(function (t) { return T[t]; }).sort(function (a, b) { return o.t[b].i - o.t[a].i; }), x = { days: o.days || 1, seat: L.reduce(function (a, h) { return a + (h && h.bz && h.rv && h.rv.l.s || 0); }, 0) }, rest = C.biz.open(s).filter(function (t) { return !o.t[t]; }), h;
    h = '<div class="tabs s2"><button data-a="rp-span" data-v="now"' + (span === 'now' ? ' class="on"' : '') + '>' + (live ? '今天' : '最近一天') + '</button><button data-a="rp-span" data-v="week"' + (span === 'week' ? ' class="on"' : '') + '>最近 7 個營業日</button></div>'; if (!K.length) return h + '<p class="hint">還沒有各店的紀錄。這裡從更新以後開始統計，營業以後就會出現。</p>';
    var net = K.reduce(function (a, t) { return a + o.t[t].net; }, 0) - o.left; h += '<ul class="sheet two">' + li('全店收入', n(o.inc)) + li('各店淨利合計', n(net), net < 0 ? 'no' : 'yes') + li('員工薪水', neg(o.wage)) + li('統計天數', o.days + ' 天') + '</ul>' + (live ? '<p class="hint">今天的薪水在打烊時才會扣。</p>' : '') + (o.left ? '<p class="hint">有 ' + n(o.left) + ' 薪水沒有分攤，因為那天各店都沒有收入。</p>' : '');
    return h + K.map(function (t) { return card(t, o.t[t], W[t] || none, o.top[t], x); }).join('') + (rest.length ? '<p class="hint">還沒有紀錄的店：' + rest.map(function (t) { return T[t].name; }).join('、') + '</p>' : '') + '<p class="hint">每件商品只算一家店，薪水按各店收入的比例分攤。買家具、擴建和洗手間用品只算在全店，這裡沒有扣。評價項目只給你參考，不會另外加減滿意度。離線收益不在這裡，在「每日」。</p>';
  }
  function click(a, v) { if (a === 'rp-span') span = v === 'week' ? 'week' : 'now'; else if (a === 'rp-see') see = see === v ? '' : v; C.ui.show('report', 'shops'); }
  C.shopRep = { ready: ready, panel: panel, click: click };
})();
