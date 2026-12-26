const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const roots = [root, ...fs.readdirSync(root, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'js/market.js')))
  .map(d => path.join(root, d.name))];

for (const dir of roots) {
  // Execute the actual card definitions rather than assuming card IDs or counts.
  const game = fs.readFileSync(path.join(dir, 'js/cardgame.js'), 'utf8');
  const context = { window: {} };
  const end = game.indexOf('var CARD_SKILLS =');
  assert(end > 0);
  vm.runInNewContext(game.slice(0, end) + '\nwindow.catalog = CARDS;})();', context);
  const catalog = context.window.catalog;
  const gasDir = path.join(dir, 'GAS');
  const source = fs.readdirSync(gasDir).map(f => fs.readFileSync(path.join(gasDir, f), 'utf8'))
    .find(s => s.includes('function mktCardRar'));
  let cfg = {};
  const cloud = { cfgPub: () => cfg, RARS: ['N', 'R', 'SR', 'SSR'] };
  vm.createContext(cloud);
  vm.runInContext(source.slice(source.indexOf('var MKT_BASE ='), source.indexOf('function mktBans()')), cloud);
  for (const card of catalog) {
    assert.equal(cloud.mktCardRar(card.id), card.rar, `${card.id}: ${card.zh}`);
    assert.equal(cloud.mktRule({ items: {} }, 'dup:' + card.id).ok, true);
    assert.equal(cloud.mktRule({ items: { ['dup_' + card.rar]: { on: false } } }, 'dup:' + card.id).ok, false);
  }
  assert.equal(cloud.mktCardRar(999), '');
  cfg = { cards: { 98: { off: true }, 99: { rar: 'R' } }, added: [{ id: 1001, from: 99 }] };
  cloud.MKT_RAR_MEMO = null;
  assert.equal(cloud.mktCardRar(98), '');
  assert.equal(cloud.mktCardRar(99), 'R');
  assert.equal(cloud.mktCardRar(1001), 'R');
  console.log(`PASS: ${path.relative(root, dir) || '.'}: ${catalog.length} cards, disabled rules and config overrides`);
}
