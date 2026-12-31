/**
 * 星語魔法學院・學習系統（Google Apps Script）
 * 每日學習計畫、閱讀探索、我的課程與正式測驗、班級任務（2027/01/01 從「星語魔法學院雲端.gs」搬出來，規則和獎勵沒有改）
 * ---------------------------------------------------------------
 * 安裝：在同一個 Apps Script 專案新增指令碼檔案「星語學習」，貼上這個檔案的全部內容，不用執行任何函式。
 * 一定要先貼這個檔案，再更新「星語魔法學院雲端」，最後才部署新版本。
 * 登入、錢包、試算表和老師的班級權限檢查在「星語魔法學院雲端.gs」。
 */
var LEARN_VER = 1; // 網址加 ?ver=1 會顯示 learn

/* ================= 動作：由「星語魔法學院雲端.gs」的 ACTIONS 轉過來 ================= */
var LEARN_ACT = {
  dailyInfo: function (b) { // 我的學習：今天（台灣時間）已經領過哪些每日學習獎勵
    var u = auth(b), day = ldDay(), r = ldRow(u.name, day);
    return { success: true, day: day, claimed: r ? r.claimed : [], rw: LD_RW };
  },
  dailyClaim: function (b) { // 我的學習：領取每日學習計畫獎勵。每天每項只能領一次；寶箱要先領完 5 項。金額由雲端決定
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var day = ldDay(), k = String(b.item || '');
      if (b.day && String(b.day) !== day) throw new Error('日期已經換了，請重新整理頁面');
      if (!LD_RW[k]) throw new Error('沒有這個任務');
      var r = ldRow(u.name, day), got = r ? r.claimed.slice() : [], w = getWallet(u.name), wl = walletOf(w);
      if (got.indexOf(k) >= 0) return { success: true, already: true, item: k, claimed: got, wallet: wl, at: w ? w.at : 0 };
      if (k === 'chest' && LD_ITEMS.some(function (x) { return got.indexOf(x) < 0; })) throw new Error('先完成並領取 5 項任務獎勵，才能打開寶箱');
      var rw = LD_RW[k], tb = PERMS[u.role] ? 0 : ttBonus(u.name, k === 'word' ? ['dailyCoin', 'lcoin', 'wordCoin'] : ['dailyCoin', 'lcoin']);
      if (tb) rw = [Math.round(rw[0] * (1 + tb)), rw[1]]; // 稱號：每日學習任務／學習金幣（只加金幣）
      wl.starCoin += rw[0]; wl.starGem += rw[1];
      var at = Math.max(Date.now(), w ? w.at + 1 : 0);
      putWallet(u.name, wl, at, w, '每日學習計畫', b.txid, k === 'chest' ? '今日學習寶箱' : LD_NAME[k]);
      got.push(k);
      var coin = (r ? r.coin : 0) + rw[0], gem = (r ? r.gem : 0) + rw[1], row = [u.name, "'" + day, got.join(','), coin, gem, new Date()]; // 日期存成文字，避免試算表時區把日期換掉
      if (r) sheet('ld').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('ld').appendRow(row);
      var res = { success: true, item: k, rw: rw, claimed: got, wallet: wl, at: at };
      txAdd(u.name, 'daily', (k === 'chest' ? '今日學習寶箱' : LD_NAME[k]) + ' ' + day, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readClaim: function (b) { // 閱讀探索：完成一篇。第一次完成發首通獎勵、第一次三星發三星獎勵（各一次）；雲端用自己的答案表核對選擇題
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var id = rdId(b.id != null ? b.id : b.unit), inf = rdInfoOf(id, u.name, u.role), key = inf.key, a = b.ans, star = Math.max(1, Math.min(3, Math.floor(+b.star) || 1));
      if (!key) throw new Error('沒有這一篇');
      if (!Array.isArray(a) || a.length !== key.length || a.some(function (x, i) { return 'ABCD'.charAt(+x) !== key.charAt(i); })) throw new Error('閱讀測驗的答案不對，請重新完成這一篇');
      var r = rdRow(u.name, id), first = !r, three = star === 3 && !(r && r.p3), w = getWallet(u.name), wl = walletOf(w), now = new Date();
      if (!first && !three) {
        if (star > r.s) sheet('rd').getRange(r.row, 5, 1, 3).setValues([[star, r.p3 || '', now]]);
        return { success: true, already: true, id: id, had: { first: true, three: !!r.p3 }, wallet: wl, at: w ? w.at : 0 };
      }
      var coin = (first ? inf.rw.first[0] : 0) + (three ? inf.rw.three[0] : 0), tb = PERMS[u.role] ? 0 : ttBonus(u.name, ['readCoin', 'lcoin']);
      if (tb) coin = Math.round(coin * (1 + tb)); // 稱號：閱讀金幣／學習金幣
      wl.starCoin += coin;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0), what = '閱讀探索 ' + id + (first ? ' 首通' : '') + (three ? ' 三星' : '');
      putWallet(u.name, wl, at, w, '閱讀探索', b.txid, what);
      var row = [u.name, id, r ? r.at : now, (r ? r.coin : 0) + coin, Math.max(star, r ? r.s : 0), three ? now : (r && r.p3) || '', now];
      if (r) sheet('rd').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('rd').appendRow(row);
      var res = { success: true, id: id, rw: [coin, 0], first: first, three: three, wallet: wl, at: at };
      res.titles = rdTitles(u);
      txAdd(u.name, 'read', what, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readInfo: function (b) { // 閱讀探索：各篇最高星數、三星獎勵、已領的累積星數獎勵（換裝置時對齊）
    var u = auth(b), o = {};
    rdRows(u.name).forEach(function (r) { o[r.id] = { s: r.s, p3: !!r.p3 }; });
    return { success: true, units: o, mile: rows('rdm').filter(function (r) { return String(r[0]) === u.name; }).map(function (r) { return +r[1]; }), stamp: rows('rps').filter(function (r) { return String(r[0]) === u.name; }).map(function (r) { return String(r[1]) + (+r[2]); }) };
  },
  readMile: function (b) { // 閱讀探索：累積閱讀星數獎勵（星數由雲端的閱讀紀錄計算；獎勵寄到信箱，稱號直接發放）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      var k = Math.floor(+b.k), m = RD_MILE.filter(function (x) { return x[0] === k; })[0]; if (!m) throw new Error('沒有這個獎勵');
      if (rows('rdm').some(function (r) { return String(r[0]) === u.name && +r[1] === k; })) return { success: true, already: true, k: k };
      var tot = rdRows(u.name).reduce(function (n, r) { return n + r.s; }, 0);
      if (tot < k) throw new Error('閱讀星數還不夠（目前 ' + tot + ' 顆）');
      sheet('rdm').appendRow([u.name, k, new Date()]);
      if (m[2].length) mailAdd([uid(), u.name, '📚 閱讀星數獎勵（' + k + ' 顆星）', '親愛的冒險者：\n\n恭喜你在魔法圖書館累積了 ' + k + ' 顆閱讀星星！這是你的獎勵，請收下。', JSON.stringify(cleanRw(m[2])), '', new Date(), '魔法圖書館']);
      var title = m[3] ? ttGive(u.name, m[3], '閱讀星數 ' + k, { why: '閱讀探索累積 ' + k + ' 顆星', by: '系統' }) : false;
      var res = { success: true, k: k, mail: m[2].length > 0, title: !!title };
      txAdd(u.name, 'read', '閱讀星數獎勵 ' + k, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readArts: function (b) { // 閱讀探索：GM／教師上架的文章（只給看得到的班級）、內建篇章的上架和獎勵設定
    var u = auth(b), cls = socClass(u.name), staff = !!PERMS[u.role], all = rartAll();
    return { success: true, arts: all.filter(function (a) { return rdSee(a, cls, staff); }).map(rdPub), ov: rdOv(all), def: RD_DEF };
  },
  readLog: function (b) { // 讀完一篇：記下分數、時間、答錯的題目（給老師看閱讀統計、確認閱讀任務；不影響獎勵）
    var u = auth(b), id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role);
    var n = rdNum(b.n, [1, 40], 1), ok = rdNum(b.ok, [0, n], 0), wr = [].concat(b.wrong || []).slice(0, 40).map(function (x) { x = x || {}; return { t: rdT(x.t, 8), q: rdT(x.q, 160) }; });
    var sh = sheet('rlog'); if (!sh.getRange(1, 11).getValue()) sh.getRange(1, 11).setValue('題型'); // 舊的分頁補上欄位名稱
    sh.appendRow([new Date(), u.name, id, safe(inf.t), Math.round(ok / n * 100), rdNum(b.star, [1, 3], 1), ok, n, rdNum(b.sec, [0, 7200], 0), JSON.stringify(wr), JSON.stringify(rdTy(b.ty))]);
    return { success: true, titles: rdTitles(u) };
  },
  readQuest: function (b) { // 閱讀闖關：連續閱讀天數、每日閱讀獎勵、本週任務（進度用雲端的閱讀作答紀錄計算）
    var u = auth(b), c = rqCalc(rlogRows(function (n) { return n === u.name; })), P = rqPaid(u.name);
    return { success: true, day: c.day, week: c.week, streak: c.streak, today: c.today, daily: { coin: c.coin, paid: !!P['day|' + c.day] },
      wk: RQ_WK.map(function (q) { return { k: q[0], t: q[1], need: q[2], have: c.have[q[0]], rw: q[3], paid: !!P[q[0] + '|' + c.week] }; }) };
  },
  readQuestClaim: function (b) { // 領每日閱讀／週任務獎勵：雲端重新計算是否完成，每天（每週）只能領一次
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領閱讀闖關獎勵');
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var k = String(b.k || ''), c = rqCalc(rlogRows(function (n) { return n === u.name; })), P = rqPaid(u.name), rw, per;
      if (k === 'day') { if (!c.today) throw new Error('今天還沒有讀完文章'); per = c.day; rw = [{ k: 'starCoin', n: c.coin }]; }
      else { var q = RQ_WK.filter(function (x) { return x[0] === k; })[0]; if (!q) throw new Error('沒有這個任務'); if (c.have[k] < q[2]) throw new Error('任務還沒完成（' + c.have[k] + ' / ' + q[2] + '）'); per = c.week; rw = q[3]; }
      var w = getWallet(u.name), wl = walletOf(w);
      if (P[k + '|' + per]) return { success: true, already: true, k: k, wallet: wl, at: w ? w.at : 0 };
      rw.forEach(function (r) { wl[r.k] = (wl[r.k] || 0) + r.n; });
      var at = Math.max(Date.now(), w ? w.at + 1 : 0), what = k === 'day' ? '每日閱讀 ' + per + '（連續 ' + c.streak + ' 天）' : '閱讀週任務 ' + k + ' ' + per;
      putWallet(u.name, wl, at, w, '閱讀闖關', b.txid, what);
      sheet('rdq').appendRow([u.name, k, "'" + per, rw.filter(function (r) { return r.k === 'starCoin'; }).reduce(function (t, r) { return t + r.n; }, 0), rw.filter(function (r) { return r.k === 'starGem'; }).reduce(function (t, r) { return t + r.n; }, 0), new Date()]);
      var res = { success: true, k: k, rw: rw, streak: c.streak, wallet: wl, at: at };
      txAdd(u.name, 'read', what, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readNote: function (b) { // 讀後一句話：讀完文章寫一句英文心得（只有自己和負責的老師看得到）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用寫讀後心得');
    var id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role), t = rnClean(b.text);
    if (!t) throw new Error('請用英文寫一句話（3～120 個字）');
    var bad = socFilter(t, socCfg()); if (bad) throw new Error(bad.replace('訊息', '心得'));
    return withLock(function () {
      var day = asgDay(), n = 0, dup = false;
      rows('rnote').forEach(function (r) { if (String(r[2]) === u.name && asgDay(dmTime(r[1])) === day) { n++; if (String(r[4]) === id) dup = true; } });
      if (dup) throw new Error('今天已經寫過這篇的心得了');
      if (n >= RN_DAY_MAX) throw new Error('今天寫的心得已經很多了，明天再寫吧！');
      rnHead(); sheet('rnote').appendRow(['N' + uid(), new Date(), u.name, socClass(u.name), id, safe(cleanTxt(b.title, 40) || inf.t), safe(t), false, '', '', '', false, !!b.share, '', '', '']);
      return { success: true };
    });
  },
  readNotes: function (b) { // 我的讀後心得和老師的回饋（只讀自己的）；有新回饋的標成已讀
    var u = auth(b), sh = sheet('rnote'), v = sh.getDataRange().getValues(), out = [], WL = rwlAll();
    for (var i = v.length - 1; i >= 1 && out.length < 30; i--) {
      var r = v[i]; if (String(r[2]) !== u.name) continue;
      var fb = r[7] === true || String(r[7]) === 'TRUE' || !!String(r[8] || ''), fresh = fb && !(r[11] === true || String(r[11]) === 'TRUE');
      out.push({ id: String(r[0]), at: iso(r[1]), title: String(r[5] || ''), text: String(r[6] || ''), like: r[7] === true || String(r[7]) === 'TRUE', cmt: String(r[8] || ''), fresh: fresh, share: rnOn(r[12]), pub: String(r[13] || '') === '上牆', likes: rwlN(WL, String(r[0])) });
      if (fresh) sh.getRange(i + 1, 12).setValue(true);
    }
    return { success: true, list: out };
  },
  adminReadNotes: function (b) { // 讀後心得：教師只看得到自己負責班級學生的心得
    var g = gm(b, 'learn'), st = stuList(tScope(g)), M = {}, out = [], v = rows('rnote'), WL = rwlAll();
    st.forEach(function (x) { M[x.name] = x; });
    for (var i = v.length - 1; i >= 0 && out.length < 300; i--) {
      var r = v[i], s = M[String(r[2])]; if (!s) continue;
      out.push({ id: String(r[0]), at: iso(r[1]), name: s.name, cn: s.cn, cls: s.cls, aid: String(r[4]), title: String(r[5] || ''), text: String(r[6] || ''), like: r[7] === true || String(r[7]) === 'TRUE', cmt: String(r[8] || ''), by: String(r[9] || ''), cat: iso(r[10]), read: r[11] === true || String(r[11]) === 'TRUE', share: rnOn(r[12]), pub: String(r[13] || ''), pby: String(r[14] || ''), likes: rwlN(WL, String(r[0])) });
    }
    return { success: true, list: out };
  },
  adminReadNoteDo: function (b) { // 讀後心得：按讚、寫評語（記錄老師帳號）
    var g = gm(b, 'learn'), id = String(b.id || '');
    return withLock(function () {
      var sh = sheet('rnote'), v = sh.getDataRange().getValues(), at = -1;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) { at = i; break; }
      if (at < 0) throw new Error('找不到這則心得');
      var r = v[at]; stuIn(g, String(r[2])); // 學生要在老師負責的班級
      if (b.pub !== undefined) { // 班級分享牆：學生同意分享的心得，老師核准才上牆；隨時可以下架
        if (b.pub && !rnOn(r[12])) throw new Error('學生沒有同意分享這則心得，不能放上分享牆');
        rnHead(); sh.getRange(at + 1, 14, 1, 3).setValues([[b.pub ? '上牆' : '下架', g.name, new Date()]]);
        gmLog(g, b.pub ? '心得放上分享牆' : '心得從分享牆下架', String(r[2]), '', '', { 篇名: String(r[5] || ''), 心得: String(r[6] || '') });
        return { success: true, pub: b.pub ? '上牆' : '下架' };
      }
      var like = b.like === undefined ? (r[7] === true || String(r[7]) === 'TRUE') : !!b.like, cmt = b.cmt === undefined ? String(r[8] || '') : asgTxt(b.cmt, 150);
      sh.getRange(at + 1, 8, 1, 5).setValues([[like, safe(cmt), g.name, new Date(), false]]);
      gmLog(g, '讀後心得回饋', String(r[2]), '', '', { 篇名: String(r[5] || ''), 讚: like ? '是' : '否', 評語: cmt });
      return { success: true, like: like, cmt: cmt };
    });
  },
  readAloud: function (b) { // 課文朗讀挑戰：讀完文章後逐句跟讀（瀏覽器語音辨識，只回傳辨識的文字，不錄音、不存聲音）；只記完成紀錄，不發金幣
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用記朗讀紀錄');
    var id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role), n = rdNum(b.n, [1, 80], 0), ok = rdNum(b.ok, [0, n], 0), mid = rdNum(b.mid, [0, n - ok], 0);
    if (!n) throw new Error('朗讀資料不完整');
    if (ok + mid < Math.ceil(n * RA_PASS)) throw new Error('還沒有完成朗讀（要唸好 ' + Math.ceil(n * RA_PASS) + ' 句）');
    return withLock(function () {
      var day = asgDay(), dup = rows('ral').some(function (r) { return String(r[1]) === u.name && rdId(r[2]) === id && asgDay(dmTime(r[0])) === day; });
      if (!dup) sheet('ral').appendRow([new Date(), u.name, id, safe(inf.t), ok, mid, n]);
      return { success: true, already: dup, titles: rdTitles(u) };
    });
  },
  readStamp: function (b) { // 閱讀護照：同一個主題讀完 5 篇集滿一頁，每頁領一次獎勵（寄到信箱）；篇數用雲端的閱讀紀錄計算
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領閱讀護照獎勵');
    var th = String(b.th || ''), pg = Math.floor(+b.pg), T = RP_TH.filter(function (x) { return x[0] === th; })[0];
    if (!T || !(pg >= 1 && pg <= RP_PG.length)) throw new Error('沒有這一頁護照');
    return withLock(function () {
      if (rows('rps').some(function (r) { return String(r[0]) === u.name && String(r[1]) === th && +r[2] === pg; })) return { success: true, already: true, th: th, pg: pg };
      var have = rpCount(u.name)[th] || 0, need = pg * RP_PER;
      if (have < need) throw new Error('「' + T[2] + '」還差 ' + (need - have) + ' 篇才能集滿第 ' + pg + ' 頁');
      var rw = cleanRw(RP_PG[pg - 1]);
      sheet('rps').appendRow([u.name, th, pg, new Date()]);
      mailAdd([uid(), u.name, '🛂 閱讀護照：' + T[2] + ' 第 ' + pg + ' 頁集滿', '親愛的冒險者：\n\n恭喜你在「' + T[2] + '」主題讀完 ' + need + ' 篇文章，集滿了閱讀護照第 ' + pg + ' 頁！這是你的獎勵。', JSON.stringify(rw), '', new Date(), '魔法圖書館']);
      return { success: true, th: th, pg: pg, rw: rw, titles: rdTitles(u) };
    });
  },
  readCoLike: function (b) { // 班級共讀：讀完共讀文章後投一顆「喜歡」星星（每篇一次；不開放留言）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能投喜歡');
    var cls = socClass(u.name), id = rdId(b.id), now = Date.now();
    return withLock(function () {
      var c = rchAll().filter(function (x) { return x.id === String(b.cid || ''); })[0];
      if (!c || c.st === '已刪除' || !c.ids.length || !cls || c.cls !== cls) throw new Error('找不到這個共讀活動');
      if (now < c.start || now >= c.end + 864e5 * 3) throw new Error('這個共讀活動不在進行中');
      if (c.ids.indexOf(id) < 0) throw new Error('這篇不是共讀文章');
      if (!rdRow(u.name, id)) throw new Error('先讀完這篇文章才能投喜歡');
      var L = rclAll().filter(function (x) { return x.cid === c.id && x.id === id; });
      if (L.some(function (x) { return x.name === u.name; })) return { success: true, already: true, n: L.length };
      sheet('rcl').appendRow([c.id, u.name, id, new Date()]);
      return { success: true, n: L.length + 1 };
    });
  },
  readEvents: function (b) { // 主題閱讀活動：我可以參加的活動和進度（進度用雲端的閱讀作答紀錄計算）
    var u = auth(b); if (PERMS[u.role]) return { success: true, list: [] };
    var cls = socClass(u.name), now = Date.now(), E = revAll().filter(function (e) { return revOpen(e, now) && revSee(e, cls); });
    if (!E.length) return { success: true, list: [] };
    var A = rdThMap(), L = rlogRows(function (n) { return n === u.name; }), C = revcAll(), defs = ttDefs();
    return { success: true, list: E.map(function (e) { var o = revPub(e, revProg(e, L, A, u.name), C.some(function (x) { return x.eid === e.id && x.name === u.name; })); o.ttn = e.tt && defs[e.tt] ? defs[e.tt].name : ''; o.tti = e.tt && defs[e.tt] ? defs[e.tt].icon : ''; return o; }) };
  },
  readEvReward: function (b) { // 主題閱讀活動：讀完指定篇數後領獎（每個活動一次；獎勵寄到信箱，限定稱號由伺服器發放，記錄建立活動的管理員）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領活動獎勵');
    return withLock(function () {
      var e = revAll().filter(function (x) { return x.id === String(b.id || ''); })[0], now = Date.now(), cls = socClass(u.name);
      if (!e || e.st === '已刪除' || !revSee(e, cls)) throw new Error('找不到這個活動');
      if (now < e.start) throw new Error('活動還沒開始');
      if (now >= e.end + 864e5 * 3) throw new Error('活動已經結束，領獎期限也過了');
      if (revcAll().some(function (x) { return x.eid === e.id && x.name === u.name; })) return { success: true, already: true };
      var n = revProg(e, rlogRows(function (x) { return x === u.name; }), rdThMap(), u.name);
      if (n < e.goal) throw new Error('還差 ' + (e.goal - n) + ' 篇才能完成這個活動');
      var rw = cleanRw(e.rw), defs = ttDefs(), tg = false;
      sheet('revc').appendRow([e.id, u.name, new Date(), n]);
      if (rw.length) mailAdd([uid(), u.name, '🌟 主題閱讀活動完成：' + e.title, '親愛的冒險者：\n\n恭喜你在活動期間讀完 ' + n + ' 篇文章，完成了主題閱讀活動「' + e.title + '」！這是你的獎勵。', JSON.stringify(rw), '', new Date(), '魔法圖書館']);
      if (e.tt && defs[e.tt] && defs[e.tt].on !== false) tg = ttGive(u.name, e.tt, '閱讀活動', { defs: defs, why: '完成主題閱讀活動「' + e.title + '」', by: e.by });
      return { success: true, rw: rw, tt: tg ? defs[e.tt].name : '', n: n, titles: rdTitles(u) };
    });
  },
  readReview: function (b) { // 智慧複習：記錄今天複習了幾題、第一次就答對幾題（只記錄，不發獎勵）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用記複習紀錄');
    var n = rdNum(b.n, [0, 200], 0), ok = rdNum(b.ok, [0, n], 0); if (!n) throw new Error('複習資料不完整');
    return withLock(function () {
      var day = asgDay(), sh = sheet('rrv'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name && rrvDay(v[i][1]) === day) { sh.getRange(i + 1, 3, 1, 3).setValues([[Math.max(n, +v[i][2] || 0), Math.max(ok, +v[i][3] || 0), new Date()]]); return { success: true, titles: rdTitles(u) }; }
      sh.appendRow([u.name, "'" + day, n, ok, new Date()]);
      return { success: true, titles: rdTitles(u) };
    });
  },
  readWallLike: function (b) { // 班級分享牆：對同學的心得按一次「喜歡」（不能留言，也不能按自己的）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能按喜歡');
    var cls = socClass(u.name), id = String(b.id || '');
    return withLock(function () {
      var r = rows('rnote').filter(function (x) { return String(x[0]) === id; })[0];
      if (!r || String(r[13] || '') !== '上牆' || !cls || socClass(String(r[2])) !== cls) throw new Error('找不到這則心得');
      if (String(r[2]) === u.name) throw new Error('不能幫自己的心得按喜歡');
      var WL = rwlAll(), n = rwlN(WL, id);
      if (WL.some(function (x) { return x.nid === id && x.name === u.name; })) return { success: true, already: true, n: n };
      sheet('rwl').appendRow([id, u.name, new Date()]);
      return { success: true, n: n + 1 };
    });
  },
  readClass: function (b) { // 班級閱讀：本週同班同學的閱讀排行（只顯示角色名稱）和進行中的班級挑戰
    var u = auth(b), cls = socClass(u.name);
    if (!cls) return { success: true, cls: '', rank: [], ch: [] };
    var st = stuList([cls]), M = {}, wk = rdWeek(), now = Date.now();
    st.forEach(function (x) { M[x.name] = { cn: x.cn || '同學', ids: {}, me: x.name === u.name }; });
    var L = rlogRows(function (n) { return !!M[n]; });
    L.forEach(function (x) { if (x.at >= wk) { var o = M[x.name].ids; o[x.id] = Math.max(o[x.id] || 0, x.s); } });
    var rank = Object.keys(M).map(function (n) { var o = M[n], k = Object.keys(o.ids); return { cn: o.cn, n: k.length, s: k.reduce(function (t, id) { return t + o.ids[id]; }, 0), me: o.me }; })
      .filter(function (x) { return x.n || x.me; }).sort(function (p, q) { return q.s - p.s || q.n - p.n; });
    var LK = rclAll(), ch = rchAll().filter(function (c) { return c.cls === cls && c.st !== '已刪除' && now >= c.start && now < c.end + 864e5 * 3; }).map(function (c) { var p = rchProg(c, L, M), o = rchPub(c, p, u.name); return c.ids.length ? rcoPut(o, rcoInfo(c, LK, L, u.name)) : o; });
    var WL = rwlAll(), wall = [];
    rows('rnote').forEach(function (r) { var n = String(r[2]), id = String(r[0]); if (String(r[13] || '') !== '上牆' || !M[n]) return; wall.push({ id: id, cn: M[n].cn, title: String(r[5] || ''), text: String(r[6] || ''), like: rwlN(WL, id), my: WL.some(function (x) { return x.nid === id && x.name === u.name; }), me: n === u.name, at: iso(r[15] || r[1]) }); }); // 只顯示角色名稱
    return { success: true, cls: cls, week: asgDay(wk), rank: rank.slice(0, 30), ch: ch, wall: wall.slice(-40).reverse() };
  },
  /* ----- 班級閱讀挑戰（教師後台）：教師只能為自己負責的班級建立、發放 ----- */
  adminReadCh: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), list = rchAll().filter(function (c) { return c.st !== '已刪除' && inScope(sc, c.cls); });
    var cls = {}; list.forEach(function (c) { cls[c.cls] = 1; });
    var st = stuList(Object.keys(cls)), M = {}; st.forEach(function (x) { M[x.name] = { cn: x.cn, cls: x.cls }; });
    var L = rlogRows(function (n) { return !!M[n]; }), LK = rclAll();
    return { success: true, my: { all: sc === null, classes: sc === null ? clsNames() : sc }, list: list.map(function (c) { var p = rchProg(c, L, M); var o = rchPub(c, p, ''); if (c.ids.length) rcoPut(o, rcoInfo(c, LK, L.filter(function (x) { return M[x.name].cls === c.cls; }), '')); o.by = c.by; o.paidAt = c.paidAt; o.paidN = c.paidN; o.mine = sc === null || c.by === g.name; o.n = st.filter(function (x) { return x.cls === c.cls; }).length; return o; }) };
  },
  adminReadChSave: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () {
      var c = rchClean(b.c), sc = tScope(g), now = new Date(), o = null;
      if (sc !== null && sc.indexOf(c.cls) < 0) throw new Error('「' + c.cls + '」不是你負責的班級');
      c.ids.forEach(function (x) { if (!rdCoOk(x, c.cls)) throw new Error('共讀文章「' + x + '」不能用（已經下架，或「' + c.cls + '」看不到這篇）'); });
      var shc = sheet('rch'); if (!shc.getRange(1, 13).getValue()) shc.getRange(1, 13).setValue('共讀篇章'); // 舊的分頁補上欄位名稱
      if (b.id) { o = rchAll().filter(function (x) { return x.id === String(b.id); })[0]; if (!o || o.st === '已刪除') throw new Error('找不到這個挑戰'); if (o.st === '已發放') throw new Error('已經發放獎勵的挑戰不能修改'); if (sc !== null && o.by !== g.name) throw new Error('只能修改自己建立的挑戰'); }
      var id = o ? o.id : 'C' + uid().replace(/-/g, ''), row = [id, c.cls, safe(c.title), c.goal, new Date(c.start), new Date(c.end), JSON.stringify(c.rw), '進行中', o ? o.by : g.name, o ? o.at : now, '', '', JSON.stringify(c.ids)];
      if (o) sheet('rch').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rch').appendRow(row);
      gmLog(g, (o ? '修改' : '新增') + (c.ids.length ? '班級共讀' : '班級閱讀挑戰'), c.cls + '：' + c.title, b.reason || '', '', { 目標篇數: c.goal, 期間: asgDay(c.start) + '～' + asgDay(c.end), 獎勵: c.rw, 共讀篇章: c.ids.join('、') });
      return { success: true, id: id };
    });
  },
  adminReadChDel: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () {
      var o = rchAll().filter(function (x) { return x.id === String(b.id || ''); })[0], sc = tScope(g);
      if (!o || o.st === '已刪除' || !inScope(sc, o.cls)) throw new Error('找不到這個挑戰');
      if (sc !== null && o.by !== g.name) throw new Error('只能刪除自己建立的挑戰');
      sheet('rch').getRange(o.row, 8).setValue('已刪除'); gmLog(g, '刪除班級閱讀挑戰', o.cls + '：' + o.title, b.reason || '', { 狀態: o.st }, '');
      return { success: true };
    });
  },
  adminReadChPay: function (b) { // 全班達成目標：獎勵寄到有參加（挑戰期間讀完至少 1 篇）的學生信箱，只發一次
    var g = gm(b, 'learn');
    return withLock(function () {
      var o = rchAll().filter(function (x) { return x.id === String(b.id || ''); })[0], sc = tScope(g);
      if (!o || o.st === '已刪除' || !inScope(sc, o.cls)) throw new Error('找不到這個挑戰');
      if (o.st === '已發放') throw new Error('這個挑戰的獎勵已經發過了');
      var st = stuList([o.cls]), M = {}; st.forEach(function (x) { M[x.name] = { cn: x.cn, cls: x.cls }; });
      var p = rchProg(o, rlogRows(function (n) { return !!M[n]; }), M);
      if (p.n < o.goal) throw new Error('全班還沒達成目標（' + p.n + ' / ' + o.goal + ' 篇）');
      var rw = cleanRw(o.rw), now = new Date();
      var co = o.ids.length > 0;
      if (rw.length) p.who.forEach(function (n) { mailAdd([uid(), n, (co ? '📖 班級共讀達成：' : '🏆 班級閱讀挑戰達成：') + o.title, '恭喜！' + o.cls + '一起完成了' + (co ? '共讀活動' : '閱讀挑戰') + '「' + o.title + '」（' + o.goal + ' 篇）。謝謝你的參與，這是你的獎勵。', JSON.stringify(rw), '', now, co ? '班級共讀' : '班級閱讀挑戰']); });
      sheet('rch').getRange(o.row, 8).setValue('已發放'); sheet('rch').getRange(o.row, 11, 1, 2).setValues([[now, p.who.length]]);
      gmLog(g, '發放班級閱讀挑戰獎勵', o.cls + '：' + o.title, b.reason || '', '', { 學生: p.who.join('、'), 獎勵: rw });
      return { success: true, n: p.who.length };
    });
  },
  /* ----- 主題閱讀活動（GM／教師後台）：教師只能為自己負責的班級辦活動；限定稱號只有超級GM 能設定 ----- */
  adminReadEv: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), defs = ttDefs();
    var list = revAll().filter(function (e) { return e.st !== '已刪除' && (sc === null || e.by === g.name || !e.cls.length || e.cls.some(function (c) { return sc.indexOf(c) >= 0; })); });
    var st = stuList(sc), M = {}, LN = {}, A = rdThMap(), C = revcAll();
    st.forEach(function (x) { M[x.name] = x; LN[x.name] = []; });
    rlogRows(function (n) { return !!M[n]; }).forEach(function (x) { LN[x.name].push(x); });
    return { success: true, my: { role: g.role, all: sc === null, classes: sc === null ? clsNames() : sc },
      tts: sc === null ? Object.keys(defs).filter(function (k) { var d = defs[k]; return d.on !== false && d.cat === 'event' && d.cond && d.cond[0] === 'gm'; }).map(function (k) { return { id: k, name: defs[k].name, icon: defs[k].icon }; }) : [],
      list: list.map(function (e) {
        var who = st.filter(function (x) { return revSee(e, x.cls); }), done = 0;
        who.forEach(function (x) { if (revProg(e, LN[x.name], A, x.name) >= e.goal) done++; });
        var o = revPub(e, 0, false); o.cls = e.cls; o.by = e.by; o.mine = sc === null || e.by === g.name; o.stu = who.length; o.done = done; o.got = C.filter(function (x) { return x.eid === e.id && !!M[x.name]; }).length; o.ttn = e.tt && defs[e.tt] ? defs[e.tt].name : ''; return o;
      }) };
  },
  adminReadEvSave: function (b) { // 新增／修改／刪除主題閱讀活動（記錄管理員帳號）
    var g = gm(b, 'learn');
    return withLock(function () {
      var sc = tScope(g), o = null, now = new Date(), defs = ttDefs();
      if (b.id) { o = revAll().filter(function (x) { return x.id === String(b.id); })[0]; if (!o || o.st === '已刪除') throw new Error('找不到這個活動'); if (sc !== null && o.by !== g.name) throw new Error('只能修改自己建立的活動'); }
      if (b.del) { if (!o) throw new Error('找不到這個活動'); sheet('rev').getRange(o.row, 10).setValue('已刪除'); gmLog(g, '刪除主題閱讀活動', o.title, b.reason || '', '', ''); return { success: true }; }
      var e = revClean(b.e);
      if (sc !== null) { if (!e.cls.length) throw new Error('請選擇班級（教師只能為自己負責的班級辦活動）'); e.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); }); }
      if (e.tt) { superOnly(g, '活動限定稱號'); var d = defs[e.tt]; if (!d || d.on === false || d.cat !== 'event' || !d.cond || d.cond[0] !== 'gm') throw new Error('這個稱號不能當活動獎勵（只能用「活動」類、由 GM 發放的稱號）'); }
      var id = o ? o.id : 'E' + uid().replace(/-/g, ''), row = [id, safe(e.title), e.th, e.goal, new Date(e.start), new Date(e.end), JSON.stringify(e.cls), JSON.stringify(e.rw), e.tt, '進行中', o ? o.by : g.name, o ? o.at : now];
      if (o) sheet('rev').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rev').appendRow(row);
      gmLog(g, (o ? '修改' : '新增') + '主題閱讀活動', e.title, b.reason || '', '', { 主題: e.th || '全部主題', 目標篇數: e.goal, 期間: asgDay(e.start) + '～' + asgDay(e.end), 班級: e.cls.length ? e.cls.join('、') : '全部班級', 獎勵: e.rw, 稱號: e.tt ? defs[e.tt].name : '' });
      return { success: true, id: id };
    });
  },
  /* ----- 閱讀管理（GM／教師後台）：教師新增的文章只發給自己負責的班級；內建 40 課的設定只有超級GM 能改 ----- */
  adminReadList: function (b) {
    var g = gm(b, ['learn', 'content']), sc = tScope(g), all = rartAll();
    var arts = all.filter(function (a) { return !rdBuiltin(a.id) && a.st !== '已刪除' && (sc === null || a.by === g.name || !a.cls.length || a.cls.some(function (c) { return sc.indexOf(c) >= 0; })); });
    return { success: true, arts: arts.map(function (a) { var p = rdPub(a); p.on = a.on; p.cls = a.cls; p.by = a.by; p.up = a.up; p.upBy = a.upBy; p.mine = sc === null || a.by === g.name; return p; }),
      ov: rdOv(all), def: RD_DEF, my: { role: g.role, all: sc === null, classes: sc === null ? clsNames() : sc } };
  },
  adminReadSave: function (b) { // 新增／修改文章，或修改內建篇章的上架、獎勵、適用年級
    var g = gm(b, ['learn', 'content']), id = String(b.id || '');
    return withLock(function () {
      var now = new Date(), sc = tScope(g), o = null, row;
      if (rdBuiltin(id)) {
        superOnly(g, '內建閱讀篇章');
        var c = rdClean(b.a, true, false), r = rartGet(id), st = b.a && b.a.on === false ? '下架' : '上架';
        row = [id, 'Unit ' + id.slice(1), 1, st, JSON.stringify(c), '', r ? r.by : g.name, now, g.name];
        if (r) sheet('rart').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('rart').appendRow(row);
        gmLog(g, '修改內建閱讀篇章', 'Unit ' + id.slice(1), b.reason || '', r ? { 上架: r.st, 獎勵: r.rw, 年級: r.gr } : '', { 上架: st, 獎勵: c.rw, 年級: c.gr });
        return { success: true, id: id };
      }
      var a = rdClean(b.a, false, false), cls = rdCls((b.a || {}).cls), on = !(b.a && b.a.on === false), st2 = on ? '上架' : '下架';
      if (sc !== null) {
        if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
        cls.forEach(function (x) { if (sc.indexOf(x) < 0) throw new Error('「' + x + '」不是你負責的班級'); });
        if (!cls.length) cls = sc.slice(); // 教師的文章：只發給自己負責的班級
      }
      if (id) {
        o = rartGet(id); if (!o || o.st === '已刪除') throw new Error('找不到這篇文章');
        if (sc !== null && o.by !== g.name) throw new Error('只能修改自己新增的文章');
      } else id = 'r' + uid().replace(/-/g, '');
      var js = JSON.stringify(a); if (js.length > 48000) throw new Error('文章太長了，請縮短內容');
      row = [id, safe(a.zt), a.lv, st2, js, cls.join(','), o ? o.by : g.name, now, g.name];
      if (o) sheet('rart').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rart').appendRow(row);
      gmLog(g, o ? '修改閱讀文章' : '新增閱讀文章', a.zt + '（' + id + '）', b.reason || '', o ? { 上架: o.st, 難度: o.lv, 對象: o.cls.join('、') } : '', { 上架: st2, 難度: a.lv, 年級: a.gr, 句數: a.tr.length, 題數: a.q.length, 對象: cls.join('、') || '全部學生', 獎勵: a.rw });
      return { success: true, id: id };
    });
  },
  adminReadDel: function (b) {
    var g = gm(b, ['learn', 'content']);
    return withLock(function () {
      var o = rartGet(b.id); if (!o || o.st === '已刪除' || rdBuiltin(o.id)) throw new Error('找不到這篇文章');
      if (tScope(g) !== null && o.by !== g.name) throw new Error('只能刪除自己新增的文章');
      sheet('rart').getRange(o.row, 4).setValue('已刪除'); sheet('rart').getRange(o.row, 8, 1, 2).setValues([[new Date(), g.name]]);
      gmLog(g, '刪除閱讀文章', o.zt + '（' + o.id + '）', b.reason || '', { 上架: o.st }, '');
      return { success: true };
    });
  },
  adminReadCover: function (b) { // 文章封面（遊戲端先縮成 480×320 以內再上傳）
    var g = gm(b, ['learn', 'content']), ext = IMG_MIME[b.mime], data = String(b.data || ''), bytes, warn = '';
    if (!ext || !/^image\/(png|jpeg|webp)$/.test(b.mime)) throw new Error('封面只能用 PNG、JPG、WebP 圖片');
    if (!data || data.length > 1400000) throw new Error('封面圖片太大了（最多 1MB）');
    try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('圖片資料錯誤'); }
    var name = '閱讀封面_' + cleanTxt(b.name || 'cover', 40).replace(/[\\/:*?"|]/g, '_').replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
    var f = imgFolder().createFile(Utilities.newBlob(bytes, b.mime, name));
    try { f.setDescription(g.name); } catch (e) { }
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { warn = '雲端硬碟不允許「知道連結的人都能查看」，學生可能看不到封面：請到雲端硬碟把「遊戲設定/圖片」資料夾設成知道連結的人都能查看'; }
    gmLog(g, '上傳閱讀封面', name, '', '', { 檔案: name, 大小: Math.round(bytes.length / 1024) + ' KB' });
    return { success: true, url: imgUrl(f.getId()), warn: warn };
  },
  adminReadStats: function (b) { // 閱讀統計：每位學生的閱讀時間、正確率、錯題（教師只看得到自己負責班級的學生）
    var g = gm(b, 'learn'), sc = tScope(g), st = stuList(sc), M = {}, stars = {};
    st.forEach(function (x) { M[x.name] = 1; });
    rows('rd').forEach(function (r) { var n = String(r[0]); if (M[n]) stars[n] = (stars[n] || 0) + Math.max(1, Math.min(3, +r[4] || 1)); });
    var L = rlogRows(function (n) { return !!M[n]; }).slice(-6000);
    return { success: true, students: st, stars: stars, logs: L, al: ralRows(function (n) { return !!M[n]; }).slice(-6000), rv: rrvRows(function (n) { return !!M[n]; }).slice(-6000), day: asgDay() };
  },
  courseInfo: function (b) { // 我的課程：各單元正式測驗的最高分、評等、已領獎勵的評等（只有雲端改過分的才算）
    var u = auth(b); return { success: true, best: crsBest(u.name), rw: CRS_RW, pass: CRS_PASS, n: CRS_N, min: CRS_MIN };
  },
  quizStart: function (b) { // 開始正式測驗：雲端出題，只送題目和選項（答案留在雲端）
    var u = auth(b), c = txCache(), dk = 'qzn_' + u.name + '_' + ldDay(), used = c ? +c.get(dk) || 0 : 0;
    if (used >= QA_DAY_MAX) throw new Error('今天開始的正式測驗太多次了，明天再來吧！');
    var B = wbBank(), unit = crsUnitOf(B, b.unit); if (!unit) throw new Error('找不到這個單元');
    var qs = crsQuiz(unit, B.list, B.by); if (qs.length < CRS_N) throw new Error('這個單元的單字不夠出題');
    var id = 'q' + uid(), now = new Date(), row = 0;
    withLock(function () { var sh = sheet('qa'); sh.appendRow([id, u.name, unit.id, now, JSON.stringify(qs), '', '', '作答中', '']); row = sh.getLastRow(); });
    if (c) try { c.put(dk, String(used + 1), 90000); c.put('qa_' + id, String(row), 21600); } catch (e) { }
    return { success: true, id: id, unit: unit.id, name: unit.name, min: CRS_MIN, at: now.getTime(),
      qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
  },
  quizSubmit: function (b) { // 交卷：雲端改分、記錄最高成績；評等比已經領過的好才補發差額（同一份考卷只改一次）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = qaFind(String(b.id || '')); if (!x || x.name !== u.name || x.unit.indexOf('asg:') === 0) throw new Error('找不到這份考卷，請重新開始測驗');
      if (x.res) { var r0 = parse(x.res); if (r0) { r0.dup = true; delete r0.wallet; return r0; } }
      if (x.st !== '作答中') throw new Error('這份考卷已經失效，請重新開始測驗');
      if (Date.now() - x.at > (CRS_MIN + 3) * 60000) { sheet('qa').getRange(x.row, 6, 1, 3).setValues([[new Date(), '', '逾時']]); throw new Error('作答時間超過 ' + CRS_MIN + ' 分鐘，這份考卷已經失效，請重新開始測驗'); }
      var qs = parse(x.qs) || []; if (!qs.length) throw new Error('考卷資料錯誤，請重新開始測驗');
      var g = crsGrade(qs, [].concat(b.ans || []).slice(0, qs.length)), lp = lpRow(u.name, x.unit), staff = !!PERMS[u.role];
      var pay = staff ? [0, 0] : crsPay(lp ? lp.paid : '', g.grade), paid = pay[0] || pay[1] ? g.grade : (lp ? lp.paid : '');
      if (pay[0]) { var qb = ttBonus(u.name, ['quizCoin', 'lcoin']); if (qb) pay = [Math.round(pay[0] * (1 + qb)), pay[1]]; } // 稱號：正式小測驗金幣（不影響分數與評等）
      var best = lp && lp.grade && lp.score >= g.score ? { score: lp.score, grade: lp.grade } : { score: g.score, grade: g.grade };
      var res = { success: true, id: x.id, unit: x.unit, score: g.score, grade: g.grade, pass: g.pass, ok: g.ok, n: g.n, rv: g.rv, pay: pay, best: best, paid: paid };
      if (pay[0] || pay[1]) {
        var w = getWallet(u.name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
        wl.starCoin += pay[0]; wl.starGem += pay[1];
        putWallet(u.name, wl, at, w, '課程正式測驗', b.txid, x.unit + ' ' + g.grade);
        res.wallet = wl; res.at = at;
      }
      var row = [u.name, x.unit, best.score, best.grade, paid || '', (lp ? lp.coin : 0) + pay[0], (lp ? lp.gem : 0) + pay[1], (lp ? lp.n : 0) + 1, (lp ? lp.pass : 0) + (g.pass ? 1 : 0), new Date()];
      if (lp) sheet('lp').getRange(lp.row, 1, 1, row.length).setValues([row]); else sheet('lp').appendRow(row);
      var keep = JSON.parse(JSON.stringify(res)); delete keep.wallet; delete keep.at;
      sheet('qa').getRange(x.row, 6, 1, 4).setValues([[new Date(), g.score, g.grade, JSON.stringify(keep)]]);
      txAdd(u.name, 'course', x.unit + ' ' + g.score + '分 ' + g.grade, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  /* ----- 班級任務（學生） ----- */
  asgList: function (b) { // 我的班級任務、我的成績、老師的評語
    var u = auth(b), m = asgMine(u), R = {};
    asrAll().forEach(function (x) { if (x.name === u.name) R[x.id] = x; });
    return { success: true, cls: m.cls, day: asgDay(), list: m.list.map(function (a) { var p = asgPub(a); p.me = asrPub(R[a.id] || null); return p; }), cmts: cmtOf(u.name) };
  },
  asgStart: function (b) { // 開始任務測驗：雲端出題，只送題目（答案留在雲端）
    var u = auth(b), c = txCache(), dk = 'qzn_' + u.name + '_' + ldDay(), used = c ? +c.get(dk) || 0 : 0;
    if (used >= QA_DAY_MAX) throw new Error('今天開始的測驗太多次了，明天再來吧！');
    var m = asgMine(u), a = m.list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
    var r = asrFind(a.id, u.name), why = asgCanStart(a, r, Date.now()); if (why) throw new Error(why);
    var B = wbBank(), qs = asgQuiz(a, B.list, B.by); if (qs.length < a.n) throw new Error('這個任務的單字不夠出題，請找老師');
    var id = 'q' + uid(), now = new Date(), row = 0;
    withLock(function () {
      var sh = sheet('qa'); sh.appendRow([id, u.name, 'asg:' + a.id, now, JSON.stringify(qs), '', '', '作答中', '']); row = sh.getLastRow();
      var r2 = asrFind(a.id, u.name); if (!r2) { r2 = asgRow0(); r2.st = 'doing'; asrPut(a.id, u.name, r2); } else if (r2.st === 'todo') { r2.st = 'doing'; asrPut(a.id, u.name, r2); }
    });
    if (c) try { c.put(dk, String(used + 1), 90000); c.put('qa_' + id, String(row), 21600); } catch (e) { }
    return { success: true, id: id, asg: a.id, name: a.title, min: a.min, pass: a.pass, at: now.getTime(), left: asgLeft(a, r) - 1,
      qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
  },
  asgSubmit: function (b) { // 任務測驗交卷：雲端改分；完成任務時發老師設定的獎勵（只發一次）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = qaFind(String(b.id || '')); if (!x || x.name !== u.name || x.unit.indexOf('asg:') !== 0) throw new Error('找不到這份考卷，請重新開始測驗');
      if (x.res) { var r0 = parse(x.res); if (r0) { r0.dup = true; delete r0.wallet; return r0; } }
      if (x.st !== '作答中') throw new Error('這份考卷已經失效，請重新開始測驗');
      var a = asgGet(x.unit.slice(4)); if (!a || !a.on) throw new Error('老師已經刪除這個任務');
      if (Date.now() - x.at > (a.min + 3) * 60000) { sheet('qa').getRange(x.row, 6, 1, 3).setValues([[new Date(), '', '逾時']]); throw new Error('作答時間超過 ' + a.min + ' 分鐘，這份考卷已經失效，請重新開始測驗'); }
      var qs = parse(x.qs) || []; if (!qs.length) throw new Error('考卷資料錯誤，請重新開始測驗');
      var g = crsGrade(qs, [].concat(b.ans || []).slice(0, qs.length)), r = asrFind(a.id, u.name), staff = !!PERMS[u.role];
      if (r && r.st === 'done') throw new Error('這個任務已經完成了');
      var t = asgAfter(a, r, g, Date.now()), res = { success: true, id: x.id, asg: a.id, score: g.score, grade: g.grade, pass: t.pass, ok: g.ok, n: g.n, rv: g.rv, st: t.r.st, best: t.r.best, first: t.r.first, left: asgLeft(a, t.r), pay: [0, 0] };
      if (t.pay && !staff && (a.rw[0] || a.rw[1])) { var p = asgPay(u.name, a, b.txid); res.wallet = p.wallet; res.at = p.at; res.pay = a.rw.slice(); }
      if (t.pay) t.r.paid = true;
      asrPut(a.id, u.name, t.r);
      var keep = JSON.parse(JSON.stringify(res)); delete keep.wallet; delete keep.at;
      sheet('qa').getRange(x.row, 6, 1, 4).setValues([[new Date(), g.score, g.grade, JSON.stringify(keep)]]);
      txAdd(u.name, 'asg', a.title + ' ' + g.score + '分', 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  asgFix: function (b) { // 訂正完成
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var a = asgMine(u).list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
      var t = asgFixed(a, asrFind(a.id, u.name)), res = { success: true, asg: a.id, st: t.r.st, pay: [0, 0] };
      if (t.pay && !PERMS[u.role] && (a.rw[0] || a.rw[1])) { var p = asgPay(u.name, a, b.txid); res.wallet = p.wallet; res.at = p.at; res.pay = a.rw.slice(); }
      if (t.pay) t.r.paid = true;
      asrPut(a.id, u.name, t.r); txAdd(u.name, 'asg', a.title + ' 訂正完成', 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  asgReport: function (b) { // 練習／發音任務做完（獎勵等老師確認後才發）
    var u = auth(b);
    return withLock(function () {
      var a = asgMine(u).list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
      var r = asrFind(a.id, u.name); if (asgSt(a, r, Date.now()) === 'late') throw new Error('已經過了繳交期限');
      var t = asgReported(a, r, a.kind === 'read' && !(r && (r.st === 'done' || r.st === 'wait')) ? rdAsgRep(u.name, a) : b.rep); if (!t.already) asrPut(a.id, u.name, t.r);
      return { success: true, asg: a.id, st: t.r.st, already: !!t.already };
    });
  },
  cmtRead: function (b) { // 看過老師的評語
    var u = auth(b), ids = [].concat(b.ids || []).map(String), sh = sheet('cmt'), v = sh.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (String(v[i][3]) === u.name && ids.indexOf(String(v[i][0])) >= 0 && v[i][5] !== true) sh.getRange(i + 1, 6).setValue(true);
    return { success: true };
  },
  /* ----- 班級學習管理（教師後台）：教師只看得到自己負責班級的學生 ----- */
  adminClass: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), cm = clsOfAll(), st = stuList(sc, cm), names = {}, all = {};
    st.forEach(function (s) { names[s.name] = 1; });
    Object.keys(cm).forEach(function (n) { if (cm[n]) all[cm[n]] = 1; });
    var tc = tclsMap(); Object.keys(tc).forEach(function (t) { tc[t].forEach(function (c) { all[c] = 1; }); });
    var asg = asgAll().filter(function (a) { return a.on && (sc === null || a.to.cls.some(function (c) { return sc.indexOf(c) >= 0; }) || a.to.users.some(function (n) { return names[n]; })); });
    var ids = {}; asg.forEach(function (a) { ids[a.id] = 1; });
    var res = asrAll().filter(function (x) { return ids[x.id] && names[x.name]; }).map(function (x) { var p = asrPub(x); p.id = x.id; p.name = x.name; p.by = x.by; return p; });
    var lp = lpSum(), on = onlStudy(7), extra = {};
    st.forEach(function (s) { extra[s.name] = { crs: lp[s.name] || null, study: on[s.name] || null }; });
    var out = { success: true, my: { role: g.role, all: sc === null, classes: sc === null ? Object.keys(all).sort() : sc, staff: (PERMS[g.role] || []).indexOf('staff') >= 0 },
      students: st, extra: extra, asgs: asg.map(function (a) { var p = asgPub(a); p.to = a.to; p.by = a.by; p.mine = g.role === 'super' || a.by === g.name; return p; }), res: res, day: asgDay() };
    if (out.my.staff) out.tcls = { map: tc, teachers: rows('user').filter(function (r) { return r[4] === 'teacher'; }).map(function (r) { return String(r[0]); }) };
    return out;
  },
  adminAsgSave: function (b) { // 新增或修改班級任務
    var g = gm(b, 'learn');
    return withLock(function () {
      var a = asgClean(b.a, wbBank().by, b.a && b.a.kind === 'read' ? rdAsgIds() : null), now = new Date(); asgTargetsOk(g, a);
      if (b.id) {
        var o = asgGet(b.id); asgEditable(g, o);
        sheet('asg').getRange(o.row, 3, 1, 8).setValues([[o.by, '進行中', safe(a.title), a.kind, JSON.stringify(a.to), asgCfg(a), now, g.name]]);
        gmLog(g, '修改班級任務', a.title, b.reason || '', '', { 對象: a.to, 種類: ASG_KINDS[a.kind], 單字: a.ids.length, 期限: a.due, 獎勵: a.rw });
        return { success: true, id: o.id };
      }
      var id = 'A' + uid(); sheet('asg').appendRow([id, now, g.name, '進行中', safe(a.title), a.kind, JSON.stringify(a.to), asgCfg(a), now, g.name]);
      gmLog(g, '新增班級任務', a.title, b.reason || '', '', { 對象: a.to, 種類: ASG_KINDS[a.kind], 單字: a.ids.length, 期限: a.due, 獎勵: a.rw });
      return { success: true, id: id };
    });
  },
  adminAsgDel: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () { var o = asgGet(b.id); asgEditable(g, o); sheet('asg').getRange(o.row, 4).setValue('已刪除'); sheet('asg').getRange(o.row, 9, 1, 2).setValues([[new Date(), g.name]]); gmLog(g, '刪除班級任務', o.title, b.reason || '', '', ''); return { success: true }; });
  },
  adminAsgConfirm: function (b) { // 確認練習／發音任務（發獎勵），或退回重做
    var g = gm(b, 'learn'), back = !!b.back, names = [].concat(b.names || []).map(String), done = [];
    withLock(function () {
      var a = asgGet(b.id); if (!a || !a.on) throw new Error('找不到這個任務');
      names.forEach(function (n) {
        var s; try { s = stuIn(g, n); } catch (e) { return; }
        if (!asgFor(a, n, s.cls)) return;
        var r = asrFind(a.id, n); if (!r || r.st !== 'wait') return;
        if (back) { r.st = 'doing'; r.rep = null; }
        else { r.st = 'done'; if (!r.paid && (a.rw[0] || a.rw[1])) { asgPay(n, a, 'asg-' + a.id + '-' + n); } r.paid = true; }
        asrPut(a.id, n, r, g.name); done.push(n);
      });
      if (done.length) gmLog(g, back ? '退回班級任務' : '確認班級任務', a.title, b.reason || '', '', { 學生: done.join('、'), 獎勵: back ? '' : a.rw });
    });
    return { success: true, names: done };
  },
  adminStudent: function (b) { // 一位學生的學習紀錄：課程成績、任務、評語、常錯的字
    var g = gm(b, 'learn'), s = stuIn(g, String(b.name || '')), n = s.u.name, A = {};
    asgAll().forEach(function (a) { A[a.id] = a; });
    var L = learnOf(n), weak = [];
    Object.keys(L.words || {}).forEach(function (id) { var r = L.words[id] || {}; if (r.bad) weak.push({ id: id, bad: +r.bad || 0, ok: +r.ok || 0 }); });
    weak.sort(function (x, y) { return y.bad - x.bad || x.ok - y.ok; });
    return { success: true, name: n, cls: s.cls, crs: crsBest(n), cmts: cmtOf(n), weak: weak.slice(0, 40), study: (onlStudy(14)[n] || null), read: rdStuSum(n), pron: prnSum(L.pron), xw: (function () { try { return typeof xwOf === 'function' ? xwOf(n) : null; } catch (e) { return null; } })(),
      asg: asrAll().filter(function (x) { return x.name === n && A[x.id]; }).map(function (x) { var p = asrPub(x); p.id = x.id; p.title = A[x.id].title; p.kind = A[x.id].kind; p.on = A[x.id].on; return p; }) };
  },
  adminCmt: function (b) { // 給學生的學習建議
    var g = gm(b, 'learn'), s = stuIn(g, String(b.name || '')), t = asgTxt(b.text, 300);
    if (!t) throw new Error('請輸入評語');
    sheet('cmt').appendRow(['C' + uid(), new Date(), g.name, s.u.name, safe(t), false]);
    gmLog(g, '學習評語', s.u.name, '', '', t);
    return { success: true };
  },
  adminClsSet: function (b) { // 學生分班：超級GM 可以設定任何學生；教師只能在自己負責的班級之間調整
    var g = gm(b, 'learn'), sc = tScope(g), cls = asgTxt(b.cls, 20), names = [].concat(b.names || []).map(String), done = [];
    if (sc !== null && !inScope(sc, cls)) throw new Error('只能分到你負責的班級');
    withLock(function () {
      names.forEach(function (n) {
        var u = findUser(n); if (!u || PERMS[u.role]) return;
        var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true); if (!o) return;
        if (sc !== null && !inScope(sc, o.cls)) return;
        o.cls = cls; rankWrite(o); done.push(u.name);
      });
    });
    if (!done.length) throw new Error('沒有可以設定的學生');
    rankBump(); gmLog(g, '設定班級', done.join(','), b.reason || '', '', { 班級: cls });
    return { success: true, names: done };
  },
  adminTeachCls: function (b) { // 超級GM：設定教師負責的班級
    var g = gm(b, 'staff'), u = findUser(b.name); if (!u || u.role !== 'teacher') throw new Error('只能設定教師帳號');
    var cls = [].concat(b.cls || []).map(function (c) { return asgTxt(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30);
    withLock(function () {
      var sh = sheet('tcls'), v = sh.getDataRange().getValues(), row = 0, before = '';
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === u.name) { row = i + 1; before = String(v[i][1] || ''); }
      var val = [u.name, cls.join(','), new Date(), g.name];
      if (row) sh.getRange(row, 1, 1, 4).setValues([val]); else sh.appendRow(val);
      gmLog(g, '設定教師班級', u.name, b.reason || '', before, cls.join(','));
    });
    return { success: true, cls: cls };
  }
};

/* ---------- 我的學習：每日學習計畫獎勵（和 learning.js 的 PLAN、CHEST 相同） ---------- */
/* 閱讀探索（Boyo Reading elementary 40 課）：每課兩題閱讀測驗的答案（和遊戲網站 reading-data.js 一致），第一次完成每課發 RD_COIN 金幣 */
var RD_KEY = 'CBBDADDACDADBDCBDBDACDACBACBDBCAACDADBDDCBBACBBBABCBAADABACDDBAABDABDABCDDACAACD';
var RD_MILE = [[10, '星鑽 ×5', [{ k: 'starGem', n: 5 }]], [30, '閱讀寶箱', [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 10 }]], [60, '經驗書（中）×3', [{ k: 'exp_m', n: 3 }]], [90, '魔法圖書館員', [{ k: 'starGem', n: 20 }], 't_lib'], [120, '經驗書（大）×2', [{ k: 'exp_l', n: 2 }, { k: 'starGem', n: 30 }]]]; // 和 reading.js 的 MILE 一致
function rnClean(x) { // 讀後一句話：整理空白、拿掉 < >，最多 120 字；一定要有英文
  var t = String(x == null ? '' : x).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return t.length >= 3 && /[a-z]{2,}/i.test(t) ? t : '';
}
var RN_DAY_MAX = 10; // 每位學生每天最多寫 10 則讀後心得；同一篇每天 1 則
function rdId(x) { x = String(x == null ? '' : x).trim(); return /^\d+$/.test(x) ? 'b' + (+x) : x.slice(0, 40); }
function rdKeyOf(id) { var m = /^b(\d+)$/.exec(id); if (m && +m[1] >= 1 && +m[1] <= RD_KEY.length / 2) return RD_KEY.substr((+m[1] - 1) * 2, 2); return ''; }
function rdRows(name) { // 這位玩家的閱讀紀錄（舊版的課次數字也換成 b<課次>）
  var v = sheet('rd').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) out.push({ row: i + 1, id: rdId(v[i][1]), at: v[i][2], coin: +v[i][3] || 0, s: Math.max(1, Math.min(3, +v[i][4] || 1)), p3: v[i][5] || '' });
  return out;
}
function rdRow(name, id) { return rdRows(name).filter(function (r) { return r.id === id; })[0] || null; }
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

/* ---------- 閱讀管理（雲端）：文章表 rart（id＝r…：GM／教師新增；id＝b<課次>：內建篇章的上架、獎勵、年級設定）、作答紀錄 rlog ---------- */
function rdN() { return RD_KEY.length / 2; }
function rdBuiltin(id) { var m = /^b(\d+)$/.exec(String(id)); return !!m && +m[1] >= 1 && +m[1] <= rdN(); }
function rartAll() {
  return sheet('rart').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null; var c = parse(String(r[4] || '')) || {};
    c.id = String(r[0]); c.st = String(r[3] || ''); c.on = c.st === '上架'; c.cls = String(r[5] || '').split(/[,，]/).map(function (x) { return x.trim(); }).filter(String);
    c.by = String(r[6] || ''); c.up = dmTime(r[7]); c.upBy = String(r[8] || ''); c.row = i + 2; return c;
  }).filter(Boolean);
}
function rartGet(id) { return rartAll().filter(function (a) { return a.id === String(id || ''); })[0] || null; }
function rdSee(a, cls, staff) { return a.on && !rdBuiltin(a.id) && (staff || !a.cls.length || (!!cls && a.cls.indexOf(cls) >= 0)); }
function rdPub(a) { return { id: a.id, t: a.t, zt: a.zt, lv: a.lv, gr: a.gr, c: a.c, tr: a.tr, v: a.v, w: a.w, q: a.q, rw: a.rw, qt: a.qt || null, th: a.th || '' }; }
function rdOv(all) { var o = {}; all.forEach(function (a) { if (rdBuiltin(a.id)) o[a.id] = { on: a.st !== '下架', rw: a.rw || RD_DEF, gr: a.gr || '', qt: a.qt || null }; }); return o; }
function rdInfoOf(id, name, role) { // 這一篇的答案和獎勵（玩家看不到的篇章就丟出錯誤）
  var r = rartGet(id);
  if (rdBuiltin(id)) { if (r && r.st === '下架') throw new Error('這一篇已經下架'); return { key: rdKeyOf(id), rw: r && r.rw ? r.rw : RD_DEF, t: 'Unit ' + id.slice(1) }; }
  if (!r || !rdSee(r, socClass(name), !!PERMS[role])) throw new Error('沒有這一篇');
  return { key: r.q.map(function (q) { return 'ABCD'.charAt(q.a); }).join(''), rw: r.rw || RD_DEF, t: r.zt };
}
function rdAsgIds() { var o = {}, ov = {}; rartAll().forEach(function (a) { if (rdBuiltin(a.id)) ov[a.id] = a.st === '下架'; else if (a.on) o[a.id] = 1; }); for (var i = 1; i <= rdN(); i++) if (!ov['b' + i]) o['b' + i] = 1; return o; }
function rdCls(x) { return [].concat(x || []).map(function (c) { return rdT(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30); }
function clsNames() { var all = {}, cm = clsOfAll(), tc = tclsMap(); Object.keys(cm).forEach(function (n) { if (cm[n]) all[cm[n]] = 1; }); Object.keys(tc).forEach(function (t) { tc[t].forEach(function (c) { all[c] = 1; }); }); return Object.keys(all).sort(); }
function rlogRows(want) { // 閱讀作答紀錄（只讀最後 20000 列）
  var sh = sheet('rlog'), last = sh.getLastRow(), out = []; if (last < 2) return out;
  var from = Math.max(2, last - 19999);
  sh.getRange(from, 1, last - from + 1, 11).getValues().forEach(function (r) {
    var n = String(r[1] || ''); if (!n || (want && !want(n))) return;
    out.push({ at: dmTime(r[0]), name: n, id: rdId(r[2]), title: String(r[3] || ''), sc: +r[4] || 0, s: +r[5] || 1, ok: +r[6] || 0, n: +r[7] || 0, sec: +r[8] || 0, w: parse(String(r[9] || '')) || [], ty: rdTy(parse(String(r[10] || ''))) });
  });
  return out;
}
function rdAsgRep(name, a) { // 閱讀任務：用雲端的作答紀錄確認每一篇都在派任務之後讀完了
  var best = {}, sec = 0, n3 = 0;
  rlogRows(function (n) { return n === name; }).forEach(function (x) { if (x.at < a.at || a.ids.indexOf(x.id) < 0) return; sec += x.sec; var o = best[x.id]; if (!o || x.sc > o.sc) best[x.id] = { sc: x.sc, s: x.s }; });
  var miss = a.ids.filter(function (id) { return !best[id]; }); if (miss.length) throw new Error('還有 ' + miss.length + ' 篇還沒讀完');
  a.ids.forEach(function (id) { if (best[id].s >= 3) n3++; });
  return { n: a.ids.length, ok: n3, sec: sec, avg: Math.round(a.ids.reduce(function (t, id) { return t + best[id].sc; }, 0) / a.ids.length) };
}
function rqPaid(name) { var o = {}; rows('rdq').forEach(function (r) { if (String(r[0]) === name) o[String(r[1]) + '|' + dstr(r[2])] = 1; }); return o; } // 已經領過的每日／每週獎勵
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
function rdTitles(u) { // 讀完一篇之後判斷閱讀稱號（管理員不自動發）
  if (PERMS[u.role]) return [];
  try { return ttAuto(u.name, u.role, null); } catch (e) { return []; }
}
function rdWeek(now) { var d = new Date((now || Date.now()) + 8 * 3600000); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.getTime() - 8 * 3600000; } // 本週一 0 點（台灣時間）
function rchAll() {
  return sheet('rch').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null;
    return { row: i + 2, id: String(r[0]), cls: String(r[1] || ''), title: String(r[2] || ''), goal: +r[3] || 1, start: dmTime(r[4]), end: dmTime(r[5]), rw: parse(String(r[6] || '')) || [], st: String(r[7] || '進行中'), by: String(r[8] || ''), at: r[9], paidAt: r[10] ? dmTime(r[10]) : 0, paidN: +r[11] || 0, ids: [].concat(parse(String(r[12] || '')) || []).map(String) };
  }).filter(Boolean);
}
function rchProg(c, L, M) { // 挑戰期間全班讀完的篇數（同一位學生同一篇只算一次）、有參加的學生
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

function rdCoOk(id, cls) { var r = rartGet(id); if (rdBuiltin(id)) return !(r && r.st === '下架'); return !!r && rdSee(r, cls, false); } // 共讀文章：這個班級看得到
function rclAll() { return rows('rcl').map(function (r) { return { cid: String(r[0]), name: String(r[1]), id: String(r[2]) }; }); }
function ralRows(want) { return rows('ral').filter(function (r) { return !want || want(String(r[1])); }).map(function (r) { return { at: dmTime(r[0]), name: String(r[1]), id: rdId(r[2]), ok: +r[4] || 0, mid: +r[5] || 0, n: +r[6] || 0 }; }); } // 課文朗讀紀錄
function rpCount(name) { // 閱讀護照：各主題讀完幾篇（雲端的閱讀紀錄；老師的文章用文章設定的主題）
  var A = {}, o = {}; rartAll().forEach(function (a) { if (!rdBuiltin(a.id)) A[a.id] = a.th || ''; });
  rdRows(name).forEach(function (r) { if (!rdBuiltin(r.id) && !(r.id in A)) return; var t = rpTh(r.id, A[r.id]); o[t] = (o[t] || 0) + 1; });
  return o;
}
function revAll() { // 主題閱讀活動
  return sheet('rev').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null;
    return { row: i + 2, id: String(r[0]), title: String(r[1] || ''), th: String(r[2] || ''), goal: +r[3] || 1, start: dmTime(r[4]), end: dmTime(r[5]), cls: parse(String(r[6] || '')) || [], rw: parse(String(r[7] || '')) || [], tt: String(r[8] || ''), st: String(r[9] || '進行中'), by: String(r[10] || ''), at: r[11] };
  }).filter(Boolean);
}
function revcAll() { return rows('revc').map(function (r) { return { eid: String(r[0]), name: String(r[1]) }; }); }
function rdThMap() { var A = {}; rartAll().forEach(function (a) { if (!rdBuiltin(a.id) && a.st !== '已刪除') A[a.id] = a.th || ''; }); return A; } // 老師文章的護照主題
function rrvDay(x) { return x instanceof Date ? asgDay(x.getTime()) : String(x || '').replace(/^'/, ''); }
function rrvRows(want) { return rows('rrv').filter(function (r) { return r[0] !== '' && (!want || want(String(r[0]))); }).map(function (r) { return { name: String(r[0]), day: rrvDay(r[1]), n: +r[2] || 0, ok: +r[3] || 0 }; }); } // 智慧複習紀錄（每人每天一列）
function rnHead() { var sh = sheet('rnote'); if (!sh.getRange(1, 13).getValue()) sh.getRange(1, 13, 1, 4).setValues([['願意分享', '分享牆', '核准者', '核准時間']]); } // 舊的分頁補上欄位名稱
function rnOn(x) { return x === true || String(x) === 'TRUE'; }
function rwlAll() { return rows('rwl').map(function (r) { return { nid: String(r[0]), name: String(r[1]) }; }); }
function rwlN(WL, id) { return WL.filter(function (x) { return x.nid === id; }).length; }
function rdStuSum(name) { // 一位學生的閱讀紀錄（學習紀錄頁用）
  var R = rdRows(name), L = rlogRows(function (n) { return n === name; }), AL = {};
  ralRows(function (n) { return n === name; }).forEach(function (x) { AL[x.id] = 1; });
  var RV = rrvRows(function (n) { return n === name; });
  return { rv: { days: RV.length, n: RV.reduce(function (t, x) { return t + x.n; }, 0), ok: RV.reduce(function (t, x) { return t + x.ok; }, 0), last: RV.length ? RV[RV.length - 1].day : '' }, al: Object.keys(AL).length, done: R.length, stars: R.reduce(function (t, r) { return t + r.s; }, 0), n: L.length, sec: L.reduce(function (t, x) { return t + x.sec; }, 0), avg: L.length ? Math.round(L.reduce(function (t, x) { return t + x.sc; }, 0) / L.length) : null, list: L.slice(-30).reverse(), ab: rdAbility(L), streak: rqCalc(L).streak };
}
var LD_ITEMS = ['word', 'grammar', 'pron', 'quiz', 'wrong'];
var LD_RW = { word: [200, 0], grammar: [200, 0], pron: [150, 0], quiz: [300, 0], wrong: [150, 0], chest: [500, 10] };
var LD_NAME = { word: '單字練習', grammar: '文法練習', pron: '發音練習', quiz: '小測驗', wrong: '錯題訂正' };
function ldDay() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'); }
function ldRow(name, day) { // 每個玩家每天一列；新的資料在最下面，只看最後 3000 列
  var sh = sheet('ld'), last = sh.getLastRow(); if (last < 2) return null;
  var from = Math.max(2, last - 2999), v = sh.getRange(from, 1, last - from + 1, 5).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    var d = v[i][1] instanceof Date ? Utilities.formatDate(v[i][1], 'Asia/Taipei', 'yyyy-MM-dd') : String(v[i][1]);
    if (String(v[i][0]) === name && d === day) return { row: from + i, claimed: String(v[i][2] || '').split(',').filter(String), coin: +v[i][3] || 0, gem: +v[i][4] || 0 };
  }
  return null;
}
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
/* ===== 班級任務（雲端）：任務、成績、評語、教師負責的班級 ===== */
function asgObj(r, i) { var c = parse(String(r[7] || '')) || {}; c.id = String(r[0]); c.at = dmTime(r[1]); c.by = String(r[2] || ''); c.on = String(r[3]) !== '已刪除'; c.title = String(r[4] || ''); c.kind = ASG_KINDS[r[5]] ? String(r[5]) : 'quiz'; c.to = parse(String(r[6] || '')) || { cls: [], users: [] }; c.row = i + 2; c.up = dmTime(r[8]); c.ids = c.ids || []; c.rw = c.rw || [0, 0]; return c; }
function asgAll() { return sheet('asg').getDataRange().getValues().slice(1).map(function (r, i) { return r[0] === '' ? null : asgObj(r, i); }).filter(Boolean); }
function asgGet(id) { return asgAll().filter(function (a) { return a.id === String(id || ''); })[0] || null; }
function asgCfg(a) { return JSON.stringify({ ids: a.ids, src: a.src, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, note: a.note }); }
function asgPub(a) { return { id: a.id, title: a.title, kind: a.kind, ids: a.ids, src: a.src, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, note: a.note, at: a.at }; }
function asrObj(r, i) { var x = parse(String(r[7] || '')) || {}; return { row: i + 2, id: String(r[0]), name: String(r[1]), st: String(r[2] || 'todo'), n: +r[3] || 0, first: r[4] === '' ? null : +r[4], best: +r[5] || 0, wrong: String(r[6] || '').split(',').filter(String), h: x.h || [], ok: !!x.ok, rep: x.rep || null, paid: r[8] === true || String(r[8]).toUpperCase() === 'TRUE', up: dmTime(r[9]), by: String(r[10] || '') }; }
function asrAll() { return sheet('asr').getDataRange().getValues().slice(1).map(function (r, i) { return r[0] === '' ? null : asrObj(r, i); }).filter(Boolean); }
function asrFind(id, name) { return asrAll().filter(function (x) { return x.id === id && x.name === name; })[0] || null; }
function asrPut(id, name, r, by) {
  var row = [id, name, r.st, r.n, r.first === null || r.first === undefined ? '' : r.first, r.best || 0, (r.wrong || []).join(','), JSON.stringify({ h: r.h || [], ok: !!r.ok, rep: r.rep || null }), !!r.paid, new Date(), by || ''];
  if (r.row) sheet('asr').getRange(r.row, 1, 1, row.length).setValues([row]); else { sheet('asr').appendRow(row); r.row = sheet('asr').getLastRow(); }
}
function asrPub(r) { return r ? { st: r.st, n: r.n, first: r.first, best: r.best, wrong: r.wrong, h: r.h, ok: r.ok, rep: r.rep, paid: r.paid, up: r.up } : null; }
function asgPay(name, a, txid) { // 發任務獎勵（只發一次；成績列的「已發獎勵」打勾）
  var w = getWallet(name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
  wl.starCoin += a.rw[0]; wl.starGem += a.rw[1];
  putWallet(name, wl, at, w, '班級任務', txid, a.title);
  return { wallet: wl, at: at };
}
function asgMine(u) { var cls = socClass(u.name); return { cls: cls, list: asgAll().filter(function (a) { return a.on && asgFor(a, u.name, cls); }) }; }
function cmtOf(name) { return rows('cmt').filter(function (r) { return String(r[3]) === name; }).slice(-30).reverse().map(function (r) { return { id: String(r[0]), at: dmTime(r[1]), by: String(r[2] || ''), text: String(r[4] || ''), read: r[5] === true || String(r[5]).toUpperCase() === 'TRUE' }; }); }
function onlStudy(days) { // 最近幾天每位玩家的學習秒數、最後學習日（只讀「在線紀錄」最後 6000 列）
  var sh = sheet('onl'), last = sh.getLastRow(), o = {}; if (last < 2) return o;
  var from = Math.max(2, last - 5999), v = sh.getRange(from, 1, last - from + 1, 4).getValues(), cut = asgDay(Date.now() - (days - 1) * 864e5);
  v.forEach(function (r) {
    var d = dstr(r[0]), n = String(r[1] || ''), s = +r[3] || 0; if (!n || !s) return;
    var x = o[n] = o[n] || { sec: 0, last: '' }; if (d >= cut) x.sec += s; if (d > x.last) x.last = d;
  });
  return o;
}
function lpSum() { var o = {}; rows('lp').forEach(function (r) { var n = String(r[0]), x = o[n] = o[n] || { units: 0, pass: 0, sum: 0 }; x.units++; if (+r[2] >= CRS_PASS) x.pass++; x.sum += +r[2] || 0; }); return o; }
function asgEditable(g, a) { // 自己建立的任務才能改；超級GM 都可以改
  if (!a || !a.on) throw new Error('找不到這個任務');
  if (g.role !== 'super' && a.by !== g.name) throw new Error('只能修改自己建立的任務');
}
function asgTargetsOk(g, a) { // 教師只能指定給自己負責的班級和學生
  var sc = tScope(g); if (sc === null) return;
  if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
  a.to.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); });
  if (a.to.users.length) { var cm = clsOfAll(); a.to.users.forEach(function (n) { var u = findUser(n); if (!u || PERMS[u.role] || !inScope(sc, cm[n])) throw new Error('學生「' + n + '」不在你負責的班級'); }); }
}
/* ---------- 我的學習：課程與正式測驗（第三階段） ----------
   出題和改分都在雲端：quizStart 只把題目和選項送給玩家（不含答案），答案留在「正式測驗」表；
   quizSubmit 由雲端改分、記到「課程成績」，評等比之前好才補發獎勵差額。單字從遊戲網站的 wordbank.js 讀（雲端硬碟留一份副本）。 */
var WB_URL = 'https://sindy1687.github.io/English20261219-playing/wordbank.js'; // 換網址：指令碼屬性 WORDBANK_URL
var WB_FILE = '單字題庫.json', QA_KEEP_DAYS = 90, QA_DAY_MAX = 60;
function wbFetch() {
  var url = PropertiesService.getScriptProperties().getProperty('WORDBANK_URL') || WB_URL;
  var r = UrlFetchApp.fetch(url + (url.indexOf('?') < 0 ? '?t=' : '&t=') + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('網站回應 ' + r.getResponseCode());
  var w = [], st = [];
  r.getContentText('UTF-8').split('\n').forEach(function (ln) {
    ln = ln.trim().replace(/,$/, '');
    if (/^\{"id":/.test(ln)) { var o = parse(ln); if (o) w.push([o.id, o.lv, +o.n || 0, o.term || '', +o.lesson || 0, o.en, o.ans, o.spell ? 1 : 0, o.s]); }
    else if (/^\{"stage":/.test(ln)) { var s = parse(ln); if (s) st.push([s.stage, s.lv, s.words]); }
  });
  if (w.length < 100 || !st.length) throw new Error('單字題庫格式不對');
  return { at: Date.now(), w: w, st: st };
}
function wbRaw() { // 先看快取，再看雲端硬碟的副本（1 天內），太舊才重新去網站讀；網站讀不到就用舊副本
  var c = txCache(), hit = wbCacheGet(c); if (hit) return hit;
  var it = cfgFolder().getFilesByName(WB_FILE), f = it.hasNext() ? it.next() : null, old = f ? parse(f.getBlob().getDataAsString()) : null;
  if (!old || Date.now() - (+old.at || 0) > 864e5) {
    try { var nw = wbFetch(), s = JSON.stringify(nw); if (f) f.setContent(s); else cfgFolder().createFile(WB_FILE, s, MimeType.PLAIN_TEXT); old = nw; }
    catch (e) { if (!old) throw new Error('讀不到單字題庫（' + (e.message || e) + '），請稍後再試'); }
  }
  wbCachePut(c, old);
  return old;
}
function wbCachePut(c, o) { // 快取每個值最多 100KB：切成幾段存
  if (!c) return; try { var s = JSON.stringify(o), m = {}, n = Math.ceil(s.length / 25000); for (var i = 0; i < n; i++) m['wb_raw_' + i] = s.slice(i * 25000, (i + 1) * 25000); m.wb_raw_n = String(n); c.putAll(m, 21600); } catch (e) { }
}
function wbCacheGet(c) {
  if (!c) return null; try { var n = +c.get('wb_raw_n') || 0; if (!n) return null; var ks = []; for (var i = 0; i < n; i++) ks.push('wb_raw_' + i); var h = c.getAll(ks), s = ''; for (i = 0; i < n; i++) { if (h[ks[i]] == null) return null; s += h[ks[i]]; } return parse(s); } catch (e) { return null; }
}
function wbBank() { // 套用 GM 在「教材題庫」改過的單字、新增的單字和關卡（規則和遊戲的 wordApply 相同）
  var raw = wbRaw(), W = (cfgPub() || {}).words || {}, ed = W.edit || {}, by = {}, list = [];
  var zh = function (s) { return (s || []).map(function (x) { return x[1]; }).join('；'); };
  raw.w.forEach(function (r) {
    var e = ed[r[0]] || {}, w = { id: r[0], lv: r[1], n: r[2], term: r[3], lesson: r[4], en: cleanTxt(e.en, 40).trim() || r[5], ans: cleanTxt(e.ans, 40).trim() || r[6], spell: typeof e.spell === 'boolean' ? e.spell : !!r[7], off: e.off === true };
    w.zh = zh(cleanMeans(e.s) || r[8]); by[w.id] = w; list.push(w);
  });
  (Array.isArray(W.add) ? W.add : []).forEach(function (a) {
    if (!a || !/^c\d{1,5}$/.test(a.id) || by[a.id]) return;
    var en = cleanTxt(a.en, 40).trim(); if (!en) return;
    var ans = cleanTxt(a.ans, 40).trim() || en, w = { id: a.id, lv: a.lv === 'junior' ? 'junior' : 'elem', n: 0, term: '', lesson: 0, en: en, ans: ans, spell: a.spell !== false && /^[A-Za-z]+$/.test(ans), off: a.off === true };
    w.zh = zh(cleanMeans(a.s) || [['n', '（還沒有中文）']]); by[w.id] = w; list.push(w);
  });
  var stages = raw.st.map(function (s) {
    var ov = (W.stages || {})[s[0]], ids = Array.isArray(ov) ? ov.filter(function (id, j, L) { return by[id] && L.indexOf(id) === j; }) : s[2].slice();
    ids = ids.filter(function (id) { return by[id] && !by[id].off; });
    if (ids.length < 4) ids = s[2].filter(function (id) { return by[id] && !by[id].off; });
    return { stage: s[0], lv: s[1], words: ids.slice(0, 40) };
  });
  return { list: list, by: by, stages: stages };
}
function crsUnitOf(B, id) { id = String(id || ''); return crsUnits({ words: B.list, stages: B.stages }).filter(function (u) { return u.id === id; })[0] || null; }
function lpRow(name, unit) {
  var v = sheet('lp').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === name && String(v[i][1]) === unit) return { row: i + 1, score: +v[i][2] || 0, grade: String(v[i][3] || ''), paid: String(v[i][4] || ''), coin: +v[i][5] || 0, gem: +v[i][6] || 0, n: +v[i][7] || 0, pass: +v[i][8] || 0 };
  return null;
}
function crsBest(name) { var o = {}; rows('lp').forEach(function (r) { if (String(r[0]) === name) o[String(r[1])] = { score: +r[2] || 0, grade: String(r[3] || ''), paid: String(r[4] || ''), n: +r[7] || 0 }; }); return o; }
function qaFind(id) { // 找考卷：先用快取記住的列號，找不到再從最下面往上找
  if (!id) return null; var sh = sheet('qa'), last = sh.getLastRow(); if (last < 2) return null;
  var pick = function (r, row) { return { row: row, id: String(r[0]), name: String(r[1]), unit: String(r[2]), at: dmTime(r[3]), qs: String(r[4] || ''), res: String(r[8] || ''), st: String(r[7] || '') }; };
  var c = txCache(), hint = c ? +c.get('qa_' + id) || 0 : 0;
  if (hint >= 2 && hint <= last) { var v0 = sh.getRange(hint, 1, 1, 9).getValues()[0]; if (String(v0[0]) === id) return pick(v0, hint); }
  var from = Math.max(2, last - 4999), v = sh.getRange(from, 1, last - from + 1, 9).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === id) return pick(v[i], from + i);
  return null;
}
/** 把 QA_KEEP_DAYS 天以前的考卷刪掉（成績留在「課程成績」，每次交卷也記在「交易紀錄」）。每天自動備份後執行 */
function archiveQa() {
  return withLock(function () {
    var sh = sheet('qa'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - QA_KEEP_DAYS * 864e5, v = sh.getRange(2, 4, last - 1, 1).getValues(), n = 0;
    while (n < v.length && dmTime(v[n][0]) && dmTime(v[n][0]) < cut) n++;
    if (n) sh.deleteRows(2, n);
    return n;
  });
}
