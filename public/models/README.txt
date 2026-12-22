=== 自訂 3D 動漫角色模型匯入說明 (Three.js / Web 版) ===

目前專案內尚未偵測到外來 .fbx / .glb 模型，因此遊戲預設使用「三段關節（上臂→手肘→前臂→手腕→手掌／手指）賽璐珞動漫 FPS 手臂模型」。

如果你想匯入自己的 3D 動漫角色（FBX / GLB / GLTF）：
1. 把模型檔（例如 `player_anime.glb` 或 `player_anime.fbx`）複製到這個 `public/models/` 資料夾中。
2. 打開 `public/models/manifest.json`，把 `"characterModel": ""` 改成 `"characterModel": "player_anime.glb"`。
3. 重新整理遊戲頁面，系統會自動：
   - 複製模型掛載在主攝影機下方作為 FPS Arms Viewmodel
   - 自動隱藏頭、軀幹與雙腿網格，僅保留左右上臂、前臂與手掌
   - 套用我們的熱血動漫 Toon Shader 與粗黑 Inverted Hull 外描邊
   - 自動綁定骨骼至排球動作狀態機（Idle / Bump / Set / Spike / Dive / Block）
