/* 星辰公會：排行榜（綜合、學習、活躍、魔王、等級、公會內個人）、每週結算獎勵、公告與快捷訊息。
   分數、名次、獎勵都由 GAS/星語公會排行.gs 計算，這裡只是畫面。 */
(function () {
  'use strict';
  var T = [['score', '綜合'], ['learn', '學習'], ['act', '活躍'], ['boss', '魔王傷害'], ['lv', '等級'], ['in', '公會內'], ['last', '上週結果']];
  var IN = [['con', '貢獻'], ['learn', '學習'], ['boss', '魔王傷害'], ['pet', '守護獸養成']];
  var CUR = [['starCoin', 'assets/cg/cur-coin.png', '金幣'], ['starGem', 'assets/cg/cur-gem.png', '星鑽'], ['wishTicket', 'assets/cg/icon-ticket.png', '星願券'], ['starShard', 'assets/cg/res2-shard.png', '星辰碎片']];
  var tab = 'score', sub = 'con', ex = {}, edit = ''; // ex：另外讀取的清單（lv、in）
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function money(h, x) {
    return '<span class="gb-rw">' + CUR.filter(function (i) { return x[i[0]]; }).map(function (i) { return '<span class="gd-rw"><img src="' + i[1] + '" alt="' + i[2] + '" title="' + i[2] + '">+' + fmt(x[i[0]]) + '</span>'; }).join('') + (x.coin ? '<span class="gd-rw" title="貢獻幣">' + h.pic('guild-coin', '貢獻幣', 'coin') + '+' + fmt(x.coin) + '</span>' : '') + '</span>';
  }
  function nav(L, on, act) { return '<nav class="gd-tabs">' + L.map(function (t) { return '<button type="button" aria-pressed="' + (on === t[0]) + '" data-act="' + act + '" data-k="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav>'; }
  function part(x) { return '學習 ' + fmt(x.learn) + '・活躍 ' + fmt(x.act) + '・魔王 ' + fmt(x.boss) + '・任務 ' + x.quest + '%'; }
  function val(k, x) { return k === 'score' ? x.score + '<small>分</small>' : k === 'learn' ? fmt(x.learn) + '<small>每人平均點數</small>' : k === 'act' ? fmt(x.act) + '<small>每人平均活躍</small>' : fmt(x.boss) + '<small>總傷害</small>'; }
  function row(h, g, no, my, small, v) { return '<li class="' + (g.gid === my ? 'me' : '') + (no && no < 4 ? ' top' + no : '') + '"><b>' + (no || '—') + '</b>' + h.emblem(g.em, g.fr) + '<span>' + h.esc(g.name) + h.cert(g) + '<small>' + small + '</small></span><em>' + v + '</em></li>'; }
  function board(j, h, k) {
    var L = j.rows.filter(function (x) { return x.r[k]; }).sort(function (a, b) { return a.r[k] - b.r[k]; }), m = j.mine, w = j.w, sum = w.learn + w.act + w.boss + w.quest || 1, pc = function (n) { return Math.round(n / sum * 100) + '%'; };
    var why = j.off ? '你的公會目前不參加排行。' : !m ? '你的公會這週還沒有紀錄，成員學習後就會出現。' : k === 'score' && m.n < j.min ? '你的公會這週有 ' + m.n + ' 位有效成員，要 ' + j.min + ' 位以上才會排綜合名次。' : !m.r[k] ? '你的公會這一項還沒有分數。' : '你的公會目前第 ' + m.r[k] + ' 名。';
    return '<p class="gd-sum">' + why + '<small>' + (k === 'score' ? '學習 ' + pc(w.learn) + '、活躍 ' + pc(w.act) + '、公會魔王 ' + pc(w.boss) + '、共同任務 ' + pc(w.quest) + '。每一項都和這週最好的公會比較。' : k === 'learn' ? '單字 ' + j.pt.word + ' 點、文法關卡 ' + j.pt.grammar + ' 點、閱讀 ' + j.pt.read + ' 點、發音 ' + j.pt.pron + ' 點，每人每週最多算 ' + fmt(j.cap) + ' 點，再用有效成員平均。' : k === 'act' ? '這週有上線的成員平均活躍值，人數多不會比較有利。' : '這週全公會對公會魔王造成的傷害。') + '</small></p>' +
      (L.length ? '<ol class="gd-rank gk-rank">' + L.map(function (g) { return row(h, g, g.r[k], j.gid, 'Lv.' + g.lv + '・有效成員 ' + g.n + ' 位' + (k === 'score' ? '<br>' + part(g) : ''), val(k, g)); }).join('') + '</ol>' : h.note('這週還沒有公會上榜', '開始學習和完成公會任務，就會出現在這裡')) + '<p class="gd-hint">平均時至少除以 ' + j.floor + ' 人。成員學習後最多 20 分鐘更新，每週一重新開始。</p>';
  }
  function level(h, j) {
    var L = ex.lv; if (!L) return h.note('讀取排行中…'); if (L.err) return h.note(L.err, '請換一個分頁再試一次');
    return L.length ? '<ol class="gd-rank gk-rank">' + L.map(function (g, i) { return row(h, g, i + 1, h.gid(), '會長 ' + h.esc(g.lead) + '・成員 ' + g.n + '/' + g.cap, 'Lv.' + g.lv); }).join('') + '</ol><p class="gd-hint">依公會等級與經驗排序，約每分鐘更新。</p>' : h.note('還沒有公會上榜');
  }
  function inside(h) {
    var X = ex.in; if (!X) return h.note('讀取排行中…'); if (X.err) return h.note(X.err, '請換一個分頁再試一次'); var L = X[sub], me = h.uid();
    return nav(IN, sub, 'rsub') + (L.length ? '<ol class="gd-rank">' + L.map(function (x, i) { return '<li class="' + (x.uid === me ? 'me' : '') + '"><b>' + (i + 1) + '</b><span>' + h.esc(x.cn) + '<small>' + (sub === 'con' ? '這週 ' + fmt(x.s) : sub === 'learn' ? '這週登入 ' + x.s + ' 天' : sub === 'boss' ? '這週的有效傷害' : '累積養成經驗') + '</small></span><em>' + fmt(x.v) + (sub === 'learn' ? '<small>點</small>' : '') + '</em></li>'; }).join('') + '</ol>' : h.note('目前沒有紀錄')) + '<p class="gd-hint">只有公會成員看得到。' + (sub === 'con' ? '依加入這個公會後的總貢獻排序。' : sub === 'pet' ? '依累積養成經驗排序。' : '每週一重新計算。') + '</p>';
  }
  function last(j, h) {
    var S = j.last, m = S.mine, d = S.due, box = '';
    if (S.wait) return h.note('上週的排行還沒結算', '每週一 01:05 以後結算，請稍後再來') + prize(j, h);
    if (d) { var r = j.rw[d.no <= 3 ? d.no - 1 : 3]; box = '<div class="gb-due"><div><b>上週綜合排行第 ' + d.no + ' 名！</b><small>' + (d.got ? '獎勵已經領取' : '這週日結束前可以領' + (h.test() ? '（測試模式只發貢獻幣）' : '')) + '</small>' + money(h, r.rw) + '</div>' + (d.got ? '<span class="gd-got">✓ 已領取</span>' : '<button type="button" class="gd-btn" data-act="rclaim" data-k="' + S.week + '">領取</button>') + '</div>'; }
    else if (m && m.r.score <= 10) box = '<p class="gd-warn">公會上週第 ' + m.r.score + ' 名。你上週在這個公會的活躍值是 ' + S.act + '，要 ' + j.need + ' 才能領獎，這週再加油！</p>';
    return box + '<h4>' + S.week.slice(5).replace('-', '/') + ' 那一週的綜合排行</h4>' + (S.rows.length ? '<ol class="gd-rank gk-rank">' + S.rows.map(function (g) { return row(h, g, g.r.score, j.gid, '有效成員 ' + g.n + ' 位<br>' + part(g), g.score + '<small>分</small>'); }).join('') + '</ol>' : '<p class="gd-hint">上週沒有公會上榜。</p>') + (m && m.r.score > 10 ? '<p class="gd-hint">你的公會第 ' + m.r.score + ' 名（' + m.score + ' 分）。</p>' : '') + prize(j, h);
  }
  function prize(j, h) { return '<h4>每週獎勵</h4><ul class="gd-quests">' + j.rw.map(function (x) { return '<li><div class="q"><b>' + x.n + '</b></div>' + money(h, x.rw) + '</li>'; }).join('') + '</ul><p class="gd-hint">上週在公會的活躍值到 ' + j.need + ' 的成員都可以領。領到第 1 名獎勵會得到稱號「星辰公會之王」。</p>'; }
  function more(h) {
    var op = { lv: 'list', in: 'rankIn' }[tab], k = tab; if (!op || ex[k]) return;
    h.call(op).then(function (j) { ex[k] = j.list; h.paint(); }, function (e) { ex[k] = { err: e.message }; h.paint(); delete ex[k]; });
  }
  window.ZGuild.page('ranking', {
    op: 'ranking', title: '公會排行榜', leave: function () { tab = 'score'; ex = {}; },
    shown: function (j, h) { ex = {}; if (j.none) tab = 'lv'; else if (j.last.due && !j.last.due.got) tab = 'last'; if (h.data()) h.paint(); more(h); },
    html: function (j, h) { if (j.none) return level(h, j); return nav(T.map(function (t) { return t[0] === 'last' && j.last.due && !j.last.due.got ? [t[0], t[1] + ' <i>1</i>'] : t; }), tab, 'rtab') + (tab === 'lv' ? level(h, j) : tab === 'in' ? inside(h) : tab === 'last' ? last(j, h) : board(j, h, tab)); },
    act: function (a, t, h) {
      if (a === 'rtab') { tab = t.dataset.k; h.paint(); return more(h); } if (a === 'rsub') { sub = t.dataset.k; return h.paint(); }
      if (a === 'rclaim') return h.run('rankClaim', { week: t.dataset.k }, function (r) { return r.already ? '已經領過了' : h.test() ? '貢獻幣 +' + r.coin + '（測試模式不發其他獎勵）' : '第 ' + r.no + ' 名的獎勵已經入帳！'; }, true);
    }
  });

  /* ----- 公告與快捷訊息 ----- */
  window.ZGuild.page('notice', {
    op: 'notices', title: '公會公告', leave: function () { edit = ''; },
    html: function (j, h) {
      var e = edit && j.list.filter(function (x) { return x.id === edit; })[0], full = !e && j.list.length >= j.max;
      return (j.list.length ? '<ul class="gk-notes">' + j.list.map(function (x) {
        return '<li><p class="gd-paper">' + (x.pin ? '<b class="gk-pin">置頂</b>' : '') + h.esc(x.txt) + '</p><p class="gd-hint">' + (x.by ? h.esc(x.by) + '・' : '') + h.when(x.t) + '</p>' + (j.can ? '<div class="gd-acts"><button type="button" class="gd-btn dim" data-act="npin" data-k="' + x.id + '">' + (x.pin ? '取消置頂' : '置頂') + '</button><button type="button" class="gd-btn dim" data-act="nedit" data-k="' + x.id + '">編輯</button><button type="button" class="gd-btn dim" data-act="ndel" data-k="' + x.id + '">刪除</button></div>' : '') + '</li>';
      }).join('') + '</ul>' : h.note('還沒有公告')) +
        (j.can ? '<h4>' + (e ? '編輯公告' : '發布新公告') + '</h4>' + (full ? '<p class="gd-hint">已經有 ' + j.max + ' 則公告，請先刪除舊的。</p>' : '<textarea class="gd-nt" maxlength="200" rows="4" aria-label="公告內容" placeholder="寫給成員的公告（最多 200 字）">' + (e ? h.esc(e.txt) : '') + '</textarea><div class="gd-acts">' + (e ? '<button type="button" class="gd-btn dim" data-act="ncancel">取消編輯</button>' : '') + '<button type="button" class="gd-btn" data-act="nsave">' + (e ? '儲存' : '發布公告') + '</button></div>') : '') +
        '<h4>快捷訊息</h4><p class="gd-hint">今天還可以傳 ' + j.left + ' 次。</p><div class="gk-quick">' + j.quick.map(function (x, i) { return '<button type="button" class="gd-btn dim" data-act="say" data-k="' + i + '"' + (j.left ? '' : ' disabled') + '>' + h.esc(x) + '</button>'; }).join('') + '</div>' +
        (j.says.length ? '<ul class="gd-logs">' + j.says.map(function (x) { return '<li><span><em>' + h.esc(x.cn) + '</em> ' + h.esc(x.txt) + '</span><time>' + h.when(x.t) + '</time></li>'; }).join('') + '</ul>' : '<p class="gd-hint">還沒有人傳訊息，先跟大家打聲招呼吧！</p>');
    },
    act: function (a, t, h) {
      var j = h.data(), k = t.dataset.k, x = j.list.filter(function (y) { return y.id === k; })[0], box = document.querySelector('.gd-nt');
      if (a === 'nedit') { edit = k; h.paint(); box = document.querySelector('.gd-nt'); return box && (box.focus(), box.scrollIntoView({ block: 'center' })); } if (a === 'ncancel') { edit = ''; return h.paint(); }
      if (a === 'nsave') { var v = box.value.trim(), id = edit; if (!v) return h.toast('請先寫公告內容'); return h.run('notice', id ? { id: id, text: v } : { text: v }, id ? '公告已修改' : '公告已發布').then(function (r) { if (r.ok) { edit = ''; h.paint(); } else { var b = document.querySelector('.gd-nt'); if (b && !b.value.trim()) b.value = v; } }); }
      if (a === 'npin') return h.run('notice', { id: k, text: x.txt, pin: !x.pin }, x.pin ? '已取消置頂' : '已置頂，大廳會顯示這一則');
      if (a === 'ndel') return h.ask('刪除這則公告？', x.txt.slice(0, 40), '刪除', function () { return h.run('noticeDel', { id: k }, '公告已刪除'); }, true);
      if (a === 'say') return h.busy(h.call('say', { k: +k })).then(function () { h.toast('訊息已送出'); return h.reload(); }, function (e) { h.toast(e.message); });
    }
  });
})();
