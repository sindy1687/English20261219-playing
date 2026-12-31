/**
 * 星語魔法學院・排行榜與稱號（Google Apps Script）
 * 排行榜、排行榜獎勵中心、稱號殿堂、星座試煉塔、星辰素材關卡（2027/01/01 從「星語魔法學院雲端.gs」搬出來，規則和獎勵沒有改）
 * ---------------------------------------------------------------
 * 安裝：在同一個 Apps Script 專案新增指令碼檔案「星語排行稱號」，貼上這個檔案的全部內容，不用執行任何函式。
 * 一定要先貼這個檔案，再更新「星語魔法學院雲端」，最後才部署新版本。
 * 玩家排行資料的讀寫、存檔時的稱號檢查、每 10 分鐘的雲端排程（rwdTick）在「星語魔法學院雲端.gs」。
 */
var TITLE_VER = 1; // 網址加 ?ver=1 會顯示 title

/* ================= 動作：由「星語魔法學院雲端.gs」的 ACTIONS 轉過來 ================= */
var TITLE_ACT = {
  /* ----- 星語稱號殿堂 ----- */
  titleInfo: function (b) { var u = auth(b); return withLock(function () { return ttInfo(u); }); },
  titleSeen: function (b) { // 看過取得通知
    var u = auth(b);
    return withLock(function () {
      var ids = [].concat(b.ids || []).map(String).slice(0, 100), sh = sheet('pt');
      ttRowsOf(u.name).forEach(function (r) { if (ids.indexOf(r.id) >= 0 && !r.seen) sh.getRange(r.row, TC.seen + 1).setValue(true); });
      return { success: true };
    });
  },
  titleEquip: function (b) { // 佩戴／取消佩戴／要不要讓其他玩家看到（只能戴自己擁有、還在有效期間的稱號）
    var u = auth(b);
    return withLock(function () {
      var id = String(b.id || ''), show = b.show !== false;
      if (id && !ttRowsOf(u.name).some(function (r) { return r.id === id && r.st === '有效'; })) throw new Error('你還沒有這個稱號（或已經到期）');
      ttEqSet(u.name, id, show); ttRankSync(u.name);
      return { success: true, eq: id, show: show };
    });
  },
  adminTitles: function (b) { // GM：稱號設定、持有人數、最近的發放紀錄、玩家與班級清單
    var g = gm(b, ['players', 'content']), S = scopeCtx(g);
    var cnt = {}; rows('pt').forEach(function (r) { if (String(r[TC.st]) === '有效' && (!S || S.has(r[0]))) cnt[String(r[TC.id])] = (cnt[String(r[TC.id])] || 0) + 1; });
    var log = rows('tlog').filter(function (r) { return !S || S.has(r[1]) || String(r[7]) === g.name; }).slice(-200).reverse().map(function (r) { return { at: iso(r[0]), name: String(r[1]), id: String(r[2]), t: String(r[3]), act: String(r[4]), src: String(r[5]), why: String(r[6]), by: String(r[7]) }; });
    var cls = {}; rankRead().forEach(function (o) { cls[o.name] = o.cls; });
    var players = rows('user').filter(function (r) { return r[0] && !PERMS[String(r[4] || 'player')] && (!S || S.has(r[0])); }).map(function (r) { return { name: String(r[0]), cls: cls[String(r[0])] || '' }; });
    return { success: true, custom: ttCustom(), counts: cnt, log: log, players: players };
  },
  adminTitleSave: function (b) { // GM：新增或修改稱號（遊戲內建的也可以改名稱、條件、外觀，或停用）
    var g = gm(b, 'content');
    return withLock(function () {
      var c = ttCleanDef(b.def); if (!c) throw new Error('稱號需要名稱');
      var id = String(b.id || '').trim(); if (id && !/^[a-z0-9_]{2,30}$/i.test(id)) throw new Error('稱號 id 不正確');
      if (!id) id = 'c_' + Date.now().toString(36);
      var defs = ttDefs(); if (Object.keys(defs).some(function (k) { return k !== id && defs[k].name === c.name && defs[k].on !== false; })) throw new Error('已經有同名的稱號「' + c.name + '」');
      var sh = sheet('tdef'), v = sh.getDataRange().getValues(), row = [id, JSON.stringify(c), new Date(), g.name], at = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) at = i + 1;
      var before = at ? parse(String(v[at - 1][1])) : (defs[id] || '');
      if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
      var cc = txCache(); if (cc) try { cc.remove('tt_custom'); } catch (e) { }
      ttLog('—', id, c.name, before ? '修改稱號' : '新增稱號', 'GM', b.reason, g.name);
      gmLog(g, before ? '修改稱號' : '新增稱號', c.name, b.reason || '', before || '', c);
      return { success: true, id: id, custom: ttCustom() };
    });
  },
  adminTitleGrant: function (b) { // GM：指定玩家／班級／全部玩家發放；可預約時間、指定期限
    var g = gm(b, ['players', 'content']);
    return withLock(function () {
      var defs = ttDefs(), id = String(b.id || ''); if (!defs[id]) throw new Error('找不到這個稱號');
      var why = cleanTxt(b.reason, 100).trim(); if (!why) throw new Error('請填寫發放原因');
      var all = rows('user').filter(function (r) { return r[0] && !PERMS[String(r[4] || 'player')]; }).map(function (r) { return String(r[0]); }), to;
      if (b.to === '*') to = all;
      else if (b.cls) { var cs = [].concat(b.cls); to = rankRead().filter(function (o) { return cs.indexOf(o.cls) >= 0; }).map(function (o) { return o.name; }); }
      else to = [].concat(b.to || []).map(function (n) { return String(n).trim(); }).filter(function (n) { return all.indexOf(n) >= 0; });
      var S = scopeCtx(g); if (S) { // 教師：只發給自己班上的學生（「全部玩家」＝自己班上的全部學生）
        if (b.cls && [].concat(b.cls).some(function (c) { return S.cls.indexOf(String(c)) < 0; })) throw new Error('只能發給你負責的班級');
        if (b.to !== '*' && !b.cls && to.some(function (n) { return !S.has(n); })) throw new Error('只能發給你負責班級的學生');
        to = to.filter(S.has);
      }
      if (!to.length) throw new Error('沒有符合的玩家');
      if (to.length > 500) throw new Error('一次最多發給 500 位玩家');
      var at = b.at ? ttTime(b.at) : 0; if (b.at && !at) throw new Error('預約時間不正確');
      var exp = b.exp === undefined || b.exp === null || b.exp === '' ? undefined : ttExpAt(b.exp, at || Date.now()), n = 0;
      to.forEach(function (name) { if (ttGive(name, id, 'GM發放', { defs: defs, at: at || 0, exp: exp, why: why, by: g.name })) n++; });
      gmLog(g, at > Date.now() ? '預約發放稱號' : '發放稱號', defs[id].name, why, '', { 對象: b.to === '*' ? '全部玩家' : b.cls ? '班級：' + [].concat(b.cls).join('、') : to.join('、'), 人數: to.length, 預約: at ? iso(new Date(at)) : '' });
      return { success: true, n: n, skip: to.length - n, sched: at > Date.now() };
    });
  },
  adminTitleRevoke: function (b) { // GM：回收稱號（錯誤發放等）；佩戴中的一併取消；紀錄保留
    var g = gm(b, ['players', 'content']);
    return withLock(function () {
      var name = String(b.name || ''), id = String(b.id || ''), why = cleanTxt(b.reason, 100).trim();
      if (!why) throw new Error('請填寫回收原因');
      needIn(scopeCtx(g), name);
      var r = ttRowsOf(name).filter(function (x) { return x.id === id && (x.st === '有效' || x.st === '預約'); })[0]; if (!r) throw new Error('這位玩家沒有這個稱號');
      sheet('pt').getRange(r.row, TC.st + 1, 1, 4).setValues([['回收', true, why, g.name]]);
      var e = ttEq(name); if (e && e.id === id) ttEqSet(name, '', e.show);
      ttOwnCache(name, null); ttRankSync(name);
      var t = (ttDefs()[id] || {}).name || id; ttLog(name, id, t, '回收', 'GM', why, g.name); gmLog(g, '回收稱號', name, why, t, '');
      return { success: true };
    });
  },
  adminTitleHolders: function (b) { // GM：某個稱號的持有人
    var S = scopeCtx(gm(b, ['players', 'content'])), id = String(b.id || '');
    return { success: true, list: rows('pt').filter(function (r) { return String(r[TC.id]) === id && (!S || S.has(r[0])); }).map(function (r) { return { name: String(r[0]), at: iso(r[TC.at]), exp: r[TC.exp] ? iso(r[TC.exp]) : '', src: String(r[TC.src]), st: String(r[TC.st]) }; }) };
  },
  /* ----- 星座試煉塔：通關進度與首通獎勵都由雲端驗證、發放、記錄（同一層首通獎勵只發一次） ----- */
  towerInfo: function (b) { // 打開試煉塔時讀進度；舊存檔的最高樓層第一次登記為「舊紀錄」（只解鎖樓層，不發獎勵）
    var u = auth(b);
    return withLock(function () {
      var st = twState(u.name), lg = Math.round(+b.legacy || 0);
      if (!st.rows && lg >= 1) { lg = Math.min(100, lg); sheet('tw').appendRow([u.name, lg, new Date(), '舊紀錄', 0, 0, 0, 0, '', '', '']); st = twState(u.name); }
      return { success: true, best: st.best, got: Object.keys(st.got).map(Number), titles: twTitlesOf(st.best) };
    });
  },
  towerClear: function (b) { // 通關回報：雲端檢查樓層開放、是否依序挑戰、是否已領過首通，再把獎勵加進雲端錢包
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var n = Math.round(+b.floor || 0); if (!(n >= 1 && n <= 100)) throw new Error('樓層不正確');
      var f = twFloorCfg(n), st = twState(u.name);
      if (f.off) throw new Error('這一層暫停開放中');
      if (n > st.best + 1) throw new Error('請先通過第 ' + (st.best + 1) + ' 層');
      var first = !st.got[n], r = first ? f.rw : f.rep, w = getWallet(u.name), wl = walletOf(w);
      wl.starCoin += r[0]; wl.starGem += r[1]; wl.wishTicket += r[2]; wl.starShard += r[3];
      var at = Math.max(Date.now(), w ? w.at + 1 : 0);
      if (r.some(function (x) { return x > 0; })) putWallet(u.name, wl, at, w, first ? '星座試煉塔首通' : '星座試煉塔重複通關', b.txid, n + 'F');
      if (first) { sheet('tw').appendRow([u.name, n, new Date(), '首通', r[0], r[1], r[2], r[3], f.title, f.card || '', String(b.txid || '')]); st.got[n] = 1; }
      var best = Math.max(st.best, n);
      var res = { success: true, first: first, floor: n, rw: r, best: best, got: Object.keys(st.got).map(Number), wallet: wl, at: at,
        title: first ? f.title : '', card: first ? f.card : 0, titles: twTitlesOf(best) };
      txAdd(u.name, 'tower', n + 'F ' + (first ? '首通' : '重複通關'), 1, 0, '', '', b.txid, res);
      if (first) ttSafe(u, null); // 試煉塔稱號
      return res;
    });
  },
  /* ----- 排行榜 ----- */
  rank: function (b) { // 玩家看排行榜：前 100 名＋自己的名次
    var u = auth(b), cat = RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'level', per = ['week', 'month'].indexOf(b.per) >= 0 ? b.per : 'all', key = rankKey(per);
    try { rankRewards(); } catch (e) { }
    var list = rankCached(cat, per, key), mine = rankFind(u.name), cls = mine ? mine.cls : '';
    if (b.cls === 'mine') {
      var r = 0, last = null;
      list = !cls ? [] : list.filter(function (x) { return x.cls === cls; }).map(function (x, i) {
        var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; });
        if (!last || y.v !== last.v || y.v2 !== last.v2) r = i + 1; y.r = r; last = y; return y;
      });
    }
    var at = -1; list.forEach(function (x, i) { if (x.n === u.name) at = i; });
    var me = { staff: !!PERMS[u.role], pub: mine ? mine.pub : true, review: mine ? mine.review : '', cls: cls, title: mine ? mine.title : '', r: 0, v: 0, v2: 0, gap: 0 };
    if (at >= 0) {
      var x = list[at], up = at > 0 ? list[at - 1] : null;
      me.r = x.r; me.v = x.v; me.v2 = x.v2; me.name = x.name;
      if (up) me.gap = cat === 'level' && per === 'all' ? up.v2 - x.v2 : up.v - x.v;
    } else if (mine) { var v = rankVal(mine, cat, per, key); me.v = v[0]; me.v2 = v[1]; }
    return { success: true, cat: cat, per: per, key: key, total: list.length, me: me,
      list: list.slice(0, RANK_TOP).map(function (x) { var y = rankPublicRow(x); if (x.n === u.name) y.me = true; return y; }) };
  },
  rankPublic: function (b) { // 玩家自己決定要不要出現在排行榜
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不會出現在排行榜');
    return withLock(function () {
      var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true);
      o.pub = !!b.on; rankWrite(o); rankBump();
      return { success: true, pub: o.pub };
    });
  },
  adminRank: function (b) { // 老師看排行榜：包含未公開、待審核的玩家，可以依班級篩選
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var cat = RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'level', per = ['week', 'month'].indexOf(b.per) >= 0 ? b.per : 'all', key = rankKey(per);
    var list = rankList(cat, per, key, true).filter(function (x) { return ok(x.n); }), rr = rankRead().filter(function (o) { return ok(o.name); }), cls = {}, names = {};
    rows('user').forEach(function (r) { if (!PERMS[r[4]] && ok(String(r[0]))) names[String(r[0])] = String(r[7] || ''); });
    if (S) S.cls.forEach(function (c) { cls[c] = 1; }); else rr.forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
    if (b.cls) list = list.filter(function (x) { return x.cls === b.cls; });
    var have = {}; rr.forEach(function (o) { have[o.name] = o; });
    return { success: true, cat: cat, per: per, key: key, list: list, classes: Object.keys(cls).sort(),
      players: Object.keys(names).map(function (n) { var o = have[n]; return { n: n, name: names[n], cls: o ? o.cls : '', title: o ? o.title : '', pub: o ? o.pub : true, review: o ? o.review : '', lv: o ? o.lv : '' }; }),
      pending: rr.filter(function (o) { return o.review; }).map(function (o) { return { n: o.name, name: rankCharName(o, names), review: o.review, lv: o.lv, cards: o.cards, clear: o.clear, combo: o.combo, at: iso(new Date(o.at)) }; }),
      paid: { week: PropertiesService.getScriptProperties().getProperty('RANK_PAID_W') || '', month: PropertiesService.getScriptProperties().getProperty('RANK_PAID_M') || '' } };
  },
  adminRankReview: function (b) { // 待審核：通過就上榜；不通過就不上榜（之後還可以再通過）
    var g = gm(b, 'players');
    return withLock(function () {
      var o = rankFind(b.name); if (!o) throw new Error('找不到這位玩家的排行資料'); needIn(scopeCtx(g), o.name);
      var before = o.review; o.review = b.ok ? '' : '不上榜'; rankWrite(o); rankBump();
      gmLog(g, b.ok ? '排行榜審核通過' : '排行榜審核不通過', o.name, b.reason || '', { 狀態: before || '正常' }, { 狀態: o.review || '正常', 等級: o.lv, 卡片: o.cards, 通關: o.clear, 連擊: o.combo });
      return { success: true, review: o.review };
    });
  },
  adminRankSet: function (b) { // 設定班級或稱號（可以一次設定多位玩家）；沒有給的欄位不變
    var g = gm(b, 'players'), names = [].concat(b.names || b.name || []), done = [], sc = b.cls != null ? tScope(g) : null, S0 = scopeCtx(g);
    withLock(function () {
      names.forEach(function (n) {
        var u = findUser(n); if (!u || PERMS[u.role]) return;
        if (S0 && !S0.has(u.name)) return; // 教師只能設定自己班上的學生（班級、稱號都一樣）
        var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true); if (!o) return;
        if (b.cls != null && sc !== null && (!inScope(sc, o.cls) || !inScope(sc, cleanTxt(b.cls, 20).trim()))) return; // 教師只能在自己負責的班級之間調整
        if (b.cls != null) o.cls = cleanTxt(b.cls, 20).trim();
        if (b.title != null) o.title = cleanTxt(b.title, 24).trim();
        rankWrite(o); done.push(u.name);
      });
    });
    if (!done.length) throw new Error('沒有可以設定的玩家');
    rankBump();
    gmLog(g, b.title != null ? '設定排行榜稱號' : '設定班級', done.join(','), b.reason || '', '', { 班級: b.cls, 稱號: b.title });
    return { success: true, names: done };
  },
  /* ----- 排行榜獎勵中心 ----- */
  adminRwd: function (b) {
    superOnly(gm(b, 'players'), '排行榜獎勵');
    var cfg = rwdCfg();
    return { success: true, cfg: cfg, auto: rwdTrigOn(), classes: rwdClasses(), cats: RANK_CATS, catNames: RANK_NAMES,
      next: cfg.sched.map(function (s) { return s.on && s.mode !== 'paused' ? (s.next || rwdNext(s) || '') : ''; }),
      keys: { wPrev: rwdPrevKey('week'), mPrev: rwdPrevKey('month'), wCur: rwdCurKey('week'), mCur: rwdCurKey('month') },
      records: rows('rwd').slice(-300).reverse().map(function (r) {
        return { id: String(r[0]), sid: String(r[1]), at: iso(r[2]), type: String(r[3]), cat: String(r[4]), key: String(r[5]), r: +r[6] || 0, n: String(r[7]), name: String(r[8]), rw: parse(String(r[9])) || [], title: String(r[10] || ''), st: String(r[11]), note: String(r[12] || '') };
      }) };
  },
  adminRwdSave: function (b) {
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var c = rwdCfg(), nw = b.cfg || {};
    withLock(function () {
      if (nw.rewards) c.rewards = nw.rewards;
      if (nw.cats) Object.keys(nw.cats).forEach(function (k) { c.cats[k] = Object.assign(c.cats[k] || {}, nw.cats[k] || {}); });
      if (nw.sched) c.sched = [].concat(nw.sched).map(function (s, i) { s.id = s.id || 's' + uid() + i; return s; });
      if (nw.titles) Object.assign(c.titles, nw.titles);
      if (nw.tpl) Object.assign(c.tpl, nw.tpl);
      if (nw.method === 'mail' || nw.method === 'wallet') c.method = nw.method;
      if (nw.titleDays !== undefined) c.titleDays = +nw.titleDays || 0;
      if (nw.minV !== undefined) c.minV = Math.max(0, +nw.minV || 0);
      if (nw.allowMulti !== undefined) c.allowMulti = nw.allowMulti !== false;
      rwdCfgSave(c);
      if (typeof nw.trig === 'boolean') rwdSetTrig(nw.trig);
      else if (c.sched.some(function (s) { return s.on && s.mode !== 'paused'; }) && !rwdTrigOn()) rwdSetTrig(true);
    });
    gmLog(g, '修改排行榜獎勵設定', '', b.reason || '', '', { 排程數: c.sched.length, 方式: c.method === 'wallet' ? '自動入帳' : '信箱領取', 雲端排程: rwdTrigOn() });
    return { success: true, cfg: c, auto: rwdTrigOn() };
  },
  adminRwdRun: function (b) { // 立即發放／預覽（dry 不實際發）；kind='settle' 正式結算同一期只發一次、'extra' 額外活動獎勵
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var per = ['week', 'month', 'all'].indexOf(b.per) >= 0 ? b.per : 'week';
    var key = per === 'all' ? '' : b.which === 'cur' ? rwdCurKey(per) : rwdPrevKey(per);
    var o = { cat: RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'all', per: per, key: key, scope: b.scope || '',
      sid: b.kind === 'extra' ? 'x|' + uid() : 's|' + per + '|' + key, type: b.kind === 'extra' ? 'extra' : 'manual',
      lo: +b.lo || 0, hi: +b.hi || 0, dry: !!b.dry, titleOn: b.kind !== 'extra' };
    if (Array.isArray(b.rw) && b.rw.length) o.rw = [{ lo: o.lo || 1, hi: o.hi || 99, rw: b.rw }];
    var out = b.dry ? rwdRun(o, g) : withLock(function () { return rwdRun(o, g); });
    return { success: true, dry: !!b.dry, list: out.filter(function (x) { return x.r; }), skipped: out.filter(function (x) { return !x.r; }), key: key };
  },
  adminRwdRetry: function (b) { // 補發失敗的紀錄（同一筆重新寄信）
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var ids = [].concat(b.ids || b.id || []), sh = sheet('rwd'), v = sh.getDataRange().getValues(), n = 0;
    withLock(function () {
      for (var i = v.length - 1; i >= 1; i--) {
        if (ids.indexOf(String(v[i][0])) < 0 || String(v[i][11]) !== '失敗') continue;
        var rw = (parse(String(v[i][9])) || []).filter(function (r) { return r.k !== 'title'; });
        mailAdd([uid(), v[i][7], '🏆 排行榜獎勵（補發）', '親愛的冒險者：\n\n這是之前沒有順利送達的排行榜獎勵，現在補發給你，請收下！', JSON.stringify(rw), '', new Date(), '排行榜']);
        if (v[i][10]) rwdTitleGive(String(v[i][7]), String(v[i][10]), 'manual', +rwdCfg().titleDays || 0, null);
        sh.getRange(i + 1, 12, 1, 2).setValues([['補發成功', iso(new Date())]]); n++;
      }
    });
    if (n) { gmLog(g, '補發排行榜獎勵', ids.join(','), b.reason || '', '', { 補發: n }); rankBump(); }
    return { success: true, done: n };
  },
  adminTower: function (b) { // GM：試煉塔玩家紀錄與排行榜（最高樓層高者在前；同樓層先到者在前）
    var S = scopeCtx(gm(b, ['content', 'players']));
    var by = {};
    rows('tw').forEach(function (r) {
      if (S && !S.has(r[0])) return;
      var nm = String(r[0]), o = by[nm] = by[nm] || { name: nm, best: 0, got: 0, at: '', coin: 0, gem: 0 }, fl = +r[1] || 0, src = String(r[3]);
      if (src === 'GM設定') { if (fl !== o.best) o.at = iso(r[2]); o.best = fl; }
      else if (fl > o.best) { o.best = fl; o.at = iso(r[2]); }
      if (src === '首通') { o.got++; o.coin += +r[4] || 0; o.gem += +r[5] || 0; }
    });
    var list = Object.keys(by).map(function (k) { var o = by[k]; o.titles = twTitlesOf(o.best); return o; })
      .sort(function (a, c) { return c.best - a.best || (a.at < c.at ? -1 : a.at > c.at ? 1 : 0); });
    return { success: true, list: list };
  },
  adminTowerSet: function (b) { // GM：改玩家的最高樓層（已領過的首通獎勵仍記錄為已領，不會重複發）
    var u = gm(b, ['content', 'players']);
    return withLock(function () {
      var name = String(b.name || '').trim(), n = Math.round(+b.best);
      if (!name || !findUser(name)) throw new Error('找不到這個玩家');
      needIn(scopeCtx(u), name);
      if (!(n >= 0 && n <= 100)) throw new Error('樓層要在 0～100 之間');
      var before = twState(name).best;
      sheet('tw').appendRow([name, n, new Date(), 'GM設定', 0, 0, 0, 0, '', '', '']);
      gmLog(u, '試煉塔紀錄', name, cleanTxt(b.reason || '調整最高樓層', 100), { best: before }, { best: n });
      return { success: true, best: n };
    });
  },
  matInfo: function (b) { var u = auth(b), t = msToday(); return { success: true, day: t.day, used: msUsed(u.name, t.day), first: msFirsts(u.name) }; },
  matClear: function (b) {
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var C = msCfg(), s = msStageG(b.k, C), di = Math.round(+b.d), t = msToday();
      if (!s) throw new Error('沒有這個素材關卡');
      if (!(di >= 0 && di <= 4)) throw new Error('難度不正確');
      if (!msOpenG(s, t.dow, C)) throw new Error('這個關卡今天沒有開放');
      var used = msUsed(u.name, t.day), lim = msNumG(C.lim, 1, 99) !== null ? Math.round(+C.lim) : MS_LIM, n0 = used[s.k] || 0;
      if (n0 >= lim) throw new Error('今天這個關卡的挑戰次數已經用完了（每天 ' + lim + ' 次），明天 00:00 重置');
      var D = msDiffG(di, C), x = msDblG(C, t.day), drops = [], n = (D.lo + Math.floor(Math.random() * (D.hi - D.lo + 1))) * x;
      if (n > 0) drops.push({ k: s.drop, n: n });
      if (s.trial && Math.random() < D.heart) drops.push({ k: 'eh_' + s.el, n: x });
      var fk = s.k + '|' + di, first = msFirsts(u.name).indexOf(fk) < 0, res = { success: true, k: s.k, d: di, drops: drops, x: x, used: n0 + 1, lim: lim, first: null };
      if (first) {
        sheet('ms').appendRow([u.name, s.k, di, new Date(), String(b.txid || '')]); res.first = D.first;
        if (D.first[0] || D.first[1]) {
          var w = getWallet(u.name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
          wl.starCoin += D.first[0]; wl.starGem += D.first[1];
          putWallet(u.name, wl, at, w, '星辰素材關卡首通', b.txid, s.name + ' ' + D.name); res.wallet = wl; res.at = at;
        }
      }
      mktAllowAdd(u.name, drops.reduce(function (a, d) { return a + (MKT_BASE[d.k] ? d.n * MKT_BASE[d.k][0] : 0); }, MKT_BASE.ex[0])); // 雲端發的素材（和可能掉的角色專屬素材）不算背包可疑增加
      txAdd(u.name, 'matst', s.k + ' ' + D.name, 1, 0, '', "'" + t.day, b.txid, res);
      return res;
    });
  }
};

function rankVal(o, cat, per, key) { // 這位玩家在某個榜、某一期的成績：[主要數字, 次要數字, 達成時間]
  if (!per || per === 'all') {
    if (cat === 'level') return [o.lv, o.tx, o.at];
    return [o[cat] || 0, 0, o.at];
  }
  var d = o.d || {}, ps = per === 'week' ? [d.w, d.pw] : [d.m, d.pm], p = ps[0] && ps[0].k === key ? ps[0] : ps[1] && ps[1].k === key ? ps[1] : null;
  if (!p) return [0, 0, 0];
  if (cat === 'combo') return [p.cb || 0, 0, p.at || 0];
  var g = rankGain(p);
  return [cat === 'level' ? g.tx : g[cat], 0, p.at || 0];
}
function rankCharName(o, names) { return (o.d && o.d.ch && o.d.ch.name) || names[o.name] || o.name; }
function rankList(cat, per, key, all, pre) { // 排好名次的名單；all：老師看的（包含未公開、待審核）；pre：一次算很多榜時，先讀好的帳號和排行資料（rankPre）
  pre = pre || rankPre(); var names = pre.names, sids = pre.sids;
  var list = pre.rr.filter(function (o) { return names.hasOwnProperty(o.name) && (all || (o.pub && !o.review)); }).map(function (o) {
    var v = rankVal(o, cat, per, key);
    return { n: o.name, sid: sids[o.name] || '', name: rankCharName(o, names), v: v[0], v2: v[1], at: v[2], cls: o.cls, title: o.title, ch: (o.d.ch || {}).id || '', lv: o.lv, cards: o.cards, clear: o.clear, combo: o.combo, pub: o.pub, review: o.review };
  }).filter(function (x) { return x.v > 0; });
  list.sort(function (a, b) { return b.v - a.v || b.v2 - a.v2 || (a.at || 9e15) - (b.at || 9e15) || (a.n < b.n ? -1 : 1); });
  var r = 0, last = null;
  list.forEach(function (x, i) { if (!last || x.v !== last.v || x.v2 !== last.v2) r = i + 1; x.r = r; last = x; }); // 同分同名次
  return list;
}
function rankCached(cat, per, key) {
  var c = txCache(), ck = 'rank_' + cat + '_' + per + '_' + key + '_' + rankVer(), hit = c && c.get(ck);
  if (hit) { var o = parse(hit); if (o) return o; }
  var list = null; try { if (typeof dsRankSnap === 'function') list = dsRankSnap(cat, per, key); } catch (e) { list = null; } // 第三階段：排行榜每 10 分鐘先算好
  if (!list) list = rankList(cat, per, key, false);
  if (c) try { c.put(ck, JSON.stringify(list), RANK_CACHE_SEC); } catch (e) { } // 太大放不進快取就算了
  return list;
}
function rankPublicRow(x) { return { r: x.r, sid: x.sid, name: x.name, v: x.v, v2: x.v2, cls: x.cls, title: x.title, ch: x.ch, fr: frOf(x.n), lv: x.lv, cards: x.cards, clear: x.clear, combo: x.combo }; }
/* ================= 排行榜獎勵中心 ================= */
/* 自動結算週榜／月榜（還有自訂排程、指定日期、立即發放），獎勵寄到信箱或貨幣直接入帳。
   設定存在指令碼屬性 RWD_CFG；雲端觸發器 rwdTick 每 10 分鐘檢查一次（GM 關掉電腦也會發放），
   每天凌晨的自動備份也會再補跑一次。每一期結算有唯一編號，重複執行不會重複發。 */
var RWD_PROP = 'RWD_CFG', RWD_DONE_PROP = 'RWD_DONE', RWD_TKEEP_PROP = 'RWD_TKEEP';
var RWD_BASE = {
  method: 'mail',      // 'mail' 信箱領取 ｜ 'wallet' 貨幣直接入帳（道具、卡片、稱號仍寄信）
  allowMulti: true,    // 同一位玩家可以同時領好幾種榜的獎勵
  minV: 1,             // 最低參與條件：這一期成績至少要這麼多才發
  titleDays: 0,        // 稱號期限：0=到下次同類結算、-1=永久、其他=天數
  tpl: {
    title: '🏆 星語排行榜・{per}{cat}第 {r} 名',
    body: '親愛的冒險者：\n\n恭喜你在{period}的{cat}獲得第 {r} 名！\n\n你的努力獲得了星辰的祝福，請收下本次冒險獎勵。{titleTxt}'
  },
  rewards: { // 名次區間獎勵表（每個榜可以另外設定自己的表格；沒有設定就用這個）
    week: [{ lo: 1, hi: 1, rw: [{ k: 'starGem', n: 300 }] }, { lo: 2, hi: 2, rw: [{ k: 'starGem', n: 200 }] }, { lo: 3, hi: 3, rw: [{ k: 'starGem', n: 100 }] }],
    month: [{ lo: 1, hi: 1, rw: [{ k: 'starGem', n: 1000 }] }, { lo: 2, hi: 2, rw: [{ k: 'starGem', n: 600 }] }, { lo: 3, hi: 3, rw: [{ k: 'starGem', n: 300 }] }]
  },
  cats: { level: { on: true }, cards: { on: true }, clear: { on: true }, combo: { on: true } }, // week/month：這個榜自己的獎勵表（沒有就用上面共用的）
  titles: { level: '星辰至尊', cards: '星界收藏大師', clear: '傳說冒險者', combo: '星辰連擊之王' }, // 月榜第一名的限定稱號
  sched: [ // mode：weekly 每週結算上一週｜monthly 每月結算上個月｜daily 每天結算當期排名｜interval 每隔 N 天｜date 指定日期一次
    { id: 's_week', name: '週榜自動結算', on: true, mode: 'weekly', per: 'week', cat: 'all', scope: '', dow: 1, at: '00:00' },
    { id: 's_month', name: '月榜自動結算', on: true, mode: 'monthly', per: 'month', cat: 'all', scope: '', dom: 1, at: '00:00' }
  ]
};
var RWD_PER_ZH = { week: '週榜', month: '月榜', all: '總榜' };
function rwdCfg() {
  var o = parse(PropertiesService.getScriptProperties().getProperty(RWD_PROP) || '') || {}, c = JSON.parse(JSON.stringify(RWD_BASE));
  ['method', 'minV', 'titleDays'].forEach(function (k) { if (o[k] !== undefined) c[k] = o[k]; });
  c.allowMulti = o.allowMulti !== false;
  if (o.tpl) Object.keys(o.tpl).forEach(function (k) { c.tpl[k] = o.tpl[k]; });
  if (o.rewards) c.rewards = o.rewards;
  if (o.cats) Object.keys(o.cats).forEach(function (k) { Object.assign(c.cats[k], o.cats[k] || {}); });
  if (o.titles) Object.assign(c.titles, o.titles);
  if (Array.isArray(o.sched)) c.sched = o.sched;
  return c;
}
function rwdCfgSave(c) { PropertiesService.getScriptProperties().setProperty(RWD_PROP, JSON.stringify(c)); }
function rwdDoneSet() { // 已結算過的編號；舊系統發過的期間也算進來，升級後不會重複發
  var pr = PropertiesService.getScriptProperties(), d = parse(pr.getProperty(RWD_DONE_PROP) || '') || {};
  ['RANK_PAID_W', 'RANK_PAID_M'].forEach(function (p, i) {
    var k = pr.getProperty(p); if (!k) return;
    RANK_CATS.forEach(function (cat) { d['s|' + (i ? 'month' : 'week') + '|' + k + '|' + cat + '|'] = 1; });
  });
  return d;
}
function rwdDoneAdd(list) { var pr = PropertiesService.getScriptProperties(), d = parse(pr.getProperty(RWD_DONE_PROP) || '') || {}; list.forEach(function (s) { d[s] = 1; }); var ks = Object.keys(d); if (ks.length > 800) { var d2 = {}; ks.slice(-600).forEach(function (k) { d2[k] = 1; }); d = d2; } pr.setProperty(RWD_DONE_PROP, JSON.stringify(d)); }
function rwdPrevKey(per, now) { // 最近一次「已經結束」的期間代碼（週結算上一週、月結算上個月）
  now = now || new Date();
  var d = new Date((per === 'month' ? rankMo(now) + '-01' : rankWk(now)) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
  return per === 'month' ? rankMo(d) : rankWk(d);
}
function rwdCurKey(per) { return per === 'month' ? rankMo() : per === 'week' ? rankWk() : ''; }
/* 排程時間一律用台灣時間（Asia/Taipei），不受 Apps Script 專案時區影響；時間用 'yyyy-MM-dd HH:mm' 字串比較 */
function rwdTz(d, f) { return Utilities.formatDate(d, 'Asia/Taipei', f); }
function rwdTzDay(s) { return String(s).slice(0, 10); }
function rwdTzShift(day, n) { var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function rwdTzDow(day) { return new Date(day + 'T12:00:00Z').getUTCDay(); }
function rwdHm(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s.at || '0:00'); return ('0' + (m ? +m[1] : 0)).slice(-2) + ':' + (m ? m[2] : '00'); }
function rwdLastFire(s, nowS) { // 最近一次「應該已經執行」的發放時間（台灣時間 'yyyy-MM-dd HH:mm'）
  var hm = rwdHm(s), day = rwdTz(new Date(), 'yyyy-MM-dd'), i;
  if (s.mode === 'weekly') { for (i = 0; i < 8; i++) { if (rwdTzDow(day) === (+s.dow || 0) && day + ' ' + hm <= nowS) return day + ' ' + hm; day = rwdTzShift(day, -1); } return null; }
  if (s.mode === 'monthly') { for (i = 0; i < 32; i++) { if (+day.slice(8, 10) === (+s.dom || 1) && day + ' ' + hm <= nowS) return day + ' ' + hm; day = rwdTzShift(day, -1); } return null; }
  return null;
}
function rwdNext(s, fromS) { // 下一次發放時間（台灣時間 'yyyy-MM-dd HH:mm'）
  fromS = fromS || rwdTz(new Date(), 'yyyy-MM-dd HH:mm'); var hm = rwdHm(s), day = rwdTzDay(fromS), i;
  if (s.mode === 'date') return s.date ? s.date + ' ' + hm : null;
  if (s.mode === 'daily') { var t = day + ' ' + hm; return t > fromS ? t : rwdTzShift(day, 1) + ' ' + hm; }
  if (s.mode === 'interval') { var t2 = (s.last ? rwdTzDay(s.last) : day) + ' ' + hm; while (t2 <= fromS) t2 = rwdTzShift(rwdTzDay(t2), Math.max(1, +s.days || 1)) + ' ' + hm; return t2; }
  if (s.mode === 'weekly' || s.mode === 'monthly') { // 往後逐日找下一個符合的星期幾／日期
    for (i = 0; i < 40; i++) { var ok = s.mode === 'weekly' ? rwdTzDow(day) === (+s.dow || 0) : +day.slice(8, 10) === (+s.dom || 1); if (ok && day + ' ' + hm > fromS) return day + ' ' + hm; day = rwdTzShift(day, 1); }
  }
  return null;
}
function rwdClasses() { var c = {}; rankRead().forEach(function (o) { if (o.cls) c[o.cls] = 1; }); return Object.keys(c).sort(); }
function rwdZh(k) { var M = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' }; if (M[k]) return M[k]; if (k === 'title') return '限定稱號'; if (/^card:\d+$/.test(k)) return '指定卡片'; return k; }
function rwdZhList(rw) { return (rw || []).map(function (r) { return rwdZh(r.k) + '×' + r.n + (r.k === 'title' ? '「' + (r.t || '') + '」' : ''); }).join('、'); }
function rwdRanges(cfg, cat, per, ovw) { // 這個榜、這一期的名次區間表（自訂覆寫 → 這個榜自己的 → 共用的）
  if (ovw) return ovw;
  var own = (cfg.cats[cat] || {})[per]; if (Array.isArray(own) && own.length) return own;
  return cfg.rewards[per] || [];
}
function rwdPeriod(per, key) { return per === 'week' ? key + ' 那一週' : per === 'month' ? key.replace('-', ' 年 ') + ' 月' : '歷史累積'; }
function rwdFill(tpl, m) { return String(tpl || '').replace(/\{(\w+)\}/g, function (a, k) { return m[k] !== undefined ? m[k] : a; }); }
function rwdTkeep() { return parse(PropertiesService.getScriptProperties().getProperty(RWD_TKEEP_PROP) || '') || {}; }
function rwdTkeepSave(o) { PropertiesService.getScriptProperties().setProperty(RWD_TKEEP_PROP, JSON.stringify(o)); }
function rwdTitleGive(name, title, per, keepDays, rec) { // 發稱號並記得何時收回
  var o = rankFind(name); if (!o) return false;
  o.title = title; var d = o.d || {}; d.rwdt = title; o.d = d; rankWrite(o);
  var keep = rwdTkeep(); keep[name] = { t: title, per: per, exp: keepDays > 0 ? Date.now() + keepDays * 864e5 : keepDays < 0 ? 'forever' : 'next' };
  if (rec) rec[name] = 1; rwdTkeepSave(keep); return true;
}
function rwdTitleSweep(per, keepNames) { // 稱號到期收回：'next' 模式在下次同類結算時收回；有天數的看時間到沒
  var keep = rwdTkeep(), now = Date.now(), changed = false;
  Object.keys(keep).forEach(function (n) {
    var k = keep[n], due = k.exp === 'forever' ? false : k.exp === 'next' ? (per && k.per === per && !(keepNames && keepNames[n])) : +k.exp <= now;
    if (!due) return;
    var o = rankFind(n); if (o && o.title === k.t) { o.title = ''; var d = o.d || {}; delete d.rwdt; o.d = d; rankWrite(o); }
    delete keep[n]; changed = true;
  });
  if (changed) rwdTkeepSave(keep);
}
/** 結算一份排行榜發獎；o：{cat, per, key, scope, sid, type, rw, dry, titleOn}，回傳每個得獎者的紀錄（dry 只試算不發） */
function rwdRun(o, by) {
  var cfg = rwdCfg(), now = new Date(), done = rwdDoneSet(), out = [], paidSids = [], titleGot = {}, multi = {};
  var cats = o.cat === 'all' ? RANK_CATS.filter(function (c) { return (cfg.cats[c] || {}).on !== false; }) : [o.cat];
  var scopes = o.scope === 'each' ? rwdClasses() : [String(o.scope || '')];
  cats.forEach(function (cat) {
    scopes.forEach(function (cls) {
      var sid = o.sid + '|' + cat + '|' + cls;
      if (done[sid]) { out.push({ cat: cat, cls: cls, status: '跳過', note: '這一期已經發放過（結算編號相同）' }); return; }
      var list = rankList(cat, o.per === 'all' ? '' : o.per, o.key, false).filter(function (y) { return (!cls || y.cls === cls) && y.v >= (+cfg.minV || 0); });
      if (o.lo || o.hi) list = list.filter(function (y) { return y.r >= (+o.lo || 1) && y.r <= (+o.hi || 999); });
      var rows = [];
      list.forEach(function (y) {
        var rw = rwdRanges(cfg, cat, o.per, o.rw).filter(function (t) { return y.r >= (+t.lo || 1) && y.r <= (+t.hi || 99); });
        if (!rw.length) return;
        var parts = []; rw.forEach(function (t) { (t.rw || []).forEach(function (r) { if (r.k && +r.n > 0 || r.k === 'title') parts.push(r); }); });
        if (!parts.length) return;
        if (!cfg.allowMulti && multi[y.n]) return;
        multi[y.n] = 1;
        var ttId = o.titleOn !== false && !cls && o.type !== 'extra' && o.per !== 'all' ? ttRankId(o.per, cat, y.r) : '', ttName = ttId ? ((ttDefs()[ttId] || {}).on !== false ? (ttDefs()[ttId] || {}).name || '' : '') : '';
        var xt = ''; (parts.filter(function (r) { return r.k === 'title'; })).forEach(function (r) { if (r.t) xt = r.t; }); // GM 在獎勵表另外加的自訂稱號（舊方式）
        var title = [ttName, xt].filter(Boolean).join('、');
        var note = '', st = '成功';
        if (!o.dry) {
          try {
            var mailRw = parts.filter(function (r) { return r.k !== 'title'; });
            if (cfg.method === 'wallet') { // 貨幣直接入帳；道具、卡片仍寄信
              var wk = mailRw.filter(function (r) { return WALLET_KEYS.indexOf(r.k) >= 0 && r.k !== 'pityCount'; });
              mailRw = mailRw.filter(function (r) { return WALLET_KEYS.indexOf(r.k) < 0; });
              if (wk.length) { var old = getWallet(y.n), w = old ? old.wallet : {}; wk.forEach(function (r) { w[r.k] = (+w[r.k] || 0) + (+r.n || 0); }); putWallet(y.n, w, Date.now(), old, '排行榜獎勵', '', RANK_NAMES[cat] + ' 第 ' + y.r + ' 名'); }
            }
            var label = rwdPeriod(o.per, o.key);
            var body = rwdFill(cfg.tpl.body, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label, rw: rwdZhList(parts), titleTxt: title ? '\n另外獲得限定稱號「' + title + '」。' : '', name: y.name });
            if (mailRw.length || cfg.method !== 'wallet') mailAdd([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, JSON.stringify(mailRw), '', new Date(), '排行榜']);
            else if (title) mailAdd([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, '[]', '', new Date(), '排行榜']);
            if (ttName) ttRankGrant(y.n, o.per, ttId, by); // 稱號殿堂：週榜 7 天、月榜到下次結算
            if (xt) rwdTitleGive(y.n, xt, o.per, +cfg.titleDays || 0, titleGot);
          } catch (e) { st = '失敗'; note = String(e && e.message || e); }
        }
        rows.push([uid(), sid, new Date(), o.type || 'auto', RANK_NAMES[cat] + (cls ? '（' + cls + '）' : ''), o.per === 'all' ? '總榜' : o.key, y.r, y.n, y.name, JSON.stringify(parts), title, o.dry ? '預覽' : st, note]);
        out.push({ cat: cat, cls: cls, r: y.r, n: y.n, name: y.name, v: y.v, rw: parts, title: title, status: o.dry ? '預覽' : st, note: note });
      });
      if (!o.dry && rows.length) { sheet('rwd').getRange(sheet('rwd').getLastRow() + 1, 1, rows.length, HEAD.rwd.length).setValues(rows); paidSids.push(sid); }
      if (!o.dry && !rows.length) paidSids.push(sid); // 沒有人得獎也記住，不要每次重算
    });
  });
  if (!o.dry) {
    if (paidSids.length) rwdDoneAdd(paidSids);
    if (o.sid.indexOf('s|') === 0) { var pr = PropertiesService.getScriptProperties(); if (o.per === 'week') pr.setProperty('RANK_PAID_W', o.key); else if (o.per === 'month') pr.setProperty('RANK_PAID_M', o.key); } // 排行榜頁的「上次發獎」標記
    if (o.type !== 'extra') rwdTitleSweep(o.per, titleGot); // 「至下次結算」的稱號只被正式結算收回
    if (out.length) rankBump();
    gmLog(by, o.type === 'extra' ? '發放額外活動獎勵' : o.type === 'manual' ? '立即結算排行榜獎勵' : '自動結算排行榜獎勵', (o.cat === 'all' ? '全部排行榜' : RANK_NAMES[o.cat]) + '・' + (o.per === 'all' ? '總榜' : rwdPeriod(o.per, o.key)) + (o.scope === 'each' ? '（各班分別）' : o.scope ? '（' + o.scope + '）' : ''), '', '', { 得獎: out.filter(function (x) { return x.status === '成功'; }).length, 失敗: out.filter(function (x) { return x.status === '失敗'; }).length });
  }
  return out;
}
/* ================= 星語稱號殿堂（2026/12/24） =================
   稱號設定：遊戲內建 48 個（TT_BASE，和 titles.js 相同）＋ GM 在「稱號設定」表新增／修改的。
   玩家稱號：「玩家稱號」表，一位玩家一個稱號一列（到期、回收後再得到會重新啟用同一列，不會重複發放）。
   佩戴：「稱號佩戴」表；佩戴的稱號名稱同步寫進排行資料的「稱號」欄，排行榜、好友、在線名單都讀這一欄。
   稱號只是外觀，GM／教師稱號不給任何權限（權限一律看帳號身分 PERMS）。 */
var TT_BASE = [["t_new","學院新生","learn","N","🎓","完成角色創建",["create",1]],
  ["t_ok50","單字新星","learn","N","✨","累積答對 50 題",["ok",50]],
  ["t_ok100","單字學徒","learn","N","📘","累積答對 100 題",["ok",100]],
  ["t_ok500","單字魔法師","learn","R","🪄","累積答對 500 題",["ok",500]],
  ["t_ok1k","英語探索者","learn","R","🧭","累積答對 1,000 題",["ok",1000]],
  ["t_ok3k","單字大師","learn","SR","📚","累積答對 3,000 題",["ok",3000]],
  ["t_ok10k","英語傳奇","learn","SSR","🌟","累積答對 10,000 題",["ok",10000]],
  ["t_acc","精準施法者","learn","R","🎯","單字冒險單場至少 20 題，且首次答題正確率 90% 以上",["a20",1]],
  ["t_perf","完美魔法師","learn","SR","💯","累積 10 次單場至少 20 題的全對挑戰",["p20",10]],
  ["t_d7","勤學冒險者","learn","R","📅","連續 7 天完成學習任務（今日任務：單字答對 10 題）",["streak",7]],
  ["t_d30","星光學者","learn","SR","🌙","連續 30 天完成學習任務",["streak",30]],
  ["t_d100","智慧之星","learn","SSR","💡","累積 100 天完成學習任務",["days",100]],
  ["a_first","初階冒險者","adv","N","🗡️","首次通關冒險關卡",["clear",1]],
  ["a_forest","森林守護者","adv","R","🌲","通關星光森林（主線第 1 章）全部 7 關",["forest",7]],
  ["a_c5","元素操控者","adv","R","🔥","轉珠戰鬥累積達成 50 次 5 Combo 以上",["c5",50]],
  ["a_c10","連擊達人","adv","SR","⚡","單回合達成 10 Combo",["combo",10]],
  ["a_isle","星域征服者","adv","SR","🌌","完成任一星座的全部 10 關",["isle",1]],
  ["a_isle12","十二星域守護者","adv","SSR","🪐","通關十二星域全部 120 關",["isles",120]],
  ["a_tw10","星光挑戰者","adv","R","🗼","通過星座試煉塔 10F",["tower",10]],
  ["a_tw30","元素征服者","adv","R","🔮","通過星座試煉塔 30F",["tower",30]],
  ["a_tw50","星塔守護者","adv","SR","🏰","通過星座試煉塔 50F",["tower",50]],
  ["a_tw70","星辰支配者","adv","SR","🌠","通過星座試煉塔 70F",["tower",70]],
  ["a_tw90","神域征服者","adv","SSR","⚜️","通過星座試煉塔 90F",["tower",90]],
  ["a_tw100","星辰試煉之王","adv","SSR","👑","通過星座試煉塔 100F",["tower",100]],
  ["c_10","星卡收藏家","adv","N","🃏","收藏 10 種不同卡片",["cards",10],0,"card"],
  ["c_30","魔法收藏家","adv","R","🎴","收藏 30 種不同卡片",["cards",30],0,"card"],
  ["c_60","星願鑑賞家","adv","SR","💫","收藏 60 種不同卡片",["cards",60],0,"card"],
  ["c_ssr","傳說收藏家","adv","SSR","💎","收藏 20 種不同 SSR 卡片",["ssr",20],0,"card"],
  ["c_evo","進化研究者","adv","SR","🧪","完成 10 次卡片進化",["evo",10],0,"card"],
  ["c_pw","星辰戰團","adv","SSR","🛡️","隊伍戰力達到 100,000",["power",100000],0,"card"],
  ["r_w3","星光菁英","rank","R","🥉","任一週榜正式結算第 3 名（有效 7 天）",["rank","w3"],"week"],
  ["r_w2","星辰英傑","rank","R","🥈","任一週榜正式結算第 2 名（有效 7 天）",["rank","w2"],"week"],
  ["r_w1","本週之星","rank","SR","🥇","任一週榜正式結算第 1 名（有效 7 天）",["rank","w1"],"week"],
  ["r_mlv","月榜霸主","rank","SSR","👑","月榜等級榜第 1 名（有效至下次月榜結算）",["rank","m_level"],"month"],
  ["r_mcard","幻卡收藏王","rank","SSR","🃏","月榜收藏榜第 1 名（有效至下次月榜結算）",["rank","m_cards"],"month"],
  ["r_mclear","星域冒險王","rank","SSR","🗺️","月榜通關榜第 1 名（有效至下次月榜結算）",["rank","m_clear"],"month"],
  ["r_mcombo","無雙連擊王","rank","SSR","⚡","月榜連擊榜第 1 名（有效至下次月榜結算）",["rank","m_combo"],"month"],
  ["r_m5","榮耀傳奇","rank","SSR","🏆","累積獲得 5 次月榜冠軍（永久保留）",["rank","m5"]],
  ["e_xmas","聖誕星光使者","event","LTD","🎄","完成聖誕活動任務",["gm",0]],
  ["e_cny","新春迎福者","event","LTD","🧧","完成新年活動任務",["gm",0]],
  ["e_moon","月兔祈願者","event","LTD","🌕","完成中秋限定活動",["gm",0]],
  ["e_hw","南瓜魔法師","event","LTD","🎃","完成萬聖節活動",["gm",0]],
  ["e_anniv","星語週年守護者","event","LTD","🎂","完成學院週年慶活動",["gm",0]],
  ["e_coop","星願同行者","event","LTD","🌟","完成指定全服合作活動",["gm",0]],
  ["s_creator","星語創世者","special","LTD","🌌","GM 專屬（僅最高管理者）",["role","super"]],
  ["s_teacher","學院導師","special","SR","🧑‍🏫","教師專屬（驗證教師帳號）",["role","teacher"]],
  ["s_guard","星光守護使","special","SR","✨","由 GM 頒發給具有特殊貢獻的冒險者",["gm",0]],
  ["s_legend","星語傳奇","special","LTD","💠","由 GM 指定發放的特殊榮譽獎勵",["gm",0]],
  ["t_lib","魔法圖書館員","learn","SR","📚","閱讀探索累積 90 顆星（領取閱讀星數獎勵時發放）",["gm",0]],
  ["t_rd1","小小讀者","learn","N","📖","在魔法圖書館讀完 1 篇文章",["rdn",1]],
  ["t_rd10","閱讀小達人","learn","R","📗","讀完 10 篇不同的文章",["rdn",10]],
  ["t_rd40","圖書館探險家","learn","SR","🗺️","讀完 40 篇不同的文章",["rdn",40]],
  ["t_rd3s","三星閱讀家","learn","SR","🌟","10 篇文章拿到三顆星",["rd3",10]],
  ["t_rdd7","每日閱讀者","learn","R","📅","累積 7 天在魔法圖書館讀完文章",["rdd",7]],
  ["t_rdd30","閱讀不停歇","learn","SSR","🔥","累積 30 天在魔法圖書館讀完文章",["rdd",30]],
  ["t_pr10","發音小學徒","learn","N","🎙️","跟讀練習 10 個不同的單字",["prn",10]],
  ["t_pr50","清晰發音家","learn","R","🗣️","跟讀練習 50 個不同的單字",["prn",50]],
  ["t_prd7","天天開口說","learn","SR","📢","累積 7 天練滿 5 個不同單字的發音",["prd",7]],
  ["t_ral5","朗讀新星","learn","N","🎤","完成 5 篇不同文章的課文朗讀挑戰",["ral",5]],
  ["t_ral20","故事朗讀家","learn","R","🎙️","完成 20 篇不同文章的課文朗讀挑戰",["ral",20]],
  ["t_rps3","護照收藏家","learn","R","🛂","閱讀護照集滿 3 頁",["rps",3]],
  ["t_rrv7","複習小達人","learn","N","🧠","完成 7 天的智慧複習",["rrv",7]],
  ["t_rev3","主題閱讀家","learn","R","🌟","完成 3 次主題閱讀活動",["rev",3]],
  ["x_link","雙界旅人","learn","N","🌀","用星語帳號綁定數學世界的角色",["xwl",1]],
  ["x_cl30","森林小探險家","learn","R","🍃","在數學世界過 30 關（綁定後由數學世界回報）",["xwc",30]],
  ["x_st90","數學星光使","learn","SR","⭐","數學世界累積 90 顆星（綁定後由數學世界回報）",["xws",90]],
  ["x_st300","森林智者","learn","SSR","🌳","數學世界累積 300 顆星（綁定後由數學世界回報）",["xws",300]],
  ["x_q4","跨界學習者","learn","SR","🌈","完成 4 週「雙世界學習週」跨世界任務",["xwq",4]],
  ["x_q12","雙界守護者","learn","SSR","🌌","完成 12 週「雙世界學習週」跨世界任務",["xwq",12]],
  ["wb_c7","七曜龍皇收藏家","event","LTD","🌈","收集全部 7 張世界王限定角色卡（世界王寶箱、龍鱗碎片兌換）",["wbc",7]],
  ["wb_j10","討伐新星","event","R","🐲","世界王討伐累計參與 10 次",["wbj",10]],
  ["wb_j50","星界守衛者","event","SR","🛡️","世界王討伐累計參與 50 次",["wbj",50]],
  ["wb_k30","屠龍勇者","event","SR","🗡️","參與並成功討伐世界王 30 次",["wbk",30]],
  ["wb_l10","終焉一擊","event","SSR","💥","對世界王打出最後一擊 10 次",["wbl",10]],
  ["wb_d1e8","龍皇征服者","event","SSR","🐉","世界王傷害累計達 1 億",["wbd",100000000]],
  ["wb_t20","世界的支配者","event","LTD","👑","累計取得世界王傷害榜第 1 名 20 次",["wbt",20]],
  ["wb_rule","星辰討伐王","event","LTD","🏆","在世界王商店用 500 枚世界王徽章兌換的限定稱號",["gm",0]],
  ["gd_new","公會新星","guild","N","🏰","首次加入星辰公會",["gdj",1]],
  ["gd_star","星辰夥伴","guild","N","🤝","完成 10 次公會任務",["gdq",10]],
  ["gd_don","星光奉獻者","guild","R","💝","公會累積貢獻達 1,000",["gdc",1000]],
  ["gd_know","知識傳承者","guild","R","📖","完成 100 次公會學習任務（單字、文法、閱讀、發音）",["gdl",100]],
  ["gd_feed","幼龍照護員","guild","R","🍎","餵食公會守護獸 50 次",["gdf",50]],
  ["gd_guard","公會守護騎士","guild","SR","🛡️","挑戰公會魔王 30 次",["gdb",30]],
  ["gd_res","星辰研究者","guild","SR","🔬","有貢獻的公會把任一研究升到 Lv.10",["gdr",10]],
  ["gd_pact","龍之契約者","guild","SR","🐾","參與養成的公會守護獸達到 Lv.50",["gdp",50]],
  ["gd_conq","公會星域征服者","guild","SR","⚔️","參與完成 20 次公會魔王討伐",["gdk",20]],
  ["gd_hero","傳說公會英雄","guild","SSR","🏅","公會累積貢獻達 50,000",["gdc",50000]],
  ["gd_ever","永恆星龍使","guild","SSR","🐉","公會守護獸達到 Lv.100，而且自己累積養成 5,000 經驗",["gde",5000]],
  ["gd_king","星辰公會之王","guild","SSR","👑","領取公會週綜合排行第 1 名的獎勵（個人活躍要達標）",["gdt",1]],
  ["gd_legend","公會傳說","guild","SSR","🌟","在公會商店用 5,000 貢獻幣兌換的稱號",["gm",0]],
  ["pk_new","遊樂園小旅人","special","N","🎡","在遊樂園兌換商店用 200 星光遊樂幣兌換",["gm",0]],
  ["pk_fruit","水果合成師","special","R","🍉","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_link","連線魔法師","special","R","🧩","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_push","推箱小智者","special","R","📦","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_run","酷跑旋風","special","R","💨","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_mine","暗影探測員","special","SR","🔦","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_cat","跳跳貓夥伴","special","SR","🐾","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_tower","疊塔建築師","special","SR","🗼","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_star","星光大玩家","special","SSR","🎠","在遊樂園兌換商店用 3,000 星光遊樂幣兌換",["gm",0]],
  ["pk_king","遊樂園傳說","special","SSR","🎪","在遊樂園兌換商店用 6,000 星光遊樂幣兌換",["gm",0]]];
var TT_RANK = { w1: 'r_w1', w2: 'r_w2', w3: 'r_w3', m_level: 'r_mlv', m_cards: 'r_mcard', m_clear: 'r_mclear', m_combo: 'r_mcombo' };
/* 稱號能力（與 titles.js 的 AB／AB_DEF 相同）：2＝轉珠戰鬥能力（可指定範圍 isle／tower）、1＝其他。
   雲端只計算雲端發的獎勵：每日學習計畫（dailyCoin／lcoin／wordCoin）、課程正式測驗（quizCoin／lcoin）；只加金幣，不加星鑽 */
var TT_AB = {"atk":2,"hp":2,"rec":2,"fire":2,"water":2,"wood":2,"light":2,"dark":2,"combo":2,"boss":2,"cut":2,"time":2,"pexp":1,"lexp":1,"wordXp":1,"advXp":1,"gramXp":1,"clearCoin":1,"lcoin":1,"wordCoin":1,"advCoin":1,"readCoin":1,"quizCoin":1,"dailyCoin":1,"advAtk":1,"enhExp":1,"evoCost":1};
var TT_AB_DEF = { t_lib: 'readCoin:8,gramXp:5', t_rd1: 'readCoin:2', t_rd10: 'readCoin:4', t_rd40: 'readCoin:6,gramXp:3', t_rd3s: 'gramXp:5', t_rdd7: 'readCoin:3', t_rdd30: 'readCoin:8,gramXp:6', t_pr10: 'wordXp:1', t_pr50: 'wordXp:3', t_prd7: 'wordCoin:3', t_ral5: 'readCoin:2', t_rrv7: 'readCoin:2', t_rev3: 'readCoin:3', t_ral20: 'readCoin:4,gramXp:2', t_rps3: 'readCoin:3', x_link: 'lcoin:1', x_cl30: 'lcoin:2', x_st90: 'dailyCoin:3', x_st300: 'lcoin:5,dailyCoin:3', x_q4: 'dailyCoin:4', x_q12: 'lcoin:6,dailyCoin:4', t_new: 'lexp:1', t_ok50: 'wordCoin:2', t_ok100: 'wordXp:2', t_ok500: 'advXp:4', t_ok1k: 'readCoin:4', t_ok3k: 'advCoin:7', t_ok10k: 'lexp:10', t_acc: 'advAtk:4', t_perf: 'quizCoin:7', t_d7: 'dailyCoin:4', t_d30: 'gramXp:7', t_d100: 'lexp:8,lcoin:5', a_first: 'hp:2', a_forest: 'wood:4', a_c5: 'fire:3,water:3,wood:3,light:3,dark:3', a_c10: 'combo:7:all:5', a_isle: 'atk:7:isle', a_isle12: 'atk:5,hp:5,rec:5', a_tw10: 'hp:4', a_tw30: 'fire:4,water:4,wood:4,light:4,dark:4', a_tw50: 'cut:5:tower', a_tw70: 'atk:7:tower', a_tw90: 'boss:10', a_tw100: 'atk:8,hp:8,time:0.5', r_w3: 'clearCoin:3', r_w2: 'clearCoin:4', r_w1: 'clearCoin:7', r_mlv: 'pexp:10', r_mcard: 'enhExp:10', r_mclear: 'atk:10', r_mcombo: 'combo:10:all:7', r_m5: 'pexp:5,clearCoin:5', c_10: 'enhExp:2', c_30: 'evoCost:4', c_60: 'enhExp:7', c_ssr: 'enhExp:10', c_evo: 'evoCost:7', c_pw: 'atk:8,rec:5', e_xmas: 'water:5,rec:5', e_cny: 'clearCoin:8', e_moon: 'light:8', e_hw: 'dark:8', e_anniv: 'hp:5,pexp:5', e_coop: 'rec:5,hp:5', s_creator: '', s_teacher: '', s_guard: 'hp:5,rec:5', s_legend: 'lexp:10,clearCoin:5' };
function ttCleanAb(list) {
  var out = [], seen = {};
  (Array.isArray(list) ? list : []).slice(0, 12).forEach(function (a) {
    a = a || {}; var k = String(a.k || ''), v = Math.round(+a.v * 10) / 10, max = k === 'time' ? 3 : 30;
    if (!TT_AB[k] || !(v > 0 && v <= max)) return;
    var o = { k: k, v: v };
    if (TT_AB[k] === 2 && (a.s === 'isle' || a.s === 'tower')) o.s = a.s;
    if (k === 'combo') o.n = Math.max(2, Math.min(20, Math.round(+a.n || 5)));
    var key = k + '|' + (o.s || '') + '|' + (o.n || ''); if (seen[key]) return; seen[key] = 1;
    out.push(o);
  });
  return out;
}
function ttAbOf(d) {
  if (Array.isArray(d.ab)) return ttCleanAb(d.ab);
  return String(TT_AB_DEF[d.id] || '').split(',').filter(String).map(function (p) { var a = p.split(':'); return { k: a[0], v: +a[1], s: a[2] && a[2] !== 'all' ? a[2] : '' }; });
}
function ttBonus(name, keys) { return ttWornBonus(name, keys) + (keys.indexOf('lcoin') >= 0 && typeof gdLcoin === 'function' ? gdLcoin(name) : 0); } // 稱號＋公會研究「黃金鍊金術」
function ttWornBonus(name, keys) { // 佩戴中（擁有、有效、未到期，稱號與能力都啟用）的稱號對指定種類的加成，0.07＝7%
  try {
    var e = ttEq(name); if (!e || !e.id) return 0;
    var now = Date.now(), ok = ttRowsOf(name).some(function (r) { return r.id === e.id && r.st === '有效' && (!r.exp || ttTime(r.exp) > now); });
    if (!ok) return 0;
    var d = ttDefs()[e.id]; if (!d || d.on === false || d.abOn === false) return 0;
    var s = 0; ttAbOf(d).forEach(function (a) { if (keys.indexOf(a.k) >= 0 && !a.s) s += +a.v || 0; });
    return Math.min(60, s) / 100;
  } catch (er) { return 0; }
}
var TT_CATS = { learn: 1, adv: 1, rank: 1, event: 1, guild: 1, special: 1 }, TT_RARS = { N: 1, R: 1, SR: 1, SSR: 1, LTD: 1 };
function ttBaseDefs() { var o = {}; TT_BASE.forEach(function (r, i) { o[r[0]] = { id: r[0], name: r[1], cat: r[2], rar: r[3], icon: r[4], desc: r[5], cond: r[6], exp: r[7] || 'forever', ord: i, on: true, hidden: false, fx: r[3] === 'LTD' }; }); return o; }
function ttCustom() { // GM 新增／修改的稱號設定（快取 10 分鐘，修改時清掉）
  var c = txCache(), hit = c && c.get('tt_custom'); if (hit) return parse(hit) || {};
  var o = {}; rows('tdef').forEach(function (r) { var v = parse(String(r[1] || '')); if (r[0] && v) o[String(r[0])] = v; });
  if (c) try { c.put('tt_custom', JSON.stringify(o), 600); } catch (e) { }
  return o;
}
function ttDefs() {
  var o = ttBaseDefs(), cu = ttCustom(), n = 1000;
  Object.keys(cu).forEach(function (id) {
    var v = cu[id], b = o[id] || { id: id, cat: 'special', rar: 'N', icon: '🏅', desc: '', cond: ['gm', 0], exp: 'forever', ord: n++, on: true, hidden: false, fx: false, custom: true };
    ['name', 'cat', 'rar', 'icon', 'desc', 'cond', 'exp', 'on', 'hidden', 'fx', 'img', 'ab', 'abOn'].forEach(function (k) { if (v[k] !== undefined) b[k] = v[k]; });
    if (b.name) o[id] = b;
  });
  return o;
}
function ttCleanDef(c) {
  c = c || {}; var name = cleanTxt(c.name, 12).trim(); if (!name) return null;
  var o = { name: name, cat: TT_CATS[c.cat] ? c.cat : 'special', rar: TT_RARS[c.rar] ? c.rar : 'N', icon: String(c.icon || '🏅').slice(0, 4), desc: cleanTxt(c.desc, 80), on: c.on !== false, hidden: !!c.hidden, fx: !!c.fx };
  o.exp = c.exp === 'week' || c.exp === 'month' ? c.exp : +c.exp > 0 ? Math.min(3650, Math.round(+c.exp)) : 'forever';
  if (Array.isArray(c.cond) && /^(create|ok|a20|p20|streak|days|clear|forest|c5|combo|isle|isles|tower|cards|ssr|evo|power|rdn|rd3|rdd|prn|prd|ral|rps|rrv|rev|xwl|xws|xwc|xwq|wbj|wbk|wbl|wbd|wbt|wbc|gdj|gdq|gdc|gdl|gdf|gdb|gdr|gdp|gdk|gde|gdt|gm|rank|role)$/.test(c.cond[0])) o.cond = [c.cond[0], c.cond[0] === 'rank' || c.cond[0] === 'role' ? cleanTxt(c.cond[1], 20) : Math.max(0, Math.round(+c.cond[1] || 0))];
  if (c.img && /^(https:\/\/|assets\/)[^\s"'<>()]{1,300}$/.test(c.img)) o.img = String(c.img);
  if (Array.isArray(c.ab)) o.ab = ttCleanAb(c.ab); // 稱號能力：GM 修改後同步給全部玩家
  if (c.abOn === false) o.abOn = false;
  return o;
}
/* 條件進度：和 titles.js 的 measure 相同（D：存檔裡的單字、進度、卡片、角色＋雲端的試煉塔樓層、帳號身分） */
function ttPos(a) { return Array.isArray(a) ? a.filter(function (x) { return +x > 0; }).length : 0; }
function ttMeasure(cond, D) {
  var t = cond[0], p = D.prog || {}, ts = p.ts || {}, n = function (x) { return Math.max(0, Math.floor(+x || 0)); };
  switch (t) {
    case 'create': return D.ch ? 1 : 0;
    case 'ok': var s = 0; Object.keys(D.words || {}).forEach(function (k) { s += n((D.words[k] || {}).ok); }); return s;
    case 'a20': return n(ts.a20); case 'p20': return n(ts.p20); case 'streak': return n(ts.ls); case 'days': return n(ts.dn);
    case 'c5': return n(ts.c5); case 'evo': return n(ts.evo); case 'ssr': return n(ts.ssr); case 'power': return n(ts.pw);
    case 'clear': var c = ttPos(p.forest) + (p.mossClear ? 1 : 0) + ttPos((p.wq || {}).stars);
      if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { c += ttPos(p.adv[k]); });
      if (isObj(p.story)) Object.keys(p.story).forEach(function (k) { c += ttPos(p.story[k]); });
      return c;
    case 'forest': return ttPos(p.forest) + (p.mossClear && !(+((p.forest || [])[0]) > 0) ? 1 : 0);
    case 'combo': return n((p.combo || {}).all);
    case 'isle': var k1 = 0; if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { if (ttPos(p.adv[k]) >= 10) k1++; }); return k1;
    case 'isles': var k2 = 0; if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { k2 += Math.min(10, ttPos(p.adv[k])); }); return k2;
    case 'tower': return n(D.tower);
    case 'cards': var seen = {}; (Array.isArray(D.cards) ? D.cards : []).forEach(function (x) { if (x && x.cid != null) seen[x.cid] = 1; }); return Object.keys(seen).length;
    case 'role': return D.role === cond[1] ? 1 : 0;
    case 'prn': case 'prd': // 發音練習：跟讀過幾個不同的單字、有幾天練滿 5 個不同的字（存檔裡的 zodiac_pron_）
      var PR = D.pron || {}, PW = PR.w && typeof PR.w === 'object' ? PR.w : {}, PD = PR.days && typeof PR.days === 'object' ? PR.days : {};
      if (t === 'prn') return Object.keys(PW).filter(function (k) { return k.indexOf('s:') !== 0 && PW[k] && +PW[k].n > 0; }).length;
      return Object.keys(PD).filter(function (k) { return PD[k] && Array.isArray(PD[k].ids) && PD[k].ids.length >= 5; }).length;
    case 'ral': // 課文朗讀：完成朗讀的不同篇數（雲端的朗讀紀錄）
      if (!D.name) return 0; var ao = {}; ralRows(function (x) { return x === D.name; }).forEach(function (x) { ao[x.id] = 1; }); return Object.keys(ao).length;
    case 'rps': // 閱讀護照：集滿（領過）的頁數
      if (!D.name) return 0; return rows('rps').filter(function (r) { return String(r[0]) === D.name; }).length;
    case 'rrv': // 智慧複習：有完成複習的天數（雲端的複習紀錄）
      if (!D.name) return 0; return rrvRows(function (x) { return x === D.name; }).length;
    case 'rev': // 主題閱讀活動：完成（領過獎）的次數
      if (!D.name) return 0; return revcAll().filter(function (x) { return x.name === D.name; }).length;
    case 'wbj': case 'wbk': case 'wbl': case 'wbd': case 'wbt': case 'wbc': // 世界王討伐（星語世界王.gs）；wbc＝收藏幾種世界王角色卡
      return typeof wbMeasure === 'function' && D.name ? wbMeasure(t, D.name) : 0;
    case 'gdj': case 'gdq': case 'gdc': case 'gdl': case 'gdf': case 'gdb': case 'gdr': case 'gdp': case 'gdk': case 'gde': case 'gdt': return 0; // 公會稱號：由星語公會養成.gs 判斷和發放
    case 'xwl': case 'xws': case 'xwc': case 'xwq': // 跨世界成就（星語跨站世界.gs）
      return typeof xqMeasure === 'function' ? xqMeasure(t, D.name) : 0;
    case 'rdn': case 'rd3': case 'rdd': // 閱讀探索：用雲端的閱讀紀錄（讀完篇數、三星篇數、有讀完文章的天數）
      if (!D.name) return 0;
      if (!D.rd) D.rd = rdRows(D.name);
      if (t === 'rdn') return D.rd.length;
      if (t === 'rd3') return D.rd.filter(function (r) { return r.s >= 3; }).length;
      if (!D.rdays) { var dd = {}; rlogRows(function (x) { return x === D.name; }).forEach(function (x) { dd[asgDay(x.at)] = 1; }); D.rdays = Object.keys(dd).length; }
      return D.rdays;
  }
  return 0;
}
function ttAutoCond(c) { return c && c[0] !== 'rank' && c[0] !== 'gm'; }
function ttNeed(c) { return c[0] === 'role' ? 1 : Math.max(1, +c[1] || 1); }
function ttExpAt(exp, now) { // ''＝永久；week 7 天；month 到下個月 1 日中午（下次月榜結算之後）
  now = now || Date.now();
  if (exp === 'week') return new Date(now + 7 * 864e5);
  if (exp === 'month') { var d = new Date(now); return new Date(d.getFullYear(), d.getMonth() + 1, 1, 12); }
  if (+exp > 0) return new Date(now + +exp * 864e5);
  return '';
}
function ttTime(x) { return x instanceof Date ? x.getTime() : x ? new Date(x).getTime() || 0 : 0; }
var TC = { name: 0, id: 1, t: 2, at: 3, exp: 4, src: 5, st: 6, seen: 7, why: 8, by: 9 };
function ttRowsOf(name) { // 這位玩家的稱號列（含列號）
  var v = sheet('pt').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) out.push({ row: i + 1, id: String(v[i][TC.id]), at: v[i][TC.at], exp: v[i][TC.exp], src: String(v[i][TC.src]), st: String(v[i][TC.st]), seen: v[i][TC.seen] === true || String(v[i][TC.seen]).toUpperCase() === 'TRUE' });
  return out;
}
function ttLog(name, id, t, act, src, why, by) { sheet('tlog').appendRow([new Date(), name, id, t, act, src, cleanTxt(why || '', 100), by || '系統']); }
function ttOwnCache(name, ids) { var c = txCache(); if (!c) return null; try { if (ids === undefined) { var h = c.get('tto_' + name); return h ? parse(h) : null; } if (ids === null) c.remove('tto_' + name); else c.put('tto_' + name, JSON.stringify(ids), 21600); } catch (e) { } return null; }
/** 發稱號：同一稱號只發一次；已經有的延長期限；回收／到期過的重新啟用。回傳 true＝新取得 */
function ttGive(name, id, src, opt) {
  opt = opt || {}; var defs = opt.defs || ttDefs(), d = defs[id]; if (!d || d.on === false) return false;
  var now = Date.now(), at = opt.at ? ttTime(opt.at) : now, exp = opt.exp !== undefined ? opt.exp : ttExpAt(d.exp, at), sched = at > now + 60000;
  var mine = opt.rows || ttRowsOf(name), x = mine.filter(function (r) { return r.id === id; })[0], sh = sheet('pt');
  if (x && (x.st === '有效' || x.st === '預約')) {
    var ox = ttTime(x.exp), nx = ttTime(exp);
    if (ox && (!nx || nx > ox)) { sh.getRange(x.row, TC.exp + 1).setValue(exp || ''); ttLog(name, id, d.name, '延長期限', src, opt.why, opt.by); }
    return false;
  }
  var row = [name, id, d.name, new Date(at), exp || '', src, sched ? '預約' : '有效', false, cleanTxt(opt.why || '', 100), opt.by || '系統'];
  if (x) sh.getRange(x.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  ttLog(name, id, d.name, sched ? '預約發放' : '取得', src, opt.why, opt.by);
  ttOwnCache(name, null); if (!sched) ttFlag(name, true);
  return !sched;
}
function ttEq(name) { var v = rows('teq'); for (var i = 0; i < v.length; i++) if (String(v[i][0]) === String(name)) return { row: i + 2, id: String(v[i][1] || ''), show: !(v[i][2] === false || String(v[i][2]).toUpperCase() === 'FALSE') }; return null; }
function ttEqSet(name, id, show) {
  var e = ttEq(name), row = [name, id, show !== false, new Date()], sh = sheet('teq');
  if (e) sh.getRange(e.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
}
function ttRankSync(name, defs) { // 佩戴的稱號 → 排行資料「稱號」欄（排行榜、好友、在線名單會顯示）
  try {
    var o = rankFind(name); if (!o) return;
    var e = ttEq(name), d = e && e.id && (defs || ttDefs())[e.id], ok = d && ttRowsOf(name).some(function (r) { return r.id === e.id && r.st === '有效'; });
    var t = ok && e.show ? d.name : '';
    if (o.title !== t && (ok || ttIsCatalog(o.title, defs))) { o.title = t; rankWrite(o); rankBump(); }
  } catch (e2) { }
}
function ttIsCatalog(name, defs) { defs = defs || ttDefs(); return Object.keys(defs).some(function (k) { return defs[k].name === name; }); }
function ttSweep(name, mine) { // 預約時間到就生效、到期就收回（佩戴中的一併取消）
  var now = Date.now(), sh = sheet('pt'), e = null, changed = false;
  (mine || ttRowsOf(name)).forEach(function (r) {
    if (r.st === '預約' && ttTime(r.at) <= now) { sh.getRange(r.row, TC.st + 1).setValue('有效'); r.st = '有效'; ttFlag(name, true); changed = true; }
    if (r.st === '有效' && r.exp && ttTime(r.exp) && ttTime(r.exp) <= now) {
      sh.getRange(r.row, TC.st + 1).setValue('到期'); r.st = '到期'; changed = true; ttLog(name, r.id, r.id, '到期收回', '系統');
      e = e || ttEq(name); if (e && e.id === r.id) { ttEqSet(name, '', e.show); e.id = ''; }
    }
  });
  if (changed) { ttOwnCache(name, null); ttRankSync(name); }
  return changed;
}
/** 自動解鎖：存檔上傳、試煉塔通關、打開稱號殿堂時判斷（data：存檔；可省略只看身分與試煉塔） */
function ttAuto(name, role, data) {
  var defs = ttDefs(), u = String(name), D = { name: u, role: role === 'super' ? 'super' : role === 'teacher' ? 'teacher' : 'player', tower: 0 };
  if (data) { var g = function (k) { return parse(data['zodiac_' + k + '_' + u]); }; D.words = g('cg_words') || {}; D.prog = g('cg_prog') || {}; D.cards = g('cg_cards') || []; D.ch = data['zodiac_character_' + u] || ''; D.pron = g('pron') || {}; }
  try { D.tower = twState(u).best; } catch (e) { }
  var want = Object.keys(defs).filter(function (id) { var x = defs[id]; if (x.on === false || !ttAutoCond(x.cond)) return false; if (!data && !/^(role|tower|rdn|rd3|rdd|ral|rps|rrv|rev|xwl|xws|xwc|xwq|wbj|wbk|wbl|wbd|wbt|wbc)$/.test(x.cond[0])) return false; return ttMeasure(x.cond, D) >= ttNeed(x.cond); });
  if (!want.length) return [];
  var known = ttOwnCache(u); if (known && want.every(function (id) { return known.indexOf(id) >= 0; })) return [];
  var mine = ttRowsOf(u), got = [];
  want.forEach(function (id) { if (!mine.some(function (r) { return r.id === id && (r.st === '有效' || r.st === '預約'); }) && ttGive(u, id, '自動解鎖', { defs: defs, rows: mine })) got.push(id); });
  ttOwnCache(u, ttRowsOf(u).filter(function (r) { return r.st === '有效' || r.st === '預約'; }).map(function (r) { return r.id; }));
  return got;
}
/* 排行榜正式結算：週榜前三名、月榜各榜第一名；第 5 次月榜冠軍得到「榮耀傳奇」 */
function ttRankId(per, cat, r) {
  if (per === 'week' && r >= 1 && r <= 3) return TT_RANK['w' + r];
  if (per === 'month' && r === 1) return TT_RANK['m_' + cat] || '';
  return '';
}
function ttRankGrant(name, per, id, by) {
  var defs = ttDefs(); if (!defs[id] || defs[id].on === false) return;
  ttGive(name, id, per === 'month' ? '月榜冠軍' : '週榜結算', { defs: defs, by: by && by.name });
  if (per === 'month') {
    var n = rows('tlog').filter(function (r) { return String(r[1]) === String(name) && String(r[5]) === '月榜冠軍' && /^(取得|延長期限)$/.test(String(r[4])); }).length;
    if (n >= 5) ttGive(name, 'r_m5', '月榜冠軍 5 次', { defs: defs });
  }
}
function ttSweepAll() { // 排程（每 10 分鐘）：到期的稱號收回，佩戴中的取消（玩家離線也會從排行榜消失）
  var v = sheet('pt').getDataRange().getValues(), now = Date.now(), names = {};
  for (var i = 1; i < v.length; i++) { var st = String(v[i][TC.st]); if ((st === '有效' && v[i][TC.exp] && ttTime(v[i][TC.exp]) <= now) || (st === '預約' && ttTime(v[i][TC.at]) <= now)) names[String(v[i][0])] = 1; }
  Object.keys(names).forEach(function (n) { ttSweep(n); });
}
function ttInfo(u) { // 玩家打開稱號殿堂／登入時的資料
  var defs = ttDefs(), mine = ttRowsOf(u.name);
  if (ttSweep(u.name, mine)) mine = ttRowsOf(u.name);
  var c = txCache(), k = 'tta_' + u.name, data = null;
  if (!(c && c.get(k))) { try { data = loadSave(u.name).data; } catch (e) { } if (c) try { c.put(k, '1', 1800); } catch (e) { } } // 存檔判斷每 30 分鐘一次（平常由存檔上傳時判斷）
  if (ttAuto(u.name, u.role, data).length) mine = ttRowsOf(u.name);
  ttFlag(u.name, false);
  var own = mine.filter(function (r) { return r.st === '有效'; }), e = ttEq(u.name), cu = ttCustom();
  var legacy = ''; try { var ro = rankFind(u.name); if (ro && ro.title && !ttIsCatalog(ro.title, defs)) legacy = ro.title; } catch (e3) { }
  return { success: true, custom: cu, own: own.map(function (r) { return { id: r.id, at: iso(r.at instanceof Date ? r.at : new Date(r.at)), exp: r.exp ? iso(r.exp instanceof Date ? r.exp : new Date(r.exp)) : '', src: r.src }; }),
    unseen: own.filter(function (r) { return !r.seen; }).map(function (r) { return r.id; }), eq: e && own.some(function (r) { return r.id === e.id; }) ? e.id : '', show: e ? e.show : true, legacy: legacy, fr: frOf(u.name) };
}

/* 星座試煉塔：獎勵 [金幣, 星鑽, 星願券, 星辰碎片]，與遊戲裡的預設值相同；GM 可在「星座試煉塔管理」覆寫 */
var TW_RW = { normal: [1000, 10, 0, 1], elite: [3000, 30, 1, 3], boss: [10000, 100, 3, 10], f50: [50000, 500, 10, 50], f100: [100000, 1000, 20, 100] };
var TW_REP = { normal: [200, 0, 0, 0], elite: [500, 0, 0, 0], boss: [1500, 0, 0, 0], f50: [3000, 0, 0, 0], f100: [5000, 0, 0, 0] };
var TW_TITLE = { 10: '星光挑戰者', 30: '元素征服者', 50: '星塔守護者', 70: '星辰支配者', 90: '神域征服者', 100: '星辰試煉之王' };
var TW_SKILLS = ['燃燒', '回血', '冰凍', '火盾', '鎖定', '狂暴', '連擊盾', '召喚', '英文封印', '魔法封印', '第二形態', '高防禦', '反傷', '復活', '死限', '縮時', '中毒', '暗盤', '屬性盾', '回復盾', '噬能', '第三形態'];
function twRwKey(n) { return n === 50 ? 'f50' : n === 100 ? 'f100' : n % 10 === 0 ? 'boss' : n % 5 === 0 ? 'elite' : 'normal'; }
function twArr(a) { return Array.isArray(a) && a.length === 4 && a.every(function (x) { return +x >= 0 && +x <= 10000000; }) ? a.map(function (x) { return Math.round(+x); }) : null; }
function twFloorCfg(n) {
  var t = cfgPub().tower || {}, o = (t.floors || {})[n] || {}, k = twRwKey(n);
  return { off: o.off === true, rw: twArr(o.rw) || twArr((t.rw || {})[k]) || TW_RW[k], rep: twArr(o.rep) || twArr((t.rep || {})[k]) || TW_REP[k],
    title: o.title ? cleanTxt(o.title, 12) : TW_TITLE[n] || '', card: +o.card > 0 ? Math.round(+o.card) : 0 };
}
function twState(name) { // 依時間順序重算：首通／舊紀錄只會往上；GM設定直接指定。首通過的樓層永遠算已領
  var best = 0, got = {}, n = 0;
  rows('tw').forEach(function (r) {
    if (String(r[0]) !== String(name)) return; n++;
    var fl = Math.max(0, Math.min(100, +r[1] || 0)), src = String(r[3]);
    if (src === 'GM設定') best = fl; else best = Math.max(best, fl);
    if (src === '首通') got[fl] = 1;
  });
  return { best: best, got: got, rows: n };
}
function twTitlesOf(best) { var t = cfgPub().tower || {}, out = []; for (var n = 10; n <= best; n++) { var o = (t.floors || {})[n] || {}, v = o.title ? cleanTxt(o.title, 12) : TW_TITLE[n]; if (v) out.push(v); } return out; }
function cleanTower(t) {
  t = t || {}; var out = {}, fl = {};
  ['rw', 'rep'].forEach(function (k) { var o = {}; ['normal', 'elite', 'boss', 'f50', 'f100'].forEach(function (r) { var v = twArr((t[k] || {})[r]); if (v) o[r] = v; }); if (Object.keys(o).length) out[k] = o; });
  Object.keys(t.floors || {}).forEach(function (n) {
    if (!/^\d{1,3}$/.test(n) || +n < 1 || +n > 100) return; var o = t.floors[n] || {}, d = {};
    if (o.off === true) d.off = true;
    ['hp', 'atk'].forEach(function (f) { if (+o[f] >= 10 && +o[f] <= 1000) d[f] = Math.round(+o[f]); });
    if (+o.def > 0 && +o.def <= 80) d.def = Math.round(+o.def);
    ['min', 'rec'].forEach(function (f) { if (+o[f] >= 1 && +o[f] <= 99999999) d[f] = Math.round(+o[f]); });
    if (+o.waves >= 1 && +o.waves <= 12) d.waves = Math.round(+o.waves);
    if (Array.isArray(o.skills)) d.skills = o.skills.filter(function (k) { return TW_SKILLS.indexOf(k) >= 0; }).slice(0, 8);
    ['rw', 'rep'].forEach(function (f) { var v = twArr(o[f]); if (v) d[f] = v; });
    if (o.title) d.title = cleanTxt(o.title, 12);
    if (+o.card > 0 && +o.card < 100000) d.card = Math.round(+o.card);
    if (Object.keys(d).length) fl[n] = d;
  });
  if (Object.keys(fl).length) out.floors = fl;
  return out;
}
/* ================= 星辰素材關卡（屬性素材採集＋元素族試煉） =================
   通關後遊戲送 matClear：雲端確認關卡今天有開放（台灣時間）、今天的挑戰次數、是否首通，掉落數量由雲端決定；
   素材由遊戲依回傳結果放進背包（和召喚一樣），首通的金幣、星鑽直接加進雲端錢包。設定和 cardgame.js 的 MS_DIFF 等相同，GM 可在「星辰素材關卡管理」覆寫（cfgPub().matst） */
var MS_DIFF = [['初級', 3000, 3, 1, 2, 100, 100, [500, 5]], ['中級', 8000, 5, 2, 4, 100, 100, [1000, 10]], ['高級', 18000, 5, 4, 6, 100, 100, [2000, 20]], ['超級', 30000, 7, 6, 10, 100, 100, [4000, 30]], ['地獄級', 50000, 10, 10, 15, 100, 100, [8000, 50]]];
var MS_HEART = [.05, .12, .25, .45, .8], MS_LIM = 10, MS_TDAYS = [1, 2, 3, 4, 5], MS_WK = [6, 0], MS_EL = ['fire', 'water', 'wood', 'light', 'dark'];
var MS_TNAME = { fire: '烈焰試煉', water: '潮汐試煉', wood: '森林試煉', light: '聖光試煉', dark: '幻影試煉' }, MS_MNAME = { fire: '火焰之羽', water: '海靈晶', wood: '碧靈花', light: '星晶石', dark: '月影之珠' };
function msNumG(v, lo, hi) { v = +v; return v === v && v >= lo && v <= hi ? v : null; }
function msCfg() { var c = cfgPub() || {}; return c.matst && typeof c.matst === 'object' ? c.matst : {}; }
function msDiffG(i, C) {
  var b = MS_DIFF[i], o = (C.diff || [])[i] || {}, lo = msNumG(o.lo, 0, 999), hi = msNumG(o.hi, 0, 999);
  if (lo === null || hi === null || lo > hi) { lo = b[3]; hi = b[4]; }
  var f = Array.isArray(o.first) && o.first.length === 2 && o.first.every(function (x) { return msNumG(x, 0, 1e7) !== null; }) ? o.first.map(Math.round) : b[7];
  return { name: b[0], lo: lo, hi: hi, first: f, heart: msNumG(o.heart, 0, 1) !== null ? +o.heart : MS_HEART[i] };
}
function msStageG(k, C) {
  var m = /^([mt])_(fire|water|wood|light|dark)$/.exec(String(k || '')); if (!m) return null;
  var trial = m[1] === 't', el = m[2], o = (C.st || {})[k] || {};
  return { k: k, el: el, trial: trial, off: !!o.off, name: cleanTxt(o.name, 20) || (trial ? MS_TNAME[el] : MS_MNAME[el]),
    day: trial ? (msNumG(o.day, 0, 6) !== null ? +o.day : MS_TDAYS[MS_EL.indexOf(el)]) : -1, drop: trial ? 'es_' + el : 'mat_' + el };
}
function msToday() { var d = new Date(); return { day: Utilities.formatDate(d, 'Asia/Taipei', 'yyyy-MM-dd'), dow: +Utilities.formatDate(d, 'Asia/Taipei', 'u') % 7 }; }
function msOpenG(s, dow, C) { var wk = Array.isArray(C.wk) ? C.wk : MS_WK; return !s.off && (!s.trial || s.day === dow || wk.indexOf(dow) >= 0); }
function msDblG(C, day) { var d = C.dbl, x = d && d.from <= day && day <= d.to ? (+d.x === 3 ? 3 : 2) : 1, ev = typeof evMatX === 'function' ? evMatX() : 1; return Math.max(x, ev); } // GM 雙倍設定＋活動中心「素材加倍」活動（取較大的）
function msUsed(name, day) { var o = {}; rows('tx').forEach(function (r) { if (String(r[1]) === name && String(r[2]) === 'matst' && dstr(r[7]) === day) { var k = String(r[3]).split(' ')[0]; o[k] = (o[k] || 0) + 1; } }); return o; }
function msFirsts(name) { return rows('ms').filter(function (r) { return String(r[0]) === name; }).map(function (r) { return String(r[1]) + '|' + (+r[2] || 0); }); }
function cleanMatst(m) {
  m = m || {}; var o = {}, st = {}, day = /^\d{4}-\d{2}-\d{2}$/;
  if (msNumG(m.lim, 1, 99) !== null) o.lim = Math.round(+m.lim);
  if (Array.isArray(m.wk)) o.wk = m.wk.map(Number).filter(function (d, i, L) { return d >= 0 && d <= 6 && d === Math.round(d) && L.indexOf(d) === i; });
  if (m.dbl && day.test(m.dbl.from) && day.test(m.dbl.to) && m.dbl.from <= m.dbl.to) o.dbl = { from: m.dbl.from, to: m.dbl.to, x: +m.dbl.x === 3 ? 3 : 2 };
  if (Array.isArray(m.diff)) {
    var D = [], any = false;
    for (var i = 0; i < 5; i++) {
      var x = m.diff[i] || {}, d = {};
      [['pw', 1, 99999999], ['fl', 1, 12], ['hp', 10, 1000], ['atk', 10, 1000]].forEach(function (f) { var v = msNumG(x[f[0]], f[1], f[2]); if (v !== null) d[f[0]] = Math.round(v); });
      var lo = msNumG(x.lo, 0, 999), hi = msNumG(x.hi, 0, 999); if (lo !== null && hi !== null && lo <= hi) { d.lo = Math.round(lo); d.hi = Math.round(hi); }
      if (Array.isArray(x.first) && x.first.length === 2 && x.first.every(function (v) { return msNumG(v, 0, 1e7) !== null; })) d.first = x.first.map(function (v) { return Math.round(+v); });
      var h = msNumG(x.heart, 0, 1); if (h !== null) d.heart = Math.round(h * 100) / 100;
      var cr = function (v) { return Array.isArray(v) && v.length === 2 && v.every(function (q) { return msNumG(q, 1, 9) !== null; }) && +v[0] <= +v[1] ? v.map(function (q) { return Math.round(+q); }) : null; }; // 怪物攻擊 CD 範圍
      if (cr(x.mcd)) d.mcd = cr(x.mcd); if (cr(x.ecd)) d.ecd = cr(x.ecd);
      if (x.boss && typeof x.boss === 'object') { var bo = {}; [['hp', 1, 1e8], ['atk', 1, 1e7], ['cd1', 1, 9], ['cd', 1, 9], ['sh', 0, 12], ['rh', 0, 90], ['rcd', 1, 9], ['scd', 0, 9]].forEach(function (q) { var v = msNumG(x.boss[q[0]], q[1], q[2]); if (v !== null) bo[q[0]] = Math.round(v); }); if (Object.keys(bo).length) d.boss = bo; }
      if (Object.keys(d).length) any = true; D.push(d);
    }
    if (any) o.diff = D;
  }
  Object.keys(m.st || {}).forEach(function (k) {
    if (!/^[mt]_(fire|water|wood|light|dark)$/.test(k)) return; var x = m.st[k] || {}, d = {};
    if (cleanTxt(x.name, 20).trim()) d.name = cleanTxt(x.name, 20).trim();
    if (cleanPath(x.img)) d.img = cleanPath(x.img);
    if (x.off === true) d.off = true;
    if (k.charAt(0) === 't' && msNumG(x.day, 0, 6) !== null) d.day = Math.round(+x.day);
    if (Array.isArray(x.skills)) d.skills = x.skills.filter(function (sk) { return TW_SKILLS.indexOf(sk) >= 0; }).slice(0, 8);
    if (Object.keys(d).length) st[k] = d;
  });
  if (Object.keys(st).length) o.st = st;
  return o;
}
