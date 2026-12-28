/* 星辰公會：公會任務（每日個人任務、每週共同任務）與學習次數回報。
   進度和獎勵都由 GAS/星語公會.gs 計算；單字、文法、發音的次數由這裡回報，雲端會檢查速度和每日上限。 */
(function () {
  'use strict';
  var KEYS = { word: 1, grammar: 1, pron: 1 }, timer = 0, inG = false, busy = null;
  function A() { return window.ASTRA || {}; }
  function key() { return 'zguild_rep_' + (A().user ? A().user() : ''); }
  function day() { return new Date(Date.now() + 288e5).toISOString().slice(0, 10); } // 台灣日期
  function read() { var o = {}; try { o = JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (e) { } if (o.day !== day()) o = { day: day(), n: {}, out: null }; return o; }
  function write(o) { try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) { } }
  /** 取出要回報的一批。同一批用同一個編號，連線中斷後重送也不會重複計算 */
  function take() {
    var o = read(); if (!o.out && Object.keys(o.n).length) { o.out = Object.assign({ id: window.GuildCloud.txid(), day: o.day }, o.n); o.n = {}; write(o); }
    return o.out;
  }
  function sent(rep) { if (!rep) return; var o = read(); if (o.out && o.out.id === rep.id) { o.out = null; write(o); } if (Object.keys(o.n).length) plan(); }
  function plan() { if (!timer && inG) timer = setTimeout(function () { timer = 0; flush(); }, 60000); } // 學習時每分鐘最多回報一次
  function flush(force) {
    if (busy) return busy; if (!inG || !window.GuildCloud.on()) return Promise.resolve();
    var rep = take(); if (!rep && !force) return Promise.resolve(); var who = A().user();
    busy = window.GuildCloud.call('sync', rep ? { rep: rep } : {}).then(function (j) { busy = null; if (A().user() === who) { sent(rep); try { localStorage.setItem('zguild_day_' + who, day()); } catch (e) { } window.ZGuild.quest(j.quest); if ('bonus' in j) window.ZGuild.setBonus(j.bonus); } }, function () { busy = null; /* 留著下次再送 */ });
    return busy;
  }
  window.addEventListener('daily-task', function (e) {
    var d = e.detail || {}; if (!KEYS[d.kind] || (d.kind === 'grammar' && d.src)) return; // 有標來源的文法紀錄（答對一題、讀完一篇）不算一次「文法關卡」
    if (!A().user || !A().user()) return; var o = read(); o.n[d.kind] = (o.n[d.kind] || 0) + Math.max(1, Math.min(200, Math.round(+d.n) || 1)); write(o); plan();
  });
  window.GuildQuest = { rep: function () { return (busy || Promise.resolve()).then(function () { var r = take(); return r ? { rep: r } : {}; }); }, sent: sent, start: function (on) { // 登入後：有公會才回報；每天第一次登入算一次「登入人次」
    inG = !!on; clearTimeout(timer); timer = 0; if (!inG) return; var last = ''; try { last = localStorage.getItem('zguild_day_' + A().user()) || ''; } catch (e) { } if (last !== day()) flush(true); else if (take()) plan();
  } };

  function bar(n, need) { return '<div class="gd-bar"><i style="width:' + Math.min(100, n / need * 100) + '%"></i><span>' + n.toLocaleString('en-US') + ' / ' + need.toLocaleString('en-US') + '</span></div>'; }
  function btn(x, ok, go, wait) { return x.got ? '<span class="gd-got">✓ 已領取</span>' : '<button type="button" class="gd-btn" data-act="' + go + '" data-k="' + x.id + '"' + (ok ? '' : ' disabled') + '>' + (ok ? '領取' : wait) + '</button>'; }
  window.ZGuild.page('quest', {
    op: 'quests', title: '公會任務',
    before: function () { return window.GuildQuest.rep(); }, after: function (rep, j) { sent(rep); window.ZGuild.quest(!j.open ? 0 : j.daily.filter(function (x) { return !x.got && x.n >= x.need; }).length + (!j.all.got && j.daily.every(function (x) { return x.n >= x.need; }) ? 1 : 0) + j.weekly.filter(function (x) { return !x.got && x.mine > 0 && x.n >= x.goal; }).length); },
    html: function (j, h) {
      var done = j.daily.every(function (x) { return x.n >= x.need; }), coin = function (n) { return '<span class="gd-rw">' + h.pic('guild-coin', '貢獻幣', 'coin') + '+' + n + '</span>'; };
      if (!j.open) return h.note('公會 Lv.' + j.need + ' 開放公會任務', '先一起捐獻，讓公會升級吧！');
      return '<h4>今天的個人任務</h4><p class="gd-hint">每天 00:00 重置。學習和戰鬥的次數會自動計算。</p><ul class="gd-quests">' + j.daily.map(function (x) {
        return '<li><div class="q"><b>' + h.esc(x.name) + ' <small>' + x.need + ' ' + x.unit + '</small></b>' + bar(x.n, x.need) + '</div>' + coin(x.coin) + btn(x, x.n >= x.need, 'qday', '未完成') + '</li>';
      }).join('') + '<li class="all"><div class="q"><b>全部完成</b><small>公會經驗 +' + j.all.exp + '</small></div><span class="gd-rw"><img src="assets/cg/icon-ticket.png" alt="星願券">+' + j.all.ticket + '</span>' + coin(j.all.coin) + btn({ id: 'all', got: j.all.got }, done, 'qall', '未完成') + '</li></ul>' +
        '<h4>本週共同任務</h4><p class="gd-hint">全公會一起累積，每週一 00:00 重置。這週的目標以 ' + j.base + ' 人計算，已經鎖定。有參與的成員才能領獎；第一次達成時公會經驗 +' + j.weekRw.exp + '。</p><ul class="gd-quests">' + j.weekly.map(function (x) {
          var ok = x.n >= x.goal; return '<li><div class="q"><b>' + h.esc(x.name) + ' <small>' + x.goal.toLocaleString('en-US') + ' ' + x.unit + '</small></b>' + bar(x.n, x.goal) + '<small>我的貢獻 ' + x.mine.toLocaleString('en-US') + '</small></div>' + coin(j.weekRw.coin) + btn(x, ok && x.mine > 0, 'qweek', ok ? '沒有參與' : '未達成') + '</li>';
        }).join('') + (j.lv < (j.bossLv || 5) ? '<li class="off"><div class="q"><b>魔王討伐令</b><small>公會 Lv.' + (j.bossLv || 5) + ' 開放</small></div></li>' : '') + '</ul>';
    },
    act: function (a, t, h) {
      var j = h.data(), k = t.dataset.k;
      if (a === 'qday') return h.run('questClaim', { item: k, day: j.day }, function (r) { return r.already ? '已經領過了' : '貢獻幣 +' + r.coin; });
      if (a === 'qall') return h.run('questClaim', { item: 'all', day: j.day }, h.test() ? '領取完成（測試模式不發星願券）' : '貢獻幣 +' + j.all.coin + '、星願券 +' + j.all.ticket, true);
      if (a === 'qweek') return h.run('weekClaim', { item: k, week: j.week }, function (r) { return r.already ? '已經領過了' : '貢獻幣 +' + r.coin; });
    }
  });
})();
