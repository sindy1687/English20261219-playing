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
  const nodes = () => Object.fromEntries(['rc-close', 'rc-card', 'rc-qty', 'rc-kind', 'rc-submit', 'rc-error', 'rc-detail', 'rc-preview', 'rc-max'].map(k => ['.' + k, { value: k === 'rc-card' ? '98' : k === 'rc-qty' ? '1' : k === 'rc-kind' ? 'mat' : '', focus() {} }]));
  const context = {
    CG: {}, S: state, CARDS: cards, ITEM_MAX: 999,
    ELEMENTS: { fire: {}, water: {}, wood: {}, light: {}, dark: {} },
    ITEMS: Object.fromEntries(['fire', 'water', 'wood', 'light', 'dark'].map(el => ['mat_' + el, { zh: el }])),
    cardDef: id => cards.find(c => c.id === id),
    itemCnt: k => state.inv.mats[k.slice(4)] || 0,
    addItem: (k, n) => { state.inv.mats[k.slice(4)] = (state.inv.mats[k.slice(4)] || 0) + n; },
    mktReady() {}, save() { saves++; }, render() {}, esc: String, fmt: String, avatarOf: () => '',
    A: { user: () => username, toast() {}, wallet: { add(k, n) { assert.equal(k, 'starCoin'); coins += n; } }, cloud: { on: true, upload() { uploads++; } } },
    window: { confirm: () => confirmed },
    modal(html) { dialog = { html, nodes: nodes(), removed: false, setAttribute() {}, querySelector(s) { return this.nodes[s]; }, remove() { this.removed = true; } }; return dialog; }
  };
  vm.createContext(context);
  const begin = source.indexOf('var RECYCLE_REWARDS =');
  const end = source.indexOf('/* ---------- 隊伍編成 ---------- */', begin);
  vm.runInContext(source.slice(begin, end), context);
  for (const card of cards) {
    state.inv.dup[card.id] = 8;
    const expected = { N: [100, 1], R: [350, 2], SR: [1200, 4], SSR: [4000, 8] }[card.rar];
    for (const [kind, unit] of [['coin', expected[0]], ['mat', expected[1]]]) {
      assert.equal(context.recycleQuote(card.id, 2, kind).total, 2 * unit);
    }
  }
  for (const qty of [0, -1, 1.5, NaN, Infinity, 9]) assert(context.recycleQuote(98, qty, 'mat').error);
  assert(context.recycleQuote(999, 1, 'mat').error);
  assert(context.recycleQuote(98, 1, 'invalid').error);
  state.inv.mats.water = 999;
  assert(context.recycleQuote(98, 1, 'mat').error);
  assert(!context.recycleQuote(98, 8, 'coin').error);
  state.inv.mats.water = 997;
  context.CG.recycleOpen(); dialog.nodes['.rc-max'].onclick();
  assert.equal(dialog.nodes['.rc-qty'].value, 2);
  confirmed = false; dialog.nodes['.rc-submit'].onclick(); assert.equal(state.inv.dup[98], 8);
  confirmed = true; dialog.nodes['.rc-submit'].onclick(); dialog.nodes['.rc-submit'].onclick();
  assert.equal(state.inv.dup[98], 6); assert.equal(state.inv.mats.water, 999);
  assert.equal(saves, 1); assert.equal(uploads, 1);
  context.CG.recycleOpen(); dialog.nodes['.rc-kind'].value = 'coin'; dialog.nodes['.rc-kind'].onchange();
  dialog.nodes['.rc-qty'].value = '6'; dialog.nodes['.rc-qty'].oninput(); dialog.nodes['.rc-submit'].onclick();
  assert.equal(state.inv.dup[98], 0); assert.equal(coins, 600);
  state.inv.dup[98] = 1; context.CG.recycleOpen();
  dialog.nodes['.rc-kind'].value = 'coin'; dialog.nodes['.rc-kind'].onchange();
  state.inv.dup[98] = 0;
  dialog.nodes['.rc-submit'].onclick(); assert.equal(coins, 600);
  state.inv.dup[98] = 1; context.CG.recycleOpen();
  dialog.nodes['.rc-kind'].value = 'coin'; dialog.nodes['.rc-kind'].onchange();
  username = 'other';
  dialog.nodes['.rc-submit'].onclick(); assert.equal(state.inv.dup[98], 1);
  assert.equal(JSON.stringify(state.cards), originalCards); assert.equal(JSON.stringify(state.teams), originalTeams);
  assert.equal(saves, 2); assert.equal(uploads, 2);
  console.log(`PASS: ${path.relative(root, dir) || '.'}: all rarities, validation, capacity, confirmation, one-shot submit, rewards, account guard and character/team preservation`);
}
