// 脳トレのミニゲーム3本の画面(封蝋の印章・ダンスの足取り・金貨の勘定)。絵は図形で描く。
import { COIN_LABEL, type CoinsPuzzle, type DancePuzzle, type SealPuzzle } from "../../shared/src/protocol";
import { el } from "./dom";
import type { MinigameView } from "./minigames";
import { pausableTimer } from "./pause";
import { sfx } from "./sfx";

function status(root: HTMLElement, first: string) {
  const line = el(`<p class="mg-status">${first}</p>`);
  root.append(line);
  return {
    note(text: string) {
      line.className = "mg-status";
      line.textContent = text;
    },
    wrong(penaltyMs: number, extra = "") {
      line.className = "mg-status wrong";
      line.textContent = `ちがいます! ペナルティ合計 +${penaltyMs / 1000}秒${extra}`;
    },
    solved(penaltyMs: number) {
      line.className = "mg-status solved";
      line.textContent = `正解! ${penaltyMs ? `(ペナルティ +${penaltyMs / 1000}秒) ` : ""}ほかの探偵を待っています…`;
    },
  };
}

// ---------------- 封蝋の印章 ----------------

/** 指輪の印面(金)または封蝋(赤い蝋)の絵。cells は size×size のマス(1 = 彫り) */
function sealSvg(cells: number[], n: number, size: number, look: "ring" | "wax", tilt = 0): string {
  const V = 100;
  const side = 56; // 模様の正方形の一辺
  const cell = side / n;
  const x0 = (V - side) / 2;
  const marks = cells
    .map((v, i) => {
      if (!v) return "";
      const x = x0 + (i % n) * cell + 1.2;
      const y = x0 + Math.floor(i / n) * cell + 1.2;
      const w = cell - 2.4;
      return look === "ring"
        ? `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="1.5" fill="#5a3f12" stroke="#2e1f06" stroke-width="0.8"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="1.5" fill="#e0505f" stroke="#6e0d1c" stroke-width="0.8"/>`;
    })
    .join("");
  const base =
    look === "ring"
      ? `<circle cx="50" cy="50" r="47" fill="none" stroke="#b08a3a" stroke-width="5"/>
         <rect x="${x0 - 7}" y="${x0 - 7}" width="${side + 14}" height="${side + 14}" rx="8" fill="#e5c15e" stroke="#8a6a26" stroke-width="2.5"/>
         <rect x="${x0 - 2}" y="${x0 - 2}" width="${side + 4}" height="${side + 4}" rx="3" fill="none" stroke="#a7842f" stroke-width="0.8"/>`
      : `<path d="M50 4 C66 3 72 10 84 16 C95 26 97 38 96 50 C98 64 92 76 84 84 C74 94 62 97 50 96 C36 98 24 93 16 84 C6 74 3 62 4 50 C3 36 8 24 16 16 C26 7 36 5 50 4 Z" fill="#a3142b" stroke="#5e0716" stroke-width="2"/>
         <circle cx="50" cy="50" r="38" fill="#b31d35" stroke="#7a0b1f" stroke-width="1.5"/>`;
  return `<svg class="seal-svg" viewBox="0 0 ${V} ${V}" width="${size}" height="${size}" style="transform:rotate(${tilt}deg)">${base}${marks}</svg>`;
}

export function seal(root: HTMLElement, p: SealPuzzle, send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">怪盗の予告状に押された封蝋。押したのはどの指輪か? 指輪の彫りを押すと、封蝋には<strong>左右が反対</strong>の形が残る。${
      p.rings.length > 3 ? "指輪は回して置いてあります。" : ""
    }</div>`),
  );
  const stage = el(`<div class="seal-stage"><div class="seal-wax" data-cells="${p.seal.cells.join("")}"><div class="pf-label">封蝋</div>${sealSvg(p.seal.cells, p.size, 170, "wax", p.seal.tilt)}</div><div class="seal-rings"></div></div>`);
  const ringsBox = stage.querySelector(".seal-rings")!;
  let last: HTMLElement | null = null;
  let done = false;
  p.rings.forEach((r, i) => {
    const b = el(`<button class="seal-ring" data-i="${i}" data-cells="${r.cells.join("")}">${sealSvg(r.cells, p.size, p.rings.length > 4 ? 104 : 118, "ring")}</button>`);
    b.addEventListener("click", () => {
      if (done || b.classList.contains("ruled-out")) return;
      last = b;
      send(i);
    });
    ringsBox.append(b);
  });
  root.append(stage);
  const st = status(root, "封蝋を押した指輪をクリック。まちがえると5秒加算されます。");
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        last?.classList.add("picked");
        stage.classList.add("solved");
        st.solved(penalty);
      } else {
        last?.classList.add("ruled-out");
        st.wrong(penalty);
      }
    },
  };
}

// ---------------- ダンスの足取り ----------------

export function dance(root: HTMLElement, p: DancePuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">舞踏会の床で、怪盗の相棒が合図のステップを踏んだ。光ったタイルの順番を覚えて、${
      p.reverse ? "<strong>逆の順番</strong>(最後に光ったタイルから)で" : "同じ順番で"
    }踏め。全部で<strong>${p.steps.length}歩</strong>。</div>`),
  );
  const floor = el(`<div class="dance-floor" style="grid-template-columns:repeat(${p.size}, 1fr)"></div>`);
  const tiles: HTMLButtonElement[] = [];
  for (let i = 0; i < p.size * p.size; i++) {
    const t = el(`<button class="dance-tile${(Math.floor(i / p.size) + (i % p.size)) % 2 ? " alt" : ""}" data-i="${i}"></button>`) as HTMLButtonElement;
    tiles.push(t);
    floor.append(t);
  }
  const progress = el(`<div class="dance-progress"></div>`);
  const replay = el(`<button class="dance-replay">もう一度見る</button>`) as HTMLButtonElement;
  root.append(floor, progress, replay);
  const st = status(root, "よく見て覚えよう…");
  let input: number[] = [];
  let watching = false;
  let done = false;
  const render = () => {
    progress.innerHTML = p.steps.map((_, i) => `<span class="${i < input.length ? "on" : ""}"></span>`).join("");
    floor.classList.toggle("watching", watching);
    replay.disabled = watching || done;
  };
  // 見せている光は、遊び方を開いて時間を止めている間も消さない(pausableTimer)
  const flash = (i: number, cls: string, ms: number, pausable = false) => {
    tiles[i].classList.add(cls);
    const off = () => tiles[i].classList.remove(cls);
    if (pausable) pausableTimer(ms, off);
    else setTimeout(off, ms);
  };
  // 光らせる。遊び方を開いて時間を止めている間(1人モード・練習)は、見せる時間も止める
  const show = () => {
    watching = true;
    input = [];
    render();
    let k = 0;
    const next = () => {
      if (!floor.isConnected) return;
      if (k >= p.steps.length) {
        watching = false;
        st.note(p.reverse ? "最後に光ったタイルから、逆の順に踏もう。" : "光った順にタイルを踏もう。");
        render();
        return;
      }
      sfx("tick");
      flash(p.steps[k], "lit", p.stepMs * 0.7, true);
      k++;
      pausableTimer(p.stepMs, next);
    };
    pausableTimer(500, next);
  };
  tiles.forEach((t, i) =>
    t.addEventListener("click", () => {
      if (done || watching || input.length >= p.steps.length) return;
      input.push(i);
      flash(i, "stepped", 220);
      render();
      if (input.length === p.steps.length) send(input.join("-"));
    }),
  );
  replay.addEventListener("click", () => {
    if (done || watching) return;
    st.note("よく見て覚えよう…");
    show();
  });
  show();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        floor.classList.add("solved");
        st.solved(penalty);
      } else {
        input = [];
        st.wrong(penalty, "。最初から踏み直そう(「もう一度見る」で見直せます)");
      }
      render();
    },
  };
}

// ---------------- 金貨の勘定 ----------------

const COIN_COLOR = [
  ["#c27a45", "#7a4320"],
  ["#d9dde3", "#7b818c"],
  ["#f0c64e", "#8a6a26"],
];

function coinSvg(type: number, value: number, fake: boolean, size: number): string {
  const [face, edge] = COIN_COLOR[type];
  // 本物は王冠、偽金貨は仮面の刻印
  const mark = fake
    ? `<path d="M30 30 C36 25 44 26 50 30 C56 26 64 25 70 30 C70 37 64 41 58 39 C55 38 53 35 50 35 C47 35 45 38 42 39 C36 41 30 37 30 30 Z" fill="${edge}"/><circle cx="41" cy="32" r="2.6" fill="${face}"/><circle cx="59" cy="32" r="2.6" fill="${face}"/>`
    : `<path d="M36 36 L38 25 L44 31 L50 22 L56 31 L62 25 L64 36 Z" fill="${edge}"/>`;
  return `<svg class="coin-svg" viewBox="0 0 100 100" width="${size}" height="${size}"><circle cx="50" cy="50" r="46" fill="${face}" stroke="${edge}" stroke-width="5"/><circle cx="50" cy="50" r="37" fill="none" stroke="${edge}" stroke-width="1.5" stroke-dasharray="3 3"/>${mark}<text x="50" y="72" text-anchor="middle" font-size="${value >= 10 ? 28 : 32}" font-weight="bold" fill="${edge}" font-family="Georgia, serif">${value}</text></svg>`;
}

export function coins(root: HTMLElement, p: CoinsPuzzle, send: (a: number) => void): MinigameView {
  const hasFake = p.coins.some((c) => c.fake);
  const kinds = [...new Set(p.coins.map((c) => c.type))].sort((a, b) => b - a);
  root.append(
    el(`<div class="mg-intro">怪盗が逃げるときに卓へばらまいた硬貨。合計でいくらになるか数えよ。${
      hasFake ? "<strong>仮面の刻印がある偽金貨は数えない</strong>(本物は王冠の刻印)。" : ""
    }</div>`),
  );
  const legend = el(
    `<div class="coin-legend">${kinds.map((t) => `<span>${coinSvg(t, p.values[t], false, 30)}${COIN_LABEL[t]} = ${p.values[t]}</span>`).join("")}${
      hasFake ? `<span>${coinSvg(2, p.values[2], true, 30)}偽金貨 = 0</span>` : ""
    }</div>`,
  );
  const table = el(`<div class="coin-table"></div>`);
  for (const c of p.coins) {
    table.append(
      el(`<div class="coin" data-v="${c.fake ? 0 : p.values[c.type]}" style="left:${c.x * 100}%;top:${c.y * 100}%;transform:translate(-50%,-50%) rotate(${c.rot}deg)">${coinSvg(c.type, p.values[c.type], c.fake, 62)}</div>`),
    );
  }
  const form = el(`<form class="coin-form"><label>合計 <input class="coin-input" inputmode="numeric" maxlength="4" autocomplete="off" /></label><button type="submit" class="primary">この金額だ</button></form>`) as HTMLFormElement;
  const input = form.querySelector("input")!;
  let done = false;
  input.addEventListener("input", () => (input.value = input.value.replace(/[^0-9]/g, "")));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (done || !input.value) return;
    send(Number(input.value));
  });
  root.append(legend, table, form);
  const st = status(root, "数字を入れて Enter(または「この金額だ」)。まちがえると5秒加算されます。");
  setTimeout(() => input.focus(), 50);
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        input.disabled = true;
        table.classList.add("solved");
        st.solved(penalty);
      } else {
        input.select();
        st.wrong(penalty);
      }
    },
  };
}
