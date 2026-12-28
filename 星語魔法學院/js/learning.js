/* 星語魔法學院：我的學習（第 1 階段：學習總覽、今日學習計畫、學習紀錄、錯題訂正、小測驗、發音與文法小練習）
 * 今日計畫和首頁「今日任務」共用 window.DailyTasks 的同一份每日狀態。
 * 獎勵：雲端模式由雲端 dailyClaim 發放（每天每項只能領一次、寶箱要先領完 5 項），本機模式直接加進錢包。
 * 學習紀錄：zodiac_learn_<帳號>（每天的有效學習秒數、答題數、答對數、新學單字），會跟著存檔上傳。
 * 發音：只用瀏覽器的語音合成與語音辨識，不錄音、不存任何聲音。 */
(function () {
  'use strict';
  function A() { return window.ASTRA; }
  function DT() { return window.DailyTasks; }
  function user() { return A() && A().user ? A().user() : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function toast(t) { if (A() && A().toast) A().toast(t); }
  function fmt(n) { return Math.round(n || 0).toLocaleString(); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function cloudOn() { return !!(A() && A().cloud && (typeof A().cloud.on === 'function' ? A().cloud.on() : A().cloud.on)); }
  var IMG = 'assets/learn/';

  /* ---------- 今日學習計畫 ---------- */
  var PLAN = [
    { k: 'word', name: '單字練習', goal: 10, unit: '個單字', coin: 200, ico: 'ar-vocab', tip: '在單字冒險答對 10 個單字' },
    { k: 'grammar', name: '文法／閱讀', goal: 1, unit: '關', coin: 200, ico: 'ar-grammar', tip: '完成 1 關文法小練習（5 題），或讀完 1 篇閱讀探索' },
    { k: 'pron', name: '發音練習', goal: 5, unit: '個單字', coin: 150, ico: 'ar-pron', tip: '跟著唸 5 個單字，每個唸 3 次' },
    { k: 'quiz', name: '小測驗', goal: 1, unit: '次通過', coin: 300, ico: 'm-quiz', tip: '10 題小測驗答對 8 題（80 分）以上' },
    { k: 'wrong', name: '錯題訂正', goal: 5, unit: '題', coin: 150, ico: 'm-time', tip: '訂正或複習錯題本裡的單字 5 題' }
  ];
  var CHEST = { coin: 500, gem: 10 };
  function planOf(k) { return PLAN.filter(function (p) { return p.k === k; })[0]; }
  function st() { return DT() ? DT().state() : { claim: {} }; }
  function cnt(k, s) { s = s || st(); return DT() ? Math.min(planOf(k).goal, DT().count(s, k)) : 0; }
  function done(k, s) { return cnt(k, s) >= planOf(k).goal; }

  /* ---------- 學習紀錄 ---------- */
  function lkey() { return 'zodiac_learn_' + user(); }
  function today() { return DT() && DT().day ? DT().day() : new Date().toISOString().slice(0, 10); }
  function dayOf(t) { var d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function logRead() { var L = jget(lkey()) || {}; if (!L.days || typeof L.days !== 'object') L.days = {}; return L; }
  function logSave(L) {
    var ks = Object.keys(L.days).sort(); while (ks.length > 120) delete L.days[ks.shift()]; // 保留最近 120 天
    jset(lkey(), L);
  }
  function dayRec(L, d) { return L.days[d] = L.days[d] || { sec: 0, ask: 0, ok: 0, nw: 0 }; }
  var lastAns = 0;
  function ans(ok, isNew) { // 每答一題：有效學習時間＝和上一題的間隔（最多 45 秒；隔太久重新開始算 8 秒）
    if (!user() || !DT()) return;
    var now = Date.now(), gap = now - lastAns, sec = lastAns && gap < 180000 ? Math.min(gap, 45000) / 1000 : 8;
    lastAns = now;
    var L = logRead(), d = dayRec(L, today());
    d.sec = Math.round((d.sec + sec) * 10) / 10; d.ask++; if (ok) d.ok++; if (isNew) d.nw++;
    logSave(L); DT().time(sec);
  }
  function addTime(sec) { // 有聲書：真的播放或讀完一句的秒數（由 audiobook.js 計算，已限制重複和掛機）
    sec = Math.max(0, Math.min(60, +sec || 0)); if (!sec || !user() || !DT()) return; var L = logRead(), d = dayRec(L, today()); d.sec = Math.round((d.sec + sec) * 10) / 10; logSave(L); DT().time(sec);
  }
  function setLast(k, label) { if (!user()) return; var L = logRead(); L.last = { k: k, label: label, at: Date.now() }; logSave(L); }
  function noteTasks() { // 每天完成幾項計畫（學習紀錄用）
    if (!user() || !DT()) return; var L = logRead(), d = dayRec(L, today()), n = PLAN.filter(function (p) { return done(p.k); }).length;
    if (d.tk !== n) { d.tk = n; logSave(L); }
  }
  function streak(L) { // 連續學習天數：一天答 10 題以上算有學習；今天還沒學就從昨天往回算
    var n = 0, t = new Date(); t.setHours(12, 0, 0, 0);
    var ok = function (d) { var r = L.days[dayOf(d)]; return r && r.ask >= 10; };
    if (!ok(t)) t = new Date(t.getTime() - 864e5);
    while (ok(t) && n < 400) { n++; t = new Date(t.getTime() - 864e5); }
    return n;
  }
  function lastDays(L, n) { var out = [], t = new Date(); t.setHours(12, 0, 0, 0); for (var i = n - 1; i >= 0; i--) { var d = dayOf(t.getTime() - i * 864e5); out.push({ d: d, r: L.days[d] || { sec: 0, ask: 0, ok: 0, nw: 0 } }); } return out; }

  /* ---------- 單字資料（和單字冒險同一份） ---------- */
  var BY = null;
  var LV_NAME = ['尚未學習', '初次認識', '基礎記憶', '聽力熟悉', '拼字熟悉', '完全掌握'];
  function bank() { return window.WORDBANK || []; }
  function by() { if (!BY || BY.n !== bank().length) { BY = { n: bank().length, m: {} }; bank().forEach(function (w) { BY.m[w.id] = w; }); } return BY.m; }
  function zhOf(w) { return (w.s || []).map(function (s) { return s[1]; }).join('；'); }
  function words() { return window.CG && CG.learn ? CG.learn.words() : (jget('zodiac_cg_words_' + user()) || {}); }
  function lvOf(id) { return window.CG && CG.learn ? CG.learn.level(id) : 0; }
  function bookOf(id) { return window.CG && CG.learn && CG.learn.book ? CG.learn.book(id) : null; }
  function bookAll() { var W = words(), m = by(), out = []; Object.keys(W).forEach(function (id) { if (!m[id]) return; var mb = bookOf(id); if (mb) out.push({ id: id, mb: mb }); }); return out; }
  function wrongIds() { var now = Date.now(); return bookAll().filter(function (x) { return !x.mb.done && x.mb.due <= now; }).sort(function (a, b) { return a.mb.s - b.mb.s || a.mb.due - b.mb.due; }).map(function (x) { return x.id; }); } // 今天要做：待訂正＋到期複習
  function reviewIds(n) { // 需要複習：先錯題，再到期、熟練度低的字
    var W = words(), m = by(), now = Date.now(), wr = wrongIds();
    var due = Object.keys(W).filter(function (id) { return m[id] && wr.indexOf(id) < 0 && W[id].due <= now && lvOf(id) < 5; }).sort(function (a, b) { return lvOf(a) - lvOf(b) || W[a].due - W[b].due; });
    return wr.concat(due).slice(0, n);
  }
  function pool(n) { // 出題用：學過的字（不夠就從第 1、2 關補）
    var m = by(), ids = Object.keys(words()).filter(function (id) { return m[id]; });
    if (ids.length < n) (window.STAGES || []).slice(0, 3).forEach(function (s) { s.words.forEach(function (id) { if (m[id] && ids.indexOf(id) < 0) ids.push(id); }); });
    return shuffle(ids);
  }
  function mastery() { var c = [0, 0, 0, 0, 0, 0], W = words(), m = by(); Object.keys(W).forEach(function (id) { if (m[id]) c[lvOf(id)]++; }); return c; }
  /* 好聽的發音：沒有自己選聲音時，自動挑這台裝置上最自然的英文聲音（Edge 的 Natural、Chrome 的 Google、Apple 的 Premium／Enhanced 優先；不用搞笑或機器人聲） */
  var ZV = (function () {
    var BAD = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley|Novelty/i;
    function score(v) {
      if (!v || !/^en[-_]/i.test(v.lang)) return -1; var n = v.name || '', s = 1;
      if (BAD.test(n)) return 0;
      if (/Natural|Neural/i.test(n)) s += 60; if (/Premium|Enhanced/i.test(n)) s += 55; if (/^Google/i.test(n)) s += 40; if (/Online/i.test(n)) s += 10;
      if (/Aria|Jenny|Ava|Emma|Michelle|Samantha|Allison|Zoe|Susan|Libby|Sonia|Ana\b/i.test(n)) s += 12;
      if (/^en[-_]US/i.test(v.lang)) s += 8; else if (/^en[-_]GB/i.test(v.lang)) s += 5;
      return s;
    }
    function list() { try { return (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter(function (v) { return score(v) > 0; }).sort(function (a, b) { return score(b) - score(a); }); } catch (e) { return []; } }
    function best() { var l = list(); return l.length && score(l[0]) > 0 ? l[0] : null; }
    function find(key) { if (!key) return null; var vv = String(key).split('|'); return list().filter(function (x) { return x.name === vv[0] && x.lang === vv[1]; })[0] || null; }
    function bestAcc(acc) { var re = acc === 'gb' ? /^en[-_]GB/i : /^en[-_]US/i; return list().filter(function (v) { return re.test(v.lang); })[0] || null; }
    function apply(u, key, acc) { // key：玩家自己選的聲音（名稱|語言）；沒有選或這台裝置沒有就用這個口音（美式／英式）最好聽的
      var v = find(key) || (acc ? bestAcc(acc) : null) || best(); if (v) { u.voice = v; u.lang = v.lang; } return v;
    }
    try { if (window.speechSynthesis) { speechSynthesis.getVoices(); if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', function () { }); } } catch (e) { }
    return { score: score, list: list, best: best, bestAcc: bestAcc, apply: apply, good: function (v) { return score(v) >= 45; } };
  })();
  window.ZVoice = { list: ZV.list, best: ZV.best, good: ZV.good, apply: function (u) { var c = null; try { c = user() ? pSet() : null; } catch (e) { } return ZV.apply(u, c ? c.voice : '', c ? c.acc : ''); } };
  function say(text, slow) {
    if (!window.speechSynthesis) return toast('這個瀏覽器不支援語音播放');
    try {
      speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(String(text).replace(/\(.*?\)/g, '').replace(/\s*\/\s*/g, ' or ')), cfg = user() ? pSet() : { speed: 1, voice: '', acc: '' };
      u.lang = 'en-US'; u.rate = slow ? .55 : Math.max(.4, .9 * cfg.speed); // 播放速度：0.5／0.75／1／1.25 倍
      ZV.apply(u, cfg.voice, cfg.acc);
      speechSynthesis.speak(u);
    } catch (e) { }
  }

  /* ---------- 文法小練習題庫（國小～國一） ---------- */
  var GRAM = [
    ['She ___ a blue book.', 'has', 'have', 'are', '主詞是 she（第三人稱單數），用 has。'],
    ['The cats ___ sleeping.', 'are', 'is', 'am', 'cats 是複數，be 動詞用 are。'],
    ['I ___ a student.', 'am', 'is', 'are', 'I 搭配 am。'],
    ['He ___ to school every day.', 'walks', 'walk', 'walking', '現在簡單式，主詞 he 動詞要加 s。'],
    ['We ___ at home yesterday.', 'were', 'are', 'was', 'yesterday 是過去，we 用 were。'],
    ['I saw ___ owl.', 'an', 'a', 'two', 'owl 是母音開頭，用 an。'],
    ['There ___ three apples on the table.', 'are', 'is', 'am', 'three apples 是複數，用 there are。'],
    ['There ___ a dog under the tree.', 'is', 'are', 'be', 'a dog 是單數，用 there is。'],
    ['My brother ___ like carrots.', "doesn't", "don't", "isn't", '一般動詞的否定：主詞第三人稱單數用 doesn\'t。'],
    ['___ you like ice cream?', 'Do', 'Does', 'Are', '主詞 you，一般動詞問句用 Do。'],
    ['___ your sister play the piano?', 'Does', 'Do', 'Is', '主詞 your sister 是第三人稱單數，用 Does。'],
    ['Look! The baby ___ .', 'is crying', 'cries', 'cry', 'Look! 表示正在發生，用現在進行式 is + V-ing。'],
    ['They ___ soccer now.', 'are playing', 'play', 'plays', 'now 表示現在正在做，用 are playing。'],
    ['I ___ my homework last night.', 'did', 'do', 'does', 'last night 是過去，用過去式 did。'],
    ['She ___ a movie yesterday.', 'watched', 'watches', 'watch', 'yesterday 用過去式，watch → watched。'],
    ['This is ___ pencil. It is mine.', 'my', 'me', 'I', '名詞前面用所有格 my。'],
    ['Tom is tall. ___ is my friend.', 'He', 'Him', 'His', '當主詞用 He。'],
    ['Please give ___ the ball.', 'me', 'I', 'my', '動詞後面當受詞用 me。'],
    ['These books are ___ .', 'ours', 'our', 'us', '句尾單獨使用要用所有格代名詞 ours。'],
    ['An elephant is ___ than a dog.', 'bigger', 'big', 'biggest', '兩者比較用比較級 bigger（than）。'],
    ['Amy is the ___ girl in our class.', 'tallest', 'taller', 'tall', 'the + 最高級，tallest。'],
    ['I get up ___ seven o\'clock.', 'at', 'in', 'on', '幾點鐘用 at。'],
    ['My birthday is ___ May.', 'in', 'on', 'at', '月份用 in。'],
    ['We have English ___ Monday.', 'on', 'in', 'at', '星期用 on。'],
    ['The cat is ___ the box. (在箱子裡)', 'in', 'on', 'under', '在……裡面用 in。'],
    ['I have two ___ .', 'boxes', 'boxs', 'box', 'box 的複數加 es：boxes。'],
    ['There are five ___ in the zoo.', 'monkeys', 'monkey', 'monkeies', 'monkey 母音 + y，直接加 s。'],
    ['How ___ apples do you want?', 'many', 'much', 'old', '可數名詞問數量用 How many。'],
    ['How ___ is this T-shirt? It\'s 200 dollars.', 'much', 'many', 'old', '問價錢用 How much。'],
    ['___ is your bag? It\'s on the desk.', 'Where', 'What', 'Who', '回答地點，用 Where 問。'],
    ['___ is that girl? She is my cousin.', 'Who', 'What', 'Where', '問人是誰用 Who。'],
    ['I can ___ a bike.', 'ride', 'rides', 'riding', '助動詞 can 後面接原形動詞。'],
    ['She will ___ to Taipei tomorrow.', 'go', 'goes', 'went', 'will 後面接原形動詞。'],
    ['Let\'s ___ to the park.', 'go', 'going', 'goes', 'Let\'s 後面接原形動詞。'],
    ['I like ___ books.', 'reading', 'read', 'reads', 'like 後面可以接 V-ing。'],
    ['He is good at ___ .', 'swimming', 'swim', 'swims', '介系詞 at 後面接 V-ing。'],
    ['___ quiet, please.', 'Be', 'Is', 'Are', '祈使句用原形，Be quiet。'],
    ['Don\'t ___ in the classroom.', 'run', 'runs', 'running', 'Don\'t 後面接原形動詞。'],
    ['She ___ TV every night.', 'watches', 'watch', 'watchs', 'watch 字尾 ch，第三人稱單數加 es。'],
    ['Ben and I ___ good friends.', 'are', 'am', 'is', 'Ben and I 是複數，用 are。']
  ];

  /* ===== 課程與正式測驗：共用規則（learning.js 和雲端 GAS 用完全相同的程式碼，單元內容才會一致） ===== */
  var CRS_TERMS = ['三上', '三下', '四上', '四下', '五上', '五下', '六上', '六下', '七上', '七下', '八上', '八下', '九上'];
  var CRS_RW = { C: [0, 0], B: [300, 0], A: [500, 3], S: [800, 6], SSS: [1000, 10] }; // 每個單元各評等的獎勵 [金幣, 星鑽]：只發一次，之後考到更好的評等補發差額
  var CRS_ORD = ['C', 'B', 'A', 'S', 'SSS'], CRS_N = 20, CRS_PASS = 80, CRS_MIN = 40; // 每次 20 題、80 分及格、作答時間 40 分鐘
  function crsLevels() { // 英文能力認證：基礎級 1–8（國小 400 字）、成長級 1–10（國中前 600 字）、進階級（國中最後 200 字）
    var o = [], i;
    for (i = 1; i <= 8; i++) o.push({ id: 'b' + i, name: '基礎級 ' + i, lv: 'elem', from: (i - 1) * 50 + 1, to: i * 50, size: 10 });
    for (i = 1; i <= 10; i++) o.push({ id: 'g' + i, name: '成長級 ' + i, lv: 'junior', from: (i - 1) * 60 + 1, to: i * 60, size: 10 });
    o.push({ id: 'a', name: '進階級', lv: 'junior', from: 601, to: 800, size: 20, adv: true });
    return o;
  }
  function crsUnits(B) { // B：{ words: [{id, lv, n, term, lesson, off}], stages: [{stage, lv, words}] } → 全部單元 [{id, c, g, name, ids, adv}]
    var out = [], live = B.words.filter(function (w) { return !w.off && w.n; });
    crsLevels().forEach(function (L) {
      var ids = live.filter(function (w) { return w.lv === L.lv && w.n >= L.from && w.n <= L.to; }).sort(function (a, b) { return a.n - b.n; }).map(function (w) { return w.id; });
      for (var i = 0, u = 1; i < ids.length; i += L.size, u++) out.push({ id: L.id + '-' + u, c: 'cert', g: L.id, name: L.name + '・第 ' + u + ' 單元', ids: ids.slice(i, i + L.size), adv: !!L.adv });
    });
    CRS_TERMS.forEach(function (t) { // 學校課程：依學期和課次；太少字（不到 5 個）的課和下一課合在一起
      var byL = {}, ls = [], groups = [], cur = null;
      live.forEach(function (w) { if (w.term !== t) return; if (!byL[w.lesson]) { byL[w.lesson] = []; ls.push(+w.lesson); } byL[w.lesson].push(w); });
      ls.sort(function (a, b) { return a - b; });
      ls.forEach(function (l) { if (!cur) cur = { ls: [], ws: [] }; cur.ls.push(l); cur.ws = cur.ws.concat(byL[l]); if (cur.ws.length >= 5) { groups.push(cur); cur = null; } });
      if (cur) { if (groups.length) { var g = groups[groups.length - 1]; g.ls = g.ls.concat(cur.ls); g.ws = g.ws.concat(cur.ws); } else groups.push(cur); }
      groups.forEach(function (g) {
        var a = g.ls[0], z = g.ls[g.ls.length - 1];
        out.push({ id: 's-' + t + '-' + a, c: 'school', g: t, name: t + '・Lesson ' + (a === z ? a : a + '–' + z), ids: g.ws.sort(function (x, y) { return x.n - y.n; }).map(function (w) { return w.id; }), adv: false });
      });
    });
    B.stages.forEach(function (s) { out.push({ id: 'f-' + s.stage, c: 'free', g: s.lv || '', name: '單字冒險・第 ' + s.stage + ' 關', ids: s.words.slice(), adv: false }); }); // 自由學習：自己選單字冒險的關卡
    return out;
  }
  function crsShuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function crsSpellOk(w) { return !!w.spell && /^[a-zA-Z][a-zA-Z' .-]*$/.test(w.ans) && w.ans.length <= 16; }
  function crsNorm(t) { return String(t == null ? '' : t).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim(); }
  function crsGradeOf(score) { return score >= 100 ? 'SSS' : score >= 95 ? 'S' : score >= 90 ? 'A' : score >= CRS_PASS ? 'B' : 'C'; }
  function crsQuiz(unit, list, by) { // 出 20 題正式測驗：英選中、中選英、拼字（進階級拼字比較多）。回傳的 a 是答案，雲端不會傳給玩家
    var ids = unit.ids.filter(function (id) { return by[id] && !by[id].off; }), order = [], qs = [];
    if (!ids.length) return [];
    while (order.length < CRS_N) order = order.concat(crsShuffle(ids));
    var T = unit.adv ? ['spell', 'e2z', 'spell', 'z2e'] : ['e2z', 'z2e', 'spell'];
    for (var i = 0; i < CRS_N; i++) {
      var w = by[order[i]], t = T[(i + Math.floor(i / ids.length)) % T.length];
      if (t === 'spell' && !crsSpellOk(w)) t = i % 2 ? 'e2z' : 'z2e';
      if (t === 'spell') { qs.push({ id: w.id, t: t, q: w.zh, pat: w.ans.charAt(0) + w.ans.slice(1).replace(/[a-zA-Z]/g, '_'), a: w.ans }); continue; }
      var key = t === 'e2z' ? 'zh' : 'en', seen = {}, opts = [w[key]];
      seen[w[key]] = 1;
      crsShuffle(list.filter(function (x) { return x.id !== w.id && x.lv === w.lv && !x.off && x.en !== w.en && x.zh !== w.zh; })).some(function (x) {
        if (!seen[x[key]]) { seen[x[key]] = 1; opts.push(x[key]); } return opts.length >= 4;
      });
      qs.push({ id: w.id, t: t, q: t === 'e2z' ? w.en : w.zh, o: crsShuffle(opts), a: w[key] });
    }
    return qs;
  }
  function crsGrade(qs, ans) { // 改考卷：回傳分數、評等、每題對錯
    var ok = 0, rv = qs.map(function (q, i) {
      var y = ans && ans[i] != null ? String(ans[i]).slice(0, 60) : '', r = q.t === 'spell' ? crsNorm(y) === crsNorm(q.a) && y !== '' : y === q.a;
      if (r) ok++;
      return { id: q.id, t: q.t, q: q.q, y: y, a: q.a, ok: r };
    });
    var score = qs.length ? Math.round(ok / qs.length * 100) : 0;
    return { ok: ok, n: qs.length, score: score, grade: crsGradeOf(score), pass: score >= CRS_PASS, rv: rv };
  }
  function crsPay(paid, grade) { // 這次評等比已經領過的好：補發差額
    var a = CRS_RW[paid] || CRS_RW.C, b = CRS_RW[grade] || CRS_RW.C;
    return CRS_ORD.indexOf(grade) > CRS_ORD.indexOf(paid || 'C') ? [Math.max(0, b[0] - a[0]), Math.max(0, b[1] - a[1])] : [0, 0];
  }
  /* ===== 共用規則結束 ===== */
  /* ---------- 雲端交易（和卡牌遊戲同一套：交易編號只執行一次） ---------- */
  function tx(action, data) {
    data.txid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    var c = A().cloud, send = function () { return c.api(action, data); };
    var pend = c.pending ? c.pending() : null; if (pend) data.push = pend;
    return Promise.resolve(pend ? null : c.flush && c.flush()).catch(function () { }).then(function () { return send().catch(send); })
      .then(function (j) {
        if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應，請稍後再試');
        if (j.wallet) c.setWallet(j.wallet, j.at);
        return j;
      }, function (e) { if (pend && c.later) c.later(); throw new Error(/過期|日期/.test(String(e && e.message)) ? e.message : '連不上雲端，請確認網路後再試一次'); });
  }
  var busy = {};
  function claim(k) {
    var s = st(); if (!DT() || s.claim[k] || busy[k]) return;
    var chest = k === 'chest';
    if (chest ? !PLAN.every(function (p) { return s.claim[p.k]; }) : !done(k, s)) return toast(chest ? '先完成並領取 5 項任務獎勵，才能打開寶箱' : '還沒完成這項任務');
    var rw = chest ? [CHEST.coin, CHEST.gem] : [planOf(k).coin, 0];
    if (!cloudOn() && window.ZT && ZT.boost) rw = [ZT.boost(rw[0], k === 'word' ? ['dailyCoin', 'lcoin', 'wordCoin'] : ['dailyCoin', 'lcoin']), rw[1]]; // 本機預覽：稱號金幣加成（雲端模式由雲端算）
    busy[k] = 1; paint();
    var p = cloudOn() ? tx('dailyClaim', { item: k, day: today() }).then(function (j) { return { rw: j.rw || rw, already: j.already }; })
      : Promise.resolve().then(function () { A().wallet.add('starCoin', rw[0], '每日學習計畫'); if (rw[1]) A().wallet.add('starGem', rw[1], '每日學習計畫'); return { rw: rw }; });
    p.then(function (r) {
      DT().claimed(k);
      if (r.already) toast('今天已經領過這個獎勵了');
      else popReward(chest ? '今日學習寶箱' : planOf(k).name + ' 完成', r.rw);
    }).catch(function (e) { toast('⚠️ ' + e.message); }).then(function () { busy[k] = 0; paint(); });
  }
  function syncClaims() { // 換裝置時：從雲端讀今天已經領過哪些
    if (!cloudOn() || !user()) return;
    A().cloud.api('dailyInfo', {}).then(function (j) {
      if (!j || !j.success || j.day !== today()) return;
      var s = st(); (j.claimed || []).forEach(function (k) { if (!s.claim[k]) DT().claimed(k); }); paint();
    }).catch(function () { });
  }
  function popReward(title, rw) {
    if (window.AM) AM.fx('reward');
    var el = document.createElement('div'); el.className = 'zl-pop';
    el.innerHTML = '<div class="zl-popc"><img src="' + IMG + 'chest.webp" alt=""><h4>' + esc(title) + '</h4><p>' +
      (rw[0] ? '<span><img src="assets/tower/rw-coin.webp" alt="">金幣 +' + fmt(rw[0]) + '</span>' : '') +
      (rw[1] ? '<span><img src="assets/mail/gem.webp" alt="">星鑽 +' + fmt(rw[1]) + '</span>' : '') + '</p><button type="button">太棒了！</button></div>';
    document.body.appendChild(el);
    el.querySelector('button').onclick = function () { el.remove(); };
    setTimeout(function () { if (el.parentNode) el.remove(); }, 6000);
  }

  /* ---------- 版面 ---------- */
  var V = { view: 'home' };
  var MENU = [['home', 'm-plan', '學習總覽'], ['course', 'ar-grammar', '我的課程'], ['cards', 'ar-vocab', '單字卡'], ['book', 'm-time', '錯題本'], ['quiz', 'm-quiz', '小測驗'], ['pron', 'ar-pron', '發音練習']];
  var MENU2 = [['record', 'assets/learn/hm-bars.webp', '學習紀錄'], ['class', 'assets/learn/hm-shield.webp', '班級任務']];
  var AREAS = [['wq', 'ar-vocab', '單字冒險', '關卡學習單字'], ['grammar', 'ar-grammar', '文法魔法書', '文法小練習'], ['read', 'ar-read', '閱讀探索', '閱讀理解'], ['pron', 'ar-pron', '發音練習', '聽與跟讀'], ['game', 'ar-game', '星辰遊樂園', '休閒小遊戲']];
  function open(view) {
    if (!user()) return toast('請先登入');
    if (window.CG && CG.learn) CG.learn.ready();
    V.view = view === 'wrong' ? 'book' : view || 'home';
    var ov = document.getElementById('zlOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'zlOv'; ov.className = 'zl-ov'; document.body.appendChild(ov); }
    ov.hidden = false; document.body.classList.add('zl-open');
    if (view === 'course') V.cu = '';
    if (view === 'pron' && window.speechSynthesis) try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = function () { if (isOpen() && V.view === 'pron' && !P && !E) paint(); }; } catch (e) { }
    paint(); syncClaims(); syncCourse(); asgSync();
  }
  function close() { micStop(); var ov = document.getElementById('zlOv'); if (ov) { ov.hidden = true; ov.innerHTML = ''; } document.body.classList.remove('zl-open'); }
  function isOpen() { var ov = document.getElementById('zlOv'); return !!(ov && !ov.hidden); }
  function fit() {
    var ov = document.getElementById('zlOv'), stg = ov && ov.querySelector('.zl-stage'); if (!stg) return;
    var w = window.innerWidth, h = window.innerHeight, big = w >= 900 && w / h > 1.2;
    ov.classList.toggle('fit', big);
    var k = big ? Math.min(w / 1920, h / 1080) : 1;
    stg.style.setProperty('--k', k); stg.style.setProperty('--sw', Math.min(2018, Math.round(w / k)) + 'px'); // 寬螢幕：版面跟著加寬一點
  }
  window.addEventListener('resize', fit);
  function wkDay() { var d = new Date(); return (d.getMonth() + 1) + '/' + d.getDate() + '（' + '日一二三四五六'[d.getDay()] + '）'; }
  function paint() {
    var ov = document.getElementById('zlOv'); if (!ov || ov.hidden) return;
    noteTasks(); ov.dataset.au = V.view; // 音樂場景
    var L = logRead(), c = (A().character && A().character()) || {}, lv = window.PlayerLevel && PlayerLevel.get ? PlayerLevel.get() : null;
    var left = '<aside class="zl-l"><div class="zl-me"><div class="zl-avw"><div class="zl-av">' + (c.img ? '<img src="' + esc(c.img) + '" alt="">' : '🧙') + '</div></div><b>' + esc(c.name || user()) + '</b>' +
      (lv && lv.lv ? '<small class="zl-lvn">冒險等級 Lv.' + lv.lv + '</small>' : '') + '<p class="zl-stk"><img src="assets/cg/learn-ic-fire.png" alt="">連續學習 <b>' + streak(L) + '</b> 天</p></div>' +
      '<nav class="zl-menu">' + MENU.map(function (m) { return '<button type="button" data-v="' + m[0] + '" class="' + (V.view === m[0] ? 'on' : '') + '"><img src="' + IMG + m[1] + '.webp" alt="">' + m[2] + (m[0] === 'book' && wrongIds().length ? '<i>' + Math.min(99, wrongIds().length) + '</i>' : '') + '</button>'; }).join('') +
      '<hr>' + MENU2.map(function (m) { return '<button type="button" data-v="' + m[0] + '" class="' + (V.view === m[0] ? 'on' : '') + '"><img src="' + m[1] + '" alt="">' + m[2] + (m[0] === 'class' && agBadge() ? '<i>' + Math.min(99, agBadge()) + '</i>' : '') + '</button>'; }).join('') + '</nav></aside>';
    var wide = { record: recordHtml, cards: cardsHtml, book: bookHtml, course: courseHtml, pron: pronPageHtml, class: classPageHtml }[V.view];
    var body = wide ? wide(L) : '<main class="zl-c">' + centerHtml(L) + '</main><section class="zl-r">' + rightHtml(L) + '</section>';
    ov.innerHTML = '<div class="zl-stage"><header class="zl-hd"><p class="zl-sub">✦ Astra English Academy 星語魔法學院 ✦</p><div class="zl-plq"><img src="' + IMG + 'ar-grammar.webp" alt=""><b>我的學習</b></div><span class="zl-date"><img src="' + IMG + 'hm-cal.webp" alt="">' + wkDay() + '</span>' +
      '<button type="button" class="zl-x" aria-label="關閉">✕</button></header><div class="zl-body' + (wide ? ' rec' : V.view === 'home' ? ' home' : '') + (V.view === 'pron' ? ' pron' : '') + '">' + left + body + '</div></div>';
    bind(ov); fit();
  }
  function centerHtml(L) {
    if (V.view === 'quiz') return quizHtml(L);
    var s = st(), nDone = PLAN.filter(function (p) { return done(p.k, s); }).length, allGot = PLAN.every(function (p) { return s.claim[p.k]; });
    var rows = PLAN.map(function (p) {
      var n = cnt(p.k, s), d = n >= p.goal, got = !!s.claim[p.k], btn;
      if (got) btn = '<span class="zl-got"><img src="' + IMG + 'check.webp" alt="">已領取</span>';
      else if (d) btn = '<button type="button" class="zl-btn gold" data-claim="' + p.k + '"' + (busy[p.k] ? ' disabled' : '') + '>' + (busy[p.k] ? '領取中…' : '領取') + '</button>';
      else btn = '<button type="button" class="zl-btn" data-go="' + p.k + '">前往</button>';
      return '<div class="zl-task' + (d ? ' done' : '') + (got ? ' got' : '') + '"><img class="zl-tico" src="' + IMG + p.ico + '.webp" alt="">' +
        '<div class="zl-tinfo"><b>' + p.name + '<small>' + p.goal + ' ' + p.unit + '</small></b><span class="zl-tip">' + p.tip + '</span>' +
        '<div class="zl-bar"><i style="width:' + Math.round(n / p.goal * 100) + '%"></i><em>' + n + '/' + p.goal + '</em></div></div>' +
        '<span class="zl-rw"><img src="assets/tower/rw-coin.webp" alt="">' + p.coin + '</span>' + btn + '</div>';
    }).join('');
    var chestBtn = s.claim.chest ? '<span class="zl-got"><img src="' + IMG + 'check.webp" alt="">已開啟</span>'
      : '<button type="button" class="zl-btn gold" data-claim="chest"' + (allGot && !busy.chest ? '' : ' disabled') + '>' + (busy.chest ? '開啟中…' : '開啟寶箱') + '</button>';
    var cont = contHtml(L);
    return '<section class="zl-card zl-plan"><h3><img src="' + IMG + 'hm-quill.webp" alt="">今日學習計畫<small>完成 ' + nDone + ' / 5 項　今天有效學習 ' + Math.round((s.sec || 0) / 60) + ' 分鐘</small></h3>' + rows +
      '<div class="zl-chest' + (allGot && !s.claim.chest ? ' can' : '') + (s.claim.chest ? ' got' : '') + '"><img src="' + IMG + 'chest.webp" alt=""><div><b>今日學習寶箱</b><span>完成並領取 5 項任務後開啟</span></div>' +
      '<span class="zl-rw"><img src="assets/tower/rw-coin.webp" alt="">' + CHEST.coin + '</span><span class="zl-rw"><img src="assets/mail/gem.webp" alt="">' + CHEST.gem + '</span>' + chestBtn + '</div></section>' +
      '<div class="zl-row2"><section class="zl-card zl-cont"><h3><img src="' + IMG + 'hm-amulet.webp" alt="">繼續學習' + abChip() + '</h3>' + cont + '</section>' +
      '<section class="zl-card zl-areas"><h3><img src="' + IMG + 'hm-quill.webp" alt="">學習區域</h3><div class="zl-ag">' + AREAS.map(function (a) { return '<button type="button" data-area="' + a[0] + '"><img src="' + IMG + a[1] + '.webp" alt=""><b>' + a[2] + '</b><small>' + a[3] + '</small></button>'; }).join('') + '</div></section></div>';
  }
  function abChip() { // 有聲書圖書館的入口：聽到一半就顯示進度
    var c = window.ZBook && ZBook.cont ? ZBook.cont() : null; if (!window.ZBook) return ''; return '<button type="button" class="zl-abc" data-area="ab" title="有聲書圖書館">🎧 ' + (c && c.id && !c.done ? '續聽 ' + c.pct + '%' : '有聲書') + '</button>';
  }
  function contHtml(L) {
    var pa = agTodo()[0]; // 老師指定的任務優先
    if (pa) return '<div class="zl-cbox"><img src="' + IMG + AG_IC[pa.kind] + '.webp" alt=""><div><small class="zl-agk">📋 老師指定的任務</small><b class="zl-ell">' + esc(pa.title) + '</b><small>' + esc(agDue(pa).replace(/繳交期限 /, '')) + '</small></div></div><button type="button" class="zl-btn big" data-asg="' + pa.id + '">▶ 開始任務</button>';
    var last = L.last, sg = window.CG && CG.learn ? CG.learn.stage() : null, NAME = { read: '閱讀探索', course: '我的課程', wq: '單字冒險', grammar: '文法小練習', pron: '發音練習', psent: '句子跟讀', pair: '聽音辨字', quiz: '小測驗', book: '錯題本複習', review: '單字複習', card: '單字卡練習', ab: '有聲書圖書館' };
    var k = last && NAME[last.k] ? last.k : 'wq', label = k === 'wq' ? (sg ? '單字冒險　第 ' + sg.n + ' 關' : '單字冒險') : last.label || NAME[k];
    var sub = k === 'wq' && sg ? '已通過 ' + sg.cleared + ' / ' + sg.total + ' 關' : last ? '上次學習：' + new Date(last.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '從第一關開始吧！';
    var pct = k === 'wq' && sg ? Math.round(sg.cleared / sg.total * 100) : 0;
    return '<div class="zl-cbox"><img src="' + IMG + ({ read: 'ar-read', course: 'm-report', psent: 'ar-pron', pair: 'ar-pron', wq: 'ar-vocab', grammar: 'ar-grammar', pron: 'ar-pron', quiz: 'm-quiz', book: 'm-time', review: 'm-time', card: 'ar-vocab', ab: 'ar-read' })[k] + '.webp" alt=""><div><b>' + esc(label) + '</b><small>' + esc(sub) + '</small>' +
      (k === 'wq' && sg ? '<div class="zl-bar"><i style="width:' + pct + '%"></i><em>' + pct + '%</em></div>' : '') + '</div></div><button type="button" class="zl-btn big" data-area="' + k + '">▶ 繼續學習</button>';
  }
  function rightHtml(L) {
    var D = lastDays(L, 7), wk = D.reduce(function (a, x) { return a + x.r.sec; }, 0), ask = D.reduce(function (a, x) { return a + x.r.ask; }, 0), ok = D.reduce(function (a, x) { return a + x.r.ok; }, 0);
    var s = st(), M = mastery(), learned = M.slice(1).reduce(function (a, b) { return a + b; }, 0);
    var ag = agTodo().length, rv = reviewIds(ag ? 3 : 5), W = words(), m = by(), wr = wrongIds();
    return '<section class="zl-card zl-res"><h3><img src="' + IMG + 'trophy.webp" alt="">學習成果</h3><div class="zl-tiles">' +
      tile(Math.round((s.sec || 0) / 60), '分鐘', '今天學習') + tile(Math.round(wk / 60), '分鐘', '最近 7 天') + tile(ask ? Math.round(ok / ask * 100) : 0, '%', '7 天正確率') + tile(learned, '個', '學過的單字') + '</div>' +
      barsHtml(D, true) + masteryHtml(M) + '</section>' + (ag ? classHtml() : '') +
      '<section class="zl-card zl-rv"><h3><img src="' + IMG + 'ar-grammar.webp" alt="">需要複習的單字<small>' + (wr.length ? '今天要複習的錯題 ' + wr.length + ' 個' : '今天沒有要複習的錯題') + '</small></h3>' +
      (rv.length ? '<ul>' + rv.map(function (id) { var w = m[id], l = lvOf(id); return '<li><button type="button" class="zl-say" data-say="' + esc(w.en) + '" aria-label="播放發音">🔊</button><b>' + esc(w.en) + '</b><span>' + esc(zhOf(w)) + '</span>' + (wr.indexOf(id) >= 0 ? '<em class="bad">錯題</em>' : '<em title="' + LV_NAME[l] + '">' + '★'.repeat(l) + '☆'.repeat(5 - l) + '</em>') + '</li>'; }).join('') + '</ul>' +
        '<button type="button" class="zl-btn" data-pr="review">開始複習</button>' : '<p class="zl-empty">還沒有需要複習的單字，先去單字冒險學新單字吧！</p>') + '</section>' + (ag ? '' : classHtml());
  }
  function tile(v, u, t) { return '<div class="zl-tile"><b>' + fmt(v) + '<small>' + u + '</small></b><span>' + t + '</span></div>'; }
  function barsHtml(D, small) { // 每天有效學習分鐘（單一數列：同一色、圓角頂、滑過顯示數字）
    var max = Math.max(10, Math.max.apply(null, D.map(function (x) { return x.r.sec / 60; })));
    return '<div class="zl-chart' + (small ? ' sm' : '') + '" role="img" aria-label="每天有效學習分鐘"><div class="zl-bars">' + D.map(function (x, i) {
      var mnt = Math.round(x.r.sec / 60), h = Math.max(mnt ? 3 : 0, Math.round(x.r.sec / 60 / max * 100)), lab = x.d.slice(5).replace('-', '/'), last = i === D.length - 1;
      return '<div class="zl-bc" style="--h:' + h + '%" title="' + lab + '：' + mnt + ' 分鐘、答題 ' + x.r.ask + ' 題"><i style="height:' + h + '%"' + (last ? ' class="now"' : '') + '></i>' + (last || (!small && mnt && i % 5 === 4) ? '<em>' + mnt + '</em>' : '') + '<span>' + (small || i % 5 === 4 || last ? lab : '') + '</span></div>';
    }).join('') + '</div><small class="zl-cap">每天有效學習（分鐘）</small></div>';
  }
  function masteryHtml(M) {
    var tot = M.slice(1).reduce(function (a, b) { return a + b; }, 0);
    return '<div class="zl-mst"><b>單字熟練度</b><div class="zl-seg">' + (tot ? M.slice(1).map(function (n, i) { return n ? '<i class="l' + (i + 1) + '" style="flex:' + n + '" title="' + LV_NAME[i + 1] + '：' + n + ' 個"></i>' : ''; }).join('') : '<i class="l0" style="flex:1"></i>') + '</div>' +
      '<div class="zl-leg">' + M.slice(1).map(function (n, i) { return '<span><i class="l' + (i + 1) + '"></i>' + LV_NAME[i + 1] + ' ' + n + '</span>'; }).join('') + '</div></div>';
  }
  function lvList(M) {
    var mx = Math.max(1, Math.max.apply(null, M.slice(1)));
    return '<ul class="zl-lvl">' + M.slice(1).map(function (n, i) { return '<li><span>' + '★'.repeat(i + 1) + '</span><b>' + LV_NAME[i + 1] + '</b><i><em class="l' + (i + 1) + '" style="width:' + Math.round(n / mx * 100) + '%"></em></i><strong>' + n + '</strong></li>'; }).reverse().join('') + '</ul>';
  }
  /* ---------- 班級任務（第五階段）：老師指定的作業、老師的評語 ----------
     測驗任務由雲端出題、改分、發獎勵；練習／發音任務做完回報，老師確認後才發獎勵。打開時先顯示這台裝置上次的資料，再背景更新 */
  var AS = null, asBusy = 0, cmtSent = {};
  var AG_IC = { quiz: 'm-quiz', learn: 'ar-vocab', pron: 'ar-pron', read: 'ar-read' };
  var AG_TAG = { todo: '', doing: 'b', fix: 'w', wait: 'w', done: 'g', late: 'r' };
  function akey() { return 'zodiac_asg_' + user(); }
  function asRead() { if (!AS || AS.u !== user()) { AS = jget(akey()) || { list: [], cmts: [] }; AS.u = user(); } return AS; }
  function ZCok() { return !!window.ZC; }
  function capi(action, data, isTx) { // 雲端：交易用 tx（只執行一次）；本機預覽：classroom.js 模擬雲端
    if (cloudOn()) return isTx ? tx(action, data) : A().cloud.api(action, data).then(function (j) { if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應'); return j; }, function () { throw new Error('連不上雲端，請確認網路後再試一次'); });
    if (!ZCok()) return Promise.reject(new Error('班級任務還沒載入，請重新整理頁面'));
    return Promise.resolve(ZC.local(Object.assign({ action: action, username: user() }, data || {}))).then(function (j) {
      if (!j || !j.success) throw new Error((j && j.message) || '發生錯誤');
      var p = ZC.takePay(user()); if (p) { if (p[0]) A().wallet.add('starCoin', p[0], '班級任務'); if (p[1]) A().wallet.add('starGem', p[1], '班級任務'); }
      return j;
    });
  }
  function asgSync() {
    if (!user() || asBusy) return; asBusy = 1;
    capi('asgList', {}).then(function (j) {
      var o = { list: j.list || [], cmts: j.cmts || [], cls: j.cls || '', at: Date.now() }; jset(akey(), o); AS = o; AS.u = user();
      if (isOpen() && !P && !E) paint();
    }).catch(function () { }).then(function () { asBusy = 0; });
  }
  function agSt(a) { return ZCok() ? ZC.st(a, a.me, Date.now()) : (a.me && a.me.st) || 'todo'; }
  function agName(s) { return (ZCok() ? ZC.ST : {})[s] || s; }
  function agTag(s) { return '<em class="zl-ast ' + (AG_TAG[s] || '') + '">' + esc(agName(s)) + '</em>'; }
  function agOf(id) { return asRead().list.filter(function (a) { return a.id === id; })[0] || null; }
  function agTodo() { // 還要做的任務：快到期的排前面
    return asRead().list.filter(function (a) { var s = agSt(a); return s === 'todo' || s === 'doing' || s === 'fix'; })
      .sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : b.at - a.at; });
  }
  function agUnread() { return asRead().cmts.filter(function (c) { return !c.read; }).length; }
  function agBadge() { return agTodo().length + agUnread(); }
  function agDue(a) {
    if (!a.due) return '沒有期限';
    var d = Math.round((new Date(a.due + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5), md = a.due.slice(5).replace('-', '/');
    return d < 0 ? md + ' 已截止' : d === 0 ? '今天截止（' + md + '）' : d === 1 ? '明天截止（' + md + '）' : '繳交期限 ' + md + '（還有 ' + d + ' 天）';
  }
  function agInfo(a) { if (a.kind === 'read') return a.ids.length + ' 篇閱讀・全部讀完就完成'; return a.kind === 'quiz' ? a.ids.length + ' 個單字・' + a.n + ' 題・' + a.pass + ' 分通過' : a.ids.length + ' 個單字・' + (a.kind === 'pron' ? '每個字跟讀 3 次' : '每個字練習一次'); }
  function agRw(a) { return (a.rw[0] ? '<span class="zl-rw"><img src="assets/tower/rw-coin.webp" alt="">' + fmt(a.rw[0]) + '</span>' : '') + (a.rw[1] ? '<span class="zl-rw"><img src="assets/mail/gem.webp" alt="">' + fmt(a.rw[1]) + '</span>' : ''); }
  function classHtml() { // 首頁右邊：老師指定的學習任務
    var L = agTodo(), all = asRead().list, un = agUnread();
    return '<section class="zl-card zl-cls"><h3><img src="' + IMG + 'm-quiz.webp" alt="">老師指定的學習任務' + (L.length ? '<small>還有 ' + L.length + ' 個</small>' : '') + '</h3>' +
      (un ? '<button type="button" class="zl-cmtn" data-v="class">💬 老師給你 ' + un + ' 則新的學習建議</button>' : '') +
      (L.length ? '<ul class="zl-agl">' + L.slice(0, 2).map(function (a) { var s = agSt(a); return '<li><img src="' + IMG + AG_IC[a.kind] + '.webp" alt=""><div><b>' + esc(a.title) + '</b><small>' + esc(agInfo(a)) + '</small><small class="' + (/截止/.test(agDue(a)) && !/還有/.test(agDue(a)) ? 'due' : '') + '">' + esc(agDue(a)) + '</small></div>' + agTag(s) + '<button type="button" class="zl-btn" data-asg="' + a.id + '">' + (s === 'todo' ? '開始' : s === 'fix' ? '訂正' : '繼續') + '</button></li>'; }).join('') + '</ul>'
        : '<p class="zl-empty">' + (all.length ? '老師的任務都完成了，太棒了！🎉' : '老師派的作業會出現在這裡。') + '</p>') + '</section>';
  }
  function agCard(a, sel) {
    var s = agSt(a), r = a.me;
    return '<button type="button" class="zl-agc' + (sel ? ' on' : '') + '" data-asg="' + a.id + '"><img src="' + IMG + AG_IC[a.kind] + '.webp" alt=""><span><b>' + esc(a.title) + '</b><small>' + esc(agInfo(a)) + '</small><small>' + esc(agDue(a)) + '</small></span>' + agTag(s) + (s === 'done' && r && a.kind === 'quiz' ? '<i class="zl-agsc">' + r.best + '<small>分</small></i>' : '') + '</button>';
  }
  function classPageHtml() {
    var L = asRead().list.slice().sort(function (a, b) { return b.at - a.at; }), cm = asRead().cmts;
    var G = [['待完成', agTodo()], ['等老師確認', L.filter(function (a) { return agSt(a) === 'wait'; })], ['已完成', L.filter(function (a) { return agSt(a) === 'done'; })], ['已過期', L.filter(function (a) { return agSt(a) === 'late'; })]];
    if (!V.ag || !agOf(V.ag)) V.ag = (agTodo()[0] || L[0] || {}).id || '';
    var a = agOf(V.ag);
    return '<main class="zl-c wide"><div class="zl-agrow"><section class="zl-card zl-agls"><h3><img src="assets/cg/menu-class.png" alt="">班級任務<small>' + (asRead().cls ? esc(asRead().cls) + '・' : '') + '還有 ' + agTodo().length + ' 個要完成</small></h3>' +
      (L.length ? G.map(function (g) { return g[1].length ? '<h4>' + g[0] + '（' + g[1].length + '）</h4>' + g[1].map(function (x) { return agCard(x, x.id === V.ag); }).join('') : ''; }).join('')
        : '<p class="zl-empty">還沒有老師指定的任務。<br><small>' + (cloudOn() ? '老師派作業後會自動出現在這裡' : '本機預覽模式：在 GM 管理中心的「班級學習管理」可以建立任務') + '</small></p>') + '</section>' +
      '<div class="zl-pside">' + (a ? agDetHtml(a) : '') +
      '<section class="zl-card zl-cmts"><h3>💬 老師的學習建議</h3>' + (cm.length ? '<ul>' + cm.map(function (c) { return '<li class="' + (c.read ? '' : 'new') + '"><small>' + new Date(c.at).toLocaleDateString('zh-TW') + (c.read ? '' : '・新的') + '</small><p>' + esc(c.text) + '</p></li>'; }).join('') + '</ul>' : '<p class="zl-empty"><small>老師給你的建議會出現在這裡</small></p>') + '</section></div></div></main>';
  }
  /* 閱讀任務：學生在魔法圖書館讀完指定的篇章（派任務之後讀的才算），讀完最後一篇自動交給老師（雲端用作答紀錄確認） */
  function rdArt(id) { return window.ZRead && ZRead.art ? ZRead.art(id) : null; }
  function rdDone(a) { var L = window.ZRead && ZRead.logs ? ZRead.logs() : [], o = {}; L.forEach(function (x) { if (x.at >= a.at && a.ids.indexOf(x.id) >= 0 && (!o[x.id] || x.sc > o[x.id].sc)) o[x.id] = x; }); return o; }
  function asgReadIds() { var o = []; asRead().list.forEach(function (a) { var s = agSt(a); if (a.kind === 'read' && (s === 'todo' || s === 'doing')) a.ids.forEach(function (id) { if (o.indexOf(id) < 0) o.push(id); }); }); return o; }
  function agRead(a) { var D = rdDone(a), id = a.ids.filter(function (x) { return !D[x] && rdArt(x); })[0] || a.ids[0]; if (window.ZRead) ZRead.open({ from: isOpen() ? 'learn' : 'home', sel: id }); }
  function agReadSend(a, quiet) {
    return capi('asgReport', { id: a.id }).then(function (j) {
      if (!quiet || j.st) toast(j.st === 'done' ? '閱讀任務完成 🎉' : j.st === 'wait' ? '閱讀任務已經交給老師，老師確認後就會發獎勵' : '已更新任務');
      asgSync(); if (isOpen() && !P && !E) paint();
    }).catch(function (e) { if (!quiet) toast('⚠️ ' + e.message); });
  }
  function readDone(id) { // reading.js 讀完一篇：完成老師指定的全部篇章就自動回報
    asRead().list.forEach(function (a) {
      var s = agSt(a); if (a.kind !== 'read' || a.ids.indexOf(id) < 0 || (s !== 'todo' && s !== 'doing')) return;
      var D = rdDone(a); if (a.ids.every(function (x) { return D[x]; })) agReadSend(a, true);
      else toast('📌 老師指定的「' + a.title + '」：還有 ' + a.ids.filter(function (x) { return !D[x]; }).length + ' 篇要讀');
    });
  }
  function agDetHtml(a) {
    var s = agSt(a), r = a.me, m = by(), left = ZCok() ? ZC.left(a, r) : 99, btn = '', st = '';
    if (a.kind === 'quiz') {
      if (s === 'fix') btn = '<button type="button" class="zl-btn gold big" data-agf>🔁 訂正 ' + ((r && r.wrong) || []).length + ' 個答錯的字</button>';
      else if (s === 'todo' || s === 'doing') btn = '<button type="button" class="zl-btn" data-agp>📖 先練習單字</button><button type="button" class="zl-btn gold big" data-age' + (left ? '' : ' disabled') + '>📝 ' + (left ? '開始測驗' + (a.tries ? '（還可以考 ' + left + ' 次）' : '') : '測驗次數用完了，請找老師') + '</button>';
      st = r && r.n ? '<p class="zl-agres">作答 ' + r.n + ' 次・第一次 ' + r.first + ' 分・最高 <b>' + r.best + '</b> 分' + (r.h && r.h.length > 1 ? '<small>（' + r.h.map(function (h) { return h[0]; }).join(' → ') + '）</small>' : '') + '</p>' : '';
      if (s === 'fix') st += '<p class="zl-note">' + (r.ok ? '已經通過了！把答錯的字訂正完，任務就完成了。' : '先把答錯的字訂正一次，再重新測驗。') + '</p>';
    } else if (a.kind === 'read') {
      var RD = rdDone(a), nd = a.ids.filter(function (x) { return RD[x]; }).length;
      if (s === 'todo' || s === 'doing') btn = nd >= a.ids.length ? '<button type="button" class="zl-btn gold big" data-agrs>📮 交給老師</button>' : '<button type="button" class="zl-btn gold big" data-agr>📚 ' + (nd ? '繼續閱讀' : '開始閱讀') + '（' + nd + ' / ' + a.ids.length + '）</button>';
      st = r && r.rep ? '<p class="zl-agres">讀完 <b>' + r.rep.n + '</b> 篇・平均 <b>' + r.rep.avg + '</b> 分・三顆星 ' + r.rep.ok + ' 篇・閱讀 ' + Math.max(1, Math.round(r.rep.sec / 60)) + ' 分鐘</p>' : '';
      if (s === 'wait') st += '<p class="zl-note">已經交給老師了，老師確認後就會發獎勵。</p>';
    } else {
      if (s === 'todo' || s === 'doing') btn = '<button type="button" class="zl-btn gold big" data-agl>' + (a.kind === 'pron' ? '🎤 開始跟讀' : '📖 開始練習') + '</button>';
      st = r && r.rep ? '<p class="zl-agres">' + (a.kind === 'pron' ? '平均最高分 <b>' + r.rep.avg + '</b> 分' : '第一次就答對 <b>' + r.rep.ok + '</b> / ' + r.rep.n + ' 題') + '・練習 ' + Math.max(1, Math.round(r.rep.sec / 60)) + ' 分鐘</p>' : '';
      if (s === 'wait') st += '<p class="zl-note">已經交給老師了，老師確認後就會發獎勵。</p>';
    }
    if (s === 'done') st += '<p class="zl-note ok">✓ 任務完成' + (r && r.paid && (a.rw[0] || a.rw[1]) ? '，獎勵已經發給你了' : '') + '</p>';
    if (s === 'late') st += '<p class="zl-note">已經過了繳交期限，有問題請找老師。</p>';
    return '<section class="zl-card zl-agd"><h3><img src="' + IMG + AG_IC[a.kind] + '.webp" alt="">' + esc(a.title) + agTag(s) + '</h3>' +
      (a.note ? '<p class="zl-agnote">📌 ' + esc(a.note) + '</p>' : '') +
      '<ul class="zl-agi"><li><span>種類</span>' + esc(ZCok() ? ZC.KINDS[a.kind] : a.kind) + (a.src ? '・' + esc(a.src) : '') + '</li><li><span>內容</span>' + esc(agInfo(a)) + (a.kind === 'quiz' ? '・限時 ' + a.min + ' 分鐘' + (a.fix ? '・答錯要訂正' : '') : '') + '</li>' +
      '<li><span>期限</span>' + esc(agDue(a)) + '</li>' + (a.rw[0] || a.rw[1] ? '<li><span>獎勵</span>' + agRw(a) + (a.kind === 'quiz' ? '' : '<small>（老師確認後發放）</small>') + '</li>' : '') + '</ul>' + st +
      '<div class="zl-ebtn">' + btn + '</div>' +
      (a.kind === 'read' ? agReadList(a, s) :
      '<details class="zl-agw"><summary>這次要學的單字（' + a.ids.length + '）</summary><ul class="zl-wl">' + a.ids.filter(function (id) { return m[id]; }).map(function (id) { var w = m[id]; return '<li><button type="button" class="zl-say" data-say="' + esc(w.en) + '" aria-label="播放發音">🔊</button><b>' + esc(w.en) + '</b><span>' + esc(zhOf(w)) + '</span>' + (r && (r.wrong || []).indexOf(id) >= 0 && s !== 'done' ? '<em class="bad">答錯</em>' : '') + '</li>'; }).join('') + '</ul></details>') + '</section>';
  }
  function agReadList(a, s) {
    var D = rdDone(a);
    return '<details class="zl-agw" open><summary>要讀的篇章（' + a.ids.length + '）</summary><ul class="zl-rdl">' + a.ids.map(function (id) {
      var x = rdArt(id), d = D[id];
      return '<li>' + (x ? '<button type="button" data-agra="' + esc(id) + '">' + (x.c ? '<img src="' + esc(x.c) + '" alt="">' : '<i>📖</i>') + '<span><b>' + esc(x.zt) + '</b><small>' + esc(x.t) + '</small></span>' + (d ? '<em class="ok">✓ ' + d.sc + ' 分</em>' : s === 'done' || s === 'wait' ? '' : '<em>還沒讀</em>') + '</button>' : '<span class="zl-empty">這一篇已經下架了，請找老師</span>') + '</li>';
    }).join('') + '</ul></details>';
  }
  function bindClass(ov) {
    ov.querySelectorAll('[data-asg]').forEach(function (b) { b.onclick = function () { V.view = 'class'; V.ag = b.dataset.asg; paint(); }; });
    if (V.view !== 'class') return;
    var a = agOf(V.ag); if (a) {
      var q = function (s, f) { var x = ov.querySelector(s); if (x) x.onclick = f; };
      q('[data-agp]', function () { practice('asgp', { asg: a.id }); });
      q('[data-age]', function () { asgExam(a); });
      q('[data-agf]', function () { practice('asgfix', { asg: a.id }); });
      q('[data-agr]', function () { agRead(a); });
      q('[data-agrs]', function () { this.disabled = true; agReadSend(a, false); });
      ov.querySelectorAll('[data-agra]').forEach(function (b) { b.onclick = function () { if (window.ZRead) ZRead.open({ from: 'learn', sel: b.dataset.agra }); }; });
      q('[data-agl]', function () { if (a.kind === 'pron') practice('pron', { ids: a.ids, asg: a.id }); else practice('asgl', { asg: a.id }); });
    }
    var un = asRead().cmts.filter(function (c) { return !c.read && !cmtSent[c.id]; }).map(function (c) { return c.id; }); // 看過老師的建議：標成已讀（畫面上的「新的」下次更新時才拿掉）
    if (un.length) { un.forEach(function (id) { cmtSent[id] = 1; }); capi('cmtRead', { ids: un }).then(function () { asRead().cmts.forEach(function (c) { if (un.indexOf(c.id) >= 0) c.read = true; }); jset(akey(), AS); }).catch(function () { un.forEach(function (id) { delete cmtSent[id]; }); }); }
  }
  function agQs(kind, a) { // 任務練習題
    var ids = a.ids.filter(function (id) { return by()[id]; }), T = ['e2z', 'listen', 'z2e', 'spell'];
    if (kind === 'asgfix') ids = ((a.me && a.me.wrong) || []).filter(function (id) { return by()[id]; });
    var pick = kind === 'asgp' ? shuffle(ids).slice(0, 10) : kind === 'asgl' ? shuffle(ids) : ids;
    return pick.map(function (id, i) {
      if (kind === 'asgfix') return makeQ(id, modeOk('spell', id) ? 'spell' : 'z2e');
      for (var k = 0; k < T.length; k++) { var t = T[(i + k) % T.length]; if (modeOk(t, id)) return makeQ(id, t); }
      return makeQ(id, 'e2z');
    });
  }
  function agEnd() { // 任務練習做完：回報給老師（訂正完成、練習完成）
    if (P.agDone) return P.agDone; var a = agOf(P.opt.asg), k = P.kind, sec = Math.round((Date.now() - P.t0) / 1000), id = 'zlAg' + Date.now();
    if (!a || k === 'asgp') return (P.agDone = '<p class="zl-unote">練習完成！準備好就去參加任務測驗吧</p>');
    var set = function (h) { var x = document.getElementById(id); if (x) x.innerHTML = h; P && (P.agDone = '<p class="zl-unote">' + h + '</p>'); };
    var call = k === 'asgfix' ? capi('asgFix', { id: a.id }, true)
      : capi('asgReport', { id: a.id, rep: k === 'pron' ? { n: P.qs.length, avg: (P.scores || []).length ? Math.round(P.scores.reduce(function (x, y) { return x + y; }, 0) / P.scores.length) : 0, sec: sec } : { n: P.qs.length, ok: P.ok, sec: sec } });
    call.then(function (j) {
      set(j.st === 'done' ? '任務完成 🎉' : j.st === 'wait' ? '已經交給老師，老師確認後就會發獎勵' : '訂正完成！可以重新參加任務測驗了');
      if (j.pay && (j.pay[0] || j.pay[1])) popReward('班級任務完成：' + a.title, j.pay);
      asgSync();
    }).catch(function (e) { set('⚠️ ' + esc(e.message)); });
    return (P.agDone = '<p class="zl-unote" id="' + id + '">正在交給老師…</p>');
  }
  function asgExam(a) { // 任務測驗：和正式測驗同一個作答畫面，題目由雲端出（答案不會傳到這台裝置）
    if (P || E) return;
    var el = examEl(); el.dataset.quiz = '1'; E = { asg: a.id, unit: '', name: a.title, wait: 1 }; el.innerHTML = '<div class="zl-prc"><div class="zl-end"><p>📝 正在準備考卷…</p></div></div>';
    capi('asgStart', { id: a.id }).then(function (j) {
      if (!E || E.asg !== a.id) return;
      E = { asg: a.id, unit: '', name: a.title, id: j.id, qs: j.qs, key: null, ans: j.qs.map(function () { return ''; }), i: 0, at: Date.now(), min: j.min, pass: j.pass };
      examPaint(); clearInterval(eTimer); eTimer = setInterval(examTick, 1000);
    }).catch(function (e) { examClose(); toast('⚠️ ' + e.message); asgSync(); });
  }
  function agResHtml() {
    var r = E.res, wrong = (r.rv || []).filter(function (x) { return !x.ok; }), pay = r.pay || [0, 0], TN = { e2z: '英選中', z2e: '中選英', spell: '拼字' }, a = agOf(E.asg);
    var note = r.st === 'done' ? '任務完成 🎉' : r.st === 'fix' ? (r.pass ? '通過了！把答錯的字訂正完，任務就完成了' : E.pass + ' 分才算通過，先訂正答錯的字再重新測驗') : r.pass ? '通過了！' : E.pass + ' 分才算通過' + (r.left ? '，再挑戰一次吧！' : '，測驗次數用完了，請找老師');
    return '<div class="zl-prh"><b>任務測驗結果・' + esc(E.name) + '</b><button type="button" class="zl-x" data-ex aria-label="離開">✕</button></div>' +
      '<div class="zl-eres"><div class="zl-ebig">' + gradeTag(r, true) + '<p class="zl-score' + (r.pass ? ' ok' : '') + '">' + r.score + '<small>分</small></p><p>答對 ' + r.ok + ' / ' + r.n + ' 題・' + note + '</p>' +
      (pay[0] || pay[1] ? '<p class="zl-epay">🎁 任務獎勵 ' + agRw({ rw: pay }) + '</p>' : r.st === 'done' && a && (a.rw[0] || a.rw[1]) ? '' : a && (a.rw[0] || a.rw[1]) ? '<p class="zl-note">完成任務就會拿到獎勵 ' + agRw(a) + '</p>' : '') +
      '<p class="zl-note">第一次 ' + r.first + ' 分・最高 ' + r.best + ' 分' + (r.local ? '（本機預覽模式）' : '') + '</p></div>' +
      '<div class="zl-erv"><h4>' + (wrong.length ? '答錯的題目（' + wrong.length + '）' : '🎉 全部答對！') + '</h4>' + (wrong.length ? '<ul>' + wrong.map(function (x) {
        return '<li><em>' + TN[x.t] + '</em><b>' + esc(x.q) + '</b><span>你的答案：<s>' + esc(x.y || '（沒有作答）') + '</s></span><span>正確答案：<strong>' + esc(x.a) + '</strong></span></li>';
      }).join('') + '</ul><p class="zl-note">答錯的單字也放進錯題本了。</p>' : '') + '</div></div>' +
      '<div class="zl-ebtn">' + (r.st === 'fix' ? '<button type="button" class="zl-btn gold" data-efix>🔁 去訂正</button>' : '') + (r.st === 'doing' && r.left ? '<button type="button" class="zl-btn" data-eagain>再考一次</button>' : '') + '<button type="button" class="zl-btn" data-ex2>回到班級任務</button></div>';
  }
  function agResBind(el) {
    var id = E.asg;
    el.querySelector('[data-ex]').onclick = examClose; el.querySelector('[data-ex2]').onclick = examClose;
    var g = el.querySelector('[data-eagain]'); if (g) g.onclick = function () { examClose(); var a = agOf(id); if (a) asgExam(a); };
    var f = el.querySelector('[data-efix]'); if (f) f.onclick = function () { examClose(); practice('asgfix', { asg: id }); };
  }
  function agAfter(r) { // 交卷後：先把成績記在這台裝置（畫面馬上更新），再從雲端讀一次
    var a = agOf(r.asg); if (a) { a.me = Object.assign({}, a.me || {}, { st: r.st, n: (a.me ? a.me.n : 0) + 1, first: r.first, best: r.best, wrong: (r.rv || []).filter(function (x) { return !x.ok; }).map(function (x) { return x.id; }), paid: (a.me && a.me.paid) || !!(r.pay && (r.pay[0] || r.pay[1])) }); jset(akey(), AS); }
    asgSync();
  }
  /* ---------- 我的課程：英文能力認證、學校課程、自由學習；每個單元 6 個學習階段 ---------- */
  var STEPS = [['learn', '📖', '學習', '翻卡認識每個單字'], ['ls', '👂', '聽說', '聽音選字＋跟著唸'], ['rw', '✍️', '讀寫', '例句填空＋拼字'],
    ['game', '🎮', '遊戲', '單字配對挑戰'], ['exam', '📝', '正式測驗', CRS_N + ' 題，' + CRS_PASS + ' 分過關'], ['fix', '🔁', '訂正', '把考錯的字再練到會']];
  var CT = [['cert', '英文能力認證', 'm-report'], ['school', '學校課程', 'ar-read'], ['free', '自由學習', 'ar-game']];
  function ckey() { return 'zodiac_course_' + user(); }
  function cRead() { var o = jget(ckey()) || {}; if (!o.u || typeof o.u !== 'object') o.u = {}; if (!o.best || typeof o.best !== 'object') o.best = {}; return o; }
  function cSave(o) { jset(ckey(), o); }
  function cUnit(o, id) { var u = o.u[id] = o.u[id] || {}; if (!Array.isArray(u.s)) u.s = [0, 0, 0, 0, 0, 0]; if (!Array.isArray(u.wrong)) u.wrong = []; return u; }
  var CU = null;
  function units() { // 單元清單（單字題庫或 GM 改過的教材會影響，所以每幾秒重算一次）
    if (CU && Date.now() - CU.t < 3000) return CU;
    var list = crsUnits({ words: bank(), stages: window.STAGES || [] }), m = {}; list.forEach(function (u) { m[u.id] = u; });
    return CU = { t: Date.now(), list: list, m: m };
  }
  function qList() { var by2 = {}, list = bank().map(function (w) { var o = { id: w.id, lv: w.lv, en: w.en, ans: w.ans, spell: w.spell, off: w.off, zh: zhOf(w) }; by2[o.id] = o; return o; }); return { list: list, by: by2 }; }
  function bestOf(id) { return cRead().best[id] || null; }
  function stepState(id) { // 每個階段：done 完成、open 可以做、lock 還沒解鎖
    var o = cRead(), u = o.u[id] || { s: [], wrong: [] }, b = bestOf(id), s = [0, 1, 2, 3].map(function (i) { return !!(u.s || [])[i]; });
    var pass = !!(b && b.score >= CRS_PASS), tried = !!(u.tried || b);
    s.push(pass); s.push(tried && pass && !(u.wrong || []).length);
    return s.map(function (d, i) { if (d) return 'done'; if (i === 4) return s.slice(0, 4).every(Boolean) ? 'open' : 'lock'; if (i === 5) return tried ? 'open' : 'lock'; return s.slice(0, i).every(Boolean) ? 'open' : 'lock'; });
  }
  function unitPct(id) { return stepState(id).filter(function (x) { return x === 'done'; }).length; }
  function gradeTag(b, big) { return b && b.grade ? '<em class="zl-gd g-' + b.grade + (big ? ' big' : '') + '">' + b.grade + '</em>' : ''; }
  function syncCourse() { // 雲端：正式測驗的最高分和評等（雲端驗證過的才算）
    if (!cloudOn()) return;
    A().cloud.api('courseInfo', {}).then(function (j) {
      if (!j || !j.success) return; var o = cRead(); o.best = j.best || {}; cSave(o); CU = null; if (isOpen() && !P && !E) paint();
    }).catch(function () { });
  }
  function courseHtml() {
    if (V.cu && units().m[V.cu]) return unitHtml(V.cu);
    var ct = V.ct || 'cert', all = units().list, mine = all.filter(function (u) { return u.c === ct; }), groups = [], g;
    if (ct === 'cert') groups = crsLevels().map(function (L) { return [L.id, L.name]; });
    else if (ct === 'school') groups = CRS_TERMS.map(function (t) { return [t, t]; });
    else groups = [['elem', '國小（第 1–20 關）'], ['junior', '國中（第 21–60 關）']];
    g = V.cg && groups.some(function (x) { return x[0] === V.cg; }) ? V.cg : groups[0][0];
    var shown = mine.filter(function (u) { return u.g === g; }), passN = all.filter(function (u) { var b = bestOf(u.id); return b && b.score >= CRS_PASS; }).length;
    var o = cRead(), last = o.last && units().m[o.last];
    return '<main class="zl-c wide"><section class="zl-card zl-crs"><h3><img src="' + IMG + 'm-report.webp" alt="">我的課程<small>已通過 ' + passN + ' / ' + all.length + ' 個單元的正式測驗</small></h3>' +
      '<div class="zl-ctabs">' + CT.map(function (c) { return '<button type="button" data-ct="' + c[0] + '" class="' + (ct === c[0] ? 'on' : '') + '"><img src="' + IMG + c[2] + '.webp" alt="">' + c[1] + '</button>'; }).join('') +
      (last ? '<button type="button" class="zl-btn gold" data-cu="' + last.id + '">▶ 繼續：' + esc(last.name) + '</button>' : '') + '</div>' +
      '<div class="zl-chips zl-cgs">' + groups.map(function (x) {
        var us = mine.filter(function (u) { return u.g === x[0]; }), pn = us.filter(function (u) { var b = bestOf(u.id); return b && b.score >= CRS_PASS; }).length;
        return '<button type="button" data-cg="' + esc(x[0]) + '" class="' + (g === x[0] ? 'on' : '') + (us.length && pn === us.length ? ' all' : '') + '">' + esc(x[1]) + (us.length ? '<small>' + pn + '/' + us.length + '</small>' : '') + '</button>';
      }).join('') + '</div>' +
      '<p class="zl-note">' + (ct === 'cert' ? '基礎級是國小 400 字（每級 50 字）、成長級是國中七、八年級 600 字（每級 60 字）、進階級是九年級 200 字（每單元 20 字，拼字題比較多）。' : ct === 'school' ? '依課本的學期和課次學習；單字比較少的課會和下一課合在一起。' : '自己選單字冒險的關卡來學習，和關卡用一樣的單字。') +
      '每個單元依序完成 學習 → 聽說 → 讀寫 → 遊戲 → 正式測驗 → 訂正。</p>' +
      '<div class="zl-units">' + shown.map(function (u) {
        var ss = stepState(u.id), b = bestOf(u.id), n = ss.filter(function (x) { return x === 'done'; }).length;
        return '<button type="button" class="zl-un' + (n === 6 ? ' all' : '') + '" data-cu="' + u.id + '"><b>' + esc(u.name.replace(/^.*?・/, '')) + '</b>' + gradeTag(b) +
          '<small>' + u.ids.length + ' 個單字' + (b ? '・最高 ' + b.score + ' 分' : '') + '</small>' +
          '<span class="zl-sd">' + ss.map(function (x, i) { return '<i class="' + x + '" title="' + STEPS[i][2] + '：' + (x === 'done' ? '完成' : x === 'open' ? '可以開始' : '還沒解鎖') + '"></i>'; }).join('') + '</span></button>';
      }).join('') + '</div></section></main>';
  }
  function unitHtml(id) {
    var u = units().m[id], m = by(), ss = stepState(id), b = bestOf(id), o = cRead(), cu0 = o.u[id] || {}, wr = (cu0.wrong || []).filter(function (x) { return m[x]; });
    var paidI = b && b.paid ? CRS_ORD.indexOf(b.paid) : 0;
    return '<main class="zl-c wide"><section class="zl-card zl-unit"><h3><button type="button" class="zl-btn" data-cback>← 單元列表</button>' + esc(u.name) + '<small>' + u.ids.length + ' 個單字</small></h3>' +
      '<div class="zl-steps">' + STEPS.map(function (s, i) {
        var x = ss[i], lab = x === 'done' ? '再做一次' : x === 'open' ? '開始' : '🔒';
        if (i === 5 && x !== 'lock') lab = wr.length ? '訂正 ' + wr.length + ' 個字' : '完成';
        return '<div class="zl-step ' + x + '"><span class="zl-sn">' + (i + 1) + '</span><em>' + s[1] + '</em><b>' + s[2] + '</b><small>' + s[3] + '</small>' +
          '<button type="button" class="zl-btn' + (x === 'open' ? ' gold' : '') + '" data-step="' + i + '"' + (x === 'lock' || (i === 5 && !wr.length) ? ' disabled' : '') + '>' + lab + '</button>' + (x === 'done' ? '<i class="zl-ck">✓</i>' : '') + '</div>';
      }).join('<span class="zl-arw">➜</span>') + '</div>' +
      '<div class="zl-urow"><section class="zl-card zl-uw"><h3>單元單字</h3><ul class="zl-wl">' + u.ids.filter(function (x) { return m[x]; }).map(function (x) {
        var w = m[x]; return '<li class="' + (wr.indexOf(x) >= 0 ? 'bad' : '') + '"><button type="button" class="zl-say" data-say="' + esc(w.en) + '" aria-label="播放發音">🔊</button><button type="button" class="zl-wlink" data-card="' + x + '">' + esc(w.en) + '</button><span>' + esc(zhOf(w)) + '</span><em title="' + LV_NAME[lvOf(x)] + '">' + stars(lvOf(x)) + '</em></li>';
      }).join('') + '</ul></section>' +
      '<section class="zl-card zl-ug"><h3>正式測驗成績</h3>' + (b ? '<div class="zl-best2">' + gradeTag(b, true) + '<div><b>' + b.score + '<small> 分</small></b><span>最高成績・作答 ' + (b.n || 1) + ' 次</span></div></div>' : '<p class="zl-empty"><small>完成前 4 個階段就可以參加正式測驗。</small></p>') +
      '<table class="zl-rwt"><thead><tr><th>評等</th><th>分數</th><th>單元獎勵</th><th></th></tr></thead><tbody>' + CRS_ORD.slice(1).reverse().map(function (g) {
        var r = CRS_RW[g], need = { SSS: '100', S: '95 以上', A: '90 以上', B: CRS_PASS + ' 以上' }[g], got = paidI >= CRS_ORD.indexOf(g);
        return '<tr class="' + (got ? 'got' : '') + '"><td>' + gradeTag({ grade: g }) + '</td><td>' + need + '</td><td><span class="zl-rw sm"><img src="assets/tower/rw-coin.webp" alt="">' + r[0] + '</span>' + (r[1] ? '<span class="zl-rw sm"><img src="assets/mail/gem.webp" alt="">' + r[1] + '</span>' : '') + '</td><td>' + (got ? '✓ 已領' : '') + '</td></tr>';
      }).join('') + '</tbody></table><p class="zl-note">獎勵每個單元只發一次；之後考到更好的評等，只補發差額。正式測驗由' + (cloudOn() ? '雲端出題和改分，考卷不會先送出答案' : '本機改分（本機預覽模式）') + '。</p></section></div></section></main>';
  }
  function bindCourse(ov) {
    ov.querySelectorAll('[data-ct]').forEach(function (b) { b.onclick = function () { V.ct = b.dataset.ct; V.cg = ''; paint(); }; });
    ov.querySelectorAll('[data-cg]').forEach(function (b) { b.onclick = function () { V.cg = b.dataset.cg; paint(); }; });
    ov.querySelectorAll('[data-cu]').forEach(function (b) { b.onclick = function () { var u = units().m[b.dataset.cu]; if (!u) return; V.view = 'course'; V.cu = u.id; V.ct = u.c; V.cg = u.g; paint(); var c = ov.querySelector('.zl-c'); if (c) c.scrollTop = 0; }; });
    var bk = ov.querySelector('[data-cback]'); if (bk) bk.onclick = function () { V.cu = ''; paint(); };
    ov.querySelectorAll('.zl-unit [data-card]').forEach(function (b) { b.onclick = function () { cardOpen(b.dataset.card); }; });
    ov.querySelectorAll('[data-step]').forEach(function (b) { b.onclick = function () { stepGo(V.cu, +b.dataset.step); }; });
  }
  function stepGo(id, i) {
    var u = units().m[id]; if (!u) return;
    if (stepState(id)[i] === 'lock') return toast('先完成前面的階段');
    var o = cRead(); o.last = id; cSave(o); setLast('course', u.name);
    var ids = u.ids.filter(function (x) { return by()[x]; });
    if (i === 0) return practice('card', { mode: 'flash', ids: ids, unit: id, step: 0 });
    if (i === 3) return practice('match', { unit: id, step: 3 });
    if (i === 4) return examStart(id);
    practice('unit', { unit: id, step: i });
  }
  function stepMark(id, i) { var o = cRead(), u = cUnit(o, id); if (u.s[i]) return false; u.s[i] = 1; u.at = Date.now(); cSave(o); return true; }

  /* ---------- 正式測驗：雲端出題（不含答案）→ 作答 → 交卷後雲端改分、記成績、發獎勵 ---------- */
  var E = null, eTimer = 0;
  function examEl() { var el = document.getElementById('zlPr'); if (!el) { el = document.createElement('div'); el.id = 'zlPr'; el.className = 'zl-pr'; document.body.appendChild(el); } el.hidden = false; return el; }
  function examStart(id) {
    var u = units().m[id]; if (!u) return;
    if (P) return;
    var el = examEl(); el.dataset.quiz = '1'; E = { unit: id, name: u.name, wait: 1 }; el.innerHTML = '<div class="zl-prc"><div class="zl-end"><p>📝 正在準備考卷…</p></div></div>';
    var go = function (id2, qs, key, min) { E = { unit: id, name: u.name, id: id2, qs: qs, key: key, ans: qs.map(function () { return ''; }), i: 0, at: Date.now(), min: min || CRS_MIN }; examPaint(); clearInterval(eTimer); eTimer = setInterval(examTick, 1000); };
    if (cloudOn()) {
      A().cloud.api('quizStart', { unit: id }).then(function (j) {
        if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應');
        if (!E || E.unit !== id) return; go(j.id, j.qs, null, j.min);
      }).catch(function (e) { examClose(); toast('⚠️ ' + (/fetch|network|Failed/i.test(String(e && e.message)) ? '連不上雲端，請確認網路後再試一次' : e.message)); });
    } else {
      var Q = qList(), key = crsQuiz(u, Q.list, Q.by);
      if (key.length < CRS_N) { examClose(); return toast('這個單元的單字不夠出題'); }
      go('local', key.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }), key, CRS_MIN);
    }
  }
  function examClose() { clearInterval(eTimer); E = null; var el = document.getElementById('zlPr'); if (el) { el.hidden = true; el.innerHTML = ''; } paint(); }
  function examLeft() { return Math.max(0, E.min * 60 - Math.floor((Date.now() - E.at) / 1000)); }
  function mmss(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function examTick() {
    if (!E || !E.qs || E.res || E.sending) return;
    var t = document.querySelector('#zlPr .zl-etime'), s = examLeft(); if (t) { t.textContent = '⏱ ' + mmss(s); t.classList.toggle('low', s < 120); }
    if (!s) { toast('時間到了，自動交卷'); examSubmit(true); }
  }
  function examPaint() {
    var el = examEl(); if (!E || !E.qs) return;
    if (E.res) { el.innerHTML = '<div class="zl-prc wide">' + (E.asg ? agResHtml() : examResHtml()) + '</div>'; if (E.asg) agResBind(el); else examResBind(el); return; }
    var q = E.qs[E.i], n = E.qs.length, a = E.ans[E.i], done = E.ans.filter(function (x) { return x !== ''; }).length;
    var head = '<div class="zl-prh"><b>' + (E.asg ? '任務測驗・' : '正式測驗・') + esc(E.name) + '</b><span class="zl-etime">⏱ ' + mmss(examLeft()) + '</span><span>' + (E.i + 1) + ' / ' + n + '</span><button type="button" class="zl-x" data-ex aria-label="離開">✕</button></div>' +
      '<div class="zl-prog"><i style="width:' + Math.round(done / n * 100) + '%"></i></div>';
    var body;
    if (q.t === 'spell') body = '<div class="zl-ask"><b class="zl-zh">' + esc(q.q) + '</b><p>拼出這個英文單字（' + letterN(q.pat) + ' 個字母，第一個字母是 <b>' + esc(q.pat.charAt(0)) + '</b>）</p><p class="zl-pat">' + q.pat.split('').map(function (c) { return c === '_' ? '<i></i>' : c === ' ' ? '<i class="sp"></i>' : '<i class="on">' + esc(c) + '</i>'; }).join('') + '</p></div>' +
      '<div class="zl-dict"><input class="zl-din" type="text" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="在這裡打字" value="' + esc(a) + '"></div>';
    else body = '<div class="zl-ask">' + (q.t === 'e2z' ? '<b class="zl-en">' + esc(q.q) + '</b><p>選出正確的中文</p>' : '<b class="zl-zh">' + esc(q.q) + '</b><p>選出正確的英文單字</p>') + '</div>' +
      '<div class="zl-opts">' + q.o.map(function (t, i) { return '<button type="button" data-eo="' + i + '" class="' + (a === t ? 'pick' : '') + '">' + esc(t) + '</button>'; }).join('') + '</div>';
    el.innerHTML = '<div class="zl-prc">' + head + body +
      '<div class="zl-enav"><button type="button" class="zl-btn" data-prev' + (E.i ? '' : ' disabled') + '>← 上一題</button><div class="zl-egrid">' + E.qs.map(function (x, i) { return '<button type="button" data-eg="' + i + '" class="' + (E.ans[i] !== '' ? 'on' : '') + (i === E.i ? ' cur' : '') + '">' + (i + 1) + '</button>'; }).join('') + '</div>' +
      (E.i < n - 1 ? '<button type="button" class="zl-btn" data-next>下一題 →</button>' : '<button type="button" class="zl-btn gold" data-sub>交卷</button>') + '</div>' +
      (E.i < n - 1 ? '<p class="zl-esub"><button type="button" class="zl-btn gold" data-sub' + (E.sending ? ' disabled' : '') + '>' + (E.sending ? '交卷中…' : '交卷（已作答 ' + done + ' / ' + n + '）') + '</button></p>' : '') + '</div>';
    el.querySelector('[data-ex]').onclick = function () { if (E.sending) return; if (confirm('離開的話這份考卷就作廢了，確定要離開嗎？')) examClose(); };
    el.querySelectorAll('[data-eo]').forEach(function (b) { b.onclick = function () { E.ans[E.i] = q.o[+b.dataset.eo]; if (E.i < n - 1) { E.i++; } examPaint(); }; });
    var inp = el.querySelector('.zl-din'); if (inp) { inp.oninput = function () { E.ans[E.i] = inp.value.trim(); var g = el.querySelector('[data-eg="' + E.i + '"]'); if (g) g.classList.toggle('on', !!E.ans[E.i]); var sb = el.querySelector('.zl-esub [data-sub]'); if (sb) sb.textContent = '交卷（已作答 ' + E.ans.filter(function (x) { return x !== ''; }).length + ' / ' + n + '）'; }; inp.onkeydown = function (e) { if (e.key === 'Enter' && E.i < n - 1) { E.i++; examPaint(); } }; setTimeout(function () { inp.focus(); }, 60); }
    var pv = el.querySelector('[data-prev]'); if (pv) pv.onclick = function () { E.i--; examPaint(); };
    var nx = el.querySelector('[data-next]'); if (nx) nx.onclick = function () { E.i++; examPaint(); };
    el.querySelectorAll('[data-eg]').forEach(function (b) { b.onclick = function () { E.i = +b.dataset.eg; examPaint(); }; });
    el.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { examSubmit(false); }; });
  }
  function letterN(p) { return String(p).replace(/[^_a-zA-Z]/g, '').length; }
  function examSubmit(auto) {
    if (!E || E.sending || E.res) return;
    var left = E.ans.filter(function (x) { return x === ''; }).length;
    if (!auto && left && !confirm('還有 ' + left + ' 題沒有作答，確定要交卷嗎？')) return;
    E.sending = true; examPaint();
    var sec = Math.min(E.min * 60, Math.round((Date.now() - E.at) / 1000)), eid = E.id;
    var p = E.asg ? capi('asgSubmit', { id: E.id, ans: E.ans.slice() }, true) : E.key ? Promise.resolve(examLocal()) : tx('quizSubmit', { id: E.id, ans: E.ans.slice() });
    p.then(function (r) {
      if (!E || E.id !== eid) return;
      E.sending = false; E.res = r; clearInterval(eTimer); examAfter(r, sec); examPaint();
    }).catch(function (e) { if (!E) return; E.sending = false; examPaint(); toast('⚠️ ' + e.message); if (/失效|找不到/.test(e.message)) examClose(); });
  }
  function examLocal() { // 本機預覽模式：在這台電腦改分、發獎勵（正式上線時由雲端做）
    var g = crsGrade(E.key, E.ans), o = cRead(), b = o.best[E.unit] || { score: 0, grade: '', paid: '', n: 0 }, pay = crsPay(b.paid, g.grade);
    if (pay[0] && window.ZT && ZT.boost) pay = [ZT.boost(pay[0], ['quizCoin', 'lcoin']), pay[1]]; // 稱號：正式小測驗／學習金幣（雲端模式由雲端算）
    if (pay[0]) A().wallet.add('starCoin', pay[0], '課程正式測驗'); if (pay[1]) A().wallet.add('starGem', pay[1], '課程正式測驗');
    var paid = pay[0] || pay[1] ? g.grade : b.paid, best = b.score >= g.score && b.grade ? { score: b.score, grade: b.grade } : { score: g.score, grade: g.grade };
    o.best[E.unit] = { score: best.score, grade: best.grade, paid: paid, n: (b.n || 0) + 1 }; cSave(o);
    return { success: true, unit: E.unit, score: g.score, grade: g.grade, pass: g.pass, ok: g.ok, n: g.n, rv: g.rv, pay: pay, best: best, paid: paid, local: 1 };
  }
  function examAfter(r, sec) { // 交卷後：成績、單字熟練度、錯題本、今日計畫、有效學習時間
    var bad = [];
    (r.rv || []).forEach(function (x) {
      if (window.CG && CG.learn && by()[x.id]) CG.learn.record(x.id, x.t === 'spell' ? 'spell' : x.t, !!x.ok);
      if (!x.ok && bad.indexOf(x.id) < 0) bad.push(x.id);
    });
    if (r.asg) agAfter(r);
    else {
      var o = cRead(), u = cUnit(o, r.unit); u.tried = 1; u.wrong = bad; u.at = Date.now();
      if (!r.local) o.best[r.unit] = { score: r.best.score, grade: r.best.grade, paid: r.paid, n: ((o.best[r.unit] || {}).n || 0) + 1 };
      cSave(o); CU = null;
    }
    var L = logRead(), d = dayRec(L, today()); d.sec = Math.round((d.sec + sec) * 10) / 10; d.ask += r.n; d.ok += r.ok; d.qz = Math.max(d.qz || 0, r.score); logSave(L); lastAns = Date.now();
    if (DT()) { DT().time(sec); if (r.pass) DT().record('quiz'); }
  }
  function examResHtml() {
    var r = E.res, wrong = (r.rv || []).filter(function (x) { return !x.ok; }), pay = r.pay || [0, 0], TN = { e2z: '英選中', z2e: '中選英', spell: '拼字' };
    return '<div class="zl-prh"><b>正式測驗結果・' + esc(E.name) + '</b><button type="button" class="zl-x" data-ex aria-label="離開">✕</button></div>' +
      '<div class="zl-eres"><div class="zl-ebig">' + gradeTag(r, true) + '<p class="zl-score' + (r.pass ? ' ok' : '') + '">' + r.score + '<small>分</small></p><p>答對 ' + r.ok + ' / ' + r.n + ' 題・' + (r.pass ? '通過了！' : CRS_PASS + ' 分才算通過，訂正後再挑戰一次吧！') + '</p>' +
      (pay[0] || pay[1] ? '<p class="zl-epay">🎁 獲得單元獎勵 <span class="zl-rw"><img src="assets/tower/rw-coin.webp" alt="">' + pay[0] + '</span>' + (pay[1] ? '<span class="zl-rw"><img src="assets/mail/gem.webp" alt="">' + pay[1] + '</span>' : '') + '</p>' : r.pass ? '<p class="zl-note">這個評等的獎勵之前已經領過了（考到更好的評等會補發差額）</p>' : '') +
      '<p class="zl-note">最佳成績：' + gradeTag(r.best) + ' ' + r.best.score + ' 分' + (r.local ? '（本機預覽模式）' : '') + '</p></div>' +
      '<div class="zl-erv"><h4>' + (wrong.length ? '答錯的題目（' + wrong.length + '）' : '🎉 全部答對！') + '</h4>' + (wrong.length ? '<ul>' + wrong.map(function (x) {
        return '<li><em>' + TN[x.t] + '</em><b>' + esc(x.q) + '</b><span>你的答案：<s>' + esc(x.y || '（沒有作答）') + '</s></span><span>正確答案：<strong>' + esc(x.a) + '</strong></span></li>';
      }).join('') + '</ul><p class="zl-note">答錯的單字已經放進錯題本，也可以馬上到「訂正」階段練習。</p>' : '') + '</div></div>' +
      '<div class="zl-ebtn">' + (wrong.length ? '<button type="button" class="zl-btn gold" data-efix>🔁 去訂正</button>' : '') + '<button type="button" class="zl-btn" data-eagain>再考一次</button><button type="button" class="zl-btn" data-ex2>回到單元</button></div>';
  }
  function examResBind(el) {
    var unit = E.unit;
    el.querySelector('[data-ex]').onclick = examClose; el.querySelector('[data-ex2]').onclick = examClose;
    el.querySelector('[data-eagain]').onclick = function () { examClose(); examStart(unit); };
    var f = el.querySelector('[data-efix]'); if (f) f.onclick = function () { examClose(); practice('unit', { unit: unit, step: 5 }); };
  }

  /* ---------- 單字配對遊戲：英文和中文配成一對 ---------- */
  function matchHtml(q) {
    return '<div class="zl-mt"><p class="zl-mtip">把英文和中文配成一對（第 ' + (P.i + 1) + ' 回合）<span>⏱ <b class="zl-mtt">' + Math.round((Date.now() - P.t0) / 1000) + '</b> 秒・配錯 ' + P.miss + ' 次</span></p><div class="zl-mtg">' +
      q.tiles.map(function (t, i) { return '<button type="button" data-mt="' + i + '" class="' + t.side + (t.gone ? ' gone' : '') + (q.sel === i ? ' sel' : '') + '"' + (t.gone ? ' disabled' : '') + '>' + esc(t.text) + '</button>'; }).join('') + '</div></div>';
  }
  function matchBind(el, q) {
    clearInterval(P.tm); var tm = P.tm = setInterval(function () { if (!P || P.tm !== tm) return clearInterval(tm); var t = document.querySelector('#zlPr .zl-mtt'); if (t) t.textContent = Math.round((Date.now() - P.t0) / 1000); }, 1000);
    el.querySelectorAll('[data-mt]').forEach(function (b) {
      b.onclick = function () {
        if (P.lock) return; var i = +b.dataset.mt, t = q.tiles[i];
        if (q.sel == null || q.tiles[q.sel].side === t.side) { q.sel = i; return prPaint(); }
        var s = q.tiles[q.sel];
        if (s.id === t.id) {
          s.gone = t.gone = true; q.sel = null; ans(true, false); say(by()[t.id].en);
          if (q.tiles.every(function (x) { return x.gone; })) { P.ok += q.tiles.length / 2; clearInterval(P.tm); P.lock = true; prPaint(); setTimeout(function () { if (!P) return; P.lock = false; P.i++; prPaint(); }, 700); return; }
          return prPaint();
        }
        P.miss++; q.sel = null; b.classList.add('wrong'); el.querySelector('[data-mt="' + q.tiles.indexOf(s) + '"]').classList.add('wrong'); P.lock = true;
        setTimeout(function () { if (!P) return; P.lock = false; prPaint(); }, 500);
      };
    });
  }
  function unitQs(u, step) { // 單元練習題：聽說、讀寫、訂正
    var ids = u.ids.filter(function (x) { return by()[x]; });
    if (step === 1) {
      var ls = shuffle(ids).slice(0, 8).map(function (id) { return wordQ(id, 'listen'); }), pr = shuffle(ids.filter(function (id) { return !/[()\/]/.test(by()[id].en); })).slice(0, 2);
      return ls.concat(pr.map(pronQ));
    }
    if (step === 2) return shuffle(ids).slice(0, 10).map(function (id, i) { var c = modeOk('cloze', id), s = modeOk('spell', id); return makeQ(id, c && (i % 2 === 0 || !s) ? 'cloze' : s ? 'spell' : 'z2e'); });
    var wr = ((cRead().u[u.id] || {}).wrong || []).filter(function (x) { return by()[x]; });
    return wr.slice(0, 20).map(function (id) { return makeQ(id, modeOk('spell', id) ? 'spell' : 'z2e'); });
  }
  function unitEnd() { // 單元階段做完：記下完成；訂正階段把第一次就答對的字從考錯清單拿掉
    var id = P.opt.unit, st = P.opt.step, u = units().m[id], note = '';
    if (st === 5) {
      var o = cRead(), cu1 = cUnit(o, id), left = cu1.wrong.filter(function (x) { return P.right.indexOf(x) < 0; });
      cu1.wrong = left; cSave(o);
      note = left.length ? '還有 ' + left.length + ' 個字要再練習一次' : (stepState(id)[4] === 'done' ? '訂正完成，這個單元全部完成了 🎉' : '訂正完成！再挑戰一次正式測驗吧');
    } else { stepMark(id, st); note = '「' + STEPS[st][2] + '」階段完成 ✓' + (st < 3 ? '，下一步：' + STEPS[st + 1][2] : st === 3 ? '，可以參加正式測驗了！' : ''); }
    CU = null;
    return '<p class="zl-unote">' + esc(u ? u.name : '') + '：' + note + '</p>';
  }
  /* ---------- 單字卡：依關卡／學過的字／錯題本瀏覽，點卡片看詳細資料 ---------- */
  var POSZ = { n: '名', v: '動', adj: '形', adv: '副', pron: '代', prep: '介', conj: '連', art: '冠', aux: '助', int: '嘆' };
  var MODES = [['flash', '🃏', '翻卡記憶'], ['e2z', '🔤', '英選中'], ['z2e', '🀄', '中選英'], ['listen', '👂', '聽音選字'], ['pic', '🖼️', '看圖選字'], ['spell', '🔠', '字母拼字'], ['dict', '✍️', '聽寫'], ['cloze', '📝', '例句填空']];
  var MODE_NAME = {}; MODES.forEach(function (m) { MODE_NAME[m[0]] = m[2]; });
  function posZh(w) { return (w.s || []).map(function (s) { return '(' + String(s[0]).split('/').map(function (p) { return POSZ[p] || p; }).join('') + ') ' + s[1]; }).join('　'); }
  function picOf(w) { return w && window.CG && CG.learn && CG.learn.pic ? CG.learn.pic(w.ans) : null; }
  function picHtml(w) { var p = picOf(w); return p && p.src ? '<img src="' + esc(p.src) + '" alt="" loading="lazy">' : p && p.emoji ? '<span class="emo">' + p.emoji + '</span>' : '<span class="let">' + esc(String(w.en).charAt(0).toUpperCase()) + '</span>'; }
  function stars(l) { return '★'.repeat(l) + '☆'.repeat(5 - l); }
  function stageOf(id) { var w = by()[id]; return w ? w.stage : 0; }
  function sentOf(id) { var s = (window.SENTENCES || {})[id]; return s && /\[[^\]]+\]/.test(s[0]) ? s : null; }
  function modeOk(mode, id) {
    var w = by()[id]; if (!w) return false;
    if (mode === 'pic') return !!picOf(w);
    if (mode === 'spell' || mode === 'dict') return !!w.spell && /^[a-zA-Z][a-zA-Z' .-]*$/.test(w.ans) && w.ans.length <= 16;
    if (mode === 'cloze') return !!sentOf(id);
    return true;
  }
  function cardList() {
    var m = by(), W = words(), q = String(V.cq || '').trim().toLowerCase(), ids;
    if (q) ids = bank().filter(function (w) { return w.en.toLowerCase().indexOf(q) >= 0 || zhOf(w).indexOf(q) >= 0; }).map(function (w) { return w.id; });
    else if (V.cr === 'learned') ids = Object.keys(W).filter(function (id) { return m[id]; }).sort(function (a, b) { return (m[a].stage - m[b].stage) || (m[a].pos - m[b].pos); });
    else if (V.cr === 'book') ids = bookAll().filter(function (x) { return !x.mb.done; }).map(function (x) { return x.id; });
    else { var sg = (window.STAGES || []).filter(function (s) { return s.stage === +V.cr; })[0]; ids = sg ? sg.words.filter(function (id) { return m[id]; }) : []; }
    if (V.cf !== 'all') ids = ids.filter(function (id) { return lvOf(id) === +V.cf; });
    return ids;
  }
  function cardsHtml() {
    if (V.cr == null) { var sg = window.CG && CG.learn ? CG.learn.stage() : null; V.cr = Object.keys(words()).length ? 'learned' : String(sg ? sg.n : 1); V.cf = 'all'; V.cq = ''; }
    var ids = cardList(), m = by(), shown = ids.slice(0, V.cn || 120), nb = bookAll().filter(function (x) { return !x.mb.done; }).length, nl = Object.keys(words()).filter(function (id) { return m[id]; }).length;
    var opt = function (v, t) { return '<option value="' + v + '"' + (String(V.cr) === String(v) ? ' selected' : '') + '>' + t + '</option>'; };
    var stg = (window.STAGES || []).map(function (s) { return s.stage; });
    var sel = '<select class="zl-sel" data-cr>' + opt('learned', '學過的單字（' + nl + '）') + opt('book', '錯題本（' + nb + '）') +
      '<optgroup label="國小（第 1–20 關）">' + stg.filter(function (n) { return n <= 20; }).map(function (n) { return opt(n, '第 ' + n + ' 關'); }).join('') + '</optgroup>' +
      '<optgroup label="國中（第 21–60 關）">' + stg.filter(function (n) { return n > 20; }).map(function (n) { return opt(n, '第 ' + n + ' 關'); }).join('') + '</optgroup></select>';
    var chips = [['all', '全部']].concat(LV_NAME.map(function (n, i) { return [String(i), i ? '★' + i + ' ' + n : n]; }));
    var modes = MODES.map(function (md) { var n = ids.filter(function (id) { return modeOk(md[0], id); }).length; return '<button type="button" data-mode="' + md[0] + '"' + (n ? '' : ' disabled title="這些單字沒有可以用這個模式練習的字"') + '><span>' + md[1] + '</span>' + md[2] + '</button>'; }).join('');
    return '<main class="zl-c wide"><section class="zl-card zl-cards"><h3><img src="' + IMG + 'ar-vocab.webp" alt="">單字卡<small>共 ' + ids.length + ' 個單字</small></h3>' +
      '<div class="zl-fbar">' + sel + '<div class="zl-chips">' + chips.map(function (c) { return '<button type="button" data-cf="' + c[0] + '" class="' + (String(V.cf) === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      '<input class="zl-q" type="search" placeholder="🔍 搜尋英文或中文" value="' + esc(V.cq || '') + '"></div>' +
      '<div class="zl-modes"><b>用這 ' + ids.length + ' 個字練習</b>' + modes + '</div>' +
      (ids.length ? '<div class="zl-wcs">' + shown.map(function (id) {
        var w = m[id], l = lvOf(id), mb = bookOf(id);
        return '<button type="button" class="zl-wc" data-card="' + id + '">' + (mb && !mb.done ? '<em class="bk">錯題</em>' : '') + '<span class="zl-wp">' + picHtml(w) + '</span><b>' + esc(w.en) + '</b><small>' + esc(zhOf(w)) + '</small><i class="zl-st lv' + l + '" title="' + LV_NAME[l] + '">' + stars(l) + '</i></button>';
      }).join('') + '</div>' + (ids.length > shown.length ? '<button type="button" class="zl-btn zl-more" data-more>顯示更多（還有 ' + (ids.length - shown.length) + ' 個）</button>' : '')
        : '<p class="zl-empty">' + (V.cr === 'book' ? '🎉 錯題本是空的！' : V.cr === 'learned' ? '還沒有學過的單字，先選一個關卡開始吧！' : '沒有符合的單字') + '</p>') + '</section></main>';
  }
  function bindCards(ov) {
    var s = ov.querySelector('[data-cr]'); if (!s) return;
    s.onchange = function () { V.cr = s.value; V.cn = 0; V.cq = ''; paint(); };
    ov.querySelectorAll('[data-cf]').forEach(function (b) { b.onclick = function () { V.cf = b.dataset.cf; V.cn = 0; paint(); }; });
    var q = ov.querySelector('.zl-q'), tm = 0;
    q.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { V.cq = q.value; V.cn = 0; paint(); var q2 = document.querySelector('#zlOv .zl-q'); if (q2) { q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); } }, 350); };
    ov.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { practice('card', { mode: b.dataset.mode, ids: cardList() }); }; });
    ov.querySelectorAll('[data-card]').forEach(function (b) { b.onclick = function () { cardOpen(b.dataset.card); }; });
    var more = ov.querySelector('[data-more]'); if (more) more.onclick = function () { V.cn = (V.cn || 120) + 120; paint(); };
  }
  function nextTip(id, l) {
    var w = by()[id], r = words()[id] || {};
    return ['答對一次「英選中」或「中選英」', '「英選中」和「中選英」都要答對過', '答對一次聽音題（聽音選字）', w.spell ? '答對一次拼字題（字母拼字或聽寫）' : '這個字不考拼字，再答對一次就升級',
      '在不同的 2 天答對、總共答對 3 次以上（現在 ' + ((r.d || []).length) + ' 天、' + (r.ok || 0) + ' 次）', '已經完全掌握了！記得偶爾複習喔'][l];
  }
  function bookTxt(mb) {
    if (!mb) return '';
    if (mb.done) return '已克服（' + new Date(mb.done).toLocaleDateString('zh-TW') + '）';
    if (mb.s === 0) return '待訂正：再答對一次就算訂正';
    var D = window.CG && CG.learn ? CG.learn.days() : [1, 3, 7, 14, 30];
    return '第 ' + D[mb.s - 1] + ' 天複習' + (mb.due <= Date.now() ? '：今天要複習' : '：' + new Date(mb.due).toLocaleDateString('zh-TW'));
  }
  function cardOpen(id) {
    var w = by()[id]; if (!w) return;
    var r = words()[id] || {}, l = lvOf(id), mb = bookOf(id), sen = sentOf(id), f = r.f || 0;
    var sk = [[f & 1, '看英文認得意思'], [f & 2, '看中文想得起英文'], [f & 4, '聽得懂發音'], [w.spell ? f & 8 : 1, w.spell ? '拼得出來' : '不考拼字（片語、縮寫）']];
    var el = document.getElementById('zlCd'); if (!el) { el = document.createElement('div'); el.id = 'zlCd'; el.className = 'zl-pr'; document.body.appendChild(el); }
    el.hidden = false;
    el.innerHTML = '<div class="zl-prc zl-cd"><div class="zl-prh"><b>單字卡</b><span>' + (w.lv === 'elem' ? '國小' : '國中') + '・第 ' + w.stage + ' 關</span><button type="button" class="zl-x" data-cdx aria-label="關閉">✕</button></div>' +
      '<div class="zl-cdm"><div class="zl-cdp">' + picHtml(w) + '</div><div class="zl-cdi"><b class="zl-en">' + esc(w.en) + '</b>' +
      '<div class="zl-pbtn"><button type="button" class="zl-btn" data-say="' + esc(w.en) + '">🔊 發音</button><button type="button" class="zl-btn" data-slow="' + esc(w.en) + '">🐢 慢慢唸</button></div>' +
      '<p class="zl-mean">' + esc(posZh(w)) + '</p>' +
      (sen ? '<div class="zl-sen"><p>' + esc(sen[0]).replace(/\[([^\]]+)\]/, '<u>$1</u>') + ' <button type="button" class="zl-say" data-say="' + esc(sen[0].replace(/[\[\]]/g, '')) + '" aria-label="播放例句">🔊</button></p><small>' + esc(sen[1]) + '</small></div>' : '') + '</div></div>' +
      '<div class="zl-cdl"><h4>熟練度：' + stars(l) + ' <span>' + LV_NAME[l] + '</span></h4><div class="zl-lvs">' + LV_NAME.slice(1).map(function (n, i) { return '<i class="' + (i < l ? 'on' : '') + '">' + n + '</i>'; }).join('') + '</div>' +
      '<p class="zl-next">下一步：' + esc(nextTip(id, l)) + '</p><ul class="zl-skill">' + sk.map(function (x) { return '<li class="' + (x[0] ? 'ok' : '') + '">' + (x[0] ? '✓' : '○') + ' ' + x[1] + '</li>'; }).join('') + '</ul>' +
      '<p class="zl-cds">答對 ' + (r.ok || 0) + ' 次・答錯 ' + (r.bad || 0) + ' 次' + ((r.d || []).length ? '・最近答對：' + r.d.slice(-3).map(function (d) { return String(d).slice(5).replace('-', '/'); }).join('、') : '') + '</p></div>' +
      '<div class="zl-cdb">' + (mb && !mb.done ? '<span class="zl-bk">📕 錯題本・' + esc(bookTxt(mb)) + '</span>' : mb && mb.done ? '<span class="zl-bk ok">🏅 ' + esc(bookTxt(mb)) + '</span><button type="button" class="zl-btn" data-add>再加入錯題本</button>' : '<button type="button" class="zl-btn" data-add>📕 加入錯題本</button>') +
      '<button type="button" class="zl-btn gold" data-stg>練習第 ' + w.stage + ' 關的單字</button></div></div>';
    el.querySelector('[data-cdx]').onclick = function () { el.hidden = true; el.innerHTML = ''; };
    el.onclick = function (e) { if (e.target === el) { el.hidden = true; el.innerHTML = ''; } };
    el.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { say(b.dataset.say); }; });
    el.querySelector('[data-slow]').onclick = function () { say(w.en, true); };
    var add = el.querySelector('[data-add]'); if (add) add.onclick = function () { if (CG.learn.addBook(id)) toast('已加入錯題本'); cardOpen(id); paint(); };
    el.querySelector('[data-stg]').onclick = function () { el.hidden = true; el.innerHTML = ''; V.view = 'cards'; V.cr = String(w.stage); V.cf = 'all'; V.cq = ''; V.cn = 0; paint(); };
    setTimeout(function () { say(w.en); }, 200);
  }

  /* ---------- 智慧錯題本 ---------- */
  function bookHtml() {
    var now = Date.now(), all = bookAll(), D = window.CG && CG.learn ? CG.learn.days() : [1, 3, 7, 14, 30], m = by();
    var pend = all.filter(function (x) { return !x.mb.done && x.mb.s === 0; }), due = all.filter(function (x) { return !x.mb.done && x.mb.s > 0 && x.mb.due <= now; }),
      wait = all.filter(function (x) { return !x.mb.done && x.mb.s > 0 && x.mb.due > now; }), gone = all.filter(function (x) { return x.mb.done; });
    var tab = V.bt || 'today', list = tab === 'today' ? pend.concat(due) : tab === 'done' ? gone : pend.concat(due, wait);
    list.sort(function (a, b) { return tab === 'done' ? b.mb.done - a.mb.done : (a.mb.due - b.mb.due); });
    var steps = ['答錯', '訂正'].concat(D.map(function (d) { return '第 ' + d + ' 天'; }), ['已克服']);
    var at = function (i) { return i === 0 ? pend.length : i === steps.length - 1 ? gone.length : i === 1 ? 0 : all.filter(function (x) { return !x.mb.done && x.mb.s === i - 1; }).length; };
    var todayN = pend.length + due.length, s = st();
    return '<main class="zl-c wide"><section class="zl-card zl-book"><h3><img src="' + IMG + 'm-time.webp" alt="">智慧錯題本<small>今日計畫「錯題訂正」' + cnt('wrong', s) + ' / 5</small></h3>' +
      '<div class="zl-tiles">' + tile(pend.length, '個', '待訂正') + tile(due.length, '個', '今天要複習') + tile(wait.length, '個', '複習中') + tile(gone.length, '個', '已克服') + '</div>' +
      '<div class="zl-flow">' + steps.map(function (t, i) { return '<div class="' + (i === 0 ? 'bad' : i === steps.length - 1 ? 'ok' : '') + '"><b>' + t + '</b>' + (i === 1 ? '<small>答對一次</small>' : '<small>' + at(i) + ' 個</small>') + '</div>'; }).join('<span>➜</span>') + '</div>' +
      '<p class="zl-note">在任何地方答錯的單字都會放進錯題本。先「訂正」（再答對一次），之後在第 1、3、7、14、30 天各複習一次，全部答對就「已克服」；複習時答錯會重新開始。越後面的複習題目越難（聽力 → 拼字 → 聽寫）。</p>' +
      '<div class="zl-tabs">' + [['today', '今天要做（' + todayN + '）'], ['all', '全部錯題（' + (pend.length + due.length + wait.length) + '）'], ['done', '已克服（' + gone.length + '）']].map(function (t) { return '<button type="button" data-bt="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') +
      (todayN ? '<button type="button" class="zl-btn gold" data-pr="book">▶ 開始複習（' + Math.min(10, todayN) + ' 題）</button>' : '') + '</div>' +
      (list.length ? '<div class="zl-tbl tall"><table><thead><tr><th></th><th>單字</th><th>中文</th><th>答錯</th><th>加入</th><th>複習進度（1・3・7・14・30 天）</th><th>狀態</th></tr></thead><tbody>' +
        list.slice(0, 200).map(function (x) {
          var w = m[x.id], mb = x.mb, passed = mb.done ? D.length : Math.max(0, mb.s - 1), stt = mb.done ? '<em class="ok">已克服</em>' : mb.s === 0 ? '<em class="bad">待訂正</em>' : mb.due <= now ? '<em class="due">今天複習</em>' : '<em>' + new Date(mb.due).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }) + '</em>';
          return '<tr><td><button type="button" class="zl-say" data-say="' + esc(w.en) + '" aria-label="播放發音">🔊</button></td><td><button type="button" class="zl-wlink" data-card="' + x.id + '">' + esc(w.en) + '</button></td><td>' + esc(zhOf(w)) + '</td><td>' + (mb.n || 0) + ' 次</td><td>' + new Date(mb.add).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }) + '</td>' +
            '<td><span class="zl-dots">' + D.map(function (d, i) { return '<i class="' + (i < passed ? 'on' : (!mb.done && mb.s - 1 === i ? 'now' : '')) + '" title="第 ' + d + ' 天">' + d + '</i>'; }).join('') + '</span></td><td>' + stt + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="zl-empty">' + (tab === 'today' ? '🎉 今天的錯題都完成了！' : tab === 'done' ? '還沒有克服的錯題，加油！' : '🎉 錯題本是空的！<br><small>在單字冒險、小測驗、單字卡答錯的單字會出現在這裡。</small>') + '</p>') + '</section></main>';
  }
  function bindBook(ov) {
    ov.querySelectorAll('[data-bt]').forEach(function (b) { b.onclick = function () { V.bt = b.dataset.bt; paint(); }; });
    ov.querySelectorAll('.zl-book [data-card]').forEach(function (b) { b.onclick = function () { cardOpen(b.dataset.card); }; });
  }
  function quizHtml(L) {
    var d = L.days[today()] || {}, s = st();
    return '<section class="zl-card zl-qz"><h3>今日小測驗' + (done('quiz', s) ? '<small class="ok">✓ 今天已通過</small>' : '') + '</h3><img src="' + IMG + 'm-quiz.webp" alt="">' +
      '<ul class="zl-rule"><li>10 題單字題（看英文選中文、看中文選英文、聽音選字）</li><li>答對 8 題（80 分）以上算通過，完成今日計畫的「小測驗」</li><li>每題只算第一次作答；答錯的字會放進錯題本</li></ul>' +
      (d.qz != null ? '<p class="zl-best">今天最高分：<b>' + d.qz + '</b> 分</p>' : '') + '<button type="button" class="zl-btn big gold" data-pr="quiz">開始測驗</button></section>' +
      qzFormal();
  }
  function qzFormal() { // 小測驗頁：正式測驗成績（各單元的最佳評等）
    var B = cRead().best, um = units().m, ids = Object.keys(B).filter(function (k) { return um[k]; }), cnt = {};
    CRS_ORD.forEach(function (g) { cnt[g] = 0; }); ids.forEach(function (k) { if (cnt[B[k].grade] != null) cnt[B[k].grade]++; });
    var o = cRead(), recent = ids.sort(function (a, b) { return ((o.u[b] || {}).at || 0) - ((o.u[a] || {}).at || 0); }).slice(0, 6);
    return '<section class="zl-card zl-qf"><h3>課程正式測驗<small>SSS・S・A・B・C 評等</small></h3>' +
      '<ul class="zl-rule"><li>每個單元完成「學習、聽說、讀寫、遊戲」後參加，' + CRS_N + ' 題、' + CRS_MIN + ' 分鐘，' + CRS_PASS + ' 分通過</li><li>' + (cloudOn() ? '考卷由雲端出題，交卷後由雲端改分、記錄成績和發獎勵' : '本機預覽模式：在這台電腦改分') + '</li><li>評等獎勵每個單元只發一次，考到更好的評等補發差額</li></ul>' +
      '<div class="zl-gsum">' + CRS_ORD.slice().reverse().map(function (g) { return '<span>' + gradeTag({ grade: g }) + '<b>' + cnt[g] + '</b></span>'; }).join('') + '</div>' +
      (recent.length ? '<ul class="zl-qrec">' + recent.map(function (k) { return '<li><button type="button" class="zl-wlink" data-cu="' + k + '">' + esc(um[k].name) + '</button>' + gradeTag(B[k]) + '<span>' + B[k].score + ' 分</span></li>'; }).join('') + '</ul>' : '') +
      '<button type="button" class="zl-btn big" data-area="course">前往我的課程</button></section>';
  }
  function recordHtml(L) {
    var D30 = lastDays(L, 30), all = Object.keys(L.days).map(function (k) { return L.days[k]; });
    var sec = all.reduce(function (a, r) { return a + (r.sec || 0); }, 0), ask = all.reduce(function (a, r) { return a + (r.ask || 0); }, 0), ok = all.reduce(function (a, r) { return a + (r.ok || 0); }, 0);
    var days = all.filter(function (r) { return r.ask >= 10; }).length, M = mastery(), learned = M.slice(1).reduce(function (a, b) { return a + b; }, 0);
    var D14 = lastDays(L, 14).reverse();
    return '<main class="zl-c wide"><section class="zl-card"><h3>學習紀錄<small>紀錄存在你的存檔裡，換裝置登入也看得到</small></h3><div class="zl-tiles six">' +
      tile(Math.round(sec / 60), '分鐘', '累積有效學習') + tile(days, '天', '學習天數') + tile(streak(L), '天', '連續學習') + tile(ask, '題', '累積答題') + tile(ask ? Math.round(ok / ask * 100) : 0, '%', '正確率') + tile(learned, '個', '學過的單字') + '</div>' +
      barsHtml(D30, false) + '</section><div class="zl-row2"><section class="zl-card"><h3>單字熟練度<small>共 ' + learned + ' 個</small></h3>' + masteryHtml(M) + lvList(M) + '<p class="zl-note">熟練度：看懂中英文 → 聽得懂 → 拼得出來 → 不同天答對 3 次以上才算完全掌握。</p></section>' +
      '<section class="zl-card"><h3>最近 14 天</h3><div class="zl-tbl"><table><thead><tr><th>日期</th><th>有效學習</th><th>答題</th><th>正確率</th><th>新單字</th><th>今日計畫</th></tr></thead><tbody>' +
      D14.map(function (x) { var r = x.r; return '<tr><td>' + x.d.slice(5).replace('-', '/') + '</td><td>' + Math.round(r.sec / 60) + ' 分</td><td>' + r.ask + '</td><td>' + (r.ask ? Math.round(r.ok / r.ask * 100) + '%' : '—') + '</td><td>' + (r.nw || 0) + '</td><td>' + (r.tk ? r.tk + ' / 5' : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div></section></div></main>';
  }
  function bind(ov) {
    ov.querySelector('.zl-x').onclick = close;
    ov.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { V.view = b.dataset.v; if (V.view === 'course') V.cu = ''; paint(); }; });
    ov.querySelectorAll('[data-claim]').forEach(function (b) { b.onclick = function () { claim(b.dataset.claim); }; });
    ov.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { area(b.dataset.go); }; });
    ov.querySelectorAll('[data-area]').forEach(function (b) { b.onclick = function () { area(b.dataset.area); }; });
    ov.querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { practice(b.dataset.pr); }; });
    ov.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { say(b.dataset.say); }; });
    bindCards(ov); bindBook(ov); bindCourse(ov); bindPron(ov); bindClass(ov);
  }
  function area(k) {
    if (k === 'card') { V.view = 'cards'; return paint(); }
    if (k === 'pron' || k === 'psent' || k === 'pair') { V.view = 'pron'; return paint(); }
    if (k === 'course') { V.view = 'course'; var lu = cRead().last; V.cu = lu && units().m[lu] ? lu : ''; return paint(); }
    if (k === 'wq' || k === 'word') { close(); var b = document.getElementById('wordAdventure'); if (b) b.click(); setLast('wq', '單字冒險'); return; }
    if (k === 'ab') { if (!window.ZBook) return toast('有聲書圖書館載入中，請稍後再試'); var ac = ZBook.cont(); return ZBook.open({ from: 'learn', id: ac && !ac.done ? ac.id : '', go: 1 }); }
    if (k === 'read') { if (window.ZRead) ZRead.open({ from: isOpen() ? 'learn' : 'home' }); else toast('閱讀探索載入中，請稍後再試'); return; }
    if (k === 'game') return window.ZPark ? ZPark.open() : toast('遊樂園沒有載入，請重新整理網頁');
    practice(k);
  }
  function todo(name) { // 首頁按鈕
    var M = { 我的學習: 'home', 學習紀錄: 'record', 班級任務: 'class' };
    if (M[name]) { open(M[name]); return true; }
    if (name === '文法魔法書') { practice('grammar'); return true; }
    if (name === '發音練習') { open('pron'); return true; }
    if (name === '閱讀探索') { area('read'); return true; }
    return false;
  }

  /* ---------- 練習：錯題本、複習、單字卡 8 種模式、小測驗、文法、發音 ---------- */
  var P = null;
  function others(w, n, test) { // 干擾選項：同程度、文字不同的字
    return shuffle(bank().filter(function (x) { return x.id !== w.id && x.lv === w.lv && x.en !== w.en && zhOf(x) !== zhOf(w) && (!test || test(x)); })).slice(0, n);
  }
  function wordQ(id, type) {
    var w = by()[id], same = others(w, 3);
    if (type === 'e2z') return { id: id, type: type, ask: '<b class="zl-en">' + esc(w.en) + '</b><button type="button" class="zl-say" data-say="' + esc(w.en) + '">🔊</button><p>選出正確的中文</p>', opts: shuffle([{ t: zhOf(w), ok: 1 }].concat(same.map(function (x) { return { t: zhOf(x) }; }))), en: w.en };
    if (type === 'listen') return { id: id, type: type, ask: '<button type="button" class="zl-say big" data-say="' + esc(w.en) + '">🔊</button><p>聽發音，選出正確的單字</p>', opts: shuffle([{ t: w.en, ok: 1 }].concat(same.map(function (x) { return { t: x.en }; }))), en: w.en, auto: 1 };
    return { id: id, type: 'z2e', ask: '<b class="zl-zh">' + esc(zhOf(w)) + '</b><p>選出正確的英文單字</p>', opts: shuffle([{ t: w.en, ok: 1 }].concat(same.map(function (x) { return { t: x.en }; }))), en: w.en };
  }
  function makeQ(id, mode) {
    var w = by()[id];
    if (mode === 'e2z' || mode === 'z2e' || mode === 'listen') return wordQ(id, mode);
    if (mode === 'flash') return { id: id, flash: 1, en: w.en };
    if (mode === 'pic') return { id: id, type: 'z2e', ask: '<div class="zl-bigpic">' + picHtml(w) + '</div><p>這是哪一個單字？</p>', opts: shuffle([{ t: w.en, ok: 1 }].concat(others(w, 3, function (x) { return !(picOf(x) && picOf(w) && picOf(x).emoji === picOf(w).emoji); }).map(function (x) { return { t: x.en }; }))), en: w.en };
    if (mode === 'cloze') {
      // 干擾項用「詞性不同」的字，避免兩個答案都說得通（例如 This is my ___：father／brother）；大小寫跟空格一致
      var sen = sentOf(id), ans = sen[0].match(/\[([^\]]+)\]/)[1], pool = [], up = /^[A-Z]/.test(ans);
      var posSet = function (x) { var o = []; (x.s || []).forEach(function (s) { String(s[0]).split('/').forEach(function (p) { o.push(p); }); }); return o; }, mine = posSet(w);
      var caseFix = function (t, proper) { return up ? t.charAt(0).toUpperCase() + t.slice(1) : (!proper && /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t); }; // 專有名詞（Monday、Taiwan）保持大寫
      shuffle(bank().filter(function (x) { return x.lv === w.lv && x.id !== id && !posSet(x).some(function (p) { return mine.indexOf(p) >= 0; }); })).some(function (x) {
        var s2 = sentOf(x.id); if (!s2) return false; var a2 = caseFix(s2[0].match(/\[([^\]]+)\]/)[1], /^[A-Z]/.test(x.en) && x.en !== 'I');
        if (a2.toLowerCase() !== ans.toLowerCase() && pool.indexOf(a2) < 0) pool.push(a2); return pool.length >= 3;
      });
      return { id: id, type: 'cloze', ask: '<b class="zl-gq">' + esc(sen[0]).replace(/\[[^\]]+\]/, '<u class="zl-blank">＿＿＿</u>') + '</b><p>選出放進空格的字</p>', opts: shuffle([{ t: ans, ok: 1 }].concat(pool.map(function (t) { return { t: t }; }))), en: sen[0].replace(/[\[\]]/g, ''), tip: sen[1] };
    }
    if (mode === 'spell') {
      var tiles = shuffle(w.ans.split('').filter(function (c) { return /[a-zA-Z]/.test(c); }));
      return { id: id, type: 'spell', input: 'tiles', ans: w.ans, tiles: tiles, typed: [], ask: '<b class="zl-zh">' + esc(zhOf(w)) + '</b><button type="button" class="zl-say" data-say="' + esc(w.en) + '">🔊</button><p>按字母拼出這個單字</p>', en: w.en };
    }
    if (mode === 'dict') return { id: id, type: 'spell', input: 'text', ans: w.ans, ask: '<button type="button" class="zl-say big" data-say="' + esc(w.en) + '">🔊</button><p>聽發音，打出這個單字（' + esc(zhOf(w)) + '）</p>', en: w.en, auto: 1 };
    return wordQ(id, 'z2e');
  }
  function bookQ(id) { // 錯題本：越後面的複習越難（中選英 → 聽音 → 英選中 → 拼字 → 聽寫）
    var mb = bookOf(id), s = mb ? mb.s : 1, sp = modeOk('spell', id);
    return makeQ(id, s === 0 ? 'z2e' : s === 1 ? 'listen' : s === 2 ? 'e2z' : s === 3 ? (sp ? 'spell' : 'z2e') : (sp ? 'dict' : 'listen'));
  }
  var PR_NAME = { book: '錯題本複習', review: '單字複習', quiz: '今日小測驗', grammar: '文法小練習', pron: '發音練習', card: '單字卡練習', psent: '句子跟讀', pair: '聽音辨字', asgp: '任務練習', asgl: '任務練習', asgfix: '任務訂正' };
  function practice(kind, opt) {
    if (!user()) return toast('請先登入');
    if (window.CG && CG.learn) CG.learn.ready();
    if (kind === 'wrong') kind = 'book';
    var qs = [], mode = '';
    if (kind === 'book' || kind === 'review') {
      var ids = kind === 'book' ? wrongIds().slice(0, 10) : reviewIds(5);
      if (!ids.length) return toast(kind === 'book' ? '今天的錯題都完成了，太棒了！' : '目前沒有需要複習的單字');
      qs = ids.map(bookQ);
    } else if (kind === 'card') {
      mode = opt && opt.mode;
      var ok = ((opt && opt.ids) || []).filter(function (id) { return modeOk(mode, id); });
      if (!ok.length) return toast('這些單字沒有可以用「' + MODE_NAME[mode] + '」練習的字');
      if (/^(e2z|z2e|listen|pic|cloze)$/.test(mode) && bank().length < 8) return toast('單字題庫還沒載入，請稍後再試');
      qs = shuffle(ok).slice(0, mode === 'flash' ? 20 : 10).map(function (id) { return makeQ(id, mode); });
    } else if (kind === 'quiz') {
      var ps = pool(10); if (ps.length < 4) return toast('單字題庫還沒載入，請稍後再試');
      qs = ps.slice(0, 10).map(function (id, i) { return wordQ(id, ['e2z', 'z2e', 'listen'][i % 3]); });
    } else if (kind === 'grammar') {
      qs = shuffle(GRAM).slice(0, 5).map(function (g) { return { ask: '<b class="zl-gq">' + esc(g[0]) + '</b><p>選出正確的答案</p>', opts: shuffle([{ t: g[1], ok: 1 }, { t: g[2] }, { t: g[3] }]), tip: g[4], g: 1 }; });
    } else if (kind === 'pron') {
      var pp = opt && opt.ids ? opt.ids.filter(sayable) : pronIds('rec', 5); if (!pp.length) return toast('單字題庫還沒載入，請稍後再試');
      qs = pp.slice(0, opt && opt.asg ? 30 : 5).map(pronQ);
    } else if (kind === 'psent') {
      qs = ((opt && opt.ids) || []).filter(function (id) { return sentOf(id); }).slice(0, 5).map(sentQ); if (!qs.length) return toast('沒有可以跟讀的例句');
    } else if (kind === 'pair') {
      qs = pairQs(10); if (qs.length < 4) return toast('單字題庫還沒載入，請稍後再試');
    } else if (kind === 'unit') {
      var uu = units().m[opt && opt.unit]; if (!uu) return;
      qs = unitQs(uu, opt.step); if (!qs.length) return toast(opt.step === 5 ? '沒有要訂正的單字' : '這個單元的單字不夠練習');
    } else if (kind === 'match') {
      var um2 = units().m[opt && opt.unit]; if (!um2) return;
      var pick = shuffle(um2.ids.filter(function (id) { return by()[id]; })), rounds = [], cur = [], seenT = {};
      pick.forEach(function (id) { // 每回合最多 6 對；同一回合裡英文、中文都不重複
        if (rounds.length * 6 + cur.length >= 12) return;
        var w = by()[id], z = zhOf(w); if (seenT['e' + w.en] || seenT['z' + z]) return;
        seenT['e' + w.en] = seenT['z' + z] = 1; cur.push(id);
        if (cur.length === 6) { rounds.push(cur); cur = []; seenT = {}; }
      });
      if (cur.length >= 2) rounds.push(cur); else if (cur.length && rounds.length) rounds[rounds.length - 1] = rounds[rounds.length - 1].concat(cur);
      if (!rounds.length) return toast('這個單元的單字不夠玩配對');
      qs = rounds.map(function (r) { return { tiles: shuffle(r.map(function (id) { return { id: id, side: 'en', text: by()[id].en }; }).concat(r.map(function (id) { return { id: id, side: 'zh', text: zhOf(by()[id]) }; }))), sel: null }; });
    } else if (kind === 'asgp' || kind === 'asgl' || kind === 'asgfix') {
      var ag0 = agOf(opt && opt.asg); if (!ag0) return toast('找不到這個任務');
      qs = agQs(kind, ag0); if (!qs.length) return toast(kind === 'asgfix' ? '沒有要訂正的單字' : '單字題庫還沒載入，請稍後再試');
    } else return;
    P = { kind: kind, mode: mode, qs: qs, i: 0, ok: 0, first: true, fixed: 0, added: 0, opt: opt || null, right: [], miss: 0, t0: Date.now() };
    if (!(opt && (opt.unit || opt.asg))) setLast(kind, kind === 'card' ? '單字卡・' + MODE_NAME[mode] : PR_NAME[kind]);
    var el = document.getElementById('zlPr'); if (!el) { el = document.createElement('div'); el.id = 'zlPr'; el.className = 'zl-pr'; document.body.appendChild(el); } el.dataset.quiz = P && P.kind === 'quiz' ? '1' : ''; el.dataset.au = kind;
    el.hidden = false; prPaint();
  }
  function prClose() { var el = document.getElementById('zlPr'); if (el) { el.hidden = true; el.innerHTML = ''; } if (P && P.tm) clearInterval(P.tm); P = null; recDrop(); if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { } recStop(); paint(); }
  function prTitle() { if (P.opt && P.opt.asg) { var a0 = agOf(P.opt.asg); return '班級任務・' + esc(a0 ? a0.title : '') + (P.kind === 'asgfix' ? '・訂正' : ''); } if (P.opt && P.opt.unit) { var u0 = units().m[P.opt.unit]; return (u0 ? u0.name.replace(/^.*?・/, '') + '・' : '') + STEPS[P.opt.step][2]; } return P.kind === 'card' ? '單字卡・' + MODE_NAME[P.mode] : PR_NAME[P.kind]; }
  function mine(url) { var a = new Audio(url); return window.AM && AM.voice ? AM.voice(a) || a : a; } // 播自己的錄音：背景音樂讓開
  function prPaint() {
    var el = document.getElementById('zlPr'); if (!el || !P) return;
    var head = '<div class="zl-prh"><b>' + prTitle() + '</b><span>' + Math.min(P.i + 1, P.qs.length) + ' / ' + P.qs.length + '</span><button type="button" class="zl-x" data-prx aria-label="離開">✕</button></div>' +
      '<div class="zl-prog"><i style="width:' + Math.round(P.i / P.qs.length * 100) + '%"></i></div>';
    if (P.i >= P.qs.length) { el.innerHTML = '<div class="zl-prc">' + head + prEnd() + '</div>'; prBind(el); return; }
    var q = P.qs[P.i];
    if (P.kind === 'match') { el.innerHTML = '<div class="zl-prc wide">' + head + matchHtml(q) + '</div>'; prBind(el); matchBind(el, q); return; }
    if (P.kind === 'pron' || q.pron) { el.innerHTML = '<div class="zl-prc">' + head + pronHtml(q) + '</div>'; prBind(el); pronBind(el, q); return; }
    if (q.flash) { el.innerHTML = '<div class="zl-prc">' + head + flashHtml(q) + '</div>'; prBind(el); flashBind(el, q); return; }
    if (q.input) { el.innerHTML = '<div class="zl-prc">' + head + '<div class="zl-ask">' + q.ask + '</div>' + spellHtml(q) + '<p class="zl-fb"></p></div>'; prBind(el); spellBind(el, q); if (q.auto) setTimeout(function () { say(q.en); }, 250); return; }
    el.innerHTML = '<div class="zl-prc">' + head + '<div class="zl-ask">' + q.ask + '</div><div class="zl-opts">' + q.opts.map(function (o, i) { return '<button type="button" data-o="' + i + '">' + esc(o.t) + '</button>'; }).join('') + '</div><p class="zl-fb"></p></div>';
    prBind(el);
    if (q.auto) setTimeout(function () { say(q.en); }, 250);
    el.querySelectorAll('[data-o]').forEach(function (b) { b.onclick = function () { prAnswer(b, q.opts[+b.dataset.o]); }; });
  }
  function prBind(el) {
    var x = el.querySelector('[data-prx]'); if (x) x.onclick = function () { if (P && P.i < P.qs.length && P.i > 0 && !confirm('還沒做完，確定要離開嗎？（已完成的進度會保留）')) return; prClose(); };
    el.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { say(b.dataset.say); }; });
    var again = el.querySelector('[data-again]'); if (again) again.onclick = function () { var k = P.kind, o = P.opt || (P.kind === 'card' ? { mode: P.mode, ids: P.qs.map(function (q) { return q.id; }) } : null); if (P.tm) clearInterval(P.tm); practice(k, o); };
    var back = el.querySelector('[data-back]'); if (back) back.onclick = prClose;
  }
  function prMark(q, ok) { // 每次作答的紀錄：第一次作答算熟練度；錯題本練習答對就訂正／前進一格
    var first = P.first; P.first = false;
    if (q.g) { if (first) ans(ok, false); }
    else if (q.id && window.CG && CG.learn) {
      var b0 = bookOf(q.id), s0 = b0 ? (b0.done ? 9 : b0.s) : -1;
      if (first) CG.learn.record(q.id, q.type, ok);
      if (ok && first && P.kind !== 'quiz') CG.learn.fix(q.id); // 只有第一次就答對才算訂正／複習成功（答錯後再選對不算，避免故意答錯刷任務）
      var b1 = bookOf(q.id), s1 = b1 ? (b1.done ? 9 : b1.s) : -1;
      if (ok && s0 >= 0 && s0 < 9 && s1 !== s0) P.fixed++;
    }
    if (ok && first) { P.ok++; if (q.id && P.right.indexOf(q.id) < 0) P.right.push(q.id); }
    return first;
  }
  function prNext(ms) { P.lock = true; setTimeout(function () { if (!P) return; P.lock = false; P.i++; P.first = true; prPaint(); }, ms); }
  function prAnswer(b, o) {
    var q = P.qs[P.i], el = document.getElementById('zlPr'), fb = el.querySelector('.zl-fb');
    if (b.disabled || P.lock) return;
    var first = prMark(q, !!o.ok);
    if (o.ok) {
      b.classList.add('right');
      if (q.en) say(q.en);
      fb.innerHTML = (first ? '答對了！' : '對了！這個字先放在錯題本，之後再複習') + (q.tip ? '<small>' + esc(q.tip) + '</small>' : '');
      fb.className = 'zl-fb ok'; prNext(q.tip ? 1900 : 1000);
      return;
    }
    b.classList.add('wrong'); b.disabled = true;
    if (P.kind === 'quiz') { // 測驗：只算第一次，顯示正解後進下一題
      el.querySelectorAll('[data-o]').forEach(function (x) { x.disabled = true; if (q.opts[+x.dataset.o].ok) x.classList.add('right'); });
      fb.textContent = '正解：' + q.opts.filter(function (x) { return x.ok; })[0].t; fb.className = 'zl-fb bad'; prNext(1600);
    } else { fb.textContent = '再想一想，選出正確的答案'; fb.className = 'zl-fb bad'; }
  }
  /* 字母拼字（按字母）／聽寫（自己打字） */
  function letters(q) { return q.ans.split('').filter(function (c) { return /[a-zA-Z]/.test(c); }); }
  function spellHtml(q) {
    if (q.input === 'text') return '<div class="zl-dict"><input class="zl-din" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="在這裡打字"><button type="button" class="zl-btn gold" data-chk>確認</button></div>';
    var typed = q.typed.map(function (i) { return q.tiles[i]; }), k = 0;
    return '<div class="zl-slots">' + q.ans.split('').map(function (c) { if (!/[a-zA-Z]/.test(c)) return '<i class="fix">' + (c === ' ' ? '&nbsp;' : esc(c)) + '</i>'; var t = typed[k++]; return '<i class="' + (t ? 'on' : '') + '">' + esc(t || '') + '</i>'; }).join('') + '</div>' +
      '<div class="zl-tiles2">' + q.tiles.map(function (c, i) { return '<button type="button" data-t="' + i + '"' + (q.typed.indexOf(i) >= 0 ? ' disabled' : '') + '>' + esc(c) + '</button>'; }).join('') + '<button type="button" class="back" data-bk aria-label="刪掉一個字母">⌫</button></div>';
  }
  function spellCheck(q, val, el) {
    var fb = el.querySelector('.zl-fb'), norm2 = function (t) { return String(t).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim(); };
    var ok = norm2(val) === norm2(q.ans) || (q.input === 'tiles' && norm2(val) === norm2(letters(q).join('')));
    var first = prMark(q, ok);
    if (ok) { say(q.en); fb.innerHTML = first ? '拼對了！' : '對了！這個字先放在錯題本，之後再複習'; fb.className = 'zl-fb ok'; prNext(1100); return; }
    fb.innerHTML = '正確拼法：<b class="zl-ansb">' + esc(q.ans) + '</b><small>看清楚以後再拼一次</small>'; fb.className = 'zl-fb bad';
    if (q.input === 'tiles') { q.typed = []; setTimeout(function () { if (P && P.qs[P.i] === q) { var keep = fb.innerHTML; prPaint(); var f2 = document.querySelector('#zlPr .zl-fb'); if (f2) { f2.innerHTML = keep; f2.className = 'zl-fb bad'; } } }, 900); }
    else { var inp = el.querySelector('.zl-din'); inp.value = ''; inp.focus(); }
  }
  function spellBind(el, q) {
    if (q.input === 'text') {
      var inp = el.querySelector('.zl-din'), go = function () { if (P.lock || !inp.value.trim()) return; spellCheck(q, inp.value, el); };
      el.querySelector('[data-chk]').onclick = go;
      inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      setTimeout(function () { inp.focus(); }, 100);
      return;
    }
    el.querySelectorAll('[data-t]').forEach(function (b) {
      b.onclick = function () {
        if (P.lock) return; q.typed.push(+b.dataset.t);
        if (q.typed.length >= letters(q).length) { var v = '', k = 0; q.ans.split('').forEach(function (c) { v += /[a-zA-Z]/.test(c) ? q.tiles[q.typed[k++]] : c; }); prPaint(); spellCheck(q, v, document.getElementById('zlPr')); }
        else prPaint();
      };
    });
    el.querySelector('[data-bk]').onclick = function () { if (!P.lock) { q.typed.pop(); prPaint(); } };
  }
  /* 翻卡記憶：看單字 → 翻面看意思 → 自己判斷記得／還不熟（還不熟會放進錯題本） */
  function flashHtml(q) {
    var w = by()[q.id], sen = sentOf(q.id);
    return '<div class="zl-flip' + (q.open ? ' open' : '') + '" data-flip><div class="zl-fface"><span class="zl-wp big">' + picHtml(w) + '</span><b class="zl-en">' + esc(w.en) + '</b><small>點卡片翻面</small></div>' +
      '<div class="zl-fback"><b class="zl-en">' + esc(w.en) + '</b><p class="zl-mean">' + esc(posZh(w)) + '</p>' + (sen ? '<p class="zl-sen2">' + esc(sen[0]).replace(/\[([^\]]+)\]/, '<u>$1</u>') + '<br><small>' + esc(sen[1]) + '</small></p>' : '') + '</div></div>' +
      '<div class="zl-pbtn"><button type="button" class="zl-btn" data-say="' + esc(w.en) + '">🔊 發音</button></div>' +
      '<div class="zl-pbtn zl-fbtn"' + (q.open ? '' : ' hidden') + '><button type="button" class="zl-btn" data-no>🤔 還不熟</button><button type="button" class="zl-btn gold" data-yes>😊 我記得</button></div>';
  }
  function flashBind(el, q) {
    setTimeout(function () { say(q.en); }, 200);
    el.querySelector('[data-flip]').onclick = function () { q.open = !q.open; this.classList.toggle('open', q.open); el.querySelector('.zl-fbtn').hidden = !q.open; };
    el.querySelector('[data-yes]').onclick = function () { if (P.lock) return; P.ok++; prNext(150); };
    el.querySelector('[data-no]').onclick = function () { if (P.lock) return; if (window.CG && CG.learn && CG.learn.addBook(q.id)) P.added++; prNext(150); };
  }
  function prEnd() {
    var k = P.kind, n = P.qs.length, msg = '', ok = true, un = P.opt && P.opt.unit ? unitEnd() : '', ag = P.opt && P.opt.asg ? agEnd() : '';
    if (k === 'match') {
      msg = '<p class="zl-score ok">' + Math.round((Date.now() - P.t0) / 1000) + '<small>秒</small></p><p>全部配對完成！配錯 ' + P.miss + ' 次' + (P.miss ? '' : '，太厲害了！') + '</p>';
    } else if (k === 'quiz') {
      var score = Math.round(P.ok / n * 100); ok = score >= 80;
      var L = logRead(), d = dayRec(L, today()); d.qz = Math.max(d.qz || 0, score); logSave(L);
      if (ok && DT()) DT().record('quiz');
      msg = '<p class="zl-score' + (ok ? ' ok' : '') + '">' + score + '<small>分</small></p><p>' + (ok ? '通過了！今日計畫「小測驗」完成 ✓' : '答對 8 題以上才算通過，再挑戰一次吧！') + '</p>';
    } else if (k === 'grammar') {
      if (DT()) DT().record('grammar');
      msg = '<p class="zl-score ok">' + P.ok + '<small>/ ' + n + '</small></p><p>文法小練習完成！今日計畫「文法練習」完成 ✓</p>';
    } else if (k === 'pron' || k === 'psent') {
      msg = pronEndHtml(k);
    } else if (k === 'pair') {
      msg = '<p class="zl-score ok">' + P.ok + '<small>/ ' + n + '</small></p><p>聽音辨字完成！第一次就聽對 ' + P.ok + ' 題</p>';
    } else if (k === 'card' && P.mode === 'flash') {
      msg = '<p class="zl-score ok">' + P.ok + '<small>/ ' + n + ' 記得</small></p><p>' + (P.added ? P.added + ' 個還不熟的字放進錯題本了，記得去複習！' : '全部都記得，太厲害了！') + '</p>';
    } else {
      msg = '<p class="zl-score ok">' + P.ok + '<small>/ ' + n + '</small></p><p>' + (P.fixed ? '錯題本前進了 ' + P.fixed + ' 個字，今日計畫「錯題訂正」' + cnt('wrong') + ' / 5' : k === 'card' ? '第一次就答對 ' + P.ok + ' 題，答錯的字已放進錯題本' : '複習完成！') + '</p>';
    }
    return '<div class="zl-end"><img src="' + IMG + (ok ? 'trophy' : 'm-quiz') + '.webp" alt="">' + msg + un + ag + '<div class="zl-ebtn">' + (ag && k !== 'asgp' ? '' : '<button type="button" class="zl-btn" data-again>再練一次</button>') + '<button type="button" class="zl-btn gold" data-back>' + (ag ? '回到班級任務' : un ? '回到單元' : '回到我的學習') + '</button></div></div>';
  }
  /* ---------- 發音練習（第四階段）：單字跟讀、句子跟讀、聽音辨字 ----------
     語音辨識由瀏覽器提供，只拿辨識出來的文字打分數；不錄音、不存聲音。
     「錄音回放」預設關閉：打開後錄下的聲音只放在這台裝置的記憶體裡播放，不上傳、不存檔，換題或離開就刪除。 */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, MR = window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  var PASS_PRON = 60;
  function pkey() { return 'zodiac_pron_' + user(); }
  function pRead() { var o = jget(pkey()) || {}; if (!o.w || typeof o.w !== 'object') o.w = {}; if (!o.set || typeof o.set !== 'object') o.set = {}; if (!o.days || typeof o.days !== 'object') o.days = {}; return o; }
  function pSave(o) { var ks = Object.keys(o.days).sort(); while (ks.length > 60) delete o.days[ks.shift()]; jset(pkey(), o); }
  function pSet() { // 發音設定（存在 zodiac_pron_<帳號>，跟著存檔）
    var s = pRead().set, sp = +s.speed; if (SPEEDS.indexOf(sp) < 0) sp = s.rate === 'slow' ? .75 : 1;
    return { speed: sp, voice: s.voice || '', acc: s.acc === 'gb' ? 'gb' : 'us', rec: s.rec === true, sr: s.sr !== false, auto: s.auto !== false, reps: Math.max(1, Math.min(5, Math.round(+s.reps) || 3)), src: s.src || 'rec' };
  }
  var SPEEDS = [.5, .75, 1, 1.25];
  function pLv(s, sent) { // 跟讀分數：用瀏覽器辨識出來的文字和正確答案比對（僅供參考，不是專業發音評分）
    if (s == null) return { k: 'self', t: '已跟讀', i: '✓' };
    return s >= (sent ? 90 : 95) ? { k: 'ok', t: s + ' 分', i: '✅' } : s >= PASS_PRON ? { k: 'mid', t: s + ' 分', i: '🟡' } : { k: 'bad', t: s + ' 分', i: '🔁' };
  }
  function pWeak(r, sent) { return !!r && (r.sr || (r.b && r.b !== PASS_PRON)) && (r.b || 0) < (sent ? 90 : 95); } // 有辨識紀錄、但最高分還沒到 95 分（句子 90 分）
  function recStop() { if (rec) { try { rec.abort(); } catch (e) { } rec = null; } }
  function norm(t) { return String(t || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, ''); }
  var NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function numWord(n) { n = +n; if (n < 20) return NUM[n]; if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + NUM[n % 10] : ''); if (n === 100) return 'one hundred'; return String(n); }
  var HOMO = { two: ['to', 'too'], to: ['two', 'too'], too: ['to', 'two'], four: ['for'], for: ['four'], i: ['eye', 'aye'], eight: ['ate'], one: ['won'], right: ['write'], write: ['right'], see: ['sea'], sea: ['see'], hear: ['here'], here: ['hear'], son: ['sun'], sun: ['son'], there: ['their', "they're"], their: ['there'], by: ['buy', 'bye'], buy: ['by', 'bye'], no: ['know'], know: ['no'], new: ['knew'], meet: ['meat'], meat: ['meet'], week: ['weak'], red: ['read'], blue: ['blew'], hour: ['our'], our: ['hour'], dear: ['deer'], flower: ['flour'], pear: ['pair', 'pare'], wear: ['where'], where: ['wear'], night: ['knight'], tail: ['tale'], road: ['rode'], mail: ['male'], eye: ['i', 'aye'] };
  function toks(t) { // 辨識結果 → 單字（數字轉成英文，例如 10 → ten）
    return String(t || '').toLowerCase().replace(/\d+/g, function (d) { return ' ' + numWord(d) + ' '; }).replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(String);
  }
  function lev(a, b) { var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= n; i++) d[i] = i; for (i = 1; i <= m; i++) { var p = d[0]; d[0] = i; for (j = 1; j <= n; j++) { var t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[n]; }
  function sim(a, b) { if (!a || !b) return 0; if (a === b) return 1; return Math.max(0, 1 - lev(a, b) / Math.max(a.length, b.length)); }
  function homoOf(w) { var o = (HOMO[w] || []).slice(); Object.keys(HOMO).forEach(function (k) { if (HOMO[k].indexOf(w) >= 0 && o.indexOf(k) < 0) o.push(k); }); return o; }
  function hasSeq(ws, tw) { for (var i = 0; i + tw.length <= ws.length; i++) if (tw.every(function (t, k) { return ws[i + k] === t; })) return true; return false; }
  function scoreWord(target, alts) { // 單字：辨識到這個字（或同音字）＝100，否則看拼法有多接近（差一點點也會扣比較多分）
    var tw = toks(target), tj = tw.join(''), homo = tw.length === 1 ? homoOf(tw[0]) : [], best = 0, heard = '', part = '';
    alts.forEach(function (a) {
      var ws = toks(a), j = ws.join(''), s = 0, pt = j;
      if (j === tj || hasSeq(ws, tw) || ws.some(function (w) { return homo.indexOf(w) >= 0; })) { s = 1; pt = tj; }
      else { s = sim(j, tj); for (var i = 0; i + tw.length <= ws.length; i++) { var w2 = ws.slice(i, i + tw.length).join(''), s2 = sim(w2, tj); if (s2 > s) { s = s2; pt = w2; } } s = Math.min(s * s, .9); }
      if (s > best || !heard) { if (s >= best) { best = s; heard = a; part = pt; } }
    });
    var r = { score: Math.round(best * 100), heard: heard }; r.diff = wordDiff(target, r.score >= 100 ? tj : part); return r;
  }
  function wordDiff(target, heard) { // 逐字母對齊：找出目標單字裡哪幾個字母（哪一段）沒唸對
    var T = String(target), tl = T.toLowerCase(), pos = [], a = '', h = norm(heard), i, j;
    for (i = 0; i < tl.length; i++) if (/[a-z]/.test(tl[i])) { pos.push(i); a += tl[i]; }
    var m = a.length, n = h.length, D = [];
    for (i = 0; i <= m; i++) { D[i] = []; for (j = 0; j <= n; j++) D[i][j] = !i ? j : !j ? i : Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === h[j - 1] ? 0 : 1)); }
    var bad = [], got = [], pre = ''; for (i = 0; i < m; i++) { bad.push(false); got.push(''); }
    i = m; j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === h[j - 1] ? 0 : 1)) { if (a[i - 1] !== h[j - 1]) bad[i - 1] = true; got[i - 1] = h[j - 1] + got[i - 1]; i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { bad[i - 1] = true; i--; } // 這個字母沒唸出來
      else { if (i > 0) { bad[i - 1] = true; got[i - 1] += h[j - 1]; } else pre = h[j - 1] + pre; j--; } // 多唸了聲音
    }
    var segs = [], tips = [];
    if (h && m) for (i = 0; i < m; i++) if (bad[i]) {
      var k = i, g = ''; while (k < m && bad[k]) { g += got[k]; k++; }
      var want = a.slice(i, k), where = i === 0 ? '開頭' : k === m ? '結尾' : '中間';
      tips.push(where + '的「' + want + '」' + (g ? '聽起來像「' + g + '」' : '沒有唸出來'));
      segs.push([i, k]); i = k - 1;
    }
    if (h && pre) tips.unshift('開頭多了「' + pre + '」的音');
    var html = '', b = {}; segs.forEach(function (x) { for (var q = x[0]; q < x[1]; q++) b[pos[q]] = 1; });
    for (i = 0; i < T.length; i++) html += b[i] ? '<u class="pbad">' + esc(T[i]) + '</u>' : esc(T[i]);
    return { html: html, tips: h ? tips : ['沒有聽到這個字，先聽標準發音再唸一次'] };
  }
  function diffHtml(d) { return d && d.tips.length ? '<span class="zl-pdiff"><b>' + d.html + '</b><small>' + d.tips.map(esc).join('；') + '</small></span>' : ''; }
  function sentTips(q) { var w = q.en.split(/\s+/), m = []; if (q.hit) toks(q.en).forEach(function (t, i) { if (q.hit[i] === false) m.push(t); }); return m.length ? '<span class="zl-pdiff"><small>沒唸清楚的字：' + m.map(esc).join('、') + '（紅色的字）</small></span>' : ''; }
  function scoreSent(target, alts) { // 句子：每個字有沒有被唸出來（順序依序比對，拼法很接近也算）
    var tw = toks(target), best = { score: -1 };
    alts.forEach(function (a) {
      var ws = toks(a), hit = tw.map(function () { return false; }), k = 0;
      tw.forEach(function (t, i) {
        for (var j = k; j < ws.length && j < k + 4; j++) if (ws[j] === t || homoOf(t).indexOf(ws[j]) >= 0 || (t.length > 3 && sim(ws[j], t) >= .75)) { hit[i] = true; k = j + 1; break; }
      });
      var sc = Math.round(hit.filter(Boolean).length / Math.max(1, tw.length) * 100);
      if (sc > best.score) best = { score: sc, hit: hit, heard: a };
    });
    return best;
  }
  function verdict(s) { return s >= 90 ? '唸得非常好！' : s >= 75 ? '唸得不錯！' : s >= PASS_PRON ? '還可以，再唸清楚一點會更好' : '再試一次，先聽標準發音'; }
  function pronQ(id) { var w = by()[id]; return { pron: 1, id: id, en: w.en, zh: zhOf(w), rep: 0, fail: 0, sc: [], need: pSet().reps }; }
  function sentQ(id) { var s = sentOf(id); return { pron: 1, sent: 1, id: id, en: s[0].replace(/[\[\]]/g, ''), zh: s[1], rep: 0, fail: 0, sc: [], need: Math.min(3, pSet().reps) }; }
  function sayable(id) { var w = by()[id]; return w && !w.off && !/[()\/]/.test(w.en); }
  /* 聽音辨字：自動找出只差一個字母的字（ship／shop、cat／hat） */
  var PAIRS = null;
  function pairList() {
    if (PAIRS && PAIRS.n === bank().length) return PAIRS.list;
    var ws = bank().filter(function (w) { return !w.off && /^[a-z]{3,8}$/.test(w.ans); }), byLen = {}, list = [];
    ws.forEach(function (w) { (byLen[w.ans.length] = byLen[w.ans.length] || []).push(w); });
    Object.keys(byLen).forEach(function (k) { var L = byLen[k]; for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) { var a = L[i].ans, b = L[j].ans, d = 0; for (var c = 0; c < a.length && d < 2; c++) if (a[c] !== b[c]) d++; if (d === 1 && zhOf(L[i]) !== zhOf(L[j])) list.push([L[i].id, L[j].id]); } });
    PAIRS = { n: bank().length, list: list }; return list;
  }
  function pairQs(n) {
    var W = words(), all = pairList(), mine = all.filter(function (p) { return W[p[0]] || W[p[1]]; });
    var src = shuffle(mine.length >= n ? mine : mine.concat(shuffle(all.filter(function (p) { return mine.indexOf(p) < 0 && by()[p[0]].lv === 'elem'; })))).slice(0, n);
    return src.map(function (p) {
      var k = Math.random() < .5 ? 0 : 1, a = by()[p[k]], b = by()[p[1 - k]];
      return { g: 1, pair: 1, ask: '<button type="button" class="zl-say big" data-say="' + esc(a.en) + '">🔊</button><p>聽聽看，是哪一個字？</p>', opts: shuffle([{ t: a.en, ok: 1 }, { t: b.en }]), en: a.en, auto: 1, tip: a.en + '：' + zhOf(a) + '　' + b.en + '：' + zhOf(b) };
    });
  }
  function pronIds(src, n) { // 要練習的單字：今日推薦／需要加強／錯題本／某一關
    var W = words(), P0 = pRead().w, m = by(), ids;
    if (src === 'weak') ids = Object.keys(P0).filter(function (id) { return m[id] && pWeak(P0[id]); }).sort(function (a, b) { return P0[a].b - P0[b].b; });
    else if (src === 'all') ids = shuffle(Object.keys(W).filter(function (id) { return m[id]; }));
    else if (src === 'book') ids = shuffle(bookAll().filter(function (x) { return !x.mb.done; }).map(function (x) { return x.id; }));
    else if (/^\d+$/.test(String(src))) { var sg = (window.STAGES || []).filter(function (s) { return s.stage === +src; })[0]; ids = shuffle(sg ? sg.words.slice() : []); }
    else { // 今日推薦：分數低的 → 學過但還沒練過發音的 → 其他學過的
      var learned = Object.keys(W).filter(function (id) { return m[id]; });
      ids = shuffle(learned.filter(function (id) { return pWeak(P0[id]); })).concat(shuffle(learned.filter(function (id) { return !P0[id]; })), shuffle(learned.filter(function (id) { return P0[id] && !pWeak(P0[id]); })));
      if (ids.length < n) ids = ids.concat(pool(n * 2).filter(function (id) { return ids.indexOf(id) < 0; }));
    }
    return ids.filter(sayable).slice(0, n);
  }
  function pronNote(q, best) { // 記下這個字（或句子）的最好分數；不存聲音。回傳 true＝今天第一次練這個字（每日任務才算數）
    if (!q.id) return false; var o = pRead(), k = (q.sent ? 's:' : '') + q.id, r = o.w[k] = o.w[k] || { n: 0, b: 0 }, d = today();
    r.n++; if (best != null) { r.b = Math.max(r.b || 0, best); r.l = best; r.sr = 1; } else if (!r.b) r.b = PASS_PRON; r.d = d;
    var dd = o.days[d] = o.days[d] || { n: 0, sum: 0, c: 0 }; dd.n++; if (best != null) { dd.sum += best; dd.c++; }
    if (!Array.isArray(dd.ids)) dd.ids = []; var fresh = dd.ids.indexOf(k) < 0; if (fresh) dd.ids.push(k);
    pSave(o); return fresh;
  }
  /* 錄音回放：只在記憶體裡，換題、離開就刪除 */
  var REC = { url: '', mr: null, stream: null };
  function recDrop() { if (REC.mr && REC.mr.state === 'recording') try { REC.mr.stop(); } catch (e) { } if (REC.stream) REC.stream.getTracks().forEach(function (t) { t.stop(); }); if (REC.url) URL.revokeObjectURL(REC.url); REC = { url: '', mr: null, stream: null }; }
  function recStart(btn, done) {
    recDrop(); recStop();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [], mr = new MediaRecorder(stream); REC.stream = stream; REC.mr = mr;
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = function () { stream.getTracks().forEach(function (t) { t.stop(); }); REC.stream = null; if (!chunks.length) return done(''); REC.url = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' })); done(REC.url); };
      mr.start(); btn.textContent = '⏺ 錄音中…（再按一下停止）'; btn.onclick = function () { if (mr.state === 'recording') mr.stop(); };
      setTimeout(function () { if (mr.state === 'recording') mr.stop(); }, 6000);
    }).catch(function () { toast('沒有麥克風權限，不能錄音'); done(''); });
  }
  function pronHtml(q) { // 跟讀挑戰：聽標準發音 → 跟著唸 → 每次都有辨識回饋；唸滿設定的次數才換下一個
    var w = by()[q.id], cfg = pSet(), sr = SR && cfg.sr, words2 = q.sent ? toks(q.en) : [], need = q.need || 3;
    var reps = ''; for (var i = 0; i < need; i++) { var s = q.sc[i], L = i < q.rep ? pLv(s, q.sent) : null; reps += '<li class="' + (L ? 'done ' + L.k : i === q.rep ? 'now' : '') + '"><b>第 ' + (i + 1) + ' 次</b><span>' + (L ? L.i + ' ' + L.t : i === q.rep ? '🎙️ 跟讀中' : '等待') + '</span></li>'; }
    return '<div class="zl-pron"><p class="zl-pmt">' + (q.sent ? '💬 句子跟讀挑戰' : '🎧 單字跟讀挑戰') + '<small>第 ' + (P.i + 1) + ' / ' + P.qs.length + ' 個</small></p>' +
      (q.sent ? '<p class="zl-psen">' + q.en.split(/\s+/).map(function (t) { return '<span class="pw' + (q.hit && q.hit[words2.indexOf(toks(t)[0])] === false ? ' miss' : q.hit ? ' hit' : '') + '">' + esc(t) + '</span>'; }).join(' ') + '</p>'
      : (w && picOf(w) ? '<span class="zl-wp">' + picHtml(w) + '</span>' : '') + '<b class="zl-en big">' + esc(q.en) + '</b>') + '<p class="zl-zh2">' + esc(q.zh) + '</p>' +
      '<div class="zl-pbtn"><button type="button" class="zl-btn" data-say="' + esc(q.en) + '">🔊 聆聽標準發音</button><button type="button" class="zl-btn" data-slow>🐢 慢速發音</button></div>' +
      '<ol class="zl-rsteps">' + reps + '</ol>' +
      (sr ? '<button type="button" class="zl-micbig" data-mic><img src="' + IMG + 'pr-mic.webp" alt=""><span>點擊麥克風開始跟讀</span></button>' : '') +
      '<div class="zl-pbtn"><button type="button" class="zl-btn' + (sr ? '' : ' gold big') + '" data-self' + (sr && q.fail < 2 ? ' hidden' : '') + '>✓ 我跟著唸了</button></div>' +
      '<p class="zl-fb"></p>' +
      (cfg.rec && MR ? '<div class="zl-pbtn zl-recb"><button type="button" class="zl-btn" data-rec>🎙️ 錄下來聽聽看</button><button type="button" class="zl-btn" data-play hidden>▶ 播放我的聲音</button></div>' : '') +
      '<p class="zl-priv">' + (sr ? '分數是把瀏覽器聽到的文字和正確答案比對算出來的，紅色底線是沒唸對的地方；<b>僅供參考，不等於專業的發音評分</b>。本遊戲不錄音、不儲存聲音；部分瀏覽器會把聲音送到瀏覽器公司的伺服器辨識。' : SR ? '語音辨識已在發音設定裡關閉，請聽完後跟著唸，再按「我跟著唸了」。' : '這個瀏覽器沒有語音辨識，請聽完後跟著唸，再按「我跟著唸了」。') +
      (cfg.rec && MR ? '<br>錄音只在這台裝置播放，不會上傳或存檔，換下一題或離開就會刪除。' : '') + '</p></div>';
  }
  function pronBind(el, q) {
    var cfg = pSet(), need = q.need || 3;
    if (cfg.auto && !q.played) { q.played = 1; setTimeout(function () { say(q.en); }, 300); } // 自動播放：每個字第一次出現時唸一次
    el.querySelector('[data-slow]').onclick = function () { say(q.en, true); };
    var fb = el.querySelector('.zl-fb');
    var keepFb = function () { var h = fb.innerHTML, c = fb.className; prPaint(); var f = document.querySelector('#zlPr .zl-fb'); if (f) { f.innerHTML = h; f.className = c; } };
    var step = function (score) {
      q.sc[q.rep] = score; q.rep++; ans(score == null || score >= PASS_PRON, false);
      if (q.rep >= need) {
        var got = q.sc.filter(function (x) { return x != null; }), best = got.length ? Math.max.apply(null, got) : null, fresh = pronNote(q, best), L = pLv(best, q.sent);
        if (fresh && DT()) DT().record('pron', 1); // 每日任務：今天練過的同一個字不重複計算
        P.scores = (P.scores || []).concat(best != null ? [best] : []); P.res = (P.res || []).concat([{ en: q.en, b: best, sent: !!q.sent, diff: q.diff && q.bs === best ? q.diff : null }]);
        prPaint(); var f2 = document.querySelector('#zlPr .zl-fb'); if (f2) { f2.innerHTML = (q.sent ? '這個句子' : '這個字') + '完成了 ✓　' + L.i + ' ' + L.t + (fresh ? '' : '<small>今天已經練過這個字，不重複計算每日任務</small>'); f2.className = 'zl-fb ok'; }
        recDrop(); setTimeout(function () { if (!P) return; P.i++; P.ok++; prPaint(); }, 1500);
      } else keepFb();
    };
    el.querySelector('[data-self]').onclick = function () { step(null); };
    var rb = el.querySelector('[data-rec]'), pb = el.querySelector('[data-play]');
    if (rb) {
      var arm = function () { rb.onclick = function () { recStart(rb, function (url) { rb.textContent = '🎙️ 再錄一次'; arm(); if (url && pb) { pb.hidden = false; mine(url).play().catch(function () { }); } }); }; };
      arm(); if (REC.url && pb) pb.hidden = false;
      if (pb) pb.onclick = function () { if (REC.url) mine(REC.url).play().catch(function () { }); };
    }
    var mic = el.querySelector('[data-mic]'), lab = mic && mic.querySelector('span');
    if (mic) mic.onclick = function () {
      recStop(); if (REC.mr && REC.mr.state === 'recording') return;
      try { rec = new SR(); } catch (e) { rec = null; }
      if (!rec) { q.fail = 2; prPaint(); return; }
      rec.lang = cfg.acc === 'gb' ? 'en-GB' : 'en-US'; rec.interimResults = false; rec.maxAlternatives = 5;
      mic.disabled = true; mic.classList.add('on'); lab.textContent = '👂 聽你唸…'; fb.textContent = ''; fb.className = 'zl-fb';
      var got = false;
      rec.onresult = function (e) {
        got = true; var alts = [], r0 = e.results[0]; for (var i = 0; i < r0.length; i++) alts.push(r0[i].transcript);
        var r = q.sent ? scoreSent(q.en, alts) : scoreWord(q.en, alts), L = pLv(r.score, q.sent), heard = '<small>聽起來像「' + esc(r.heard || alts[0] || '…') + '」</small>';
        if (q.sent) q.hit = r.hit;
        var wrong = q.sent ? sentTips(q) : diffHtml(r.diff);
        if (!q.sent && r.diff && (q.bs == null || r.score >= q.bs)) { q.bs = r.score; q.diff = r.diff; } // 記下這個字最好那一次哪裡沒唸對
        if (L.k === 'ok') { fb.innerHTML = '<b class="zl-plv ok">✅ ' + r.score + ' 分</b>' + verdict(r.score) + wrong; fb.className = 'zl-fb ok'; setTimeout(function () { step(r.score); }, wrong ? 1600 : 700); }
        else if (L.k === 'mid') { // 60～94 分：算這一次，但再放一次慢速發音
          fb.innerHTML = '<b class="zl-plv mid">🟡 ' + r.score + ' 分</b>' + verdict(r.score) + wrong + heard; fb.className = 'zl-fb mid';
          if (cfg.auto) setTimeout(function () { say(q.en, true); }, 500); setTimeout(function () { step(r.score); }, 2200);
        } else { // 請重試：不算次數，重新播放慢速發音
          q.fail++; fb.innerHTML = '<b class="zl-plv bad">🔁 ' + r.score + ' 分</b>先聽慢速發音，再跟著唸一次' + wrong + heard; fb.className = 'zl-fb bad';
          setTimeout(function () { say(q.en, true); }, 500);
          if (q.sent) return keepFb();
          mic.disabled = false; mic.classList.remove('on'); lab.textContent = '再唸一次'; var sf = el.querySelector('[data-self]'); if (sf && q.fail >= 2) sf.hidden = false;
        }
      };
      rec.onerror = function (e) { got = true; mic.disabled = false; mic.classList.remove('on'); lab.textContent = '點擊麥克風開始跟讀'; q.fail = Math.max(q.fail, 2); var sf = el.querySelector('[data-self]'); if (sf) sf.hidden = false; fb.textContent = e.error === 'not-allowed' ? '沒有麥克風權限，可以到「發音設定 → 測試麥克風」檢查，或改按「我跟著唸了」' : '沒有聽清楚，再試一次或按「我跟著唸了」'; fb.className = 'zl-fb bad'; };
      rec.onend = function () { if (!got) { mic.disabled = false; mic.classList.remove('on'); lab.textContent = '點擊麥克風開始跟讀'; } };
      try { rec.start(); } catch (e) { mic.disabled = false; mic.classList.remove('on'); }
    };
  }
  function pronEndHtml(k) { // 一組練完：每個字的最高分、哪裡沒唸對、需要加強的字
    var R = P.res || [], c = { ok: 0, mid: 0, bad: 0, self: 0 };
    R.forEach(function (x) { c[pLv(x.b, x.sent).k]++; });
    return '<p class="zl-score ok">' + R.length + '<small>' + (k === 'psent' ? '個句子' : '個單字') + '</small></p><p>' + (k === 'psent' ? '句子跟讀' : '單字跟讀') + '完成！今日計畫「發音練習」' + cnt('pron') + ' / 5</p>' +
      '<div class="zl-pres">' + [['ok', '✅ ' + (k === 'psent' ? 90 : 95) + ' 分以上'], ['mid', '🟡 60～' + (k === 'psent' ? 89 : 94) + ' 分'], ['bad', '🔁 不到 60 分'], ['self', '✓ 自己確認']].filter(function (x) { return c[x[0]]; }).map(function (x) { return '<span class="' + x[0] + '">' + x[1] + ' <b>' + c[x[0]] + '</b></span>'; }).join('') + '</div>' +
      (R.length ? '<ul class="zl-prl">' + R.map(function (x) { var L = pLv(x.b, x.sent); return '<li class="' + L.k + '"><button type="button" class="zl-say" data-say="' + esc(x.en) + '" aria-label="播放發音">🔊</button><b>' + (x.diff && x.b < 100 ? x.diff.html : esc(x.en)) + '</b><em>' + L.i + ' ' + L.t + '</em>' + (x.diff && x.b < 100 && x.diff.tips.length ? '<small class="zl-ptip">' + x.diff.tips.map(esc).join('；') + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '') +
      (c.mid + c.bad ? '<p><small>還沒到 95 分的字放進了「需要加強的發音」，之後可以再練習</small></p>' : '');
  }
  /* 發音練習頁：左 20% 選單、中間 50% 練習與統計、右邊 30% 需要加強的字與發音設定 */
  var PMODES = [['word', 'pr-word', '單字跟讀', '聽英文單字，跟讀 3 次，確認辨識結果'], ['sent', 'pr-sent', '句子跟讀', '朗讀完整句子，練習語調及連續發音'], ['pair', 'pr-pair', '聽音辨字', '辨別相似發音（ship／shop），訓練聽力']];
  function voices() { return ZV.list(); } // 最好聽的排前面
  function vShort(v) { return String(v.name).replace(/^Microsoft |^Google /, '').replace(/ Online \(Natural\).*| - English.*/, ''); }
  function pronStats() {
    var o = pRead(), m = by(), wk = Object.keys(o.w).filter(function (k) { return k.indexOf('s:') !== 0 && m[k]; });
    var weak = wk.filter(function (k) { return pWeak(o.w[k]); }).sort(function (a, b) { return (o.w[a].b || 0) - (o.w[b].b || 0); });
    return { o: o, wk: wk, weak: weak, ok: wk.filter(function (k) { return (o.w[k].b || 0) >= 95; }).length };
  }
  function pronPageHtml() {
    var S = pronStats(), o = S.o, cfg = pSet(), m = by();
    var td = o.days[today()] || { n: 0 }, src = V.ps || cfg.src, stg = (window.STAGES || []).map(function (s) { return s.stage; }), opt = function (v, t) { return '<option value="' + v + '"' + (String(src) === String(v) ? ' selected' : '') + '>' + t + '</option>'; };
    var vs = voices().filter(function (v) { return (cfg.acc === 'gb' ? /GB/i : /US/i).test(v.lang); }), D7 = []; for (var i = 6; i >= 0; i--) { var d = dayOf(Date.now() - i * 864e5), r = o.days[d] || { n: 0, sum: 0, c: 0 }; D7.push({ d: d, n: r.n }); }
    if (!vs.length) vs = voices();
    var mx = Math.max(5, Math.max.apply(null, D7.map(function (x) { return x.n; }))), bv = ZV.bestAcc(cfg.acc) || ZV.best(), sel = function (cls, list, cur) { return '<select class="' + cls + '">' + list.map(function (x) { return '<option value="' + x[0] + '"' + (String(cur) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; };
    var chk = function (cls, on, ok, t, sub) { return '<label class="zl-chk"><input type="checkbox" class="' + cls + '"' + (on ? ' checked' : '') + (ok ? '' : ' disabled') + '><span>' + t + '<small>' + (ok ? sub : '這個瀏覽器不支援') + '</small></span></label>'; };
    return '<main class="zl-c wide"><div class="zl-prow"><section class="zl-card zl-pm"><h3><img src="' + IMG + 'pr-pair.webp" alt="">發音練習<span class="zl-ptd' + (cnt('pron') >= 5 ? ' ok' : '') + '">' + (cnt('pron') >= 5 ? '✅' : '🎯') + ' 今日練習 <b>' + cnt('pron') + ' / 5</b></span></h3>' +
      '<div class="zl-fbar"><label>練習範圍：<select class="zl-psrc">' + opt('rec', '今日推薦') + opt('weak', '需要加強（' + S.weak.length + '）') + opt('book', '錯題本') + opt('all', '全部已學單字') +
      '<optgroup label="指定教材（單字冒險關卡）">' + stg.map(function (n) { return opt(n, '第 ' + n + ' 關'); }).join('') + '</optgroup></select></label></div>' +
      '<div class="zl-pmodes">' + PMODES.map(function (x) { return '<div class="zl-pmc"><img src="' + IMG + x[1] + '.webp" alt=""><b>' + x[2] + '</b><small>' + (x[0] === 'word' ? '聽英文單字，跟讀 ' + cfg.reps + ' 次，確認辨識結果' : x[3]) + '</small><button type="button" class="zl-btn pur" data-pm="' + x[0] + '">▶ 開始</button></div>'; }).join('') + '</div>' +
      '<div class="zl-tiles zl-ptiles">' + tile(S.wk.length, '個', '📖 練過的單字') + tile(S.ok, '個', '✅ 95 分以上') + tile(td.n, '次', '📅 今日練習') + tile(S.weak.length, '個', '⚠️ 需要加強') + '</div>' +
      '<div class="zl-chart zl-pch" role="img" aria-label="最近 7 天每天練習次數"><small class="zl-cap">📊 近 7 天練習次數</small>' + (D7.some(function (x) { return x.n; }) ? '' : '<p class="zl-pnone">練習之後，這裡會顯示每天練了幾次</p>') + '<div class="zl-bars">' + D7.map(function (x, i) { var h = Math.round(x.n / mx * 100), lab = x.d.slice(5).replace('-', '/'); return '<div class="zl-bc" title="' + lab + '：練習 ' + x.n + ' 次"><em>' + x.n + '</em><i style="height:' + h + '%"' + (i === 6 ? ' class="now"' : '') + '></i><span>' + lab + '</span></div>'; }).join('') + '</div></div></section>' +
      '<div class="zl-pside"><section class="zl-card zl-pw"><h3><span class="zl-spk">✦</span>需要加強的發音</h3>' + (S.weak.length ? '<ul class="zl-wl one">' + S.weak.slice(0, 6).map(function (k) { var w = m[k], L = pLv(o.w[k].b); return '<li><button type="button" class="zl-say" data-say="' + esc(w.en) + '" aria-label="播放發音">🔊</button><b>' + esc(w.en) + '</b><span>' + esc(zhOf(w)) + '</span><em class="' + L.k + '">' + L.t + '</em></li>'; }).join('') + '</ul><button type="button" class="zl-btn pur" data-pweak>練習這些字（' + S.weak.length + '）</button>' : '<div class="zl-pok"><img src="' + IMG + 'pr-ok.webp" alt=""><b>目前沒有待加強單字</b><small>' + (S.wk.length ? '練過的字都達到 95 分以上，太棒了！' : '先從「單字跟讀」開始吧！') + '</small></div>') + '</section>' +
      '<section class="zl-card zl-pset"><h3><img src="' + IMG + 'pr-gear.webp" alt="">發音設定</h3><div class="zl-pgrid">' +
      '<label>發音口音' + sel('zl-pacc', [['us', '美式英文'], ['gb', '英式英文']], cfg.acc) + '</label>' +
      '<label>播放速度' + sel('zl-prate', SPEEDS.map(function (x) { return [x, x + ' 倍' + (x === 1 ? '（一般）' : '')]; }), cfg.speed) + '</label>' +
      '<label>跟讀次數' + sel('zl-preps', [1, 2, 3, 4, 5].map(function (x) { return [x, x + ' 次' + (x === 3 ? '（建議）' : '')]; }), cfg.reps) + '</label>' +
      '<label>標準發音的聲音<select class="zl-pvoice"><option value="">✨ 自動' + (bv ? '：' + esc(vShort(bv)) : '') + '</option>' + vs.map(function (v) { return '<option value="' + esc(v.name) + '|' + esc(v.lang) + '"' + (cfg.voice === v.name + '|' + v.lang ? ' selected' : '') + '>' + (ZV.good(v) ? '⭐ ' : '') + esc(vShort(v)) + '（' + esc(v.lang) + '）</option>'; }).join('') + '</select></label></div>' +
      chk('zl-psr', cfg.sr && SR, !!SR, '語音辨識', '跟讀後顯示辨識結果') + chk('zl-pauto', cfg.auto, true, '自動播放', '每個字出現時先唸一次標準發音') + chk('zl-prec', cfg.rec && MR, !!MR, '錄音回放', '聽聽自己的聲音和標準發音比較') +
      '<div class="zl-mic"><img src="' + IMG + 'pr-mic.webp" alt=""><span>麥克風狀態：<b class="zl-micst ' + (MT.st || '') + '">' + (MT.txt || '尚未檢測') + '</b></span><button type="button" class="zl-btn pur" data-mict>' + (MT.on ? '停止' : '測試麥克風') + '</button></div>' +
      '<div class="zl-mtest"' + (MT.on || MT.res ? '' : ' hidden') + '><div class="zl-vol"><i id="zlVol"></i></div><ul>' + (MT.res || []).map(function (x) { return '<li class="' + (x[0] ? 'ok' : 'bad') + '">' + (x[0] ? '✅' : '⚠️') + ' ' + x[1] + '</li>'; }).join('') + '</ul>' + (MT.on ? '<small>對著麥克風說「Hello」，綠色長條會跟著動</small>' : '') + '</div>' +
      '<p class="zl-note">🔒 隱私：錄音<b>預設不永久儲存</b>，也不會上傳；只記下每個字的辨識結果。<br>ⓘ 語音辨識不等同專業發音評分，結果僅供參考。</p></section></div></div></main>';
  }
  /* 麥克風檢測：裝置權限、音量、語音辨識、網路連線（只在這台裝置測，不錄音、不上傳） */
  var MT = { on: false };
  function micStop() { if (MT.raf) cancelAnimationFrame(MT.raf); if (MT.tm) clearTimeout(MT.tm); if (MT.stream) MT.stream.getTracks().forEach(function (t) { t.stop(); }); if (MT.ac) try { MT.ac.close(); } catch (e) { } MT.on = false; MT.raf = MT.tm = MT.stream = MT.ac = null; }
  function micTest() {
    if (MT.on) { micStop(); return paint(); }
    var res = [[!!SR, SR ? '這個瀏覽器支援語音辨識' : '這個瀏覽器沒有語音辨識（可以用「我跟著唸了」）'], [navigator.onLine !== false, navigator.onLine !== false ? '網路連線正常（語音辨識需要網路）' : '目前沒有網路，語音辨識可能不能用']];
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { MT = { on: false, st: 'bad', txt: '不支援', res: [[false, '這個瀏覽器不能使用麥克風']].concat(res) }; return paint(); }
    MT = { on: true, st: 'wait', txt: '檢測中…', res: res, peak: 0 }; paint();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (!MT.on) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      MT.stream = stream; MT.res = [[true, '已允許使用麥克風']].concat(res);
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        MT.ac = new AC(); var an = MT.ac.createAnalyser(), buf = new Uint8Array(512); an.fftSize = 1024; MT.ac.createMediaStreamSource(stream).connect(an);
        var tick = function () { an.getByteTimeDomainData(buf); var mx = 0; for (var i = 0; i < buf.length; i++) mx = Math.max(mx, Math.abs(buf[i] - 128)); var v = Math.min(100, Math.round(mx / 128 * 180)); MT.peak = Math.max(MT.peak, v); var b = document.getElementById('zlVol'); if (b) b.style.width = v + '%'; MT.raf = requestAnimationFrame(tick); };
        tick();
      }
      MT.st = 'wait'; MT.txt = '請說話…'; paint();
      MT.tm = setTimeout(function () { var pk = MT.peak; micStop(); MT.st = pk >= 12 ? 'ok' : 'mid'; MT.txt = pk >= 12 ? '已就緒' : '音量太小'; MT.res = MT.res.concat([[pk >= 12, pk >= 12 ? '收得到你的聲音' : '幾乎沒有收到聲音，請靠近麥克風或檢查音量']]); paint(); }, 5000);
    }).catch(function (e) { micStop(); MT.st = 'bad'; MT.txt = '沒有權限'; MT.res = [[false, e && e.name === 'NotFoundError' ? '找不到麥克風裝置' : '沒有允許使用麥克風：請按網址列旁邊的🔒，把麥克風改成「允許」']].concat(res); paint(); });
  }
  function bindPron(ov) {
    var s = ov.querySelector('.zl-psrc'); if (!s) { if (MT.on) micStop(); return; }
    var save = function (k, v) { var o = pRead(); o.set[k] = v; pSave(o); };
    s.onchange = function () { V.ps = s.value; save('src', s.value); };
    ov.querySelectorAll('[data-pm]').forEach(function (b) { b.onclick = function () { micStop(); pronGo(b.dataset.pm, V.ps || pSet().src); }; });
    var pw = ov.querySelector('[data-pweak]'); if (pw) pw.onclick = function () { pronGo('word', 'weak'); };
    ov.querySelector('.zl-pvoice').onchange = function () { save('voice', this.value); say('Hello! Nice to meet you.'); };
    ov.querySelector('.zl-pacc').onchange = function () { var o = pRead(); o.set.acc = this.value; o.set.voice = ''; pSave(o); paint(); say('Hello! Nice to meet you.'); };
    ov.querySelector('.zl-prate').onchange = function () { save('speed', +this.value); say('Hello! Nice to meet you.'); };
    ov.querySelector('.zl-preps').onchange = function () { save('reps', +this.value); paint(); };
    ov.querySelector('.zl-psr').onchange = function () { save('sr', this.checked); };
    ov.querySelector('.zl-pauto').onchange = function () { save('auto', this.checked); };
    ov.querySelector('.zl-prec').onchange = function () { save('rec', this.checked); };
    ov.querySelector('[data-mict]').onclick = micTest;
  }
  function pronGo(mode, src) {
    if (mode === 'pair') return practice('pair');
    if (mode === 'sent') { var ids = pronIds(src, 40).filter(function (id) { return !!sentOf(id); }).slice(0, 5); if (!ids.length) return toast('這些單字還沒有例句，換一組試試看'); return practice('psent', { ids: ids }); }
    var w5 = pronIds(src, 5); if (!w5.length) return toast(src === 'weak' ? '沒有需要加強的字' : src === 'book' ? '錯題本裡沒有可以練發音的字' : src === 'all' ? '還沒有學過的單字，先去單字冒險吧！' : '單字題庫還沒載入，請稍後再試');
    practice('pron', { ids: w5 });
  }

  window.addEventListener('daily-task', function () { if (isOpen() && !P && !E) paint(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var cd = document.getElementById('zlCd'); if (cd && !cd.hidden) { cd.hidden = true; cd.innerHTML = ''; } else if (E) { if (E.res) examClose(); } else if (P) prClose(); else if (isOpen()) close(); } });
  if (window.ZC) ZC.use(crsQuiz, crsGrade); // 本機預覽模式的班級任務測驗：用和雲端相同的出題、改分規則
  window.ZLearn = { open: open, close: close, ans: ans, say: say, tx: tx, cloudOn: cloudOn, setLast: setLast, time: addTime, refresh: function () { if (isOpen() && !P) paint(); }, practice: practice, todo: todo, claim: claim, PLAN: PLAN, CHEST: CHEST, GRAM: GRAM, units: function () { return units().list; }, exam: examStart, step: stepGo, asgSync: asgSync, readDone: readDone, asgReadIds: asgReadIds, setVoice: function (v) { var o = pRead(); o.set.voice = String(v || ''); pSave(o); }, voiceKey: function () { return user() ? pSet().voice : ''; }, scoreSent: scoreSent, srOK: function () { return !!SR && pSet().sr; } };
})();
