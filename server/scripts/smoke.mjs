// 動いている中継サーバーに2人で接続し、部屋作成から結末まで自動で遊ぶ確認用スクリプト
// 使い方: node scripts/smoke.mjs [http://localhost:8787]
import assert from "node:assert/strict";
import { solve } from "./smoke-solver.mjs";

const base = process.argv[2] ?? "http://localhost:8787";
// 通信の版はサーバーの /health から受け取る(版が合わないと部屋に入れない)
const { protocol } = await (await fetch(`${base}/health`)).json();
assert.equal(typeof protocol, "number", "/health が通信の版を返していません");

function player(name, code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base.replace(/^http/, "ws")}/rooms/${code}/ws`);
    const p = { name, ws, results: [], tried: 0, puzzle: null, round: 0, guests: [], done: null, history: [], last: null };
    p.done = new Promise((res) => (p.finish = res));
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: "hello", name, protocol }));
    };
    ws.onerror = reject;
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === "error") throw new Error(`[${name}] ${m.message}`);
      if (m.t === "welcome") resolve(p);
      if (m.t === "room") {
        p.guests = m.guests;
        // 準備状態が変わると同じ画面が再通知される。画面の切り替わりでだけ送る。
        if (m.phase.kind !== p.phase?.kind && ["intro", "roundResult"].includes(m.phase.kind)) {
          ws.send(JSON.stringify({ t: "ready" }));
        }
        // ミニゲームは説明(briefing)を読み終えて「始める」を押してから時間が進む。始まったら答える
        const brief = m.phase.kind === "minigame" && m.phase.briefing;
        if (brief && !(p.phase?.kind === "minigame" && p.phase.briefing && p.phase.round === m.phase.round)) {
          ws.send(JSON.stringify({ t: "ready" }));
        }
        p.phase = m.phase;
        if (m.phase.kind === "minigame" && !brief && p.puzzle && p.round === m.phase.round && p.answeredRound !== p.round) {
          p.answeredRound = p.round;
          p.last = solve(p.puzzle, 0, p.history);
          ws.send(JSON.stringify({ t: "answer", round: p.round, answer: p.last, elapsedMs: 1500 }));
        }
        if (m.phase.kind === "accusation" && !p.accused) {
          p.accused = true;
          ws.send(JSON.stringify({ t: "accuse", guestId: 0, treasureId: 0 }));
        }
      }
      if (m.t === "puzzle") {
        p.puzzle = m.puzzle;
        p.round = m.round;
        p.tried = 0;
        p.history = [];
      }
      if (m.t === "answerResult" && !m.correct) {
        p.tried++;
        if (m.feedback) p.history.push({ guess: String(p.last).split("-").map(Number), ...m.feedback });
        p.last = solve(p.puzzle, p.tried, p.history);
        ws.send(JSON.stringify({ t: "answer", round: p.round, answer: p.last, elapsedMs: 2000 }));
      }
      if (m.t === "roundResult") {
        assert.equal(m.ranking.length, 2);
        assert.ok(m.ranking.every((r) => r.solved), `捜査${m.round}(${p.puzzle?.kind})で時間切れ`);
        p.results.push(m.round);
        if (m.cards) {
          // 質問カードを選ぶ(答えは cardAnswer で届く)
          assert.ok(m.cards.length >= 1 && !m.clue, "質問カードのときは答えを先に送らない");
          ws.send(JSON.stringify({ t: "askCard", round: m.round, index: m.cards.length - 1 }));
        } else console.log(`[${name}] 捜査${m.round}(${p.puzzle?.kind}, 試行${p.tried + 1}回): ${m.clue.kind} 「${m.clue.text}」`);
      }
      if (m.t === "cardAnswer") console.log(`[${name}] 捜査${m.round}(${p.puzzle?.kind}): ${m.clue.kind} 「${m.clue.text}」`);
      if (m.t === "finale") p.finish(m.result);
    };
  });
}

setTimeout(() => { throw new Error("通信テストがタイムアウトしました"); }, 300_000).unref();
const res = await fetch(`${base}/rooms`, { method: "POST" });
assert.ok(res.ok, `部屋の作成に失敗しました (HTTP ${res.status})`);
const { code } = await res.json();
console.log("部屋コード", code);
const a = await player("のん", code);
const b = await player("友達", code);
a.ws.send(JSON.stringify({ t: "start", difficulty: process.env.DIFF ?? "hard" }));
const [result, other] = await Promise.all([a.done, b.done]);
for (const p of [a, b]) assert.deepEqual(p.results, [1, 2, 3, 4], `${p.name} が全ラウンドの結果を受け取る`);
assert.deepEqual(result, other, "2人に同じ結末が届く");
const culprit = a.guests.find((g) => g.id === result.culpritId);
console.log("怪盗:", culprit?.name, "/ 最終得点:", result.finalScores.map((s) => `${s.name} ${s.score}`).join(", "));
a.ws.close();
b.ws.close();
process.exit(0);
