// 防犯カメラの記憶: 大広間の見取り図(目印はいつも同じ場所)に人物が立つ映像を覚え、
// 消えたあとの質問に、顔・品の絵や見取り図のクリックで答える。映像は何度でも見直せる。
import { pausableTimer } from "./pause";
import {
  CAMERA_SPOT_LABEL,
  CAMERA_SPOTS,
  type CameraPuzzle,
  type CameraQuestion,
  type CameraSpot,
  type Guest,
  SHADOW_ITEM_LABEL,
} from "../../shared/src/protocol";
import { imageUrl } from "./assets";
import { el, esc } from "./dom";
import { guestFace, guestSvg } from "./guests";
import type { MinigameView } from "./minigames";

/** 見取り図の上での目印の位置と、人物が立つ位置(%) */
const SPOT_POS: Record<
  CameraSpot,
  { mark: [number, number]; stand: [number, number] }
> = {
  clock: { mark: [11, 15], stand: [26, 31] },
  stairs: { mark: [50, 11], stand: [50, 31] },
  fireplace: { mark: [89, 15], stand: [74, 31] },
  window: { mark: [11, 86], stand: [26, 62] },
  piano: { mark: [50, 88], stand: [50, 62] },
  door: { mark: [89, 86], stand: [74, 62] },
};

/** ChatGPT で描いた見取り図(camera-map、3:2)の上での位置。目印の札は描かれた家具に重ねる */
const ART_POS: Record<CameraSpot, { mark: [number, number]; stand: [number, number] }> = {
  clock: { mark: [11, 24], stand: [25, 34] },
  stairs: { mark: [50, 17], stand: [50, 34] },
  fireplace: { mark: [89, 26], stand: [75, 34] },
  window: { mark: [9, 80], stand: [25, 64] },
  piano: { mark: [65, 88], stand: [50, 62] },
  door: { mark: [91, 86], stand: [75, 64] },
};

/** 絵がないときの目印(見取り図の画像があれば使わない) */
const SPOT_ICON: Record<CameraSpot, string> = {
  clock: "🕰️",
  stairs: "🪜",
  fireplace: "🔥",
  window: "🪟",
  piano: "🎹",
  door: "🚪",
};

function objImg(i: number, size: number): string {
  const url = imageUrl(`obj-${i}`);
  return url
    ? `<img class="obj-img" src="${url}" alt="${SHADOW_ITEM_LABEL[i]}" style="width:${size}px;height:${size}px" draggable="false"/>`
    : `<span class="obj-img obj-none" style="width:${size}px;height:${size}px">${SHADOW_ITEM_LABEL[i]}</span>`;
}

function guestName(guests: Guest[], id: number): string {
  return guests.find((g) => g.id === id)?.name ?? "?";
}

/** 質問の文(顔・品の絵つき) */
function questionHtml(q: CameraQuestion, guests: Guest[]): string {
  const who = (id: number) => {
    const g = guests.find((x) => x.id === id);
    return `<span class="who">${g ? guestFace(g, 34) : ""}<b>${esc(guestName(guests, id))}</b></span>`;
  };
  const item = (i: number) =>
    `<span class="cam-q-item">${objImg(i, 40)}<b>${SHADOW_ITEM_LABEL[i]}</b></span>`;
  if (q.ask === "who")
    return `光っている<b class="cam-q-spot">${CAMERA_SPOT_LABEL[q.spot]}</b>のそばにいたのは誰?`;
  if (q.ask === "item") return `${who(q.guestId)}が持っていた品は?`;
  if (q.guestId !== undefined)
    return `${who(q.guestId)}はどこにいた? <span class="muted small">見取り図をクリック</span>`;
  return `${item(q.item!)}を持っていた人はどこにいた? <span class="muted small">見取り図をクリック</span>`;
}

export function camera(
  root: HTMLElement,
  p: CameraPuzzle,
  guests: Guest[],
  send: (a: string) => void,
): MinigameView {
  const sec = p.viewMs / 1000;
  root.append(
    el(
      `<div class="mg-intro">大広間の防犯カメラが<strong>${sec}秒</strong>だけ映ります。<strong>どの目印のそばに、誰が、何を持って</strong>いたかを覚えてください。忘れたら何度でも見直せます。</div>`,
    ),
  );
  const mapUrl = imageUrl("camera-map");
  const POS = mapUrl ? ART_POS : SPOT_POS;
  const wrap = el(`<div class="cam-wrap">
    <div class="cam-map${mapUrl ? " cam-map-art" : " cam-map-plain"}"${mapUrl ? ` style="background-image:url('${mapUrl}')"` : ""}>
      ${CAMERA_SPOTS.map((s) => {
        const [x, y] = POS[s].mark;
        return `<button type="button" class="cam-mark" data-spot="${s}" style="left:${x}%;top:${y}%" disabled>${
          mapUrl ? "" : `<span class="cam-mark-icon">${SPOT_ICON[s]}</span>`
        }<span class="cam-mark-label">${CAMERA_SPOT_LABEL[s]}</span></button>`;
      }).join("")}
      <div class="cam-people"></div>
      <div class="cam-rec">REC ● 22:14 大広間 <span class="cam-count"></span></div>
    </div>
    <div class="cam-side">
      <div class="cam-watch muted">映像を見ています…<br/>目印・顔・持ち物をひと組で覚えましょう。</div>
      <div class="cam-ask" hidden></div>
      <button type="button" class="cam-replay" hidden>▶ 映像をもう一度見る</button>
    </div>
  </div>`);
  root.append(wrap);
  const map = wrap.querySelector<HTMLElement>(".cam-map")!;
  const people = wrap.querySelector<HTMLElement>(".cam-people")!;
  const count = wrap.querySelector<HTMLElement>(".cam-count")!;
  const watch = wrap.querySelector<HTMLElement>(".cam-watch")!;
  const ask = wrap.querySelector<HTMLElement>(".cam-ask")!;
  const replay = wrap.querySelector<HTMLButtonElement>(".cam-replay")!;
  const marks = [...wrap.querySelectorAll<HTMLButtonElement>(".cam-mark")];

  const line = el(
    `<p class="mg-status">映像が消えたら質問に答えてください。まちがえると5秒加算されます。</p>`,
  );
  root.append(line);

  let done = false;
  let playing = false;
  let qi = 0;
  let picks: number[] = [];
  let tick: ReturnType<typeof setInterval> | undefined;

  // 目印から人物へ点線を引いて、どの目印のそばかを分かりやすくする
  const links = `<svg class="cam-links" viewBox="0 0 100 100" preserveAspectRatio="none">${p.scene
    .map((r) => {
      const { mark, stand } = POS[r.spot];
      return `<line x1="${mark[0]}" y1="${mark[1]}" x2="${stand[0]}" y2="${stand[1]}"/>`;
    })
    .join("")}</svg>`;
  const scene =
    links +
    p.scene
      .map((r) => {
        const g = guests.find((x) => x.id === r.guestId);
        const [x, y] = POS[r.spot].stand;
        return `<figure class="cam-person" data-spot="${r.spot}" data-guest="${r.guestId}" data-item="${r.item}" style="left:${x}%;top:${y}%">
        ${g ? guestSvg(g, 52) : ""}<span class="cam-hold">${objImg(r.item, 38)}</span>
        <figcaption>${esc(g?.name ?? "")}</figcaption></figure>`;
      })
      .join("");

  /** 映像を流す(最初と見直し) */
  const play = () => {
    playing = true;
    map.classList.add("live");
    people.innerHTML = scene;
    marks.forEach((m) => {
      m.disabled = true;
      m.classList.remove("lit", "picked");
    });
    watch.hidden = false;
    ask.hidden = true;
    replay.hidden = true;
    // 遊び方を開いて時間を止めている間(1人モード・練習)は、映像の時間も止める
    let view = { elapsed: () => 0 };
    const show = () => {
      count.textContent = `残り${Math.max(0, Math.ceil((p.viewMs - view.elapsed()) / 1000))}秒`;
    };
    show();
    tick = setInterval(show, 200);
    view = pausableTimer(p.viewMs, stop);
  };

  /** 映像を消して質問へ */
  const stop = () => {
    clearInterval(tick);
    playing = false;
    map.classList.remove("live");
    people.innerHTML = "";
    count.textContent = "停止";
    watch.hidden = true;
    replay.hidden = done;
    qi = 0;
    picks = [];
    showQuestion();
  };

  const choose = (n: number) => {
    if (done || playing) return;
    picks[qi] = n;
    if (qi + 1 < p.questions.length) {
      qi++;
      showQuestion();
    } else {
      ask
        .querySelectorAll<HTMLButtonElement>("button")
        .forEach((b) => (b.disabled = true));
      marks.forEach((m) => (m.disabled = true));
      send(picks.join("-"));
    }
  };

  const showQuestion = () => {
    if (done) return;
    const q = p.questions[qi];
    ask.hidden = false;
    let choices = "";
    if (q.ask === "who") {
      choices = `<div class="cam-choices">${q.options
        .map((id, i) => {
          const g = guests.find((x) => x.id === id);
          return `<button type="button" class="cam-choice cam-choice-guest" data-i="${i}">${g ? guestFace(g, 44) : ""}<span>${esc(guestName(guests, id))}</span></button>`;
        })
        .join("")}</div>`;
    } else if (q.ask === "item") {
      choices = `<div class="cam-choices">${q.options
        .map(
          (it, i) =>
            `<button type="button" class="cam-choice cam-choice-item" data-i="${i}">${objImg(it, 52)}<span>${SHADOW_ITEM_LABEL[it]}</span></button>`,
        )
        .join("")}</div>`;
    }
    ask.innerHTML = `<div class="cam-qno">質問 ${qi + 1} / ${p.questions.length}${
      qi > 0
        ? ` <button type="button" class="cam-back">← 前の質問</button>`
        : ""
    }</div><div class="cam-qtext">${questionHtml(q, guests)}</div>${choices}`;
    ask
      .querySelectorAll<HTMLButtonElement>(".cam-choice")
      .forEach((b) =>
        b.addEventListener("click", () => choose(Number(b.dataset.i))),
      );
    ask.querySelector(".cam-back")?.addEventListener("click", () => {
      qi--;
      showQuestion();
    });
    // 見取り図: who は聞いている目印を光らせる、where はクリックで答える
    marks.forEach((m) => {
      m.classList.toggle("lit", q.ask === "who" && m.dataset.spot === q.spot);
      m.classList.remove("picked");
      m.disabled = q.ask !== "where";
    });
    map.classList.toggle("pickable", q.ask === "where");
  };

  marks.forEach((m) =>
    m.addEventListener("click", () => {
      const q = p.questions[qi];
      if (q.ask !== "where") return;
      m.classList.add("picked");
      choose((q.options as string[]).indexOf(m.dataset.spot!));
    }),
  );
  replay.addEventListener("click", () => {
    if (!playing && !done) play();
  });

  play();

  return {
    onResult(correct, penalty, feedback) {
      if (correct) {
        done = true;
        replay.hidden = true;
        map.classList.remove("pickable");
        marks.forEach((m) => (m.disabled = true));
        ask.innerHTML = `<div class="cam-qtext">すべて正解!</div>`;
        line.className = "mg-status solved";
        line.textContent = `正解! ${penalty ? `(ペナルティ +${penalty / 1000}秒) ` : ""}ほかの探偵を待っています…`;
      } else {
        line.className = "mg-status wrong";
        const hit = feedback
          ? `${p.questions.length}問中${feedback.hit}問は正解。`
          : "";
        line.textContent = `ちがいます! ${hit}ペナルティ合計 +${penalty / 1000}秒。もう一度見て答え直せます。`;
        qi = 0;
        picks = [];
        showQuestion();
      }
    },
  };
}
