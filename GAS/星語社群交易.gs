/**
 * 星語魔法學院・社群與交易（Google Apps Script）
 * 通訊錄（好友、密語）、星辰交易所、GM 降臨與世界廣播、在線名單（2027/01/01 從「星語魔法學院雲端.gs」搬出來，規則和金額沒有改）
 * ---------------------------------------------------------------
 * 安裝：在同一個 Apps Script 專案新增指令碼檔案「星語社群交易」，貼上這個檔案的全部內容，不用執行任何函式。
 * 一定要先貼這個檔案，再更新「星語魔法學院雲端」，最後才部署新版本。
 * 星語 ID、背包核對、信件、Firebase 登入在「星語魔法學院雲端.gs」（登入和存檔也會用到）。
 */
var SOCIAL_VER = 1; // 網址加 ?ver=1 會顯示 social

/* ================= 動作：由「星語魔法學院雲端.gs」的 ACTIONS 轉過來 ================= */
var SOCIAL_ACT = {
  /* ----- 星語通訊錄 ----- */
  socBadge: function (b) { var u = auth(b); if (PERMS[u.role]) return { success: true, soc: null }; socSeen(u.name); return { success: true, soc: socBadge(u.name) }; },
  socAuth: function (b) { // Firebase 登入憑證：通訊錄即時層用（uid 是星語 ID，不是暱稱）
    var u = socMe(b), ctx = socUsers(), p = ctx.U[u.name];
    if (!socReady()) throw new Error('通訊錄即時層還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA');
    var c = txCache();
    if (c && !c.get('soc_m_ok')) { try { socMbSync(ctx); c.put('soc_m_ok', '1', 21600); } catch (e) { } } // 第一次連線順便把好友關係同步到即時層
    return { success: true, token: socToken(p.sid), uid: p.sid, now: Date.now(), feat: { mail: fbFeat('mail') } };
  },
  socInfo: function (b) { // 打開通訊錄：好友、邀請、封鎖、設定
    var u = socMe(b), ctx = socUsers(), F = socFriendRows(), B = socBlocks(), cfg = socCfg(), me = ctx.U[u.name];
    var fr = [], inq = [], outq = [], bl = [];
    F.forEach(function (f) {
      if (f.st === '好友' && (f.a === u.name || f.b === u.name)) fr.push(f.a === u.name ? f.b : f.a);
      else if (f.st === '邀請中' && f.b === u.name) inq.push(f.a);
      else if (f.st === '邀請中' && f.a === u.name) outq.push(f.b);
    });
    B.forEach(function (x) { if (x.a === u.name) bl.push(x.b); });
    var badge = socBadge(u.name), c = txCache(), used = c ? +c.get('cnt_' + u.name + '_' + ymd(new Date())) || 0 : 0;
    var friends = socProfiles(fr, ctx); var last = {}; dmRows().forEach(function (m) { var o = m.from === u.name ? m.to : m.to === u.name ? m.from : ''; if (o) last[o] = { x: m.text.slice(0, 40), at: dmTime(m.at), me: m.from === u.name }; });
    friends.forEach(function (p) { p.unread = badge.by[p.sid] || 0; p.last = last[ctx.S[p.sid]] || null; });
    return { success: true, me: { sid: me.sid, name: socProfiles([u.name], ctx)[0].name, cls: socClass(u.name) }, friends: friends, inReq: socProfiles(inq, ctx), outReq: socProfiles(outq, ctx), blocks: socProfiles(bl, ctx),
      cfg: { free: !!cfg.free, scope: cfg.scope, cap: +cfg.cap || 0, used: used, quiet: socQuietNow(cfg), quietText: cfg.quiet || '', muted: !!socMutes()[u.name] },
      phrases: SOC_PHRASES, emoji: SOC_EMOJI, stk: stOf(u.name), badge: badge };
  },
  socSearch: function (b) { // 找玩家：星語 ID 或角色名稱；沒輸入就列出同班同學
    var u = socMe(b), ctx = socUsers(), cfg = socCfg(), q = String(b.q || '').trim().toLowerCase(), myCls = socClass(u.name), rk = {}, F = socFriendRows(), B = socBlocks();
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var cand = Object.keys(ctx.U).filter(function (n) {
      if (n === u.name || socBlocked(B, u.name, n)) return false;
      var cls = rk[n] ? rk[n].cls : '';
      if (cfg.scope === 'class' && (!myCls || cls !== myCls)) return false;
      if (!q) return !!myCls && cls === myCls;
      var nm = String(((rk[n] && rk[n].d.ch) || {}).name || ctx.U[n].cn || '').toLowerCase();
      return ctx.U[n].sid === q || (q.length >= 1 && nm.indexOf(q) >= 0);
    }).slice(0, 30);
    var list = socProfiles(cand, ctx); list.forEach(function (p) { var f = socRel(F, u.name, ctx.S[p.sid]); p.rel = !f ? '' : f.st === '好友' ? 'friend' : f.a === u.name ? 'out' : 'in'; });
    return { success: true, list: list, cls: myCls, scope: cfg.scope };
  },
  friendAdd: function (b) {
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), F = socFriendRows(), cfg = socCfg();
      if (t === u.name) throw new Error('不能加自己為好友');
      if (socBlocked(socBlocks(), u.name, t)) throw new Error('沒辦法加這位玩家為好友');
      if (cfg.scope === 'class') { var c1 = socClass(u.name), c2 = socClass(t); if (!c1 || c1 !== c2) throw new Error('目前只能加同班同學為好友'); }
      var f = socRel(F, u.name, t);
      if (f && f.st === '好友') throw new Error('你們已經是好友了');
      if (f && f.a === u.name) throw new Error('已經送出邀請，等對方回覆');
      var mine = F.filter(function (x) { return x.st === '好友' && (x.a === u.name || x.b === u.name); }).length;
      if (mine >= SOC_MAX_FRIENDS) throw new Error('好友最多 ' + SOC_MAX_FRIENDS + ' 位');
      var myName = socProfiles([u.name], ctx)[0].name;
      if (f) { sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); socDrop([u.name, t]); socMb(ctx, u.name, t, true); socSig(ctx, t, { t: 'acc', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'acc'); return { success: true, friend: true }; } // 對方也邀請過我：直接成為好友
      if (F.filter(function (x) { return x.st === '邀請中' && x.a === u.name; }).length >= SOC_MAX_OUT) throw new Error('等待回覆的邀請太多了，請等對方回覆後再邀請');
      sheet('friend').appendRow([u.name, t, '邀請中', new Date()]); socDrop(t); socSig(ctx, t, { t: 'req', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'req');
      return { success: true, sent: true };
    });
  },
  friendAnswer: function (b) {
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t);
      if (!f || f.st !== '邀請中' || f.b !== u.name) throw new Error('這個邀請已經不存在了');
      var myName = socProfiles([u.name], ctx)[0].name;
      if (b.ok) { sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); socMb(ctx, u.name, t, true); socSig(ctx, t, { t: 'acc', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'acc'); }
      else { sheet('friend').deleteRow(f.row); socSig(ctx, t, { t: 'rej', s: ctx.U[u.name].sid }); }
      socDrop([u.name, t]); return { success: true };
    });
  },
  friendRemove: function (b) { // 刪除好友，或取消自己送出的邀請
    var u = socMe(b);
    return withLock(function () { var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t); if (f) sheet('friend').deleteRow(f.row); socDrop([u.name, t]); socMb(ctx, u.name, t, false); socSig(ctx, t, { t: 'cut', s: ctx.U[u.name].sid }); return { success: true }; });
  },
  socBlock: function (b) { // 封鎖：對方不能再傳訊息、不能再邀請；也會刪除好友
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), sh = sheet('block'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name && String(v[i][1]) === t) sh.deleteRow(i + 1);
      if (b.on) { sh.appendRow([u.name, t, new Date()]); var f = socRel(socFriendRows(), u.name, t); if (f) { sheet('friend').deleteRow(f.row); socMb(ctx, u.name, t, false); socSig(ctx, t, { t: 'cut', s: ctx.U[u.name].sid }); } }
      socDrop([u.name, t]); return { success: true };
    });
  },
  dmSend: function (b) { // 即時層模式：前端已把訊息送到 Firebase（b.id＝RTDB 推送鍵），這裡驗證＋存檔；不通過就把即時層那則改成「未通過審核」
    var u = socMe(b), cfg = socCfg(), kind = ['text', 'phrase', 'emoji'].indexOf(b.kind) >= 0 ? b.kind : 'text', text = String(b.text || '').replace(/[<>]/g, '').trim(), id = /^[\w-]{6,40}$/.test(String(b.id || '')) ? String(b.id) : uid();
    var tc = txCache(), dup = b.id && tc && parse(tc.get('dmid_' + id) || ''); if (dup && dup.u === u.name) return { success: true, dup: true, msg: dup.m, used: dup.n }; // 回應遺失後重送：同一則只存一次
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.to), res;
      try {
        if (socMutes()[u.name]) throw new Error('老師暫停了你的密語功能');
        if (socQuietNow(cfg)) throw new Error('現在是上課時間，下課後再聊天吧！');
        if (!text) throw new Error('請輸入訊息');
        if (kind === 'phrase' && !SOC_PHRASES.some(function (p) { return p[0] === text; })) throw new Error('沒有這個短句');
        if (kind === 'emoji' && SOC_EMOJI.indexOf(text) < 0 && !stOk(u.name, text)) throw new Error(/^【貼圖】/.test(text) ? '你還沒有這張貼圖' : '沒有這個表情');
        if (kind === 'text') {
          if (!cfg.free) throw new Error('老師目前只開放英文短句和表情');
          if (text.length > DM_MAX_LEN) throw new Error('訊息太長了（最多 ' + DM_MAX_LEN + ' 個字）');
          var bad = socFilter(text, cfg); if (bad) throw new Error(bad);
        }
        var c = txCache(), ck = 'cnt_' + u.name + '_' + ymd(new Date()), last = c ? +c.get('last_' + u.name) || 0 : 0;
        if (Date.now() - last < 1000) throw new Error('傳太快了，休息一下再傳');
        var f = socRel(socFriendRows(), u.name, t);
        if (!f || f.st !== '好友') throw new Error('要先成為好友才能傳密語');
        if (socBlocked(socBlocks(), u.name, t)) throw new Error('沒辦法傳訊息給這位玩家');
        var used = c ? c.get(ck) : null;
        if (used === null) { var td = ymd(new Date()); used = dmRows().filter(function (m) { return m.from === u.name && m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td; }).length; }
        used = +used || 0;
        if (+cfg.cap > 0 && used >= +cfg.cap) throw new Error('今天的訊息已經傳到上限（' + cfg.cap + ' 則），明天再聊吧！');
        var at = new Date();
        sheet('dm').appendRow([id, at, u.name, t, kind, safe(text), false]);
        if (c) try { c.put(ck, String(used + 1), 90000); c.put('last_' + u.name, String(Date.now()), 60); } catch (e) { }
        socDrop(t);
        res = { success: true, msg: { id: id, me: true, kind: kind, text: text, at: at.getTime() }, used: used + 1 };
        if (c) try { c.put('dmid_' + id, JSON.stringify({ u: u.name, m: res.msg, n: res.used }), 900); } catch (e) { }
      } catch (e) { socVeto(ctx, u.name, t, id); throw e; }
      socEnsure(ctx, u.name, t, { id: id, k: kind, x: text, at: Date.now() }); // 對方分頁沒連上即時層時補一份
      if (typeof ntPush === 'function') ntDm(ctx, u.name, t, res.msg);
      return res;
    });
  },
  dmPoll: function (b) { // 讀和一位好友的對話（since：只要這個時間以後的）；順便把對方傳來的標成已讀
    var u = socMe(b), ctx = socUsers(), t = socTarget(ctx, b.with), since = +b.since || 0, sh = sheet('dm'), unread = [], seen = Array.isArray(b.read) ? b.read.slice(0, 200).map(String) : null; // seen：畫面上真的顯示過的訊息；舊版網頁沒有這個欄位，照原本的方式全部標成已讀
    var L = dmRows().filter(function (m) { return (m.from === u.name && m.to === t) || (m.from === t && m.to === u.name); });
    L.forEach(function (m) { if (m.to === u.name && !m.read && (!seen || seen.indexOf(m.id) >= 0)) unread.push(m.row); });
    unread.forEach(function (r) { sh.getRange(r, 7).setValue(true); });
    if (unread.length) socDrop(u.name);
    var out = L.filter(function (m) { return dmTime(m.at) > since; }).slice(-80).map(function (m) { return { id: m.id, me: m.from === u.name, kind: m.kind, text: m.text, at: dmTime(m.at) }; });
    return { success: true, msgs: out, online: !!socOnline([t])[t], friend: (socRel(socFriendRows(), u.name, t) || {}).st === '好友' };
  },
  dmReport: function (b) { // 檢舉：老師只會看到這則訊息和前後 5 句
    var u = socMe(b), reason = cleanTxt(b.reason, 100).trim() || '不適當的訊息';
    return withLock(function () {
      var L = dmRows(), m = L.filter(function (x) { return x.id === String(b.id); })[0], near, from = '';
      if (m) {
        if (m.to !== u.name) throw new Error('只能檢舉別人傳給你的訊息');
        var conv = L.filter(function (x) { return (x.from === m.from && x.to === m.to) || (x.from === m.to && x.to === m.from); }), i = conv.indexOf(m);
        near = conv.slice(Math.max(0, i - 5), i + 6).map(function (x) { return { id: x.id, from: x.from, text: x.text, at: iso(x.at), hit: x.id === m.id }; });
        from = m.from;
      } else { // 即時層模式：訊息可能還在 Firebase、還沒寫進試算表
        var ctx = socUsers(), t = socTarget(ctx, b.peer), pair = socPairKey(ctx, u.name, t), all = pair ? socFb('get', 'dm/' + pair) || {} : {}, ks = Object.keys(all).sort(function (x, y) { return (+all[x].at || 0) - (+all[y].at || 0); }), hit = String(b.id);
        if (!all[hit] || all[hit].f !== ctx.U[t].sid) throw new Error('只能檢舉別人傳給你的訊息');
        near = ks.slice(Math.max(0, ks.indexOf(hit) - 5), ks.indexOf(hit) + 6).map(function (k) { return { id: k, from: ctx.S[all[k].f] || all[k].f, text: all[k].x, at: new Date(+all[k].at || 0).toISOString(), hit: k === hit }; });
        from = t; m = { id: hit };
      }
      if (rows('report').some(function (r) { return String(r[4]) === m.id; })) return { success: true, dup: true };
      sheet('report').appendRow([uid(), new Date(), u.name, from, m.id, safe(reason), '待處理', '', '', JSON.stringify(near)]);
      return { success: true };
    });
  },
  adminSocial: function (b) { // 老師的社交管理：設定、檢舉、禁言名單、好友關係（看不到一般密語）
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, mutes = socMutes(), td = ymd(new Date()), F = socFriendRows().filter(function (f) { return ok(f.a) || ok(f.b); });
    var reps = rows('report').filter(function (r) { return ok(String(r[2])) || ok(String(r[3])); }).map(function (r) { return { id: String(r[0]), at: iso(r[1]), by: String(r[2]), byName: nm(String(r[2])), who: String(r[3]), whoName: nm(String(r[3])), msg: String(r[4]), reason: String(r[5]), st: String(r[6]), doneBy: String(r[7] || ''), doneAt: iso(r[8]), near: parse(String(r[9] || '')) || [] }; }).reverse();
    var today = 0; dmRows().forEach(function (m) { if (m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td && (ok(m.from) || ok(m.to))) today++; });
    return { success: true, cfg: socCfg(), reports: reps, scoped: !!S,
      mutes: Object.keys(mutes).filter(ok).map(function (n) { return { name: n, charName: nm(n), by: mutes[n].by, at: mutes[n].at, reason: mutes[n].reason }; }),
      pairs: F.map(function (f) { return { a: f.a, an: nm(f.a), b: f.b, bn: nm(f.b), st: f.st, at: iso(f.at) }; }),
      players: Object.keys(ctx.U).filter(ok).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }),
      stats: { pairs: F.filter(function (f) { return f.st === '好友'; }).length, pending: F.filter(function (f) { return f.st !== '好友'; }).length, today: today, open: reps.filter(function (r) { return r.st === '待處理'; }).length } };
  },
  adminSocialSet: function (b) {
    var g = gm(b, 'players'); superOnly(g, '社交設定');
    var old = socCfg(), c = b.cfg || {}, nw = {
      free: !!c.free, scope: c.scope === 'class' ? 'class' : 'all', cap: Math.max(0, Math.min(1000, Math.round(+c.cap || 0))),
      quiet: cleanTxt(c.quiet, 200).trim(), words: cleanTxt(c.words, 1000).trim(), act: c.act !== false };
    if (nw.quiet && nw.quiet.split(/[,，、\s]+/).some(function (r) { return !/^\d{1,2}:\d\d[-~－～]\d{1,2}:\d\d$/.test(r); })) throw new Error('禁止聊天時段的格式要像 08:00-12:00, 13:00-16:00');
    PropertiesService.getScriptProperties().setProperty('SOC_CFG', JSON.stringify(nw));
    socCfgFb(nw);
    gmLog(g, '修改社交設定', '星語通訊錄', b.reason, old, nw);
    return { success: true, cfg: nw };
  },
  adminSocialMute: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var m = socMutes(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('SOC_MUTE', JSON.stringify(m));
      try { var ctx = socUsers(); if (ctx.U[u.name]) { var sid = ctx.U[u.name].sid; socDefer(function () { socFb('put', 'ban/' + sid, b.on ? true : null); }); socSig(ctx, u.name, { t: 'mute' }); } } catch (e) { }
      gmLog(g, b.on ? '暫停玩家密語' : '恢復玩家密語', u.name, b.reason, '', '');
      return { success: true };
    });
  },
  adminReportDo: function (b) { // 處理檢舉：done 已處理、hide 移除這則訊息、reopen 重新打開
    var g = gm(b, 'players');
    return withLock(function () {
      var sh = sheet('report'), v = sh.getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) row = i + 1;
      if (!row) throw new Error('找不到這筆檢舉');
      var r = v[row - 1], S = scopeCtx(g); if (S && !S.has(r[2]) && !S.has(r[3])) throw new Error('這筆檢舉和你負責的班級無關');
      if (b.act === 'hide') {
        var L = dmRows(), m = L.filter(function (x) { return x.id === String(r[4]); })[0];
        if (m) {
          sheet('dm').getRange(m.row, 5, 1, 2).setValues([['hidden', '（這則訊息已被老師移除）']]);
          try { var ctx = socUsers(), pair = socPairKey(ctx, m.from, m.to); if (pair) socDefer(function () { socFb('patch', 'dm/' + pair + '/' + m.id, { k: 'hidden', x: '（這則訊息已被老師移除）' }); }); } catch (e) { }
        }
        var near = parse(String(r[9] || '')) || []; near.forEach(function (x) { if (x.hit) x.hidden = true; }); sh.getRange(row, 10).setValue(JSON.stringify(near));
      }
      sh.getRange(row, 7, 1, 3).setValues([[b.act === 'reopen' ? '待處理' : '已處理', b.act === 'reopen' ? '' : g.name, b.act === 'reopen' ? '' : new Date()]]);
      gmLog(g, b.act === 'hide' ? '移除被檢舉的訊息' : b.act === 'reopen' ? '重新處理檢舉' : '處理檢舉', String(r[3]), b.reason || '', { 檢舉人: r[2], 原因: r[5] }, '');
      return { success: true };
    });
  },
  adminFriendCut: function (b) { // 解除好友關係或取消邀請
    var g = gm(b, 'players');
    return withLock(function () {
      var f = socRel(socFriendRows(), String(b.a), String(b.b)); if (!f) throw new Error('找不到這段好友關係');
      var S = scopeCtx(g); if (S && !S.has(f.a) && !S.has(f.b)) throw new Error('這段好友關係和你負責的班級無關');
      sheet('friend').deleteRow(f.row); socDrop([f.a, f.b]);
      try { var ctx = socUsers(); socMb(ctx, f.a, f.b, false); socSig(ctx, f.a, { t: 'cut', s: ctx.U[f.b] ? ctx.U[f.b].sid : '' }); socSig(ctx, f.b, { t: 'cut', s: ctx.U[f.a] ? ctx.U[f.a].sid : '' }); } catch (e) { }
      gmLog(g, f.st === '好友' ? '解除好友關係' : '取消好友邀請', f.a + ' ↔ ' + f.b, b.reason, '', '');
      return { success: true };
    });
  },
  adminSocSync: function (b) { // 通訊錄即時層：把好友關係、禁言名單、社交設定、信箱整個重建到 Firebase（部署後跑一次或要修復時用）
    var g = gm(b, 'players'); superOnly(g, '通訊錄即時層');
    if (!socReady()) throw new Error('通訊錄即時層還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA');
    var n = socMbSync(socUsers()), mn = mailFbRebuild(), fn = 0;
    if (typeof ntPush === 'function') ntFrSync(socUsers());
    try { fn = fsSaveRebuild(); } catch (e) { }
    gmLog(g, '通訊錄即時層同步', '', '好友 ' + n + ' 對、信箱 ' + mn + ' 人、存檔 ' + fn + ' 份', '', '');
    return { success: true, pairs: n, mails: mn, saves: fn };
  },
  /* ----- 星辰交易所（玩家之間用金幣買賣道具） ----- */
  mktInfo: function (b) { // 打開交易所：市場上的商品、求購、好友交易、我的攤位、交易信箱、紀錄、規則
    var u = mktMe(b), cfg = mktCfg(), ctx = socUsers(), rk = {}, B = socBlocks(), scope = socCfg().scope, bans = mktBans();
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var myCls = rk[u.name] ? rk[u.name].cls : '', list = [], mine = [], offers = [], wants = [], myWants = [], T = mtxRows(), avg = {}, cnt = {};
    var see = function (who, key) { return ctx.U[who] && !bans[who] && !socBlocked(B, u.name, who) && mktRule(cfg, key).ok && (scope !== 'class' || (myCls && (rk[who] || {}).cls === myCls)); };
    mktRows().forEach(function (x) {
      if (x.st !== '販售中') return;
      if (x.seller === u.name) return mine.push(mktPub(x, ctx, rk, true));
      if (x.to && x.to !== u.name) return; // 指定給別人的好友交易
      if (!see(x.seller, x.key)) return;
      (x.to ? offers : list).push(mktPub(x, ctx, rk, false));
    });
    wantRows().forEach(function (x) {
      if (x.st !== '求購中') return;
      if (x.buyer === u.name) return myWants.push(wantPub(x, ctx, rk, true));
      if (see(x.buyer, x.key)) wants.push(wantPub(x, ctx, rk, false));
    });
    for (var i = T.length - 1; i >= 0; i--) { var t = T[i]; if ((cnt[t.key] || 0) >= 10) continue; cnt[t.key] = (cnt[t.key] || 0) + 1; avg[t.key] = (avg[t.key] || 0) + t.price; }
    Object.keys(avg).forEach(function (k) { avg[k] = Math.round(avg[k] / cnt[k]); });
    var nm = function (n) { var o = rk[n]; return (o && o.d && o.d.ch && o.d.ch.name) || (ctx.U[n] || {}).cn || '冒險者'; };
    var hist = T.filter(function (t) { return t.seller === u.name || t.buyer === u.name; }).slice(-40).reverse().map(function (t) {
      var sell = t.seller === u.name; return { at: dmTime(t.at), key: t.key, n: t.n, price: t.price, total: t.total, fee: sell ? t.fee : 0, inc: sell ? t.inc : 0, side: sell ? 'sell' : 'buy', who: nm(sell ? t.buyer : t.seller), want: t.lid.indexOf('w:') === 0 };
    });
    var box = mboxRows().filter(function (m) { return m.name === u.name && !m.got; }).map(function (m) { return { id: m.id, at: dmTime(m.at), kind: m.kind, key: m.key, n: m.n, note: m.note }; });
    var bw = mktBagRow(u.name), rules = {};
    Object.keys(MKT_BASE).forEach(function (k) { rules[k] = mktRule(cfg, k); });
    var friends = mktFriends(u.name).filter(function (n) { return ctx.U[n] && !socBlocked(B, u.name, n); }).map(function (n) { return { sid: ctx.U[n].sid, name: nm(n) }; });
    var sdat = (b.data && b.data['zodiac_cg_words_' + u.name] != null) ? b.data : loadSave(u.name).data; // 玩家送來的即時存檔優先，掌握單字數才同步
    return { success: true, list: list.reverse(), mine: mine.reverse(), offers: offers.reverse(), wants: wants.reverse(), myWants: myWants.reverse(), friends: friends,
      box: box, hist: hist, avg: avg, rules: rules, stall: mktStall(u.name, sdat), stalls: MKT_STALLS,
      cfg: { on: !!cfg.on, fee: cfg.fee, daily: cfg.daily, used: mktToday(u.name), scope: scope, cls: myCls, ban: !!bans[u.name], review: bw ? bw.review : '', wantMax: MKT_WANT_MAX } };
  },
  mktSell: function (b) { // 上架：先把玩家的存檔存上雲端，再由雲端從存檔扣掉物品，放進保管區
    var u = mktMe(b), cfg = mktCfg(), key = String(b.key || ''), n = Math.round(+b.n || 0), price = Math.round(+b.price || 0), rule = mktRule(cfg, key);
    mktOpen(cfg, u);
    if (!rule.ok) throw new Error('這個物品不能在交易所販售');
    if (!(n >= 1 && n <= MKT_ITEM_MAX)) throw new Error('上架數量要在 1～' + MKT_ITEM_MAX + ' 之間');
    if (price < rule.min || price > rule.max) throw new Error('單價要在 ' + rule.min + '～' + rule.max + ' 金幣之間');
    return withLock(function () {
      var to = '';
      if (b.to) { // 好友交易：只有這位好友看得到、買得到
        var ctx = socUsers(); to = socTarget(ctx, b.to);
        if ((socRel(socFriendRows(), u.name, to) || {}).st !== '好友') throw new Error('只能指定給好友');
        if (socBlocked(socBlocks(), u.name, to) || mktBans()[to]) throw new Error('沒辦法和這位玩家交易');
      }
      var s = mktSync(u, b); if (s.conflict) return s;
      var data = s.data; rankSafe(u, data, false);
      var bw = mktBagUpdate(u, data, false) || mktBagRow(u.name);
      if (bw && bw.review) throw new Error(bw.review === '待審核' ? '你的背包最近一次增加很多道具，老師確認前暫時不能上架' : '老師暫停了你的上架功能');
      var st = mktStall(u.name, data), act = mktRows().filter(function (x) { return x.seller === u.name && x.st === '販售中'; }).length;
      if (!st.slots) throw new Error('掌握 ' + MKT_STALLS[1][0] + ' 個單字就能開攤位（目前掌握 ' + st.words + ' 個），去單字冒險練習吧！');
      if (act >= st.slots) throw new Error('你的攤位只有 ' + st.slots + ' 格，已經放滿了');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var have = mktGet(data, u.name, key); if (have < n) throw new Error('背包裡的數量不夠（目前 ' + have + ' 個）');
      mktPut(data, u.name, key, have - n); ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + key, d: -n, src: b.to ? '好友交易（送出）' : '交易所上架', bal: have - n }]); });
      var rev = s.rev + 1; writeSave(u.name, { rev: rev, data: data }); mktBagUpdate(u, data, true);
      var id = uid(), now = new Date();
      mktHeadFix('mkt').appendRow([id, now, u.name, key, n, price, '販售中', n, now, '', to]);
      if (to) mktDrop(to);
      return { success: true, rev: rev, id: id, key: key, n: n, left: have - n, to: !!to };
    });
  },
  mktCancel: function (b) { // 取消上架：剩下的物品放回交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = mktFind(b.id); if (!x || x.seller !== u.name) throw new Error('找不到這個上架商品');
      if (x.st !== '販售中') throw new Error('這個商品已經賣完或下架了');
      mktSetSt(x, '已取消', x.n, ''); mboxAdd(u.name, 'item', x.key, x.n, '取消上架，退回物品'); if (x.to) mktDrop(x.to);
      return { success: true };
    });
  },
  mktBuy: function (b) { // 購買：雲端確認商品還在、價格沒變、金幣夠，才扣款；物品和賣家收入都放進交易信箱
    var u = mktMe(b), cfg = mktCfg(); mktOpen(cfg, u);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = mktFind(b.id), q = Math.round(+b.qty || 0);
      if (!x || x.st !== '販售中') return { success: false, changed: true, message: '這個商品已經賣完或下架了' };
      if (x.seller === u.name) throw new Error('不能買自己上架的商品');
      if (x.to && x.to !== u.name) return { success: false, changed: true, message: '這個商品已經賣完或下架了' };
      if (x.price !== Math.round(+b.price || 0)) return { success: false, changed: true, message: '價格已經改變，請重新確認' };
      if (q > x.n) return { success: false, changed: true, message: '剩下的數量不夠（只剩 ' + x.n + ' 個）' };
      if (!(q >= 1)) throw new Error('購買數量不對');
      if (!mktRule(cfg, x.key).ok || mktBans()[x.seller]) return { success: false, changed: true, message: '這個商品目前不能購買' };
      if (!mktScopeOk(socCfg().scope, u.name, x.seller)) throw new Error('目前只能和同班同學交易');
      if (socBlocked(socBlocks(), u.name, x.seller)) throw new Error('沒辦法和這位玩家交易');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var w = getWallet(u.name), wl = walletOf(w), total = x.price * q;
      if (wl.starCoin < total) throw new Error('金幣不足（需要 ' + total + '，目前 ' + wl.starCoin + '）');
      wl.starCoin -= total;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '交易所購買', b.txid, x.key + ' ×' + q);
      var fee = Math.floor(total * cfg.fee / 100), inc = total - fee, left = x.n - q;
      mktSetSt(x, left ? '販售中' : '已售完', left, '');
      mboxAdd(u.name, 'item', x.key, q, '在交易所購買');
      mboxAdd(x.seller, 'coin', x.key, inc, (x.to ? '好友交易：' : '') + '賣出 ' + q + ' 個（' + total + ' 金幣，手續費 ' + fee + '）'); if (x.to) mktDrop(u.name);
      sheet('mtx').appendRow([uid(), new Date(), x.id, x.seller, u.name, x.key, q, x.price, total, fee, inc]);
      var res = { success: true, wallet: wl, at: at, qty: q, total: total, key: x.key, left: left };
      txAdd(u.name, 'market', '交易所購買 ' + x.key, q, total, '金幣', '', b.txid, res);
      return res;
    });
  },
  mktDecline: function (b) { // 拒絕好友送來的交易：物品退回賣家的交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = mktFind(b.id); if (!x || x.to !== u.name) throw new Error('找不到這筆好友交易');
      if (x.st !== '販售中') throw new Error('這筆交易已經結束了');
      mktSetSt(x, '已拒絕', x.n, ''); mboxAdd(x.seller, 'item', x.key, x.n, '好友沒有接受交易，退回物品'); mktDrop(u.name);
      return { success: true };
    });
  },
  mktWant: function (b) { // 發布求購：雲端先把金幣扣下來保管，有人賣給你時用這筆錢付款
    var u = mktMe(b), cfg = mktCfg(), key = String(b.key || ''), n = Math.round(+b.n || 0), price = Math.round(+b.price || 0), rule = mktRule(cfg, key);
    mktOpen(cfg, u);
    if (!rule.ok) throw new Error('這個物品不能在交易所交易');
    if (!(n >= 1 && n <= 99)) throw new Error('求購數量要在 1～99 之間');
    if (price < rule.min || price > rule.max) throw new Error('單價要在 ' + rule.min + '～' + rule.max + ' 金幣之間');
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      if (wantRows().filter(function (x) { return x.buyer === u.name && x.st === '求購中'; }).length >= MKT_WANT_MAX) throw new Error('同時最多 ' + MKT_WANT_MAX + ' 筆求購，先取消或等完成再發布');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var w = getWallet(u.name), wl = walletOf(w), total = n * price;
      if (wl.starCoin < total) throw new Error('金幣不足（需要 ' + total + '，目前 ' + wl.starCoin + '）');
      wl.starCoin -= total;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '交易所求購（保管）', b.txid, key + ' ×' + n);
      var id = uid(), now = new Date();
      sheet('want').appendRow([id, now, u.name, key, n, price, '求購中', n, now, '']);
      var res = { success: true, wallet: wl, at: at, id: id, key: key, n: n, total: total };
      txAdd(u.name, 'market', '交易所求購 ' + key, n, total, '金幣', '', b.txid, res);
      return res;
    });
  },
  mktWantCancel: function (b) { // 取消求購：還沒用掉的金幣退回交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = wantFind(b.id); if (!x || x.buyer !== u.name) throw new Error('找不到這筆求購');
      if (x.st !== '求購中') throw new Error('這筆求購已經結束了');
      wantSetSt(x, '已取消', x.n, ''); if (x.n) mboxAdd(u.name, 'coin', x.key, x.n * x.price, '取消求購，退回保管的金幣');
      return { success: true };
    });
  },
  mktFill: function (b) { // 賣給求購：和上架一樣先存檔，雲端從存檔扣掉物品；物品給求購的人、金幣（扣手續費）給賣家，都放進交易信箱
    var u = mktMe(b), cfg = mktCfg(); mktOpen(cfg, u);
    return withLock(function () {
      var x = wantFind(b.id), q = Math.round(+b.qty || 0);
      if (!x || x.st !== '求購中') return { success: false, changed: true, message: '這筆求購已經結束了' };
      if (x.buyer === u.name) throw new Error('不能賣給自己的求購');
      if (x.price !== Math.round(+b.price || 0)) return { success: false, changed: true, message: '求購價格已經改變，請重新確認' };
      if (!(q >= 1)) throw new Error('數量不對');
      if (q > x.n) return { success: false, changed: true, message: '對方只要再買 ' + x.n + ' 個' };
      if (!mktRule(cfg, x.key).ok || mktBans()[x.buyer]) return { success: false, changed: true, message: '這筆求購目前不能交易' };
      if (!mktScopeOk(socCfg().scope, u.name, x.buyer)) throw new Error('目前只能和同班同學交易');
      if (socBlocked(socBlocks(), u.name, x.buyer)) throw new Error('沒辦法和這位玩家交易');
      var s = mktSync(u, b); if (s.conflict) return s;
      var data = s.data; rankSafe(u, data, false);
      var bw = mktBagUpdate(u, data, false) || mktBagRow(u.name);
      if (bw && bw.review) throw new Error(bw.review === '待審核' ? '你的背包最近一次增加很多道具，老師確認前暫時不能賣出' : '老師暫停了你的上架功能');
      var stl = mktStall(u.name, data); if (!stl.slots) throw new Error('掌握 ' + MKT_STALLS[1][0] + ' 個單字開了攤位才能賣東西（目前掌握 ' + stl.words + ' 個）');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var have = mktGet(data, u.name, x.key); if (have < q) throw new Error('背包裡的數量不夠（目前 ' + have + ' 個）');
      mktPut(data, u.name, x.key, have - q); ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + x.key, d: -q, src: '賣給求購', bal: have - q }]); });
      var rev = s.rev + 1; writeSave(u.name, { rev: rev, data: data }); mktBagUpdate(u, data, true);
      var total = x.price * q, fee = Math.floor(total * cfg.fee / 100), inc = total - fee, left = x.n - q;
      wantSetSt(x, left ? '求購中' : '已完成', left, '');
      mboxAdd(x.buyer, 'item', x.key, q, '求購成功（向同學買到）');
      mboxAdd(u.name, 'coin', x.key, inc, '賣給求購 ' + q + ' 個（' + total + ' 金幣，手續費 ' + fee + '）');
      sheet('mtx').appendRow([uid(), new Date(), 'w:' + x.id, u.name, x.buyer, x.key, q, x.price, total, fee, inc]);
      return { success: true, rev: rev, key: x.key, n: q, inc: inc, left: left };
    });
  },
  mktPrice: function (b) { // 行情：某個物品最近 30 天每天的成交價（平均、最低、最高）和最近幾筆成交
    mktMe(b); var key = String(b.key || ''), cut = Date.now() - 30 * 864e5, days = {}, recent = [];
    mtxRows().forEach(function (t) {
      if (t.key !== key) return; var at = dmTime(t.at); if (at < cut) return;
      var d = ymd(new Date(at)), o = days[d] = days[d] || { d: d, sum: 0, n: 0, lo: t.price, hi: t.price };
      o.sum += t.price * t.n; o.n += t.n; o.lo = Math.min(o.lo, t.price); o.hi = Math.max(o.hi, t.price);
      recent.push({ at: at, n: t.n, price: t.price });
    });
    var list = Object.keys(days).sort().map(function (d) { var o = days[d]; return { d: d, avg: Math.round(o.sum / o.n), lo: o.lo, hi: o.hi, n: o.n }; });
    return { success: true, key: key, days: list, recent: recent.slice(-12).reverse(), rule: mktRule(mktCfg(), key) };
  },
  mktClaim: function (b) { // 領取交易信箱：物品由雲端寫進存檔（背包滿 999 個的部分留在信箱），金幣加進雲端錢包
    var u = mktMe(b);
    return withLock(function () {
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var box = mboxRows().filter(function (m) { return m.name === u.name && !m.got; }), out = { success: true, items: {}, coin: 0 }, mb = sheet('mbox');
      var items = box.filter(function (m) { return m.kind === 'item'; }), coins = box.filter(function (m) { return m.kind === 'coin'; });
      if (items.length) {
        var s = mktSync(u, b); if (s.conflict) return s;
        var data = s.data, changed = false; rankSafe(u, data, false); mktBagUpdate(u, data, false);
        items.forEach(function (m) {
          var have = mktGet(data, u.name, m.key), add = Math.min(m.n, MKT_ITEM_MAX - have);
          if (add <= 0) { out.full = true; return; }
          mktPut(data, u.name, m.key, have + add); out.items[m.key] = (out.items[m.key] || 0) + add; changed = true;
          ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + m.key, d: add, src: '交易信箱領取', bal: have + add }]); });
          if (add < m.n) { mb.getRange(m.row, 6).setValue(m.n - add); out.full = true; } else mb.getRange(m.row, 8).setValue(new Date());
        });
        if (changed) { out.rev = s.rev + 1; writeSave(u.name, { rev: out.rev, data: data }); mktBagUpdate(u, data, true); }
      }
      if (coins.length) {
        var w = getWallet(u.name), wl = walletOf(w);
        coins.forEach(function (m) { wl.starCoin += m.n; out.coin += m.n; mb.getRange(m.row, 8).setValue(new Date()); });
        out.at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, out.at, w, '交易信箱領取'); out.wallet = wl;
      }
      mktDrop(u.name);
      return out;
    });
  },
  adminMarket: function (b) { // 老師的交易管理：設定、上架、成交、異常、停權、攤位、資源流向
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, L = mktRows().filter(function (x) { return ok(x.seller); }), W = wantRows().filter(function (x) { return ok(x.buyer); }), T = mtxRows().filter(function (t) { return ok(t.seller) || ok(t.buyer); }), td = ymd(new Date()), cfg = mktCfg(), bans = mktBans(), set = mktStallSet();
    var flows = {}, fl = function (n) { return !ok(n) ? {} : flows[n] = flows[n] || { name: n, charName: nm(n), buyN: 0, spent: 0, sellN: 0, income: 0, fee: 0 }; };
    T.forEach(function (t) { var a = fl(t.buyer); a.buyN += t.n; a.spent += t.total; var s = fl(t.seller); s.sellN += t.n; s.income += t.inc; s.fee += t.fee; });
    var wk = Date.now() - 7 * 864e5, pair = {}, flags = [];
    T.forEach(function (t) { if (dmTime(t.at) < wk) return; var k = t.seller + '>' + t.buyer, p = pair[k] = pair[k] || { seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), n: 0, total: 0 }; p.n++; p.total += t.total; });
    Object.keys(pair).forEach(function (k) { var p = pair[k]; if (p.n >= MKT_FLAG_PAIR || p.total >= cfg.warn) flags.push(p); });
    var box = mboxRows().filter(function (m) { return ok(m.name); }), today = T.filter(function (t) { return t.at && typeof t.at.getTime === 'function' && ymd(t.at) === td; });
    var bags = rows('bagw').filter(function (r) { return r[2] && ok(String(r[0])); }).map(function (r) { return { name: String(r[0]), charName: nm(String(r[0])), review: String(r[2]), at: iso(r[3]), counts: parse(String(r[1] || '')) || {} }; });
    return { success: true, cfg: cfg, base: MKT_BASE, stalls: MKT_STALLS, flags: flags, bags: bags,
      listings: L.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), seller: x.seller, sellerName: nm(x.seller), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note, to: x.to, toName: x.to ? nm(x.to) : '' }; }),
      wants: W.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), buyer: x.buyer, buyerName: nm(x.buyer), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note }; }),
      trades: T.slice(-500).reverse().map(function (t) { return { at: iso(t.at), seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), key: t.key, n: t.n, price: t.price, total: t.total, fee: t.fee, inc: t.inc }; }),
      flows: Object.keys(flows).map(function (k) { return flows[k]; }).sort(function (a, c) { return (c.spent + c.income) - (a.spent + a.income); }),
      bans: Object.keys(bans).filter(ok).map(function (n) { return { name: n, charName: nm(n), by: bans[n].by, at: bans[n].at, reason: bans[n].reason }; }),
      stallSet: Object.keys(set).filter(ok).map(function (n) { return { name: n, charName: nm(n), lv: set[n] }; }),
      players: Object.keys(ctx.U).filter(ok).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }), scoped: !!S,
      stats: { open: L.filter(function (x) { return x.st === '販售中'; }).length, wants: W.filter(function (x) { return x.st === '求購中'; }).length, today: today.length, todayTotal: today.reduce(function (s, t) { return s + t.total; }, 0),
        fee: T.reduce(function (s, t) { return s + t.fee; }, 0), box: box.filter(function (m) { return !m.got; }).length, review: bags.filter(function (x) { return x.review === '待審核'; }).length } };
  },
  adminMarketSet: function (b) {
    var g = gm(b, 'players'); superOnly(g, '交易所設定');
    var old = mktCfg(), c = b.cfg || {}, it = c.items || {}, nw = { on: !!c.on, fee: Math.max(0, Math.min(30, Math.round(+c.fee || 0))),
      daily: Math.max(0, Math.min(500, Math.round(+c.daily || 0))), warn: Math.max(1000, Math.min(10000000, Math.round(+c.warn || 0))), items: {} };
    Object.keys(MKT_BASE).forEach(function (k) {
      var o = it[k] || {}, d = MKT_BASE[k], r = { on: o.on !== false, ref: Math.round(+o.ref || d[0]), min: Math.round(+o.min || d[1]), max: Math.round(+o.max || d[2]) };
      if (!(r.ref >= 1 && r.min >= 1 && r.max <= 10000000)) throw new Error('價格要是 1 以上的整數');
      if (r.min > r.max) throw new Error(k + ' 的最低價不能高於最高價');
      nw.items[k] = r;
    });
    PropertiesService.getScriptProperties().setProperty('MKT_CFG', JSON.stringify(nw));
    gmLog(g, '修改交易所設定', '星辰交易所', b.reason, old, nw);
    return { success: true, cfg: nw };
  },
  adminMarketDown: function (b) { // 下架違規商品：剩下的物品退回賣家的交易信箱
    var g = gm(b, 'players'), reason = cleanTxt(b.reason, 100).trim(); if (!reason) throw new Error('請填寫下架原因');
    return withLock(function () {
      var x = mktFind(b.id), S = scopeCtx(g);
      if (!x) { // 求購：保管的金幣退回求購的人
        var w = wantFind(b.id); if (!w) throw new Error('找不到這個上架商品'); needIn(S, w.buyer);
        if (w.st !== '求購中') throw new Error('這筆求購已經結束了');
        wantSetSt(w, '已下架', w.n, '老師下架：' + reason); if (w.n) mboxAdd(w.buyer, 'coin', w.key, w.n * w.price, '老師下架求購，退回金幣（' + reason + '）');
        gmLog(g, '下架交易所求購', w.buyer, reason, { 物品: w.key, 數量: w.n, 單價: w.price }, '');
        return { success: true };
      }
      needIn(S, x.seller); if (x.st !== '販售中') throw new Error('這個商品已經不在販售中了');
      if (x.to) mktDrop(x.to);
      mktSetSt(x, '已下架', x.n, '老師下架：' + reason); mboxAdd(x.seller, 'item', x.key, x.n, '老師下架，退回物品（' + reason + '）');
      gmLog(g, '下架交易所商品', x.seller, reason, { 物品: x.key, 數量: x.n, 單價: x.price }, '');
      return { success: true };
    });
  },
  adminMarketBan: function (b) { // 暫停或恢復玩家的交易權限（暫停時他上架的商品別人看不到也買不到）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var m = mktBans(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('MKT_BAN', JSON.stringify(m));
      gmLog(g, b.on ? '暫停玩家交易' : '恢復玩家交易', u.name, b.reason, '', '');
      return { success: true };
    });
  },
  adminMarketStall: function (b) { // 指定玩家的攤位等級（空白：恢復依掌握單字數計算）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    var lv = b.lv === '' || b.lv == null ? null : Math.round(+b.lv);
    if (lv !== null && !(lv >= 0 && lv < MKT_STALLS.length)) throw new Error('攤位等級要在 0～' + (MKT_STALLS.length - 1) + ' 之間');
    var m = mktStallSet(); if (lv === null) delete m[u.name]; else m[u.name] = lv;
    PropertiesService.getScriptProperties().setProperty('MKT_STALL', JSON.stringify(m));
    gmLog(g, '設定攤位等級', u.name, b.reason, '', lv === null ? '依掌握單字數' : 'Lv.' + lv + ' ' + MKT_STALLS[lv][1]);
    return { success: true };
  },
  adminMarketBag: function (b) { // 背包審核：通過就可以上架；不通過就不能上架（之後還可以再通過）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var sh = sheet('bagw'), v = sh.getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === u.name) row = i + 1;
      if (!row) throw new Error('找不到這位玩家的背包紀錄');
      sh.getRange(row, 3).setValue(b.ok ? '' : '不通過');
      gmLog(g, b.ok ? '背包審核通過' : '背包審核不通過', u.name, b.reason || '', '', parse(String(v[row - 1][1] || '')) || '');
      return { success: true };
    });
  },
  /* ----- GM 降臨與世界廣播 ----- */
  gmStatus: function (b) { // GM 切換自己的狀態、顯示名稱（每位管理員都可以）
    var g = gm(b, 'dash');
    return withLock(function () {
      var m = gmStAll(), o = gmStOf(m, g.name), st = GM_STS[b.st] ? b.st : o.st, disp = b.disp != null ? cleanTxt(b.disp, 12).trim() || g.name : o.disp, now = Date.now();
      var online = now - o.seen < GM_ONLINE_MS, was = !!GM_SHOWN[o.st], will = !!GM_SHOWN[st], seen = o.seen;
      if (st !== o.st) {
        if (st === 'off' && was && online) bcAuto('gm_off', g.name, disp, '✦ 星辰管理者離開 ✦', GM_TITLE + ' ' + disp + ' 已離開學院，下次見！', 'purple');
        else if (st === 'maint') { var t = gmText('maint', disp); bcAuto('maint', g.name, disp, t[0], t[1], t[2]); }
        else if (will && was && online) { var t2 = gmText(st, disp); bcAuto('gm_st', g.name, disp, st === 'public' ? '✦ 星辰管理者 ✦' : t2[0], st === 'event' ? 'GM・' + disp + ' 開始主持活動囉！' : st === 'teach' ? 'GM・' + disp + ' 開始進行教學囉！' : 'GM・' + disp + ' 正在學院裡，歡迎各位冒險者！', t2[2]); }
        else if (will && !was) seen = 0; // 從隱身／離線改成公開：下一次在遊戲裡心跳時發登場通知
      }
      m[g.name] = { st: st, disp: disp, seen: seen, at: now }; gmStPut(m);
      if (st !== o.st || disp !== o.disp) gmLog(g, '切換 GM 狀態', g.name, '', { 狀態: GM_STS[o.st], 名稱: o.disp }, { 狀態: GM_STS[st], 名稱: disp });
      return { success: true, me: gmStOf(m, g.name), online: now - seen < GM_ONLINE_MS };
    });
  },
  adminBroadcasts: function (b) { // 世界廣播管理：紀錄、在線 GM、班級、玩家
    var g = gm(b, 'news'), S = scopeCtx(g), m = gmStAll(), now = Date.now(), cls = {}, names = {};
    if (S) S.cls.forEach(function (c) { cls[c] = 1; }); else rankRead().forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
    rows('user').forEach(function (r) { if (!PERMS[r[4]] && (!S || S.has(r[0]))) names[String(r[0])] = String(r[7] || ''); });
    var v = bcSheet().getDataRange().getValues(), L = [];
    for (var i = Math.max(1, v.length - 300); i < v.length; i++) if (v[i][0] !== '') {
      var r = v[i], send = dmTime(r[2]) || dmTime(r[1]);
      if (S && String(r[14]) !== g.name) continue; // 教師只看自己發的廣播
      L.push({ id: String(r[0]), at: iso(r[1]), send: send, kind: String(r[3]), title: String(r[4]), body: String(r[5]), to: String(r[6]), color: String(r[7]), secs: +r[8] || 5,
        rw: parse(String(r[11] || '')) || [], keep: r[12] === true || String(r[12]).toUpperCase() === 'TRUE', st: String(r[13]) === '已取消' ? '已取消' : send > now ? '預約中' : '已發送', by: String(r[14]), byName: String(r[15]) });
    }
    return { success: true, list: L.reverse(), me: gmStOf(m, g.name), sts: GM_STS, title: GM_TITLE,
      gms: Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS, seen: o.seen }; }),
      classes: Object.keys(cls).sort(), players: Object.keys(names).map(function (n) { return { name: n, charName: names[n] }; }), scoped: !!S };
  },
  adminBroadcast: function (b) { // 發送（或預約）世界廣播
    var g = gm(b, 'news'), c = b.bc || {}, title = cleanTxt(c.title, 40).trim(), body = cleanTxt(c.body, 300).trim(), to = '*';
    if (!title) throw new Error('請填寫廣播標題');
    if (c.target === 'cls') { var cl = [].concat(c.list || []).map(function (x) { return cleanTxt(x, 20).trim(); }).filter(String); if (!cl.length) throw new Error('請選擇班級'); to = 'cls:' + cl.join(','); }
    else if (c.target === 'users') { var us = [].concat(c.list || []).map(String).filter(function (n) { var u = findUser(n); return u && !PERMS[u.role]; }); if (!us.length) throw new Error('請選擇玩家'); to = 'u:' + us.join(','); }
    else if (c.target === 'guild') throw new Error('公會功能還沒有開放');
    var S = scopeCtx(g); if (S) { // 教師：只能發給自己負責的班級和學生；「全部玩家」＝自己負責的全部班級
      if (!S.cls.length) throw new Error('你還沒有負責的班級，請超級GM 先設定');
      if (to === '*') to = 'cls:' + S.cls.join(',');
      else if (to.indexOf('cls:') === 0 && to.slice(4).split(',').some(function (x) { return S.cls.indexOf(x) < 0; })) throw new Error('只能發給你負責的班級');
      else if (to.indexOf('u:') === 0 && to.slice(2).split(',').some(function (n) { return !S.has(n); })) throw new Error('只能發給你負責班級的學生');
    }
    var kind = BC_KINDS.indexOf(c.kind) >= 4 ? c.kind : 'msg', color = BC_COLORS.indexOf(c.color) >= 0 ? c.color : 'purple', secs = Math.max(3, Math.min(30, Math.round(+c.secs || 5)));
    var rw = [].concat(c.rewards || []).map(function (r) { return { k: String(r.k || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30), n: Math.max(0, Math.min(1000000, Math.round(+r.n || 0))) }; }).filter(function (r) { return r.k && r.n > 0; }).slice(0, 10);
    if (rw.length && !(PERMS[g.role] || []).some(function (p) { return p === 'mail'; })) throw new Error('你的身分不能附加獎勵');
    var now = new Date(), send = now;
    if (c.at) { send = new Date(c.at); if (isNaN(send.getTime())) throw new Error('預約時間格式不對'); if (send.getTime() < now.getTime() - 60000) throw new Error('預約時間已經過了'); if (send.getTime() > now.getTime() + 60 * 864e5) throw new Error('最多只能預約 60 天內'); }
    var disp = gmStOf(gmStAll(), g.name).disp, id = uid();
    withLock(function () { bcSheet().appendRow([id, now, send, kind, safe(title), safe(body), to, color, secs, !!c.sound, !!c.fx, rw.length ? JSON.stringify(rw) : '', c.keep !== false, '有效', g.name, safe(disp), '']); bcDrop(); });
    if (rw.length && send <= now) bcDue();
    if (send <= now) try { if (typeof fbBc === 'function') fbBc({ id: id, kind: kind, at: send }); } catch (e) { } // 即時層：老師寫的廣播只送訊號
    gmLog(g, send > now ? '預約世界廣播' : '發送世界廣播', to === '*' ? '全部玩家' : to, b.reason || '', '', { 標題: title, 內容: body, 時間: iso(send), 獎勵: rw });
    return { success: true, id: id, scheduled: send > now };
  },
  adminBroadcastCancel: function (b) { // 取消預約的廣播，或把已發送的廣播從系統頻道收回
    var g = gm(b, 'news');
    return withLock(function () {
      var v = bcSheet().getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) row = i + 1;
      if (!row) throw new Error('找不到這則廣播');
      var r = v[row - 1]; if (String(r[13]) === '已取消') throw new Error('這則廣播已經取消了');
      if (String(r[14]) !== g.name && tScope(g) !== null) throw new Error('只能取消自己發的廣播');
      if (String(r[16] || '') && String(r[16]) !== '-') throw new Error('這則廣播的獎勵信已經寄出，請到「郵件與獎勵」收回信件後再取消');
      bcSheet().getRange(row, 14).setValue('已取消'); bcDrop();
      gmLog(g, '取消世界廣播', String(r[4]), b.reason || '', { 標題: r[4], 時間: iso(r[2]) }, '');
      return { success: true };
    });
  },
  /* ----- 全服在線人數 ----- */
  pres: function (b) { // 心跳：每個分頁每 15 秒一次；離開網頁時送 off
    var u = prAuth(b); if (!PERMS[u.role]) prBeat(u, b);
    if (b.off) return { success: true };
    var s = prSummary(), c = txCache(), wat = c ? +c.get('wat_' + u.name) || 0 : 0;
    return { success: true, on: s.n, reg: s.reg, gms: gmOnline(), wAt: wat };
  },
  onList: function (b) { // 在線冒險者名單：全部在線、我的好友（含離線和收到的邀請）、同班玩家
    var u = prAuth(b), s = prSummary(), dir = prDir(), staff = !!PERMS[u.role], cfg = socCfg(), scope = cfg.scope, act = cfg.act !== false, myCls = (dir[u.name] || {}).cls || '', B = socBlocks(), F = staff ? [] : socFriendRows(), onm = {};
    s.on.forEach(function (x) { onm[x.n] = x; });
    var vis = function (n) { return dir[n] && (n === u.name || (!socBlocked(B, u.name, n) && (staff || scope !== 'class' || (myCls && dir[n].cls === myCls)))); };
    var relOf = function (n) { var f = staff ? null : socRel(F, u.name, n); return !f ? '' : f.st === '好友' ? 'friend' : f.a === u.name ? 'out' : 'in'; };
    var card = function (n) { var d = dir[n], x = onm[n]; return { sid: d.sid, name: d.name, lv: d.lv, ch: d.ch, fr: frOf(n), cls: d.cls, title: d.title, on: !!x, st: !x ? 'off' : x.st === 'away' ? 'away' : act && x.pub ? x.st : 'on', me: n === u.name, rel: relOf(n) }; };
    var ord = function (a, c) { return (c.me ? 1 : 0) - (a.me ? 1 : 0) || (c.on ? 1 : 0) - (a.on ? 1 : 0) || (a.rel === 'in' ? -1 : 0) - (c.rel === 'in' ? -1 : 0) || (a.rel === 'friend' ? -1 : 0) - (c.rel === 'friend' ? -1 : 0) || c.lv - a.lv; };
    var list = s.on.filter(function (x) { return vis(x.n); }).map(function (x) { return card(x.n); }).sort(ord), friends = [], mates = [];
    if (!staff) {
      F.forEach(function (f) { if (f.a !== u.name && f.b !== u.name) return; var o = f.a === u.name ? f.b : f.a; if (!dir[o] || socBlocked(B, u.name, o)) return; if (f.st === '好友' || f.b === u.name) friends.push(card(o)); });
      if (myCls) Object.keys(dir).forEach(function (n) { if (n !== u.name && dir[n].cls === myCls && !socBlocked(B, u.name, n)) mates.push(card(n)); });
    }
    var mine = prRecs([u.name])[u.name];
    return { success: true, on: s.n, reg: s.reg, list: list.slice(0, 200), friends: friends.sort(ord), mates: mates.sort(ord).slice(0, 100), myCls: myCls, gms: gmOnline(), scope: scope, act: act, staff: staff, pub: !mine || mine.pub !== false };
  },
  socReportUser: function (b) { // 從在線名單檢舉玩家（沒有訊息內容）
    var u = socMe(b), reason = cleanTxt(b.reason, 100).trim() || '不適當的行為';
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid);
      if (t === u.name) throw new Error('不能檢舉自己');
      if (rows('report').some(function (r) { return String(r[2]) === u.name && String(r[3]) === t && !String(r[4] || '') && String(r[6]) === '待處理'; })) return { success: true, dup: true };
      sheet('report').appendRow([uid(), new Date(), u.name, t, '', safe(reason), '待處理', '', '', '[]']);
      return { success: true };
    });
  },
  adminOnline: function (b) { // GM 在線監控
    var S = scopeCtx(gm(b, 'players'));
    var s = prSummary(true), dir = prDir(), names = Object.keys(dir).filter(function (n) { return !S || S.has(n); }), R = prRecs(names), now = Date.now(), td = ymd(new Date()), rows0 = {}, cls = {};
    rows('onl').forEach(function (r) { if (dstr(r[0]) === td) rows0[String(r[1])] = { on: +r[2] || 0, study: +r[3] || 0, battle: +r[4] || 0, la: dmTime(r[5]) }; });
    var login = {}; rows('user').forEach(function (r) { if (!PERMS[r[4]] && (!S || S.has(r[0])) && r[6] instanceof Date && ymd(r[6]) === td) login[String(r[0])] = 1; });
    var players = names.map(function (n) {
      var d = dir[n], r = R[n], st = prLive(r, now), acc = r && r.day === td && r.acc ? r.acc : rows0[n] || { on: 0, study: 0, battle: 0 }, ss = r ? Object.keys(r.ss || {}).filter(function (k) { return now - r.ss[k].at <= PR_OFF_MS; }).length : 0;
      var c = d.cls || '（未分班）'; cls[c] = cls[c] || { cls: c, on: 0, total: 0, study: 0, battle: 0 }; cls[c].total++; if (st) { cls[c].on++; if (st === 'study') cls[c].study++; if (st === 'battle') cls[c].battle++; }
      return { name: n, charName: d.name, cls: d.cls, lv: d.lv, st: st || 'off', pub: !r || r.pub !== false, tabs: ss, la: (r && r.la) || (rows0[n] || {}).la || 0, today: { on: Math.round(acc.on), study: Math.round(acc.study), battle: Math.round(acc.battle) }, login: !!login[n] };
    }).sort(function (a, c) { return (c.st !== 'off') - (a.st !== 'off') || c.la - a.la; });
    var ON = S ? s.on.filter(function (x) { return S.has(x.n); }) : s.on, cnt = function (k) { return ON.filter(function (x) { return x.st === k; }).length; };
    return { success: true, scoped: !!S, stats: { on: S ? ON.length : s.n, reg: S ? names.length : s.reg, login: Object.keys(login).length, peak: S ? '—' : s.peak, peakDay: S ? '' : s.peakDay, study: cnt('study'), battle: cnt('battle'), shop: cnt('shop'), away: cnt('away') },
      classes: Object.keys(cls).sort().map(function (k) { return cls[k]; }), players: players, gms: (function () { var m = gmStAll(); return Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS }; }); })(), sts: PR_STS, beat: 15, off: PR_OFF_MS / 1000 };
  }
};

/* ================= 星語通訊錄（好友、密語） ================= */
// 玩家之間只用「星語 ID」和角色名稱互相辨認，不會看到登入帳號。老師在管理中心只看得到「被檢舉的訊息和前後幾句」。
var SOC_DEFAULT = { free: true, scope: 'all', cap: 100, quiet: '', words: '', act: true }; // 自由輸入、好友範圍（all 全校／class 同班）、每天最多幾則、禁止聊天時段、額外過濾字詞
var DM_KEEP_DAYS = 180;  // 密語保留天數，更早的每天凌晨搬到「密語封存」
var SOC_MAX_FRIENDS = 100, SOC_MAX_OUT = 30, DM_MAX_LEN = 100;
var SOC_PHRASES = [['Hello!', '你好！'], ['Good morning!', '早安！'], ['Thank you!', '謝謝你！'], ["You're welcome!", '不客氣！'], ["Let's play together!", '我們一起玩吧！'],
  ['Can you help me?', '你可以幫我嗎？'], ['Good job!', '做得好！'], ["Let's trade!", '我們來交易吧！'], ['Are you ready?', '你準備好了嗎？'], ['See you later!', '待會見！'],
  ['Congratulations!', '恭喜你！'], ["Don't give up!", '不要放棄！'], ['Nice to meet you!', '很高興認識你！'], ['Good night!', '晚安！']];
var SOC_EMOJI = ['✨', '🌟', '🌙', '🔥', '💧', '🌿', '⚡', '🎉', '👍', '😊', '😂', '😢', '😮', '🦉', '💜', '🙏'];
var SOC_BAD = ['白痴', '白癡', '智障', '去死', '幹你', '靠北', '廢物', '垃圾人', '賤', 'fuck', 'shit', 'bitch', 'asshole', 'dick'];
function socCfg() { var o = parse(PropertiesService.getScriptProperties().getProperty('SOC_CFG') || '') || {}; Object.keys(SOC_DEFAULT).forEach(function (k) { if (o[k] === undefined) o[k] = SOC_DEFAULT[k]; }); return o; }
function socMutes() { return parse(PropertiesService.getScriptProperties().getProperty('SOC_MUTE') || '') || {}; }
function socQuietNow(cfg) { // 禁止聊天時段（只在週一到週五）
  var q = String(cfg.quiet || '').trim(); if (!q) return false;
  var now = new Date(), wd = new Date(ymd(now) + 'T00:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) return false;
  var hm = Utilities.formatDate(now, Session.getScriptTimeZone(), 'HH:mm');
  return q.split(/[,，、\s]+/).some(function (r) { var m = r.match(/^(\d{1,2}):(\d\d)[-~－～](\d{1,2}):(\d\d)$/); if (!m) return false; var a = ('0' + m[1]).slice(-2) + ':' + m[2], b = ('0' + m[3]).slice(-2) + ':' + m[4]; return hm >= a && hm < b; });
}
function socFilter(text, cfg) { // 擋下網址、聯絡方式、不適當的字詞；回傳錯誤訊息（沒問題就回傳空字串）
  var t = String(text).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }).replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); });
  var flat = t.replace(/[\s\-_.。,，*＊]/g, '').toLowerCase();
  if (/(https?:|www\.|\.(com|net|org|tw|io|me|cc|xyz|app|gg|ly|co)\b)/i.test(t) || /[\w.+-]+@[\w-]+\.\w+/.test(t) || /@[a-z0-9_.]{3,}/i.test(t)) return '訊息裡不能有網址或帳號，為了安全不能傳送';
  if (/\d[\d\s\-－()（）]{6,}\d/.test(t) || /\d{7,}/.test(flat)) return '訊息裡不能有電話號碼或一長串數字，為了安全不能傳送';
  if (/(line|賴|instagram|\big\b|facebook|\bfb\b|discord|telegram|wechat|微信|whatsapp|電話|手機號|地址|住址)/i.test(t)) return '不能在遊戲裡交換聯絡方式喔，為了安全不能傳送';
  var bad = SOC_BAD.concat(String(cfg.words || '').split(/[,，、\s]+/).filter(String));
  if (bad.some(function (w) { return flat.indexOf(String(w).toLowerCase().replace(/\s/g, '')) >= 0; })) return '訊息裡有不適當的字詞，請換個說法';
  return '';
}
function frOf(name) { try { return typeof pkFr === 'function' ? pkFr(String(name)) : ''; } catch (e) { return ''; } } // 使用中的頭像框（遊樂園兌換商店）；沒有或讀不到就是空字串
function socProfiles(names, ctx) { // 玩家給別人看的資料
  var rk = {}, on = socOnline(names); rankRead().forEach(function (o) { rk[o.name] = o; });
  return names.filter(function (n) { return ctx.U[n]; }).map(function (n) {
    var u = ctx.U[n], o = rk[n], d = o ? o.d || {} : {};
    return { sid: u.sid, name: (d.ch && d.ch.name) || u.cn || '冒險者', lv: o ? o.lv : u.lv, ch: (d.ch && d.ch.id) || '', cls: o ? o.cls : '', title: o ? o.title : '', fr: frOf(n), online: !!on[n] };
  });
}
function socFriendRows() { var v = sheet('friend').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, a: String(v[i][0]), b: String(v[i][1]), st: String(v[i][2]), at: v[i][3] }); return out; }
function socRel(F, me, other) { for (var i = 0; i < F.length; i++) { var f = F[i]; if ((f.a === me && f.b === other) || (f.a === other && f.b === me)) return f; } return null; }
function socBlocks() { return rows('block').map(function (r) { return { a: String(r[0]), b: String(r[1]) }; }); }
function socBlocked(B, a, b) { return B.some(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); }); }
function stOf(name) { try { return typeof pkSt === 'function' ? pkSt(String(name)) : null; } catch (e) { return null; } } // 換到的聊天貼圖（遊樂園兌換商店）；沒有安裝或讀不到是 null，網頁就不顯示貼圖按鈕
function stOk(name, text) { try { return typeof pkStOk === 'function' && pkStOk(String(name), text); } catch (e) { return false; } }
function socDrop(names) { var c = txCache(); if (c) try { c.removeAll([].concat(names).map(function (n) { return 'sb_' + n; })); } catch (e) { } }
function socBadge(name) { // 首頁紅點：未讀密語（依好友分開）、收到的好友邀請
  var c = txCache(), hit = c && c.get('sb_' + name); if (hit) { var o = parse(hit); if (o) return o; }
  var ctx = { U: {} }, by = {}, u = 0, r = 0, S = {};
  rows('user').forEach(function (x) { S[String(x[0])] = String(x[11] || ''); });
  rows('dm').forEach(function (m) { if (String(m[3]) === name && m[6] !== true && String(m[6]).toUpperCase() !== 'TRUE') { var s = S[String(m[2])] || ''; by[s] = (by[s] || 0) + 1; u++; } });
  var fn = 0; socFriendRows().forEach(function (f) { if (f.b === name && f.st === '邀請中') r++; if (f.st === '好友' && (f.a === name || f.b === name)) fn++; });
  var res = { u: u, by: by, r: r, f: fn };
  if (c) try { c.put('sb_' + name, JSON.stringify(res), 600); } catch (e) { }
  return res;
}
function socMe(b) { var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能使用星語通訊錄'); socSeen(u.name); return u; }
function socTarget(ctx, sid) { var n = ctx.S[String(sid || '')]; if (!n) throw new Error('找不到這位玩家'); return n; }
function dmRows() { var v = sheet('dm').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], from: String(v[i][2]), to: String(v[i][3]), kind: String(v[i][4]), text: String(v[i][5]), read: v[i][6] === true || String(v[i][6]).toUpperCase() === 'TRUE' }); return out; }
/** 把 DM_KEEP_DAYS 天以前的密語搬到「密語封存」。每天自動備份後執行 */
function archiveDm() {
  return withLock(function () {
    var sh = sheet('dm'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - DM_KEEP_DAYS * 864e5, v = sh.getRange(2, 1, last - 1, HEAD.dm.length).getValues(), n = 0;
    while (n < v.length && v[n][1] && typeof v[n][1].getTime === 'function' && v[n][1].getTime() < cut) n++;
    if (!n) return 0;
    var ar = sheet('dma'); ar.getRange(ar.getLastRow() + 1, 1, n, HEAD.dm.length).setValues(v.slice(0, n));
    sh.deleteRows(2, n);
    gmLog({ name: '系統', role: '' }, '封存密語', n + ' 則', DM_KEEP_DAYS + ' 天以前的密語搬到「密語封存」', '', '');
    return n;
  });
}
function mktWords(data, name) { // 「掌握」的單字數：單字冒險裡答對過 1 次以上的單字（不限題型、不限天數）
  var w = mktObj(data, 'zodiac_cg_words_' + name), n = 0;
  Object.keys(w).forEach(function (id) { var r = w[id] || {}; if ((+r.ok || 0) >= 1) n++; });
  return n;
}
function mktStall(name, data) {
  var words = mktWords(data || {}, name), lv = 0, set = mktStallSet();
  MKT_STALLS.forEach(function (s, i) { if (words >= s[0]) lv = i; });
  var fixed = set.hasOwnProperty(name); if (fixed) lv = Math.max(0, Math.min(MKT_STALLS.length - 1, +set[name] || 0));
  var nx = MKT_STALLS[lv + 1];
  return { lv: lv, name: MKT_STALLS[lv][1], slots: MKT_STALLS[lv][2], words: words, next: nx ? nx[0] : 0, nextName: nx ? nx[1] : '', fixed: fixed };
}
function mktRows() { var v = sheet('mkt').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], seller: String(v[i][2]), key: String(v[i][3]), n: +v[i][4] || 0, price: +v[i][5] || 0, st: String(v[i][6]), n0: +v[i][7] || 0, note: String(v[i][9] || ''), to: String(v[i][10] || '') }); return out; }
function wantRows() { var v = sheet('want').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], buyer: String(v[i][2]), key: String(v[i][3]), n: +v[i][4] || 0, price: +v[i][5] || 0, st: String(v[i][6]), n0: +v[i][7] || 0, note: String(v[i][9] || '') }); return out; }
function wantFind(id) { return wantRows().filter(function (x) { return x.id === String(id); })[0] || null; }
function wantSetSt(x, st, n, note) { var sh = sheet('want'); sh.getRange(x.row, 5).setValue(n); sh.getRange(x.row, 7).setValue(st); sh.getRange(x.row, 9, 1, 2).setValues([[new Date(), safe(note || '')]]); }
function mktFriends(name) { var out = []; socFriendRows().forEach(function (f) { if (f.st === '好友' && (f.a === name || f.b === name)) out.push(f.a === name ? f.b : f.a); }); return out; }
function mktScopeOk(scope, a, b) { if (scope !== 'class') return true; var c1 = socClass(a); return !!c1 && c1 === socClass(b); }
function mktFind(id) { return mktRows().filter(function (x) { return x.id === String(id); })[0] || null; }
function mktSetSt(x, st, n, note) { var sh = sheet('mkt'); sh.getRange(x.row, 5).setValue(n); sh.getRange(x.row, 7).setValue(st); sh.getRange(x.row, 9, 1, 2).setValues([[new Date(), safe(note || '')]]); }
function mktPub(x, ctx, rk, mine) {
  var o = rk[x.seller], u = ctx.U[x.seller] || {}, r = { id: x.id, key: x.key, n: x.n, n0: x.n0, price: x.price, at: dmTime(x.at), sid: u.sid || '', seller: (o && o.d && o.d.ch && o.d.ch.name) || u.cn || '冒險者', cls: o ? o.cls : '', mine: !!mine };
  if (x.to) { var t = rk[x.to], tu = ctx.U[x.to] || {}; r.to = (t && t.d && t.d.ch && t.d.ch.name) || tu.cn || '冒險者'; }
  return r;
}
function wantPub(x, ctx, rk, mine) { var o = rk[x.buyer], u = ctx.U[x.buyer] || {}; return { id: x.id, key: x.key, n: x.n, n0: x.n0, price: x.price, at: dmTime(x.at), sid: u.sid || '', buyer: (o && o.d && o.d.ch && o.d.ch.name) || u.cn || '冒險者', cls: o ? o.cls : '', mine: !!mine }; }
function mboxRows() { var v = sheet('mbox').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], name: String(v[i][2]), kind: String(v[i][3]), key: String(v[i][4]), n: +v[i][5] || 0, note: String(v[i][6] || ''), got: !!v[i][7] }); return out; }
function mboxAdd(name, kind, key, n, note) { sheet('mbox').appendRow([uid(), new Date(), name, kind, key, n, safe(note), '']); mktDrop(name); }
function mtxRows() { var v = sheet('mtx').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ id: String(v[i][0]), at: v[i][1], lid: String(v[i][2]), seller: String(v[i][3]), buyer: String(v[i][4]), key: String(v[i][5]), n: +v[i][6] || 0, price: +v[i][7] || 0, total: +v[i][8] || 0, fee: +v[i][9] || 0, inc: +v[i][10] || 0 }); return out; }
function mktToday(name) { // 今天的交易次數：上架、發布求購、購買、賣給求購
  var td = ymd(new Date()), isTd = function (d) { return d && typeof d.getTime === 'function' && ymd(d) === td; };
  return mktRows().filter(function (x) { return x.seller === name && isTd(x.at); }).length + wantRows().filter(function (x) { return x.buyer === name && isTd(x.at); }).length +
    mtxRows().filter(function (t) { var w = t.lid.indexOf('w:') === 0; return isTd(t.at) && (w ? t.seller === name : t.buyer === name); }).length;
}
function mktBadge(name) { // 首頁紅點：交易信箱裡還沒領的數量＋好友送來、還沒回覆的交易
  var c = txCache(), hit = c && c.get('mb_' + name); if (hit !== null && hit !== undefined && hit !== '') return +hit || 0;
  var n = 0; rows('mbox').forEach(function (r) { if (String(r[2]) === name && !r[7]) n++; });
  mktRows().forEach(function (x) { if (x.to === name && x.st === '販售中') n++; });
  if (c) try { c.put('mb_' + name, String(n), 600); } catch (e) { }
  return n;
}
function mktDrop(names) { var c = txCache(); if (c) try { c.removeAll([].concat(names).map(function (n) { return 'mb_' + n; })); } catch (e) { } }
function mktGone(name) { // 刪除玩家時：他的上架商品下架、交易信箱和背包紀錄刪掉（呼叫的地方已經上鎖）
  mktRows().forEach(function (x) {
    if (x.st !== '販售中') return;
    if (x.seller === name) mktSetSt(x, '已下架', x.n, '玩家帳號已刪除');
    else if (x.to === name) { mktSetSt(x, '已取消', x.n, '對方帳號已刪除'); mboxAdd(x.seller, 'item', x.key, x.n, '好友帳號已刪除，退回物品'); }
  });
  wantRows().forEach(function (x) { if (x.buyer === name && x.st === '求購中') wantSetSt(x, '已下架', x.n, '玩家帳號已刪除'); });
  ['mbox', 'bagw'].forEach(function (k) { var sh = sheet(k), v = sh.getDataRange().getValues(), col = k === 'mbox' ? 2 : 0; for (var i = v.length - 1; i >= 1; i--) if (String(v[i][col]) === name) sh.deleteRow(i + 1); });
}

/* ================= GM 降臨與世界廣播 ================= */
// 雲端沒辦法主動推送，玩家每 1 分鐘 syncCheck 時順便帶回：新的廣播、在線的 GM（隱身的不列出）。
// GM 的名稱、稱號、狀態都存在雲端，只有管理員帳號能改；玩家的角色名稱不能冒充 GM。
var GM_STS = { public: '公開上線', hidden: '隱身模式', event: '活動主持', teach: '教學模式', maint: '維護模式', off: '離線' };
var GM_SHOWN = { public: 1, event: 1, teach: 1, maint: 1 }; // 玩家看得到在線的狀態
var GM_ONLINE_MS = 150000;   // 多久沒有心跳就算離開（syncCheck 每 60 秒一次）
var GM_AWAY_MS = 600000;     // 離開超過 10 分鐘再回來才會再發一次登場通知（重新整理、多個分頁、短暫斷線都不會重複）
var GM_TITLE = '星辰管理者';
var BC_COLORS = ['gold', 'purple', 'blue', 'green', 'red'];
var BC_KINDS = ['gm_on', 'gm_off', 'gm_st', 'maint', 'msg', 'notice', 'reward', 'event', 'shop', 'summon', 'guild', 'boss', 'task'];
var BC_LIVE_MS = 600000;     // 剛登入的玩家：10 分鐘內的廣播還會跳出來
function gmStAll() { return parse(PropertiesService.getScriptProperties().getProperty('GM_ST') || '') || {}; }
function gmStPut(m) { PropertiesService.getScriptProperties().setProperty('GM_ST', JSON.stringify(m)); }
function gmStOf(m, name) { var o = m[name] || {}; return { st: GM_STS[o.st] ? o.st : 'public', disp: o.disp || name, seen: +o.seen || 0, at: +o.at || 0 }; }
function gmText(st, disp) {
  var who = 'GM・' + disp;
  if (st === 'event') return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，正在主持活動，快來參加吧！', 'gold'];
  if (st === 'teach') return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，正在進行教學，一起來學英文吧！', 'blue'];
  if (st === 'maint') return ['🛠 系統維護通知', GM_TITLE + ' ' + disp + ' 即將進行系統維護，請先把進度存好喔！', 'red'];
  return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，歡迎各位冒險者！', 'gold'];
}
function bcAuto(kind, name, disp, title, body, color) { // 系統自動發的廣播（登場、離開、狀態改變）
  var now = new Date();
  var id = uid(); bcSheet().appendRow([id, now, now, kind, safe(title), safe(body), '*', color, 6, true, true, '', true, '有效', name, safe(disp), '']);
  bcDrop();
  try { if (typeof fbBc === 'function') fbBc({ id: id, kind: kind, title: safe(title), body: safe(body), color: color, secs: 6, sound: true, fx: true, at: now, keep: true, gm: safe(disp) }); } catch (e) { } // 即時層
}
function gmBeat(u) { // GM 在遊戲裡的心跳：從不在線變成在線、而且狀態是公開時，發一次登場通知
  var m = gmStAll(), o = gmStOf(m, u.name), now = Date.now();
  var away = now - o.seen > GM_AWAY_MS, shown = o.st === 'public' || o.st === 'event' || o.st === 'teach';
  if (away && shown) {
    return withLock(function () { // 多個分頁同時心跳：上鎖後再確認一次，只會發一次
      m = gmStAll(); o = gmStOf(m, u.name); now = Date.now();
      if (now - o.seen > GM_AWAY_MS) { var t = gmText(o.st, o.disp); bcAuto('gm_on', u.name, o.disp, t[0], t[1], t[2]); }
      m[u.name] = { st: o.st, disp: o.disp, seen: now, at: o.at }; gmStPut(m);
      return gmStOf(m, u.name);
    });
  }
  if (now - o.seen > 30000) { m[u.name] = { st: o.st, disp: o.disp, seen: now, at: o.at }; gmStPut(m); }
  return o;
}
function gmOnline() { // 玩家看得到的在線 GM
  var m = gmStAll(), now = Date.now(), out = [];
  Object.keys(m).forEach(function (n) { var o = gmStOf(m, n); if (GM_SHOWN[o.st] && now - o.seen < GM_ONLINE_MS) out.push({ name: o.disp, title: GM_TITLE, st: o.st }); });
  return out;
}
function bcSheet() { return mktHeadFix('bc'); }
function bcRowsAll() {
  var c = txCache(), hit = c && c.get('bc_rows'); if (hit) { var o = parse(hit); if (o) return o.map(function (x) { x.send = +x.send; return x; }); }
  var v = bcSheet().getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '') {
    var r = v[i];
    out.push({ row: i + 1, id: String(r[0]), at: dmTime(r[1]), send: dmTime(r[2]) || dmTime(r[1]), kind: String(r[3] || 'msg'), title: String(r[4] || ''), body: String(r[5] || ''), to: String(r[6] || '*'),
      color: String(r[7] || 'purple'), secs: +r[8] || 5, sound: r[9] === true || String(r[9]).toUpperCase() === 'TRUE', fx: r[10] === true || String(r[10]).toUpperCase() === 'TRUE',
      rw: parse(String(r[11] || '')) || [], keep: r[12] === true || String(r[12]).toUpperCase() === 'TRUE', st: String(r[13] || '有效'), by: String(r[14] || ''), byName: String(r[15] || ''), mail: String(r[16] || '') });
  }
  if (c) try { var s = JSON.stringify(out.filter(function (x) { return x.send > Date.now() - 31 * 864e5 || x.send > Date.now(); })); if (s.length < 90000) c.put('bc_rows', s, 300); } catch (e) { }
  return out;
}
function bcDrop() { var c = txCache(); if (c) try { c.remove('bc_rows'); } catch (e) { } }
function bcTarget(to) { // '*'、'cls:A班,B班'、'u:帳號1,帳號2'
  to = String(to || '*');
  if (to === '*') return { kind: 'all', list: [] };
  var m = to.match(/^(cls|u):(.*)$/); if (!m) return { kind: 'all', list: [] };
  return { kind: m[1] === 'cls' ? 'cls' : 'users', list: m[2].split(',').filter(String) };
}
function bcFor(x, name, clsOf) { var t = bcTarget(x.to); return t.kind === 'all' || (t.kind === 'users' ? t.list.indexOf(name) >= 0 : t.list.indexOf(clsOf()) >= 0); }
function bcPub(x) { return { id: x.id, kind: x.kind, title: x.title, body: x.body, color: x.color, secs: x.secs, sound: x.sound, fx: x.fx, at: x.send, keep: x.keep, gm: x.byName || '', rw: x.rw.length > 0 }; }
function bcMine(name, since, until) { // 這位玩家在 since～until 之間收到的廣播
  var cls = null, clsOf = function () { if (cls === null) { var c = txCache(), k = 'cls_' + name, h = c && c.get(k); cls = h !== null && h !== undefined ? h : socClass(name); if (c && (h === null || h === undefined)) try { c.put(k, cls, 600); } catch (e) { } } return cls; };
  return bcRowsAll().filter(function (x) { return x.st === '有效' && x.send > since && x.send <= until && bcFor(x, name, clsOf); });
}
function bcDue() { // 到了發送時間、有附獎勵但還沒寄信的廣播：寄出獎勵信（排程的廣播在第一位玩家檢查時寄出）
  var now = Date.now(), need = bcRowsAll().filter(function (x) { return x.st === '有效' && x.rw.length && !x.mail && x.send <= now; });
  if (!need.length) return;
  withLock(function () {
    bcDrop();
    bcRowsAll().filter(function (x) { return x.st === '有效' && x.rw.length && !x.mail && x.send <= Date.now(); }).forEach(function (x) {
      var t = bcTarget(x.to), to = '*';
      if (t.kind === 'users') to = t.list.join(',');
      else if (t.kind === 'cls') to = rankRead().filter(function (o) { return t.list.indexOf(o.cls) >= 0; }).map(function (o) { return o.name; }).join(',');
      var id = to ? uid() : '-', by = x.by ? findUser(x.by) : null;
      if (to) mailAdd([id, to, safe(x.title), safe(x.body), JSON.stringify(x.rw), '', new Date(), by && by.role === 'super' ? safe(gmMailFrom(by.name)) : GM_TITLE + (x.byName ? '・' + x.byName : '')]);
      bcSheet().getRange(x.row, 17).setValue(id);
    });
    bcDrop();
  });
}
function bcSync(u, b) { // syncCheck 帶回去的廣播資料
  var now = Date.now(), at = +b.bcAt || 0, since = at > now - 864e5 ? at - 5000 : now - BC_LIVE_MS; // 多往前 5 秒（玩家端用 id 去掉重複的）
  try { bcDue(); } catch (e) { }
  return { bc: bcMine(u.name, since, now).map(bcPub), bcAt: now, gms: gmOnline() };
}
function bcChannel(name) { // 系統頻道：保留紀錄的廣播（最近 30 天）
  return bcMine(name, Date.now() - 30 * 864e5, Date.now()).filter(function (x) { return x.keep; }).map(bcPub).reverse().slice(0, 60);
}
/* 信件的寄件者：超級GM 用角色資訊卡上的名稱（玩家存檔裡的 zodiac_character_，和畫面同一份資料，規則同 index.html 的 charName）。只看登入的帳號，不收網頁送來的名稱；寄出時寫進信件，之後改名不影響舊信 */
var CHAR_ZH = { explorer: '星際探險家', wizard: '星語法師', cat: '月光小貓', owl: '星塵學者', knight: '星辰騎士', elf: '月光精靈', alchemist: '星砂煉金師', bunny: '星兔信使', dragon: '小星龍', singer: '極光歌姬' }; // 沒有自訂名稱時的角色原名（index.html 的 PRESETS）
function gmMailFrom(name) {
  var c = null, n = ''; try { c = parse(loadSaveSheet(name).data['zodiac_character_' + name]); } catch (e) { }
  if (c && typeof c === 'object') { var pre = (c.kind || c.type) === 'preset'; n = (pre && cleanTxt(c.name, 20).trim()) || (pre && CHAR_ZH[c.id]) || CHAR_ZH.explorer; }
  if (!n) { var r = rows('user').filter(function (x) { return String(x[0]) === String(name); })[0]; n = r ? cleanTxt(r[7], 20).trim() : ''; n = CHAR_ZH[n] || n; } // 存檔暫時讀不到：用上次存檔時記下的角色名稱
  return n || '星語魔法學院'; // 還沒有角色：不能露出登入帳號
}

/* ================= 全服在線人數 ================= */
// 每個分頁有自己的 sessionId，每 15 秒送一次心跳（pres）；60 秒沒收到就算離線。同一個帳號開好幾個分頁或裝置只算一個人。
// 心跳只寫快取（CacheService），不寫試算表；「在線紀錄」表只在累積滿 1 分鐘時更新一次（今天的在線、學習、戰鬥秒數）。
var PR_STS = { on: '在線', study: '英文學習中', battle: '冒險中', shop: '商店購物中', guild: '公會活動中', away: '暫時離開' };
var PR_RANK = { battle: 5, study: 4, shop: 3, guild: 2, on: 1, away: 0 };
var PR_OFF_MS = 60000, PR_MAX_DT = 30000, PR_SUM_SEC = 10;
function prAuth(b) { // 心跳很頻繁：登入檢查先看快取（5 分鐘）
  var c = txCache(), k = 'au_' + b.username, h = c && c.get(k), o = h ? parse(h) : null;
  if (o && b.token && lkFind({ token: o.t, role: o.r }, b.token)) return { name: o.n, role: o.r, sid: o.s || '' };
  var u = auth(b); if (c) try { c.put(k, JSON.stringify({ n: u.name, r: u.role, t: String(u.token || ''), s: u.sid }), 300); } catch (e) { }
  return u;
}
function prDir() { // 全部玩家（不含管理員）給在線名單用的資料，快取 5 分鐘
  var c = txCache(), h = c && c.get('pr_dir'); if (h) { var o = parse(h); if (o) return o; }
  var ctx = socUsers(), rk = {}, d = {}; rankRead().forEach(function (x) { rk[x.name] = x; });
  Object.keys(ctx.U).forEach(function (n) { var u = ctx.U[n], r = rk[n], dd = r ? r.d || {} : {}; d[n] = { sid: u.sid, name: (dd.ch && dd.ch.name) || (gmNameBad(u.cn) ? '冒險者' : u.cn) || '冒險者', lv: r ? r.lv : u.lv, ch: (dd.ch && dd.ch.id) || '', cls: r ? r.cls : '', title: r ? r.title : '' }; });
  if (c) try { c.put('pr_dir', JSON.stringify(d), 300); } catch (e) { }
  return d;
}
function prRecs(names) { var c = txCache(), out = {}; if (!c || !names.length) return out; try { var h = c.getAll(names.map(function (n) { return 'pr_' + n; })); names.forEach(function (n) { var o = parse(h['pr_' + n] || ''); if (o) out[n] = o; }); } catch (e) { } return out; }
function prLive(r, now) { var ss = (r && r.ss) || {}, best = null; Object.keys(ss).forEach(function (s) { var x = ss[s]; if (now - x.at <= PR_OFF_MS && (!best || PR_RANK[x.st] > PR_RANK[best])) best = x.st; }); return best; } // 這位玩家目前的狀態（離線回傳 null）
function prSummary(force) { // 在線人數（快取 10 秒）；順便記錄歷史最高在線
  var c = txCache(), h = !force && c && c.get('pr_sum'); if (h) { var o = parse(h); if (o) return o; }
  var dir = prDir(), names = Object.keys(dir), R = prRecs(names), now = Date.now(), on = [], props = PropertiesService.getScriptProperties();
  names.forEach(function (n) { var s = prLive(R[n], now); if (s) on.push({ n: n, st: s, pub: R[n].pub !== false }); });
  var peak = parse(props.getProperty('PR_PEAK') || '') || { n: 0, at: 0 }, td = ymd(new Date()), pd = parse(props.getProperty('PR_PEAK_D') || '') || {};
  if (on.length > peak.n) { peak = { n: on.length, at: now }; props.setProperty('PR_PEAK', JSON.stringify(peak)); }
  if (pd.d !== td || on.length > (pd.n || 0)) { pd = { d: td, n: Math.max(on.length, pd.d === td ? pd.n || 0 : 0), at: pd.d === td && on.length <= pd.n ? pd.at : now }; props.setProperty('PR_PEAK_D', JSON.stringify(pd)); }
  var sum = { n: on.length, reg: names.length, on: on, peak: peak, peakDay: pd, at: now };
  if (c) try { c.put('pr_sum', JSON.stringify(sum), PR_SUM_SEC); } catch (e) { }
  return sum;
}
function prDayRow(td, name) {
  var v = sheet('onl').getDataRange().getValues();
  for (var i = v.length - 1; i >= 1; i--) if (dstr(v[i][0]) === td && String(v[i][1]) === name) return { row: i + 1, acc: { on: +v[i][2] || 0, study: +v[i][3] || 0, battle: +v[i][4] || 0 } };
  return null;
}
function prFlush(name, r) { // 把今天累積的秒數寫進「在線紀錄」
  withLock(function () {
    var sh = sheet('onl'), vals = [r.day, name, Math.round(r.acc.on), Math.round(r.acc.study), Math.round(r.acc.battle), r.la ? new Date(r.la) : '', PR_STS[r.ust] || '', new Date()];
    if (!r.row) { var x = prDayRow(r.day, name); r.row = x ? x.row : 0; }
    if (r.row) sh.getRange(r.row, 1, 1, vals.length).setValues([vals]); else { sh.appendRow(vals); r.row = sh.getLastRow(); }
  });
  r.fl = { on: r.acc.on, study: r.acc.study, battle: r.acc.battle };
}
function prBeat(u, b) { // 一次心跳：更新這個分頁的狀態、累積今天的時間
  var c = txCache(); if (!c) return;
  var k = 'pr_' + u.name, r = parse(c.get(k) || '') || { ss: {} }, now = Date.now(), td = ymd(new Date()), sid = String(b.sid || 'x').replace(/[^\w-]/g, '').slice(0, 40) || 'x';
  var was = prLive(r, now), wasPub = r.pub;
  if (r.day !== td) r = { ss: r.ss || {}, pub: r.pub, la: r.la || 0, last: 0, ust: r.ust, day: td };
  if (!r.acc) { var x = prDayRow(td, u.name); r.acc = x ? x.acc : { on: 0, study: 0, battle: 0 }; r.fl = { on: r.acc.on, study: r.acc.study, battle: r.acc.battle }; r.row = x ? x.row : 0; }
  Object.keys(r.ss).forEach(function (s) { if (now - r.ss[s].at > PR_OFF_MS) delete r.ss[s]; });
  var ct = +b.ct || 0, gone = r.gone || {}; Object.keys(gone).forEach(function (s) { if (now - gone[s].at > 120000) delete gone[s]; }); r.gone = gone;
  if (b.off) { delete r.ss[sid]; gone[sid] = { ct: ct, at: now }; }
  else if (gone[sid] && ct && ct <= gone[sid].ct) { } // 比「離開」還早送出、卻比較晚到的心跳：不要把關掉的分頁加回來
  else {
    var st = PR_STS[b.st] ? b.st : 'on', dt = r.last && now - r.last <= PR_OFF_MS ? Math.min(now - r.last, PR_MAX_DT) / 1000 : 0; // 好幾個分頁一起心跳也只算一次時間
    if (dt > 0) { r.acc.on += dt; if (r.ust === 'study') r.acc.study += dt; if (r.ust === 'battle') r.acc.battle += dt; }
    r.ss[sid] = { at: now, st: st }; r.last = now; socSeen(u.name); r.pub = b.pub !== false; if (st !== 'away') r.la = now;
    r.ust = prLive(r, now);
  }
  var now2 = prLive(r, now);
  if (b.off || (r.acc.on - r.fl.on) >= 60) try { prFlush(u.name, r); } catch (e) { }
  try { c.put(k, JSON.stringify(r), 21600); if (!was !== !now2 || (!b.off && wasPub !== r.pub)) c.remove('pr_sum'); } catch (e) { }
}
