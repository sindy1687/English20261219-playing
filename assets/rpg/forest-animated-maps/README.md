# 森林地圖動畫

完整解壓縮 ZIP，雙擊 `preview.html`。右側可選 10 張地圖，逐項開關動畫，也能暫停播放。按「調整動畫位置」後即可重新定位效果，或者載入替換用底圖。

- `maps/` 是 10 張 960 × 640 的 WebP 底圖。
- `map-effects.js` 是透明 Canvas 動畫與各地圖的效果設定。
- `preview.html` 可離線操作。下載效果設定可匯出調整後的 JSON。

## 疊進遊戲

將 Canvas 疊在同樣比例的地圖底圖上，再載入 `map-effects.js`。在遊戲的繪圖迴圈中，將畫布的 Context、當前地圖的效果和經過秒數傳入 `ForestMapEffects.paint(ctx, effects, seconds)`。地圖 ID 與預設效果可由 `ForestMapEffects.stages` 取得。使用匯出 JSON 時，先篩掉 `enabled === false` 的效果。效果的 `x` 與 `y` 使用 0 到 1 的相對座標，`size` 以底圖寬度為基準。

Canvas 會清空疊層再畫當前影格。請使用專用動畫畫布，讓地圖、角色和碰撞邏輯各自更新。
