# 開発メモ(AI向け)

- 返答・コメント・ドキュメントは日本語。
- 通信メッセージを変えるときは `shared/src/protocol.ts` を先に変え、サーバーとクライアントの両方を合わせる。
- 通信の形(`protocol.ts` のメッセージ・問題の形、既存ミニゲームの答えの形)を変えたら `PROTOCOL_VERSION` を1つ上げる。上げると、古いアプリは部屋に入れず最新版の案内が出る(CIが上げ忘れを止める)。
- 答えを隠す必要がある情報(犯人、盗品、ミニゲームの正解)はクライアントに送らない。`Game.broadcastRoom` と `puzzle` メッセージに正解が入らないようにする。
- ゲームロジックは `server/src/game/` に置き、Durable Object(`server/src/index.ts`)は通信だけにする。ロジックは `GameIO` 経由でテストできる形を保つ。
- 新しいミニゲームは「各自の画面で同時に遊び、答えを送るとサーバーが正誤を判定する」形にする。わずかな差の早い者勝ちや、プレイヤー同士の物理的な接触は作らない(中継通信の遅れで不公平になるため)。
- 変更後は `npm run typecheck` と `npm test` を通す。通しの確認は `npm run dev:server` を起動して `node server/scripts/smoke.mjs` と `node e2e/run.mjs`。

## 作業の流れ(2026-12-14から)

- main に直接プッシュしない。`claude/<内容>` のブランチを切り、PRを出す。PRの本文は `.github/pull_request_template.md` に沿って書き、対応する Issue があれば `Closes #番号` を入れる。
- PRを出したら自動マージ(squash)を有効にする。CI(`.github/workflows/ci.yml` の型チェック・テスト・ビルド・smoke・ブラウザ自動プレイ)と Gate が通ると自動でマージされる。
- ルール・得点・難しさ・時間など遊び心地が変わる変更、データを消す変更は、PRに「要確認」ラベルを付ける。Gate が止めるので、のんさんが確認してラベルを外すまでマージされない。
- 「要確認」を付けたPRは、Claude がのんさんとのスレッドに変更点と「マージしてよいか」の確認を出す。のんさんが承認したら Claude がラベルを外し、自動マージに任せる(のんさんが GitHub を開かなくて済むように)。承認なしにラベルを外さない。
- main に入ると `release.yml` が動き、server/・shared/ の変更なら中継サーバーを自動デプロイ、client/・shared/・docs/ の変更なら Windows 版zipを Releases に載せる。手動の「Deploy server」「Build Windows zip」は頼まなくてよい。
- CIが落ちたら、テストを飛ばしたり消したりせずに原因を直す。

## Issue の扱い

- 要望・不具合は Issue で受ける(テンプレート: 要望/不具合)。
- Claude が着手してよいのは「Claude対応」ラベルが付いた Issue だけ。このラベルはのんさんが付ける。
- 自動プレイやテストで見つけた課題は、Claude が Issue に起票してよい(「Claude対応」ラベルは付けない)。
- 着手したら Issue にPRのリンクをコメントし、判断に迷う点は Issue で質問して止める。

## ブラウザ自動プレイ

- `npm run dev:server` と `npm run dev:client` を起動してから `node e2e/run.mjs`(個別に `node e2e/run.mjs solo` なども可)。画面は `e2e/out/` に保存される。
- ミニゲームの自動解答は `e2e/solvers.mjs`。ミニゲームを追加・変更したら解答も合わせる。
- 実行中にクライアントのファイルを編集すると vite が再読込して止まるので、編集してから実行する。
