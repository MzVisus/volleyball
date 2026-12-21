# 自訂音效替換指南（ACE POINT 3D）

本遊戲內建「室內體育館迴音合成音效＋場館氣氛＋比賽 BGM」，不需要放任何檔案就能直接播放。
如果你想把其中任何一個音效換成自己喜歡的真實錄音或 BGM（支援 .mp3 / .wav / .ogg）：

1. 把音檔複製到這個資料夾（`public/sounds/`）。
2. 打開同資料夾的 `manifest.json`，把對應欄位的空字串改成你的檔名，例如：
   ```json
   "spike_sweet": "my_haikyuu_spike.mp3",
   "bgm": "match_theme.mp3"
   ```
3. 重新整理瀏覽器即可自動載入生效！未填寫的項目會自動維持內建的體育館合成音效。

### 可替換音效代號對照表
- `spike_sweet`：甜蜜點重扣／超速跳發
- `spike`：一般扣球／發球
- `float`：飄球發球／空中飄球
- `tip`：滾輪吊球／輕吊
- `receive`：低手墊球
- `set`：高手托球／舉球
- `shank`：接噴／打身
- `block`：雙手攔網封殺
- `dive`：魚躍撲救滑地
- `squeak`：球鞋急停摩擦木地板
- `bounce`：球落地彈跳
- `net`：觸網／打網帶
- `whistle_short`：短哨（開球／得分）
- `whistle_long`：長哨（比賽結束）
- `crowd_cheer`：觀眾得分歡呼
- `crowd_gasp`：觀眾驚呼（魚躍救球／觸網）
- `bgm`：比賽背景音樂（會自動循環播放）
