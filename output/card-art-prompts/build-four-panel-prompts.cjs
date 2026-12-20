const fs = require('node:fs');
const assert = require('node:assert/strict');
const rows = JSON.parse(fs.readFileSync('output/card-art-prompts/prompts.json','utf8'));
const cards = JSON.parse(fs.readFileSync('output/card-art-prompts/cards-current.json','utf8'));
const elements = {fire:'火',water:'水',wood:'木',light:'光',dark:'暗'};
const positions = ['左上','右上','左下','右下'];
const tiers = ['N','R','SR','SSR'];
const output=[];
for (const card of cards) {
  const stages=tiers.map(t=>rows.find(r=>r.id===card.id && r.tier===t));
  assert.ok(stages.every(Boolean),card.zh);
  const identity=stages[0].prompt.split('Subject identity: ')[1].split('\n\n')[0];
  const scene=stages[0].prompt.split('Complete scene: ')[1];
  const descriptions=stages.map((s,i)=>s.prompt.split('\n\n')[2]);
  const filename=`card-${String(card.id).padStart(3,'0')}-n-r-sr-ssr-sheet.png`;
  const prompt=`請只生成「一張」完成的圖片：角色「${card.zh}」（${card.en}，${elements[card.el]}屬性）的 N、R、SR、SSR 四階進化 2×2 四格合圖。不是四個獨立輸出檔案，也不是四個角色同站在一個場景。

【畫布與精確分格】
整張為直式 2:3，目標尺寸 2048×3072 像素；若不支援，請採可用的最高解析度並保持 2:3。
整張畫布精確分成 2 欄×2 列，四格等寬等高，每格皆為直式 2:3 的完整插畫。
左上固定 N、右上固定 R、左下固定 SR、右下固定 SSR。這些名稱只作為構圖指示，圖片上不要出現文字或字母。
四格交界固定在畫布寬度與高度的各 50%；畫面無外框、無留白、無白色分隔線、無裝飾邊框、無格間間距。
每格的場景延伸到各自格子的四邊，不能跨越格線。不要把整張畫成連續全景。
若採 2048×3072，四格各為 1024×1536；完成後應可沿正中央直接裁成四張完整卡圖。

【固定角色外觀】
${identity}
四格都必須是上述同一角色，保持臉型、髮色、眼睛顏色、物種、基本體型與主要配色一致。動物維持動物形態、龍形維持龍形；原本為人形的角色維持人形。雙人角色的兩位成員在每格都要完整出現，不能拆成每格一人。
如果有附參考圖，保留參考圖的角色身份；不要沿用參考圖的白底或透明底。

【每格共用畫面要求】
精緻日系奇幻遊戲卡牌插畫，細膩材質、乾淨輪廓，四格使用一致的畫風與完成度。
每格都要畫出完整全身，包含頭頂、腳、耳朵、角、翅膀、尾巴與武器；不適用的器官不要增加。
各格角色含裝備約占該格高度的 75–85%，臉部位於該格上方約三分之一處，重要細節留在各格中央 80% 安全範圍，保留自然邊距，方便裁切。
角色、武器、翅膀、尾巴、魔法陣、光效均不得伸入其他格。每格必須能單獨裁下來使用。
每格都必須有前景、中景、遠景、地面或水面，以及與角色一致的環境光影。禁止只有主角加單色漸層的空背景。
四格全部為不透明的完整彩色場景；禁止白底、近白色空白攝影棚背景、透明底、去背效果或棋盤格。白毛、白衣與雪景物件可保留，但不能用白色空白畫布代替環境。
不要名稱、文字、數字、N/R/SR/SSR 字樣、浮水印、Logo、卡框或遊戲介面。不要額外頭像、設定稿、特寫小窗或第五格。
光效不能遮住臉，也不能將背景過曝成白色。四階可使用不同動作與場景視角，但角色身份和世界觀要一致。

【完整場景與世界觀】
${scene}
四格使用上述同一類環境作為基礎；N 是日常場景，R 增加屬性細節，SR 呈現覺醒場所，SSR 呈現壯麗的最終進化場景。每格都需要具體可辨的建築、植物、岩石、水域或其他環境內容。

${descriptions.map((d,i)=>`【${positions[i]}：${tiers[i]} 階】\n${d}`).join('\n\n')}

最終只輸出一張含上述四格的完整彩色圖片。嚴格保持「左上 N、右上 R、左下 SR、右下 SSR」，不要改成橫向四連圖、直向四連圖或不等大的格子。`;
  output.push({id:card.id,name:card.zh,filename,prompt});
}
let doc=`# 全部卡片：一張生成 N／R／SR／SSR 四格合圖\n\n共 ${cards.length} 位角色、${output.length} 段可直接複製的完整指令。每次複製一位角色的整個指令區塊，要求生成一張 2×2 四格合圖；全套共 ${cards.length} 張合圖，裁開後共 ${cards.length*4} 張階段立繪。不是把全部角色擠進同一張圖。\n\n固定位置：左上 N、右上 R、左下 SR、右下 SSR。所有格子都使用完整彩色背景，不使用白底或透明底。\n\n每段都含完整角色外觀、場景與四階變化，不必另外拼接通用指令；有現有立繪可一起附上，沒有也可直接使用文字。建議以角色名稱搜尋本文。\n\n建議畫布 2048×3072，每格 1024×1536。若生成工具只支援其他尺寸，以其支援的最高直式 2:3 尺寸為準；四格布局和尺寸仍需以生成結果檢查。此檔只有指令，尚未生成圖片或修改遊戲引用。\n\n`;
for(const row of output){
  doc+=`## ${row.id}. ${row.name}\n\n建議合圖檔名：\`${row.filename}\`\n\n`+'```text\n'+row.prompt+'\n```\n\n';
}
for(const prefix of ['', '星語魔法學院/'])fs.writeFileSync(prefix+'全部卡片四格合圖生成指令.md',doc);
fs.writeFileSync('output/card-art-prompts/four-panel-prompts.json',JSON.stringify(output,null,2));
assert.equal(output.length,88);
assert.equal(new Set(output.map(r=>r.id)).size,88);
assert.equal(doc.split('```text').length-1,88);
for(const row of output){
  for(const stage of ['【左上：N 階】','【右上：R 階】','【左下：SR 階】','【右下：SSR 階】'])assert.ok(row.prompt.includes(stage));
  assert.ok(row.prompt.includes('禁止白底'));
  assert.ok(row.prompt.includes('最終只輸出一張'));
  assert.ok(!row.prompt.includes('Create one finished vertical'));
}
assert.ok(fs.readFileSync('全部卡片四格合圖生成指令.md').equals(fs.readFileSync('星語魔法學院/全部卡片四格合圖生成指令.md')));
console.log('Verified 88 complete character prompts: one 2x2 sheet each, four tiers, matching document copies.');
