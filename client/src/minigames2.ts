// 追加のミニゲーム4本の画面(配電盤の修理・席次表の推理・時計塔の針・怪盗の合言葉)
import {
  type ClockPuzzle,
  type Guest,
  PASSWORD_COLORS,
  PASSWORD_COLOR_LABEL,
  type PasswordPuzzle,
  type SeatingPuzzle,
  type WiringPuzzle,
} from "../../shared/src/protocol";
import { poweredTiles, rotateMask } from "../../server/src/game/minigames2";
import { guestSvg, withFaces } from "./art";
import { el, esc } from "./dom";
import type { MinigameView } from "./minigames";
import { sfx } from "./sfx";

function status(root: HTMLElement, first: string) {
  const line = el(`<p class="mg-status">${first}</p>`);
  root.append(line);
  return {
    set(cls: string, text: string) {
      line.className = `mg-status ${cls}`;
      line.textContent = text;
    },
    wrong(penaltyMs: number, extra = "") {
      this.set("wrong", `ちがいます! ${extra}ペナルティ合計 +${penaltyMs / 1000}秒`);
    },
    solved(penaltyMs: number) {
      this.set("solved", `正解! ${penaltyMs ? `(ペナルティ +${penaltyMs / 1000}秒) ` : ""}ほかの探偵を待っています…`);
    },
  };
}

// ---------------- 配電盤の修理 ----------------

/** つながる向き(北1・東2・南4・西8)の線を描いたタイル */
function wireArms(mask: number, powered: boolean): string {
  const c = powered ? "#f6dc8c" : "#5b4a6e";
  const glow = powered ? `filter="url(#wglow)"` : "";
  const arms = [
    [1, "M32 32 V0"],
    [2, "M32 32 H64"],
    [4, "M32 32 V64"],
    [8, "M32 32 H0"],
  ]
    .filter(([b]) => mask & (b as number))
    .map(([, d]) => `<path d="${d}" stroke="${c}" stroke-width="9" stroke-linecap="round" ${glow}/>`)
    .join("");
  return arms;
}

function wireCenter(powered: boolean, role: "source" | "lamp" | "none"): string {
  const c = powered ? "#f6dc8c" : "#5b4a6e";
  return role === "source"
      ? `<circle cx="32" cy="32" r="15" fill="#8c1f3a" stroke="#f6dc8c" stroke-width="3"/><path d="M34 20 L26 34 H33 L30 44 L39 29 H32 Z" fill="#f6dc8c"/>`
      : role === "lamp"
        ? `<circle cx="32" cy="30" r="13" fill="${powered ? "#fff3c4" : "#2a2236"}" stroke="${powered ? "#f6dc8c" : "#6b5a80"}" stroke-width="3" ${powered ? `filter="url(#wglow)"` : ""}/><rect x="26" y="41" width="12" height="8" rx="2" fill="#8a6a26"/>`
        : `<circle cx="32" cy="32" r="6" fill="${c}"/>`;
}

export function wiring(root: HTMLElement, p: WiringPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">怪盗が配電盤を壊した! タイルをクリックして回し、<strong>電源から全部のランプ</strong>に電気を通せ。(右クリックで逆回し)</div>`),
  );
  const rot = p.tiles.map(() => 0);
  const board = el(`<div class="wiring" data-cols="${p.cols}" data-rows="${p.rows}" style="grid-template-columns: repeat(${p.cols}, 72px)"></div>`);
  const cells: HTMLButtonElement[] = [];
  let done = false;
  let waiting = false;
  const lampSet = new Set(p.lamps);
  const render = () => {
    const masks = p.tiles.map((m, i) => rotateMask(m, rot[i]));
    const lit = poweredTiles(p.cols, p.rows, masks, p.source);
    cells.forEach((c, i) => {
      const role = i === p.source ? "source" : lampSet.has(i) ? "lamp" : "none";
      // 回転はCSSでなめらかに見せる(線は回す前の形を描いて、g ごと回す)
      const arms = c.querySelector<SVGGElement>(".arms")!;
      arms.innerHTML = wireArms(p.tiles[i], lit.has(i));
      arms.style.transform = `rotate(${rot[i] * 90}deg)`;
      c.querySelector(".center")!.innerHTML = wireCenter(lit.has(i), role);
      c.classList.toggle("lit", lit.has(i));
    });
    const allLit = p.lamps.every((l) => lit.has(l));
    counter.textContent = `点いたランプ ${p.lamps.filter((l) => lit.has(l)).length} / ${p.lamps.length}`;
    if (allLit && !done && !waiting) {
      waiting = true;
      send(rot.join(","));
    }
  };
  p.tiles.forEach((_, i) => {
    const b = el(`<button class="wire-tile"><svg viewBox="0 0 64 64"><defs><filter id="wglow" filterUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g class="arms"></g><g class="center"></g></svg></button>`) as HTMLButtonElement;
    const turn = (d: number) => {
      if (done) return;
      rot[i] += d;
      waiting = false;
      sfx("click");
      render();
    };
    b.addEventListener("click", () => turn(1));
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      turn(-1);
    });
    b.dataset.mask = String(p.tiles[i]);
    b.dataset.role = i === p.source ? "source" : lampSet.has(i) ? "lamp" : "none";
    cells.push(b);
    board.append(b);
  });
  const counter = el(`<p class="wire-count"></p>`);
  root.append(board, counter);
  const st = status(root, "全部のランプが点くと、自動で報告します。");
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        board.classList.add("solved");
        st.solved(penalty);
      } else {
        waiting = false;
        st.wrong(penalty);
      }
    },
  };
}

// ---------------- 席次表の推理 ----------------

export function seating(root: HTMLElement, p: SeatingPuzzle, guests: Guest[], send: (a: string) => void): MinigameView {
  const n = p.people.length;
  root.append(
    el(`<div class="mg-intro">晩餐会の席順が分からない。給仕たちの証言どおりに、招待客を<strong>左から順に</strong>席へ並べよ。</div>`),
    el(`<div class="log-box"><h3>給仕たちの証言</h3><ul>${p.clues.map((c) => `<li>${withFaces(c, guests)}</li>`).join("")}</ul></div>`),
  );
  const seats: (number | null)[] = new Array(n).fill(null);
  let picked: number | null = null;
  let done = false;
  const guestOf = (name: string) => guests.find((g) => g.name === name);
  const figure = (i: number, size: number) => {
    const g = guestOf(p.people[i]);
    return g ? guestSvg(g, size) : "";
  };
  const table = el(`<div class="dining"><div class="seat-row"></div><div class="table-top"></div></div>`);
  const seatRow = table.querySelector(".seat-row")!;
  const pool = el(`<div class="seat-pool"></div>`);
  const submit = el(`<button class="primary" disabled>この席順で報告する</button>`) as HTMLButtonElement;

  const render = () => {
    seatRow.innerHTML = "";
    seats.forEach((who, s) => {
      const b = el(
        `<button class="seat ${who === null ? "empty" : ""}"><span class="seat-no">左から${s + 1}</span>${
          who === null ? `<span class="seat-hint">${picked !== null ? "ここに座らせる" : "空席"}</span>` : `${figure(who, 40)}<span class="seat-name">${esc(p.people[who])}</span>`
        }</button>`,
      );
      b.addEventListener("click", () => {
        if (done) return;
        if (picked !== null) {
          // 選んだ人を座らせる(元の席は空ける)
          const from = seats.indexOf(picked);
          // 席にいた人は、選んだ人の元の席へ(手元から座らせたときは手元に戻る)
          if (from >= 0) seats[from] = seats[s];
          seats[s] = picked;
          picked = null;
        } else if (who !== null) {
          picked = who;
        }
        sfx("click");
        render();
      });
      if (who !== null && who === picked) b.classList.add("lifted");
      seatRow.append(b);
    });
    pool.innerHTML = "";
    p.people.forEach((name, i) => {
      if (seats.includes(i)) return;
      const c = el(`<button class="seat-chip ${picked === i ? "lifted" : ""}">${figure(i, 30)}<span>${esc(name)}</span></button>`);
      c.addEventListener("click", () => {
        if (done) return;
        picked = picked === i ? null : i;
        sfx("click");
        render();
      });
      pool.append(c);
    });
    if (pool.childElementCount === 0) pool.append(el(`<span class="muted small">全員が席に着きました。席をクリックすると入れ替えられます。</span>`));
    submit.disabled = done || seats.some((x) => x === null);
  };
  submit.addEventListener("click", () => {
    if (seats.some((x) => x === null)) return;
    send(seats.join(","));
  });
  root.append(table, pool, submit);
  const st = status(root, "招待客をクリックしてから、席をクリックします。まちがえると5秒加算されます。");
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        table.classList.add("solved");
        render();
        st.solved(penalty);
      } else st.wrong(penalty);
    },
  };
}

// ---------------- 時計塔の針 ----------------

export function clock(root: HTMLElement, p: ClockPuzzle, guests: Guest[], send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">証言をつないで時刻を割り出し、<strong>時計塔の針</strong>を合わせよ。文字盤をドラッグすると針が回ります。</div>`),
  );
  const wrap = el(`<div class="clock-wrap"></div>`);
  const memo = el(`<div class="log-box clock-memo"><h3>証言の覚え書き</h3><ul>${p.statements.map((s) => `<li>${withFaces(s, guests)}</li>`).join("")}</ul>
    <p class="clock-q">${withFaces(p.question, guests)}</p></div>`);
  let minutes = 0; // 12時ちょうどから
  let done = false;
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const r1 = i % 5 === 0 ? 80 : 86;
    return `<line x1="${(100 + Math.sin(a) * r1).toFixed(1)}" y1="${(100 - Math.cos(a) * r1).toFixed(1)}" x2="${(100 + Math.sin(a) * 92).toFixed(1)}" y2="${(100 - Math.cos(a) * 92).toFixed(1)}" stroke="#2b2028" stroke-width="${i % 5 === 0 ? 3 : 1}"/>`;
  }).join("");
  const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"]
    .map((t, i) => {
      const a = (i / 12) * Math.PI * 2;
      return `<text x="${(100 + Math.sin(a) * 66).toFixed(1)}" y="${(100 - Math.cos(a) * 66 + 5).toFixed(1)}" text-anchor="middle" font-size="13" font-family="Cinzel, serif" fill="#2b2028">${t}</text>`;
    })
    .join("");
  const face = el(`<div class="clock-face"><svg viewBox="0 0 200 200">
    <circle cx="100" cy="100" r="98" fill="#8a6a26"/><circle cx="100" cy="100" r="94" fill="#efe4c9"/>${ticks}${numerals}
    <g class="hour"><path d="M100 104 L96 100 L100 52 L104 100 Z" fill="#1a1220"/></g>
    <g class="minute"><path d="M100 106 L97 100 L100 18 L103 100 Z" fill="#1a1220"/></g>
    <circle cx="100" cy="100" r="5" fill="#d9b45a"/></svg></div>`);
  const readout = el(`<div class="clock-readout"></div>`);
  const buttons = el(`<div class="clock-buttons">
    <button data-d="-60">−1時間</button><button data-d="-5">−5分</button><button data-d="5">+5分</button><button data-d="60">+1時間</button></div>`);
  const submit = el(`<button class="primary">この時刻で報告する</button>`) as HTMLButtonElement;
  const render = () => {
    const m = ((minutes % 720) + 720) % 720;
    face.querySelector<SVGGElement>(".minute")!.style.transform = `rotate(${(m % 60) * 6}deg)`;
    face.querySelector<SVGGElement>(".hour")!.style.transform = `rotate(${m * 0.5}deg)`;
    const h = Math.floor(m / 60);
    readout.textContent = `${h === 0 ? 12 : h}時${m % 60 === 0 ? "ちょうど" : `${m % 60}分`}`;
  };
  buttons.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
    b.addEventListener("click", () => {
      if (done) return;
      minutes += Number(b.dataset.d);
      render();
    }),
  );
  // 文字盤のドラッグ: 長針の角度を追い、12をまたぐと時間が進む(戻る)
  let dragging = false;
  let lastAngle = 0;
  const angleOf = (e: PointerEvent) => {
    const r = face.getBoundingClientRect();
    const a = (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI;
    return (a + 360) % 360;
  };
  face.addEventListener("pointerdown", (e) => {
    if (done) return;
    dragging = true;
    lastAngle = angleOf(e);
    face.setPointerCapture(e.pointerId);
  });
  face.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const a = angleOf(e);
    let d = a - lastAngle;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    const step = Math.round(d / 30) * 5; // 30度 = 5分
    if (step !== 0) {
      minutes += step;
      lastAngle = (lastAngle + (step / 5) * 30 + 360) % 360;
      sfx("tick");
      render();
    }
  });
  face.addEventListener("pointerup", () => (dragging = false));
  face.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (done) return;
    minutes += e.deltaY > 0 ? 5 : -5;
    render();
  });
  submit.addEventListener("click", () => send(((minutes % 720) + 720) % 720));
  const side = el(`<div class="clock-side"></div>`);
  side.append(readout, buttons, submit);
  wrap.append(face, side);
  // 左に覚え書き、右に時計(縦に長くしない)
  const split = el(`<div class="mg-split"></div>`);
  split.append(memo, wrap);
  root.append(split);
  const st = status(root, "まちがえると5秒加算されます。");
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        submit.disabled = true;
        face.classList.add("solved");
        st.solved(penalty);
      } else st.wrong(penalty);
    },
  };
}

// ---------------- 怪盗の合言葉 ----------------

function maskIcon(color: string, size = 34): string {
  return `<svg viewBox="0 0 48 30" width="${size}" height="${(size * 30) / 48}"><path d="M2 10 C10 0 20 2 24 8 C28 2 38 0 46 10 C44 22 34 28 26 22 Q24 20 22 22 C14 28 4 22 2 10 Z" fill="${color}" stroke="#00000066"/>
    <ellipse cx="14" cy="12" rx="5" ry="3" fill="#0b0a10"/><ellipse cx="34" cy="12" rx="5" ry="3" fill="#0b0a10"/></svg>`;
}

export function password(root: HTMLElement, p: PasswordPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">金庫室の扉は<strong>仮面の色の合言葉</strong>で開く。${p.slots}つの色(同じ色は使わない)を並べて唱えよ。
      唱えるたびに扉が答える: <b class="hit">●</b> 色も場所も合っている数、<b class="blow">○</b> 色だけ合っている数。</div>`),
  );
  const slots: (number | null)[] = new Array(p.slots).fill(null);
  const history: { guess: number[]; hit: number; blow: number }[] = [];
  let done = false;
  let pending: number[] | null = null;
  const slotRow = el(`<div class="pw-slots"></div>`);
  const palette = el(`<div class="pw-palette"></div>`);
  const submit = el(`<button class="primary">合言葉を唱える</button>`) as HTMLButtonElement;
  const clear = el(`<button class="pw-clear">全部はずす</button>`) as HTMLButtonElement;
  clear.addEventListener("click", () => {
    if (done) return;
    slots.fill(null);
    render();
  });
  const log = el(`<ol class="pw-log"></ol>`);
  const render = () => {
    slotRow.innerHTML = "";
    slots.forEach((c, i) => {
      const b = el(`<button class="pw-slot ${c === null ? "empty" : ""}">${c === null ? "?" : maskIcon(PASSWORD_COLORS[c], 40)}</button>`);
      b.addEventListener("click", () => {
        if (done) return;
        slots[i] = null;
        render();
      });
      slotRow.append(b);
    });
    palette.innerHTML = "";
    for (let c = 0; c < p.colors; c++) {
      const used = slots.includes(c);
      const b = el(`<button class="pw-color" ${used ? "disabled" : ""} title="${PASSWORD_COLOR_LABEL[c]}">${maskIcon(PASSWORD_COLORS[c])}<small>${PASSWORD_COLOR_LABEL[c]}</small></button>`);
      b.addEventListener("click", () => {
        if (done) return;
        const empty = slots.indexOf(null);
        if (empty < 0) return;
        slots[empty] = c;
        sfx("click");
        render();
      });
      palette.append(b);
    }
    submit.disabled = done || pending !== null || slots.some((x) => x === null);
    log.innerHTML = history
      .map(
        (h, i) =>
          `<li><span class="pw-n">${i + 1}</span>${h.guess.map((c) => maskIcon(PASSWORD_COLORS[c], 26)).join("")}<span class="pw-fb">${"<b class='hit'>●</b>".repeat(h.hit)}${"<b class='blow'>○</b>".repeat(h.blow)}${h.hit + h.blow === 0 ? "<span class='muted'>なし</span>" : ""}</span></li>`,
      )
      .reverse()
      .join("");
  };
  submit.addEventListener("click", () => {
    if (slots.some((x) => x === null)) return;
    pending = [...slots] as number[];
    render();
    send(pending.join("-"));
  });
  const left = el(`<div class="pw-main"></div>`);
  const actions = el(`<div class="pw-actions"></div>`);
  actions.append(clear, submit);
  left.append(slotRow, palette, actions);
  const right = el(`<div class="pw-history"><h4>唱えた記録</h4></div>`);
  right.append(log);
  const wrap = el(`<div class="pw-wrap"></div>`);
  wrap.append(left, right);
  root.append(wrap);
  const st = status(root, "まちがえるたびに5秒加算されます。少ない回数で見破ろう。");
  render();
  return {
    onResult(correct, penalty, feedback) {
      const guess = pending ?? [];
      pending = null;
      if (correct) {
        done = true;
        history.push({ guess, hit: p.slots, blow: 0 });
        st.solved(penalty);
      } else {
        history.push({ guess, hit: feedback?.hit ?? 0, blow: feedback?.blow ?? 0 });
        st.wrong(penalty, `●${feedback?.hit ?? 0} ○${feedback?.blow ?? 0} `);
      }
      render();
    },
  };
}
