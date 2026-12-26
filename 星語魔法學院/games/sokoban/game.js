/* 寶箱歸位：畫面與操作（規則與關卡在 rules.js） */
ZPark.define('sokoban', {
  imgs: ['bg', 'box', 'done', 'goal'],
  create: function (z) {
    var P = PK_R.sokoban, S = P.init(0, z.mode), log = '', B = z.el('div', 'gk-b'), E = [], his = []; z.bg('bg'); z.stage.classList.add('gk-s'); z.stage.appendChild(B); B.style.setProperty('--c', S.w); B.style.setProperty('--r', S.h);
    var h = ''; for (var i = 0; i < S.w * S.h; i++) h += '<i class="' + (S.wall[i] ? 'w' : 'f') + '">' + (S.goal[i] ? '<img alt="" src="' + z.img.goal.src + '">' : '') + '</i>'; B.innerHTML = h;
    function put(e, i) { e.style.transform = 'translate(' + i % S.w * 100 + '%,' + Math.floor(i / S.w) * 100 + '%)'; }
    S.box.forEach(function () { var e = z.el('div', 'gk-o gk-x', '<img alt="">'); B.appendChild(e); E.push(e); }); var me = z.el('div', 'gk-o gk-p', '<img alt="" src="' + z.hero.src + '">'); B.appendChild(me);
    function show() { S.box.forEach(function (b, k) { put(E[k], b); var on = !!S.goal[b]; E[k].classList.toggle('on', on); var s = z.img[on ? 'done' : 'box'].src, m = E[k].firstChild; if (m.src !== s) m.src = s; }); put(me, S.p); z.hud('<span>步數 ' + S.n + '</span><span>最佳 ' + S.par + '</span><span>寶箱 ' + S.box.filter(function (b) { return S.goal[b]; }).length + ' / ' + S.box.length + '</span>'); } show(); z.log(function () { return log; });
    function go(k) {
      if (!z.playing()) return; if (k === 'b') return undo(); var m = { left: 'L', right: 'R', up: 'U', down: 'D' }[k]; if (!m) return; if (k === 'left' || k === 'right') me.classList.toggle('l', k === 'left'); var old = [S.p, S.box.slice()];
      if (!P.step(S, m)) return z.sfx('bounce'); log += m; his.push(old); var in1 = S.push !== null && S.goal[S.box[S.push]]; z.sfx(in1 ? 'good' : S.push !== null ? 'move' : 'click'); me.classList.remove('st'); void me.offsetWidth; me.classList.add('st'); show(); if (S.win) z.over({ win: 1, log: log });
    }
    function undo() { var o = his.pop(); if (!o) return; S.p = o[0]; S.box = o[1]; S.n--; log = log.slice(0, -1); z.sfx('flip'); show(); }
    z.onKey(go, true); z.swipe(z.stage, go); z.pad({ cross: 1, always: 1, rep: 1, btn: [{ k: 'up', t: '▲', n: '上' }, { k: 'left', t: '◀', n: '左' }, { k: 'right', t: '▶', n: '右' }, { k: 'down', t: '▼', n: '下' }, { k: 'b', t: '退步', n: '退一步' }] }); return { destroy: function () { z.stage.classList.remove('gk-s'); } };
  }
});
