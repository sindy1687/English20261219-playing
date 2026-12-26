/* GM 管理中心：公會管理（gm.html）。權限與檢查都在 GAS/星語公會.gs 的 adminGuild，這裡只是畫面。 */
(function () {
  'use strict';
  var ROLE = { leader: '會長', vice: '副會長', elder: '長老', member: '一般成員' }, ST = { ok: '正常', stop: '已停權', pay: '建立未完成', gone: '已解散' };
  var B, call, toast, s = { j: null, g: null, q: '', out: '', busy: false };
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function when(t) { return t ? new Date(t).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '—'; }
  function paint(body, api, tip) { body.innerHTML = '<div class="ga-root"></div>'; B = body.firstChild; call = api; toast = tip; B.onclick = click; B.onsubmit = submit; B.oninput = function (e) { if (e.target.classList.contains('ga-q')) { s.q = e.target.value; rows(); } }; s.g = null; s.out = ''; load(); }
  function ask(op, d) { return call('adminGuild', Object.assign({ op: op }, d || {})); }
  function fail(e) { B.innerHTML = '<p class="tc-err">⚠️ ' + esc(/未知的動作/.test(e.message) ? 'Apps Script 的「星語公會」還是舊版：請貼上最新的 GAS/星語公會.gs，再部署新版本' : e.message) + '</p><button class="tc-btn ghost" data-a="re">↻ 重新整理</button>'; }
  function load() { B.innerHTML = '<p class="tc-wait">讀取公會資料中…</p>'; return ask('get').then(function (j) { s.j = j; draw(); }).catch(fail); }
  function openG(id) { B.innerHTML = '<p class="tc-wait">讀取公會資料中…</p>'; return ask('info', { gid: id }).then(function (j) { s.g = j; draw(); }).catch(fail); }
  function draw() { if (!B.isConnected) return; B.innerHTML = s.g ? detail() : list(); if (!s.g) rows(); }
  function inp(k, lab, v, w, x) { return '<label>' + lab + ' <input class="gm-mq" name="' + k + '" value="' + esc(v) + '" style="width:' + (w || 90) + 'px" ' + (x || 'type="number" min="0"') + '></label>'; }

  function list() {
    var j = s.j, C = j.cfg, live = j.mode === 'live', ok = j.list.filter(function (g) { return g.st === 'ok'; });
    return '<div class="tc-bar"><b>' + (live ? '🟢 正式模式：全部玩家可以使用' : '🧪 測試模式：只有名單裡的帳號可以使用') + '</b><span style="flex:1"></span><button class="tc-btn ghost gm-sm" data-a="re">↻ 重新整理</button><button class="tc-btn ghost gm-sm" data-a="check">🔌 檢查連線</button><button class="tc-btn ghost gm-sm" data-a="test">🧪 自我測試</button></div>' +
      (s.out ? '<div class="tc-tip" style="white-space:pre-wrap">' + esc(s.out) + '</div>' : '') +
      (j.err ? '<p class="tc-err">⚠️ ' + esc(j.err) + '</p>' : '') +
      '<section class="tc-sec"><h5>🏰 公會列表（' + ok.length + ' 個公會、' + fmt(ok.reduce(function (a, g) { return a + g.n; }, 0)) + ' 位成員）</h5><div class="tc-bar"><input class="gm-mq ga-q" placeholder="搜尋名稱、編號、會長" value="' + esc(s.q) + '"></div><div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>編號</th><th>公會</th><th>會長</th><th>等級</th><th>成員</th><th>資金</th><th>狀態</th><th>建立時間</th><th></th></tr></thead><tbody class="ga-rows"></tbody></table></div></section>' +
      '<form class="tc-sec" data-f="cfg"><h5>⚙️ 開放條件</h5><div class="tc-bar" style="flex-wrap:wrap"><label class="gm-ck"><input type="checkbox" name="on"' + (C.on ? ' checked' : '') + '> 開放公會系統</label>' + inp('minJoin', '加入等級', C.minJoin, 70) + inp('minCreate', '建立等級', C.minCreate, 70) + inp('cost', '建立費用（金幣）', C.cost, 110) + inp('coolH', '退出冷卻（小時）', C.coolH, 70) + '<button class="tc-btn">💾 儲存</button></div></form>' +
      '<form class="tc-sec" data-f="testers"><h5>🧪 測試名單</h5><div class="tc-bar"><input class="gm-mq" name="t" style="flex:1" value="' + esc(j.testers) + '" placeholder="玩家帳號，用逗號分開；* ＝全部玩家"><button class="tc-btn">💾 儲存</button></div></form>' +
      '<section class="tc-sec"><h5>🚦 模式</h5><p class="tc-tip">測試模式建立公會不扣金幣，資料和正式模式分開，切換時不會互相帶過去。</p><button class="tc-btn ' + (live ? 'ghost' : '') + '" data-a="mode">' + (live ? '切回測試模式' : '🟢 切換成正式模式') + '</button></section>' +
      '<form class="tc-sec" data-f="cool"><h5>⏳ 解除玩家的退出冷卻</h5><div class="tc-bar"><input class="gm-mq" name="name" placeholder="玩家帳號或星語 ID" required><button class="tc-btn ghost">解除冷卻</button></div></form>';
  }
  function rows() {
    var q = s.q.trim().toLowerCase(), L = s.j.list.filter(function (g) { return !q || (g.name + ' ' + g.gid + ' ' + g.lead).toLowerCase().indexOf(q) >= 0; });
    B.querySelector('.ga-rows').innerHTML = L.length ? L.map(function (g) { return '<tr' + (g.st === 'ok' ? '' : ' class="off"') + '><td>' + g.gid + '</td><td><b>' + esc(g.name) + '</b>' + (g.cert ? ' <small>🏅 官方認證</small>' : '') + '</td><td>' + esc(g.lead) + '</td><td>Lv.' + g.lv + '</td><td>' + g.n + ' / ' + g.cap + '</td><td>' + fmt(g.fund) + '</td><td>' + (ST[g.st] || esc(g.st)) + '</td><td><small>' + when(g.at) + '</small></td><td><button class="tc-btn ghost gm-sm" data-a="open" data-gid="' + g.gid + '">管理</button></td></tr>'; }).join('') : '<tr><td colspan="9">' + (q ? '找不到符合的公會' : '還沒有公會') + '</td></tr>';
  }
  function detail() {
    var g = s.g.g, on = g.st === 'ok' || g.st === 'stop', h = '<div class="tc-bar"><button class="tc-btn ghost gm-sm" data-a="back">‹ 回到列表</button><b>' + esc(g.name) + '（' + g.gid + '）　' + (ST[g.st] || '') + (g.cert ? '　🏅 官方認證' : '') + '</b></div>';
    if (on) h += '<form class="tc-sec" data-f="set"><h5>⚙️ 公會資料</h5><div class="tc-bar" style="flex-wrap:wrap">' + inp('name', '名稱', g.name, 170, 'maxlength="12"') + inp('lv', '等級', g.lv, 60, 'type="number" min="1" max="20"') + inp('exp', '目前經驗' + (g.need ? '（升級需 ' + fmt(g.need) + '）' : ''), g.exp, 100) + inp('fund', '公會資金', g.fund, 110) + '</div>' +
      '<p><label>介紹<textarea class="gm-mq" name="desc" maxlength="100" rows="2" style="width:100%;height:auto;box-sizing:border-box">' + esc(g.desc) + '</textarea></label></p><p><label>公告<textarea class="gm-mq" name="notice" maxlength="200" rows="3" style="width:100%;height:auto;box-sizing:border-box">' + esc(g.notice) + '</textarea></label></p><div class="tc-bar"><input class="gm-mq" name="reason" placeholder="修改原因（必填）" required style="flex:1"><button class="tc-btn">💾 儲存修改</button></div></form>';
    h += '<section class="tc-sec"><h5>👥 成員（' + s.g.mem.length + '）</h5><div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>星語 ID</th><th>帳號</th><th>角色</th><th>班級</th><th>等級</th><th>戰力</th><th>總貢獻</th><th>職位</th><th></th></tr></thead><tbody>' + (s.g.mem.length ? s.g.mem.map(function (m) {
      return '<tr><td>' + m.uid + '</td><td>' + (esc(m.name) || '（帳號已刪除）') + '</td><td>' + esc(m.cn) + '</td><td>' + esc(m.cls) + '</td><td>' + m.lv + '</td><td>' + fmt(m.pw) + '</td><td>' + fmt(m.total) + '</td><td>' + (m.role === 'leader' || !on ? ROLE[m.role] : '<select class="gm-mq ga-role" data-uid="' + m.uid + '">' + Object.keys(ROLE).map(function (r) { return '<option value="' + r + '"' + (r === m.role ? ' selected' : '') + '>' + ROLE[r] + '</option>'; }).join('') + '</select>') + '</td><td>' + (m.role === 'leader' || !on ? '' : '<button class="tc-btn ghost gm-sm" data-a="role" data-uid="' + m.uid + '">套用職位</button> <button class="tc-btn ghost gm-sm" data-a="kick" data-uid="' + m.uid + '">移除</button>') + '</td></tr>';
    }).join('') : '<tr><td colspan="9">沒有成員</td></tr>') + '</tbody></table></div></section>';
    if (on) h += '<section class="tc-sec"><h5>🏅 官方認證章</h5><p class="tc-tip">' + (g.cert ? '頒發時間：' + when(g.certAt) : '頒發後，公會大廳、公會列表和排行榜的公會名稱旁邊會出現認證章。') + '</p><div class="tc-bar" style="flex-wrap:wrap">' + [1, 2, 3, 4, 5].map(function (k) { return '<label class="gm-ck" style="padding:8px;border-radius:12px;background:#3a1f72;color:#fff;cursor:pointer"><input type="radio" name="ck" value="' + k + '"' + (k === (g.cert || 1) ? ' checked' : '') + '><img src="assets/guild/guild-cert-0' + k + '.webp" alt="第 ' + k + ' 款" width="72" height="72"></label>'; }).join('') + '</div><div class="tc-bar"><button class="tc-btn" data-a="cert">' + (g.cert ? '更換款式' : '🏅 頒發認證章') + '</button>' + (g.cert ? '<button class="tc-btn ghost" data-a="uncert">收回認證章</button>' : '') + '</div></section>';
    if (on) h += '<section class="tc-sec"><h5>⚠️ 停權與解散</h5><p class="tc-tip">停權後公會不會出現在列表，成員也不能使用公會，資料會保留。</p><div class="tc-bar"><button class="tc-btn ghost" data-a="' + (g.st === 'stop' ? 'resume' : 'stop') + '">' + (g.st === 'stop' ? '▶ 解除停權' : '⏸ 停權公會') + '</button><button class="tc-btn ghost" data-a="dissolve">🗑 強制解散</button></div></section>';
    return h + '<section class="tc-sec"><h5>📜 公會紀錄（最近 60 筆）</h5><div class="tc-table-wrap"><table class="tc-table"><tbody>' + (s.g.logs.length ? s.g.logs.map(function (x) { return '<tr><td><small>' + when(x.t) + '</small></td><td>' + esc(x.who) + '</td><td>' + esc(x.txt) + '</td></tr>'; }).join('') : '<tr><td>沒有紀錄</td></tr>') + '</tbody></table></div></section>';
  }
  function why(t) { var r = prompt(t + '\n請輸入原因（會寫進操作紀錄）：'); if (r === null) return null; r = r.trim(); if (!r) { toast('要填寫原因'); return null; } return r; }
  function run(op, d, msg) { // 送出期間不能重複按
    if (s.busy) return; s.busy = true;
    return ask(op, d).then(function (j) { toast('✅ ' + msg); if (!s.g) return load(); return openG(s.g.g.gid).then(function () { return ask('get').then(function (k) { s.j = k; }); }); }).catch(function (e) { toast('⚠️ ' + e.message); }).then(function () { s.busy = false; });
  }
  function submit(e) {
    var f = e.target, v = function (k) { return f.elements[k].value; }; e.preventDefault();
    switch (f.dataset.f) {
      case 'cfg': var r = why('修改公會開放條件'); return r && run('cfg', { cfg: { on: f.elements.on.checked, minJoin: +v('minJoin'), minCreate: +v('minCreate'), cost: +v('cost'), coolH: +v('coolH') }, reason: r }, '開放條件已儲存');
      case 'testers': return run('testers', { t: v('t') }, '測試名單已儲存');
      case 'cool': return run('cool', { name: v('name').trim() }, '已解除冷卻');
      case 'set': return run('set', { gid: s.g.g.gid, reason: v('reason'), v: { name: v('name'), lv: +v('lv'), exp: +v('exp'), fund: +v('fund'), desc: v('desc'), notice: v('notice') } }, '公會資料已儲存');
    }
  }
  function click(e) {
    var t = e.target.closest('[data-a]'); if (!t || s.busy) return; var a = t.dataset.a, gid = s.g && s.g.g.gid, id = t.dataset.uid, m = id && s.g.mem.filter(function (x) { return x.uid === id; })[0], r;
    if (a === 're') { s.g = null; return load(); } if (a === 'back') { s.g = null; return draw(); } if (a === 'open') return openG(t.dataset.gid);
    if (a === 'check' || a === 'test') { s.busy = true; t.disabled = true; t.textContent = '執行中…'; return ask(a).then(function (j) { s.out = j.out.join('\n'); }).catch(function (x) { s.out = '⚠️ ' + x.message; }).then(function () { s.busy = false; draw(); }); }
    if (a === 'mode') { var live = s.j.mode === 'live'; return confirm(live ? '切回測試模式？\n一般玩家會暫時不能使用公會，正式資料會保留。' : '切換成正式模式？\n全部玩家都能使用公會，建立公會會扣 ' + fmt(s.j.cfg.cost) + ' 金幣。') && run('mode', { live: !live }, live ? '已切回測試模式' : '已切換成正式模式'); }
    if (a === 'role') { var to = B.querySelector('.ga-role[data-uid="' + id + '"]').value; if (to === m.role) return toast('職位沒有改變'); r = why('把 ' + m.cn + ' 設為' + ROLE[to]); return r && run('role', { gid: gid, uid: id, to: to, reason: r }, '職位已修改'); }
    if (a === 'kick') { r = why('把 ' + m.cn + ' 移出公會'); return r && run('kick', { gid: gid, uid: id, reason: r }, '已移出公會'); }
    if (a === 'stop' || a === 'resume') { r = why(a === 'stop' ? '停權這個公會' : '解除停權'); return r && run('stop', { gid: gid, on: a === 'stop', reason: r }, a === 'stop' ? '公會已停權' : '已解除停權'); }
    if (a === 'cert' || a === 'uncert') { var ck = +B.querySelector('[name=ck]:checked').value, had = s.g.g.cert, w = a === 'uncert' ? '收回' : had ? '更換' : '頒發'; if (a === 'cert' && ck === had) return toast('請先選另一款認證章'); r = why(w + '官方認證章'); return r && run('cert', { gid: gid, on: a === 'cert', k: ck, reason: r }, '已' + w + '認證章'); }
    if (a === 'dissolve') { var n = prompt('強制解散後不能復原。\n請輸入公會名稱「' + s.g.g.name + '」確認：'); if (n === null) return; if (n.trim() !== s.g.g.name) return toast('公會名稱不一樣，沒有解散'); r = why('強制解散公會'); return r && run('dissolve', { gid: gid, reason: r }, '公會已解散'); }
  }
  window.GuildAdmin = { paint: paint };
})();
