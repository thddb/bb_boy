# CCU 棒球隊管理與數據分析系統

新站網址：[https://ccu-baseball-team.web.app](https://ccu-baseball-team.web.app)

使用手機或電腦瀏覽器即可操作，不需安裝軟體。

## 功能

- Email／密碼註冊、登入與忘記密碼
- 球員簽到與教練查看出席名單
- 教練核准、管理隊員及角色
- 匯入比賽紀錄 CSV，並自動計算打擊率、上壘率
- 下載含已核准隊員姓名的 CSV 範本
- 依出席與比賽數據輔助安排出賽陣容
- 日間／夜間顯示模式

新註冊帳號預設為待核准狀態，需由教練核准後才能使用完整功能。

## 技術架構

- 前端：HTML、CSS、JavaScript ES modules
- Firebase Web SDK：10.14.1
- 登入：Firebase Authentication（Email／Password）
- 資料庫：Cloud Firestore（`asia-east1`）
- 網站託管：Firebase Hosting

Firestore 使用的主要集合為 `users`、`attendance`、`games` 和 `lineups`。新專案未搬移舊站帳號或資料。

## 專案結構

- `public/index.html`：Firebase Hosting 首頁
- `public/firebase-config.js`：其他頁面共用的 Firebase 設定
- `firestore.rules`：Firestore 安全規則
- `firebase.json`：Hosting 與 Firestore 部署設定
- `.firebaserc`：Firebase 專案別名
- `.github/workflows/`：GitHub Actions 部署工作流程

## Git 分支

- `main`：舊站靜態頁面
- `test`：新 Firebase 網站
