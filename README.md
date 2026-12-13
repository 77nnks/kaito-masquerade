# 怪盗と探偵の仮面舞踏会(試作)

身内で遊ぶためのPC向けパーティゲーム。全員が探偵になり、仮面舞踏会の招待客8人にまぎれた怪盗を、ミニゲームで集めた手がかりから推理して告発する。オンラインで2～4人、または1人モード(事件ファイル、CPUのライバル探偵2人)。

- クライアント: Tauri 2 + TypeScript(Vite、フレームワークなし)。絵は影絵風のSVGをコードで生成
- 通信: Cloudflare Workers + Durable Objects(部屋ごとに1つのDOがWebSocketを中継)
- 犯人・盗品・ミニゲームの正解はDOだけが持ち、手がかりは本人にだけ送る
- 配布: Windows向けzip(GitHub Actionsでビルド)。Steamなし

## 構成

```
shared/src/protocol.ts   通信メッセージの型(クライアントとサーバーで共有)
shared/src/cases.ts      1人モードの事件ファイル(物語とライバルの強さ)
server/                  Cloudflare Worker と Durable Object
  src/index.ts           部屋コード発行(POST /rooms)と WebSocket(/rooms/:code/ws)
  src/game/game.ts       1部屋分の進行(ロビー→開幕→捜査×3→告発→結末)
  src/game/case.ts       招待客・犯人・盗品の生成と手がかり作成
  src/game/minigames.ts  ミニゲーム6種類の問題生成
  test/                  vitest のテスト
  scripts/smoke.mjs      動いているサーバーで2人の通しプレイを自動で行う確認用
client/                  Tauri アプリ
  src/main.ts            画面の切り替えと各画面
  src/local.ts           1人モード(サーバーを使わず server/src/game を手元で動かす)
  src/minigames.ts       証言の食い違い / 指紋照合 / 暗号解読 / 防犯カメラの記憶 / 金庫破り / 足跡をたどれ
  src/art.ts             招待客のシルエットと指紋のSVG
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

テスト:

```sh
npm test                                  # ゲームロジックのテスト
node server/scripts/smoke.mjs             # 起動中のサーバーで通しプレイ
npm run typecheck
```

## 身内で遊ぶまで

1. 中継サーバーを Cloudflare に置く: Actions の「Deploy server」(Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` が必要)、または `cd server && npx wrangler login && npx wrangler deploy`
   (無料プランで動くよう SQLite 版の Durable Object を使っています)
2. 公開先は `https://kaito-masquerade.wanco-online.workers.dev`。配布版はこのURLに自動でつなぐ(`client/src/net.ts`)。変えるときはリポジトリ変数 `SERVER_URL` か、その定数を書き換える
3. GitHub の Actions →「Build Windows zip」→「Run workflow」で zip を作り、Artifacts からダウンロードして友達に渡す

サーバーURLはタイトル画面の「サーバー設定」からも変えられます。

## 試作の範囲と今後

試作に入っているもの: 部屋の作成と参加(4文字コード)、招待客8人と犯人の自動生成、ミニゲーム6種類(毎回4本を選んで4ラウンド)と順位に応じた手がかり配布、告発と得点発表、切断時の再接続、準備OKで次へ進む、1人モード(事件ファイル5件)。

まだないもの: 情報交換フェーズ、早期告発、内通者モード、音。

時間や得点の数字は `server/src/game/game.ts` の `DEFAULT_TIMINGS` などにまとめてあり、試作で調整する前提の仮の値です。
