=== VRoid Studio 男女角色模型 (.vrm) 匯入說明 ===

桌面上的 `model.vroid` 與 `mode_femalel.vroid` 是 VRoid Studio 的專案編輯檔（內部僅含參數配方與縮圖，不含編譯好的 3D 三角網格），因此系統已先擷取兩張真實頭像（`male_thumb.jpg` / `female_thumb.jpg`）並搭配客製動漫男女 3D 模型讓遊戲立即運作。

想直接套用你在 VRoid 捏好的完整 3D 網格，只要 2 個步驟：
1. 用 **VRoid Studio** 分別打開 `model.vroid` 與 `mode_femalel.vroid`，點選右上角 **匯出 → 匯出 VRM（Export as VRM）**，分別存成：
   - `public/models/male.vrm`
   - `public/models/female.vrm`
2. 打開 `public/models/manifest.json`，改成：
   ```json
   {
     "maleModel": "male.vrm",
     "femaleModel": "female.vrm"
   }
   ```
3. 重新整理瀏覽器，遊戲就會自動載入兩份真實 VRM 模型並套用 Toon Shader、黑描邊、AI 隨機髮色／瞳色／背號與第一人稱手部裁切！
