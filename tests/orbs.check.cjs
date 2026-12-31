// 盤面機關（冰凍、鎖鏈、防卡死）規則測試，不需要瀏覽器。執行：node tests/orbs.check.cjs
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : (fail++, console.log('✗ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
globalThis.Image = function () { }; globalThis.document = { querySelector: () => null }; const win = {}; new Function('window', fs.readFileSync(path.join(root, 'js/cardgame-orbs.js'), 'utf8'))(win);
const EL = ['fire', 'water', 'wood', 'light', 'dark', 'heal']; let BT = null, seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const K = { $: () => null, Sfx: { play() { }, get() { } }, ORBS: EL, esc: String, bSpd: () => 1, modal() { }, activeTeam() { }, teamStats: () => ({ hp: 1000, atk: 1000 }), A: { toast() { } }, drawBoard() { }, startBattle() { }, canMoveOrb: i => !['ice', 'lock'].includes(BT.hazards[i]) && !OB.fixed(i), get BT() { return BT; } };
const OB = win.CG_ORBS(K), base = () => { const p = ['light', 'dark'], q = ['water', 'wood']; return Array.from({ length: 30 }, (_, i) => { const r = Math.floor(i / 6), c = i % 6; return (r % 2 ? q : p)[(c + (r >> 1)) % 2]; }); };
const start = (mech, b) => { BT = { opt: { mech }, board: b || base(), hazards: {}, foe: {}, turn: 1, hp: 777 }; OB.enter(0); }, hp = (i, k) => (OB.at(i) || {})[k] ? OB.at(i)[k].hp : 0;
// 沒有設定機關的舊關卡
BT = { opt: {}, board: base(), hazards: {}, foe: {}, turn: 1 }; OB.enter(0); ok('舊關卡：不啟動', !OB.on() && !BT.obs && OB.layer(3) === '' && OB.turnEnd() === '' && !OB.fixed(3) && OB.crack([1, 2]).hit.length === 0 && OB.info(0) === null);
// 1～3 層冰凍
for (const n of [1, 2, 3]) { start({}); OB.put(8, 'ice', n); for (let k = n; k > 0; k--) { ok(`冰凍 ${n} 層：剩 ${k} 層時固定`, OB.fixed(8) && hp(8, 'ice') === k); const el = BT.board[8]; OB.crack([2]); ok('原本屬性不變', BT.board[8] === el); } ok(`冰凍 ${n} 層：破解 ${n} 次後恢復`, !OB.fixed(8) && K.canMoveOrb(8)); }
start({}); OB.put(8, 'ice', 3); let r = OB.crack([2, 7, 9, 14]); ok('同一批四面都消，只扣一層', hp(8, 'ice') === 2 && r.hit.length === 1); OB.crack([1, 15, 22, 0]); ok('斜角和不相鄰不扣', hp(8, 'ice') === 2);
start({}); OB.put(6, 'ice', 1); OB.crack([5]); ok('左右邊界不會繞到隔壁列', OB.fixed(6)); OB.crack([12]); ok('正下方可以破解', !OB.fixed(6));
// 冰＋鎖疊在同一格：各自記耐久，先外後內
start({}); OB.put(8, 'ice', 2); OB.put(8, 'lock', 1); ok('兩種狀態分開記', hp(8, 'ice') === 2 && hp(8, 'lock') === 1 && OB.info(8).status === 'lock' && OB.info(8).all.ice.hp === 2); OB.crack([2]); ok('先斷鎖，冰不受影響', !hp(8, 'lock') && hp(8, 'ice') === 2 && OB.fixed(8)); OB.crack([2]); OB.crack([2]); ok('再破冰才解除', !OB.fixed(8));
{ const f = OB.info(8); ok('格子資料欄位齊全', ['id', 'element', 'specialType', 'status', 'statusHp', 'countdown', 'sealGroupId'].every(k => k in f) && f.status === '' && f.statusHp === 0, f); }
start({}); OB.put(3, 'ice', 9); ok('耐久最多 3', hp(3, 'ice') === 3); ok('圖層標示剩餘次數', /ob-ice h3/.test(OB.layer(3)) && />3</.test(OB.layer(3)));
// 珠子資料跟著珠子走
start({}); const a = OB.info(0).id, b = OB.info(1).id; OB.swap(0, 1); ok('交換時資料一起移動', OB.info(0).id === b && OB.info(1).id === a); OB.move(0, 6); OB.clear(12); OB.refill(); ok('掉落與補珠後每顆編號都不同', new Set(BT.orbs.map(x => x.id)).size === 30);
// 生成：數量、上限、耐久範圍、不會無解
for (let k = 0; k < 300; k++) { seed = k + 1; start({ start: [{ t: 'ice', n: 6, hp: [1, 3] }, { t: 'lock', n: 4, hp: [1, 2] }, { t: 'lock', n: 2, hp: [1, 2], on: 'ice' }], add: [{ t: 'ice', n: 4, hp: [1, 1], every: 1 }], max: { ice: 8, lock: 6, all: 12 } }, Array.from({ length: 30 }, () => EL[Math.floor(Math.random() * 6)]));
  for (let t = 1; t < 8; t++) { BT.turn = t; OB.turnEnd(); } const c = Object.values(BT.obs), n = k => c.filter(o => o[k]).length; if (n('ice') > 8 || n('lock') > 6 || c.length > 12 || c.some(o => Object.values(o).some(x => x.hp < 1 || x.hp > 3)) || !OB.path()) { ok('隨機生成第 ' + k + ' 次', false, BT.obs); break; } if (k === 299) ok('隨機生成 300 次：不超過上限、耐久 1～3、永遠有解', true); }
// 防卡死
const flat = () => Array.from({ length: 30 }, (_, i) => EL[(i % 6 + 2 * Math.floor(i / 6)) % 6]);
start({}, flat()); let before = [...BT.board].sort().join(), snap = [BT.turn, BT.hp]; BT.obs = {}; for (let i = 0; i < 30; i++) if (![0, 1, 2, 3, 6, 7, 8, 9].includes(i)) OB.put(i, 'ice', 2); BT.board.splice(0, 4, 'fire', 'water', 'wood', 'light'); BT.board.splice(6, 4, 'fire', 'dark', 'fire', 'heal'); before = [...BT.board].sort().join(); const fz = JSON.stringify(BT.obs), had = !!OB.path(3), msg = OB.ensure(); ok('可動區夠用時：不會多拆障礙', JSON.stringify(BT.obs) === fz && !!OB.path(), [had, msg]);
start({}, flat()); BT.obs = {}; for (let i = 0; i < 30; i++) if (![0, 1, 6, 7].includes(i)) OB.put(i, 'lock', i === 2 ? 1 : 3); before = [...BT.board].sort().join(); ok('只剩 2×2 可動：判定無解', !OB.path()); const m2 = OB.ensure(); ok('無解時解開最少障礙並提示', !!OB.path() && /已解開 \d+ 格障礙（不扣回合）/.test(m2) && 26 - Object.keys(BT.obs).length <= 6, [m2, Object.keys(BT.obs).length]); { const keep = [BT, before]; start({}, flat()); BT.obs = {}; for (let i = 0; i < 30; i++) if (![0, 1, 6, 7].includes(i)) OB.put(i, 'lock', 3); [0, 7, 8].forEach(i => { BT.board[i] = 'fire'; }); BT.board[1] = 'water'; BT.board[6] = 'wood'; const m = OB.ensure(); ok('解一格就夠時，只解一格', /已解開 1 格/.test(m) && Object.keys(BT.obs).length === 25 && !!OB.path(), m); [BT, before] = keep; }
ok('重整不增減珠子', [...BT.board].sort().join() === before); ok('不扣回合與生命', BT.turn === snap[0] && BT.hp === snap[1]);
start({}, flat()); BT.obs = {}; for (let i = 0; i < 30; i++) OB.put(i, 'ice', 3); OB.ensure(); ok('整盤都被凍住也救得回來', !!OB.path());
start({}, flat()); { const s0 = OB.path(1), idsOf = () => BT.board.map((e, i) => BT.orbs[i].id + e).sort().join(), k0 = idsOf(); OB.put(9, 'lock', 2); const lockEl = BT.board[9]; ok('打散後：沒有免費消除、馬上能消、鎖住的珠子不動', OB.shuffle() && !!OB.path(3) && BT.board[9] === lockEl && hp(9, 'lock') === 2 && idsOf() === k0, s0); }
{ let t = Date.now(); for (let k = 0; k < 20; k++) { start({}, flat()); BT.obs = {}; for (let i = 0; i < 30; i++) if (i % 6 > 1) OB.put(i, 'ice', 3); BT.board = BT.board.map((e, i) => i % 6 > 1 ? e : EL[(i * 5 + k) % 6]); OB.path(); } t = (Date.now() - t) / 20; ok('找路線夠快（不會卡住畫面）', t < 150, t); }
ok('練習場：四種練習都沒有獎勵、不計紀錄', OB.DRILLS.length === 4 && OB.DRILLS.every((d, i) => { K.activeTeam = () => ({}); const o = OB.drillOpt(i); return o.drill && o.practice && !o.onWin && !o.mat && o.mech && o.tip && o.waves.length === 2; }));
for (const f of ['js/cardgame-orbs.js', 'css/cardgame.css']) ok('兩份同步 ' + f, fs.readFileSync(path.join(root, f), 'utf8') === fs.readFileSync(path.join(root, '星語魔法學院', f), 'utf8'));
console.log(fail ? `失敗 ${fail}（通過 ${pass}）` : `全部通過 ${pass}`); process.exit(fail ? 1 : 0);
