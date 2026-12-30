const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const roots = [root, ...fs.readdirSync(root, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'js/market.js')))
  .map(d => path.join(root, d.name))];

for (const dir of roots) {
  const source = fs.readFileSync(path.join(dir, 'js/cardgame.js'), 'utf8');
  const data = { window: {} };
  vm.runInNewContext(source.slice(0, source.indexOf('var CARD_SKILLS =')) + '\nwindow.catalog=CARDS;})();', data);
  const cards = data.window.catalog;
  let dialog, confirmed = true, username = 'student', coins = 0, saves = 0, uploads = 0;
  const state = { inv: { dup: { 98: 8 }, mats: {} }, cards: [{ cid: 98, lv: 20 }], teams: [{ slots: ['penguin'] }] };
  const originalCards = JSON.stringify(state.cards), originalTeams = JSON.stringify(state.teams);
  // 假的分解視窗：依照畫面產生的清單建立列、數量欄和按鈕
  const el = (dataset = {}) => { const kids = {}; return { dataset, value: '1', textContent: '', disabled: false, classList: { toggle() {} }, querySelector(q) { return kids[q] ||= el(); } }; };
  function fakeModal(html) {
    const one = {}, rows = [...html.matchAll(/<li data-cid="(\d+)"/g)].map(x => el({ cid: x[1] }));
    const quick = [...html.matchAll(/data-q="(\w+)"/g)].map(x => el({ q: x[1] })), kinds = [...html.matchAll(/data-k="(\w+)"/g)].map(x => el({ k: x[1] }));
    return { rows, quick, kinds, setAttribute() {}, removed: false, remove() { this.removed = true; }, querySelector(q) { return one[q] ||= el(); },
      querySelectorAll(q) { return q === '.rc-list li' ? rows : q === '[data-q]' ? quick : q === '[data-k]' ? kinds : []; },
      qty(cid, n) { const i = rows.find(r => r.dataset.cid === String(cid)).querySelector('input'); i.value = String(n); i.oninput(); },
      quickPick(q) { quick.find(x => x.dataset.q === q).onclick(); }, kind(k) { kinds.find(x => x.dataset.k === k).onclick(); }, go() { one['.rc-submit'].onclick(); } };
  }
  const context = {
    CG: {}, S: state, CARDS: cards, ITEM_MAX: 999,
    ELEMENTS: { fire: {}, water: {}, wood: {}, light: {}, dark: {} },
    ITEMS: Object.fromEntries(['fire', 'water', 'wood', 'light', 'dark'].map(el => ['mat_' + el, { zh: el }])),
    cardDef: id => cards.find(c => c.id === id),
    itemCnt: k => state.inv.mats[k.slice(4)] || 0,
    addItem: (k, n) => { state.inv.mats[k.slice(4)] = (state.inv.mats[k.slice(4)] || 0) + n; },
    mktReady() {}, save() { saves++; }, render() {}, esc: String, fmt: String, STAR_TOP: 10, avatarOf: () => '',
    A: { user: () => username, toast() {}, wallet: { add(k, n) { assert.equal(k, 'starCoin'); coins += n; } }, cloud: { on: true, upload() { uploads++; } } },
    window: { confirm: () => confirmed },
    modal(html) { return dialog = fakeModal(html); }
  };
  vm.createContext(context);
  const begin = source.indexOf('var RECYCLE_REWARDS =');
  const end = source.indexOf('/* ---------- 隊伍編成 ---------- */', begin);
  vm.runInContext(source.slice(begin, end), context);
  for (const card of cards) {
    state.inv.dup[card.id] = 8;
    const expected = { N: [100, 1], R: [350, 2], SR: [1200, 4], SSR: [4000, 8] }[card.rar];
    for (const [kind, unit] of [['coin', expected[0]], ['mat', expected[1]]]) {
      const q = context.recycleQuote({ [card.id]: 2 }, kind);
      assert.equal(kind === 'coin' ? q.coin : q.items['mat_' + card.el], 2 * unit);
    }
  }
  const Q = (qty, kind = 'mat', cid = 98) => context.recycleQuote({ [cid]: qty }, kind);
  for (const qty of [-1, 1.5, Infinity, 9]) assert(Q(qty).error);
  for (const qty of [0, NaN]) assert.equal(Q(qty).n, 0);
  assert(Q(1, 'mat', 999).error); assert(Q(1, 'invalid').error);
  const all = Object.fromEntries(cards.map(c => [c.id, 1])), pay = { N: 100, R: 350, SR: 1200, SSR: 4000 };
  assert.equal(context.recycleQuote(all, 'coin').coin, cards.reduce((n, c) => n + pay[c.rar], 0));
  state.inv.mats.water = 999; assert(Q(1).error); assert(!Q(8, 'coin').error);
  // 畫面流程：只留一種卡，核對取消、確認、連點、數量變動、換帳號
  state.inv.dup = { 98: 8 }; state.inv.mats.water = 997;
  context.CG.recycleOpen(); dialog.go(); assert.equal(saves, 0);
  dialog.qty(98, 3); dialog.go(); assert.equal(state.inv.dup[98], 8);
  dialog.qty(98, 2); confirmed = false; dialog.go(); assert.equal(state.inv.dup[98], 8);
  confirmed = true; dialog.go(); dialog.go();
  assert.equal(state.inv.dup[98], 6); assert.equal(state.inv.mats.water, 999); assert(dialog.removed);
  assert.equal(saves, 1); assert.equal(uploads, 1);
  context.CG.recycleOpen(); dialog.kind('coin'); dialog.qty(98, 6); dialog.go();
  assert.equal(state.inv.dup[98], 0); assert.equal(coins, 600);
  state.inv.dup[98] = 1; context.CG.recycleOpen(); dialog.kind('coin'); dialog.qty(98, 1);
  state.inv.dup[98] = 0; dialog.go(); assert.equal(coins, 600);
  state.inv.dup[98] = 1; context.CG.recycleOpen(); dialog.kind('coin'); dialog.qty(98, 1);
  username = 'other'; dialog.go(); assert.equal(state.inv.dup[98], 1); username = 'student';
  assert.equal(saves, 2); assert.equal(uploads, 2);
  // 批量：「R 以下」只選 N、R，不會選到 SR、SSR
  const one = r => cards.find(c => c.rar === r && !c.off).id, id = { N: one('N'), R: one('R'), SR: one('SR'), SSR: one('SSR') };
  state.inv.dup = Object.fromEntries(Object.values(id).map(i => [i, 1])); coins = 0;
  context.CG.recycleOpen(); dialog.kind('coin'); dialog.quickPick('1'); dialog.go();
  assert.equal(coins, 450); assert.deepEqual([id.N, id.R, id.SR, id.SSR].map(i => state.inv.dup[i]), [0, 0, 1, 1]);
  assert.equal(JSON.stringify(state.cards), originalCards); assert.equal(JSON.stringify(state.teams), originalTeams);
  console.log(`PASS: ${path.relative(root, dir) || '.'}: all rarities, validation, capacity, confirmation, one-shot submit, rewards, account guard and character/team preservation`);
}
