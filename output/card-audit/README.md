# 卡片立繪檢查與修正

本次檢查 88 位角色、292 個直接指定的階段／立繪引用；另檢查含頭像與完整立繪在內的 390 個資產路徑。以人物大小、留白、臉部裁切、缺圖、棋盤格與合圖殘片為檢查重點。

## 補畫與重畫：11 張

| 角色／階段 | 原問題 | 新檔案（assets/cg/） |
| --- | --- | --- |
| 白羊侍童 R | 圖檔不存在 | zside-01-r.png |
| 烈焰精靈 | 棋盤格烙在原圖、橫式構圖 | art-blaze-elemental-v2.png |
| 潮汐精靈 | 棋盤格烙在原圖、橫式構圖 | art-tide-elemental-v2.png |
| 翠葉精靈 | 棋盤格烙在原圖、橫式構圖 | art-verdant-elemental-v2.png |
| 星輝精靈 | 棋盤格烙在原圖、橫式構圖 | art-starlight-elemental-v2.png |
| 世界樹守護者 N | 臉部缺少五官、上緣合圖殘片 | world-tree-n-v2.png |
| 世界樹守護者 R | 上緣合圖殘片 | world-tree-r-v2.png |
| 星語法師 N | 上緣多出其他圖格的頭髮 | star-word-mage-stage1-v2.png |
| 聖光騎士 SR | 左上角多出其他圖格的服裝 | holy-knight-stage3-v2.png |
| 暗月祭司 N | 上緣多出其他圖格的頭髮／衣料 | dark-moon-priest-n-v2.png |
| 太陽祭司 N | 右上角多出其他圖格的法杖／衣料 | solar-priest-n-v2.png |

新圖保留角色的主要髮色、服裝、道具與階段特色，使用 imagegen 重畫。原有檔案保留，新版透過 cardgame.js 引用；缺失的白羊侍童 R 則補到原定路徑。

## 顯示設定

- `card-art.css` 集中管理 24 個星座眷屬造型的縮放與定位，實際數值見 `adjustments.json`。
- 赤焰龍神、翡翠龍神、光之巨獸、深淵巨獸、星月獨角獸調整詳細頁的左右定位，避免臉部被裁掉。
- 縮放只作用於立繪，卡框、名稱與數值維持原有設定。
- 根目錄與「星語魔法學院」版本皆已同步；兩個 index.html 均載入新樣式，並更新腳本快取版本。

## 檢查與預覽

- [全部立繪預覽](gallery.html)：可切換原圖、詳細頁裁切與卡框，或只看重畫項目。
- [重畫後詳細頁預覽](redrawn-profile.png)
- [重畫後卡框預覽](redrawn-card.png)
- [留白調整前](browser-before.png)／[留白調整後](browser-after.png)
- [獸型角色定位](creatures-after.png)

已使用本機 Chrome 檢視所有階段的詳細頁裁切，並檢視修正項目的卡框呈現。這些預覽使用專案正式樣式及資產，但不是完整遊戲操作流程測試。JavaScript 語法與 git diff 格式檢查均通過。

森林騎士 N 在最初的合成縮圖中未顯示；單獨原圖與瀏覽器確認正常，因此未替換。
