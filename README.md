# 🐍 貪吃蛇 Snake

**🎮 立即遊玩：<https://ychung1998.github.io/game-snake/>**

經典貪吃蛇。純前端 Vanilla JS 實作，核心邏輯（移動／吃食物／撞牆撞自己判斷）拆成獨立模組 `snake-logic.mjs`，方便單元測試；`script.js` 只負責畫面（Canvas）與互動。

## 怎麼玩

1. 方向鍵（或 `WASD`／手機滑動）改變蛇的方向；不能直接 180 度反向自殺，反向鍵會被忽略。
2. 吃到紅色食物會變長 +1 分，速度也會隨分數逐漸加快，並有擴散特效與音效。
3. 撞到牆壁或撞到自己的身體，遊戲結束。
4. `空白鍵` 或按鈕可暫停／繼續。
5. **重新開始**：清空棋盤重新來過。
6. 🔊／🔇：切換音效開關（設定會記住）。
7. **📜 歷史紀錄**：記錄每一局結束時的分數與時間，破紀錄會特別標註，存在瀏覽器 `localStorage`，最多保留 20 筆。

## 功能

- 固定配色：蛇頭／蛇身／食物都是專屬固定顏色，蛇頭有眼睛辨識方向
- 吃到食物有擴散特效動畫，並隨分數增加提速
- 基本遊戲音效：吃食物、轉彎、遊戲結束，全部用 Web Audio API 即時合成，無需外部音檔
- 歷史紀錄面板（含破紀錄標註）
- 最高分記錄（`localStorage`）
- 暫停／繼續、鍵盤與觸控滑動皆支援

## 本機試玩

```bash
cd game-snake
python3 -m http.server 8000
# 開 http://localhost:8000（不能直接雙擊 index.html，ES module import 會被 file:// 擋）
```

## 跑測試

```bash
node --test "tests/**/*.test.mjs"   # 9 個案例，涵蓋移動/吃食物/撞牆/撞自己/禁止反向/食物放置
```

## CI/CD

`.github/workflows/ci-deploy.yml`：push 到 `main` → 跑 `node --test` → **全綠才部署** Pages；PR 只跑測試不部署。
啟用方式：repo **Settings → Pages → Source 改選 "GitHub Actions"**。

## 檔案

| 檔案 | 說明 |
|---|---|
| `snake-logic.mjs` | 純函式核心邏輯（移動/吃食物/撞牆撞自己/禁止反向），無 DOM 依賴 |
| `script.js` | Canvas 畫面渲染、遊戲迴圈、鍵盤/觸控輸入、音效、歷史紀錄 |
| `style.css` | 版面與固定配色 |
| `tests/snake-logic.test.mjs` | Node 內建測試框架（`node --test`） |
