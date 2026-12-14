// 動いている中継サーバーに2人で接続し、部屋作成から結末まで自動で遊ぶ確認用スクリプト
// 使い方: node scripts/smoke.mjs [http://localhost:8787]
import { readFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:8787";

function permutation(n, k) {
  // k 番目の並び(辞書順)
  const items = Array.from({ length: n }, (_, i) => i);
  const out = [];
  let f = 1;
  for (let i = 2; i < n; i++) f *= i;
  for (let i = n - 1; i >= 0; i--) {
    const j = Math.floor(k / f) % items.length;
    out.push(items.splice(j, 1)[0]);
    k %= f;
    f = i > 0 ? f / i || 1 : 1;
  }
  return out;
}

function solveWiring(p) {
  const rot = (m, k) => {
    for (let i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15;
    return m;
  };
  const res = new Array(p.tiles.length).fill(0);
  const ok = (i, m) => {
    const x = i % p.cols;
    const y = Math.floor(i / p.cols);
    if ((y === 0 && m & 1) || (x === p.cols - 1 && m & 2) || (y === p.rows - 1 && m & 4) || (x === 0 && m & 8)) return false;
    if (y > 0 && !!(rot(p.tiles[i - p.cols], res[i - p.cols]) & 4) !== !!(m & 1)) return false;
    if (x > 0 && !!(rot(p.tiles[i - 1], res[i - 1]) & 2) !== !!(m & 8)) return false;
    return true;
  };
  const go = (i) => {
    if (i === p.tiles.length) return true;
    for (let k = 0; k < 4; k++)
      if (ok(i, rot(p.tiles[i], k))) {
        res[i] = k;
        if (go(i + 1)) return true;
      }
    return false;
  };
  go(0);
  return res.join(",");
}

function solvePassword(p, history) {
  const all = [];
  const rec = (cur) => {
    if (cur.length === p.slots) return void all.push(cur);
    for (let c = 0; c < p.colors; c++) if (!cur.includes(c)) rec([...cur, c]);
  };
  rec([]);
  const fb = (a, g) => {
    let hit = 0;
    let blow = 0;
    g.forEach((x, i) => (a[i] === x ? hit++ : a.includes(x) && blow++));
    return [hit, blow];
  };
  const code = all.find((c) => history.every((h) => fb(c, h.guess).join() === [h.hit, h.blow].join()));
  return code.join("-");
}

/** 影絵合わせの画像キー(minigames4.ts の SHADOW_KEYS)をソースから読む */
const SHADOW_KEYS = (() => {
  const src = readFileSync(new URL("../src/game/minigames4.ts", import.meta.url), "utf8");
  const m = src.match(/SHADOW_KEYS: string\[\] = \[([^\]]*)\]/);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
})();

function solvePerfume(p) {
  const hex = (c) => {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (d) => {
    const t = d.reduce((a, b) => a + b, 0);
    if (!t) return null;
    return "#" + [0, 1, 2].map((k) => Math.round(p.bases.reduce((s, c, i) => s + hex(c)[k] * d[i], 0) / t).toString(16).padStart(2, "0")).join("");
  };
  const rec = (d) => {
    if (d.length === p.bases.length) return mix(d) === p.target ? d : null;
    for (let x = 0; x <= p.maxDrops; x++) {
      const r = rec([...d, x]);
      if (r) return r;
    }
    return null;
  };
  return (rec([]) ?? []).join(",");
}

function solve(puzzle, tried, history = []) {
  if (puzzle.kind === "wiring") return solveWiring(puzzle);
  if (puzzle.kind === "seating") return permutation(puzzle.people.length, tried).join(","); // 総当たり
  if (puzzle.kind === "clock") return tried * 5; // 総当たり
  if (puzzle.kind === "password") return solvePassword(puzzle, history);
  if (puzzle.kind === "spotdiff") {
    return puzzle.before.map((b, i) => (JSON.stringify(b) !== JSON.stringify(puzzle.after[i]) ? i : -1)).filter((i) => i >= 0).join(",");
  }
  if (puzzle.kind === "missing") {
    const left = new Set(puzzle.after.map((a) => a.kind));
    return puzzle.options.map((o, i) => (left.has(o.kind) ? -1 : i)).filter((i) => i >= 0).join(",");
  }
  if (puzzle.kind === "gems") {
    const keys = puzzle.gems.map(({ rot, ...g }) => JSON.stringify(g));
    return keys.findIndex((k) => keys.filter((x) => x === k).length === 1);
  }
  if (puzzle.kind === "jigsaw") {
    return puzzle.pieces
      .map((pc, i) => [pc, i])
      .sort((a, b) => a[0].src - b[0].src)
      .map(([pc, i]) => `${i}.${(4 - pc.rot) % 4}`)
      .join(",");
  }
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
  if (puzzle.kind === "shadow") {
    // 影の画像キーから品の番号を引き、選択肢の位置を返す
    const items = puzzle.shadows.map((s) => SHADOW_KEYS.indexOf(s.key));
    return puzzle.options
      .map((o, i) => (items.includes(o) ? i : -1))
      .filter((i) => i >= 0)
      .join(",");
  }
  if (puzzle.kind === "perfume") return solvePerfume(puzzle);
  if (puzzle.kind === "camera") {
    // 総当たり(質問の数だけ4択の組み合わせ)
    return puzzle.questions.map((_, q) => Math.floor(tried / 4 ** q) % 4).join("-");
  }
  return tried; // 証言は総当たり
}

function player(name, code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base.replace(/^http/, "ws")}/rooms/${code}/ws`);
    const p = { name, ws, msgs: [], tried: 0, puzzle: null, round: 0, guests: [], done: null, history: [], last: null };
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
        p.history = [];
        p.last = solve(m.puzzle, 0, p.history);
        ws.send(JSON.stringify({ t: "answer", round: m.round, answer: p.last, elapsedMs: 1500 }));
      }
      if (m.t === "answerResult" && !m.correct) {
        p.tried++;
        if (m.feedback) p.history.push({ guess: String(p.last).split("-").map(Number), ...m.feedback });
        p.last = solve(p.puzzle, p.tried, p.history);
        ws.send(JSON.stringify({ t: "answer", round: p.round, answer: p.last, elapsedMs: 2000 }));
      }
      if (m.t === "roundResult") console.log(`[${name}] 捜査${m.round}(${p.puzzle?.kind}, 試行${p.tried + 1}回): ${m.clue.kind} 「${m.clue.text}」`);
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
