/* 洗手間清潔（規則 20）的畫面：打掃面板、清潔度文字、打掃進度。規則在 shared/sim.js 的 C.hy；這裡只讀資料，要改一律走 C.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, R = C.grid, H = C.hy, who = '';
  function esc(t) { return C.ui.esc(t); } function S() { return C.app.S; } function ready() { return !!F.wc.hy && !S().race; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 只有店主能指派員工和暫停使用
  function isPart(it) { var r = it && C.fu[it.k].role; return r === 'wc' || r === 'basin'; }
  function word(v) { var Q = F.wc.hy; return v >= Q.show ? ['乾淨', 'ok'] : v >= Q.low ? ['有點髒', 'so'] : v >= Q.hot ? ['需要打掃', 'low'] : ['很髒', 'bad']; }
  function job(s, id) { return s.jobs.filter(function (j) { return (j.k === 'scrub' || j.k === 'mop') && j.ref === id; })[0]; }
  function done(s, j) { var w = j && j.by && s.workers.filter(function (x) { return x.id === j.by; })[0]; return w && w.step && w.st === 'do' ? Math.min(1, w.t / H.sec(s, j)) : 0; } // 擦到哪裡了 0～1
  function shown(s, id) { var v = H.lvl(s, id); return v + (100 - v) * done(s, job(s, id)); } // 畫面上的清潔度：打掃時慢慢變乾淨
  function name(s, it) { var r = C.fu[it.k].role; return (R.floor(it.x) ? (R.floor(it.x) + 1) + 'F ' : '') + (R.role(s, r).indexOf(it) + 1) + ' 號' + (r === 'wc' ? '洗手間' : '洗手台'); }
  function person(s, id) { var w = s.workers.filter(function (x) { return x.id === id; })[0]; return !w ? '' : w.k ? C.job[w.k].name + w.name : C.co.label(w) || '自己'; }
  function state(s, it) { // [文字, 樣式]
    var j = job(s, it.id), g = s.guests.filter(function (x) { return x.wc === it.id; })[0], b = C.fu[it.k].role === 'basin'; if (j && j.by) return [person(s, j.by) + (done(s, j) ? '打掃中 ' + Math.floor(done(s, j) * 100) + '%' : H.used(s, it.id) ? '等客人用完' : '準備打掃'), 'yes']; if (j) return [person(s, j.want) === '自己' ? '輪到時你會去打掃' : '等' + person(s, j.want) + '打掃', '']; if (H.shut(s, it.id)) return ['暫停使用', 'no'];
    return !g ? ['空的', 'yes'] : /^(wc|wash)$/.test(g.st) ? ['使用中，剩 ' + Math.max(0, Math.ceil(g.wait - g.t)) + ' 秒', 'no'] : ['有人走過來', ''];
  }
  function bar(v) { var t = word(v); return '<span class="hyv ' + t[1] + '"><i class="bar"><u style="width:' + Math.max(3, v) + '%"></u></i><small>清潔度 ' + Math.floor(v) + '・' + t[0] + '</small></span>'; }
  function hands(s) { return C.staff.list(s).filter(function (w) { return C.staff.on(w) && C.job[w.k].can.indexOf('clean') >= 0; }); }
  function panel(s, sub) {
    if (!ready()) return { t: '洗手間清潔', h: '<p class="hint">雲端還沒更新，暫時不能使用。</p>', sub: sub }; var own = boss(), P = hands(s), L = H.parts(s).slice(), at = L.filter(function (it) { return it.id === sub; })[0], wets = s.spots.filter(function (x) { return x.w; }), todo = L.filter(function (it) { return H.lvl(s, it.id) < 100; }).length + wets.length, rack = s.items.some(function (i) { return i.k === 'wc-rack'; }), open = R.role(s, 'wc').filter(function (it) { return !H.shut(s, it.id); }).length; if (!P.some(function (w) { return w.id === who; })) who = ''; if (at) { L.splice(L.indexOf(at), 1); L.unshift(at); }
    return { t: '洗手間清潔', sub: sub, h: (own ? '<div class="wke"><h3>誰去打掃</h3><div class="wks">' + [{ id: '' }].concat(P).map(function (w) { return '<button class="chip' + (w.id === who ? ' on' : '') + '" data-a="hy-who" data-v="' + w.id + '" aria-pressed="' + (w.id === who) + '">' + (w.id ? esc(w.name) + '（' + C.job[w.k].name + '）' : '自己') + '</button>'; }).join('') + '</div></div>' : '') + '<div class="regs hy">' + L.map(function (it) {
      var v = shown(s, it.id), t = state(s, it), j = job(s, it.id), wc = C.fu[it.k].role === 'wc', off = H.shut(s, it.id); return '<article' + (it === at ? ' class="on"' : '') + '><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + name(s, it) + '</b>' + bar(v) + '<small class="stt ' + t[1] + '">' + esc(t[0]) + '</small></div><span class="hyb"><button class="b go" data-a="hy-do" data-v="' + it.id + '"' + (H.lvl(s, it.id) >= 100 || j && j.by ? ' disabled' : '') + '>' + (wc ? '打掃' : '擦洗') + '</button>' + (wc && own && (off || open > 1) ? '<button class="b" data-a="hy-' + (off ? 'on' : 'off') + '" data-v="' + it.id + '">' + (off ? '恢復使用' : '暫停使用') + '</button>' : '') + '</span></article>';
    }).join('') + (wets.length ? '<article><img src="' + A.hy.wet + '" alt=""><div><b>地上的水漬</b><small>' + wets.length + ' 處</small></div><span class="hyb"><button class="b go" data-a="hy-mop"' + (wets.every(function (x) { var j = job(s, x.id); return j && j.by; }) ? ' disabled' : '') + '>拖地</button></span></article>' : '') + '</div><p class="hint">' + (rack ? '打掃的人會先到清潔用品架拿工具。' : '<b>還沒有清潔用品架：</b>打掃要多花 ' + Math.round((F.wc.hy.bare - 1) * 100) + '% 的時間。「建造 → 洗手間」可以擺一座。') + '清潔度低於 ' + F.wc.hy.low + '，有上班的清潔員會自己去打掃；低於 ' + F.wc.hy.hot + '，服務生和店長也會幫忙。打掃時客人會排隊等，耐心不會減少。</p>', f: '<span class="sum">' + (todo ? todo + ' 處可以打掃' : '都很乾淨') + '</span>' + (own ? '<button class="b go" data-a="hy-all"' + (todo ? '' : ' disabled') + '>全部清潔</button>' : '') };
  }
  function click(a, v) {
    var e = '', s = S(), own = boss(); if (a === 'hy-open') return C.ui.show('wash', v || ''); if (a === 'hy-who') { who = v; return C.ui.show('wash'); }
    if (a === 'hy-do') e = own ? C.app.act('hy', 'do', v, who) : C.app.act('job', 'clean', v); else if (a === 'hy-mop') { s.spots.filter(function (x) { return x.w && !(job(s, x.id) || {}).by; }).some(function (x) { var r = own ? C.app.act('hy', 'do', x.id, who) : C.app.act('job', 'sweep', x.id); if (r) { e = r; return true; } }); } else if (a === 'hy-all') e = C.app.act('hy', 'all', '', who); else if (a === 'hy-on' || a === 'hy-off') e = C.app.act('hy', a.slice(3), v);
    if (e) C.ui.tip(e, 1); else { C.snd.play('tap'); if (a === 'hy-all') C.ui.tip('開始打掃洗手間'); if (!C.app.vis()) C.app.save(); } C.ui.show('wash');
  }
  C.panels.wash = function (s, sub) { return panel(s, sub); };
  C.wash = { ready: ready, isPart: isPart, job: job, done: done, shown: shown, state: state, bar: bar, name: name, word: word, click: click, open: function (id) { C.ui.show('wash', id); } };
})();
