# Steam 遊戲數據視覺化｜教授報告展示版

本專案為學校報告展示用途，採公開網址、無須登入、`noindex`，不主動提交搜尋引擎。請注意：無登入網址並非私人存取控制，網址被轉傳後其他人仍可觀看。

## 目前正式架構（GitHub Pages 靜態版）
- 網站託管：GitHub Pages，網址為 `https://b1312095-ai.github.io/steam-insight-dashboard-v1.2/`。
- 前端：React + Vite + Apache ECharts。
- 資料：30,624 筆遊戲資料分片存放於 `public/data/`；部署流程會先解壓資料套件，再驗證 manifest、SHA-256 與各分片筆數。
- 查詢：`static-api.js` 在瀏覽器載入靜態資料，提供篩選、搜尋、單款明細及七大分析頁統計；目前正式頁面不依賴 Cloudflare Worker 或 D1。
- 七大分析主題：市場總覽、玩家關注度與預估營收、工作室比較、遊戲類型、跨平台、定價折扣、玩家評價。

> 下方 Cloudflare Worker／D1 步驟及 v0.x–v1.2 記錄屬於舊版開發歷史，不是目前 GitHub Pages 正式版的必要部署步驟。

## v1.3 互動功能更新
- `PROJECT REPORT` 已改為可點擊的專案報告視窗，提供七個分析主題導覽與資料／統計解說。
- 遊戲搜尋結果顯示 Steam 封面縮圖；點選遊戲可開啟詳細資料框並連結 Steam 商店頁。
- 玩家評論數及預估營收排行榜圖表支援點選遊戲，封面圖片由 Steam CDN 即時載入並提供備援來源。

## 本機開發
```bash
npm install
npm run dev
```

本機開發請先執行 `npm install`，再以 `npm run dev` 啟動預覽；部署前可執行 `npm run build` 檢查正式編譯。GitHub Actions 會在推送至 `main` 時自動完成建置與 GitHub Pages 部署。

## 匯入資料
使用經確認的 Excel 主資料表 `Steam_PBI_主資料表`：
```bash
python scripts/export_d1.py "/path/to/Steam_PowerBI專用對齊資料集.xlsx"
```
產生 `games_import.sql` 後，先匯入測試 D1，核對筆數與 KPI，再匯入正式 D1。不要把 `games_import.sql` 或原始 Excel 放入網站靜態資產目錄或公開儲存庫。

## 舊版 Cloudflare Worker／D1 部署筆記（目前 Pages 版不需要）
1. 建立 D1，將 `wrangler.toml` 的 `database_id` 換成實際值。
2. 套用 `migrations/0001_schema.sql`。
3. 透過 Wrangler 將資料匯入 D1，依 Cloudflare 當時的 SQL 大小／批次限制分批處理。
4. 設定 Cloudflare Rate Limiting/WAF 規則及基本錯誤監控；Worker 記憶體內計數不能取代平台層限流。
5. 設定正式網域、`noindex`，確認 HTML header 與 meta robots 均有效。
6. 完成 `npm run build`、端對端測試及資料正確性驗收後才部署。

## 資料驗證紀錄
以目前提供的 Excel 實際測試匯入 SQLite：
- 主資料表 30,624 筆，AppID 不重複。
- 2016–2025 共 25,585 筆。
- `Total_Reviews = Positive + Negative`：錯誤 0 筆。
- `Positive_Rate = Positive / Total_Reviews`：錯誤 0 筆。
- `Est_Revenue = Price * Est_Owners_Mid`（容差 0.01）：錯誤 0 筆。
- 2016–2025 平均價格約 US$5.82745、加權好評率約 85.1015%、評論總數 96,075,844。

## 尚未完成／不可視為正式上線
- 前端仍需完成依賴安裝、編譯及瀏覽器測試。
- 全站基本篩選與部分分類圖表交叉篩選已接上伺服器端查詢；平台組合、散佈圖等仍未支援交叉選取。
- 七頁部分圖表仍需補齊規格細節（例如 100% 堆疊圖、排序控制、排行榜切換及圖表選取連動）。
- API 搜尋與單款明細介面已建立，仍需正式環境端對端測試。
- PNG 與彙總 CSV 匯出介面已加入，仍需瀏覽器實測。
- Kaggle 頁面標示 MIT 不代表 Steam/Steam Spy 上游資料或遊戲封面圖片自動取得同等授權。封面圖片由 Steam 官方 CDN 即時載入；Steam／Steam Spy 上游資料與遊戲圖片權利仍需獨立確認，封面顯示不代表取得圖片再散布授權。
- 不提供完整 Excel、JSON、逐筆明細 CSV 或可拼回完整資料集的匯出。

## v0.4 前端功能進度
- 已加入遊戲名稱搜尋介面（伺服器端搜尋、20 筆分頁）及單款遊戲詳細資訊面板。
- 已加入圖表 PNG 匯出、目前頁面統計彙總 CSV 匯出（不含逐筆遊戲明細）及圖表放大檢視。
- 年份改為單選，避免將多個年份組合傳入後端造成篩選錯誤；其他維度維持多選。
- 搜尋結果會遵守目前全站篩選條件；切換篩選時清除舊搜尋結果。
- 上述功能尚待依賴安裝、正式編譯及瀏覽器端測試，不能視為完整互動驗收通過。


## v0.4 交叉篩選進度
- 圖表點選可套用伺服器端交叉篩選，並同步重算 KPI、圖表、符合條件筆數及遊戲搜尋結果。
- 支援年份、主要遊戲類型、工作室類型、價格區間、免費／付費類別等可明確對應的分類圖表。
- 顯示目前圖表選取條件，並可清除交叉選取；全站篩選器與圖表交叉選取分開管理。
- 後端僅接受白名單欄位，選取值使用 SQL 參數綁定。
- 平台組合、散佈圖及不具備明確分類欄位的圖表尚未提供交叉選取。
- 本版尚未完成正式 npm build、瀏覽器互動測試或 Cloudflare 部署。


## v0.5 七頁圖表品質修正
- 定價頁「各遊戲分類價格區間分布」改為依主要類型分組、價格區間分層的堆疊長條圖，避免原先將同一分類重複列成多筆而無法正確表達各價格層。
- 修正定價頁折扣與評論散佈圖的資料查詢欄位，直接以折扣作為 X 軸、評論數作為 Y 軸。
- 針對支援的分析頁加入依當前查詢結果產生的重點觀察文字。
- 圖表支援堆疊系列呈現；好評率圖表的 Y 軸以百分比顯示。
- Worker JavaScript 語法檢查通過；npm install 執行逾時，因此本版尚無法完成 Vite 正式編譯及瀏覽器測試。

## v0.6 平台組合交叉篩選修正
- 平台組合統計改用固定且一致的七種組合名稱，修正僅支援 macOS 或僅支援 Linux 時出現前置「+」而與篩選選項不一致的問題。
- 平台組合分布圖可點選組合，透過後端白名單條件重新計算全頁統計與搜尋結果。
- 平台組合篩選條件採固定 SQL 條件片段，不接受任意欄位或使用者輸入的 SQL。
- `node --check worker/index.js` 通過；前端依賴安裝仍因目前執行環境 npm registry 連線逾時而未完成，因此尚未執行 Vite build 或瀏覽器測試。

## v0.7 排行榜與指標呈現修正
- 新增排行榜顯示切換：前 10、前 20、前 50，以及全部分類／最多 200 款遊戲。
- 排行榜筆數由前端以固定選項傳入，Worker 僅接受安全數值範圍；「全部」遊戲榜單最多回傳 200 款，避免一次輸出大量逐筆資料。
- 分類頁的遊戲類型排行、玩家關注度頁的評論／預估營收排行，以及評價頁的高口碑遊戲榜單會依選項更新。
- 修正定價頁「有折扣付費遊戲平均折扣」KPI 的百分比格式，避免將比例小數直接當成一般數值顯示。
- `node --check worker/index.js` 通過。尚未安裝前端依賴，故未執行 Vite build 或瀏覽器測試。


## v0.8 KPI 統計定義與中位數修正
- API 依分析頁回傳四張 KPI 的統計定義，前端直接顯示於各 KPI 卡片，區分加權好評率與遊戲平均好評率。
- 明確說明免費遊戲納入全體平均價格的方式、付費遊戲平均價格範圍、折扣平均的納入條件，以及預估營收／預估擁有者數的估計性質。
- 玩家關注度頁的預估擁有者數中位數改用 `ROW_NUMBER()` 與 `COUNT() OVER()` 找出中間一筆或兩筆後取平均，並排除 NULL，避免以複雜 LIMIT/OFFSET 算式造成難以維護。
- 尚未連接實際 D1 前，仍需以匯入後資料庫逐項比對七頁 KPI；本次不宣稱完成資料庫端到端驗收。

## v0.9 資料品質驗證工具
- 新增 `scripts/validate_dataset.py`，匯入 D1 前檢查 AppID 唯一性、必要欄位、價格範圍、評論總數／好評率／預估營收公式、折扣範圍、價格區間／收費模型／工作室標籤及平台組合。
- 同時輸出 2016–2025 遊戲數、平均價格、付費平均價格、加權與算術平均好評率、評論總數及預估營收摘要，供匯入前後核對。
- 執行方式：`python scripts/validate_dataset.py "/path/to/Steam_PowerBI專用對齊資料集.xlsx"`。
- 驗證工具不會將原始資料複製到網站靜態資產或公開 API。


## v1.0 本機匯入流程冒煙測試
- 新增 `scripts/test_local_import.py`，會在暫存目錄產生匯入 SQL，套用 D1 相容 schema 至本機 SQLite，再驗證匯入筆數、AppID 唯一性及 2016–2025 核心 KPI。
- 執行方式：`npm run test:import -- "/path/to/Steam_PowerBI專用對齊資料集.xlsx"`，或直接執行 `python scripts/test_local_import.py "/path/to/Steam_PowerBI專用對齊資料集.xlsx"`。
- 本版已使用目前提供的 30,624 筆資料實際完成 SQLite 匯入測試：總筆數 30,624、重複 AppID 0、2016–2025 共 25,585 筆，平均價格 US$5.82745、付費平均價格 US$6.76415、加權好評率 85.1015%、評論總數 96,075,844、預估營收 US$59,870,457,850。
- 此測試驗證本機 SQLite 匯入流程及 SQL 相容性，不等同 Cloudflare D1 雲端驗收。npm registry 連線持續逾時，前端正式 Vite build 仍未執行；瀏覽器端測試及正式部署仍未完成。


## v1.1 前端原始碼語法檢查與建置環境盤點
- 使用 TypeScript 編譯器的 JSX/JavaScript parser 對 `src/App.jsx`、`src/main.jsx`、`vite.config.js` 進行語法解析，三個檔案均無語法診斷錯誤。此項只驗證語法，不等同 Vite bundle build 或 React 執行測試。
- `node --check worker/index.js` 通過；`python -m py_compile scripts/*.py` 通過。
- 重新以目前的 Excel 執行資料品質檢查及 SQLite 匯入冒煙測試：11 項資料品質檢查通過；30,624 筆匯入、AppID 重複 0 筆；2016–2025 核心 KPI 與預期值一致。
- 嘗試 `npm install --no-audit --no-fund`，執行環境連線逾時，且 npm cache 沒有可用的 Vite 套件，因此未能執行 `npm run build`。未將語法解析結果宣稱為正式編譯成功。
- 下一步需在可連線 npm registry 的環境安裝依賴，執行 `npm run build`，再進行瀏覽器及 Cloudflare D1 端到端測試。


## v1.2 建置環境檢查（歷史紀錄）

執行 `npm run check:environment` 可檢查 Node.js、npm、專案依賴目錄及 npm registry DNS。

若檢查通過，依序執行：

```bash
npm install
npm run build
npm run dev
```

若 npm registry DNS 失敗，請先檢查網路、DNS、代理伺服器或防火牆。環境檢查不會代替 Vite build；只有 `npm run build` 實際成功，才算正式編譯通過。

### v1.2 更新紀錄
- 新增 `scripts/check_build_environment.py`。
- 新增 `npm run check:environment`。
- 補充 npm registry 連線排查步驟。
- 尚未完成正式 Vite build 或瀏覽器驗收。


## 目前版本維護紀錄
- 將頁首標籤修正為 `PROJECT REPORT`，並更新首頁資料涵蓋期間文字。
- 將舊版後端錯誤訊息改為 GitHub Pages 靜態資料載入錯誤，加入重新載入功能。
- 修正搜尋結果與空圖表提示中的舊後端文字。
- 啟用每張圖表的資訊按鈕，顯示圖表形式、項目數與統計說明。
- 目前部署仍以 GitHub Actions 的建置成功為驗證；互動細節仍應在實際瀏覽器確認。
