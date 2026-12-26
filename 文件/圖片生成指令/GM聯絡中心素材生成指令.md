# GM 聯絡中心：圖片素材生成指令

本檔收錄 GM 聯絡中心的 7 張素材指令。每條指令都可以單獨複製、獨立使用，每次生成一張圖。

## 共同規格

- 風格：沿用星語魔法學院的紫金魔法學院風格，也就是深紫、薰衣草紫、金色描邊，加上星星與魔法光點，畫成可愛的奇幻動畫遊戲 UI。
- 背景：**純白背景、沒有任何文字、每張圖只有一個物件**，方便之後裁切去背。
- 參考圖：有參考圖時效果較好，請連同指令一起附上。建議附的參考圖寫在各條指令上方。
- 尺寸：如果生成工具不支援指定尺寸，就用最接近的比例生成，再裁切到建議尺寸。
- 存放位置：建議放在 `assets/cg/gm/`。圖做好後告訴 Claude，就能把遊戲裡目前的替代圖（現有的 `nav-mail.png` 和程式畫的信封）換成新素材。

| # | 素材 | 建議檔名 | 尺寸 | 用在哪裡 |
|---|---|---|---|---|
| 1 | 紫金魔法信封圖示 | `icon-gm-contact.png` | 512×512 | 首頁「聯絡 GM」按鈕圖示、聯絡中心標題 |
| 2 | 聯絡 GM 按鈕底板 | `btn-gm-contact.png` | 512×128 | 首頁「聯絡 GM」按鈕的金色底板 |
| 3 | GM 專屬徽章 | `badge-gm.png` | 256×256 | GM 回覆訊息旁、「GM 線上」標示 |
| 4 | GM 貓頭鷹信使 | `mascot-gm-owl.png` | 512×512 | 聯絡中心裡的吉祥物、沒有回報時的畫面 |
| 5 | 聯絡中心面板 | `panel-gm-contact.png` | 1024×900 | 聯絡中心視窗的外框 |
| 6 | 回報成功信封 | `icon-ticket-success.png` | 256×256 | 「回報已送出！」畫面 |
| 7 | 訊息通知底板 | `panel-gm-notification.png` | 768×160 | 「GM 回覆了你的回報」通知條 |

---

## 1. 紫金魔法信封圖示

建議產出：`assets/cg/gm/icon-gm-contact.png`（512×512，1:1）

參考圖（選用）：`assets/cg/nav-mail.png`、`assets/cg/menu-class.png`

```text
Create one game UI icon, square 1:1, 1024x1024 or larger, later downscaled to 512x512. Subject: a magical sealed envelope for a fantasy English-learning academy game. The envelope is cream-gold parchment with a thick polished gold rim and soft lavender inner shading. On the flap sits a round royal-purple wax seal stamped with a small four-pointed golden star. A few tiny golden sparkles and two small lavender star twinkles float close around the envelope. Slight three-quarter angle, gently tilted about 8 degrees, so it looks lively and premium. Style: cute polished anime fantasy mobile-game icon, purple-and-gold magic academy theme, smooth cel shading with soft gradients, crisp dark-brown outline, gentle rim light, high readability when shrunk to 64 pixels. Composition: exactly one centered object filling about 80% of the canvas with even margins on all sides. Background: pure flat white #FFFFFF, no shadow on the ground, no gradient, no scenery. No text, no letters, no numbers, no logo, no watermark, no frame, no button shape, no extra objects.
```

## 2. 聯絡 GM 按鈕底板

建議產出：`assets/cg/gm/btn-gm-contact.png`（512×128，4:1）

參考圖（建議附）：`assets/cg/btn-capsule-lavender.png`（首頁其他左側按鈕的底板）

```text
Create one wide game UI button plate, aspect ratio 4:1, 2048x512 or larger, later downscaled to 512x128. Subject: an empty horizontal capsule-shaped button for a fantasy magic academy game, matching a set of lavender side-menu buttons but marked as special. Shape: a long pill with fully rounded ends. Fill: soft lavender-to-violet vertical gradient with a glossy highlight band across the top third. Border: a double rim, an outer polished gold rim and an inner thin cream line, with small gold filigree curls and a tiny four-pointed star ornament at each rounded end. On the left end, leave a clean circular inset area about the height of the button for an icon to be placed later, framed by a thin gold ring. The center area stays smooth and empty for text that will be added in code. Style: cute polished anime fantasy mobile-game UI, purple-and-gold theme, crisp edges, soft inner shading, consistent top-left lighting. Composition: exactly one button, horizontally centered, filling about 94% of the width with small even margins. Background: pure flat white #FFFFFF, no drop shadow on the background. No text, no letters, no icon inside the circle, no logo, no watermark, no extra objects.
```

## 3. GM 專屬徽章

建議產出：`assets/cg/gm/badge-gm.png`（256×256，1:1）

參考圖（選用）：`assets/cg/top-logo-emblem.png`

```text
Create one game UI emblem badge, square 1:1, 1024x1024 or larger, later downscaled to 256x256. Subject: an official game-master badge for a fantasy magic academy, used to mark staff messages. Design: a round shield-like medallion with a deep royal-purple enamel center and a thick polished gold rim with tiny engraved dots. In the center, a small golden crown with three points and violet gem studs, sitting above a glowing four-pointed star. Two small golden laurel branches curve along the lower rim, and a short cream ribbon tail peeks out at the bottom without any writing. Subtle magical glints on the gold. Style: cute polished anime fantasy mobile-game insignia, purple-and-gold theme, clean cel shading, crisp outline, must stay readable at 32 pixels. Composition: exactly one centered badge filling about 82% of the canvas with even margins. Background: pure flat white #FFFFFF, no ground shadow, no scenery. No text, no letters such as GM, no numbers, no logo, no watermark, no extra objects.
```

## 4. GM 貓頭鷹信使

建議產出：`assets/cg/gm/mascot-gm-owl.png`（512×512，1:1）

參考圖（建議附，讓角色和首頁的貓頭鷹一致）：`assets/cg/stardust-owl-full.png`

```text
Create one cute mascot character illustration, square 1:1, 1024x1024 or larger, later downscaled to 512x512. Subject: the academy's wise owl messenger who delivers letters between students and the game masters. A plump, friendly brown-and-cream owl with big round golden eyes, small round gold-rimmed glasses and a tiny dark-purple graduation cap with a gold tassel. It wears a short royal-purple cape with gold trim and a small gold star clasp. The owl holds a sealed cream-gold envelope with a purple star wax seal in one wing, raised proudly toward the viewer, and gives a warm reassuring smile, as if saying your message has arrived. A messenger satchel with a gold buckle hangs at its side. A few tiny golden sparkles float nearby. If a reference owl image is attached, keep the same species, face, feather colors and glasses, and change only the pose, cape, cap and envelope. Style: cute polished anime fantasy mobile-game mascot, purple-and-gold magic academy theme, soft cel shading, clean dark-brown outline, appealing for children. Composition: exactly one character, full body from cap to talons, centered, filling about 85% of the canvas height with even margins. Background: pure flat white #FFFFFF, no ground, no shadow, no scenery. No text, no letters, no speech bubble, no logo, no watermark, no extra characters.
```

## 5. 聯絡中心面板

建議產出：`assets/cg/gm/panel-gm-contact.png`（1024×900，約 8:7）

參考圖（選用）：GM 聯絡中心的設計示意圖

```text
Create one empty game UI window frame, landscape about 8:7, 2048x1800 or larger, later downscaled to 1024x900. Subject: an ornate dialog panel for a fantasy magic academy game, with a blank interior that will be filled with a form in code. Structure: a large rounded rectangle. The interior is smooth warm cream parchment #FFF8EC, completely plain and evenly lit, with no texture patterns, no lines and no printed content. The border is a deep royal-purple band about 4% of the panel width, edged on both sides with polished gold trim. At the top, a separate horizontal header strip about 11% of the panel height, in purple-to-violet gradient with gold edges, left empty for a title. Decorations only on the frame: elegant gold filigree scrolls at the four corners, a small four-pointed gold star centered on the top edge and another centered on the bottom edge, and tiny star sparkles on the corner ornaments. Keep every decoration outside the cream interior so the content area stays clean. Style: cute polished anime fantasy mobile-game UI, purple-and-gold theme, crisp symmetrical design, perfectly front-facing with no perspective tilt. Composition: exactly one panel, centered, filling about 96% of the canvas with small even margins. Background: pure flat white #FFFFFF, no outer drop shadow. No text, no letters, no icons inside the panel, no form fields, no buttons, no logo, no watermark.
```

## 6. 回報成功信封

建議產出：`assets/cg/gm/icon-ticket-success.png`（256×256，1:1）

參考圖（建議附，讓兩個信封一致）：第 1 張做好的 `icon-gm-contact.png`

```text
Create one game UI success icon, square 1:1, 1024x1024 or larger, later downscaled to 256x256. Subject: a magical envelope that has just been sent successfully. The same cream-gold parchment envelope with a gold rim and a royal-purple star wax seal, shown flying slightly upward and to the right, with two small cream-and-gold feathered wings on its sides. A short curved trail of golden sparkles and tiny lavender stars follows behind it. In the upper right corner, attached to the envelope, sits a round bright green-and-gold check-mark medallion showing that the message was delivered. If a reference envelope image is attached, keep the same envelope design and colors. Style: cute polished anime fantasy mobile-game icon, purple-and-gold theme with a single cheerful green accent, smooth cel shading, crisp outline, readable at 64 pixels. Composition: exactly one centered object group, filling about 80% of the canvas with even margins. Background: pure flat white #FFFFFF, no ground shadow, no scenery. No text, no letters, no numbers, no logo, no watermark, no extra objects.
```

## 7. 訊息通知底板

建議產出：`assets/cg/gm/panel-gm-notification.png`（768×160，約 4.8:1）

參考圖（選用）：`assets/cg/btn-capsule-lavender.png`

```text
Create one wide game UI notification banner plate, aspect ratio about 24:5, 2304x480 or larger, later downscaled to 768x160. Subject: an empty pop-up notification bar for a fantasy magic academy game, used when a game master replies to a student. Shape: a long horizontal rounded rectangle with softly rounded corners. Fill: deep royal-purple to violet gradient with a faint starry shimmer and a soft glossy highlight along the top edge. Border: polished gold rim with a thin inner cream line. On the left end, a round gold-framed inset area about the full height of the bar, left empty for an envelope icon added later. A small gold four-pointed star ornament sits at the top-right corner, and a few tiny golden sparkles trail along the lower edge. The middle and right areas stay smooth and empty for two lines of text added in code. Style: cute polished anime fantasy mobile-game UI, purple-and-gold theme, crisp edges, consistent top-left lighting, perfectly front-facing. Composition: exactly one banner, centered, filling about 95% of the width with small even margins. Background: pure flat white #FFFFFF, no outer drop shadow. No text, no letters, no icon inside the circle, no logo, no watermark, no extra objects.
```

---

## 生成後檢查

- 背景是不是純白、沒有灰色陰影或漸層（去背時才不會留下髒邊）。
- 圖裡有沒有多出文字、字母、數字或浮水印（AI 常會偷加，有的話重新生成）。
- 按鈕底板（第 2 張）、面板（第 5 張）、通知底板（第 7 張）中間要留空，文字和表單會由程式放上去。
- 第 1 張和第 6 張的信封要長得一樣；第 4 張貓頭鷹要和首頁的星塵貓頭鷹像同一隻。
- 縮小到實際大小（例如 64×64）時，圖示還看得清楚。
