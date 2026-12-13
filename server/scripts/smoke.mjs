// 動いている中継サーバーに2人で接続し、部屋作成から結末まで自動で遊ぶ確認用スクリプト
// 使い方: node scripts/smoke.mjs [http://localhost:8787]
const base = process.argv[2] ?? "http://localhost:8787";

function solve(puzzle, tried) {
  if (puzzle.kind === "cipher") {
    const map = new Map(puzzle.table.map((r) => [r.symbol, r.letter]));
    return puzzle.encoded.map((s) => map.get(s)).join("");
  }
  if (puzzle.kind === "fingerprint") {
    const key = JSON.stringify(puzzle.target);
    return puzzle.candidates.findIndex((c) => JSON.stringify(c) === key);
  }
  if (puzzle.kind === "safe") {
    return puzzle.feel.map((row) => row.indexOf(Math.max(...row))).join("-");
  }
  if (puzzle.kind === "footprints") {
    let room = puzzle.crimeRoom;
    for (;;) {
      const next = puzzle.trails.find((t) => t.shoe === puzzle.thiefShoe && t.from === room);
      if (!next) return room;
      room = next.to;
    }
  }
  if (puzzle.kind === "camera") {
    // 総当たり(質問の数だけ4択の組み合わせ)
    return puzzle.questions.map((_, q) => Math.floor(tried / 4 ** q) % 4).join("-");
  }
  return tried; // 証言は総当たり
}

function player(name, code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base.replace(/^http/, "ws")}/rooms/${code}/ws`);
    const p = { name, ws, msgs: [], tried: 0, puzzle: null, round: 0, guests: [], done: null };
    p.done = new Promise((res) => (p.finish = res));
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: "hello", name }));
      resolve(p);
    };
    ws.onerror = reject;
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      p.msgs.push(m);
      if (m.t === "room") {
        p.guests = m.guests;
        p.phase = m.phase;
        if (m.phase.kind === "accusation" && !p.accused) {
          p.accused = true;
          ws.send(JSON.stringify({ t: "accuse", guestId: 0, treasureId: 0 }));
        }
      }
      if (m.t === "puzzle") {
        p.puzzle = m.puzzle;
        p.round = m.round;
        p.tried = 0;
        ws.send(JSON.stringify({ t: "answer", round: m.round, answer: solve(m.puzzle, 0), elapsedMs: 1500 }));
      }
      if (m.t === "answerResult" && !m.correct) {
        p.tried++;
        ws.send(JSON.stringify({ t: "answer", round: p.round, answer: solve(p.puzzle, p.tried), elapsedMs: 2000 }));
      }
      if (m.t === "roundResult") console.log(`[${name}] 捜査${m.round}: ${m.clue.kind} 「${m.clue.text}」`);
      if (m.t === "finale") p.finish(m.result);
    };
  });
}

const res = await fetch(`${base}/rooms`, { method: "POST" });
const { code } = await res.json();
console.log("部屋コード", code);
const a = await player("のん", code);
await new Promise((r) => setTimeout(r, 300));
const b = await player("友達", code);
await new Promise((r) => setTimeout(r, 300));
a.ws.send(JSON.stringify({ t: "start", difficulty: process.env.DIFF ?? "hard" }));
console.log("開始。結末まで待ちます(約1～2分)");
const result = await Promise.race([a.done, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 300_000))]);
const culprit = a.guests.find((g) => g.id === result.culpritId);
console.log("怪盗:", culprit?.name, "/ 最終得点:", result.finalScores.map((s) => `${s.name} ${s.score}`).join(", "));
a.ws.close();
b.ws.close();
process.exit(0);
