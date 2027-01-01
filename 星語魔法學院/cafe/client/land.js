/* 店鋪擴建的視窗：鳥瞰土地、發展階段、經營總覽。只讀資料；買地走 C.app.act('land', 區塊, 看到的價格)，條件和扣款都由 shared/land.js（雲端會重算）決定。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, L = C.land, R = C.grid, sel = '', COL = { table: '#e0a04a', chair: '#e0a04a', oven: '#d8644a', bar: '#4a9ad0', stove: '#d8644a', register: '#4fae5a', shelf: '#b06ad8' };
  function n(x) { return C.ui.n(x); } function tall() { return !C.cloud.on() || C.rv >= 6; }
  function ready() { return !C.cloud.on() || C.rv >= 5; } // 雲端規則還沒更新時先藏起來
  function time(s) { return s >= 3600 ? Math.floor(s / 3600) + ' 小時' + (s % 3600 >= 60 ? ' ' + Math.round(s % 3600 / 60) + ' 分' : '') : s >= 60 ? Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + Math.round(s % 60) + ' 秒' : '') : Math.round(s) + ' 秒'; }
  /* 鳥瞰圖：和畫面同一個角度的菱形 */
  function map(S) {
    var P = L.plan(S), r0 = L.rect(S, P.ids[0]), W = P.w * 4, H = P.h * 4, X = function (x, y) { return ((x - r0[0]) - (y - r0[1]) + H) * 6; }, Y = function (x, y) { return ((x - r0[0]) + (y - r0[1])) * 3; }, dia = function (x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(function (q) { return X(q[0], q[1]) + ',' + Y(q[0], q[1]); }).join(' '); }, h = '', x, y, e = R.entry(S), B = L.box(S);
    P.ids.forEach(function (id) { var i = L.info(S, id), r = L.rect(S, id), t; if (i.st === 'own') return; var go = i.st === 'can' && !i.why, cx = X(r[0] + 2, r[1] + 2), cy = Y(r[0] + 2, r[1] + 2); t = i.st === 'work' ? '施' : i.st === 'far' ? '' : go ? '＋' : '🔒'; h += '<g class="lt ' + i.st + (go ? ' go' : '') + (sel === id ? ' on' : '') + '" data-a="la-pick" data-v="' + id + '"><polygon points="' + dia(r[0] + .15, r[1] + .15, 3.7, 3.7) + '"/>' + (t ? '<text x="' + cx + '" y="' + (cy + 4) + '">' + t + '</text>' : '') + '</g>'; });
    h += '<g class="fl">'; for (y = 0; y < B[1]; y++) for (x = 0; x < B[0]; x++) if (R.inside(S, x, y)) { var a = x; while (x + 1 < B[0] && R.inside(S, x + 1, y)) x++; h += '<polygon points="' + dia(a, y, x - a + 1, 1) + '"/>'; } h += '</g>';
    S.items.forEach(function (it) { var f = C.fu[it.k], s = C.fuSize(it.k, it.d); if (f.wall || f.flat || R.floor(it.x)) return; h += '<polygon points="' + dia(it.x + .1, it.y + .1, s[0] - .2, s[1] - .2) + '" fill="' + (COL[f.role] || '#8aa86a') + '"/>'; }); h += '<polygon points="' + dia(e[0] - .5, e[1], .6, 1) + '" fill="#ffe08a" stroke="#5d2f92"/>';
    return '<div class="lmap"><svg viewBox="0 0 ' + (W + H) * 6 + ' ' + (W + H) * 3 + '" role="img" aria-label="土地鳥瞰圖">' + h + '</svg><p><span><i style="background:#e7c48c"></i>已開放</span><span><i style="background:#b48ae0"></i>可以買</span><span><i style="background:#8d86a0"></i>未解鎖</span><span><i style="background:#f0b840"></i>施工中</span><span><i style="background:#e0a04a"></i>桌椅</span><span><i style="background:#d8644a"></i>廚房</span><span><i style="background:#4a9ad0"></i>飲品</span><span><i style="background:#b06ad8"></i>貨架</span><span><i style="background:#4fae5a"></i>收銀</span></p></div>';
  }
  function row(ok, t, v) { return '<li class="' + (ok ? 'ok' : 'no') + '"><i>' + (ok ? '✓' : '✗') + '</i><span>' + t + '</span><b>' + v + '</b></li>'; }
  function card(S) {
    var i = sel && L.info(S, sel), w = S.land && S.land.work, st; if (!i || i.st === 'own') { i = w ? L.info(S, w.id) : null; if (!i) return '<div class="lcard"><p class="hint">點地圖上「＋」或鎖頭的土地，看看價格和條件。可以往四個方向擴建，但要和現在的店面相連。</p></div>'; }
    if (i.st === 'work') return '<div class="lcard"><h3>' + i.name + '</h3><p>施工中，還要 <b>' + time(Math.ceil(i.left)) + '</b>。離開遊戲的時間也會算，施工的時候可以照常營業。</p><i class="bar"><u style="width:' + (1 - i.left / i.sec) * 100 + '%"></u></i></div>';
    if (i.st === 'far') return '<div class="lcard"><h3>' + i.name + '</h3><p class="no">' + i.why + '</p></div>'; if (!i.lv) return '<div class="lcard"><h3>' + i.name + '</h3><p class="hint">' + i.why + '</p></div>';
    F.stages.forEach(function (s) { if (i.lv >= s.lv) st = s; }); var o = F.stages.filter(function (s) { return s.lv <= i.lv && s.lv > 1; }).pop();
    return '<div class="lcard"><h3>' + i.name + '</h3><p>增加 <b>' + i.add + ' 格</b>（一樓面積 ' + L.ground(S) + ' → ' + i.area + ' 格）・施工 ' + time(i.sec) + '</p><ul>' + row(S.lv >= i.lv, '店鋪等級', 'Lv.' + S.lv + ' / ' + i.lv) + row(L.rev(S) >= i.rev, '累積營業額', n(L.rev(S)) + ' / ' + n(i.rev)) + row(L.fame(S) >= i.fame, '店鋪聲望', n(L.fame(S)) + ' / ' + n(i.fame)) + row(S.coin >= i.price, '擴建費用', C.ui.coin(i.price)) + '</ul>' + (o ? '<p class="hint">可以用來經營：' + o.dept + '（' + o.tip + '）</p>' : '') + '<button class="b go" data-a="la-buy" data-v="' + i.id + '"' + (i.why ? ' disabled' : '') + '>購買並開始施工 ' + C.ui.coin(i.price) + '</button>' + (i.why ? '<small class="no">' + i.why + '</small>' : '') + '</div>';
  }
  /* 樓層：由上往下排，像看一棟樓的側面 */
  function tower(S) {
    var w = L.get(S).work, h = '<article class="on"><em>1F</em><div><b>一樓</b><small>' + L.ground(S) + ' 格・有大門，用「土地」分頁擴建</small></div></article>';
    F.floors.list.forEach(function (d, k) {
      var i = L.upper(S, k + 1), z = i.now, t = '<b>' + i.name + (z ? ' ' + z[0] + '×' + z[1] : '') + '</b>', go = i.st === 'can' && !i.why;
      if (i.st === 'work') t += '<small>' + (z ? '加大到 ' : '正在蓋 ') + i.to[0] + '×' + i.to[1] + '，還要 ' + time(Math.ceil(i.left)) + '。施工的時候可以照常營業。</small><i class="bar"><u style="width:' + (1 - i.left / i.sec) * 100 + '%"></u></i>'; else if (i.st === 'full') t += '<small>已經是最大的樓層</small>';
      else t += '<small>' + (z ? '加大到 ' : '蓋一層 ') + i.to[0] + '×' + i.to[1] + '，增加 ' + i.add + ' 格・施工 ' + time(i.sec) + '</small><ul>' + row(S.lv >= i.lv, '店鋪等級', 'Lv.' + S.lv + ' / ' + i.lv) + row(L.rev(S) >= i.rev, '累積營業額', n(L.rev(S)) + ' / ' + n(i.rev)) + row(L.fame(S) >= i.fame, '店鋪聲望', n(L.fame(S)) + ' / ' + n(i.fame)) + row(L.ground(S) >= i.to[0] * i.to[1], '一樓面積', L.ground(S) + ' / ' + i.to[0] * i.to[1] + ' 格') + '</ul><button class="b go" data-a="la-up" data-v="' + i.f + '"' + (go ? '' : ' disabled') + '>' + (z ? '加大' : '蓋' + i.name) + ' ' + C.ui.coin(i.price) + '</button>' + (i.why ? '<small class="no">' + i.why + '</small>' : '');
      h = '<article class="' + (z ? 'on' : '') + '"><em>' + (k + 2) + 'F</em><div>' + t + '</div></article>' + h;
    });
    return '<div class="sts twr">' + h + '</div><p class="hint">樓上可以放桌椅、設備和貨架，客人和員工會自己走樓梯。蓋好之後，樓梯可以在「建造」裡移動，但不能收回。' + (w && !L.isFloor(w.id) ? '現在有土地正在施工，完工後才能蓋樓上。' : '') + '</p>';
  }
  function stages(S) {
    var now = L.stage(S), D = L.depts(S), a = L.area(S), next = [], v, u, h = '<div class="sts">' + F.stages.map(function (s, k) { var d = D[k], on = S.lv >= s.lv; return '<article class="' + (s === now ? 'now' : on ? 'on' : '') + '"><em>Lv.' + s.lv + '</em><div><b>' + s.name + '</b><small>建議面積 ' + s.size[0] + '×' + s.size[1] + '（' + s.size[0] * s.size[1] + ' 格）' + (s === now ? '・現在 ' + a + ' 格' : '') + '</small><small>' + d.name + '：' + d.tip + '</small></div><i class="' + (d.run ? 'run' : '') + '">' + (d.run ? '營業中' : !d.open ? '未解鎖' : s.fu.length ? '可以擺設備' : '已開放') + '</i></article>'; }).join('') + '</div>';
    for (v = S.lv + 1; v <= F.maxLv && next.length < 5; v++) { u = C.econ.unlocks(v); if (u.length) next.push([v, u]); } return h + (next.length ? '<h3>接下來會解鎖</h3><ul class="unl">' + next.map(function (x) { return '<li><b>Lv.' + x[0] + '</b><span>' + x[1].map(function (y) { return '<em>' + (y[0] === 'fu' ? '<img src="' + A.fu(y[1], 0) + '" alt="">' : '') + y[2] + '</em>'; }).join('') + '</span></li>'; }).join('') + '</ul>' : '');
  }
  function book(S) { // 經營總覽
    var g = L.get(S), s = S.day.s, last = S.hist[S.hist.length - 1], x = S.day.st === 'closed' && last ? last : s, r = function (t, v) { return '<li><span>' + t + '</span><b>' + v + '</b></li>'; }, D = L.depts(S).filter(function (d) { return d.run; }).map(function (d) { return d.name; });
    return '<ul class="sheet two">' + r('發展階段', L.stage(S).name) + r('店鋪等級', 'Lv.' + S.lv) + r('累積營業額', n(L.rev(S))) + r('店鋪聲望', n(L.fame(S))) + r('營業面積', L.area(S) + ' 格') + r('一樓面積', L.ground(S) + ' 格（上限 ' + L.max(S) + '）') + r('買下的土地', g.own.length + ' 塊') + (tall() ? r('樓層', L.floors(S).length + 1 + ' 層') : '') + r('施工', g.work ? L.name(S, g.work.id) + '・剩 ' + time(Math.ceil(Math.max(0, g.work.sec - g.work.t))) : '沒有') + r('營業中的部門', D.join('、')) + '</ul><h3>' + (x === s ? '今天' : '上一個營業日') + '</h3><ul class="sheet two">' + r('營業收入', n(x.inc)) + r('原料和商品成本', n(x.ing + x.waste)) + r('食材進貨', n(x.buy - (x.buyg || 0))) + r('商品進貨', n(x.buyg || 0)) + r('員工薪資', n(x.wage)) + r('顧客滿意度', x.satN ? Math.round(x.sat / x.satN) + '%' : '—') + '</ul><p class="hint">更詳細的每日、每週、每月數字在左邊的「報表」。</p>';
  }
  C.panels.lv = function (S, sub) {
    if (!/^(land|floor|stage|book|biz)$/.test(sub)) sub = 'land'; if (sub === 'biz' && !C.shops.ready()) sub = 'stage'; if (!ready() && sub === 'land' || !tall() && sub === 'floor') sub = 'stage'; var need = C.need(S.lv), T = [['land', '土地'], ['floor', '樓層'], ['stage', '發展階段'], ['biz', '營業項目'], ['book', '經營總覽']].filter(function (t) { return t[0] === 'biz' ? C.shops.ready() : t[0] === 'land' ? ready() : t[0] !== 'floor' || tall(); });
    return { t: '店鋪擴建', sub: sub, c: 'wide', h: '<div class="lvb"><b>Lv.' + S.lv + '</b><div><b class="sg">' + L.stage(S).name + '</b><i class="bar"><u style="width:' + (need ? S.exp / need * 100 : 100) + '%"></u></i><small>' + (need ? '再 ' + n(need - S.exp) + ' 經驗升到 ' + (S.lv + 1) + ' 級。招待客人就會得到經驗，滿了自動升級。' : '已經是最高等級') + '</small></div></div>' + C.ui.tabs(T, sub) + (sub === 'land' ? '<div class="lnd">' + map(S) + card(S) + '</div>' : sub === 'floor' ? tower(S) : sub === 'stage' ? stages(S) : sub === 'biz' ? C.shops.panel(S) : book(S)) };
  };
  function up(S, f) { // 蓋樓上或加大
    var i = L.upper(S, f), e, had = L.floors(S).length; if (!i || i.why || i.st !== 'can') return C.ui.show('lv', 'floor'); if (!confirm('確定花 ' + n(i.price) + ' 咖啡幣，' + (i.now ? '把' + i.name + '加大到 ' : '蓋一層 ') + i.to[0] + '×' + i.to[1] + '嗎？\n增加 ' + i.add + ' 格，施工 ' + time(i.sec) + '。')) return;
    e = C.app.act('floor', f, i.price); if (e) { C.ui.tip(e, 1); return C.ui.show('lv', 'floor'); } C.snd.play('land'); C.ui.shut(); if (!i.now) C.ui.floor(Math.min(had, f - 1)); C.ui.tip(i.now ? '開始施工！完工後樓上會變大' : '樓梯先放好了，施工完就能上樓'); C.app.save();
  }
  function click(a, v) {
    var S = C.app.S, i, e; if (a === 'la-up') return up(S, +v); if (a === 'la-pick') { sel = v; return C.ui.show('lv', 'land'); } if (a !== 'la-buy') return; i = L.info(S, v); if (!i || i.why || i.st !== 'can') return C.ui.show('lv', 'land');
    if (!confirm('確定花 ' + n(i.price) + ' 咖啡幣，買下「' + i.name + '」嗎？\n增加 ' + i.add + ' 格，施工 ' + time(i.sec) + '。')) return; e = C.app.act('land', v, i.price); if (e) { C.ui.tip(e, 1); return C.ui.show('lv', 'land'); } C.snd.play('land'); C.ui.shut(); C.ui.tip('開始施工！完工後就能擺家具'); C.app.save();
  }
  C.expand = { ready: ready, open: function (id) { sel = id; C.snd.play('tap'); C.ui.show('lv', 'land'); }, click: click };
})();
