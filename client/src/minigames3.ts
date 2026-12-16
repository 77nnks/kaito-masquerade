// 絵で解くミニゲーム4本の画面(展示室の間違い探し・消えた品・宝石の鑑定・破れた肖像画)
import { pausableTimer } from "./pause";
import {
  type GemParams,
  type GemsPuzzle,
  ITEM_LABEL,
  type JigsawPuzzle,
  type MissingPuzzle,
  type SceneItem,
  type SpotDiffPuzzle,
} from "../../shared/src/protocol";
import { el } from "./dom";
import { gemSvg, itemSvg, portraitSvgInner } from "./items";
import type { MinigameView } from "./minigames";
import { sfx } from "./sfx";

function status(root: HTMLElement, first: string) {
  const line = el(`<p class="mg-status">${first}</p>`);
  root.append(line);
  return {
    note(text: string) {
      line.className = "mg-status";
      line.textContent = text;
    },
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

function shelf(items: (SceneItem | null)[], cols: number, cls: string, size = 64): HTMLElement {
  const box = el(`<div class="shelf ${cls}" style="grid-template-columns: repeat(${cols}, 1fr)"></div>`);
  items.forEach((it, i) => {
    box.append(el(`<button class="shelf-slot" data-i="${i}" data-kind="${it?.kind ?? ""}">${it ? itemSvg(it, size) : ""}</button>`));
  });
  return box;
}

// ---------------- 展示室の間違い探し ----------------

export function spotdiff(root: HTMLElement, p: SpotDiffPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">事件の前と後で、展示室の品が<strong>${p.count}か所</strong>変わっている。違う場所をクリックして印をつけよ。(色・向き・飾りにも注意)</div>`),
  );
  const marks = new Set<number>();
  let done = false;
  const wrap = el(`<div class="spot-wrap"></div>`);
  const left = el(`<div class="spot-panel"><div class="spot-label">事件の前</div></div>`);
  const right = el(`<div class="spot-panel"><div class="spot-label">事件の後</div></div>`);
  const a = shelf(p.before, p.cols, "before", 56);
  const b = shelf(p.after, p.cols, "after", 56);
  left.append(a);
  right.append(b);
  wrap.append(left, right);
  const counter = el(`<p class="spot-count"></p>`);
  const submit = el(`<button class="primary">これで報告する</button>`) as HTMLButtonElement;
  const render = () => {
    for (const box of [a, b])
      box.querySelectorAll<HTMLElement>(".shelf-slot").forEach((s) => s.classList.toggle("marked", marks.has(Number(s.dataset.i))));
    counter.textContent = `印 ${marks.size} / ${p.count}`;
    submit.disabled = done || marks.size !== p.count;
  };
  for (const box of [a, b])
    box.addEventListener("click", (e) => {
      const s = (e.target as HTMLElement).closest<HTMLElement>(".shelf-slot");
      if (!s || done) return;
      const i = Number(s.dataset.i);
      if (marks.has(i)) marks.delete(i);
      else if (marks.size < p.count) marks.add(i);
      render();
    });
  submit.addEventListener("click", () => send([...marks].sort((x, y) => x - y).join(",")));
  const actions = el(`<div class="spot-actions"></div>`);
  actions.append(counter, submit);
  root.append(wrap, actions);
  const st = status(root, "印は左右どちらの絵につけても同じです。まちがえると5秒加算されます。");
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        wrap.classList.add("solved");
        st.solved(penalty);
      } else st.wrong(penalty);
      render();
    },
  };
}

// ---------------- 消えた品 ----------------

export function missing(root: HTMLElement, p: MissingPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">怪盗が飾り棚から品を持ち去った。棚の様子は<strong>${p.viewMs / 1000}秒</strong>だけ見られます。よく覚えて、消えた品を<strong>${p.count}つ</strong>選べ。</div>`),
  );
  const stage = el(`<div class="missing-stage"></div>`);
  const before = shelf(p.before, Math.ceil(p.before.length / 2), "before", 64);
  const timerLine = el(`<p class="missing-timer"></p>`);
  stage.append(timerLine, before);
  root.append(stage);
  const picked = new Set<number>();
  let done = false;
  const st = status(root, "時間が来ると、品が消えた後の棚に変わります。");
  // 遊び方を開いて時間を止めている間(1人モード・練習)は、覚える時間も止める
  let view = { elapsed: () => 0 };
  const tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((p.viewMs - view.elapsed()) / 1000));
    timerLine.textContent = `棚を覚えよう… あと${left}秒`;
  }, 200);
  const submit = el(`<button class="primary">この品が消えた</button>`) as HTMLButtonElement;
  const opts = el(`<div class="missing-options"></div>`);
  const render = () => {
    opts.querySelectorAll<HTMLElement>(".missing-opt").forEach((b) => b.classList.toggle("marked", picked.has(Number(b.dataset.i))));
    submit.disabled = done || picked.size !== p.count;
  };
  view = pausableTimer(p.viewMs, () => {
    clearInterval(tick);
    if (!stage.isConnected) return;
    sfx("phase");
    stage.innerHTML = "";
    stage.append(el(`<p class="missing-timer">いまの棚</p>`), shelf(p.after, Math.ceil(p.before.length / 2), "after", 64));
    p.options.forEach((it, i) => {
      const b = el(`<button class="missing-opt" data-i="${i}" data-kind="${it.kind}">${itemSvg(it, 48)}<small>${ITEM_LABEL[it.kind]}</small></button>`);
      b.addEventListener("click", () => {
        if (done) return;
        if (picked.has(i)) picked.delete(i);
        else if (picked.size < p.count) picked.add(i);
        render();
      });
      opts.append(b);
    });
    stage.append(el(`<p class="missing-timer">消えたのはどれ?</p>`), opts, submit);
    st.note(`消えた品を${p.count}つ選んで「この品が消えた」。まちがえると5秒加算されます。`);
    render();
  });
  submit.addEventListener("click", () => send([...picked].sort((x, y) => x - y).join(",")));
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        st.solved(penalty);
      } else st.wrong(penalty);
      render();
    },
  };
}

// ---------------- 宝石の鑑定 ----------------

export function gems(root: HTMLElement, p: GemsPuzzle, send: (a: number) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">盗まれた宝石の中に、<strong>偽物がひとつ</strong>だけ混じっている。形・色・面の数・きらめき・内側のきず を見比べよ。${p.gems.some((g) => g.rot) ? "(回っているだけなら本物)" : ""}</div>`),
  );
  // 本物の見本を大きく見せる(本物は偽物より多いので、いちばん多い見た目が本物)
  const look = (g: GemParams) => JSON.stringify({ ...g, rot: 0 });
  const counts = new Map<string, number>();
  for (const g of p.gems) counts.set(look(g), (counts.get(look(g)) ?? 0) + 1);
  const realLook = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const sample = { ...(JSON.parse(realLook) as GemParams), rot: 0 };
  const wrap = el(`<div class="gem-wrap"><div class="gem-sample"><div class="gem-sample-label">本物の見本</div>${gemSvg(sample, 150)}<p class="small muted">これと<strong>どこか違う</strong>ものを探せ</p></div></div>`);
  const tray = el(`<div class="gem-tray" style="grid-template-columns: repeat(${Math.ceil(Math.sqrt(p.gems.length))}, auto)"></div>`);
  wrap.append(tray);
  let last: HTMLElement | null = null;
  let done = false;
  p.gems.forEach((g, i) => {
    const b = el(`<button class="gem-btn">${gemSvg(g, p.gems.length > 12 ? 72 : 80)}</button>`);
    b.addEventListener("click", () => {
      if (done || b.classList.contains("ruled-out")) return;
      last = b;
      send(i);
    });
    tray.append(b);
  });
  root.append(wrap);
  const st = status(root, "偽物だと思う宝石をクリック。まちがえると5秒加算されます。");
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

// ---------------- 破れた肖像画 ----------------

export function jigsaw(root: HTMLElement, p: JigsawPuzzle, send: (a: string) => void): MinigameView {
  const rotating = p.pieces.some((x) => x.rot !== 0);
  root.append(
    el(`<div class="mg-intro">怪盗に破られた肖像画を元に戻せ。破片を選んでから、額の中の場所をクリック。${rotating ? "破片は<strong>右クリック(または「回す」)で回せます</strong>。" : ""}</div>`),
  );
  const n = p.cols * p.rows;
  const PX = 300;
  const cw = PX / p.cols;
  const ch = PX / p.rows;
  const inner = portraitSvgInner(p.portrait);
  const turns = p.pieces.map(() => 0);
  const slots: (number | null)[] = new Array(n).fill(null);
  let selected: number | null = null;
  let done = false;
  const size = p.cols === 2 ? 150 : 112;
  const pieceEl = (i: number) => {
    const src = p.pieces[i].src;
    const x = (src % p.cols) * cw;
    const y = Math.floor(src / p.cols) * ch;
    const deg = (p.pieces[i].rot + turns[i]) * 90;
    return `<div class="piece" style="transform: rotate(${deg}deg)"><svg viewBox="${x} ${y} ${cw} ${ch}" width="${size}" height="${size}">${inner}</svg></div>`;
  };
  const board = el(`<div class="jig-board" style="grid-template-columns: repeat(${p.cols}, ${size}px)"></div>`);
  const tray = el(`<div class="jig-tray"></div>`);
  const rotateBtn = el(`<button>選んだ破片を回す</button>`) as HTMLButtonElement;
  const submit = el(`<button class="primary">修復完了</button>`) as HTMLButtonElement;
  const turn = (i: number) => {
    turns[i]++;
    sfx("click");
    render();
  };
  const render = () => {
    board.innerHTML = "";
    slots.forEach((pc, k) => {
      const b = el(`<button class="jig-slot ${pc !== null && pc === selected ? "lifted" : ""}">${pc === null ? "" : pieceEl(pc)}</button>`);
      b.style.width = b.style.height = `${size}px`;
      b.addEventListener("click", () => {
        if (done) return;
        if (selected !== null) {
          // 選んだ破片をここへ(元の場所とは入れ替え)
          const from = slots.indexOf(selected);
          if (from >= 0) slots[from] = slots[k];
          slots[k] = selected;
          selected = null;
        } else if (pc !== null) selected = pc;
        sfx("click");
        render();
      });
      b.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (!done && pc !== null) turn(pc);
      });
      board.append(b);
    });
    tray.innerHTML = "";
    p.pieces.forEach((_, i) => {
      if (slots.includes(i)) return;
      const b = el(`<button class="jig-piece ${selected === i ? "lifted" : ""}" data-i="${i}">${pieceEl(i)}</button>`);
      b.addEventListener("click", () => {
        if (done) return;
        selected = selected === i ? null : i;
        sfx("click");
        render();
      });
      b.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (!done) turn(i);
      });
      tray.append(b);
    });
    if (tray.childElementCount === 0) tray.append(el(`<span class="muted small">全部の破片を置きました。入れ替えるときは額の中の破片をクリック。</span>`));
    rotateBtn.disabled = done || selected === null;
    submit.disabled = done || slots.some((x) => x === null);
  };
  rotateBtn.addEventListener("click", () => selected !== null && turn(selected));
  submit.addEventListener("click", () => send(slots.map((pc) => `${pc}.${turns[pc!] % 4}`).join(",")));
  const frame = el(`<div class="jig-frame"></div>`);
  frame.append(board);
  const side = el(`<div class="jig-side"></div>`);
  const actions = el(`<div class="jig-actions"></div>`);
  if (rotating) actions.append(rotateBtn);
  actions.append(submit);
  side.append(tray, actions);
  const wrap = el(`<div class="jig-wrap"></div>`);
  wrap.append(frame, side);
  root.append(wrap);
  const st = status(root, "まちがえると5秒加算されます。");
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        frame.classList.add("solved");
        st.solved(penalty);
      } else st.wrong(penalty);
      render();
    },
  };
}
