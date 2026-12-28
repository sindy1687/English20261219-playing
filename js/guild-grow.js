/* 星辰公會：公會守護獸、公會研究所、每週活躍寶箱。
   經驗、等級、費用、活躍值和獎勵都由 GAS/星語公會養成.gs 計算，這裡只是畫面。 */
(function () {
  'use strict';
  var KIND = { xp: '學習經驗', gold: '戰鬥金幣', atk: '卡牌攻擊', hp: '卡牌生命', rec: '卡牌回復', drop: '額外素材掉落機率' };
  var CUR = [['starCoin', 'assets/cg/cur-coin.png', '金幣'], ['starGem', 'assets/cg/cur-gem.png', '星鑽'], ['wishTicket', 'assets/cg/icon-ticket.png', '星願券'], ['starShard', 'assets/cg/res2-shard.png', '星辰碎片']];
  function A() { return window.ASTRA || {}; }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function bar(n, need, txt) { return '<div class="gd-bar"><i style="width:' + Math.min(100, need ? n / need * 100 : 100) + '%"></i><span>' + (txt || fmt(n) + ' / ' + fmt(need)) + '</span></div>'; }
  function money(h, x) {
    return '<span class="gb-rw">' + CUR.filter(function (i) { return x[i[0]]; }).map(function (i) { return '<span class="gd-rw"><img src="' + i[1] + '" alt="' + i[2] + '" title="' + i[2] + '">+' + fmt(x[i[0]]) + '</span>'; }).join('') + (x.coin ? '<span class="gd-rw" title="貢獻幣">' + h.pic('guild-coin', '貢獻幣', 'coin') + '+' + fmt(x.coin) + '</span>' : '') + '</span>';
  }
  function testNote(h) { return h.test() ? '<p class="gd-hint">測試模式：攻擊、生命、回復加成會生效；學習經驗、金幣和掉落加成只顯示，不會真的增加。</p>' : ''; }

  /* ----- 守護獸 ----- */
  function art(lv) { return 'guild-pet-0' + (lv < 10 ? 0 : lv < 20 ? 1 : lv < 30 ? 2 : lv < 50 ? 3 : lv < 80 ? 4 : 5); } // 站長的圖是蛋＋五個成長階段：星光幼龍（10～29）用兩張，長到 Lv.20 換第二張
  function evolve(j, h) { // 每台裝置看到新階段時播一次
    var k = 'zguild_pet_' + A().user() + '_' + h.gid(), was = ''; try { was = localStorage.getItem(k); localStorage.setItem(k, j.stage); } catch (e) { return; }
    if (was === null || +was >= j.stage) return; h.cheer('<small>守護獸進化</small>' + h.pic(art(j.lv), j.name, 'gp-evo') + '<span>' + h.esc(j.name) + '</span>');
  }
  window.ZGuild.page('pet', {
    op: 'pet', title: '公會守護獸', shown: function (j, h) { if (j.open) evolve(j, h); },
    html: function (j, h) {
      if (!j.open) return h.note('公會 Lv.' + j.need + ' 開放公會守護獸', '先一起捐獻和完成任務，讓公會升級吧！');
      var me = h.uid(), s = j.src, on = Object.keys(j.now);
      return '<div class="gp-top"><div class="gp-pic">' + h.pic(art(j.lv), j.name, 'gp-art') + '</div><div class="gp-info"><h4>' + h.esc(j.name) + ' <small>Lv.' + j.lv + '</small></h4>' + bar(j.exp, j.next, j.next ? '經驗 ' + fmt(j.exp) + ' / ' + fmt(j.next) : '已經滿級') +
        '<p>' + (j.evo ? '下次進化：Lv.' + j.evo.lv + '「' + h.esc(j.evo.name) + '」' : '已經是最終型態') + '</p><p class="gp-now"><b>目前全公會加成</b>' + (on.length ? on.map(function (k) { return '<span>' + KIND[k] + ' +' + j.now[k] + '%</span>'; }).join('') : '<span class="no">Lv.10 開始有加成</span>') + '</p>' +
        '<div class="gp-feed">' + h.pic('guild-shop-fruit', '星光果實', 'gp-fruit') + '<span>我有 <b>' + j.fruit + '</b> 顆星光果實<small>每顆 +' + s.feed + ' 經驗，在公會商店購買</small></span>' + (j.fruit > 0 && j.next ? '<button type="button" class="gd-btn" data-act="feed" data-k="1">餵 1 顆</button>' + (j.fruit > 1 ? '<button type="button" class="gd-btn" data-act="feed" data-k="' + Math.min(10, j.fruit) + '">餵 ' + Math.min(10, j.fruit) + ' 顆</button>' : '') : '<button type="button" class="gd-btn dim"' + (j.next ? ' data-go="shop">去公會商店' : ' disabled>已經滿級') + '</button>') + '</div></div></div>' + testNote(h) +
        '<ol class="gp-road">' + j.stages.map(function (x, i) { return '<li class="' + (i === j.stage ? 'on' : i < j.stage ? 'ok' : '') + '">' + h.pic(art(i === 1 ? 10 : x[0]), '') + '<b>' + h.esc(x[1]) + '</b><small>Lv.' + x[0] + '～' + (j.stages[i + 1] ? j.stages[i + 1][0] - 1 : j.max) + '</small></li>'; }).join('') + '</ol>' +
        '<div class="gp-cols"><section><h4>今天的餵食紀錄</h4>' + (j.feeds.length ? '<ul class="gd-logs">' + j.feeds.map(function (x) { return '<li><span><em>' + h.esc(x.cn) + '</em> 餵了 ' + x.n + ' 顆，經驗 +' + x.exp + '</span><time>' + h.when(x.t) + '</time></li>'; }).join('') + '</ul>' : '<p class="gd-hint">今天還沒有人餵牠。</p>') +
        '<h4>怎麼讓牠長大</h4><p class="gd-sum">今天的學習已經給牠 <b>' + j.learn + '</b> / ' + s.day + ' 經驗</p><ul class="gp-src"><li>每 10 個單字 +' + s.word + '</li><li>文法關卡 +' + s.grammar + '</li><li>閱讀探索 +' + s.read + '</li><li>課程正式測驗及格 +' + s.quiz + '</li><li>完成公會任務 +' + s.quest + '</li><li>餵星光果實 +' + s.feed + '</li><li>公會擊敗魔王 +' + s.boss + '</li></ul><p class="gd-hint">學習來源每人每天最多 ' + s.day + '。守護獸不會因為沒有上線而退化。</p></section>' +
        '<section><h4>成員養成排行</h4>' + (j.rank.length ? '<ol class="gd-rank">' + j.rank.map(function (x, i) { return '<li class="' + (x.uid === me ? 'me' : '') + '"><b>' + (i + 1) + '</b><span>' + h.esc(x.cn) + '</span><em>' + fmt(x.exp) + '</em></li>'; }).join('') + '</ol>' : '<p class="gd-hint">還沒有人餵過牠，來當第一個吧！</p>') + '</section></div>' +
        '<h4>成長加成</h4><p class="gd-hint">同一種加成只用最高的一階，不會累加。全公會成員都有。</p><ul class="gp-tiers">' + j.tiers.map(function (t) { return '<li class="' + (j.lv >= t[0] ? (j.now[t[1]] === t[2] ? 'on' : 'old') : '') + '"><b>Lv.' + t[0] + '</b><span>' + KIND[t[1]] + ' +' + t[2] + '%</span></li>'; }).join('') + '</ul>';
    },
    act: function (a, t, h) { if (a === 'feed') return h.trade('feed', { item: 'fruit', n: +t.dataset.k }, function (r) { return r.already ? '已經餵過了' : '守護獸經驗 +' + r.exp; }); }
  });

  /* ----- 研究所 ----- */
  window.ZGuild.page('research', {
    op: 'research', title: '公會研究所',
    html: function (j, h) {
      if (!j.open) return h.note('公會 Lv.' + j.need + ' 開放公會研究所', '先一起捐獻和完成任務，讓公會升級吧！');
      return '<p class="gd-sum">公會資金 <b>' + fmt(j.fund) + '</b><small>' + (j.can ? '你可以使用公會資金升級研究。' : '只有會長和副會長可以升級研究，捐獻可以增加公會資金。') + '加成全公會成員都有，下一場戰鬥開始生效。</small></p>' + testNote(h) + '<div class="gd-goods gr-list">' + j.items.map(function (x) {
        var top = x.lv >= j.max, poor = !top && j.fund < x.cost, eff = function (l) { return x.eff + ' +' + +(l * x.per).toFixed(1) + '%'; };
        return '<article>' + h.pic('guild-res-' + x.id, x.name, 'art') + '<h4>' + h.esc(x.name) + ' <small>Lv.' + x.lv + ' / ' + j.max + '</small></h4>' + bar(x.lv, j.max, ' ') + '<dl><dt>目前</dt><dd>' + eff(x.lv) + '</dd><dt>下一級</dt><dd>' + (top ? '已經最高' : eff(x.lv + 1)) + '</dd><dt>費用</dt><dd>' + (top ? '—' : '資金 ' + fmt(x.cost)) + '</dd></dl>' +
          (j.can || top ? '<button type="button" class="gd-btn" data-act="resup" data-k="' + x.id + '"' + (top || poor ? ' disabled' : '') + '>' + (top ? '最高等級' : poor ? '資金不夠' : '升級研究') + '</button>' : '') + '</article>';
      }).join('') + '</div><h4>目前公會總加成</h4><ul class="gp-tiers">' + Object.keys(KIND).map(function (k) { return '<li class="' + (j.bonus[k] ? 'on' : '') + '"><b>' + KIND[k] + '</b><span>+' + +(+j.bonus[k]).toFixed(1) + '%</span></li>'; }).join('') + '<li class="' + (j.bonus.coin ? 'on' : '') + '"><b>學習金幣</b><span>+' + j.bonus.coin + '%</span></li></ul><p class="gd-hint">守護獸和研究所相加。攻擊、生命、回復各自最高 ' + j.cap + '%。</p>' +
        '<h4>研究紀錄</h4>' + (j.list.length ? '<ul class="gd-logs">' + j.list.map(function (x) { return '<li><span><em>' + h.esc(x.cn) + '</em> 把' + h.esc(x.name) + '研究到 Lv.' + x.lv + '，使用資金 ' + fmt(x.cost) + '</span><time>' + h.when(x.t) + '</time></li>'; }).join('') + '</ul>' : '<p class="gd-hint">還沒有研究紀錄。</p>');
    },
    act: function (a, t, h) {
      if (a !== 'resup') return; var j = h.data(), x = j.items.filter(function (y) { return y.id === t.dataset.k; })[0];
      return h.ask('把「' + x.name + '」研究到 Lv.' + (x.lv + 1) + '？', '會使用公會資金 ' + fmt(x.cost) + '，剩 ' + fmt(j.fund - x.cost) + '。升級後不能退回。', '確定升級', function () { return h.run('resUp', { item: x.id, to: x.lv + 1 }, function (r) { return r.already ? '這一級已經完成了' : x.name + ' 升到 Lv.' + r.lv + '！'; }); });
    }
  });

  /* ----- 每週寶箱 ----- */
  function chest(x, i, j, h, wk) {
    var ok = j.total >= x.goal, why = x.got ? '已領取' : !ok ? '還沒達成' : j.mine < j.need ? '個人活躍要 ' + j.need : '';
    return '<article class="' + (x.got ? 'got' : ok ? 'ok' : '') + '">' + h.pic('guild-chest-0' + (i + 1), x.name, 'art') + '<h4>' + x.name + '</h4>' + bar(Math.min(j.total, x.goal), x.goal) + money(h, x.rw) + '<button type="button" class="gd-btn" data-act="chest" data-k="' + x.id + '" data-w="' + wk + '"' + (why ? ' disabled' : '') + '>' + (why || '打開寶箱') + '</button></article>';
  }
  window.ZGuild.page('treasure', {
    op: 'treasure', title: '每週活躍寶箱', before: function () { return window.GuildQuest.rep(); }, after: function (rep) { window.GuildQuest.sent(rep); },
    html: function (j, h) {
      var p = j.pts;
      return (j.due.length ? '<div class="gb-due"><div><b>上週還有寶箱沒有領</b><small>這週日結束前可以領</small></div><div class="gt-due">' + j.due.map(function (x) { return '<button type="button" class="gd-btn" data-act="chest" data-k="' + x.id + '" data-w="' + x.week + '">' + x.name + '</button>'; }).join('') + '</div></div>' : '') +
        '<div class="gt-sum"><p class="gd-sum">這週公會活躍值 <b>' + fmt(j.total) + '</b><small>每週一 00:00 重置，目標以 ' + j.base + ' 人計算</small></p><p class="gd-sum">我的活躍值 <b>' + fmt(j.mine) + '</b> / ' + j.need + '<small>今天 +' + j.today + '；要 ' + j.need + ' 才能領寶箱</small></p></div>' + (h.test() ? '<p class="gd-hint">測試模式：貢獻幣照發，金幣、星鑽、星願券、碎片不會真的發送。</p>' : '') +
        '<div class="gd-goods gt-list">' + j.list.map(function (x, i) { return chest(x, i, j, h, j.week); }).join('') + '</div><h4>怎麼增加活躍值</h4><ul class="gp-src"><li>每天登入 +' + p.login + '</li><li>完成一項每日公會任務 +' + p.task + '</li><li>六項都完成再 +' + p.all + '</li><li>捐獻一次 +' + p.don + '</li></ul><p class="gd-hint">任務完成就會計算，不用先領獎。其他成員的活躍值會在他們上線學習後更新。</p>';
    },
    act: function (a, t, h) {
      if (a !== 'chest') return; var j = h.data(), k = t.dataset.k, w = t.dataset.w, x = (w === j.week ? j.list : j.due).filter(function (y) { return y.id === k; })[0];
      return h.run('chest', { item: k, week: w }, function (r) { return r.already ? '已經領過了' : h.test() ? '打開' + x.name + '（測試模式不發貨幣）' : '打開' + x.name + '！獎勵已經放進你的錢包'; }, true);
    }
  });
})();
