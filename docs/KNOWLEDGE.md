# id-forge 專案知識庫

> 最後壓縮日期：2026-12-30
> 本檔為 `id-forge` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，壓縮後維持 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## 領域與參考關係（R223）

```knowledge-links
{"app":"id-forge","domain":"通用亂數與抽樣","secondary":["密碼學識別碼與開發者工具"],"families":["docs/KNOWLEDGE-TEXT-DATA.md"],"links":[
  {"source":"random-number","version":"v001","type":"reference","align":"Web Crypto 拒絕取樣零模數偏差、無效參數立即撤下舊結果（R214）與三段誠實複製（R151）","triggers":["csprng-rejection-sampling","honest-three-tier-copy"],"differences":[{"item":"實作 RFC 9562 單調排序 UUID v7、Crockford Base32 單調 ULID、自訂字元集 NanoID、Hex/Base64url 密鑰與離線時間戳解析器，且依 R053 純個人開發工具將分享鈕收進說明彈窗","reason":"開發者識別碼與 API Token 安全離線鍛造之專屬規格","approval":"真人定案摘要與代號 RNG-DEC-12"}]}
]}
```

## ⚠️ 待裁決衝突／待確認是否過時

依 [測試範圍與來源索引](../tools/test-profile.json) 回查原始定案與限制。

（目前無）

## 🎯 第一層：願景、憲法與真人定案（神聖不可動區）

### 專案願景與「為什麼要做」
- 讓後端、資料庫與資安工程師不必把敏感 Token 或正式環境的 UUID v7 / ULID 貼到有雲端紀錄疑慮的線上網站：在 100% 本機離線環境中一鍵批次產生符合 RFC 9562 規範的單調可排序識別碼，並即時反查任意 UUID v7 / ULID 的精確毫秒建立時間。

### 🏛️ 不可動憲法原則
- **同毫秒批次嚴格單調遞增（RFC 9562 §6.2 & ULID Spec）**：批次產生 `UUID v7` 或 `ULID` 時，同毫秒內必以 12-bit（UUID v7 `rand_a`）或 80-bit（ULID）單調遞增計數器（溢位自動進位毫秒）確保整批 ID **100% 字典序嚴格遞增且零碰撞**，可直接寫入資料庫 B-Tree 主鍵不造成頁分裂。
- **金鑰與貼上識別碼零持久化、零外洩（`R053`/`R242`）**：產生的 ID、Token、自訂前綴與貼入解析器的正式環境 ID 僅留本機記憶體，絕不寫入 `localStorage` 或 URL；純個人開發工具分享鈕收於「？」彈窗頂端且僅分享乾淨網址。
- **非 2 次方字元集零模數偏差**：自訂 NanoID 字元集（如 62 字元英數或 56 字元易讀集）一律以 32-bit 拒絕取樣抽取，並即時計算顯示每筆隨機熵位元數（bits of entropy）。

### 真人定案摘要與代號
- `RNG-DEC-12`（2026-12-30，v001）：核准列為亂數家族第 12 款（第 3 波專業工具首款）；支援 `UUID v4`、`UUID v7 (RFC 9562)`、`ULID`、`NanoID`（4 種字元集＋自訂字元集）、`Token`（Hex / Base64url，`8..64` bytes）、選配前綴（如 `usr_`）、`1..500` 筆批次產生與單筆／全批複製、CSV 匯出及離線時間戳解析器。

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- **為什麼開箱預設停在 `UUID v7` 並自動將第 1 筆帶入右下角解析器？**：`UUID v7`（2024 RFC 9562 定案之資料庫時間序主鍵新標準）與離線時間戳反查是本工具最亮眼的專業差異化價值；開箱即見 5 筆字典序對齊的 `UUID v7` 與解析出的精確 UTC 毫秒時間，1 秒展現完整能力。

## ⭐ 第三層：核心技術決策與踩坑解法

- **支援帶業務前綴之時間戳解析**：業界常使用 `usr_01941f...` 或 `ord_01ARZ...` 格式；`inspectIdentifier` 自動識別並剝離 `prefix_` 後再驗證 UUID / ULID 結構，貼上帶前綴的主鍵也能直接解出 UTC 時間。

## 📥 第四層：近期收件區（滿 8 條或超過 150 行時壓縮）

- 2026-12-30：完成 `v001` 五合一密碼學識別碼核心、單調序列保證、離線時間戳解析器與 18 語在地化。
