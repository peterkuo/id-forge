# 交接紀錄：`id-forge`（識別碼鍛造所）

## 1. 目前版本與狀態
- **版本**：`v001`
- **發布狀態**：**待 GH 發布員**（已通過全套機械硬防線與獨立評審團 2.1 初審 **93 / 100（0 P0 / 0 P1）** 並吸收全部 3 項 `P2` 精進，完成本機乾淨 `git commit`、Local `catalog.mjs` 登記、`R223` `knowledge-links` 宣告與 `audit.mjs` 建檔，依單線解耦規範不自行執行 `gh repo create`）。
- **公開清單 1 行介紹草稿**：於本機以 Web Crypto 離線批次產生 UUID v4、單調排序 UUID v7（RFC 9562）、ULID、自訂字元集 NanoID 與 API Token，內建時間戳反查器。

## 2. 品質閘門與評審團 2.1 驗收實證
- **R219 測試範圍矩陣**：[tools/test-profile.json](../tools/test-profile.json)（`general` 雙端主力，21 項全確認）
- **產品故事與公開證據**：[docs/PRODUCT-STORY.md](PRODUCT-STORY.md)、[docs/KNOWLEDGE.md](KNOWLEDGE.md)
- **自動化硬防線**：
  - `node --test tools/verify.mjs tools/id.test.mjs`：**24 / 24 PASS**
  - `node tools/state-test.mjs`：**PASS**（500 筆同毫秒單調嚴格遞增 UUID v7 / ULID 與非 2 次方 NanoID 零模數偏差檢驗）
  - `node ../webapp-kit/tools/stability-lint.mjs . --strict`：**0 error, 0 warning**
  - `node ../webapp-kit/tools/stability-smoke.mjs .`：**8 / 8 gates PASS**
  - 隔離 Chromium 多視窗實拍（`1280×800`、`390×844`、`844×390`、`740×360`、`?lang=ar` RTL、`?lang=de`、`offline.html` `file://`）：**全數通過**
- **獨立評審團 2.1（Jury 2.1）審查歷程**：
  - 初審（`6d9a0385`）：**93 / 100（0 P0 / 0 P1 / 3 P2，准予放行出廠）**，並已順手完成 `ID-01`（時間戳解析器支援 `urn:uuid:`、`usr-`/`api:` 等分隔前綴與當前自訂前綴精確剝離）、`ID-02`（完整繪製最高 500 筆清單零靜默截斷）、`ID-03`（隱藏 UUID 大寫開關不影響 Hex Token 並動態顯示編碼輸出長度）。

## 3. 下一步（交由常駐 GH 發布員）
1. 建立遠端儲存庫 `id-forge` 並推送 `main`、啟用 GitHub Pages。
2. 執行線上 `pages-smoke` 並投遞 `directory-queue` 上架公開清單。
