/* 星辰公會：公會魔王（選難度、挑戰、傷害排行、獎勵）。
   次數、戰力門檻、血量、傷害採計和獎勵都由 GAS/星語公會魔王.gs 決定；戰鬥用 cardgame.js 的轉珠系統（CG.guildBoss）。 */
(function () {
  'use strict';
  var EL = { fire: '火', water: '水', wood: '木', light: '光', dark: '暗' }, tab = 'mine', rank = null, busy = false, last = null; // last：剛打完的結算結果
  function A() { return window.ASTRA || {}; }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function big(n) { return n >= 1e8 ? +(n / 1e8).toFixed(2) + ' 億' : n >= 1e4 ? +(n / 1e4).toFixed(1) + ' 萬' : fmt(n); }
  /* ----- 打完還沒送到雲端的結果：記在這台裝置，下次打開自動補送（同一場不會重複計算） ----- */
  function key() { return 'zguild_boss_' + (A().user ? A().user() : ''); }
  function pend() { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (e) { return null; } }
  function save(x) { try { if (x) localStorage.setItem(key(), JSON.stringify(x)); else localStorage.removeItem(key()); } catch (e) { } }
  function power() { try { return window.CG && window.CG.wbPower ? window.CG.wbPower() : 0; } catch (e) { return 0; } }

  function send() { // 回傳 true＝已經有結果（成功或雲端明確拒絕），false＝還沒送到
    var R = pend(); if (!R) return Promise.resolve(true);
    return window.GuildCloud.pay('bossEnd', { id: R.id, dmg: R.dmg, turns: R.turns, combo: R.combo }).then(function (j) { save(null); last = j; return true; }, function (e) {
      if (e.server && !/再試|稍後/.test(e.message)) { save(null); last = { err: e.message }; return true; }
      last = { wait: e.message }; return false;
    });
  }
  function result(h) {
    if (!last) return ''; var r = last;
    if (r.wait) return '<div class="gb-res bad"><b>這場的傷害還沒送到雲端</b><p>' + h.esc(r.wait) + '。結果已經記在這台裝置，重新送出不會重複計算。</p><button type="button" class="gd-btn" data-act="bsend">重新送出</button></div>';
    if (r.err || r.void) return '<div class="gb-res bad"><b>這場沒有採計</b><p>' + h.esc(r.err || r.void) + '</p></div>';
    return '<div class="gb-res' + (r.kill ? ' kill' : '') + '"><b>' + (r.kill ? '最後一擊！公會合力擊敗魔王！' : r.late ? '魔王已經先被其他成員擊敗了' : '挑戰完成') + '</b><p>有效傷害 <strong>' + fmt(r.dmg) + '</strong>' + (r.dmg < r.raw && !r.late ? '（打出 ' + fmt(r.raw) + '，超過魔王剩餘血量或單場上限的部分不算）' : '') + '</p><p>' + (r.gold ? (h.test() ? '測試模式不發金幣・' : '金幣 +' + fmt(r.gold) + '・') + '貢獻幣 +' + r.coin : '沒有造成傷害，所以沒有參與獎勵') + '</p></div>';
  }
  function hp(b) {
    var p = b.hp / b.hp0 * 100; return '<div class="gb-hp" role="img" aria-label="魔王血量 ' + p.toFixed(1) + '%"><i style="width:' + p + '%"></i><em style="left:70%"></em><em style="left:40%"></em><em style="left:20%"></em><span>' + fmt(b.hp) + ' / ' + fmt(b.hp0) + '（' + (b.hp && p < .1 ? '<0.1' : p.toFixed(1)) + '%）</span></div>';
  }
  function money(h, x, no) {
    var I = [['starCoin', 'assets/cg/cur-coin.png', '金幣'], ['starGem', 'assets/cg/cur-gem.png', '星鑽'], ['wishTicket', 'assets/cg/icon-ticket.png', '星願券'], ['starShard', 'assets/cg/res2-shard.png', '星辰碎片']];
    return '<span class="gb-rw">' + I.filter(function (i) { return x[i[0]]; }).map(function (i) { return '<span class="gd-rw"><img src="' + i[1] + '" alt="' + i[2] + '" title="' + i[2] + '">' + (no || '+') + fmt(x[i[0]]) + '</span>'; }).join('') + (x.coin ? '<span class="gd-rw">' + h.pic('guild-coin', '貢獻幣', 'coin') + (no || '+') + fmt(x.coin) + '</span>' : '') + '</span>';
  }
  function dueBox(j, h) {
    return j.due.map(function (d) {
      var x = Object.assign({}, d.base); x.starCoin += d.share.starCoin; x.coin += d.share.coin;
      return '<div class="gb-due"><div><b>擊敗獎勵：' + h.esc(d.name) + '</b><small>' + (d.week === j.week ? '這週' : '上週') + '・你的傷害占 ' + d.pct + '%' + (d.week === j.week ? '・下週結束前都可以領' : '・這週日結束前要領') + '</small>' + money(h, x) + '</div><button type="button" class="gd-btn" data-act="bclaim" data-k="' + d.week + '">領取</button></div>';
    }).join('');
  }
  function pick(j, h) { // 選難度
    var head = j.b ? '<h4>更換難度</h4><p class="gd-hint">還沒有人開始挑戰，可以再換一次。</p>' : '<h4>選擇這週的難度</h4><p class="gd-hint">有人開始挑戰以後，這週就不能再換。隊伍戰力不到門檻的成員不能參加，請依大家的實力選擇。</p>';
    return head + '<div class="gb-diffs">' + j.diffs.map(function (d, i) { var on = j.b && j.b.diff === i; return '<article class="' + (on ? 'on' : '') + '"><h4>' + d.name + '</h4><dl><dt>血量</dt><dd>' + big(d.hp) + '</dd><dt>攻擊力</dt><dd>' + fmt(d.atk) + '</dd><dt>最低戰力</dt><dd>' + fmt(d.pw) + '</dd></dl><button type="button" class="gd-btn" data-act="bopen" data-k="' + i + '"' + (on ? ' disabled' : '') + '>' + (on ? '目前難度' : '選擇') + '</button></article>'; }).join('') + '</div>';
  }
  function go(j) { // 挑戰按鈕
    var b = j.b, pw = Math.max(j.pw, power()), why = j.off ? '公會魔王暫停開放' : j.shut ? '現在不是開放時間' : !b ? '等會長或副會長選擇難度' : b.st !== 'on' ? '已擊敗，下週一再來' : pw < b.pw ? '隊伍戰力要 ' + fmt(b.pw) : j.left < 1 ? '今天的次數用完了' : '';
    return '<div class="gb-go">' + (j.time && j.time !== '每天' ? '<p>開放時間：' + j.time + '</p>' : '') + '<p>今天還可以挑戰 <b>' + j.left + '</b> / ' + j.tries + ' 次　・　我的最高戰力 <b>' + fmt(pw) + '</b></p>' + (j.bt && !why ? '<p class="gd-warn">有一場挑戰還沒有結算。重新開始會放棄那一場，用掉的次數不會還。</p>' : '') + '<button type="button" class="gd-btn big" data-act="bgo"' + (why || busy ? ' disabled' : '') + '>' + (why || (j.bt ? '放棄上一場，重新挑戰' : '開始挑戰')) + '</button></div>';
  }
  function board(j, h) {
    var me = h.uid(), T = [['mine', '公會傷害排行'], ['all', '全部公會排行'], ['rule', '規則與獎勵']], x = '';
    if (tab === 'mine') x = j.list.length ? '<ol class="gd-rank gb-rank">' + j.list.map(function (m, i) { return '<li class="' + (m.uid === me ? 'me' : '') + '"><b>' + (i + 1) + '</b><span>' + h.esc(m.cn) + '<small>參與 ' + m.n + ' 次・單場最高 ' + fmt(m.best) + '</small></span><em>' + fmt(m.dmg) + '<small>' + (j.b ? (m.dmg / j.b.hp0 * 100).toFixed(1) : 0) + '%</small></em></li>'; }).join('') + '</ol>' : h.note('這週還沒有人挑戰');
    if (tab === 'all') x = !rank ? h.note('讀取排行中…') : rank.err ? h.note(rank.err) : rank.length ? '<ol class="gd-rank gb-rank">' + rank.map(function (g, i) { return '<li><b>' + (i + 1) + '</b>' + h.emblem(g.em, g.fr) + '<span>' + h.esc(g.name) + h.cert(g) + '<small>Lv.' + g.lv + '・' + g.diff + (g.kill ? '・已擊敗' : '') + '</small></span><em>' + fmt(g.dmg) + '</em></li>'; }).join('') + '</ol><p class="gd-hint">這週每個公會對魔王造成的總傷害，約每分鐘更新，每週一重置。</p>' : h.note('這週還沒有公會挑戰魔王');
    if (tab === 'rule') x = '<ul class="gb-rules"><li>每週一 00:00 換一種屬性的魔王，血量由全公會一起削減。</li><li>每人每天挑戰 ' + j.tries + ' 次，每場最多 ' + j.turns + ' 回合。隊伍倒下、回合用完或中途離開都會結算已造成的傷害。</li><li>血量 70% 以下覺醒並施放「' + h.esc(j.info.skill) + '」；40% 以下攻擊 ×1.3；20% 以下攻擊 ×1.5、CD 減 1。</li><li>重新整理或關閉網頁，那一場就不能繼續，次數也不會還。</li></ul>' +
      '<h4>每次有效參與</h4>' + money(h, j.rw.join) + '<h4>擊敗魔王（有參與的成員都有）</h4>' + money(h, j.rw.kill) + '<h4>傷害占比獎勵</h4><p class="gd-hint">擊敗後再依你的傷害占比發放。下面是占 10% 時的數量：</p><ul class="gd-quests">' + j.diffs.map(function (d) { return '<li><div class="q"><b>' + d.name + '</b></div>' + money(h, { starCoin: Math.floor(j.rw.share.starCoin * d.mul / 10), coin: Math.floor(j.rw.share.coin * d.mul / 10) }) + '</li>'; }).join('') + '</ul>';
    return '<nav class="gd-tabs gb-tabs">' + T.map(function (t) { return '<button type="button" aria-pressed="' + (tab === t[0]) + '" data-act="btab" data-k="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>' + x;
  }
  function loadRank(h) { if (rank) return; h.call('bossRank').then(function (j) { rank = j.list; h.paint(); }, function (e) { rank = { err: e.message }; h.paint(); rank = null; }); }

  function fight(h) {
    var j = h.data(); if (busy || !j) return;
    if (!window.CG || !window.CG.guildBoss) return h.toast('戰鬥系統還沒有準備好，請重新整理再試');
    if (window.CG.wbReady && !window.CG.wbReady()) return h.toast('請先到「星辰守護戰 → 隊伍編成」安排隊伍（還沒有扣次數）');
    var tx = h.tx('bossStart'); busy = true; last = null; h.paint();
    h.busy(h.call('bossStart', { txid: tx, drop: !!j.bt })).then(function (P) {
      h.done('bossStart'); P.boss.face = 'assets/guild/guild-boss-' + P.boss.el + '.webp'; var who = A().user();
      window.ZGuild.close(); if (window.CG.open) window.CG.open();
      setTimeout(function () {
        var ok = window.CG.guildBoss(P, function (r) {
          busy = false; if (A().user() !== who) return; // 換帳號了：不把這場算到別人身上
          save({ id: P.id, dmg: r.dmg, turns: r.turn, combo: r.combo }); if (window.CG.close) window.CG.close(); tab = 'mine'; rank = null; window.ZGuild.open('boss');
        });
        if (!ok) { busy = false; h.toast('戰鬥沒有開始，這次的次數已經用掉了，請告訴老師'); }
      }, 120);
    }, function (e) { busy = false; if (e.server) h.done('bossStart'); h.toast(e.server ? e.message : e.message + '（還不確定有沒有開始，請再按一次，不會多扣次數）'); return h.reload(); });
  }

  window.ZGuild.page('boss', {
    op: 'boss', title: '公會魔王',
    before: function () { return send().then(function () { return {}; }); },
    leave: function () { last = null; rank = null; tab = 'mine'; },
    html: function (j, h) {
      if (!j.open) return h.note('公會 Lv.' + j.need + ' 開放公會魔王', '先一起捐獻、完成任務，讓公會升級吧！');
      var b = j.b, I = j.info;
      return result(h) + dueBox(j, h) + '<div class="gb-top el-' + I.el + '">' + h.pic('guild-boss-' + I.el, I.name, 'gb-art' + (b && b.st === 'dead' ? ' dead' : '')) + '<div class="gb-info"><h4>' + h.esc(I.name) + (b ? ' <small>' + b.name + '</small>' : '') + '</h4><p class="gd-tagline"><span>' + EL[I.el] + '屬性</span><span>' + h.esc(I.race) + '</span><span>攻擊 CD ' + I.cd + '</span>' + (b ? '<span>攻擊力 ' + fmt(b.atk) + '</span><span>最低戰力 ' + fmt(b.pw) + '</span>' : '') + '</p><p class="gb-sk"><b>' + h.esc(I.skill) + '</b>　' + h.esc(I.desc) + '</p>' +
        (b ? hp(b) : '') + (b && b.st === 'dead' ? '<p class="gb-dead">已擊敗！最後一擊：' + h.esc(b.killBy) + '（' + h.when(b.killAt) + '）</p>' : '') + go(j) + '</div></div>' +
        (j.can && !j.off && (!b || !b.used) ? pick(j, h) : '') + board(j, h);
    },
    act: function (a, t, h) {
      var j = h.data(), k = t.dataset.k;
      if (a === 'btab') { tab = k; h.paint(); if (k === 'all') loadRank(h); return; }
      if (a === 'bsend') return h.busy(h.reload());
      if (a === 'bgo') return j.bt ? h.ask('放棄上一場挑戰？', '上一場不會結算，用掉的次數不會還。', '重新挑戰', function () { h.pop(''); fight(h); }, true) : fight(h);
      if (a === 'bclaim') return h.run('bossClaim', { week: k }, function (r) { return r.already ? '已經領過了' : h.test() ? '貢獻幣 +' + r.coin + '（測試模式不發金幣和星鑽）' : '擊敗獎勵已入帳！'; }, true);
      if (a === 'bopen') { var d = j.diffs[+k]; return h.ask('選擇「' + d.name + '」？', '血量 ' + big(d.hp) + '，隊伍戰力 ' + fmt(d.pw) + ' 以上的成員才能挑戰。有人開始挑戰後，這週不能再換。', '確定', function () { return h.run('bossOpen', { diff: +k }, '魔王已開啟，大家一起挑戰！'); }); }
    }
  });
})();
