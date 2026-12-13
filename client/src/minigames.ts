// ミニゲーム3本の画面。どれも「答えを送る → 正誤が返る」の形
import type { CipherPuzzle, FingerprintPuzzle, Puzzle, TestimonyPuzzle } from "../../shared/src/protocol";
import { fingerprintSvg } from "./art";
import { el, esc } from "./dom";

export interface MinigameView {
  onResult(correct: boolean, penaltyMs: number): void;
}

type Submit = (answer: number | string, elapsedMs: number) => void;

export function mountMinigame(root: HTMLElement, puzzle: Puzzle, submit: Submit): MinigameView {
  const started = performance.now();
  const send = (a: number | string) => submit(a, Math.round(performance.now() - started));
  switch (puzzle.kind) {
    case "testimony":
      return testimony(root, puzzle, send);
    case "fingerprint":
      return fingerprint(root, puzzle, send);
    case "cipher":
      return cipher(root, puzzle, send);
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

function testimony(root: HTMLElement, p: TestimonyPuzzle, send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">執事の記録はすべて正しい。記録と<strong>食い違う証言</strong>をひとつ選べ。</div>`),
    el(`<div class="log-box"><h3>執事の記録</h3><ul>${p.log.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>`),
  );
  const list = el(`<div class="statements"></div>`);
  let last: HTMLElement | null = null;
  let done = false;
  p.statements.forEach((s, i) => {
    const b = el(`<button class="statement"><span class="speaker">${esc(s.speaker)}</span>「${esc(s.text)}」</button>`);
    b.addEventListener("click", () => {
      if (done || b.classList.contains("ruled-out")) return;
      last = b;
      send(i);
    });
    list.append(b);
  });
  root.append(list);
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
  row.append(grid);
  let last: HTMLElement | null = null;
  let done = false;
  p.candidates.forEach((c, i) => {
    const b = el(`<button class="fp-card">${fingerprintSvg(c, 110)}</button>`);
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
