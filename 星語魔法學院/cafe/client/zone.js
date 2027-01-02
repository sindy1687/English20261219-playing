/* 分區地板和倉庫紙箱：只有外觀。地板存在 S.zones＝[[花色, x, y, 寬, 長]…]，後鋪的蓋在上面；紙箱不存檔，依成品倉庫的存量畫出來。 */
(function () {
  'use strict';
  var C = window.CAFE, R = C.grid, k = '', a = null, b = null, sel = -1, sure = false, D = document, BOX = ['box-small', 'box-large', 'crate', 'box-pile', 'sacks'], MAX = 12;
  function S() { return C.app.S; }
  function top(S, x, y) { var L = S.zones || [], i, z; for (i = L.length - 1; i >= 0; i--) { z = L[i]; if (x >= z[1] && y >= z[2] && x < z[1] + z[3] && y < z[2] + z[4]) return i; } return -1; }
  function at(S, x, y) { var i = top(S, x, y); return i < 0 ? '' : S.zones[i][0]; }
  /* 倉庫地板上可以放紙箱的格子：空的、不是門口、不是有人要站著做事的位置；靠牆和角落優先 */
  function cells(S, fl) {
    var g = R.get(S), no = {}, o = [], e = R.entry(S), f = C.land.frame(S, fl), x, y; if (!f || !(S.zones || []).some(function (z) { return z[0] === 'depot'; })) return o; no[e[0] + ',' + e[1]] = 1; e = C.shop.depot(S); if (e) no[e[0] + ',' + e[1]] = 1;
    S.items.forEach(function (it) { var q = C.fu[it.k]; if (!q.role) return; R.spots(S, it).concat(q.role === 'register' ? R.staffSpots(S, it).slice(0, 1) : []).forEach(function (p) { no[p[0] + ',' + p[1]] = 1; }); });
    for (y = f[1]; y < f[1] + f[3]; y++) for (x = f[0]; x < f[0] + f[2]; x++) if (at(S, x, y) === 'depot' && R.free(S, x, y) && !g.at[y * S.W + x] && !no[x + ',' + y]) o.push([x, y, R.V.filter(function (v) { return !R.free(S, x + v[0], y + v[1]); }).length]);
    return o.sort(function (p, q) { return q[2] - p[2] || p[0] + p[1] - q[0] - q[1] || p[0] - q[0]; }).map(function (p) { return [p[0], p[1], BOX[(p[0] * 7 + p[1] * 3) % BOX.length]]; });
  }
  function count(S, n) { var t = C.shop.total(S); return t && n ? Math.max(1, Math.round(Math.min(1, t / C.shop.room(S)) * Math.min(MAX, Math.ceil(n / 2)))) : 0; } // 最多用掉一半的空格
  /* ---------- 建造模式 ---------- */
  function rect() { return a && [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1]; }
  function now() { return sel >= 0 && S().zones && S().zones[sel] ? S().zones[sel].slice(1) : rect(); }
  function list() { var n = (S().zones || []).length; if (!n) sure = false; return (n ? '<div class="zoc">' + (sure ? '<span>' + n + ' 塊都拿掉？</span><button class="go" data-a="zo-clear">確定清空</button><button data-a="zo-keep">取消</button>' : '<button data-a="zo-ask">全部清空<small>恢復原本的地板</small></button>') + '</div>' : '') + Object.keys(C.zones).map(function (q) { return '<button data-a="zo-pick" data-v="' + q + '" class="sk' + (q === k ? ' on' : '') + '"><span class="floor"><img src="' + C.assets.zone(q) + '" alt=""></span><b>' + C.zones[q].name + '</b><small>免費</small></button>'; }).join('') + '<p class="em">' + (k ? '點地板上的兩個角落，框出範圍' : '先選一種地板。點已經鋪好的可以移除') + '（已鋪 ' + n + '／' + C.cfg.zoneMax + ' 塊）</p>'; }
  function show() { var t = D.querySelector('#tools'), r = now(); C.view.area(r, sel >= 0); if (!r) { t.hidden = true; return; } t.hidden = false; C.ui.html(t, '<b>' + C.zones[sel >= 0 ? S().zones[sel][0] : k].name + '</b><small>' + r[2] + '×' + r[3] + (sel >= 0 ? '' : '，再點一格可以調整') + '</small><div><button data-a="zo-drop">取消</button><button class="go" data-a="' + (sel >= 0 ? 'zo-del">移除' : 'zo-put">鋪上') + '</button></div>'); place(); }
  function place() { // 工具列停在角落，不蓋住正在鋪的範圍
    var r = now(), t = D.querySelector('#tools'); if (!r || t.hidden) return; C.build.dock(t);
  }
  function tap(sx, sy) { var c = C.view.cell(sx, sy); if (!R.inside(S(), c[0], c[1])) return; C.snd.play('tap'); if (k) { if (a) b = c; else a = b = c; } else { sel = top(S(), c[0], c[1]); if (sel < 0) C.ui.tip('先在下面選一種地板'); } show(); }
  function clear() { var i = (S().zones || []).length, e = ''; while (i-- > 0 && !e) e = C.app.act('zonedel', i); return e; } // 從最後一塊拿起；家具、工作區域都不動
  function drop() { sure = false; k = ''; a = b = null; sel = -1; }
  function act(n, v) {
    var e, r; if (n === 'zo-ask') { drop(); sure = true; } else if (n === 'zo-keep') sure = false; else if (n === 'zo-clear') { drop(); e = clear(); C.app.save(); if (e) C.ui.tip(e, 1); else { C.snd.play('put'); C.ui.tip('已經恢復原本的地板'); } } else if (n === 'zo-pick') { e = k === v; drop(); if (!e) { k = v; C.ui.tip('點地板上的兩個角落，框出範圍'); } } else if (n === 'zo-drop') { a = b = null; sel = -1; } else if (n === 'zo-put') { r = rect(); if (!r || !k) return; e = C.app.act('zone', k, r[0], r[1], r[2], r[3]); if (e) return C.ui.tip(e, 1); a = b = null; C.snd.play('put'); C.app.save(); } else if (n === 'zo-del') { e = C.app.act('zonedel', sel); if (e) return C.ui.tip(e, 1); sel = -1; C.snd.play('put'); C.app.save(); }
    show(); C.build.draw();
  }
  C.zone = { clear: clear, at: at, top: top, cells: cells, count: count, list: list, tap: tap, act: act, drop: drop, place: place, show: show };
})();
