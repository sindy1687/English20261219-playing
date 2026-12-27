/** 星辰對戰競技場第一階段：以既有服務帳戶寫入 Firestore 棋譜。
 * 與星辰多人遊戲.gs 一起部署；不移動、不刪除舊試算表戰績。
 * 客戶端不能寫入這些文件，沿用 firebase/firestore.rules 的預設拒絕。
 * 休閒房計入各遊戲獨立積分（排行榜＝天梯）與星光遊樂幣；正式段位稱號與賽季尚未啟用。
 */
function arenaReadMatch(id) { return /^[A-Za-z0-9]{8,24}$/.test(String(id || '')) ? gdRead(['arenaV1_matches/' + id])[0] : null; }
function arenaArchive(r, result) {
  var m = r.meta;
  if (!m.arenaVersion) return;
  if (!/^[A-Za-z0-9]{8,24}$/.test(String(m.matchId || ''))) return; // matchId 不存在就不建棋譜，但結算照樣完成
  var id = m.matchId, path = 'arenaV1_matches/' + id;
  return gdRun(function (T) {
    var previous = T.get([path])[0];
    if (previous) return previous; // matchId 是永久冪等鍵，不依賴快取或最近 500 筆紀錄
    var order = (r.state || {}).order || [], players = {};
    order.forEach(function (uid) { var p = r.players[uid] || {}; players[uid] = { name: p.n || '玩家', avatar: p.ch || 'explorer', bot: !!p.bot, team: p.team != null ? p.team : null }; });
    var record = { version: 1, matchId: id, gameId: m.gameId, mode: 'casual', roomId: r.id, startedAt: m.startedAt, endedAt: Date.now(), players: players, order: order, rule: { size: (r.state || {}).size || 15, team: (r.state || {}).team || null, mode: m.mode || 'ffa', maxPlayers: m.maxPlayers || 2, bo: m.bo || 1 }, result: result, actions: mpActs(r), rated: false };
    T.set(path, record); return record;
  });
}
