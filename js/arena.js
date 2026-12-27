/* Astra Battle Arena：獨立目錄與模組契約。沿用 ZMulti 的房間，不搬移舊存檔或戰績。 */
(function (W) {
  'use strict';
  var modules = {}, practice = null, practiceEpoch = 0;
  var catalog = [
    ['gomoku', '星辰五子棋', 1, '五子連線・雙人策略'],
    ['reversi', '魔法黑白棋', 1, '夾擊翻轉・黑白棋人機對戰'], ['connect4', '星晶四連棋', 1],
    ['xiangqi', '星語象棋', 2], ['chess', '皇家西洋棋', 2], ['ludo', '星空飛行棋', 2], ['checkers', '星光跳棋', 2], ['elements', '魔法元素牌', 2], ['memory-duel', '星語記憶對決', 2],
    ['go', '星界圍棋', 3], ['territory', '魔法領地戰', 3], ['numbers', '魔法數字大戰', 3], ['card-duel', '星辰卡牌決鬥', 3], ['treasure', '星辰寶藏爭奪戰', 3],
    ['bubbles', '星光泡泡對決', 4], ['blocks', '魔法方塊競技', 4], ['racing', '星辰賽車聯盟', 4], ['fishing', '星光釣魚大賽', 4], ['tower', '星辰高塔挑戰', 4], ['dodgeball', '魔法躲避球', 4]
  ].map(function (x) { return Object.freeze({ gameId: x[0], gameName: x[1], batch: x[2], description: x[3] || '', available: x[0] === 'gomoku' || x[0] === 'reversi', online: x[0] === 'gomoku' || x[0] === 'reversi', ppl: x[0] === 'gomoku' ? '2～4 人' : '2 人' }); });
  var required = ['initialState', 'validMoves', 'validateAction', 'applyAction', 'checkWinner', 'serializeState', 'renderGame', 'getAIMove'];
  function register(m) {
    if (!m || !catalog.some(function (g) { return g.gameId === m.gameId && g.available; }) || !m.gameName || !Array.isArray(m.playerCount) || required.some(function (k) { return typeof m[k] !== 'function'; })) throw new Error('競技場遊戲模組不完整');
    modules[m.gameId] = Object.freeze(m);
  }
  function cards(esc, selected) {
    return catalog.map(function (g) {
      var badge = g.available ? (g.online ? '<span class="za-badge">真人對戰</span><span class="za-ppl">' + g.ppl + '</span>' : '<span class="za-badge">人機對戰</span><span class="za-ppl">線上即將開放</span>') : '<span class="za-badge">第 ' + g.batch + ' 批</span><span class="za-ppl">即將開放</span>';
      return '<article class="za-card' + (g.available ? ' available' : ' soon') + (g.gameId === selected ? ' selected' : '') + '"><div class="za-symbol" aria-hidden="true">' + (g.available ? '✦' : '◇') + '</div><div>' + badge + '</div><h3>' + esc(g.gameName) + '</h3><p>' + esc(g.description || '全新的魔法對決，敬請期待') + '</p>' + (g.available ? '<button class="zp-b" data-m="' + (g.online ? 'arena-select' : 'arena-practice') + '" data-v="' + g.gameId + '">開始' + (g.gameId === 'gomoku' ? '五子棋' : '黑白棋') + '</button>' : '<span class="za-unavailable">即將開放</span>') + '</article>';
    }).join('');
  }
  function closePractice() { practiceEpoch++; if (practice) { practice.destroy(); practice.node.remove(); practice = null; } }
  function openPractice(id, X) {
    closePractice(); var epoch = practiceEpoch;
    return X.script('games/' + id + '/rules.js?v=1').then(function () { return X.script('games/' + id + '/arena.js?v=1'); }).then(function () {
      if (epoch !== practiceEpoch) return;
      var m = modules[id]; if (!m) throw new Error('人機練習尚未開放');
      var node = document.createElement('div'); node.className = 'zp-ov za-practice'; node.setAttribute('role', 'dialog'); node.setAttribute('aria-modal', 'true'); node.setAttribute('aria-label', m.gameName + '人機練習');
      var ppl = m.playerCount || [2, 2], seats = ppl[0];
      node.innerHTML = '<div class="zp-w"><header class="za-practice-head"><div><small>Astra Battle Arena</small><h2>' + X.esc(m.gameName) + '・人機練習</h2></div><button class="zp-b" data-practice="close">返回競技場</button></header>' + (ppl[1] > ppl[0] ? '<p class="za-practice-ppl">人數：' + Array.apply(null, { length: ppl[1] - ppl[0] + 1 }).map(function (_, i) { var n = ppl[0] + i; return '<button class="zp-b" data-practice="ppl" data-n="' + n + '">' + n + ' 人</button>'; }).join('') + '</p>' : '') + '<p class="za-practice-note">本機練習，不計排名、不發遊樂幣。</p><div class="za-practice-board"></div><p class="za-practice-status" role="status" aria-live="polite"></p><button class="zp-b" data-practice="restart">重新練習</button></div>';
      document.body.appendChild(node);
      var state, aiTimer = 0, dead = false, view, previousFocus = document.activeElement;
      var practiceState = { node: node, destroy: function () { dead = true; clearTimeout(aiTimer); view.destroy(); document.removeEventListener('keydown', keydown); if (previousFocus && previousFocus.isConnected) previousFocus.focus(); } };
      function draw() { if (dead) return; view.update(state); var result = m.checkWinner(state); node.querySelector('.za-practice-status').textContent = result.over ? (result.winner === 'human' || result.wins && result.wins.indexOf('human') >= 0 ? '你贏了！' : result.winner || result.wins && result.wins.length ? '這局由電腦獲勝，再試一次！' : '平手！') : state.turn === 'human' ? '輪到你落子' : '電腦思考中…'; }
      function scheduleAI() {
        clearTimeout(aiTimer);
        if (dead || m.checkWinner(state).over || state.turn === 'human') return;
        var who = state.turn;
        aiTimer = setTimeout(function () {
          if (dead || !who) return;
          var move = m.getAIMove(state, who);
          if (move !== null && m.validateAction(state, who, move)) { state = m.applyAction(state, who, move); draw(); scheduleAI(); }
        }, 250);
      }
      function reset() { clearTimeout(aiTimer); if (view) view.destroy(); var ps = ['human']; for (var i = 1; i < seats; i++) ps.push('ai' + i); state = m.initialState(ps); var bd = node.querySelector('.za-practice-board'); bd.innerHTML = ''; view = m.renderGame(bd, onCell, { size: state.board && state.board.size }); draw(); scheduleAI(); }
      function onCell(move) {
        if (dead || state.turn !== 'human' || !m.validateAction(state, 'human', move)) return;
        state = m.applyAction(state, 'human', move); draw();
        scheduleAI();
      }
      node.querySelectorAll('[data-practice="ppl"]').forEach(function (b) { b.classList.toggle('on', +b.dataset.n === seats); });
      function keydown(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePractice(); return; }
        if (e.key === 'Tab') { var list = Array.from(node.querySelectorAll('button:not(:disabled)')); var first = list[0], last = list[list.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
      }
      node.addEventListener('click', function (e) { var b = e.target.closest('[data-practice]'); if (b) { if (b.dataset.practice === 'close') closePractice(); else if (b.dataset.practice === 'ppl') { seats = +b.dataset.n; node.querySelectorAll('[data-practice="ppl"]').forEach(function (x) { x.classList.toggle('on', x === b); }); reset(); } else reset(); } });
      document.addEventListener('keydown', keydown, true); practice = practiceState; reset(); node.querySelector('[data-practice="close"]').focus();
    });
  }
  W.AstraArena = Object.freeze({ catalog: Object.freeze(catalog), register: register, get: function (id) { return modules[id]; }, cards: cards, openPractice: openPractice, closePractice: closePractice });
})(window);
