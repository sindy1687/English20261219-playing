const fs = require('node:fs');
const assert = require('node:assert/strict');
const rows = JSON.parse(fs.readFileSync('output/card-art-prompts/prompts.json','utf8'));
const cards = JSON.parse(fs.readFileSync('output/card-art-prompts/cards-current.json','utf8'));
const elements = {fire:'火',water:'水',wood:'木',light:'光',dark:'暗'};
const output=[];
for (const card of cards) {
  const stages=['N','R','SR','SSR'].map(t=>rows.find(r=>r.id===card.id && r.tier===t));
  assert.ok(stages.every(Boolean),card.zh);
  const identity=stages[0].prompt.split('Subject identity: ')[1].split('. ')[0];
  const scene=stages[0].prompt.split('Complete scene: ')[1].split('. Integrate')[0];
  const upgrades=stages.slice(1).map(s=>s.prompt.split('Signature evolution details: ')[1].split('\n\n')[0]);
  const countRule=card.id===63||card.id===75 ? '每格固定兩位原角色，各自全身完整，不多畫人。' : '每格只畫一位主角，不多畫人。';
  const prompt=`只生成一張「${card.zh}」的四階進化合圖，${elements[card.el]}屬性。精緻日系奇幻卡牌插畫。
四張卡片各自都必須直式2:3（寬:高），高大於寬；禁止橫式或正方形卡片。整張合圖建議2048寬×3072高，分成等大2×2四格，每格1024寬×1536高，可各自裁成一張直式卡片。必須每格都直式，不是只有外層畫布直式。左上N、右上R、左下SR、右下SSR，位置僅為指示，絕不能畫出字母。四格無框、無間距、無分隔線。
角色外觀：${identity}。
四格保持相同臉型、髮色、瞳色、物種和主要配色。${countRule}動物維持動物形態、龍形維持龍形；人形維持原樣。若附參考圖，保留角色身份，重新畫完整背景。
場景：${scene}。
每格都要有完整彩色前景、中景、遠景及地面或水面，場景填滿該格。禁止白底、透明底、棋盤格、純色或空白漸層背景；白衣、白毛、雪景物件可保留。
各格完整全身入鏡，頭腳、翅膀、尾巴、武器不裁切，角色含配件約占格高75–85%，保留邊距，不跨格。光影自然，臉部清楚，特效不能遮臉或使背景過曝。
左上N：基礎形態，簡單裝備，自然姿勢，少量裝飾，沒有後期大型光環，仍有完整場景。
右上R：稍有動感，少量屬性光效；${upgrades[0]}
左下SR：精緻材質，明顯覺醒升級，自信姿勢，適量粒子；${upgrades[1]}
右下SSR：最終進化，華麗層次、英雄姿勢、宏大屬性特效，保留原角色辨識度；${upgrades[2]}
圖片內完全禁止任何文字、漢字、英文字母、數字、稀有度標籤、標題、說明、簽名、Logo、浮水印、遊戲介面。衣服、武器、書頁、招牌及魔法陣也不得出現文字或仿文字；僅可使用抽象幾何與自然圖案。不加第五格或額外頭像。最後只輸出一張無文字四格合圖。`;
  const characters=Array.from(prompt).length;
  assert.ok(characters<=2000,`${card.zh}: ${characters} characters`);
  output.push({id:card.id,name:card.zh,filename:`card-${String(card.id).padStart(3,'0')}-n-r-sr-ssr-sheet.png`,characters,prompt});
}
let doc=`# 全部卡片四格合圖指令（每段2,000字以內）

88位角色，每位一段完整指令。每次複製一個指令區塊，生成一張2×2合圖：左上N、右上R、左下SR、右下SSR。每格都是直式2:3卡片，建議單格1024寬×1536高，整張2048寬×3072高。圖片不含任何文字，全部使用完整彩色背景。

每段均以中文字、英文字母、標點、空格及換行逐字計算，總長不超過2,000字元。角色與進化特徵保留英文描述，可直接使用，不必翻譯或拼接其他指令。

`;
for (const row of output) doc+=`## ${row.id}. ${row.name}（${row.characters}字元）\n\n`+'```text\n'+row.prompt+'\n```\n\n';
assert.equal(output.length,88);
assert.equal(new Set(output.map(r=>r.id)).size,88);
assert.equal(doc.split('```text').length-1,88);
for(const row of output){
  for(const stage of ['左上N：','右上R：','左下SR：','右下SSR：'])assert.ok(row.prompt.includes(stage));
  assert.ok(row.prompt.includes('完全禁止任何文字'));
  assert.ok(row.prompt.includes('禁止白底'));
  assert.ok(row.prompt.includes('每格1024寬×1536高'));
  assert.ok(row.prompt.includes('禁止橫式或正方形卡片'));
}
for(const prefix of ['', '星語魔法學院/'])fs.writeFileSync(prefix+'全部卡片四格合圖生成指令.md',doc);
fs.writeFileSync('output/card-art-prompts/four-panel-prompts.json',JSON.stringify(output,null,2));
assert.ok(fs.readFileSync('全部卡片四格合圖生成指令.md').equals(fs.readFileSync('星語魔法學院/全部卡片四格合圖生成指令.md')));
console.log(JSON.stringify({prompts:output.length,minCharacters:Math.min(...output.map(r=>r.characters)),maxCharacters:Math.max(...output.map(r=>r.characters)),mirrorsMatch:true}));
