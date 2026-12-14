// 1人モード: サーバーを使わず、同じゲームロジックを手元で動かす
import { myTitle } from "./achievements";
import { myAvatar } from "./avatars";
import type { CaseFileDef } from "../../shared/src/cases";
import type { ClientMsg, ServerMsg } from "../../shared/src/protocol";
import { Game } from "../../server/src/game/game";

export class LocalConnection {
  private game: Game | null = null;
  private playerId = "";

  constructor(
    private caseDef: CaseFileDef,
    private name: string,
    private onMessage: (msg: ServerMsg) => void,
    private onStatus: (status: "connecting" | "open" | "closed" | "lost") => void,
  ) {}

  connect() {
    let seq = 0;
    const game = new Game(`#${this.caseDef.id}`, {
      // 通信と同じく、少し後で届ける
      send: (_id, msg) => queueMicrotask(() => this.game === game && this.onMessage(structuredClone(msg))),
      now: () => Date.now(),
      setTimer: (ms, fn) => {
        const h = setTimeout(fn, ms);
        return () => clearTimeout(h);
      },
      rng: Math.random,
      newId: () => `local-${++seq}`,
    });
    this.game = game;
    this.playerId = game.join(this.name, undefined, myAvatar(), myTitle()) as string;
    for (const r of this.caseDef.rivals) game.addCpu(r.name, r.skill);
    if (this.caseDef.rules) game.setRules(this.caseDef.rules);
    this.onStatus("open");
    game.resendState(this.playerId);
    game.handle(this.playerId, { t: "start", difficulty: this.caseDef.difficulty });
  }

  send(msg: ClientMsg) {
    this.game?.handle(this.playerId, msg);
  }

  close() {
    this.game = null;
  }
}
