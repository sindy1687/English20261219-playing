/* 員工工作區域（規則 16）的畫面：建造模式畫區域、編輯區域、設定員工的工作範圍、在店裡點選固定設施。規則在 shared/staff.js 的 C.area。 */
(function () {
  'use strict';
  var C = window.CAFE, F = C.cfg, R = C.grid, D = document, U = null, sel = '', part = -1, arm = '', a = null, b = null, who = '', key = ''; // sel 選取的區域、part 選取的那一塊、arm 正在畫（new／add）、who 正在替哪位員工點選設施
  function S() { return C.app.S; } function A() { return C.area; } function esc(t) { return C.ui.esc(t); }
  function ready() { return !!F.area && !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function dot(q) { return '<i class="wkd" style="background:' + F.area.color[q.c] + '"></i>'; }
  function size(q) { return q.r.reduce(function (n, z) { return n + z[2] * z[3]; }, 0); }
  function staff(q) { return C.staff.list(S()).filter(function (w) { return w.z1 === q.id || w.z2 === q.id; }).length; }
  function say(e, ok) { if (e) { C.ui.tip(e, 1); return false; } if (ok) C.ui.tip(ok); C.app.save(); return true; }
  function rect() { return a && b && [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1]; }
  /* ---------- 建造模式 ---------- */
  function list() {
    var L = S().areas || [], q = A().get(S(), sel), g = A().gaps(S())[0]; if (!q) sel = ''; return '<div class="wk"><div class="tb"><button class="b go" data-a="wk-new">' + (arm === 'new' ? '取消' : '＋ 新區域') + '</button><button class="b" data-a="wk-zones">從分區地板帶入</button>' + (q ? '<button class="b' + (arm === 'add' ? ' go' : '') + '" data-a="wk-add">' + (arm === 'add' ? '取消' : '加一塊') + '</button><button class="b go" data-a="wk-edit" data-v="' + q.id + '">編輯「' + esc(q.n) + '」</button>' : '') + '</div><p>' + (arm ? '<b>在地板上按住拖曳，框出範圍。</b>兩指可以移動畫面。' : q ? '點同一區的色塊，可以移除那一塊。' : L.length ? '點色塊或右邊的卡片選取區域，再到「員工」指定誰負責。' : '畫好區域後，到「員工」指定誰負責哪一區。不花錢。') + '（' + L.length + '／' + F.area.max + '）' + (g ? '<br><b class="wkw">⚠ ' + gap(g) + '</b>' : '') + '</p><div class="wkr">' + L.map(function (q) { return '<button data-a="wk-sel" data-v="' + q.id + '" class="wkc' + (q.id === sel ? ' on' : '') + '"><span style="background:' + F.area.color[q.c] + '"></span><b>' + esc(q.n) + '</b><small>' + size(q) + ' 格・' + staff(q) + ' 位員工</small></button>'; }).join('') + '</div></div>';
  }
  function gap(g) { return '「' + esc(g[0]) + '」的' + g[1] + (g[2] ? '只有跨區支援的人會去，會比較慢' : '沒有人負責'); }
  function paint() { C.view.areas((S().areas || []).map(function (x) { return { r: x.r, n: x.n, c: parseInt(F.area.color[x.c].slice(1), 16), on: x.id === sel }; })); }
  function show() { // 地板上的色塊、框選範圍、移除按鈕
    var t = D.querySelector('#tools'), q = A().get(S(), sel), z = q && q.r[part]; paint(); C.view.area(rect() || z, !rect()); if (!z || arm) { if (C.build.on()) t.hidden = true; return; } t.hidden = false; C.ui.html(t, '<b>' + esc(q.n) + '</b><small>' + z[2] + '×' + z[3] + '</small><div><button data-a="wk-drop">取消</button><button class="go" data-a="wk-cut">移除這一塊</button></div>'); place();
  }
  function place() { var q = A().get(S(), sel), r = q && q.r[part], t = D.querySelector('#tools'); if (!r || t.hidden) return; C.build.dock(t); }
  function hit(q, c) { for (var i = q.r.length - 1; i >= 0; i--) { var z = q.r[i]; if (c[0] >= z[0] && c[1] >= z[1] && c[0] < z[0] + z[2] && c[1] < z[1] + z[3]) return i; } return -1; }
  function tap(x, y) { var c = C.view.cell(x, y), q = A().get(S(), sel), L = (S().areas || []).slice().reverse(), o; if (arm) return C.ui.tip('按住地板拖曳，框出範圍'); if (!R.inside(S(), c[0], c[1])) return; C.snd.play('tap'); part = q ? hit(q, c) : -1; if (part < 0) { o = L.filter(function (x) { return hit(x, c) >= 0; })[0]; sel = o ? o.id : ''; } C.build.draw(); show(); }
  function armed() { return C.build.on() && !!arm; }
  function clip(c) { var f = C.view.frame(); return [Math.max(f[0], Math.min(f[0] + f[2] - 1, c[0])), Math.max(f[1], Math.min(f[1] + f[3] - 1, c[1]))]; }
  function from(x, y) { a = b = clip(C.view.cell(x, y)); show(); } function to(x, y) { if (!a) return; b = clip(C.view.cell(x, y)); show(); } function cancel() { if (!a) return; a = b = null; show(); }
  function end() { var r = rect(), m = arm; a = b = null; if (!r || !m) return show(); var e = m === 'new' ? C.app.act('area', 'new', r) : C.app.act('area', 'add', sel, r); if (!e) { arm = ''; if (m === 'new') { var L = S().areas || []; sel = L.length ? L[L.length - 1].id : ''; } C.snd.play('put'); } part = -1; say(e, m === 'new' ? '畫好了！按「編輯」可以取名字' : ''); C.build.draw(); show(); }
  function drop() { arm = ''; a = b = null; part = -1; if (C.view.ready()) { C.view.areas([]); C.view.area(null); } }
  /* ---------- 編輯區域的視窗 ---------- */
  function chip(act, v, n, t, on, dis) { return '<button class="chip' + (on ? ' on' : '') + '" data-a="' + act + '" data-v="' + v + '" data-n="' + n + '" aria-pressed="' + !!on + '"' + (dis ? ' disabled' : '') + '>' + t + '</button>'; }
  function edit(S, id) {
    var q = A().get(S, id); if (!q) return { t: '工作區域', h: '<p class="hint">找不到這個區域。</p>', sub: id }; var T = ['serve', 'clean', 'sweep', 'pay', 'fill', 'bar', 'stove', 'oven', 'batch', 'tray'], p = q.p === undefined ? 1 : q.p;
    return { t: '編輯工作區域', sub: id, h: '<div class="wke"><h3>名稱</h3><div class="nmr"><input id="wkn" maxlength="' + F.area.name + '" value="' + esc(q.n) + '" aria-label="區域名稱"><button class="b go" data-a="wk-name" data-v="' + id + '">改名</button></div><h3>顏色</h3><div class="wks">' + F.area.color.map(function (c, i) { return '<button class="wkb' + (i === q.c ? ' on' : '') + '" style="background:' + c + '" data-a="wk-color" data-v="' + id + '" data-n="' + i + '" aria-label="顏色 ' + (i + 1) + '"></button>'; }).join('') + '</div><h3>重要程度</h3><div class="wks">' + ['低', '普通', '高'].map(function (t, i) { return chip('wk-pri', id, i, t, i === p); }).join('') + '</div><h3>這一區要做的工作</h3><div class="wks">' + T.map(function (t) { return chip('wk-task', id, t, C.task[t], !(q.t && q.t[t])); }).join('') + '</div><p class="hint">關掉的工作，指定在這一區的員工就不會在這裡做。沒有指定區域的員工不受影響。</p></div>', f: '<button class="b" data-a="wk-copy" data-v="' + id + '">複製</button><button class="b" data-a="wk-del" data-v="' + id + '">刪除區域</button><button class="b go" data-a="shut">完成</button>' };
  }
  /* ---------- 設定員工 ---------- */
  function line(w) { // 員工卡片上的一行
    if (!ready()) return ''; var q = A().get(S(), w.z1), z = A().get(S(), w.z2), n = A().fixed(S(), w).length, t = A().custom(S(), w) ? (q ? dot(q) + esc(q.n) : n ? '' : '全店') + (z ? '，備用 ' + esc(z.n) : '') + (n ? (q ? '，' : '') + '固定 ' + n + ' 件' : '') + (w.help === 0 && (q || n) ? '，不支援別區' : '') + (w.ord ? '・自訂順序' : '') : '全店工作'; return '<p class="wkl"><span>工作範圍：' + t + '</span><button class="b" data-a="wk-who" data-v="' + w.id + '">安排工作</button></p>';
  }
  function plan(S, id) {
    var w = C.staff.get(S, id); if (!w || !F.area) return { t: '安排工作', h: '<p class="hint">找不到這位員工。</p>', sub: id }; var L = S.areas || [], f = A().fixed(S, w), set = !!(w.z1 || f.length), O = A().order(w), G = A().gaps(S);
    var pk = function (k, no) { return L.filter(function (q) { return q.id !== no; }).map(function (q) { return chip('wk-' + k, id, q.id, dot(q) + esc(q.n), w[k] === q.id); }).join(''); };
    return { t: '安排工作・' + esc(w.name) + '（' + C.job[w.k].name + '）', sub: id, h: '<div class="wke"><h3>主要區域</h3><div class="wks">' + chip('wk-z1', id, '', '全店', !w.z1) + pk('z1') + '</div>' + (L.length ? '' : '<p class="hint">還沒有工作區域。到「建造 → 工作區域」畫好，就能在這裡選。</p>') + (w.z1 && L.length > 1 ? '<h3>備用區域<small>主要區域沒事時才去</small></h3><div class="wks">' + chip('wk-z2', id, '', '不用', !w.z2) + pk('z2', w.z1) + '</div>' : '') +
      '<h3>固定設施<small>最多 ' + F.area.fx + ' 件</small></h3><div class="wks">' + f.map(function (i) { var it = C.econ.item(S, i), q = L.filter(function (q) { return A().over(q, it); })[0]; return '<button class="chip on wkf" data-a="wk-fx" data-v="' + id + '" data-n="' + i + '"><img src="' + C.assets.fu(it.k, it.d) + '" alt="">' + C.fu[it.k].name + (q ? '（' + esc(q.n) + '）' : '') + ' ✕</button>'; }).join('') + '<button class="b" data-a="wk-pick" data-v="' + id + '">到店裡點選</button></div>' +
      (set ? '<h3>跨區支援</h3><div class="wks">' + chip('wk-help', id, 1, '可以支援', w.help !== 0) + chip('wk-help', id, 0, '不支援', w.help === 0) + '</div><p class="hint">自己的區域沒事，而且別區的工作已經等 ' + F.area.help + ' 秒，才會過去幫忙。</p>' : '') +
      (O.length > 1 ? '<h3>工作順序<small>按 ▲ 往前移</small></h3><ol class="wko">' + O.map(function (t, i) { return '<li class="' + (w.off[t] ? 'off' : '') + '"><b>' + (i + 1) + '</b><span>' + C.task[t] + (w.off[t] ? '（已關閉）' : '') + '</span><button class="b" data-a="wk-ord" data-v="' + id + '" data-n="' + t + '"' + (i ? '' : ' disabled') + ' aria-label="' + C.task[t] + '往前移">▲</button></li>'; }).join('') + '</ol><p class="hint">有安排工作的員工：工作每等 ' + F.area.age + ' 秒，優先順序會往前一格。</p>' : '') + (G.length ? '<p class="hint wkw">⚠ ' + G.slice(0, 3).map(gap).join('<br>⚠ ') + '</p>' : '') + '</div>', f: '<button class="b" data-a="wk-reset" data-v="' + id + '"' + (A().custom(S, w) ? '' : ' disabled') + '>恢復全店工作</button><button class="b go" data-a="wk-back">完成</button>' };
  }
  /* ---------- 在店裡點選固定設施 ---------- */
  function pick(id) { who = id; key = ''; C.ui.shut(); mark(); }
  function picking() { return !!who; }
  function mark() { var e = D.querySelector('#wkbar'), w = who && C.staff.get(S(), who), f; if (!w || C.build.on() || C.app.vis()) { if (who || !e.hidden) { who = ''; e.hidden = true; C.view.marks([]); if (!C.build.on()) C.view.areas([]); } return; } f = A().fixed(S(), w); e.hidden = false; C.ui.html(e, '<span><b>' + esc(w.name) + '</b>固定設施 ' + f.length + '／' + F.area.fx + '<small>點店裡的' + need(w) + '，再點一次取消</small></span><button class="b go" data-a="wk-done">完成</button>'); var k = f.join() + S().lay + C.view.floor(); if (k !== key) { key = k; sel = ''; paint(); C.view.marks(f); } }
  function need(w) { var c = C.job[w.k].can, o = []; if (c.indexOf('serve') >= 0 || c.indexOf('clean') >= 0) o.push('桌子'); if (c.indexOf('pay') >= 0) o.push('收銀台'); if (F.wc.hy && c.indexOf('clean') >= 0) o.push('洗手間'); if (c.indexOf('stove') >= 0 || c.indexOf('oven') >= 0 || c.indexOf('bar') >= 0) o.push('製作設備'); if (c.indexOf('fill') >= 0 || c.indexOf('tray') >= 0) o.push('貨架'); return o.join('、'); }
  function at(x, y) { var it = C.view.itemAt(x, y), t; if (!it) return; if (C.fu[it.k].role === 'chair') { t = R.tableOf(S(), it); if (t) it = t; } C.snd.play('tap'); if (say(C.app.act('crew', who, 'fx', it.id))) mark(); }
  function act(n, v, m) {
    var e, P = function (k) { C.ui.show(k, v); }; if (!ready()) return C.ui.tip('現在不能改工作區域', 1);
    if (n === 'wk-new') { arm = arm === 'new' ? '' : 'new'; sel = ''; part = -1; } else if (n === 'wk-add') { arm = arm === 'add' ? '' : 'add'; part = -1; } else if (n === 'wk-sel') { sel = sel === v ? '' : v; part = -1; arm = ''; var q = A().get(S(), sel); if (q) C.ui.floor(R.floor(q.r[0][0])); } else if (n === 'wk-zones') { arm = ''; if (say(C.app.act('area', 'zones'), '已經帶入分區地板的範圍')) C.snd.play('put'); } else if (n === 'wk-drop') part = -1; else if (n === 'wk-cut') { say(C.app.act('area', 'cut', sel, part)); part = -1; }
    else if (n === 'wk-edit') return P('warea'); else if (n === 'wk-name') { if (say(C.app.act('area', 'name', v, D.querySelector('#wkn').value), '改好了')) P('warea'); } else if (n === 'wk-color') { say(C.app.act('area', 'color', v, +m)); P('warea'); } else if (n === 'wk-pri') { say(C.app.act('area', 'pri', v, +m)); P('warea'); } else if (n === 'wk-task') { say(C.app.act('area', 'task', v, m)); P('warea'); }
    else if (n === 'wk-copy') { if (say(C.app.act('area', 'copy', v), '複製好了')) { sel = S().areas[S().areas.length - 1].id; C.ui.shut(); } } else if (n === 'wk-del') { if (!confirm('要刪除這個區域嗎？負責這一區的員工會改成全店工作。')) return; say(C.app.act('area', 'del', v)); sel = ''; part = -1; C.ui.shut(); }
    else if (n === 'wk-who') return P('wstaff'); else if (n === 'wk-back') return C.ui.show('staff', 'team'); else if (n === 'wk-pick') return pick(v); else if (n === 'wk-done') { v = who; who = ''; mark(); D.querySelector('#wkbar').hidden = true; C.view.marks([]); C.view.areas([]); return C.ui.show('wstaff', v); }
    else if (n === 'wk-z1' || n === 'wk-z2' || n === 'wk-fx' || n === 'wk-ord' || n === 'wk-reset') { say(C.app.act('crew', v, n.slice(3), m || '')); return P('wstaff'); } else if (n === 'wk-help') { say(C.app.act('crew', v, 'help', +m)); return P('wstaff'); }
    if (C.build.on()) { C.build.draw(); show(); }
  }
  C.work = { ready: ready, list: list, show: show, place: place, tap: tap, armed: armed, from: from, to: to, end: end, cancel: cancel, drop: drop, line: line, picking: picking, at: at, mark: mark, act: act, edit: edit, plan: plan };
})();
