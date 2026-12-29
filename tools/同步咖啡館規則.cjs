/* 把 cafe/shared 的規則寫進 GAS/星語咖啡館.gs。改過規則或數值後執行：node tools/同步咖啡館規則.cjs（加 --check 只檢查）
 * 兩邊不一致時，雲端算的結果會和畫面不同，玩家的進度會跳回雲端版本。 */
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const F = 'GAS/星語咖啡館.gs', code = ['config', 'ingredients', 'dishes', 'furniture', 'people', 'grid', 'econ', 'land', 'staff', 'sim', 'shop', 'offline', 'save', 'act', 'street', 'race', 'coop'].map(f => rd('cafe/shared/' + f + '.js')).join(''), old = rd(F);
const nw = old.replace(/(\/\* cf-rules 開始 \*\/\n)[\s\S]*?(  \/\* cf-rules 結束 \*\/)/, (_, a, b) => a + code + b); if (!nw.includes(code)) throw new Error('找不到寫入位置');
if (process.argv.includes('--check')) { console.log(old === nw ? '✅ 一致' : '❌ 不一致，請執行 node tools/同步咖啡館規則.cjs'); process.exit(old === nw ? 0 : 1); }
if (old !== nw) fs.writeFileSync(path.join(ROOT, F), nw); console.log('已同步，' + Math.round(nw.length / 1024) + ' KB');
