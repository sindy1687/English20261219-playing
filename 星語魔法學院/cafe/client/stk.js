/* 成品優先供餐（規則 39）的畫面：供餐模式的按鈕、訂單要去哪裡拿、貨架用途。規則在 shared/shop.js 的 C.stk；要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, F = C.cfg, K = C.stk, MODE = ['成品優先', '現點現做', '只賣現有成品'];
  function ready() { return !!F.stk; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function chips(s, k) { // 一道料理的供餐模式；沒有成品形式的不顯示
    if (!ready() || !K.can(k) || C.slice(k) || s.lv < C.dish[k].lv) return ''; var m = K.mode(s, k), own = boss();
    return '<div class="wks svm" role="group" aria-label="' + C.dish[k].name + '供餐模式"><small>供餐模式</small>' + MODE.map(function (t, i) { return '<button class="chip' + (m === i ? ' on' : '') + '" data-a="sv-set" data-v="' + k + '" data-n="' + i + '" aria-pressed="' + (m === i) + '"' + (own ? '' : ' disabled') + '>' + t + '</button>'; }).join('') + '</div>';
  }
  function stat(s, k) { // 庫存那一行要多顯示的字
    if (!ready() || !K.can(k) || C.slice(k) && s.menu.indexOf(k) < 0) return ''; var r = K.info(s, k), o = []; if (K.mode(s, k) !== 1) o.push('可供餐 ' + K.free(s, k)); if (r.hold) o.push('已預留 ' + r.hold); if (r.wait) o.push('預留製作中 ' + r.wait); if (r.todo) o.push('等待製作 ' + r.todo); return o.length ? '<small class="yes">' + o.join('・') + '</small>' : '';
  }
  function servings(s, k) { return ready() && K.mode(s, k) !== 1 ? K.free(s, k) : 0; }
  function word(s, o) { // 訂單清單用的短句；不是成品就回傳空字串
    if (!ready()) return ''; if (o.bk) { var b = C.shop.get(s).bake.filter(function (x) { return x.id === o.bk; })[0]; return b && !b.ok ? '製作 ' + Math.max(1, Math.ceil(b.sec - b.t)) + ' 秒' : '製作中'; } return !o.sk ? '' : o.sk === 'wh' ? '去倉庫拿' : o.si >= 0 ? '去櫃子拿' : '去設備拿';
  }
  function use(s, it) { // 貨架設定裡的「成品給誰」
    if (!ready() || !C.rset.meals(s, it.id)) return ''; var u = C.rset.use(s, it.id), own = boss(), e = C.rset.mode(s, it.id) === 1, T = [['零售和內用共用', '客人可以自己拿，點餐的客人點到時，服務生也會來拿。同一份只會給一個人。'], ['只零售', '只給自己拿的客人。點餐的客人點到同款時，不會從這座拿。'], ['只給內用點餐', '自己拿商品的客人不會拿，只有服務生會來拿去送餐。']];
    return '<h3>成品給誰</h3><div class="wks">' + T.map(function (t, i) { return '<button class="chip' + (u === i ? ' on' : '') + '" data-a="rk-u" data-v="' + i + '" data-id="' + it.id + '" aria-pressed="' + (u === i) + '"' + (own ? '' : ' disabled') + '>' + t[0] + '</button>'; }).join('') + '</div><p class="hint">' + T[u][1] + (e && u !== 1 ? '<b>這座設定成「只能外帶」，服務生不會來拿。</b>' : '') + '</p>';
  }
  function click(a, v, b) {
    if (a !== 'sv-set') return; if (!boss()) return C.ui.tip('只有店主可以改', 1); var i = +b.dataset.n, e = C.app.act('sv', v, i); if (e) return C.ui.tip(e, 1); C.snd.play('tap'); C.app.save(); C.ui.tip(C.dish[v].name + '：' + MODE[i]); if (C.ui.open() === 'store') C.items.again(); else C.ui.show(C.ui.open());
  }
  C.stock = { ready: ready, chips: chips, stat: stat, servings: servings, word: word, use: use, click: click };
})();
