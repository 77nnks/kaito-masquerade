# 開発メモ(AI向け)

- 返答・コメント・ドキュメントは日本語。
- 通信メッセージを変えるときは `shared/src/protocol.ts` を先に変え、サーバーとクライアントの両方を合わせる。
- 答えを隠す必要がある情報(犯人、盗品、ミニゲームの正解)はクライアントに送らない。`Game.broadcastRoom` と `puzzle` メッセージに正解が入らないようにする。
- ゲームロジックは `server/src/game/` に置き、Durable Object(`server/src/index.ts`)は通信だけにする。ロジックは `GameIO` 経由でテストできる形を保つ。
- 新しいミニゲームは「各自の画面で同時に遊び、答えを送るとサーバーが正誤を判定する」形にする。わずかな差の早い者勝ちや、プレイヤー同士の物理的な接触は作らない(中継通信の遅れで不公平になるため)。
- 変更後は `npm run typecheck` と `npm test` を通す。通しの確認は `npm run dev:server` を起動して `node server/scripts/smoke.mjs`。
