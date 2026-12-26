# 森林地圖動畫

完整解壓縮 ZIP，雙擊 `preview.html`。右側可選 10 張地圖，逐項開關動畫，也能暫停播放。按「調整動畫位置」後即可重新定位效果，或者載入替換用底圖。

- `maps/` 是 10 張 960 × 640 的 WebP 底圖。
- `map-effects.js` 是透明 Canvas 動畫與各地圖的效果設定。
- `map-portals.js` 與 `map-portals.json` 提供同一份傳送資料。共 9 條雙向路線、18 個傳送點。
- `preview.html` 可離線操作。下載效果設定可匯出調整後的 JSON。

## 疊進遊戲

將 Canvas 疊在同樣比例的地圖底圖上，再載入 `map-effects.js`。在遊戲的繪圖迴圈中，將畫布的 Context、當前地圖的效果和經過秒數傳入 `ForestMapEffects.paint(ctx, effects, seconds)`。地圖 ID 與預設效果可由 `ForestMapEffects.stages` 取得。使用匯出 JSON 時，先篩掉 `enabled === false` 的效果。效果的 `x` 與 `y` 使用 0 到 1 的相對座標，`size` 以底圖寬度為基準。

Canvas 會清空疊層再畫當前影格。請使用專用動畫畫布，讓地圖、角色和碰撞邏輯各自更新。

## 傳送定位

原點為底圖左上角，座標使用 960 × 640 底圖像素。圓形觸發區的中心是 `x, y`，半徑是 `radius`。前往 `targetMapId` 時，將角色腳底中心放在目的地的 `spawnX, spawnY`。落點與回程的觸發圈有一段距離。用 `ForestMapPortals.hit(mapId, x, y)` 可依角色腳底位置查出觸發點。

預覽可點地圖上編號或右側目的地，抵達後用黃色點標出落腳處。若載入不同構圖的底圖，預覽會隱藏這張替換圖的原版傳送點。

## 月光傳送陣

預覽從森林廣場開啟。點廣場右側帶三盞藍燈的石台，選擇村莊或冒險地圖。任意地圖都可選，無解鎖門檻，免葉子幣。選好後播放 0.6 秒啟動動畫，再在目的地已確認的安全路面落腳。取消可關閉視窗。

- 本體 `portal/moonleaf-base.webp`。
- 待機 `portal/moonleaf-idle.webp` 會循環播放，12 格、每格 125 毫秒。
- 啟動 `portal/moonleaf-activate.webp` 播放一次，8 格、每格 75 毫秒。
- 逐格圖 `portal/moonleaf-idle-sheet.webp` 是 4 欄 × 3 排，`portal/moonleaf-activate-sheet.webp` 是 4 欄 × 2 排。每格 384 × 384，從左到右，排完換下一排。
- 傳送陣在森林廣場，960 × 640 底圖腳點為 (656, 411)。`moonleaf-portal.js` 可按既有傳送座標讀取 10 個目的地。在 RPG 本體可用 64 像素互動半徑判斷玩家是否靠近。
