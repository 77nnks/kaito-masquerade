// ミニゲームの画面。どれも「答えを送る → 正誤が返る」の形
import {
  type CameraPuzzle,
  type CipherPuzzle,
  type FingerprintPuzzle,
  type FootprintsPuzzle,
  type Guest,
  type Puzzle,
  type SafePuzzle,
  SHOE_LABEL,
  type ShoeKind,
  type TestimonyPuzzle,
} from "../../shared/src/protocol";
import { fingerprintSvg, guestSvg, withFaces } from "./art";
import { el, esc } from "./dom";
import { clock, password, seating, wiring } from "./minigames2";
import { gems, jigsaw, missing, spotdiff } from "./minigames3";
import { perfume, shadow } from "./minigames4";

export interface MinigameView {
  onResult(correct: boolean, penaltyMs: number, feedback?: { hit: number; blow: number }): void;
}

type Submit = (answer: number | string, elapsedMs: number) => void;

export function mountMinigame(root: HTMLElement, puzzle: Puzzle, guests: Guest[], submit: Submit): MinigameView {
  const started = performance.now();
  const send = (a: number | string) => submit(a, Math.round(performance.now() - started));
  switch (puzzle.kind) {
    case "testimony":
      return testimony(root, puzzle, guests, send);
    case "fingerprint":
      return fingerprint(root, puzzle, send);
    case "cipher":
      return cipher(root, puzzle, send);
    case "camera":
      return camera(root, puzzle, guests, send);
    case "safe":
      return safe(root, puzzle, send);
    case "footprints":
      return footprints(root, puzzle, send);
    case "wiring":
      return wiring(root, puzzle, send);
    case "seating":
      return seating(root, puzzle, guests, send);
    case "clock":
      return clock(root, puzzle, guests, send);
    case "password":
      return password(root, puzzle, send);
    case "spotdiff":
      return spotdiff(root, puzzle, send);
    case "missing":
      return missing(root, puzzle, send);
    case "gems":
      return gems(root, puzzle, send);
    case "jigsaw":
      return jigsaw(root, puzzle, send);
    case "shadow":
      return shadow(root, puzzle, send);
    case "perfume":
      return perfume(root, puzzle, send);
  }
}

function statusLine(root: HTMLElement) {
  const line = el(`<p class="mg-status">見つけたらクリック。まちがえると5秒加算されます。</p>`);
  root.append(line);
  return {
    wrong(penaltyMs: number) {
      line.className = "mg-status wrong";
      line.textContent = `ちがいます! ペナルティ合計 +${penaltyMs / 1000}秒`;
    },
    solved(penaltyMs: number) {
      line.className = "mg-status solved";
      line.textContent = `正解! ${penaltyMs ? `(ペナルティ +${penaltyMs / 1000}秒) ` : ""}ほかの探偵を待っています…`;
    },
  };
}

function testimony(root: HTMLElement, p: TestimonyPuzzle, guests: Guest[], send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">執事の記録はすべて正しい。記録と<strong>食い違う証言</strong>をひとつ選べ。</div>`),
  );
  // 左に記録、右に証言を並べて、見比べやすく(縦に長くしない)
  const split = el(`<div class="mg-split"><div class="log-box"><h3>執事の記録</h3><ul>${p.log.map((l) => `<li>${withFaces(l, guests)}</li>`).join("")}</ul></div></div>`);
  const list = el(`<div class="statements"></div>`);
  let last: HTMLElement | null = null;
  let done = false;
  p.statements.forEach((s, i) => {
    const b = el(`<button class="statement"><span class="speaker">${withFaces(s.speaker, guests, 30)}</span>「${withFaces(s.text, guests)}」</button>`);
    b.addEventListener("click", () => {
      if (done || b.classList.contains("ruled-out")) return;
      last = b;
      send(i);
    });
    list.append(b);
  });
  split.append(list);
  root.append(split);
  const st = statusLine(root);
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        last?.classList.add("picked");
        st.solved(penalty);
      } else {
        last?.classList.add("ruled-out");
        st.wrong(penalty);
      }
    },
  };
}

function fingerprint(root: HTMLElement, p: FingerprintPuzzle, send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">現場に残された指紋と<strong>まったく同じもの</strong>を選べ。線の途切れる位置に注目。</div>`),
  );
  const row = el(`<div class="fp-row"><div class="fp-target"><div class="fp-label">現場の指紋</div>${fingerprintSvg(p.target, 180)}</div></div>`);
  const grid = el(`<div class="fp-grid"></div>`);
  grid.style.gridTemplateColumns = `repeat(${Math.ceil(p.candidates.length / 2)}, auto)`;
  const cardSize = p.candidates.length > 6 ? 92 : 110;
  row.append(grid);
  let last: HTMLElement | null = null;
  let done = false;
  p.candidates.forEach((c, i) => {
    const b = el(`<button class="fp-card">${fingerprintSvg(c, cardSize)}</button>`);
    b.addEventListener("click", () => {
      if (done || b.classList.contains("ruled-out")) return;
      last = b;
      send(i);
    });
    grid.append(b);
  });
  root.append(row);
  const st = statusLine(root);
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        last?.classList.add("picked");
        st.solved(penalty);
      } else {
        last?.classList.add("ruled-out");
        st.wrong(penalty);
      }
    },
  };
}

function cipher(root: HTMLElement, p: CipherPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">予告状の暗号を対応表で解読し、英単語を入力せよ。</div>`),
    el(`<div class="letter"><div class="letter-hint">${esc(p.hint)}</div><div class="cipher-text">${p.encoded
      .map((s) => `<span>${esc(s)}</span>`)
      .join("")}</div></div>`),
    el(`<div class="cipher-table">${p.table
      .map((r) => `<div class="cell"><span class="sym">${esc(r.symbol)}</span><span class="ltr">${esc(r.letter)}</span></div>`)
      .join("")}</div>`),
  );
  const form = el(`<form class="cipher-form">
    <input class="cipher-input" maxlength="${p.encoded.length + 4}" placeholder="${"_ ".repeat(p.encoded.length).trim()}" autocomplete="off" spellcheck="false" />
    <button type="submit">解読</button></form>`) as HTMLFormElement;
  const input = form.querySelector("input")!;
  let done = false;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (done || !input.value.trim()) return;
    send(input.value);
  });
  input.addEventListener("input", () => (input.value = input.value.toUpperCase().replace(/[^A-Z]/g, "")));
  root.append(form);
  const st = statusLine(root);
  root.querySelector(".mg-status")!.textContent = "Enterで送信。まちがえると5秒加算されます。";
  setTimeout(() => input.focus(), 50);
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        input.disabled = true;
        st.solved(penalty);
      } else {
        input.select();
        st.wrong(penalty);
      }
    },
  };
}

// ---------------- 防犯カメラの記憶 ----------------

function camera(root: HTMLElement, p: CameraPuzzle, guests: Guest[], send: (a: string) => void): MinigameView {
  root.append(el(`<div class="mg-intro">防犯カメラの映像は<strong>${p.viewMs / 1000}秒</strong>だけ映ります。誰がどこで何を持っていたか、よく覚えてください。</div>`));
  const screen = el(`<div class="cctv">
    <div class="cctv-label">REC ● 22:14 大広間 カメラ2 <span class="cctv-count"></span></div>
    <div class="cctv-scene">${p.scene
      .map((r) => {
        const g = guests.find((x) => x.id === r.guestId);
        return `<figure class="cctv-spot">${g ? guestSvg(g, 54) : ""}<figcaption><b>${esc(r.spot)}</b><br/>${esc(r.item)}を持っている</figcaption></figure>`;
      })
      .join("")}</div></div>`);
  root.append(screen);
  const count = screen.querySelector<HTMLElement>(".cctv-count")!;
  const startedAt = performance.now();
  const tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((p.viewMs - (performance.now() - startedAt)) / 1000));
    count.textContent = `残り${left}秒`;
  }, 200);

  const form = el(`<form class="camera-form" hidden>${p.questions
    .map(
      (q, qi) => `<fieldset><legend>Q${qi + 1}. ${withFaces(q.text, guests)}</legend>${q.options
        .map((o, oi) => `<label class="choice"><input type="radio" name="q${qi}" value="${oi}"/>${withFaces(o, guests, 26)}</label>`)
        .join("")}</fieldset>`,
    )
    .join("")}<button type="submit" class="primary">これで答える</button></form>`) as HTMLFormElement;
  root.append(form);
  const st = statusLine(root);
  root.querySelector(".mg-status")!.textContent = "映像が消えたら質問に答えてください。まちがえると5秒加算されます。";

  setTimeout(() => {
    clearInterval(tick);
    screen.classList.add("off");
    screen.innerHTML = `<div class="cctv-noise">映像は終了しました</div>`;
    screen.classList.add("ended");
    form.hidden = false;
  }, p.viewMs);

  let done = false;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (done) return;
    const picks = p.questions.map((_, qi) => form.querySelector<HTMLInputElement>(`input[name="q${qi}"]:checked`)?.value);
    if (picks.some((x) => x === undefined)) return;
    send(picks.join("-"));
  });
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        form.querySelectorAll("input,button").forEach((x) => ((x as HTMLInputElement).disabled = true));
        st.solved(penalty);
      } else {
        st.wrong(penalty);
      }
    },
  };
}

// ---------------- 金庫破り ----------------

function safe(root: HTMLElement, p: SafePuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">ダイヤルを回して、<strong>手応えが一番強い</strong>目盛りで止めよ。3つ止めると開くか試します。<br/>
      <span class="small muted">ホイール・ドラッグ・←→キーで回す / Enterかボタンで決定。弱い手応えはにせものかもしれない</span></div>`),
  );
  const box = el(`<div class="safe">
    <svg class="dial" viewBox="-110 -110 220 220" width="260" height="260">
      <circle r="104" fill="#2a2440" stroke="#e0b23c" stroke-width="3"/>
      <g class="dial-face">${Array.from({ length: p.dialSize }, (_, i) => {
        const a = (i / p.dialSize) * 360;
        const long = i % 5 === 0;
        return `<g transform="rotate(${a})"><line y1="-96" y2="${long ? -84 : -90}" stroke="#ece6d6" stroke-width="${long ? 2 : 1}"/>${
          long ? `<text y="-70" text-anchor="middle" font-size="11" fill="#ece6d6">${i}</text>` : ""
        }</g>`;
      }).join("")}</g>
      <circle r="40" fill="#1b1729" stroke="#4a4170"/>
      <path d="M0 -108 L-7 -122 L7 -122 Z" fill="#d6304a"/>
    </svg>
    <div class="safe-side">
      <div class="safe-now">目盛り <b class="safe-num">0</b></div>
      <div class="gauge"><div class="gauge-bar"></div></div>
      <div class="gauge-label muted small">手応え</div>
      <div class="safe-slots"><span>-</span><span>-</span><span>-</span></div>
      <button class="safe-set primary">ここで止める</button>
      <button class="safe-reset">やり直す</button>
    </div></div>`);
  root.append(box);
  const st = statusLine(root);
  root.querySelector(".mg-status")!.textContent = "まちがえると5秒加算され、最初の数字からやり直しです。";

  const face = box.querySelector<SVGGElement>(".dial-face")!;
  const numEl = box.querySelector<HTMLElement>(".safe-num")!;
  const bar = box.querySelector<HTMLElement>(".gauge-bar")!;
  const slots = [...box.querySelectorAll<HTMLElement>(".safe-slots span")];
  let pos = 0;
  let step = 0;
  let chosen: number[] = [];
  let done = false;

  const draw = () => {
    face.setAttribute("transform", `rotate(${(-pos / p.dialSize) * 360})`);
    numEl.textContent = String(pos);
    const v = step < 3 ? p.feel[step][pos] : 0;
    // 少しだけ揺らして、数値をそのまま読めないようにする
    const jitter = (Math.random() - 0.5) * 0.08;
    bar.style.width = `${Math.max(2, Math.min(100, (v + jitter) * 100))}%`;
    bar.classList.toggle("strong", v >= 0.95);
    slots.forEach((s, i) => {
      s.textContent = chosen[i] !== undefined ? String(chosen[i]) : "-";
      s.classList.toggle("active", i === step);
    });
  };
  const turn = (d: number) => {
    if (done) return;
    pos = (pos + d + p.dialSize) % p.dialSize;
    draw();
  };
  const setDigit = () => {
    if (done || step >= 3) return;
    chosen[step] = pos;
    step++;
    draw();
    if (step === 3) send(chosen.join("-"));
  };
  const reset = () => {
    if (done) return;
    chosen = [];
    step = 0;
    draw();
  };

  const svg = box.querySelector<SVGSVGElement>(".dial")!;
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    turn(e.deltaY > 0 ? 1 : -1);
  });
  let dragX: number | null = null;
  svg.addEventListener("pointerdown", (e) => {
    dragX = e.clientX;
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (dragX === null) return;
    const steps = Math.trunc((e.clientX - dragX) / 8);
    if (steps !== 0) {
      turn(steps);
      dragX += steps * 8;
    }
  });
  svg.addEventListener("pointerup", () => (dragX = null));
  const onKey = (e: KeyboardEvent) => {
    if (!box.isConnected) return document.removeEventListener("keydown", onKey);
    if (e.key === "ArrowRight") turn(1);
    else if (e.key === "ArrowLeft") turn(-1);
    else if (e.key === "Enter") setDigit();
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown", onKey);
  box.querySelector(".safe-set")!.addEventListener("click", setDigit);
  box.querySelector(".safe-reset")!.addEventListener("click", reset);
  draw();

  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        box.classList.add("opened");
        st.solved(penalty);
      } else {
        st.wrong(penalty);
        reset();
      }
    },
  };
}

// ---------------- 足跡をたどれ ----------------

const SHOE_COLOR: Record<ShoeKind, string> = { pointed: "#e0b23c", heel: "#e86a8a", boot: "#7fb0e0", slipper: "#9fd49a" };

/** 靴の形。上向き(進行方向)に描く */
function shoeShape(kind: ShoeKind): string {
  switch (kind) {
    case "pointed":
      return `<path d="M0 -9 L4 -2 L3 7 L-3 7 L-4 -2 Z"/>`;
    case "heel":
      return `<path d="M0 -8 Q4 -6 3 0 L1 2 L-1 2 L-3 0 Q-4 -6 0 -8 Z"/><circle cx="0" cy="7" r="1.8"/>`;
    case "boot":
      return `<rect x="-4" y="-8" width="8" height="15" rx="3"/>`;
    case "slipper":
      return `<ellipse rx="4" ry="7"/>`;
  }
}

function footprints(root: HTMLElement, p: FootprintsPuzzle, send: (a: number) => void): MinigameView {
  const W = 120;
  const H = 90;
  const center = (r: number) => [(r % p.cols) * W + W / 2, Math.floor(r / p.cols) * H + H / 2];
  root.append(
    el(`<div class="mg-intro">現場(赤い部屋)から<strong>${SHOE_LABEL[p.thiefShoe]}</strong>
      <svg viewBox="-6 -10 12 20" width="14" height="22" fill="${SHOE_COLOR[p.thiefShoe]}">${shoeShape(p.thiefShoe)}</svg>
      の足跡をたどり、怪盗が最後にたどり着いた部屋をクリックせよ。ほかの靴跡は召使いのもの。</div>`),
  );
  // 同じ扉を複数の足跡が通るときは少しずらす
  const doorCount = new Map<string, number>();
  const marks = p.trails
    .map((t) => {
      const [x1, y1] = center(t.from);
      const [x2, y2] = center(t.to);
      const key = [Math.min(t.from, t.to), Math.max(t.from, t.to)].join("-");
      const k = doorCount.get(key) ?? 0;
      doorCount.set(key, k + 1);
      const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 90;
      const horizontal = y1 === y2;
      const off = (k - 0.5) * 16;
      return [0.32, 0.5, 0.68]
        .map((f, i) => {
          const x = x1 + (x2 - x1) * f + (horizontal ? 0 : off) + (i % 2 ? 3 : -3) * (horizontal ? 0 : 1);
          const y = y1 + (y2 - y1) * f + (horizontal ? off : 0) + (i % 2 ? 3 : -3) * (horizontal ? 1 : 0);
          return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)})" fill="${SHOE_COLOR[t.shoe]}">${shoeShape(t.shoe)}</g>`;
        })
        .join("");
    })
    .join("");
  const rooms = p.rooms
    .slice(0, p.cols * p.rows)
    .map((name, r) => {
      const x = (r % p.cols) * W;
      const y = Math.floor(r / p.cols) * H;
      return `<g class="room ${r === p.crimeRoom ? "crime" : ""}" data-room="${r}">
        <rect x="${x + 3}" y="${y + 3}" width="${W - 6}" height="${H - 6}" rx="6"/>
        <text x="${x + 10}" y="${y + 20}">${esc(name)}${r === p.crimeRoom ? "(現場)" : ""}</text></g>`;
    })
    .join("");
  const map = el(`<div class="mansion"><svg viewBox="0 0 ${p.cols * W} ${p.rows * H}" width="${p.cols * W * 1.4}">
    <g class="rooms">${rooms}</g><g class="marks" pointer-events="none">${marks}</g></svg></div>`);
  root.append(map);
  const st = statusLine(root);
  let last: Element | null = null;
  let done = false;
  map.querySelectorAll(".room").forEach((g) =>
    g.addEventListener("click", () => {
      if (done || g.classList.contains("ruled-out")) return;
      last = g;
      send(Number((g as HTMLElement).dataset.room));
    }),
  );
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        last?.classList.add("picked");
        st.solved(penalty);
      } else {
        last?.classList.add("ruled-out");
        st.wrong(penalty);
      }
    },
  };
}
