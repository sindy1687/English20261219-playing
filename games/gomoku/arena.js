/* 五子棋適配層：勝負沿用 MP_R.gomoku；沒有複製或取代原本線上棋盤。2～4 人：個人混戰或 2 對 2。 */
(function (W) {
  'use strict';
  var rules = W.MP_R.gomoku;
  function cfg(players, opt) { opt = opt || {}; var n = players.length, team = null; if (opt.mode === 'team' && n === 4) team = [0, 1, 0, 1]; return { size: opt.size || (n > 2 ? 19 : 15), team: team, bots: {} }; }
  function initialState(players, opt) {
    if (!Array.isArray(players) || players.length < 2 || players.length > 4 || players.some(function (u) { return !u; }) || new Set(players).size !== players.length) throw new Error('五子棋需要 2～4 名不同玩家');
    var rule = cfg(players, opt), board = rules.replay(players, [], rule);
    return { players: players.slice(), rule: rule, actions: [], turn: players[0], board: board };
  }
  function max(s) { var N = s.board.size || 15; return N * N; }
  function validMoves(s) { if (s.board.over || s.board.bad) return []; var out = []; for (var i = 0; i < max(s); i++) if (s.board.b[i] === undefined) out.push(i); return out; }
  function validateAction(s, uid, move) { return !!s && !s.board.over && !s.board.bad && s.turn === uid && Number.isInteger(move) && move >= 0 && move < max(s) && s.board.b[move] === undefined; }
  function applyAction(s, uid, move) {
    if (!validateAction(s, uid, move)) throw new Error('不是合法的五子棋落子');
    var actions = s.actions.concat([{ uid: uid, m: String(move) }]), board = rules.replay(s.players, actions, s.rule, { trust: 1 });
    return { players: s.players.slice(), rule: s.rule, actions: actions, turn: board.over ? '' : s.players[actions.length % s.players.length], board: board };
  }
  function getAIMove(s, uid) {
    if (s.turn !== uid || s.board.over || s.board.bad) return null;
    return rules.ai(s.board, s.players, s.rule, s.players.indexOf(uid));
  }
  function renderGame(container, onMove, opt) {
    var N = (opt && opt.size) || 15, cells = N * N;
    var grid = document.createElement('div'), buttons = [], old = null; grid.className = 'za-board n' + N; grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', N + ' × ' + N + ' 五子棋棋盤');
    for (var i = 0; i < cells; i++) { var button = document.createElement('button'); button.type = 'button'; button.dataset.cell = i; button.tabIndex = i === (cells - 1) / 2 ? 0 : -1; grid.appendChild(button); buttons.push(button); }
    container.appendChild(grid);
    function click(e) { var b = e.target.closest('[data-cell]'); if (b && !b.disabled) onMove(+b.dataset.cell); }
    function keydown(e) { var b = e.target.closest('[data-cell]'); if (!b) return; var cell = +b.dataset.cell, x = cell % N, y = Math.floor(cell / N), delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!delta) return; e.preventDefault(); x += delta[0]; y += delta[1]; if (x < 0 || x >= N || y < 0 || y >= N) return; buttons.forEach(function (b) { b.tabIndex = -1; }); buttons[y * N + x].tabIndex = 0; buttons[y * N + x].focus(); }
    grid.addEventListener('click', click); grid.addEventListener('keydown', keydown);
    return { update: function (s) { old = s; buttons.forEach(function (b, i) { var stone = s.board.b[i]; b.className = (stone === undefined ? '' : 's' + stone) + (s.board.last === i ? ' last' : ''); b.setAttribute('aria-disabled', String(s.turn !== 'human' || stone !== undefined)); b.setAttribute('aria-label', '第 ' + (Math.floor(i / N) + 1) + ' 列，第 ' + (i % N + 1) + ' 行：' + (stone === undefined ? '空位' : (s.players[stone] === 'human' ? '你的棋子' : '電腦棋子'))); }); }, destroy: function () { grid.removeEventListener('click', click); grid.removeEventListener('keydown', keydown); grid.remove(); old = null; } };
  }
  W.AstraArena.register({ gameId: 'gomoku', gameName: '星辰五子棋', playerCount: [2, 4], initialState: initialState, validMoves: validMoves, validateAction: validateAction, applyAction: applyAction, checkWinner: function (s) { return { over: s.board.over, winner: s.board.win, wins: s.board.wins, team: s.board.team, reason: s.board.why }; }, serializeState: function (s) { return JSON.stringify({ version: 1, gameId: 'gomoku', players: s.players, rule: s.rule, actions: s.actions }); }, renderGame: renderGame, getAIMove: getAIMove });
})(window);
