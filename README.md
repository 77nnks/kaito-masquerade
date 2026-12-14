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
  src/game/game.ts       1部屋分の進行(ロビー→開幕→捜査×4→告発→結末)、難しさの段階
  src/game/case.ts       招待客・犯人・盗品の生成と手がかり作成
  src/game/minigames.ts  ミニゲームの問題生成(最初の6種類)と段階(★1～3)ごとの調整
  src/game/minigames2.ts 追加の4種類(配電盤の修理 / 席次表の推理 / 時計塔の針 / 怪盗の合言葉)
  src/game/minigames3.ts 絵で解く4種類(展示室の間違い探し / 消えた品 / 宝石の鑑定 / 破れた肖像画)
  test/                  vitest のテスト
  scripts/smoke.mjs      動いているサーバーで2人の通しプレイを自動で行う確認用
client/                  Tauri アプリ
  src/main.ts            画面の切り替えと各画面
  src/local.ts           1人モード(サーバーを使わず server/src/game を手元で動かす)
  src/minigames.ts       証言の食い違い / 指紋照合 / 暗号解読 / 防犯カメラの記憶 / 金庫破り / 足跡をたどれ
  src/minigames2.ts      配電盤の修理 / 席次表の推理 / 時計塔の針 / 怪盗の合言葉
  src/minigames3.ts      展示室の間違い探し / 消えた品 / 宝石の鑑定 / 破れた肖像画
  src/items.ts           絵で解くミニゲームの品・宝石・肖像画の絵(パラメータから描く)
  src/music.ts           BGM(合成。manifest.json の bgm-* で差し替え可)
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

試作に入っているもの: 部屋の作成と参加(4文字コード)、招待客8人と犯人の自動生成、ミニゲーム10種類(毎回4本を選んで4ラウンド、難しさ3段階)と順位に応じた手がかり配布、告発と得点発表、切断時の再接続、準備OKで次へ進む、1人モード(事件ファイル5件)。

まだないもの: 情報交換フェーズ、早期告発、内通者モード。

絵や効果音を画像生成・録音に差し替える手順とプロンプトは `docs/art-prompts.md` にあります。

時間や得点の数字は `server/src/game/game.ts` の `DEFAULT_TIMINGS` などにまとめてあり、試作で調整する前提の仮の値です。
