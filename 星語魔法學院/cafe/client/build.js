/* 建造模式：購買、擺放、移動、旋轉、回收、販售。開著的時候不會有新客人；店裡還有客人時不能改配置。 */
(function () {
  'use strict';
  var C = window.CAFE, E = C.econ, R = C.grid, A = C.assets, on = false, S = null, cat = 'seat', g = null, err = '', D = document; // g：正在擺放的家具 {k,x,y,d,id?}
  function $(s) { return D.querySelector(s); }
  function busy() { return S.guests.length > 0; }
  function lim() { return C.co.on() && C.co.role() !== 'host'; } // 合夥人：只能擺放背包裡的家具、移動、收回
  function start(state) { S = state; on = true; if (lim() && cat === 'skin') cat = 'seat'; g = null; C.app.act('hold', 1); D.body.classList.add('building'); C.ui.shut(); $('#build').hidden = false; draw(); C.view.overlay(true, bad()); }
  function stop() { if (!on) return; drop(); on = false; C.app.act('hold', 0); D.body.classList.remove('building'); $('#build').hidden = true; $('#tools').hidden = true; C.view.overlay(false); var c = R.check(S); if (!c.ok) C.ui.tip((S.day.st === 'open' ? '先暫停接客：' : '還不能營業：') + c.err[0].t, 1); else if (c.warn.length) C.ui.tip(c.warn[0].t); C.app.save(); }
  function bad() { return R.check(S).err.reduce(function (a, e) { return a.concat(e.ids); }, []); }
  function draw() {
    if (!on) return; var K = Object.keys(C.fu).filter(function (k) { return C.fu[k].cat === cat; }), c = R.check(S), h = '<header>' + Object.keys(C.fuCat).filter(function (k) { return k === 'skin' ? !lim() : Object.keys(C.fu).some(function (q) { return C.fu[q].cat === k; }); }).map(function (k) { return '<button data-a="bcat" data-v="' + k + '"' + (k === cat ? ' class="on"' : '') + '>' + C.fuCat[k] + '</button>'; }).join('') + (lim() ? '' : '<button data-a="panel" data-v="lv">擴建</button>') + '<button class="fo" data-a="fold" data-v="build" aria-label="收合家具清單"></button><span>' + (busy() ? '店裡還有 ' + S.guests.length + ' 位客人，離開後才能改配置' : c.ok ? '✓ 可以營業' : '⚠ ' + c.err[0].t) + '</span>' + (busy() && !lim() ? '<button class="out" data-a="clear">請客人離開</button>' : '') + '<button class="fin" data-a="bend">完成</button></header><div class="ls">';
    if (cat === 'skin') h += Object.keys(C.skin).map(function (k) { var s = C.skin[k], own = S.own.indexOf(k) >= 0, u = S.skin[s.part] === k; return '<button data-a="skin" data-v="' + k + '" class="sk' + (u ? ' on' : '') + (S.lv < s.lv && !own ? ' lock' : '') + '"><span class="' + s.part + '"><img src="' + A.skin(k) + '" alt=""></span><b>' + s.name + '</b><small>' + (u ? '使用中' : own ? '已擁有' : S.lv < s.lv ? s.lv + ' 級解鎖' : C.ui.coin(s.price)) + '</small></button>'; }).join('');
    else h += (lim() ? K.filter(function (k) { return S.bag.fu[k]; }) : K).map(function (k) { var f = C.fu[k], n = S.bag.fu[k] || 0, l = S.lv < f.lv && !n; return '<button data-a="pick" data-v="' + k + '" class="' + (g && !g.id && g.k === k ? 'on' : '') + (l ? ' lock' : '') + '"><img' + (C.fu[k].wall ? ' class="wi"' : '') + ' src="' + A.fu(k, 0) + '" alt=""><b>' + f.name + '</b><small>' + (n ? '背包 ' + n + ' 件' : l ? f.lv + ' 級解鎖' : C.ui.coin(f.price)) + '</small><em>裝飾 ' + f.deco + '</em></button>'; }).join('');
    C.ui.html('#build', h + (lim() && !K.some(function (k) { return S.bag.fu[k]; }) ? '<p class="em">背包裡沒有這一類家具。可以點店裡的家具來移動；要買新的請店主。</p>' : '') + '</div>');
  }
  function tools() {
    var t = $('#tools'); if (!g) { t.hidden = true; return; } var f = C.fu[g.k], fr = !g.id && !S.bag.fu[g.k]; t.hidden = false; C.ui.html(t, '<b>' + f.name + '</b>' + (err ? '<small class="no">' + err + '</small>' : '<small>' + (f.use === 'front' ? '黃色格子要留空' : f.role === 'chair' ? '黃色格子要是桌子' : '點格子可以移動') + '</small>') + '<div>' + (f.dirs > 1 && !f.wall ? '<button data-a="turn">旋轉</button>' : '') + (g.id ? '<button data-a="store">收回</button>' + (lim() ? '' : '<button data-a="sell">賣出 ' + C.ui.coin(Math.floor(f.price * C.cfg.sell)) + '</button>') : '') + '<button data-a="drop">取消</button><button class="go" data-a="put"' + (err ? ' disabled' : '') + '>' + (g.id ? '確定' : fr ? '購買並擺放 ' + C.ui.coin(f.price) : '擺放') + '</button></div>'); place();
  }
  function place() { if (!g || $('#tools').hidden) return; var s = C.fuSize(g.k, g.d), p = C.view.screen(g.x + (s[0] - 1) / 2, g.y + (s[1] - 1) / 2, C.view.ghostH() - 6), t = $('#tools'), w = t.offsetWidth, h = t.offsetHeight, b = $('#build').getBoundingClientRect().top; if (innerHeight < 480 && innerWidth > innerHeight) { t.style.left = '10px'; t.style.top = '66px'; return; } t.style.left = Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2)) + 'px'; t.style.top = Math.max(64, Math.min(b - h - 8, p.y - h - 6)) + 'px'; }
  function show() { var q = g && { id: g.id || '', k: g.k, x: g.x, y: g.y, d: g.d }; err = g ? R.canPlace(S, q, g.id) || R.blocks(S, q) : ''; if (g && !err && !g.id && !S.bag.fu[g.k] && S.coin < C.fu[g.k].price) err = '咖啡幣不夠'; C.view.ghost(g && { k: g.k, x: g.x, y: g.y, d: g.d, ok: !err }); C.view.select(g && g.id || ''); tools(); }
  function pick(k) { var f = C.fu[k]; if (busy()) return C.ui.tip('客人離開後才能改配置', 1); if (S.lv < f.lv && !S.bag.fu[k]) return C.ui.tip(f.lv + ' 級解鎖', 1); g = free(k); if (!g) { g = { k: k, x: Math.floor(S.W / 2), y: Math.floor(S.H / 2), d: 0 }; if (f.wall) g.y = 0; } show(); draw(); }
  function free(k) { // 先幫玩家找一個放得下、不會擋路、離中央最近的位置
    var f = C.fu[k], L = [], x, y, d; for (d = 0; d < (f.wall ? 2 : 1); d++) for (y = 0; y < S.H; y++) for (x = 0; x < S.W; x++) if (f.wall ? R.wall(S, x, y, d) : R.free(S, x, y)) L.push([f.wall ? x + y : Math.abs(x - S.W / 2) + Math.abs(y - S.H / 2), { id: '', k: k, x: x, y: y, d: d }]); L.sort(function (a, b) { return a[0] - b[0]; }); L = L.filter(function (q) { return !R.canPlace(S, q[1]); }); x = L.slice(0, 40).filter(function (q) { return !R.blocks(S, q[1]); })[0] || L[0]; if (!x) return null; delete x[1].id; return x[1];
  }
  function tap(sx, sy) { // 沒有拿家具：點家具＝選取；拿著家具：點格子＝移動過去
    if (!g) { var it = C.view.itemAt(sx, sy); if (!it) return; if (busy()) return C.ui.tip('客人離開後才能改配置', 1); g = { id: it.id, k: it.k, x: it.x, y: it.y, d: it.d }; C.snd.play('tap'); show(); draw(); return; }
    move(sx, sy);
  }
  function move(sx, sy) { if (!g) return; var f = C.fu[g.k], c; if (f.wall) { c = C.view.wallCell(sx, sy); g.x = c.x; g.y = c.y; g.d = c.d; } else { c = C.view.cell(sx, sy); var s = C.fuSize(g.k, g.d); g.x = c[0] - Math.floor((s[0] - 1) / 2); g.y = c[1] - Math.floor((s[1] - 1) / 2); } show(); }
  function turn() { if (!g || C.fu[g.k].wall) return; g.d = (g.d + 1) % C.fu[g.k].dirs; show(); }
  function drop() { g = null; err = ''; C.view.ghost(null); C.view.select(''); $('#tools').hidden = true; if (on) draw(); }
  function put() { if (!g) return; var k = g.k, was = g, e = g.id ? C.app.act('move', g.id, g.x, g.y, g.d) : C.app.act('place', k, g.x, g.y, g.d); if (e) { err = e; tools(); return C.ui.tip(e, 1); } C.snd.play('put'); drop(); done(); if (C.fu[k].shelf && !was.id) C.ui.tip('擺好了！按「完成」後點貨架，設定要賣的商品'); if (!lim() && !was.id && (S.bag.fu[k] || S.coin >= C.fu[k].price) && /chair|rug|plant/.test(k)) { pick(k); if (g && C.fu[k].dirs > 1) { g.d = was.d; show(); } } } // 椅子、盆栽、地毯常常連續擺
  function act(k) { var e = C.app.act(k === 'store' ? 'store' : 'sell', g.id); if (e) return C.ui.tip(e, 1); C.snd.play('put'); drop(); done(); }
  function done() { draw(); C.view.overlay(true, bad()); C.app.save(); }
  function skin(k) { if (busy()) return C.ui.tip('客人離開後才能改配置', 1); var e = C.app.act('skin', k); if (e) return C.ui.tip(e, 1); C.snd.play('put'); done(); }
  function shifted(o) { if (g) { g.x += o.dx; g.y += o.dy; show(); } redraw(); } // 往後方擴建完工：手上的家具跟著移
  function cat_(v) { cat = v; D.body.classList.remove('fold-build'); drop(); }
  function redraw() { if (on) { draw(); C.view.overlay(true, bad()); } }
  C.build = { shifted: shifted, use: function (s) { S = s; if (on) { if (!lim()) { g = null; drop(); } else if (g) show(); redraw(); } }, redraw: redraw, on: function () { return on; }, holding: function () { return !!g; }, start: start, stop: stop, draw: draw, tap: tap, move: move, turn: turn, drop: drop, put: put, act: act, skin: skin, cat: cat_, pick: pick, grab: function (id) { var it = E.item(S, id); if (!it) return; if (busy()) return C.ui.tip('客人離開後才能移動貨架', 1); cat = C.fu[it.k].cat; g = { id: it.id, k: it.k, x: it.x, y: it.y, d: it.d }; show(); draw(); }, place: place, state: function () { return g; } };
})();
