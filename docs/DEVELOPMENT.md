# 開発者向けメモ

遊ぶ人向けの説明はトップの [README](../README.md) にあります。ここは作る側の情報です。

## 概要

身内で遊ぶためのPC向けパーティゲーム。全員が探偵になり、仮面舞踏会の招待客8人にまぎれた怪盗を、ミニゲームで集めた手がかりから推理して告発する。オンラインで2～4人、または1人モード(事件ファイル、CPUのライバル探偵2人)。

- クライアント: Tauri 2 + TypeScript(Vite、フレームワークなし)。絵は ChatGPT で作った画像(`client/public/assets/img/`)と、コードで描く影絵風のSVG
- 通信: Cloudflare Workers + Durable Objects(部屋ごとに1つのDOがWebSocketを中継)
- 犯人・盗品・ミニゲームの正解はDOだけが持ち、手がかりは本人にだけ送る
- 配布: Windows向けインストーラ(自動更新つき)とzip(GitHub Actionsでビルド)。Steamなし

## 構成

```
shared/src/protocol.ts   通信メッセージの型(クライアントとサーバーで共有)
shared/src/cases.ts      1人モードの事件ファイル10件(物語・ライバルの強さ・特別ルール)
shared/src/achievements.ts 実績と称号の一覧(16個)
server/                  Cloudflare Worker と Durable Object
  src/index.ts           部屋コード発行(POST /rooms)と WebSocket(/rooms/:code/ws)
  src/game/game.ts       1部屋分の進行(ロビー→開幕→捜査×4→告発→結末)、難しさの段階
  src/game/case.ts       招待客・犯人・盗品の生成と手がかり作成
  src/game/minigames.ts  ミニゲームの問題生成(最初の6種類)と段階(★1～3)ごとの調整
  src/game/minigames2.ts 追加の4種類(配電盤の修理 / 席次表の推理 / 時計塔の針 / 怪盗の合言葉)
  src/game/minigames3.ts 絵で解く4種類(展示室の間違い探し / 消えた品 / 宝石の鑑定 / 破れた肖像画)
  src/game/minigames4.ts 影絵合わせ / 香水の調合
  src/game/minigames5.ts 脳トレ3種類(封蝋の印章 / ダンスの足取り / 金貨の勘定)
  test/                  vitest のテスト
  scripts/smoke.mjs      動いているサーバーで2人の通しプレイを自動で行う確認用
  scripts/smoke-solver.mjs  通信テスト用の自動解答。全種目を★1～3でテスト
  scripts/check-worker.mjs  公開先の /health と Wrangler のデプロイ結果を照合
client/                  Tauri アプリ
  src/main.ts            画面の切り替えと各画面
  src/local.ts           1人モード(サーバーを使わず server/src/game を手元で動かす)
  src/minigames.ts       証言の食い違い / 指紋照合 / 暗号解読 / 防犯カメラの記憶 / 金庫破り / 足跡をたどれ
  src/minigames2.ts      配電盤の修理 / 席次表の推理 / 時計塔の針 / 怪盗の合言葉
  src/minigames3.ts      展示室の間違い探し / 消えた品 / 宝石の鑑定 / 破れた肖像画
  src/minigames4.ts      影絵合わせ / 香水の調合
  src/minigames5.ts      封蝋の印章 / ダンスの足取り / 金貨の勘定
  src/avatars.ts         探偵の顔(8種類)
  src/achievements.ts    実績の判定と記録(localStorage)
  src/items.ts           絵で解くミニゲームの品・宝石・肖像画の絵(パラメータから描く)
  src/music.ts           BGM(合成。種類 classic/comical/edm × 場面。manifest.json の bgm-<場面> / bgm-<種類>-<場面> で差し替え可)
  src/settings.ts        設定画面(Esc)。値は src/prefs.ts(localStorage の km.settings)
  src/guests.ts          招待客12人の影絵(推理の特徴は必ず見える位置に描く)
  src/rooms.ts           館の部屋の背景(ミニゲームごとに切り替え)
  src/art.ts             タイトル画・指紋・盗品の絵
  src/sfx.ts, assets.ts  効果音(合成)と、生成画像・録音への差し替え(public/assets/manifest.json)
  src-tauri/             Rust 側(ウィンドウを開くだけ)
```

## 開発

必要なもの: Node.js 22 以上、Rust(Tauriでアプリとして起動するときだけ)

```sh
npm install
npm run dev:server        # 中継サーバーを http://localhost:8787 で起動
npm run dev:client        # 画面を http://localhost:1420 で起動(ブラウザで確認できる)
```

同じPCでブラウザのウィンドウを2つ開けば、2人プレイを確認できます(シークレットウィンドウでも可)。

アプリとして起動する場合:

```sh
npm run tauri -w client -- dev
```

テスト(作業の進め方・CI・Issueの扱いは `CLAUDE.md` も参照):

```sh
npm test                                  # ゲームロジック、全種目の自動解答、公開確認のテスト
node server/scripts/smoke.mjs             # 起動中のサーバーで通しプレイ
npm run typecheck
```

## 配布の仕組み

- main にPRがマージされると `.github/workflows/release.yml` が CI を再実行し、`last-release` からの差分を調べる
  - server/・shared/ が変わった場合は中継サーバーを Cloudflare に自動デプロイ(Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID`)
  - Wrangler の出力から公開先とバージョンIDを取得し、`/health` の HTTP 200、`ok`、サービス名、バージョンIDを確認する。反映待ちを考慮して5秒間隔で最大6回試す
  - client/・shared/・docs/ が変わった場合は Windows版zipを作り、Releases に `build-番号` で載せる(`--latest`)。公開したzipを取得してビルド結果と照合する
  - ルートの package.json・package-lock.json の変更は両方が対象。両方を公開するときはサーバーの確認後に Windows 版を作る
  - 差分判定・CI・必要な公開と確認がすべて成功した場合だけ `last-release` を進める。確認に失敗しても公開済みの変更は自動では元に戻らない
- Releases の説明文は `.github/release-notes.md` をもとに作る(`{{SHA}}` はコミットに置き換わる)
- zip の中身は `kaito-masquerade.exe` と `遊び方.txt`(`docs/how-to-play.txt` をコピー)
- 自動更新: Tauri の updater。Releases には `kaito-masquerade-setup.exe`(NSIS、署名つき)と `latest.json` も載せ、アプリは起動時に `releases/latest/download/latest.json` を見る。版の数字はビルドごとに `0.1.<release.yml の実行番号>`。署名鍵はリポジトリの Secrets `TAURI_SIGNING_PRIVATE_KEY`(パスワードなし)、公開鍵は `client/src-tauri/tauri.conf.json`。鍵をなくすと、入れたアプリはもう自動更新できない(全員インストールし直し)
- 通信の版: `shared/src/protocol.ts` の `PROTOCOL_VERSION`。違うアプリは部屋に入れない
- PR で `client/src-tauri/` や Windows のビルド手順を変えたときは、CI が Windows で試しにビルドする
- README の「最新版をダウンロード」は `releases/latest/download/kaito-masquerade-windows.zip` を指すので、zipの名前を変えるときは README も直す
- 中継サーバーの公開先は `https://kaito-masquerade.wanco-online.workers.dev`。配布版はこのURLに自動でつなぐ(`client/src/net.ts`)。変えるときはリポジトリ変数 `SERVER_URL` か、その定数を書き換える。タイトル画面の「サーバー設定」からも変えられる
- 手で動かすとき: Actions の「Deploy server」「Build Windows zip」、または `cd server && npx wrangler login && npx wrangler deploy`(無料プランで動くよう SQLite 版の Durable Object を使用)
- README のスクショは `docs/images/`。画面を大きく変えたら撮り直す(1280×800)

## 試作の範囲と今後

試作に入っているもの: 部屋の作成と参加(4文字コード)、招待客8人と犯人の自動生成、ミニゲーム16種類(毎回4本を選んで4ラウンド、難しさ3段階)と順位に応じた手がかり配布、告発と得点発表、切断時の再接続、準備OKで次へ進む、1人モード(事件ファイル5件、のちに10件)。

その後、予告状・正体を明かす演出・CPUのつぶやき・幕間の出来事・早期告発・メモ渡し・内通者モード・ミニゲームの練習・探偵の顔・実績と称号・ミニゲーム2本(計16本)・事件ファイル6〜10を追加。さらに脳トレのミニゲーム3本(封蝋の印章・ダンスの足取り・金貨の勘定、計19本)を追加。

絵や効果音を画像生成・録音に差し替える手順とプロンプトは `docs/art-prompts.md` にあります。

時間や得点の数字は `server/src/game/game.ts` の `DEFAULT_TIMINGS` などにまとめてあり、試作で調整する前提の仮の値です。

ブラウザでの自動プレイ(画面は `e2e/out/` に保存):

```sh
npm run dev:server & npm run dev:client &
node e2e/run.mjs            # navigation / settings / solo / multiplayer / practice を全部
node e2e/run.mjs practice   # 練習の全19種目を1つずつ解く(クライアントだけで実行可)
```

本編の抽選とは別に、練習の一覧と `e2e/lib.mjs` の `ALL_KINDS` の一致を確認し、各種目で正解時の記録が出るまで操作します。失敗した種目の画面は `e2e/out/practice-種目名-failed.png` に残ります。種目の追加時は `e2e/solvers.mjs` と `server/scripts/smoke-solver.mjs` も合わせて更新してください。
