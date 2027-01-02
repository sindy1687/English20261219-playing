/* 供應商頁面（商店 → 供應商、自動進貨）：原料、清潔用品、餐具、可以直接賣的商品放在同一頁買。
 * 這裡只讀資料；付款一律走原本的動作（buy、stock、hy buy、ware），自動進貨的設定走 pur（規則 29），金額由規則和雲端核對。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, E = C.econ, P = C.shop, D = document, cat = 'all', gt = 'snack', gc = {}, sc = {}, wc = {}, show = { ing: 0, goods: 0 };
  var CAT = {
    bake: ['烘焙原料', 'flour sugar brown bread star choc vanil'], drink: ['飲料原料', 'tea coffee cocoa pearl matcha'], milk: ['乳製品和蛋', 'milk butter cream cheese egg'], fruit: ['水果', 'lemon berry orange straw blue mango peach grape kiwi cherry pine apple melon'],
    veg: ['蔬菜', 'veg mush potato onion corn broc garlic tomato lettuce carrot pumpkin'], meat: ['肉品', 'meat'], fish: ['海鮮', 'fish'], dry: ['乾燥食材', 'rice nut almond hazel bean peanut'], spice: ['調味料', 'salt herb basil cinna honey maple moon violet rose cham']
  }, SUP = { tp: '衛生紙', soap: '洗手乳', det: '清潔劑', bag: '垃圾袋', aroma: '芳香劑' };
  Object.keys(CAT).forEach(function (k) { CAT[k][1] = CAT[k][1].split(' '); });
  function coin(x) { return C.ui.coin(x); } function S() { var v = C.app.vis(); return v ? v.S : C.app.S; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host'); }
  function sum(o) { return Object.keys(o).reduce(function (s, k) { return s + o[k]; }, 0); }
  function known(s) { var o = {}; Object.keys(C.dish).concat(Object.keys(C.goods).filter(function (k) { return C.goods[k].whole; })).forEach(function (k) { if (s.lv >= C.rec(k).lv) Object.keys(C.rec(k).use).forEach(function (i) { o[i] = 1; }); }); Object.keys(s.bag.ing).forEach(function (i) { o[i] = 1; }); return o; } // 學會的料理用得到的原料
  function cats(s) { var o = [['all', '全部原料']]; Object.keys(CAT).forEach(function (k) { o.push([k, CAT[k][0]]); }); if (boss() && C.cfg.wc.sup && s.sp) o.push(['clean', '清潔用品']); if (boss() && F.ware && s.dw) o.push(['ware', '餐具']); if (C.store.ready()) o.push(['goods', '可直接販售的商品']); return o; }
  function step(t, k, v, by, name) { return '<div class="nm"><button data-a="sp-add" data-v="' + k + '" data-t="' + t + '" data-n="-' + by + '" aria-label="' + name + '減 ' + by + '"' + (v ? '' : ' disabled') + '>－</button><b>' + v + '</b><button data-a="sp-add" data-v="' + k + '" data-t="' + t + '" data-n="' + by + '" aria-label="' + name + '加 ' + by + '">＋</button></div>'; }
  function card(img, name, small, ctl, c) { return '<article' + (c ? ' class="' + c + '"' : '') + '><img src="' + img + '" alt="" loading="lazy"><b>' + name + '</b><small>' + small + '</small>' + ctl + '</article>'; }
  function ings(s) {
    var o = known(s), need = E.wants(s, 1e6), cart = C.ui.cart(), all = cat === 'all' ? Object.keys(C.ing) : CAT[cat][1].filter(function (k) { return C.ing[k]; }), L = all.filter(function (k) { return o[k]; }), more = all.length - L.length; L.sort(function (a, b) { return (need[b] ? 1 : 0) - (need[a] ? 1 : 0); });
    return '<div class="gr ing">' + L.map(function (q) { var i = C.ing[q], hv = E.have(s, q); return card(A.ing[q], i.name, '<span' + (need[q] && hv < 5 ? ' class="no"' : '') + '>庫存 ' + hv + '・單價 ' + i.price + '</span>' + (need[q] ? '' : '<br>' + (C.sw.off(s, 'ing', q) ? '已關掉自動進貨' : '現在沒有料理用到')), step('ing', q, cart[q] || 0, 10, i.name)); }).join('') + '</div>' + (more ? '<p class="hint" style="margin-top:12px">還有 ' + more + ' 種，學會新料理後就會上架。</p>' : '');
  }
  function clean(s) { var Q = F.wc.sup; return '<p class="hint">一次買一包，直接放進清潔用品庫存。</p><div class="gr ing">' + Object.keys(Q.buy).map(function (k) { var b = Q.buy[k]; return card(A.sup[k], SUP[k], '庫存 ' + s.sp[k] + ' / ' + Q.max + '<br>一包 ' + b[0] + ' 份・' + b[1], step('sup', k, sc[k] || 0, 1, SUP[k])); }).join('') + '</div>'; }
  function wares(s) { var L = F.ware.list; return '<p class="hint">餐具櫃放了 ' + C.ware.sum(s.dw.n) + ' / ' + C.ware.cap(s) + ' 件。餐具買了不能賣掉。</p><div class="gr ing">' + Object.keys(L).map(function (k) { var c = C.ware.count(s, k); return card(A.ware[k], L[k][0], '乾淨 ' + c.clean + ' / 全部 ' + c.all + '<br>單價 ' + L[k][1], step('ware', k, wc[k] || 0, 1, L[k][0])); }).join('') + '</div>'; }
  function goods(s) {
    var T = Object.keys(C.goodsType).filter(function (t) { return Object.keys(C.goods).some(function (k) { return !C.goods[k].dish && C.goods[k].type === t; }); }), L = Object.keys(C.goods).filter(function (k) { return !C.goods[k].dish && C.goods[k].type === gt; }).sort(function (a, b) { return (s.lv < C.biz.lvG(s, a)) - (s.lv < C.biz.lvG(s, b)) || C.goods[a].lv - C.goods[b].lv; });
    return '<div class="tabs s2 kd spr">' + T.map(function (t) { return '<button data-a="sp-type" data-v="' + t + '"' + (t === gt ? ' class="on"' : '') + '>' + C.goodsType[t] + '</button>'; }).join('') + '</div><p class="hint">立刻到貨，先放進成品倉庫（還能放 ' + Math.max(0, P.left(s)) + ' 件），再補到貨架上。' + (boss() ? '比較便宜但要等送貨的批發商，在「貨架 → 進貨目錄」。' : '') + '</p><div class="gr ing">' + L.map(function (k) { var g = C.goods[k], lk = s.lv < C.biz.lvG(s, k), a = P.count(s, k); return card(A.goods(k), g.name, lk ? 'Lv.' + g.lv + ' 解鎖' : '進價 ' + g.cost + '・售價 ' + P.price(s, k) + '<br>倉庫 ' + a.wh + '・貨架 ' + a.shelf + (a.ship ? '・路上 ' + a.ship : ''), lk ? '' : step('goods', k, gc[k] || 0, 5, g.name), lk ? 'lock' : ''); }).join('') + '</div>';
  }
  function bill(s) { // 購物車合計；bad＝現在不能買的原因
    var c = C.ui.cart(), i = 0, g = P.bill(gc), x = 0, w = 0, bad = ''; Object.keys(c).forEach(function (k) { i += c[k] * C.ing[k].price; }); Object.keys(sc).forEach(function (k) { x += sc[k] * F.wc.sup.buy[k][1]; }); Object.keys(wc).forEach(function (k) { w += wc[k] * F.ware.list[k][1]; });
    var t = i + g + x + w, n = sum(gc); if (t > s.coin) bad = '咖啡幣不夠'; else if (i && !E.fits(s, c)) bad = '背包放不下'; else if (n && n > P.left(s)) bad = '成品倉庫放不下'; else if (w && C.ware.sum(s.dw.n) + sum(wc) > C.ware.cap(s)) bad = '餐具櫃放不下'; else if (Object.keys(sc).some(function (k) { return s.sp[k] + sc[k] * F.wc.sup.buy[k][0] > F.wc.sup.max; })) bad = '清潔用品放不下'; else if (!boss() && t > C.coop.left(s)) bad = '超過合夥人額度'; return { t: t, bad: bad };
  }
  function tabs(s, sub) { return boss() ? C.ui.tabs([['ing', '供應商']].concat(F.pur ? [['auto', '自動進貨']] : [], [['fu', '家具']]), sub) : ''; }
  function panel(s) {
    var L = cats(s), b, h, isIng; if (!L.some(function (x) { return x[0] === cat; })) cat = 'all'; isIng = cat === 'all' || !!CAT[cat]; b = bill(s);
    h = boss() ? tabs(s, 'ing') : '<p class="hint">店裡有 ' + coin(s.coin) + '，合夥人這個營業日還能用 ' + coin(C.coop.left(s)) + '。</p>'; if (!C.co.on() && E.needAid(s)) h += '<div class="pay"><b>學院補助</b><small>錢和食材都用完了，可以領 ' + F.aid.coin + ' 咖啡幣重新開始。每個營業日一次。</small><button class="b go" data-a="aid">領取</button></div>';
    h += '<div class="tabs s2 kd spr">' + L.map(function (x) { return '<button data-a="sp-cat" data-v="' + x[0] + '"' + (x[0] === cat ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' + (isIng ? ings(s) : cat === 'clean' ? clean(s) : cat === 'ware' ? wares(s) : goods(s));
    return { t: boss() ? '商店' : '用店裡的咖啡幣進貨', c: 'wide', sub: 'ing', h: h, f: (isIng ? '<button class="b" data-a="fill" data-n="20">補到 20</button><button class="b" data-a="fill" data-n="40">補到 40</button>' : '') + (b.t ? '<button class="b" data-a="sp-clear">清空</button>' : '') + '<span class="sum' + (b.bad ? ' no' : '') + '">' + (b.bad || '合計') + ' ' + coin(b.t) + '</span><button class="b go" data-a="sp-buy"' + (!b.t || b.bad ? ' disabled' : '') + '>購買</button>' };
  }
  function buy() { // 依序付款；哪一種沒成功就留在購物車，說明原因
    var c = Object.assign({}, C.ui.cart()), e = [], ok = 0, go = function (x, f) { if (x) { if (e.indexOf(x) < 0) e.push(x); } else { ok++; f(); } };
    if (Object.keys(c).length) go(C.app.act('buy', c), function () { C.ui.clearCart(); }); if (sum(gc)) go(C.app.act('stock', Object.assign({}, gc)), function () { gc = {}; });
    Object.keys(sc).forEach(function (k) { go(C.app.act('hy', 'buy', k, sc[k]), function () { delete sc[k]; }); }); Object.keys(wc).forEach(function (k) { go(C.app.act('ware', k, wc[k]), function () { delete wc[k]; }); });
    if (ok) { C.app.save(); if (!C.app.vis()) C.snd.play('pay'); } C.ui.tip(e.length ? e.join('、') : C.app.vis() ? '已經送出進貨' : '買好了，都放進倉庫和背包了', !!e.length); C.ui.show('shop');
  }

  /* ---------- 自動進貨 ---------- */
  function money(t, v, zero) { return '<select class="spm" data-sp="' + t + '" aria-label="' + (t === 'bud' ? '每個營業日的預算' : '另外保留') + '">' + F.pur.step.map(function (x) { return '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + (x ? C.ui.n(x) : zero) + '</option>'; }).join('') + '</select>'; }
  function row(s, t, k) {
    var g = t === 'ing' ? C.ing[k] : C.goods[k], n = t === 'ing' ? s.auto.keep : s.auto.gk || F.auto.goods, l = C.pur.line(s, t, k, n), o = C.pur.own(s, t, k), off = C.sw.off(s, t === 'ing' ? 'ing' : 'buy', k), a = t === 'ing' ? 0 : P.count(s, k), m = F.pur[t], box = function (i, name) { return '<input type="number" inputmode="numeric" min="1" max="' + m + '" value="' + l[i] + '" data-sl="' + t + '" data-k="' + k + '" data-i="' + i + '" aria-label="' + g.name + name + '">'; };
    return '<article><img src="' + (t === 'ing' ? A.ing[k] : A.goods(k)) + '" alt="" loading="lazy"><div><b>' + g.name + '</b><small>' + (t === 'ing' ? '庫存 ' + E.have(s, k) + '・單價 ' + g.price : '倉庫 ' + a.wh + (a.ship ? '・路上 ' + a.ship : '') + '・進價 ' + g.cost) + (off ? '<span class="no">・已關掉自動進貨</span>' : '') + '</small><p class="spl"><label>少於 ' + box(0, '少於幾份才買') + '</label><label>補到 ' + box(1, '補到幾份') + '</label>' + (o ? '<button class="b" data-a="sp-def" data-v="' + k + '" data-t="' + t + '">照統一數量</button>' : '<small>照統一數量</small>') + '</p></div></article>';
  }
  function list(s, t) { // 預設只列用得到的和改過的
    var o = {}, all; if (t === 'ing') { Object.keys(E.wants(s, 1e9)).forEach(function (k) { o[k] = 1; }); all = Object.keys(known(s)); } else { P.list(s).forEach(function (it) { P.sh(s, it.id).set.forEach(function (k) { if (k && !C.goods[k].dish) o[k] = 1; }); }); all = Object.keys(C.goods).filter(function (k) { return !C.goods[k].dish && s.lv >= C.biz.lvG(s, k); }); }
    Object.keys(s.auto[t === 'ing' ? 'li' : 'lg'] || {}).forEach(function (k) { o[k] = 1; }); var K = show[t] ? all : all.filter(function (k) { return o[k]; });
    return (K.length ? '<div class="li spa">' + K.map(function (k) { return row(s, t, k); }).join('') + '</div>' : '<p class="hint">' + (t === 'ing' ? '現在沒有會用到的原料。' : '貨架上還沒有設定要賣的進貨商品。') + '</p>') + '<button class="b" data-a="sp-all" data-v="' + t + '">' + (show[t] ? '只看用得到的' : '顯示全部 ' + all.length + ' 種') + '</button>';
  }
  function sw(a, on, name) { return '<button class="sw' + (on ? ' on' : '') + '" data-a="' + a + '" role="switch" aria-checked="' + !!on + '" aria-label="' + name + '"><i></i></button>'; }
  function num(a, v, by, name) { return '<div class="nm"><button data-a="' + a + '" data-v="-' + by + '" aria-label="' + name + '減 ' + by + '">－</button><b>' + v + '</b><button data-a="' + a + '" data-v="' + by + '" aria-label="' + name + '加 ' + by + '">＋</button></div>'; }
  function auto(s) {
    var bs = C.staff.has(s, 'manager'), au = s.auto, u = C.pur.used(s), b = au.bud || 0;
    return { t: '商店', c: 'wide', sub: 'auto', h: tabs(s, 'auto') + (bs ? '' : '<p class="hint no">要有一位上班中的店長才會自動進貨。</p>') + '<p class="hint">營業時由店長自動買，會先留下今天的薪水。自己買東西不受這些設定限制。</p>' +
      '<div class="stg spb"><div class="rw"><div class="stp"><span>每個營業日的預算</span>' + money('bud', b, '不限') + '</div><div class="stp"><span>薪水以外再保留</span>' + money('res', au.res || 0, '不保留') + '</div></div><small' + (b && u >= b ? ' class="no"' : '') + '>今天已經自動進貨 ' + C.ui.n(u) + (b ? ' / ' + C.ui.n(b) : '') + ' 咖啡幣（原料、商品、清潔用品合計）' + (b && u >= b ? '，預算用完了' : '') + '</small></div>' +
      '<h3>原料和清潔用品 ' + sw('sp-on', au.on, '自動買原料') + '</h3><div class="stp"><span>每種補到</span>' + num('sp-keep', au.keep, 5, '原料統一數量') + '</div>' + list(s, 'ing') +
      '<h3>貨架要賣的進貨商品 ' + sw('sp-gon', au.goods, '自動買商品') + '</h3><div class="stp"><span>倉庫每種補到</span>' + num('sp-gk', au.gk || F.auto.goods, 2, '商品統一數量') + '</div>' + list(s, 'goods'), f: '' };
  }
  function done(x) { if (x) C.ui.tip(x, 1); else C.app.save(); C.ui.show('shop', 'auto'); }
  function click(a, v, b) { pick(a, v, b); var L = D.querySelectorAll('#modal .spr'), i, o; for (i = 0; i < L.length; i++) { o = L[i].querySelector('.on'); if (o) L[i].scrollLeft = o.offsetLeft - L[i].offsetLeft - 20; } } // 手機的分類是一排左右滑：重畫後讓選到的那個看得到
  function pick(a, v, b) {
    var d = b.dataset, s = S(), n = +d.n, o, m; if (a === 'sp-cat') { cat = v; return C.ui.show('shop', 'ing'); } if (a === 'sp-type') { gt = v; return C.ui.show('shop', 'ing'); } if (a === 'sp-clear') { C.ui.clearCart(); gc = {}; sc = {}; wc = {}; return C.ui.show('shop', 'ing'); } if (a === 'sp-buy') return buy();
    if (a === 'sp-add') { if (d.t === 'ing') return C.ui.addCart(v, n); o = d.t === 'goods' ? gc : d.t === 'sup' ? sc : wc; m = d.t === 'goods' ? 500 : 20; o[v] = Math.max(0, Math.min(m, (o[v] || 0) + n)); if (!o[v]) delete o[v]; return C.ui.show('shop', 'ing'); }
    if (a === 'sp-auto') return C.ui.show('shop', 'auto'); if (a === 'sp-all') { show[v] = show[v] ? 0 : 1; return C.ui.show('shop', 'auto'); } if (a === 'sp-on') return done(C.app.act('auto', s.auto.on ? 0 : 1)); if (a === 'sp-gon') return done(C.app.act('autog', s.auto.goods ? 0 : 1)); if (a === 'sp-keep') return done(C.app.act('keep', s.auto.keep + +v)); if (a === 'sp-gk') return done(C.app.act('gkeep', (s.auto.gk || F.auto.goods) + +v)); if (a === 'sp-def') return done(C.app.act('pur', d.t, v, 0, 0));
  }
  D.addEventListener('change', function (e) {
    var d = e.target.dataset || {}, s = S(), l, v, m; if (d.sp) return done(C.app.act('pur', d.sp, '', +e.target.value)); if (!d.sl) return;
    m = F.pur[d.sl]; v = Math.max(1, Math.min(m, Math.round(+e.target.value) || 1)); l = C.pur.line(s, d.sl, d.k, d.sl === 'ing' ? s.auto.keep : s.auto.gk || F.auto.goods).slice(); l[+d.i] = v; if (l[0] > l[1]) l[d.i === '0' ? 1 : 0] = v; done(C.app.act('pur', d.sl, d.k, l[0], l[1])); // 兩個數字互相超過時，另一個跟著調整
  });
  C.supply = { CAT: CAT, panel: panel, auto: auto, tabs: tabs, click: click, link: function () { return F.pur && boss() ? '<button class="b" data-a="sp-auto">每種門檻和預算</button>' : ''; } };
})();
