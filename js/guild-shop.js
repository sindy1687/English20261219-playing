/* 星辰公會：公會捐獻與公會商店。價格、次數、扣款和發貨都由 GAS/星語公會.gs 決定，這裡只是畫面。 */
(function () {
  'use strict';
  var CUR = { starCoin: ['金幣', 'assets/cg/cur-coin.png'], starGem: ['星鑽', 'assets/cg/cur-gem.png'], starShard: ['星辰碎片', 'assets/cg/res2-shard.png'] };
  var ART = { ticket: 'assets/cg/icon-ticket.png', gem: 'assets/cg/icon-diamond.png', coin: 'assets/cg/icon-coin.png', shard: 'assets/cg/res2-shard.png' }; // 其他商品用站長上傳的 guild-shop-代號
  var PER = { day: ['每日', '每天 00:00 重置'], week: ['每週', '每週一 00:00 重置'], month: ['每月', '每月 1 日 00:00 重置'], once: ['永久', '只能買一次'] };
  var Q = null; // 正在作答的知識捐獻
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function have(k) { var w = (window.ASTRA.wallet && window.ASTRA.wallet.get()) || {}; return +w[k] || 0; }

  function quiz(h) {
    var q = Q.qs[Q.i], b;
    if (Q.res) {
      var r = Q.res, bad = (r.rv || []).filter(function (x) { return !x.ok; });
      return '<div class="gd-quiz"><h4>' + (r.pass ? '知識捐獻完成！' : r.late ? '超過作答時間了' : '還差一點點') + '</h4><p>' + (r.n ? '答對 ' + r.ok + ' / ' + r.n + ' 題' : '') + (r.pass ? '' : '，答對 ' + Q.need + ' 題以上才能完成捐獻，沒有用掉捐獻次數。') + '</p>' + (bad.length ? '<ul class="gd-list">' + bad.map(function (x) { return '<li><span>' + h.esc(x.q) + '<small>你的答案：' + (h.esc(x.y) || '（空白）') + '</small></span><b>' + h.esc(x.a) + '</b></li>'; }).join('') + '</ul>' : '') + '<div class="gd-acts"><button type="button" class="gd-btn" data-act="kend">回到捐獻</button></div></div>';
    }
    if (!q) return '<div class="gd-quiz"><h4>作答完畢</h4><p>交卷後會馬上計算結果。</p><div class="gd-acts"><button type="button" class="gd-btn" data-act="ksend">交卷</button></div></div>';
    if (q.t === 'spell') b = '<p class="gd-q">' + h.esc(q.q) + '</p><p class="gd-pat">' + h.esc(q.pat) + '</p><form class="gd-search" data-p="1"><input name="a" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="拼出單字" placeholder="拼出完整的單字"><button class="gd-btn">下一題</button></form>';
    else b = '<p class="gd-q">' + h.esc(q.q) + '</p><div class="gd-opts">' + q.o.map(function (o, i) { return '<button type="button" data-act="kans" data-k="' + i + '">' + h.esc(o) + '</button>'; }).join('') + '</div>';
    return '<div class="gd-quiz"><p class="gd-hint">第 ' + (Q.i + 1) + ' / ' + Q.qs.length + ' 題・答對 ' + Q.need + ' 題以上就完成・' + Q.min + ' 分鐘內交卷</p>' + b + '</div>';
  }
  function next(a, h) { Q.ans[Q.i++] = a; h.paint(); var i = document.querySelector('.gd-quiz input'); if (i) i.focus(); }
  function start(lv, h) { return h.busy(h.call('know', { lv: lv }).then(function (j) { Q = { id: j.id, qs: j.qs, need: j.need, min: j.min, i: 0, ans: [], who: window.ASTRA.user() }; h.pop(''); h.paint(); }, function (e) { h.toast(e.message); })); }

  window.ZGuild.page('donate', {
    op: 'donates', title: '公會捐獻', leave: function () { Q = null; },
    html: function (j, h) {
      if (Q && Q.who === window.ASTRA.user()) return quiz(h); var left = Math.max(0, j.max - j.used);
      return '<p class="gd-sum">今天還可以捐獻 <b>' + left + '</b> / ' + j.max + ' 次<small>每天 00:00 重置' + (h.test() ? '・測試模式不會扣除貨幣' : '') + '</small></p><div class="gd-goods">' + j.items.map(function (x) {
        var c = CUR[x.cur], poor = c && !h.test() && have(x.cur) < x.cost;
        return '<article><h4>' + h.esc(x.name) + '</h4><p class="cost">' + (c ? '<img src="' + c[1] + '" alt="' + c[0] + '">' + fmt(x.cost) : '答對 ' + j.know.need + ' 題英文') + '</p><dl><dt>貢獻幣</dt><dd>+' + x.coin + '</dd><dt>公會經驗</dt><dd>+' + x.exp + '</dd><dt>公會資金</dt><dd>+' + x.fund + '</dd></dl><button type="button" class="gd-btn" data-act="' + (c ? 'give' : 'know') + '" data-k="' + x.id + '"' + (left && !poor ? '' : ' disabled') + '>' + (!left ? '明天再來' : poor ? c[0] + '不夠' : c ? '捐獻' : '開始作答') + '</button></article>';
      }).join('') + '</div><h4>最近的捐獻</h4>' + (j.list.length ? '<ul class="gd-logs">' + j.list.map(function (d) { return '<li><span><em>' + h.esc(d.cn) + '</em> ' + h.esc(d.name) + '，公會經驗 +' + d.exp + '、資金 +' + d.fund + '</span><time>' + h.when(d.t) + '</time></li>'; }).join('') + '</ul>' : '<p class="gd-hint">還沒有人捐獻，來當第一個吧！</p>');
    },
    submit: function (f, h) { if (Q && Q.qs[Q.i]) next(f.elements.a.value.trim(), h); },
    act: function (a, t, h) {
      var j = h.data(), x = j && j.items.filter(function (y) { return y.id === t.dataset.k; })[0];
      if (a === 'give') return h.ask(x.name + '？', h.test() ? '測試模式：不會扣除貨幣。' : '會扣除 ' + fmt(x.cost) + ' ' + CUR[x.cur][0] + '。', '確定捐獻', function () { return h.trade('donate', { item: x.id, day: j.day, price: x.cost }, '謝謝你的捐獻！貢獻幣 +' + x.coin); });
      if (a === 'know') return h.pop('<h3>知識捐獻</h3><p>雲端會出 ' + j.know.n + ' 題單字題，一次答對 ' + j.know.need + ' 題以上就完成捐獻。選擇題目的程度：</p><div class="gd-acts"><button type="button" class="gd-btn dim" data-act="popx">取消</button><button type="button" class="gd-btn" data-act="kgo" data-k="elem">國小單字</button><button type="button" class="gd-btn" data-act="kgo" data-k="junior">國中單字</button></div>');
      if (a === 'kgo') return start(t.dataset.k, h);
      if (a === 'kans') return Q && Q.qs[Q.i] && next(Q.qs[Q.i].o[+t.dataset.k], h);
      if (a === 'ksend') return h.busy(h.call('knowEnd', { quiz: Q.id, ans: Q.ans }).then(function (r) { if (Q) Q.res = r; return h.reload(); }, function (e) { h.toast(e.server ? e.message : e.message + '（答案還在，請再按一次交卷）'); if (e.server) { Q = null; return h.reload(); } }));
      if (a === 'kend') { Q = null; h.paint(); }
    }
  });

  window.ZGuild.page('shop', {
    op: 'shop', title: '公會商店',
    html: function (j, h) {
      if (!j.open) return h.note('公會 Lv.' + j.need + ' 開放公會商店', '先一起捐獻和完成任務，讓公會升級吧！');
      return '<p class="gd-sum">我的貢獻幣 <b>' + fmt(j.coin) + '</b><small>卡牌類商品會寄到星語信箱，星光果實用來餵守護獸' + (h.test() ? '・測試模式不會真的發送商品' : '') + '</small></p><div class="gd-goods">' + j.items.map(function (x) {
        var why = x.soon ? '第' + '一二三四五'.charAt(x.soon - 1) + '階段開放' : j.lv < x.lv ? '公會 Lv.' + x.lv + ' 開放' : !x.left ? (x.per === 'once' ? '已擁有' : '已售完') : j.coin < x.cost ? '貢獻幣不夠' : '';
        return '<article class="' + (x.soon || j.lv < x.lv ? 'off' : '') + '">' + (ART[x.id] ? '<img class="art" src="' + ART[x.id] + '" alt="">' : h.pic('guild-shop-' + x.id, x.name.replace(/ ×.*/, ''), 'art')) + '<h4>' + h.esc(x.name) + '</h4><p class="cost">' + h.pic('guild-coin', '貢獻幣', 'coin') + fmt(x.cost) + '</p><small title="' + PER[x.per][1] + '">' + PER[x.per][0] + '剩 ' + x.left + ' / ' + x.lim + ' 次</small><button type="button" class="gd-btn" data-act="buy" data-k="' + x.id + '"' + (why ? ' disabled' : '') + '>' + (why || '購買') + '</button></article>';
      }).join('') + '</div>';
    },
    act: function (a, t, h) {
      if (a !== 'buy') return; var j = h.data(), x = j.items.filter(function (y) { return y.id === t.dataset.k; })[0];
      return h.ask('購買 ' + x.name + '？', '花費 ' + fmt(x.cost) + ' 貢獻幣，買完剩 ' + fmt(j.coin - x.cost) + '。這個商品' + PER[x.per][0] + '限購 ' + x.lim + ' 次，' + PER[x.per][1] + '。', '確定購買', function () { return h.trade('buy', { item: x.id, cost: x.cost }, x.id === 'srbox' || x.id === 'ssrfrag' ? '購買完成，請到星語信箱領取' : x.id === 'fruit' ? '買到星光果實，可以去餵守護獸了' : x.id === 'title' ? (h.test() ? '購買完成（測試模式不發稱號）' : '稱號「公會傳說」已經放進稱號殿堂') : '購買完成！'); });
    }
  });
})();
