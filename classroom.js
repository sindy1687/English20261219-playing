/* =====================================================================
   班級任務（我的學習第五階段）：任務規則＋本機預覽模式的模擬雲端
   - 共用規則和雲端 GAS（GAS/星語魔法學院雲端.gs）完全相同
   - 連上雲端時，所有任務、成績、評語、獎勵都由雲端處理；這裡的 local() 只在沒有雲端網址時使用
   ===================================================================== */
(function () {
  'use strict';
  /* ===== 班級任務：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
  var ASG_KINDS = { quiz: '單字測驗', learn: '單字練習', pron: '發音練習', read: '閱讀探索' };
  var ASG_ST = { todo: '未開始', doing: '進行中', fix: '待訂正', wait: '等老師確認', done: '已完成', late: '已過期' };
  var ASG_LIM = { ids: 60, n: [5, 50, 20], min: [3, 60, 15], pass: [50, 100, 80], tries: [0, 10, 0], coin: [0, 2000, 0], gem: [0, 30, 0] }; // [最少, 最多, 預設]
  function asgNum(v, L) { if (v === '' || v === null || v === undefined) return L[2]; v = Math.round(+v); return isNaN(v) ? L[2] : Math.max(L[0], Math.min(L[1], v)); }
  function asgTxt(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').trim().slice(0, n); }
  function asgDay(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); } // 台灣日期
  function asgClean(a, by, rds) { // 老師填的任務 → 存起來的格式（不合規定就丟出錯誤訊息）；rds：閱讀任務可以選的篇章 { id: 1 }
    a = a || {};
    var o = { title: asgTxt(a.title, 40), kind: ASG_KINDS[a.kind] ? a.kind : 'quiz', note: asgTxt(a.note, 200), src: asgTxt(a.src, 40), ids: [],
      n: asgNum(a.n, ASG_LIM.n), min: asgNum(a.min, ASG_LIM.min), pass: asgNum(a.pass, ASG_LIM.pass), tries: asgNum(a.tries, ASG_LIM.tries), fix: !!a.fix,
      due: /^\d{4}-\d{2}-\d{2}$/.test(String(a.due || '')) ? String(a.due) : '', rw: [asgNum((a.rw || [])[0], ASG_LIM.coin), asgNum((a.rw || [])[1], ASG_LIM.gem)],
      to: { cls: [], users: [] } };
    var isR = o.kind === 'read';
    [].concat(a.ids || []).forEach(function (id) { id = String(id); if ((isR ? !!(rds && rds[id]) : by[id] && !by[id].off) && o.ids.indexOf(id) < 0 && o.ids.length < (isR ? 20 : ASG_LIM.ids)) o.ids.push(id); });
    var to = a.to || {};
    [].concat(to.cls || []).forEach(function (c) { c = asgTxt(c, 20); if (c && o.to.cls.indexOf(c) < 0 && o.to.cls.length < 30) o.to.cls.push(c); });
    [].concat(to.users || []).forEach(function (u) { u = asgTxt(u, 30); if (u && o.to.users.indexOf(u) < 0 && o.to.users.length < 300) o.to.users.push(u); });
    if (!o.title) throw new Error('請輸入任務名稱');
    if (isR ? !o.ids.length : o.ids.length < 3) throw new Error(isR ? '請至少選 1 篇閱讀' : '請至少選 3 個單字');
    if (!o.to.cls.length && !o.to.users.length) throw new Error('請選擇要指定給哪些班級或學生');
    return o;
  }
  function asgFor(a, name, cls) { return a.to.users.indexOf(name) >= 0 || (!!cls && a.to.cls.indexOf(cls) >= 0); }
  function asgLate(a, now) { return !!a.due && asgDay(now) > a.due; }
  function asgLeft(a, r) { return a.tries ? Math.max(0, a.tries - (r ? r.n : 0)) : 99; }
  function asgSt(a, r, now) { var s = r && r.st ? r.st : 'todo'; return s !== 'done' && s !== 'wait' && asgLate(a, now) ? 'late' : s; }
  function asgRow0() { return { st: 'todo', n: 0, first: null, best: 0, wrong: [], h: [], ok: false, rep: null, paid: false }; }
  function asgCanStart(a, r, now) { // 可以開始測驗嗎？可以就回傳空字串，不行就回傳原因
    var s = asgSt(a, r, now);
    if (a.kind !== 'quiz') return '這個任務不是測驗';
    if (s === 'late') return '已經過了繳交期限';
    if (s === 'done') return '這個任務已經完成了';
    if (s === 'fix') return '請先訂正答錯的單字，再開始測驗';
    if (!asgLeft(a, r)) return '測驗次數已經用完了，請找老師';
    return '';
  }
  function asgQuiz(a, list, by) { // 任務測驗：用課程的出題規則，題數依老師設定
    var u = { ids: a.ids, adv: false }, qs = [];
    while (qs.length < a.n) { var q = crsQuiz(u, list, by); if (!q.length) break; qs = qs.concat(q); }
    return qs.slice(0, a.n);
  }
  function asgAfter(a, r, g, now) { // 交卷後更新任務成績：通過且（不用訂正或全對）＝完成；要訂正的先變成「待訂正」
    r = r || asgRow0();
    var wrong = [], pass = g.score >= a.pass;
    g.rv.forEach(function (x) { if (!x.ok && wrong.indexOf(x.id) < 0) wrong.push(x.id); });
    r.n++; if (r.first === null || r.first === undefined || r.first === '') r.first = g.score;
    r.best = Math.max(r.best || 0, g.score); r.h = (r.h || []).concat([[g.score, now]]).slice(-20); r.wrong = wrong;
    if (pass) r.ok = true;
    r.st = a.fix && wrong.length ? 'fix' : pass ? 'done' : 'doing';
    return { r: r, pass: pass, pay: r.st === 'done' && !r.paid };
  }
  function asgFixed(a, r) { // 訂正完成：之前通過的話就完成任務，沒通過就可以再考
    if (!r || r.st !== 'fix') throw new Error('現在沒有要訂正的單字');
    r.st = r.ok ? 'done' : 'doing';
    return { r: r, pay: r.st === 'done' && !r.paid };
  }
  function asgReported(a, r, rep) { // 練習／發音任務做完：有獎勵的等老師確認後才發；沒有獎勵的直接完成
    r = r || asgRow0();
    if (a.kind === 'quiz') throw new Error('測驗任務要用測驗完成');
    if (r.st === 'done' || r.st === 'wait') return { r: r, pay: false, already: true };
    rep = rep || {};
    r.rep = { n: asgNum(rep.n, [0, 999, 0]), ok: asgNum(rep.ok, [0, 999, 0]), sec: asgNum(rep.sec, [0, 36000, 0]), avg: asgNum(rep.avg, [0, 100, 0]) };
    var sc = a.kind === 'pron' || a.kind === 'read' ? r.rep.avg : (r.rep.n ? Math.round(r.rep.ok / r.rep.n * 100) : 0); // 發音、閱讀：平均分數；練習：第一次就答對的比例
    r.n = (r.n || 0) + 1; if (r.first === null || r.first === undefined || r.first === '') r.first = sc;
    r.best = Math.max(r.best || 0, sc);
    r.st = a.rw[0] || a.rw[1] ? 'wait' : 'done';
    return { r: r, pay: false };
  }
  /* ===== 班級任務共用規則結束 ===== */
  /* ===== 閱讀管理：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
  var RD_DEF = { first: [100, 30], three: [50, 20] }; // 預設獎勵 [金幣, 冒險經驗值]：第一次完成、第一次三星
  var RD_LIM = { coin: [0, 500], coin3: [0, 300], exp: [0, 200], exp3: [0, 100] };
  var RD_W5 = ['Who', 'What', 'Where', 'When', 'Why', 'How'];
  function rdT(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().slice(0, n); }
  function rdNum(v, L, d) { v = Math.round(+v); return isNaN(v) ? d : Math.max(L[0], Math.min(L[1], v)); }
  function rdRwClean(rw) { rw = rw || {}; var f = rw.first || [], t = rw.three || []; return { first: [rdNum(f[0], RD_LIM.coin, RD_DEF.first[0]), rdNum(f[1], RD_LIM.exp, RD_DEF.first[1])], three: [rdNum(t[0], RD_LIM.coin3, RD_DEF.three[0]), rdNum(t[1], RD_LIM.exp3, RD_DEF.three[1])] }; }
  var RD_QT = ['tf', 'fill', 'order', 'seq', 'cloze', 'match']; // 系統從課文自動出的題型（GM 可以每篇選要哪幾種；選擇題一定有）
  function rdQt(x) { if (!Array.isArray(x)) return RD_QT.slice(); var o = RD_QT.filter(function (k) { return x.indexOf(k) >= 0; }); return o.length ? o : RD_QT.slice(); }
  var RD_TH = 'AFSFADFFFSAFFSFHAFDHFFDAHFSHHFFHHFHDDSSS'; // 閱讀護照：內建第 n 課的主題＝第 n 個字
  var RP_TH = [['A', '🐾', '動物寵物'], ['F', '🏠', '家人家庭'], ['S', '🎒', '學校朋友'], ['H', '🎨', '興趣嗜好'], ['D', '🍎', '食物健康'], ['N', '🔬', '自然科學'], ['W', '🌏', '世界文化'], ['X', '📚', '綜合閱讀']];
  var RP_PER = 5; // 閱讀護照：同一個主題讀完 5 篇集滿一頁
  var RP_PG = [[{ k: 'starCoin', n: 100 }], [{ k: 'starCoin', n: 150 }, { k: 'starGem', n: 2 }], [{ k: 'starCoin', n: 200 }, { k: 'starGem', n: 3 }], [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 5 }]]; // 第 1～4 頁集滿的獎勵
  function rpTh(id, th) { var m = /^b(\d+)$/.exec(String(id)); if (m && +m[1] >= 1 && +m[1] <= RD_TH.length) return RD_TH.charAt(+m[1] - 1); return RP_TH.some(function (x) { return x[0] === th; }) ? th : 'X'; }
  var RA_PASS = 0.6; // 課文朗讀：「辨識成功」加「部分辨識」的句子達到 60% 就算完成
  function rdClean(a, builtin, dataOk) { // 老師填的文章 → 存起來的格式（不合規定就丟出錯誤訊息）；builtin：內建篇章只能改獎勵和年級
    a = a || {};
    var o = { rw: rdRwClean(a.rw), gr: rdT(a.gr, 30), qt: rdQt(a.qt) };
    if (builtin) return o;
    var c = String(a.c || '');
    o.t = rdT(a.t, 80); o.zt = rdT(a.zt, 30); o.lv = rdNum(a.lv, [1, 5], 1); o.th = rpTh('', a.th);
    o.c = /^https:\/\/[^\s"'<>]+$/.test(c) && c.length < 500 ? c : dataOk && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(c) && c.length < 400000 ? c : '';
    o.tr = []; [].concat(a.tr || []).slice(0, 80).forEach(function (x) { x = x || []; var en = rdT(x[1], 300), zh = rdT(x[0], 200); if (en) o.tr.push([zh, en]); });
    o.v = []; [].concat(a.v || []).slice(0, 40).forEach(function (x) { x = x || []; var en = rdT(x[0], 40), zh = rdT(x[1], 40); if (en && zh) o.v.push([en, zh]); });
    var p = o.tr.map(function (x) { return x[1]; }).join(' ');
    o.w = []; [].concat(a.w || []).slice(0, 6).forEach(function (x) {
      x = x || {}; var opt = [].concat(x.o || []).map(function (t) { return rdT(t, 80); }), e = rdT(x.e, 300);
      if (RD_W5.indexOf(x.k) < 0 || !rdT(x.q, 150) || opt.length !== 3 || opt.some(function (t) { return !t; })) return;
      o.w.push({ k: x.k, q: rdT(x.q, 150), z: rdT(x.z, 80), o: opt, e: e && p.indexOf(e) >= 0 ? e : '' });
    });
    o.q = []; [].concat(a.q || []).slice(0, 20).forEach(function (x) {
      x = x || {}; var opt = [].concat(x.o || []).map(function (t) { return rdT(t, 120); }), k = Math.floor(+x.a);
      if (!rdT(x.q, 200) || opt.length !== 4 || opt.some(function (t) { return !t; }) || !(k >= 0 && k <= 3)) return;
      o.q.push({ q: rdT(x.q, 200), o: opt, a: k });
    });
    if (!o.t || !o.zt) throw new Error('請輸入英文標題和中文標題');
    if (o.tr.length < 2) throw new Error('英文原文至少要 2 句');
    if (o.tr.some(function (x) { return !x[0]; })) throw new Error('每一句英文都要有中文翻譯（第 ' + (o.tr.map(function (x) { return !x[0]; }).indexOf(true) + 1) + ' 句沒有）');
    if (!o.q.length) throw new Error('請至少新增 1 題完整的閱讀理解選擇題（題目和 4 個選項都要填）');
    return o;
  }
  /* ===== 閱讀管理共用規則結束 ===== */
  /* ===== 班級閱讀挑戰：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
  var RCH_LIM = { goal: [1, 2000], coin: [0, 500], gem: [0, 10], days: 60 };
  function rchClean(c) { // 老師填的挑戰 → 存起來的格式（日期用台灣時間；結束日當天也算）
    c = c || {};
    var sd = String(c.start || ''), ed = String(c.end || ''), coin = rdNum(c.coin, RCH_LIM.coin, 0), gem = rdNum(c.gem, RCH_LIM.gem, 0);
    var o = { cls: rdT(c.cls, 20), title: rdT(c.title, 40), goal: rdNum(c.goal, RCH_LIM.goal, 0), start: Date.parse(sd + 'T00:00:00+08:00'), end: Date.parse(ed + 'T00:00:00+08:00'), rw: [] };
    o.ids = [].concat(c.ids || []).map(function (x) { return rdT(x, 40); }).filter(String).filter(function (x, i, L) { return L.indexOf(x) === i; }).slice(0, 5); // 班級共讀：指定 1～5 篇（不指定＝一般閱讀挑戰，任何文章都算）
    if (coin) o.rw.push({ k: 'starCoin', n: coin });
    if (gem) o.rw.push({ k: 'starGem', n: gem });
    if (!o.cls) throw new Error('請選擇班級');
    if (!o.title) throw new Error('請輸入挑戰名稱');
    if (!o.goal) throw new Error('請輸入全班要讀完的篇數');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(ed) || isNaN(o.start) || isNaN(o.end)) throw new Error('請選擇開始和結束日期');
    if (o.end < o.start) throw new Error('結束日期不能早於開始日期');
    if (o.end - o.start > RCH_LIM.days * 864e5) throw new Error('挑戰期間最長 ' + RCH_LIM.days + ' 天');
    return o;
  }
  /* ===== 班級閱讀挑戰共用規則結束 ===== */
  /* ===== 主題閱讀活動：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
  var REV_LIM = { goal: [1, 30], coin: [0, 500], gem: [0, 10], days: 62 };
  function revClean(c) { // GM／老師填的主題閱讀活動 → 存起來的格式（日期用台灣時間；結束日當天也算）
    c = c || {};
    var sd = String(c.start || ''), ed = String(c.end || ''), coin = rdNum(c.coin, REV_LIM.coin, 0), gem = rdNum(c.gem, REV_LIM.gem, 0), th = String(c.th || '');
    var o = { title: rdT(c.title, 40), th: RP_TH.some(function (x) { return x[0] === th; }) ? th : '', goal: rdNum(c.goal, REV_LIM.goal, 0), start: Date.parse(sd + 'T00:00:00+08:00'), end: Date.parse(ed + 'T00:00:00+08:00'), rw: [], tt: rdT(c.tt, 40) };
    o.cls = [].concat(c.cls || []).map(function (x) { return rdT(x, 20); }).filter(String).filter(function (x, i, L) { return L.indexOf(x) === i; }).slice(0, 30); // 不選＝全部班級（只有超級GM 可以）
    if (coin) o.rw.push({ k: 'starCoin', n: coin });
    if (gem) o.rw.push({ k: 'starGem', n: gem });
    if (!o.title) throw new Error('請輸入活動名稱');
    if (!o.goal) throw new Error('請輸入要讀完的篇數（' + REV_LIM.goal[0] + '～' + REV_LIM.goal[1] + ' 篇）');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(ed) || isNaN(o.start) || isNaN(o.end)) throw new Error('請選擇開始和結束日期');
    if (o.end < o.start) throw new Error('結束日期不能早於開始日期');
    if (o.end - o.start > REV_LIM.days * 864e5) throw new Error('活動期間最長 ' + REV_LIM.days + ' 天');
    if (!o.rw.length && !o.tt) throw new Error('請設定活動獎勵（星幣、星鑽或限定稱號）');
    return o;
  }
  function revSee(e, cls) { return !e.cls.length || (!!cls && e.cls.indexOf(cls) >= 0); } // 這個班級的學生可以參加嗎
  function revOpen(e, now) { return e.st !== '已刪除' && now >= e.start && now < e.end + 864e5 * 3; } // 活動期間＋結束後 3 天內可以領獎
  function revProg(e, L, A, me) { // 活動期間讀完幾篇這個主題的文章（同一篇只算一次）；L：[{name, id, at}]；A：老師文章的主題 { id: th }
    var seen = {};
    L.forEach(function (x) { if (x.name !== me || x.at < e.start || x.at >= e.end + 864e5) return; if (!rdBuiltin(x.id) && !(x.id in A)) return; if (e.th && rpTh(x.id, A[x.id]) !== e.th) return; seen[x.id] = 1; });
    return Object.keys(seen).length;
  }
  function revPub(e, n, got) { return { id: e.id, title: e.title, th: e.th, goal: e.goal, start: asgDay(e.start), end: asgDay(e.end), rw: e.rw, tt: e.tt, n: n, got: !!got, all: !e.cls.length }; }
  /* ===== 主題閱讀活動共用規則結束 ===== */
  /* ===== 閱讀闖關與閱讀能力：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
  var RQ_DAY = [20, 5, 7]; // 每日閱讀獎勵：星幣 20＋連續閱讀天數×5（最多算 7 天）
  var RQ_WK = [['w3', '本週讀完 3 篇不同的文章', 3, [{ k: 'starCoin', n: 60 }]], ['s2', '本週有 2 篇拿到三顆星', 2, [{ k: 'starCoin', n: 80 }]], ['d5', '本週有 5 天讀完文章', 5, [{ k: 'starGem', n: 2 }]]];
  var RD_AB = [['mc', '細節理解'], ['tf', '是非判斷'], ['fill', '字詞語境'], ['order', '句子結構'], ['w5', '5W1H 找線索'], ['seq', '故事順序'], ['cloze', '克漏字'], ['match', '句意配對']];
  function rqDay(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); } // 台灣日期
  function rqWeek(t) { var x = new Date((t || Date.now()) + 8 * 3600000); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.getTime() - 8 * 3600000; } // 本週一 0 點
  function rqCalc(L, now) { // 連續閱讀天數（今天還沒讀就從昨天算起）、今天有沒有讀完、本週任務的進度
    now = now || Date.now();
    var D = {}, wk = rqWeek(now), today = rqDay(now), ids = {}, s3 = {}, wd = {};
    L.forEach(function (x) { var d = rqDay(x.at); D[d] = 1; if (x.at >= wk && x.at <= now) { ids[x.id] = 1; wd[d] = 1; if (x.s >= 3) s3[x.id] = 1; } });
    var st = 0, t = now; if (!D[today]) t -= 864e5;
    while (D[rqDay(t)]) { st++; t -= 864e5; }
    return { day: today, week: rqDay(wk), streak: st, today: !!D[today], coin: RQ_DAY[0] + RQ_DAY[1] * Math.min(st, RQ_DAY[2]), have: { w3: Object.keys(ids).length, s2: Object.keys(s3).length, d5: Object.keys(wd).length } };
  }
  function rdTy(t) { // 一篇的各題型：答對幾題／共幾題
    var o = {}; t = t || {};
    RD_AB.forEach(function (a) { var v = t[a[0]]; if (!Array.isArray(v)) return; var n = Math.max(0, Math.min(40, Math.floor(+v[1]) || 0)), ok = Math.max(0, Math.min(n, Math.floor(+v[0]) || 0)); if (n) o[a[0]] = [ok, n]; });
    return o;
  }
  function rdAbility(L) { // 很多篇加起來的各題型答對率（閱讀能力報告）
    var o = {}; RD_AB.forEach(function (a) { o[a[0]] = [0, 0]; });
    L.forEach(function (x) { var t = x.ty || {}; Object.keys(t).forEach(function (k) { if (o[k] && Array.isArray(t[k])) { o[k][0] += +t[k][0] || 0; o[k][1] += +t[k][1] || 0; } }); });
    return o;
  }
  /* ===== 閱讀闖關與閱讀能力共用規則結束 ===== */



  /* ---------- 本機預覽模式：沒有連雲端時，用這個瀏覽器的資料模擬雲端（規則和 GAS 相同） ---------- */
  var PKEY = 'zodiac_cloud_preview', QZ = null, GR = null;
  function crsQuiz(u, list, by) { if (!QZ) throw new Error('單字題庫還沒載入，請稍後再試'); return QZ(u, list, by); }
  function lj(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function pv() { var d = lj(PKEY) || {}; ['asg', 'cmt'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; }); ['asr', 'tcls', 'clsOf', 'qa', 'asgPay'].forEach(function (k) { if (!d[k] || typeof d[k] !== 'object') d[k] = {}; }); if (!Array.isArray(d.logs)) d.logs = []; if (!Array.isArray(d.rart)) d.rart = []; if (!Array.isArray(d.rch)) d.rch = []; if (!Array.isArray(d.rdq)) d.rdq = []; if (!Array.isArray(d.rnote)) d.rnote = []; ['rps', 'rcl', 'rev', 'revc', 'rrv', 'rwl'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; }); return d; }
  function save(d) { localStorage.setItem(PKEY, JSON.stringify(d)); }
  function role(u) { return u === 'teacher' ? 'super' : (localStorage.getItem('zodiac_role_' + u) || 'player'); }
  function staff(u) { return /^(super|teacher|art)$/.test(role(u)); }
  function users() { return Object.keys(lj('zodiac_users_preview') || {}); }
  function bank() { var by = {}, list = (window.WORDBANK || []).map(function (w) { var o = { id: w.id, lv: w.lv, en: w.en, ans: w.ans, spell: w.spell, off: w.off, zh: (w.s || []).map(function (s) { return s[1]; }).join('；') }; by[o.id] = o; return o; }); return { list: list, by: by }; }
  function scope(d, g) { return role(g) === 'super' ? null : (d.tcls[g] || []); }
  function inSc(sc, c) { return sc === null || (!!c && sc.indexOf(c) >= 0); }
  function stus(d, sc) { return users().filter(function (n) { return !staff(n) && inSc(sc, d.clsOf[n]); }).map(function (n) { var ch = lj('zodiac_character_' + n) || {}; return { name: n, cn: ch.name || '', cls: d.clsOf[n] || '', last: '' }; }); }
  function stuIn(d, g, n) { if (users().indexOf(n) < 0 || staff(n)) throw new Error('找不到這位學生'); if (!inSc(scope(d, g), d.clsOf[n])) throw new Error('這位學生不在你負責的班級'); return d.clsOf[n] || ''; }
  function mine(d, n) { var c = d.clsOf[n] || ''; return d.asg.filter(function (a) { return a.on && asgFor(a, n, c); }); }
  function rOf(d, id, n) { var r = d.asr[id + '|' + n]; return r ? JSON.parse(JSON.stringify(r)) : null; }
  function pub(a) { return { id: a.id, title: a.title, kind: a.kind, ids: a.ids, src: a.src, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, note: a.note, at: a.at }; }
  function pay(d, n, a) { if (staff(n) || !(a.rw[0] || a.rw[1])) return [0, 0]; var p = d.asgPay[n] = d.asgPay[n] || [0, 0]; p[0] += a.rw[0]; p[1] += a.rw[1]; return a.rw.slice(); }
  function log(d, g, act, t, after) { d.logs.unshift({ at: new Date().toISOString(), by: g, role: { super: '超級GM', teacher: '教師' }[role(g)] || '', act: act, target: t || '', reason: '', before: '', after: after ? JSON.stringify(after) : '' }); d.logs = d.logs.slice(0, 500); }
  function cmts(d, n) { return d.cmt.filter(function (c) { return c.to === n; }).slice(-30).reverse().map(function (c) { return { id: c.id, at: c.at, by: c.by, text: c.text, read: !!c.read }; }); }
  function study(n, days) { var L = lj('zodiac_learn_' + n) || {}, D = L.days || {}, cut = asgDay(Date.now() - (days - 1) * 864e5), o = { sec: 0, last: '' }; Object.keys(D).forEach(function (k) { var s = +(D[k] || {}).sec || 0; if (!s) return; if (k >= cut) o.sec += s; if (k > o.last) o.last = k; }); return o.last ? o : null; }
  function crs(n) { var b = (lj('zodiac_course_' + n) || {}).best || {}, o = { units: 0, pass: 0, sum: 0 }; Object.keys(b).forEach(function (k) { o.units++; if (b[k].score >= 80) o.pass++; o.sum += b[k].score || 0; }); return o.units ? o : null; }
  /* 閱讀管理（本機預覽）：文章存在 d.rart（和雲端的 rart 表相同格式）；作答紀錄讀各玩家的 zodiac_read_<帳號>.log */
  function rdN() { return (window.ZREAD || []).length || 40; }
  function rdBuiltin(id) { var m = /^b(\d+)$/.exec(String(id)); return !!m && +m[1] >= 1 && +m[1] <= rdN(); }
  function rdGet(d, id) { return d.rart.filter(function (a) { return a.id === String(id || ''); })[0] || null; }
  function rdSee(a, cls, stf) { return a.on && !rdBuiltin(a.id) && (stf || !a.cls.length || (!!cls && a.cls.indexOf(cls) >= 0)); }
  function rdPub(a) { return { id: a.id, t: a.t, zt: a.zt, lv: a.lv, gr: a.gr, c: a.c, tr: a.tr, v: a.v, w: a.w, q: a.q, rw: a.rw, qt: a.qt || null, th: a.th || '' }; }
  function rdOv(d) { var o = {}; d.rart.forEach(function (a) { if (rdBuiltin(a.id)) o[a.id] = { on: a.st !== '下架', rw: a.rw || RD_DEF, gr: a.gr || '', qt: a.qt || null }; }); return o; }
  function rdAsgIds(d) { var o = {}, off = {}; d.rart.forEach(function (a) { if (rdBuiltin(a.id)) off[a.id] = a.st === '下架'; else if (a.on) o[a.id] = 1; }); for (var i = 1; i <= rdN(); i++) if (!off['b' + i]) o['b' + i] = 1; return o; }
  function rdLogs(n) { return ((lj('zodiac_read_' + n) || {}).log || []).map(function (x) { return { at: +x.at || 0, name: n, id: String(x.id), title: String(x.title || ''), sc: +x.sc || 0, s: +x.s || 1, ok: +x.ok || 0, n: +x.n || 0, sec: +x.sec || 0, w: x.w || [], ty: rdTy(x.ty) }; }); }
  function rdStars(n) { var u = (lj('zodiac_read_' + n) || {}).u || {}; return Object.keys(u).reduce(function (t, k) { return t + (u[k] && u[k].c ? Math.max(1, Math.min(3, u[k].s || 1)) : 0); }, 0); }
  function rdAsgRep(n, a) {
    var best = {}, sec = 0, n3 = 0;
    rdLogs(n).forEach(function (x) { if (x.at < a.at || a.ids.indexOf(x.id) < 0) return; sec += x.sec; var o = best[x.id]; if (!o || x.sc > o.sc) best[x.id] = { sc: x.sc, s: x.s }; });
    var miss = a.ids.filter(function (id) { return !best[id]; }); if (miss.length) throw new Error('還有 ' + miss.length + ' 篇還沒讀完');
    a.ids.forEach(function (id) { if (best[id].s >= 3) n3++; });
    return { n: a.ids.length, ok: n3, sec: sec, avg: Math.round(a.ids.reduce(function (t, id) { return t + best[id].sc; }, 0) / a.ids.length) };
  }
  function prnSum(o) { // 發音練習摘要（教師後台用）：練過幾個字、辨識成功幾個、需要加強的字、最近 14 天練習次數；不含任何聲音
    o = o && typeof o === 'object' ? o : {}; var W = o.w && typeof o.w === 'object' ? o.w : {}, D = o.days && typeof o.days === 'object' ? o.days : {}, ks = Object.keys(W).filter(function (k) { return k.indexOf('s:') !== 0; });
    var weak = ks.filter(function (k) { var r = W[k] || {}; return (r.sr || (r.b && r.b !== 60)) && (+r.b || 0) < 95; }).sort(function (a, b) { return (+W[a].b || 0) - (+W[b].b || 0); });
    var ds = Object.keys(D).sort().slice(-14), last = '';
    ks.forEach(function (k) { var d = String(W[k].d || ''); if (d > last) last = d; });
    if (!ks.length && !ds.length) return null;
    return { n: ks.length, sent: Object.keys(W).length - ks.length, ok: ks.filter(function (k) { return (+W[k].b || 0) >= 95; }).length, weak: weak.slice(0, 20), wn: weak.length, last: last,
      days: ds.map(function (d) { return { d: d, n: +(D[d] || {}).n || 0, u: Array.isArray((D[d] || {}).ids) ? D[d].ids.length : 0 }; }) };
  }
  function rdAl(n) { var A = (lj('zodiac_read_' + n) || {}).al || {}; return Object.keys(A).map(function (id) { var x = A[id] || {}; return { at: +x.at || 0, name: n, id: id, ok: +x.ok || 0, mid: +x.mid || 0, n: +x.n || 0 }; }); } // 本機預覽：課文朗讀紀錄（存在玩家自己的 zodiac_read_<帳號>.al）
  function rdCoOk(d, id, cls) { var r = rdGet(d, id); if (rdBuiltin(id)) return !(r && r.st === '下架'); return !!r && rdSee(r, cls, false); }
  function rdThMap(d) { var A = {}; d.rart.forEach(function (a) { if (!rdBuiltin(a.id) && a.st !== '已刪除') A[a.id] = a.th || ''; }); return A; } // 老師文章的護照主題
  function rwlN(d, id) { return d.rwl.filter(function (x) { return x.nid === id; }).length; }
  function ttDefs0() { try { return window.ZT && ZT.defs ? ZT.defs() || {} : {}; } catch (e) { return {}; } }
  function rdStuSum(n) { var u = (lj('zodiac_read_' + n) || {}).u || {}, L = rdLogs(n), RV = pv().rrv.filter(function (x) { return x.name === n; }); return { rv: { days: RV.length, n: RV.reduce(function (t, x) { return t + x.n; }, 0), ok: RV.reduce(function (t, x) { return t + x.ok; }, 0), last: RV.length ? RV[RV.length - 1].day : '' }, al: rdAl(n).length, done: Object.keys(u).filter(function (k) { return u[k] && u[k].c; }).length, stars: rdStars(n), n: L.length, sec: L.reduce(function (t, x) { return t + x.sec; }, 0), avg: L.length ? Math.round(L.reduce(function (t, x) { return t + x.sc; }, 0) / L.length) : null, list: L.slice(-30).reverse() , ab: rdAbility(L), streak: rqCalc(L).streak}; }
  function rdWeek(now) { var x = new Date((now || Date.now()) + 8 * 3600000); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.getTime() - 8 * 3600000; }
  function rchProg(c, L, M) {
    var seen = {}, who = {}, top = {};
    L.forEach(function (x) { if (!M[x.name] || (M[x.name].cls !== undefined && M[x.name].cls !== c.cls) || x.at < c.start || x.at >= c.end + 864e5 || (c.ids && c.ids.length && c.ids.indexOf(x.id) < 0)) return; var k = x.name + '|' + x.id; if (!seen[k]) { seen[k] = 1; top[x.name] = (top[x.name] || 0) + 1; } who[x.name] = 1; });
    return { n: Object.keys(seen).length, who: Object.keys(who), top: top };
  }
  function rchPub(c, p, me) { return { id: c.id, cls: c.cls, title: c.title, goal: c.goal, start: asgDay(c.start), end: asgDay(c.end), rw: c.rw, st: c.st, ids: c.ids || [], prog: p.n, joined: p.who.length, mine: me ? (p.top[me] || 0) : undefined }; }
  function rcoInfo(c, LK, L, me) { // 班級共讀：每篇的喜歡數、期間內讀完的人數；我讀完了哪幾篇、投過哪幾篇（LK：[{cid, name, id}]）
    var o = { likes: {}, done: {}, myLike: [], myDone: [] }, seen = {};
    (c.ids || []).forEach(function (id) { o.likes[id] = 0; o.done[id] = 0; });
    LK.forEach(function (x) { if (x.cid !== c.id || !(x.id in o.likes)) return; o.likes[x.id]++; if (x.name === me) o.myLike.push(x.id); });
    L.forEach(function (x) { if (!(x.id in o.done) || x.at < c.start || x.at >= c.end + 864e5) return; var k = x.name + '|' + x.id; if (seen[k]) return; seen[k] = 1; o.done[x.id]++; if (x.name === me) o.myDone.push(x.id); });
    return o;
  }
  function rcoPut(o, i) { o.likes = i.likes; o.done = i.done; o.myLike = i.myLike; o.myDone = i.myDone; return o; }
  function clsLogs(names) { var L = []; names.forEach(function (n) { L = L.concat(rdLogs(n)); }); return L; }
  function allCls(d) { var all = {}; Object.keys(d.clsOf).forEach(function (n) { if (d.clsOf[n]) all[d.clsOf[n]] = 1; }); Object.keys(d.tcls).forEach(function (k) { d.tcls[k].forEach(function (c) { all[c] = 1; }); }); return Object.keys(all).sort(); }
  function rnClean(x) { // 讀後一句話：整理空白、拿掉 < >，最多 120 字；一定要有英文
    var t = String(x == null ? '' : x).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return t.length >= 3 && /[a-z]{2,}/i.test(t) ? t : '';
  }
  var RN_DAY_MAX = 10; // 每位學生每天最多寫 10 則讀後心得；同一篇每天 1 則
  function id6() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function local(b) { // 回傳和雲端一樣格式的結果
    var d = pv(), u = String(b.username || ''), now = Date.now(), a, r, t, res;
    try {
      switch (b.action) {
        case 'asgList':
          return { success: true, cls: d.clsOf[u] || '', day: asgDay(), list: mine(d, u).map(function (x) { var p = pub(x); p.me = rOf(d, x.id, u); return p; }), cmts: cmts(d, u), local: 1 };
        case 'asgStart':
          a = mine(d, u).filter(function (x) { return x.id === b.id; })[0]; if (!a) throw new Error('找不到這個任務');
          r = rOf(d, a.id, u); t = asgCanStart(a, r, now); if (t) throw new Error(t);
          var B = bank(), qs = asgQuiz(a, B.list, B.by); if (qs.length < a.n) throw new Error('這個任務的單字不夠出題，請找老師');
          var qid = 'q' + id6(); d.qa = {}; d.qa[qid] = { name: u, asg: a.id, qs: qs, at: now };
          if (!r) { r = asgRow0(); r.st = 'doing'; } else if (r.st === 'todo') r.st = 'doing';
          d.asr[a.id + '|' + u] = r; save(d);
          return { success: true, id: qid, asg: a.id, name: a.title, min: a.min, pass: a.pass, at: now, left: asgLeft(a, r) - 1, qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
        case 'asgSubmit':
          var x = d.qa[b.id]; if (!x || x.name !== u) throw new Error('找不到這份考卷，請重新開始測驗');
          if (x.res) { x.res.dup = true; return x.res; }
          a = d.asg.filter(function (y) { return y.id === x.asg && y.on; })[0]; if (!a) throw new Error('老師已經刪除這個任務');
          if (now - x.at > (a.min + 3) * 60000) throw new Error('作答時間超過 ' + a.min + ' 分鐘，這份考卷已經失效，請重新開始測驗');
          var g = GR(x.qs, [].concat(b.ans || []).slice(0, x.qs.length)); r = rOf(d, a.id, u);
          if (r && r.st === 'done') throw new Error('這個任務已經完成了');
          t = asgAfter(a, r, g, now);
          res = { success: true, id: b.id, asg: a.id, score: g.score, grade: g.grade, pass: t.pass, ok: g.ok, n: g.n, rv: g.rv, st: t.r.st, best: t.r.best, first: t.r.first, left: asgLeft(a, t.r), pay: t.pay ? pay(d, u, a) : [0, 0], local: 1 };
          if (t.pay) t.r.paid = true; d.asr[a.id + '|' + u] = t.r; x.res = res; save(d);
          return res;
        case 'asgFix':
          a = mine(d, u).filter(function (y) { return y.id === b.id; })[0]; if (!a) throw new Error('找不到這個任務');
          t = asgFixed(a, rOf(d, a.id, u)); res = { success: true, asg: a.id, st: t.r.st, pay: t.pay ? pay(d, u, a) : [0, 0], local: 1 };
          if (t.pay) t.r.paid = true; d.asr[a.id + '|' + u] = t.r; save(d); return res;
        case 'asgReport':
          a = mine(d, u).filter(function (y) { return y.id === b.id; })[0]; if (!a) throw new Error('找不到這個任務');
          r = rOf(d, a.id, u); if (asgSt(a, r, now) === 'late') throw new Error('已經過了繳交期限');
          t = asgReported(a, r, a.kind === 'read' && !(r && (r.st === 'done' || r.st === 'wait')) ? rdAsgRep(u, a) : b.rep); if (!t.already) { d.asr[a.id + '|' + u] = t.r; save(d); }
          return { success: true, asg: a.id, st: t.r.st, already: !!t.already, local: 1 };
        case 'cmtRead':
          d.cmt.forEach(function (c) { if (c.to === u && [].concat(b.ids || []).indexOf(c.id) >= 0) c.read = true; }); save(d); return { success: true };
        case 'adminClass':
          var sc = scope(d, u), st = stus(d, sc), nm = {}, all = {}, ex = {};
          st.forEach(function (s) { nm[s.name] = 1; ex[s.name] = { crs: crs(s.name), study: study(s.name, 7) }; });
          Object.keys(d.clsOf).forEach(function (n) { if (d.clsOf[n]) all[d.clsOf[n]] = 1; }); Object.keys(d.tcls).forEach(function (k) { d.tcls[k].forEach(function (c) { all[c] = 1; }); });
          var AS = d.asg.filter(function (y) { return y.on && (sc === null || y.to.cls.some(function (c) { return sc.indexOf(c) >= 0; }) || y.to.users.some(function (n) { return nm[n]; })); }), ids = {};
          AS.forEach(function (y) { ids[y.id] = 1; });
          res = { success: true, my: { role: role(u), all: sc === null, classes: sc === null ? Object.keys(all).sort() : sc, staff: role(u) === 'super' }, students: st, extra: ex, day: asgDay(), local: 1,
            asgs: AS.map(function (y) { var p = pub(y); p.to = y.to; p.by = y.by; p.mine = role(u) === 'super' || y.by === u; return p; }),
            res: Object.keys(d.asr).map(function (k) { var p = k.split('|'), q = JSON.parse(JSON.stringify(d.asr[k])); q.id = p[0]; q.name = p[1]; return q; }).filter(function (q) { return ids[q.id] && nm[q.name]; }) };
          if (res.my.staff) res.tcls = { map: d.tcls, teachers: users().filter(function (n) { return role(n) === 'teacher'; }) };
          return res;
        case 'adminAsgSave':
          a = asgClean(b.a, bank().by, rdAsgIds(d)); sc = scope(d, u);
          if (sc !== null) {
            if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
            a.to.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); });
            a.to.users.forEach(function (n) { if (users().indexOf(n) < 0 || staff(n) || !inSc(sc, d.clsOf[n])) throw new Error('學生「' + n + '」不在你負責的班級'); });
          }
          if (b.id) {
            var o = d.asg.filter(function (y) { return y.id === b.id && y.on; })[0]; if (!o) throw new Error('找不到這個任務');
            if (role(u) !== 'super' && o.by !== u) throw new Error('只能修改自己建立的任務');
            a.id = o.id; a.at = o.at; a.by = o.by; a.on = true; d.asg[d.asg.indexOf(o)] = a; log(d, u, '修改班級任務', a.title); save(d); return { success: true, id: a.id };
          }
          a.id = 'A' + id6(); a.at = now; a.by = u; a.on = true; d.asg.push(a); log(d, u, '新增班級任務', a.title); save(d); return { success: true, id: a.id };
        case 'adminAsgDel':
          a = d.asg.filter(function (y) { return y.id === b.id && y.on; })[0]; if (!a) throw new Error('找不到這個任務');
          if (role(u) !== 'super' && a.by !== u) throw new Error('只能修改自己建立的任務');
          a.on = false; log(d, u, '刪除班級任務', a.title); save(d); return { success: true };
        case 'adminAsgConfirm':
          a = d.asg.filter(function (y) { return y.id === b.id && y.on; })[0]; if (!a) throw new Error('找不到這個任務');
          var done = [];
          [].concat(b.names || []).forEach(function (n) {
            var c; try { c = stuIn(d, u, n); } catch (e) { return; }
            if (!asgFor(a, n, c)) return; r = rOf(d, a.id, n); if (!r || r.st !== 'wait') return;
            if (b.back) { r.st = 'doing'; r.rep = null; } else { r.st = 'done'; if (!r.paid) pay(d, n, a); r.paid = true; }
            r.by = u; d.asr[a.id + '|' + n] = r; done.push(n);
          });
          if (done.length) log(d, u, b.back ? '退回班級任務' : '確認班級任務', a.title, { 學生: done.join('、') }); save(d);
          return { success: true, names: done };
        case 'adminStudent':
          var cl = stuIn(d, u, b.name), W = lj('zodiac_cg_words_' + b.name) || {}, wk = [], AM = {};
          d.asg.forEach(function (y) { AM[y.id] = y; });
          Object.keys(W).forEach(function (id) { var w = W[id] || {}; if (w.bad) wk.push({ id: id, bad: +w.bad || 0, ok: +w.ok || 0 }); });
          wk.sort(function (p, q) { return q.bad - p.bad || p.ok - q.ok; });
          var best = (lj('zodiac_course_' + b.name) || {}).best || {};
          return { success: true, name: b.name, cls: cl, crs: best, cmts: cmts(d, b.name), weak: wk.slice(0, 40), study: study(b.name, 14), read: rdStuSum(b.name), pron: prnSum(lj('zodiac_pron_' + b.name)), local: 1,
            asg: Object.keys(d.asr).filter(function (k) { return k.split('|')[1] === b.name && AM[k.split('|')[0]]; }).map(function (k) { var y = AM[k.split('|')[0]], q = JSON.parse(JSON.stringify(d.asr[k])); q.id = y.id; q.title = y.title; q.kind = y.kind; q.on = y.on; return q; }) };
        case 'adminCmt':
          stuIn(d, u, b.name); t = asgTxt(b.text, 300); if (!t) throw new Error('請輸入評語');
          d.cmt.push({ id: 'C' + id6(), at: now, by: u, to: b.name, text: t, read: false }); log(d, u, '學習評語', b.name); save(d); return { success: true };
        case 'adminClsSet':
          sc = scope(d, u); var cs = asgTxt(b.cls, 20), dn = [];
          if (sc !== null && !inSc(sc, cs)) throw new Error('只能分到你負責的班級');
          [].concat(b.names || []).forEach(function (n) { if (users().indexOf(n) < 0 || staff(n)) return; if (sc !== null && !inSc(sc, d.clsOf[n])) return; d.clsOf[n] = cs; dn.push(n); });
          if (!dn.length) throw new Error('沒有可以設定的學生');
          log(d, u, '設定班級', dn.join(','), { 班級: cs }); save(d); return { success: true, names: dn };
        case 'readArts':
          var rcl = d.clsOf[u] || '', rst = staff(u);
          return { success: true, arts: d.rart.filter(function (x) { return rdSee(x, rcl, rst); }).map(rdPub), ov: rdOv(d), def: RD_DEF, local: 1 };
        case 'readLog': return { success: true, local: 1 };
        case 'readQuest':
          var qc = rqCalc(rdLogs(u)), qp = {}; d.rdq.forEach(function (x) { if (x.name === u) qp[x.k + '|' + x.per] = 1; });
          return { success: true, local: 1, day: qc.day, week: qc.week, streak: qc.streak, today: qc.today, daily: { coin: qc.coin, paid: !!qp['day|' + qc.day] },
            wk: RQ_WK.map(function (q) { return { k: q[0], t: q[1], need: q[2], have: qc.have[q[0]], rw: q[3], paid: !!qp[q[0] + '|' + qc.week] }; }) };
        case 'readQuestClaim': // 本機預覽：直接放進這個瀏覽器的錢包
          if (staff(u)) throw new Error('管理員帳號不能領閱讀闖關獎勵');
          var kc = String(b.k || ''), cc2 = rqCalc(rdLogs(u)), rq, per;
          if (kc === 'day') { if (!cc2.today) throw new Error('今天還沒有讀完文章'); per = cc2.day; rq = [{ k: 'starCoin', n: cc2.coin }]; }
          else { var q0 = RQ_WK.filter(function (x) { return x[0] === kc; })[0]; if (!q0) throw new Error('沒有這個任務'); if (cc2.have[kc] < q0[2]) throw new Error('任務還沒完成（' + cc2.have[kc] + ' / ' + q0[2] + '）'); per = cc2.week; rq = q0[3]; }
          if (d.rdq.some(function (x) { return x.name === u && x.k === kc && x.per === per; })) return { success: true, already: true, local: 1 };
          d.rdq.push({ name: u, k: kc, per: per, at: now }); save(d);
          if (window.ASTRA && ASTRA.wallet) rq.forEach(function (r) { ASTRA.wallet.add(r.k, r.n, '閱讀闖關'); });
          return { success: true, local: 1, k: kc, rw: rq, streak: cc2.streak }; // 本機預覽：作答紀錄已經存在玩家自己的 zodiac_read_<帳號>.log
        case 'adminReadList':
          sc = scope(d, u);
          return { success: true, local: 1, def: RD_DEF, ov: rdOv(d), my: { role: role(u), all: sc === null, classes: sc === null ? allCls(d) : sc },
            arts: d.rart.filter(function (x) { return !rdBuiltin(x.id) && x.st !== '已刪除' && (sc === null || x.by === u || !x.cls.length || x.cls.some(function (c) { return sc.indexOf(c) >= 0; })); })
              .map(function (x) { var p = rdPub(x); p.on = x.on; p.cls = x.cls; p.by = x.by; p.up = x.up; p.upBy = x.upBy; p.mine = sc === null || x.by === u; return p; }) };
        case 'adminReadSave':
          sc = scope(d, u); var rid = String(b.id || ''), ro = rdGet(d, rid), rc;
          if (rdBuiltin(rid)) {
            if (sc !== null) throw new Error('「內建閱讀篇章」會影響全部玩家，只有超級GM 可以修改');
            rc = rdClean(b.a, true, true); rc.id = rid; rc.st = b.a && b.a.on === false ? '下架' : '上架'; rc.on = rc.st === '上架'; rc.cls = []; rc.by = ro ? ro.by : u; rc.up = now; rc.upBy = u;
            if (ro) d.rart[d.rart.indexOf(ro)] = rc; else d.rart.push(rc);
            log(d, u, '修改內建閱讀篇章', 'Unit ' + rid.slice(1), { 上架: rc.st, 獎勵: rc.rw, 年級: rc.gr }); save(d); return { success: true, id: rid };
          }
          rc = rdClean(b.a, false, true); var rcls = [].concat((b.a || {}).cls || []).map(function (c) { return rdT(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30);
          if (sc !== null) {
            if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
            rcls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); });
            if (!rcls.length) rcls = sc.slice();
          }
          if (rid) { if (!ro || ro.st === '已刪除') throw new Error('找不到這篇文章'); if (sc !== null && ro.by !== u) throw new Error('只能修改自己新增的文章'); } else rid = 'r' + id6();
          rc.id = rid; rc.st = b.a && b.a.on === false ? '下架' : '上架'; rc.on = rc.st === '上架'; rc.cls = rcls; rc.by = ro ? ro.by : u; rc.up = now; rc.upBy = u;
          if (ro) d.rart[d.rart.indexOf(ro)] = rc; else d.rart.push(rc);
          log(d, u, ro ? '修改閱讀文章' : '新增閱讀文章', rc.zt + '（' + rid + '）', { 上架: rc.st, 難度: rc.lv, 對象: rcls.join('、') || '全部學生' });
          try { save(d); } catch (e) { if (ro) d.rart[d.rart.indexOf(rc)] = ro; else d.rart.pop(); throw new Error('這個瀏覽器的空間不夠了（本機預覽模式），請換一張小一點的封面'); }
          return { success: true, id: rid };
        case 'adminReadDel':
          var rdo = rdGet(d, b.id); if (!rdo || rdo.st === '已刪除' || rdBuiltin(rdo.id)) throw new Error('找不到這篇文章');
          if (scope(d, u) !== null && rdo.by !== u) throw new Error('只能刪除自己新增的文章');
          rdo.st = '已刪除'; rdo.on = false; rdo.up = now; rdo.upBy = u; log(d, u, '刪除閱讀文章', rdo.zt + '（' + rdo.id + '）'); save(d); return { success: true };
        case 'adminReadCover': // 本機預覽：封面直接存成圖片資料
          if (!/^image\/(png|jpeg|webp)$/.test(b.mime)) throw new Error('封面只能用 PNG、JPG、WebP 圖片');
          if (String(b.data || '').length > 400000) throw new Error('封面圖片太大了');
          return { success: true, url: 'data:' + b.mime + ';base64,' + b.data, local: 1 };
        case 'adminReadStats':
          sc = scope(d, u); st = stus(d, sc); var rs = {}, rl = [];
          st.forEach(function (x) { rs[x.name] = rdStars(x.name); rl = rl.concat(rdLogs(x.name)); });
          rl.sort(function (p, q) { return p.at - q.at; });
          var ra = []; st.forEach(function (x) { ra = ra.concat(rdAl(x.name)); }); ra.sort(function (p, q) { return p.at - q.at; });
          return { success: true, students: st, stars: rs, logs: rl.slice(-6000), al: ra, rv: d.rrv.filter(function (x) { return st.some(function (s) { return s.name === x.name; }); }), day: asgDay(), local: 1 };
        case 'readNote':
          if (staff(u)) throw new Error('管理員帳號不用寫讀後心得');
          t = rnClean(b.text); if (!t) throw new Error('請用英文寫一句話（3～120 個字）');
          if (/(https?:|www\.)|\d{7,}|@/i.test(t)) throw new Error('心得裡不能有網址或帳號，為了安全不能傳送');
          var rnd = asgDay(), rnm = d.rnote.filter(function (x) { return x.name === u && asgDay(x.at) === rnd; });
          if (rnm.some(function (x) { return x.aid === String(b.id); })) throw new Error('今天已經寫過這篇的心得了');
          if (rnm.length >= RN_DAY_MAX) throw new Error('今天寫的心得已經很多了，明天再寫吧！');
          d.rnote.push({ id: 'N' + id6(), at: now, name: u, cls: d.clsOf[u] || '', aid: String(b.id || '').slice(0, 40), title: asgTxt(b.title, 40), text: t, like: false, cmt: '', by: '', cat: 0, read: false, share: !!b.share, pub: '', pby: '', pat: 0 }); save(d);
          return { success: true, local: 1 };
        case 'readNotes':
          var rnl = d.rnote.filter(function (x) { return x.name === u; }).slice(-30).reverse().map(function (x) { var fr = (x.like || x.cmt) && !x.read; if (fr) x.read = true; return { id: x.id, at: new Date(x.at).toISOString(), title: x.title, text: x.text, like: !!x.like, cmt: x.cmt || '', fresh: !!fr, share: !!x.share, pub: x.pub === '上牆', likes: rwlN(d, x.id) }; });
          save(d); return { success: true, list: rnl, local: 1 };
        case 'adminReadNotes':
          if (!staff(u)) throw new Error('沒有權限');
          sc = scope(d, u); var rnM = {}; stus(d, sc).forEach(function (x) { rnM[x.name] = x; });
          return { success: true, list: d.rnote.filter(function (x) { return rnM[x.name]; }).slice(-300).reverse().map(function (x) { var s = rnM[x.name]; return { id: x.id, at: new Date(x.at).toISOString(), name: x.name, cn: s.cn, cls: s.cls, aid: x.aid, title: x.title, text: x.text, like: !!x.like, cmt: x.cmt || '', by: x.by || '', cat: x.cat ? new Date(x.cat).toISOString() : '', read: !!x.read, share: !!x.share, pub: x.pub || '', pby: x.pby || '', likes: rwlN(d, x.id) }; }), local: 1 };
        case 'adminReadNoteDo':
          if (!staff(u)) throw new Error('沒有權限');
          var rn = d.rnote.filter(function (x) { return x.id === String(b.id); })[0]; if (!rn) throw new Error('找不到這則心得');
          stuIn(d, u, rn.name);
          if (b.pub !== undefined) { // 班級分享牆：學生同意分享的心得，老師核准才上牆
            if (b.pub && !rn.share) throw new Error('學生沒有同意分享這則心得，不能放上分享牆');
            rn.pub = b.pub ? '上牆' : '下架'; rn.pby = u; rn.pat = now; log(d, u, b.pub ? '心得放上分享牆' : '心得從分享牆下架', rn.name, { 篇名: rn.title, 心得: rn.text }); save(d);
            return { success: true, pub: rn.pub, local: 1 };
          }
          if (b.like !== undefined) rn.like = !!b.like; if (b.cmt !== undefined) rn.cmt = asgTxt(b.cmt, 150);
          rn.by = u; rn.cat = now; rn.read = false; log(d, u, '讀後心得回饋', rn.name, { 篇名: rn.title, 讚: rn.like ? '是' : '否', 評語: rn.cmt }); save(d);
          return { success: true, like: rn.like, cmt: rn.cmt, local: 1 };
        case 'readAloud': // 本機預覽：朗讀紀錄存在玩家自己的 zodiac_read_<帳號>.al（reading.js 存）；這裡只檢查規則
          if (staff(u)) throw new Error('管理員帳號不用記朗讀紀錄');
          var an = rdNum(b.n, [1, 80], 0), aok = rdNum(b.ok, [0, an], 0), amid = rdNum(b.mid, [0, an - aok], 0);
          if (!an) throw new Error('朗讀資料不完整');
          if (aok + amid < Math.ceil(an * RA_PASS)) throw new Error('還沒有完成朗讀（要唸好 ' + Math.ceil(an * RA_PASS) + ' 句）');
          return { success: true, local: 1 };
        case 'readStamp': // 本機預覽：獎勵直接放進這個瀏覽器的錢包
          if (staff(u)) throw new Error('管理員帳號不能領閱讀護照獎勵');
          var pth = String(b.th || ''), ppg = Math.floor(+b.pg), PT0 = RP_TH.filter(function (x) { return x[0] === pth; })[0];
          if (!PT0 || !(ppg >= 1 && ppg <= RP_PG.length)) throw new Error('沒有這一頁護照');
          if (d.rps.some(function (x) { return x.name === u && x.th === pth && x.pg === ppg; })) return { success: true, already: true, local: 1 };
          var pu = (lj('zodiac_read_' + u) || {}).u || {}, phave = 0;
          Object.keys(pu).forEach(function (id) { if (!pu[id] || !pu[id].c) return; var ra0 = rdGet(d, id); if (!rdBuiltin(id) && !ra0) return; if (rpTh(id, ra0 && ra0.th) === pth) phave++; });
          if (phave < ppg * RP_PER) throw new Error('「' + PT0[2] + '」還差 ' + (ppg * RP_PER - phave) + ' 篇才能集滿第 ' + ppg + ' 頁');
          d.rps.push({ name: u, th: pth, pg: ppg, at: now }); save(d);
          if (window.ASTRA && ASTRA.wallet) RP_PG[ppg - 1].forEach(function (r) { ASTRA.wallet.add(r.k, r.n, '閱讀護照'); });
          return { success: true, th: pth, pg: ppg, rw: RP_PG[ppg - 1], local: 1 };
        case 'readCoLike':
          if (staff(u)) throw new Error('管理員帳號不能投喜歡');
          var lc = d.rch.filter(function (x) { return x.id === String(b.cid || ''); })[0], lid = String(b.id || ''), lcl = d.clsOf[u] || '';
          if (!lc || lc.st === '已刪除' || !(lc.ids || []).length || !lcl || lc.cls !== lcl) throw new Error('找不到這個共讀活動');
          if (now < lc.start || now >= lc.end + 864e5 * 3) throw new Error('這個共讀活動不在進行中');
          if (lc.ids.indexOf(lid) < 0) throw new Error('這篇不是共讀文章');
          var lu = ((lj('zodiac_read_' + u) || {}).u || {})[lid]; if (!lu || !lu.c) throw new Error('先讀完這篇文章才能投喜歡');
          var lL = d.rcl.filter(function (x) { return x.cid === lc.id && x.id === lid; });
          if (lL.some(function (x) { return x.name === u; })) return { success: true, already: true, n: lL.length, local: 1 };
          d.rcl.push({ cid: lc.id, name: u, id: lid, at: now }); save(d);
          return { success: true, n: lL.length + 1, local: 1 };
        case 'readEvents':
          if (staff(u)) return { success: true, list: [], local: 1 };
          var ecl = d.clsOf[u] || '', eA = rdThMap(d), eL = rdLogs(u), eD = ttDefs0();
          return { success: true, local: 1, list: d.rev.filter(function (e) { return revOpen(e, now) && revSee(e, ecl); }).map(function (e) { var o = revPub(e, revProg(e, eL, eA, u), d.revc.some(function (x) { return x.eid === e.id && x.name === u; })); o.ttn = e.tt && eD[e.tt] ? eD[e.tt].name : ''; o.tti = e.tt && eD[e.tt] ? eD[e.tt].icon : ''; return o; }) };
        case 'readEvReward': // 本機預覽：獎勵直接放進這個瀏覽器的錢包；稱號交給 titles.js 的預覽
          if (staff(u)) throw new Error('管理員帳號不能領活動獎勵');
          var ev = d.rev.filter(function (x) { return x.id === String(b.id || ''); })[0];
          if (!ev || ev.st === '已刪除' || !revSee(ev, d.clsOf[u] || '')) throw new Error('找不到這個活動');
          if (now < ev.start) throw new Error('活動還沒開始');
          if (now >= ev.end + 864e5 * 3) throw new Error('活動已經結束，領獎期限也過了');
          if (d.revc.some(function (x) { return x.eid === ev.id && x.name === u; })) return { success: true, already: true, local: 1 };
          var evn = revProg(ev, rdLogs(u), rdThMap(d), u);
          if (evn < ev.goal) throw new Error('還差 ' + (ev.goal - evn) + ' 篇才能完成這個活動');
          d.revc.push({ eid: ev.id, name: u, at: now, n: evn }); save(d);
          if (window.ASTRA && ASTRA.wallet) ev.rw.forEach(function (r) { ASTRA.wallet.add(r.k, r.n, '主題閱讀活動'); });
          var evt = ''; if (ev.tt && window.ZT && ZT.local) { var tr = ZT.local({ action: 'readEvTitle', username: u, id: ev.tt, by: ev.by, why: '完成主題閱讀活動「' + ev.title + '」' }); if (tr && tr.got) evt = (ttDefs0()[ev.tt] || {}).name || ''; }
          return { success: true, rw: ev.rw, tt: evt, n: evn, local: 1 };
        case 'readReview': // 本機預覽：每人每天一筆
          if (staff(u)) throw new Error('管理員帳號不用記複習紀錄');
          var vn = rdNum(b.n, [0, 200], 0), vok = rdNum(b.ok, [0, vn], 0); if (!vn) throw new Error('複習資料不完整');
          var vd = asgDay(), vr = d.rrv.filter(function (x) { return x.name === u && x.day === vd; })[0];
          if (vr) { vr.n = Math.max(vr.n, vn); vr.ok = Math.max(vr.ok, vok); vr.at = now; } else d.rrv.push({ name: u, day: vd, n: vn, ok: vok, at: now });
          save(d); return { success: true, local: 1 };
        case 'readWallLike':
          if (staff(u)) throw new Error('管理員帳號不能按喜歡');
          var wn = d.rnote.filter(function (x) { return x.id === String(b.id || ''); })[0], wcl = d.clsOf[u] || '';
          if (!wn || wn.pub !== '上牆' || !wcl || d.clsOf[wn.name] !== wcl) throw new Error('找不到這則心得');
          if (wn.name === u) throw new Error('不能幫自己的心得按喜歡');
          if (d.rwl.some(function (x) { return x.nid === wn.id && x.name === u; })) return { success: true, already: true, n: rwlN(d, wn.id), local: 1 };
          d.rwl.push({ nid: wn.id, name: u, at: now }); save(d);
          return { success: true, n: rwlN(d, wn.id), local: 1 };
        case 'adminReadEv':
          sc = scope(d, u); var eD2 = ttDefs0(), est = stus(d, sc), eM = {}; est.forEach(function (x) { eM[x.name] = x; });
          var eA2 = rdThMap(d), eLN = {}; est.forEach(function (x) { eLN[x.name] = rdLogs(x.name); });
          return { success: true, local: 1, my: { role: role(u), all: sc === null, classes: sc === null ? allCls(d) : sc },
            tts: sc === null ? Object.keys(eD2).filter(function (k) { var x = eD2[k]; return x.on !== false && x.cat === 'event' && x.cond && x.cond[0] === 'gm'; }).map(function (k) { return { id: k, name: eD2[k].name, icon: eD2[k].icon }; }) : [],
            list: d.rev.filter(function (e) { return e.st !== '已刪除' && (sc === null || e.by === u || !e.cls.length || e.cls.some(function (c) { return sc.indexOf(c) >= 0; })); }).map(function (e) {
              var who = est.filter(function (x) { return revSee(e, x.cls); }), dn = 0; who.forEach(function (x) { if (revProg(e, eLN[x.name], eA2, x.name) >= e.goal) dn++; });
              var o = revPub(e, 0, false); o.cls = e.cls; o.by = e.by; o.mine = sc === null || e.by === u; o.stu = who.length; o.done = dn; o.got = d.revc.filter(function (x) { return x.eid === e.id && !!eM[x.name]; }).length; o.ttn = e.tt && eD2[e.tt] ? eD2[e.tt].name : ''; return o;
            }) };
        case 'adminReadEvSave':
          if (!staff(u)) throw new Error('沒有權限');
          sc = scope(d, u); var eo = null, eD3 = ttDefs0();
          if (b.id) { eo = d.rev.filter(function (x) { return x.id === String(b.id); })[0]; if (!eo || eo.st === '已刪除') throw new Error('找不到這個活動'); if (sc !== null && eo.by !== u) throw new Error('只能修改自己建立的活動'); }
          if (b.del) { if (!eo) throw new Error('找不到這個活動'); eo.st = '已刪除'; log(d, u, '刪除主題閱讀活動', eo.title); save(d); return { success: true, local: 1 }; }
          var ec = revClean(b.e);
          if (sc !== null) { if (!ec.cls.length) throw new Error('請選擇班級（教師只能為自己負責的班級辦活動）'); ec.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); }); }
          if (ec.tt) { if (sc !== null) throw new Error('「活動限定稱號」會影響全部玩家，只有超級GM 可以修改'); var td = eD3[ec.tt]; if (!td || td.on === false || td.cat !== 'event' || !td.cond || td.cond[0] !== 'gm') throw new Error('這個稱號不能當活動獎勵（只能用「活動」類、由 GM 發放的稱號）'); }
          ec.id = eo ? eo.id : 'E' + id6(); ec.st = '進行中'; ec.by = eo ? eo.by : u; ec.at = eo ? eo.at : now;
          if (eo) d.rev[d.rev.indexOf(eo)] = ec; else d.rev.push(ec);
          log(d, u, (eo ? '修改' : '新增') + '主題閱讀活動', ec.title, { 主題: ec.th || '全部主題', 目標篇數: ec.goal, 班級: ec.cls.length ? ec.cls.join('、') : '全部班級', 獎勵: ec.rw, 稱號: ec.tt }); save(d);
          return { success: true, id: ec.id, local: 1 };
        case 'readClass':
          var mc = d.clsOf[u] || ''; if (!mc) return { success: true, cls: '', rank: [], ch: [], local: 1 };
          var cst = stus(d, [mc]), CM = {}, wk = rdWeek();
          cst.forEach(function (x) { CM[x.name] = { cn: x.cn || '同學', ids: {}, me: x.name === u }; });
          var CL = clsLogs(Object.keys(CM));
          CL.forEach(function (x) { if (x.at >= wk) { var o2 = CM[x.name].ids; o2[x.id] = Math.max(o2[x.id] || 0, x.s); } });
          var rk = Object.keys(CM).map(function (n) { var o3 = CM[n], k = Object.keys(o3.ids); return { cn: o3.cn, n: k.length, s: k.reduce(function (t2, id) { return t2 + o3.ids[id]; }, 0), me: o3.me }; }).filter(function (x) { return x.n || x.me; }).sort(function (p, q) { return q.s - p.s || q.n - p.n; });
          var wall = d.rnote.filter(function (x) { return x.pub === '上牆' && CM[x.name]; }).slice(-40).reverse().map(function (x) { return { id: x.id, cn: CM[x.name].cn, title: x.title, text: x.text, like: rwlN(d, x.id), my: d.rwl.some(function (y) { return y.nid === x.id && y.name === u; }), me: x.name === u, at: new Date(x.pat || x.at).toISOString() }; }); // 只顯示角色名稱
          return { success: true, cls: mc, week: asgDay(wk), rank: rk.slice(0, 30), wall: wall, local: 1,
            ch: d.rch.filter(function (c) { return c.cls === mc && c.st !== '已刪除' && now >= c.start && now < c.end + 864e5 * 3; }).map(function (c) { var o5 = rchPub(c, rchProg(c, CL, CM), u); return c.ids && c.ids.length ? rcoPut(o5, rcoInfo(c, d.rcl, CL, u)) : o5; }) };
        case 'adminReadCh':
          sc = scope(d, u); var chs = d.rch.filter(function (c) { return c.st !== '已刪除' && inSc(sc, c.cls); }), cs0 = {};
          chs.forEach(function (c) { cs0[c.cls] = 1; });
          var cst2 = stus(d, Object.keys(cs0)), CM2 = {}; cst2.forEach(function (x) { CM2[x.name] = { cn: x.cn, cls: x.cls }; });
          var CL2 = clsLogs(Object.keys(CM2));
          return { success: true, local: 1, my: { all: sc === null, classes: sc === null ? allCls(d) : sc }, list: chs.map(function (c) { var o4 = rchPub(c, rchProg(c, CL2, CM2), ''); o4.by = c.by; o4.paidAt = c.paidAt || 0; o4.paidN = c.paidN || 0; o4.mine = sc === null || c.by === u; o4.n = cst2.filter(function (x) { return x.cls === c.cls; }).length; if (c.ids && c.ids.length) rcoPut(o4, rcoInfo(c, d.rcl, CL2.filter(function (x) { return CM2[x.name].cls === c.cls; }), '')); return o4; }) };
        case 'adminReadChSave':
          var cc = rchClean(b.c), co = null; sc = scope(d, u);
          if (sc !== null && sc.indexOf(cc.cls) < 0) throw new Error('「' + cc.cls + '」不是你負責的班級');
          cc.ids.forEach(function (x) { if (!rdCoOk(d, x, cc.cls)) throw new Error('共讀文章「' + x + '」不能用（已經下架，或「' + cc.cls + '」看不到這篇）'); });
          if (b.id) { co = d.rch.filter(function (x) { return x.id === String(b.id); })[0]; if (!co || co.st === '已刪除') throw new Error('找不到這個挑戰'); if (co.st === '已發放') throw new Error('已經發放獎勵的挑戰不能修改'); if (sc !== null && co.by !== u) throw new Error('只能修改自己建立的挑戰'); }
          cc.id = co ? co.id : 'C' + id6(); cc.st = '進行中'; cc.by = co ? co.by : u; cc.at = co ? co.at : now;
          if (co) d.rch[d.rch.indexOf(co)] = cc; else d.rch.push(cc);
          log(d, u, (co ? '修改' : '新增') + (cc.ids.length ? '班級共讀' : '班級閱讀挑戰'), cc.cls + '：' + cc.title, { 目標篇數: cc.goal, 獎勵: cc.rw, 共讀篇章: cc.ids.join('、') }); save(d); return { success: true, id: cc.id };
        case 'adminReadChDel':
          var cd = d.rch.filter(function (x) { return x.id === String(b.id || ''); })[0]; sc = scope(d, u);
          if (!cd || cd.st === '已刪除' || !inSc(sc, cd.cls)) throw new Error('找不到這個挑戰');
          if (sc !== null && cd.by !== u) throw new Error('只能刪除自己建立的挑戰');
          cd.st = '已刪除'; log(d, u, '刪除班級閱讀挑戰', cd.cls + '：' + cd.title); save(d); return { success: true };
        case 'adminReadChPay': // 本機預覽：獎勵寄到這個瀏覽器的預覽信箱
          var cp = d.rch.filter(function (x) { return x.id === String(b.id || ''); })[0]; sc = scope(d, u);
          if (!cp || cp.st === '已刪除' || !inSc(sc, cp.cls)) throw new Error('找不到這個挑戰');
          if (cp.st === '已發放') throw new Error('這個挑戰的獎勵已經發過了');
          var cst3 = stus(d, [cp.cls]), CM3 = {}; cst3.forEach(function (x) { CM3[x.name] = { cn: x.cn, cls: x.cls }; });
          var pp = rchProg(cp, clsLogs(Object.keys(CM3)), CM3);
          if (pp.n < cp.goal) throw new Error('全班還沒達成目標（' + pp.n + ' / ' + cp.goal + ' 篇）');
          if (!Array.isArray(d.mails)) d.mails = [];
          if (cp.rw.length) pp.who.forEach(function (n) { d.mails.unshift({ id: id6(), at: new Date().toISOString(), from: u, fromName: '班級閱讀挑戰', to: [n], title: '🏆 班級閱讀挑戰達成：' + cp.title, body: '恭喜！' + cp.cls + '一起完成了閱讀挑戰「' + cp.title + '」（' + cp.goal + ' 篇）。謝謝你的參與，這是你的獎勵。', rewards: cp.rw, end: '' }); });
          cp.st = '已發放'; cp.paidAt = now; cp.paidN = pp.who.length;
          log(d, u, '發放班級閱讀挑戰獎勵', cp.cls + '：' + cp.title, { 學生: pp.who.join('、'), 獎勵: cp.rw }); save(d); return { success: true, n: pp.who.length };
        case 'adminTeachCls':
          if (role(b.name) !== 'teacher') throw new Error('只能設定教師帳號');
          d.tcls[b.name] = [].concat(b.cls || []).map(function (c) { return asgTxt(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30);
          log(d, u, '設定教師班級', b.name, d.tcls[b.name]); save(d); return { success: true, cls: d.tcls[b.name] };
      }
    } catch (e) { return { success: false, message: e.message }; }
    return null;
  }
  function takePay(u) { // 本機預覽：把發給這位玩家的任務獎勵拿出來（加進這台電腦的錢包）
    var d = pv(), p = d.asgPay[u]; if (!p) return null; delete d.asgPay[u]; save(d); return p;
  }
  window.ZC = { local: local, takePay: takePay, use: function (q, g) { QZ = q; GR = g; }, KINDS: ASG_KINDS, ST: ASG_ST, LIM: ASG_LIM, clean: asgClean, st: asgSt, left: asgLeft, canStart: asgCanStart, day: asgDay, late: asgLate };
})();
