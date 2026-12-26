/* 星語大陸：任務、商店、隊伍、聊天、設定。這裡只顯示和送出「想做什麼」，能不能做都由伺服器決定。 */
(function () {
  'use strict';
  var A = window.AW, D = A.data, N = A.net, U = A.ui, $ = function (s) { return document.querySelector(s); }, esc = U.esc, q = null, team = null, inv = null, invT = 0, chat = { mode: 'off', L: [], c: 0, who: '' }, shop = { t: 'buy', k: '', n: 1 }, claim = { b: 0, t: '' }, hush = {}, near = '', PH = false;
  try { hush = JSON.parse(localStorage.getItem('aw_hush') || '{}') || {}; } catch (e) { }
  function count(k) { return U.bag().bag.reduce(function (n, x) { return n + (x[0] === k ? x[1] : 0); }, 0); }
  function btn(p, v, t, c, off) { return '<button data-p="' + p + '" data-v="' + esc(v) + '"' + (c ? ' class="' + c + '"' : '') + (off ? ' disabled' : '') + '>' + t + '</button>'; }
  function gold(n) { return '<i class="coin"><img src="img/gold.webp" alt="晨星幣">' + n + '</i>'; }
  function rw(r) { return '<p class="rw">獎勵　EXP ' + r.exp + '　' + gold(r.gold) + (r.items || []).map(function (x) { return '　<img src="img/i-' + x[0] + '.webp" alt=""> ' + D.ITEMS[x[0]].name + (x[1] > 1 ? ' ×' + x[1] : ''); }).join('') + '</p>'; }
  /* ---------- 任務 ---------- */
  function cur() { return q && D.QUESTS[q.i]; }
  function goal(x) { if (x.kill) return { t: '打倒' + D.MOBS[x.kill[0]].name, n: q.on ? q.n : 0, m: x.kill[1] }; if (x.item) return { t: '收集' + D.ITEMS[x.item[0]].name, n: Math.min(x.item[1], count(x.item[0])), m: x.item[1] }; return { t: '到達' + A.maps[x.map].name, n: A.map.id === x.map ? 1 : 0, m: 1 }; }
  function bar(n, m) { return '<span class="pb"><u style="width:' + Math.min(100, n / m * 100) + '%"></u><em>' + n + ' / ' + m + '</em></span>'; }
  function mainQ(at) { // at：正在和誰說話
    var x = cur(), me = U.me(); if (!q || !me) return ''; if (!x) return '<div class="card"><b>主線任務</b><p>目前的主線任務都完成了！</p></div>'; var g = goal(x), done = q.on && g.n >= g.m, who = D.NPCS[x.npc].name;
    return '<div class="card"><b>主線任務 ' + (q.i + 1) + '　' + x.name + '</b><p>' + x.text + '</p>' + (q.on ? '<p class="gl">' + g.t + bar(g.n, g.m) + '</p>' : '') + rw(x.rw) + (at === x.npc ? me.lv < x.lv && !q.on ? '<p>' + x.lv + ' 級才能接這個任務。</p>' : btn('qt', '', q.on ? done ? '完成任務' : '還沒完成' : '接受任務', 'go', q.on && !done) : '<p class="hint">' + (q.on ? done ? '完成了！回去找' + who + '。' : '完成後回去找' + who + '。' : (me.lv < x.lv ? x.lv + ' 級後，' : '') + '找' + who + '接任務。') + '</p>') + '</div>';
  }
  function dayDone() { return !!q && q.day.q.every(function (x) { return x[4]; }); }
  function quests() {
    if (!q) return '<p>讀取中…</p>'; var r = D.dailyRw(U.me().lv);
    return '<div class="list">' + mainQ('') + '<div class="card"><b>每日任務</b>' + q.day.q.map(function (x, i) { return '<p class="gl">' + D.dailyName(x) + bar(x[3], x[2]) + (x[4] ? '<span class="ok">已領取</span>' : btn('qd', i, '領取', 'go', x[3] < x[2])) + '</p>'; }).join('') + rw(r) + '</div>' +
      '<div class="card"><b>學院獎勵</b><p>每天領完 3 項每日任務，可以得到學院金幣；第一次升到 5、10、15、20、25、30 級也有。獎勵寄到星語信箱。</p>' + (A.bonus ? '<p>今天的學習加成：經驗 +' + A.bonus * 5 + '%</p>' : '<p>今天每完成並領取一項學院的每日學習任務，下次進入時經驗 +5%（最多 25%）。</p>') + btn('aw', '', claim.b ? '確認中…' : '領取學院獎勵', 'go', claim.b) + (claim.t ? '<p class="hint" role="status">' + esc(claim.t) + '</p>' : '') + '</div></div>';
  }
  function take() { if (claim.b) return; claim = { b: 1, t: '' }; U.show(); N.claim().then(function (j) { claim = { b: 0, t: j.message }; }, function (e) { claim = { b: 0, t: e.message }; }).then(function () { if (U.tab() === 'quest') U.show(); }); }
  function track() { var x = cur(), h = ''; if (q && x && q.on) { var g = goal(x); h = '<b>' + x.name + '</b>' + g.t + ' ' + g.n + ' / ' + g.m; } $('#track').innerHTML = h; $('#track').hidden = !h; if (A.scene.marks) { var o = {}; if (x && q && U.me()) { if (!q.on) { if (U.me().lv >= x.lv) o[x.npc] = '!'; } else { var k = goal(x); if (k.n >= k.m) o[x.npc] = '?'; } } A.scene.marks(o); } }
  /* ---------- 人物與商店 ---------- */
  function npc() { return (A.map.npcs || []).filter(function (n) { return n.id === near; })[0]; }
  function talk() {
    var n = npc(); if (!n) return '<p>走到人物旁邊再說話。</p>'; var x = D.NPCS[n.id], c = cur(), h = '<div class="list"><p class="say">' + x.hello + '</p>' + (c && c.npc === n.id ? mainQ(n.id) : '');
    if (n.shop) { var buy = shop.t === 'buy', L = buy ? n.shop : U.bag().bag.map(function (y) { return y[0]; }).filter(function (k, i, a) { return a.indexOf(k) === i; }); if (L.indexOf(shop.k) < 0) shop.k = ''; var d = D.ITEMS[shop.k], max = !d ? 0 : buy ? d.type === 'use' ? 50 : 1 : count(shop.k); shop.n = Math.max(1, Math.min(shop.n, max || 1)); var pr = d ? buy ? d.price : D.sell(shop.k) : 0;
      h += '<div class="card"><div class="seg">' + btn('st', 'buy', '購買', buy ? 'on' : '') + btn('st', 'sell', '賣出', buy ? '' : 'on') + gold(U.bag().gold) + '</div><div class="grid">' + L.map(function (k) { return '<button data-p="sk2" data-v="' + k + '"' + (shop.k === k ? ' class="on"' : '') + ' aria-label="' + D.ITEMS[k].name + '"><img src="img/i-' + k + '.webp" alt=""><small>' + (buy ? D.ITEMS[k].price : count(k)) + '</small></button>'; }).join('') + '</div>' + (L.length ? '' : '<p>背包是空的。</p>') + (d ? '<p><b>' + d.name + '</b> ' + d.desc + '</p><div class="seg">' + (max > 1 ? btn('sn', -1, '－', 'sq') + '<b class="num">' + shop.n + '</b>' + btn('sn', 1, '＋', 'sq') + btn('sn', 10, '＋10', 'sq') + (buy ? '' : btn('sn', 999, '全部', 'sq')) : '') + btn('sgo', '', (buy ? '購買 ' : '賣出 ') + gold(pr * shop.n), 'go', buy && U.bag().gold < pr * shop.n) + '</div>' : '') + '</div>'; }
    return h + '</div>';
  }
  /* ---------- 隊伍 ---------- */
  function mine() { return A.uid; }
  function squad() {
    var h = '<div class="list"><div class="card"><b>我的隊伍' + (team ? ' ' + team.m.length + ' / ' + D.TEAM : '') + '</b>' + (team ? team.m.map(function (m) { return '<p class="mb"><img src="../games/shared/img/char-' + esc(m.ch) + '.webp" alt=""><span><b>' + (m.uid === team.lead ? '隊長 ' : '') + esc(m.n) + '</b>' + (m.on ? 'Lv.' + m.lv + '　' + esc(m.map) : '離線') + '</span>' + (team.lead === mine() && m.uid !== mine() ? btn('gk', m.uid, '請離', '') : '') + '</p>'; }).join('') + btn('gl', '', '離開隊伍', '') : '<p>邀請附近的玩家組隊，最多 4 人。同隊在附近一起打怪，會平分經驗和晨星幣，每多一人加成 10%。</p>') + '</div>', L = [];
    if (A.room && A.room.state.players) A.room.state.players.forEach(function (p, k) { if (k !== A.room.sessionId && p.on !== false && !(team && team.m.some(function (m) { return m.uid === p.u; }))) L.push([k, p]); }); var can = !team || team.lead === mine() && team.m.length < D.TEAM;
    return h + '<div class="card"><b>這張地圖的玩家</b>' + (L.map(function (x) { return '<p class="mb"><img src="../games/shared/img/char-' + esc(x[1].ch) + '.webp" alt=""><span><b>' + esc(x[1].n) + '</b>Lv.' + x[1].lv + '</span>' + (can ? btn('gi', x[0], '邀請', 'go') : '') + '</p>'; }).join('') || '<p>目前沒有其他玩家。</p>') + '</div></div>';
  }
  function hudTeam() { var b = $('#team'); b.hidden = !team; if (team) b.innerHTML = team.m.filter(function (m) { return m.uid !== mine(); }).map(function (m) { return '<p' + (m.on ? '' : ' class="off"') + '><b>' + esc(m.n) + '</b><i class="bar hp"><u style="width:' + (m.on ? m.hp : 0) + '%"></u></i></p>'; }).join(''); if (A.scene.mates) A.scene.mates(team ? team.m.map(function (m) { return m.uid; }) : []); }
  function ask() { var b = $('#inv'); b.hidden = !inv; if (inv) b.innerHTML = '<p><b>' + esc(inv.n) + '</b> 邀請你組隊</p><button data-a="iy" class="go">加入</button><button data-a="in">不要</button>'; }
  /* ---------- 聊天：最新的在最上面，手機鍵盤打開時也看得到 ---------- */
  function lines() { return chat.L.filter(function (m) { return !hush[m.u]; }); }
  function msgs() { var L = lines().slice().reverse(); return L.map(function (m) { var me = m.u === mine(); return '<div class="ms' + (m.c ? ' tm' : '') + '">' + (me ? '<b>' + esc(m.n) + '</b>' : '<button data-p="cw" data-v="' + m.id + '" title="檢舉或不看這個人">' + esc(m.n) + '</button>') + '<span>' + esc(m.t) + '</span>' + (chat.who === m.id ? '<div class="seg">' + btn('cr', m.id, '檢舉這句話', '') + btn('ch', m.u, '不看這個人', '') + '</div>' : '') + '</div>'; }).join('') || '<p>還沒有訊息。</p>'; }
  var OFF = '現在不能聊天。可能是上課時段，或老師關閉了聊天。';
  function talks() {
    var off = chat.mode === 'off', n = Object.keys(hush).length; if (chat.c && !team) chat.c = 0;
    return '<div class="seg">' + btn('cc', 0, '地圖', chat.c ? '' : 'on') + btn('cc', 1, '隊伍', chat.c ? 'on' : '', !team) + (off ? '' : btn('cp', '', '快捷訊息', PH || chat.mode === 'phrase' ? 'on' : '')) + '</div>' + (off ? '<p class="hint">' + OFF + '</p>' : (chat.mode === 'free' ? '<form class="seg" id="sayf"><input id="sayi" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="不要留電話、帳號或地址" aria-label="聊天內容"><button class="go">送出</button></form>' : '') + (PH || chat.mode === 'phrase' ? '<div class="ph">' + D.PHRASES.map(function (p, i) { return btn('cs', i, p[0] + '<br>' + p[1], ''); }).join('') + '</div>' : '')) + '<div class="list msgs">' + msgs() + '</div>' + (n ? btn('cz', '', '重新顯示不看的 ' + n + ' 人', '') : '');
  }
  function redraw() { var L = lines().slice(-3), t = Date.now(); $('#log').innerHTML = L.filter(function (m) { return t - m.at < 15000; }).map(function (m) { return '<span' + (m.c ? ' class="tm"' : '') + '><b>' + esc(m.n) + '</b> ' + esc(m.t) + '</span>'; }).join('') || '<span class="em">聊天</span>'; var b = $('#panel .msgs'); if (b && U.tab() === 'chat' && !$('#panel').hidden) b.innerHTML = msgs(); }
  function send(t) { t = t.trim(); if (!t) return; N.send('m', { c: chat.c, t: t }); }
  document.addEventListener('submit', function (e) { if (e.target.id !== 'sayf') return; e.preventDefault(); var i = $('#sayi'); send(i.value); i.value = ''; i.focus(); });
  /* ---------- 設定 ---------- */
  function sets() { var V = A.snd.vol, row = function (k, t) { return '<div class="gl">' + t + '<div class="seg">' + ['關', '小', '中', '大'].map(function (x, i) { return btn('v-' + k, i, x, V[k] === i ? 'on' : ''); }).join('') + '</div></div>'; }; return '<div class="list"><div class="card"><b>聲音</b>' + row('bgm', '音樂') + row('sfx', '音效') + '</div><div class="card"><b>操作</b><p>方向鍵移動，空白鍵跳，X 攻擊，Z 撿東西，1～6 快捷欄。</p><p>站在人物或傳送門前按 ↑。↓＋跳 可以穿下平台。</p><p>I 背包，Q 任務，P 隊伍，Enter 聊天。</p></div></div>'; }
  U.tabs({ quest: ['任務', quests], team: ['隊伍', squad], chat: ['聊天', talks], set: ['設定', sets], npc: ['', talk] });
  U.pick(function (p, v) {
    if (p === 'qt') N.send('qt'); else if (p === 'qd') N.send('qd', +v); else if (p === 'aw') return take(); else if (p === 'st') { shop.t = v; shop.k = ''; shop.n = 1; } else if (p === 'sk2') { shop.k = v; shop.n = 1; } else if (p === 'sn') shop.n = Math.max(1, shop.n + +v); else if (p === 'sgo') { N.send(shop.t === 'buy' ? 'sb' : 'ss', [shop.k, shop.n]); }
    else if (p === 'gi') N.send('gi', v); else if (p === 'gk') N.send('gk', v); else if (p === 'gl') N.send('gl'); else if (p === 'cc') chat.c = +v; else if (p === 'cp') PH = !PH; else if (p === 'cs') { N.send('m', { c: chat.c, p: +v }); return; } else if (p === 'cw') { chat.who = chat.who === +v ? '' : +v; redraw(); return; } else if (p === 'cr') { N.send('rp', +v); chat.who = ''; redraw(); return; } else if (p === 'ch' || p === 'cz') { if (p === 'ch') hush[v] = 1; else hush = {}; try { localStorage.setItem('aw_hush', JSON.stringify(hush)); } catch (e) { } redraw(); } else if (/^v-/.test(p)) A.snd.set(p.slice(2), +v); else return; U.show();
  });
  /* ---------- 站在人物旁邊 ---------- */
  setInterval(function () { var m = N.me(), n = m && A.map.npcs && A.map.npcs.filter(function (x) { return Math.abs(x.x - m.x) < 80 && Math.abs(x.y - m.y) < 30; }).sort(function (a, b) { return Math.abs(a.x - m.x) - Math.abs(b.x - m.x); })[0], k = n ? n.id : ''; if (k === near) return; near = k; var b = $('#talk'); b.hidden = !k; if (k) b.textContent = '和' + D.NPCS[k].name + '說話'; else if (U.tab() === 'npc') U.panel(false); }, 150); setInterval(redraw, 3000);
  A.more = { talk: function () { if (!near) return false; shop.k = ''; U.open('npc'); return true; }, name: function () { return near ? D.NPCS[near].name : ''; }, act: function (a) { if (a === 'talk') A.more.talk(); if (a === 'iy' || a === 'in') { N.send('ga', a === 'iy'); inv = null; ask(); } if (a === 'log') { U.open('chat'); var i = $('#sayi'); if (i) i.focus(); } }, _: function () { return { q: q, team: team, chat: chat }; } };
  function live(t) { if (!$('#panel').hidden && U.tab() === t) U.show(); }
  N.on('q', function (v) { var o = q; q = v; track(); if (o && o.on && v.on && v.i === o.i && v.n > o.n) { var g = goal(cur()); U.tip(g.t + ' ' + g.n + ' / ' + g.m); } live('quest'); live('npc'); }); N.on('bag', function () { track(); live('npc'); live('quest'); }); N.on('me', track);
  N.on('hi', function (h) { chat.mode = h.chat; A.bonus = h.bonus; near = ''; $('#talk').hidden = true; inv = null; ask(); A.snd.mood(A.map.mood); track(); live('chat'); }); N.on('chatm', function (m) { chat.mode = m; live('chat'); }); N.on('team', function (t) { team = t; hudTeam(); live('team'); live('chat'); }); N.on('inv', function (v) { inv = v; ask(); A.snd.play('ask'); clearTimeout(invT); invT = setTimeout(function () { inv = null; ask(); }, v.s * 1000); });
  N.on('m', function (m) { m.at = Date.now(); if (hush[m.u]) return; chat.L.push(m); if (chat.L.length > 60) chat.L.shift(); redraw(); A.scene.say(m.u, m.t, m.c); if (m.u !== mine()) A.snd.play('chat'); }); N.on('ann', function (t) { var b = $('#ann'); b.textContent = '老師公告：' + t; b.hidden = false; A.snd.play('ask'); clearTimeout(b.t); b.t = setTimeout(function () { b.hidden = true; }, 12000); });
  N.on('fail', function () { team = null; inv = null; hudTeam(); ask(); $('#ann').hidden = true; });
  N.on('fx', function (L) { var id = A.room && A.room.sessionId; L.forEach(function (e) { if (e.p !== id) return; var k = e.t === 'act' ? { hit: 'swing', moon: 'moon', leaf: 'leaf', meteor: 'meteor' }[e.k] : { hit: e.c ? 'crit' : 'hit', hurt: 'hurt', die: 'down', pick: 'pick', gold: 'coin', lv: 'level', quest: 'quest', day: 'quest', gate: 'gate' }[e.t]; if (k) A.snd.play(k); if (e.t === 'quest') U.tip('完成任務：' + D.QUESTS[e.v].name); if (e.t === 'day') U.tip(dayDone() ? '今天的每日任務都領完了，可以領學院獎勵' : '已領取每日任務獎勵'); }); });
  redraw(); U.start();
})();
