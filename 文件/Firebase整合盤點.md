# Firebase 整合盤點（Spark 免費方案）

> 目標：在 **每月費用 0 元** 的前提下整合 Firebase。只用 Spark 免費方案，不綁信用卡、不升級 Blaze、不用 Cloud Functions／Cloud Storage／Cloud Run、不用付費第三方 API。
>
> 本文件是「第 0 階段：盤點＋備份＋監控頁」的產出，也是後續遷移階段的對照表。

## 一、架構原則：GAS 驗證＋Firebase 鏡像

免費方案沒有 Cloud Functions，Firebase 端**沒有可信任的伺服器**。安全規則只能檢查資料格式，算不了「錢包夠不夠、獎勵有沒有領過」這種跨資料邏輯——所以：

- **正式資料＝Apps Script（GAS）＋試算表**：所有金金錢、領獎、交易、存檔寫入一律經 GAS 驗證。GAS 免費，不屬於 Firebase 付費服務。
- **Firebase＝鏡像與即時推送層**：GAS 驗證完後把「可以公開／屬於本人的最新狀態」鏡像到 RTDB／Firestore，前端直接讀，不必每次掃試算表。
- 前端驗證只當使用者體驗提示，**不宣稱能防作弊**。

## 二、現況盤點

### GAS 指令碼檔（14 支）

| 檔案 | 角色 | Firebase 使用 |
|---|---|---|
| 星語魔法學院雲端.gs | 主入口 doPost／所有正式資料 | `socFb`（RTDB REST，FB_SECRET 認證）、`socToken`（自訂登入憑證，GUILD_SA 簽發） |
| 星語即時層.gs | 公開狀態推送 | `fbMark`/`fbFlush` → RTDB `pub/`（世界王血量、活動版本、GM 廣播） |
| 星語公會.gs | 公會系統 | `gdCall` → **Firestore REST**（公會文件，GUILD_SA OAuth） |
| 其他 11 支（公會戰、同樂會、咖啡館、大陸、跨站、交易所、學習等） | 各功能正式資料 | 不直接打 Firebase，經主檔案 helper |

### RTDB 樹（`firebase/database.rules.json`，emulator 測試 29 項全過）

| 節點 | 用途 | 寫入者 |
|---|---|---|
| `pub/` | 公開狀態（世界王、活動、GM 廣播） | GAS（密鑰），人人可讀 |
| `presence/{uid}` | 在線人數統計（本人可寫/刪，無人可讀） | 前端連線時 |
| `multiplayer/` | 多人對戰房間（room 式結構） | 前端（mp token） |
| `party/` | 同樂會搶答房間 | 前端（pt token） |
| `cafe/` | 咖啡館協作房間 | 前端（cf token） |
| `soc/` | 通訊錄即時層：好友關係鏡像 `m`、密語 `dm`、未讀 `un`、訊號 `in`、禁言 `ban`、設定 `cfg`、信箱鏡像 `mail` | 密語/未讀由前端寫（規則驗證），其餘 GAS 鏡像 |

### Firestore（`firebase/firestore.rules`）

- 公會系統文件（`guilds/…`）：GAS 用 `GUILD_SA` 服務帳戶走 OAuth 寫入；玩家端目前**不直接讀**，前端都走 GAS。
- 其餘玩家資料（角色、錢包、卡片、背包、學習紀錄）**還沒有**進 Firestore——那是遷移階段的目標。

### 登入

- 玩家登入仍走 GAS `login`（帳密＋session token）。
- Firebase 身分是「第二層」：`socAuth`／`mpAuth` 等動作用 GUILD_SA 簽 Firebase 自訂憑證（custom token），uid＝星語 ID，claim 標記用途（`soc`/`mp`/`pt`/`cf`）。
- **還沒有統一 Firebase Auth**——現況是每個功能各自拿 token。

### 備份機制（已有）

- `adminBackup`：管理中心手動整本試算表匯出。
- `dailyBackup`：每日排程自動備份到 Drive。
- 遷移前仍需：確認備份涵蓋所有試算表、做一次還原演練。

## 三、Spark 免費額度（監控頁的對照基準）

| 項目 | 每日／總量上限 | 目前估算方式 |
|---|---|---|
| RTDB 同時連線 | 100 | `presence/` 鍵數 |
| RTDB 儲存 | 1 GB | 無法由 GAS 估算 → 看主控台 |
| RTDB 下載 | 10 GB／月 | 無法由 GAS 估算 → 看主控台 |
| Firestore 讀取 | 50,000／日 | `gdCall` 計數（`fsr`） |
| Firestore 寫入＋刪除 | 20,000／日 | `gdCall` 計數（`fs`） |
| Firestore 儲存 | 1 GB | 看主控台 |
| Authentication | 無限（Spark） | — |

## 四、第 0 階段完成項目

1. **用量計數** `fbuHit`：記憶體累計、`socFlush` 時一次寫進指令碼屬性 `FBU_{日期}`（留 45 天），不拖慢請求。
   - `socFb` → `rtdb`；`fbFlush`（即時層）→ `pub`；`gdCall` → `fs`／`fsr`；`doPost` → `api_{模組}`（分桶見 `fbuGroup`）。
2. **功能開關** `fbFeat`：指令碼屬性 `FB_FEAT`＝`{pub, soc, mail}`，txCache 快取 60 秒。
   - `pub`＝公開推送；`soc`＝通訊錄＋密語＋信箱整個即時層（主開關）；`mail`＝信箱鏡像（可在 `soc` 開著時單獨關）。
   - 關閉後前端自動退回 Apps Script 舊模式，功能不會壞、只是變慢。
3. **`adminFb` 動作**（超級 GM）：`op:'get'` 回傳近 14 天計數＋即時連線數＋開關狀態；`op:'feat'` 改開關並記操作紀錄。
4. **管理中心「📈 Firebase 用量」頁**：連線/額度百分比色條（50% 黃、75% 橘、90% 紅警示）、今日各模組估算、近 14 天逐日表、三個暫停開關。**頁面數字是網站估算，不是官方計費數據。**
5. **在線統計**：`presence/{uid}`——連上即時層時寫入、斷線自動移除；安全規則只准本人寫、任何人都讀不到（計數由 GAS 用密鑰讀）。

## 五、遷移路線圖（後續階段，未定案）

| 階段 | 內容 | 備註 |
|---|---|---|
| 1 ✅ | 統一 Firebase Auth：`fbAuth` 動作一次簽發 `{soc, mp, pt, cls, cf}` 全部 claim；前端 `js/fbauth.js` 共用一個 app＋一條連線 | 玩家端 social/multi/party 已接入；同樂會 staff（不同 uid）和咖啡館（其他站）維持各自登入；每分頁連線數從最多 3 條降為 1 條 |
| 2 ✅ | 存檔 Firestore 鏡像：`writeSave` 驗證寫入後鏡像到 `players/{uid}`；前端 `ZFB.fsGet` 用 ID token 走 Firestore REST 直接讀 | 寫入仍只能經 GAS；鏡像壞了自動回 `download` 動作＋`saveSync` 補建 |
| 3 ✅ | App Check＋Remote Config 基礎建設：`firebase-app-check-compat.js`、`firebase-remote-config-compat.js` 已 vendor；`ZFB` 在 `cloud-config.js` 填了 `appCheck` 站台金鑰就自動啟動；`ZFB.rcGet(key, dft)` 提供非敏感設定讀取 | 主控台建 reCAPTCHA v3 → 填金鑰 → 觀察後才「強制執行」（步驟見雲端設定說明） |
| 4 | 資料遷移＋10 位學生負載測試（連線、額度、權限） | 先完整備份再動 |

### Phase 1 細節

- `fbAuth` 依功能開放狀態給 claim：`soc` 看 `fbFeat('soc')`、`mp` 看 `mpReady()`、`pt` 看同樂會開放與測試名單（含 `cls` 班級鍵）、`cf` 看咖啡館開放與模式。
- `js/fbauth.js`（`window.ZFB`）：`ZFB.go(api)` 回傳 `{db, uid, claims, feat}`，憑證 55 分鐘內重用不重新簽；app 只有一個 `'zfb'`，功能關閉只拆自己的監聽器、不刪 app。
- 各前端檢查自己的 claim（`soc`/`mp`/`pt`），缺了就退回舊模式或顯示未開放——功能暫停開關對新連線即時生效。
- 在線人數：`presence/`（通訊錄層）∪ `multiplayer/presence/`（多人層）的 uid 聯集。

### Phase 2 細節

- 鏡像文件 `players/{星語ID}`：`{rev, at, h, data}`，`data` 是整份存檔的 JSON 字串；`h`＝saveHash，前端先小讀 `rev+h` 比對，一樣就不用下載整份。
- 寫入點只有一個：`writeSave` 結尾的 `fsSavePush`（走 `socDefer`，離開鎖才打 Firestore REST，失敗不影響存檔）。
- `firestore.rules`：`players/{uid}` 只准 `request.auth.uid == uid` 讀，不開放寫；服務帳戶（GAS）繞過規則。
- 前端 `fsDownload`（index.html）：ZFB 登入 → `fsGet` 拿鏡像 → `h` 相同回 `same`（不重傳）→ 缺/舊回 GAS `download` 並呼叫 `saveSync` 自癒補建。`save` 功能開關（用量頁第 4 個）可整個關掉。
- 「🔥 同步好友到 Firebase」按鈕現在會連存檔鏡像一起整建（回報「好友 X 對、信箱 Y 人、存檔 Z 份」）。

### Phase 3 細節

- **App Check**：`ZODIAC_CLOUD.appCheck` 填 reCAPTCHA v3 站台金鑰 → ZFB 建 app 後、簽入前啟動 `appCheck.activate(ReCaptchaV3Provider)`；RTDB／Firestore 請求自動帶 App Check token。留空＝不啟用、功能照舊。主控台「強制執行」要等新前端全數更新後再開（GAS 用密鑰／服務帳戶，不受影響）。
- **Remote Config**：`ZFB.rcGet('key', dft)` → 字串 Promise，5 分鐘抓一次（`minimumFetchIntervalMillis`）；參數在主控台 Remote Config 編輯，免部署、只放公開資訊。
- 兩個 SDK 都是按需載入（`js2` lazy load），沒設定不會多下載 ~76KB。

### 免費額度守則（實作時遵守）

- 不每秒寫 Firestore；只鏡像有變動的資料；前端用本地快取＋監聽取代輪詢。
- 離開頁面解除監聽（`fb.base` 統一移除）；房間式結構已在用。
- 排行榜分頁＋快取；斷線重連與存檔失敗要有提示。
