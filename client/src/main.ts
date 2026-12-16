import { ACHIEVEMENTS, type AchievementDef, achievementName } from "../../shared/src/achievements";
import { judgeFinale, myTitle, noteKind, setMyTitle, stats, unlocked } from "./achievements";
import { AVATAR_COUNT, AVATAR_LABEL, PROTOCOL_VERSION, RELEASES_URL } from "../../shared/src/protocol";
import { avatarHtml, myAvatar, setMyAvatar } from "./avatars";
import "./style.css";
import { fitToWindow, growToFit } from "./fit";
import {
  CLUE_LABEL,
  GLOVES_LABEL,
  HEIGHT_LABEL,
  MASK_LABEL,
  MINIGAME_LABEL,
  PERFUME_LABEL,
  type Clue,
  type ClueKind,
  type EarlyAccused,
  INSIDER_MIN_PLAYERS,
  INSIDER_PER_MISS,
  INSIDER_VOTE_POINTS,
  EARLY_BONUS,
  type FinaleResult,
  type Guest,
  type Difficulty,
  type Level,
  type MinigameKind,
  DIFFICULTY_LABEL,
  type Phase,
  type PlayerInfo,
  type Puzzle,
  type RoundRanking,
  type QuestionCard,
  type ServerMsg,
  type Treasure,
} from "../../shared/src/protocol";
import { MASK_COLOR, guestFace, guestSvg, titleArtSvg, treasureSvg, withFaces } from "./art";
import { type Room, roomBg } from "./rooms";
import { imageUrl, loadAssets } from "./assets";
import { howToCard, needsHowTo } from "./howto";
import { pageEl, pager } from "./pager";
import { decorateTraits, traitChips } from "./traits";
import { type Track, followScene, playTrack } from "./music";
import { initSettings, openSettings } from "./settings";
import { sfx, unlockAudio } from "./sfx";
import { el, esc } from "./dom";
import { randomDetectiveName } from "./names";
import { type MinigameView, mountMinigame } from "./minigames";
import { CASE_FILES, type CaseFileDef } from "../../shared/src/cases";
import { LocalConnection } from "./local";
import { generateCase } from "../../server/src/game/case";
import { checkAnswer, generatePuzzle } from "../../server/src/game/minigames";
import { checkForUpdate } from "./updater";
import { isPaused, pauseClock, resumeClock } from "./pause";
import { APP_BUILD, Connection, createRoom, forgetLastRoom, getServerUrl, lastRoom, prepareRejoin, setServerUrl } from "./net";

// ---------------- 状態 ----------------

interface State {
  conn: Connection | LocalConnection | null;
  view: "title" | "cases" | "practice" | "achievements" | "guide"; // 部屋に入る前の画面
  solo: CaseFileDef | null; // 1人モードで遊んでいる事件ファイル
  status: "connecting" | "open" | "closed" | "lost";
  myId: string | null;
  code: string | null;
  players: PlayerInfo[];
  phase: Phase;
  guests: Guest[];
  treasures: Treasure[];
  accusedIds: string[];
  readyIds: string[];
  difficulty: Difficulty;
  clockOffset: number; // サーバー時刻 - 手元の時刻
  puzzle: { round: number; puzzle: Puzzle } | null;
  roundResult: { round: number; ranking: RoundRanking[]; clue?: Clue; cards?: QuestionCard[]; event?: Clue; scene?: Clue; asked?: number } | null;
  clues: Clue[];
  finale: FinaleResult | null;
  crossed: Set<number>; // メモ帳で消した招待客
  crossedTreasures: Set<number>; // メモ帳で消した品
  autoApplied: Set<string>; // 手帳に自動で反映した手がかり(同じものを二度反映しない)
  nbTab: "suspects" | "clues"; // 手帳で開いている札
  nbSeenClues: number; // 手帳の「手がかり」札で見た数(新しい手がかりの印を出す)
  drop: { round: number; before: number; after: number } | null; // 捜査結果で減った容疑者の数
  earlyAccused: EarlyAccused[];
  tipRound: number; // メモを渡したラウンド
  insiderMode: boolean;
  solvedIds: string[];
  gaveUpIds: string[]; // このラウンドを諦めた探偵
  solvedRounds: Set<number>; // この試合で自分が解いた捜査
  insider: { culpritId: number; treasureId: number } | null; // 自分が内通者のときだけ
  error: string | null;
  needUpdate: boolean; // 版が古くて部屋に入れなかった(最新版の場所を出す)
}

const state: State = {
  conn: null,
  // 初めて起動したときは「はじめての方へ」から
  view: localStorage.getItem("km.guideSeen") ? "title" : "guide",
  solo: null,
  status: "closed",
  myId: null,
  code: null,
  players: [],
  phase: { kind: "lobby" },
  guests: [],
  treasures: [],
  accusedIds: [],
  readyIds: [],
  difficulty: "normal",
  clockOffset: 0,
  puzzle: null,
  roundResult: null,
  clues: [],
  finale: null,
  crossed: new Set(),
  crossedTreasures: new Set(),
  autoApplied: new Set(),
  nbTab: "suspects",
  nbSeenClues: 0,
  drop: null,
  earlyAccused: [],
  tipRound: 0,
  insiderMode: false,
  solvedIds: [],
  gaveUpIds: [],
  solvedRounds: new Set(),
  insider: null,
  error: null,
  needUpdate: false,
};

const app = document.getElementById("app")!;
fitToWindow();
let screenKey = "";

// ---------------- 館の背景 ----------------

const bgLayer = document.createElement("div");
bgLayer.id = "bg";
document.body.prepend(bgLayer);
let currentRoom: Room | null = null;

const MINIGAME_ROOM: Record<MinigameKind, Room> = {
  testimony: "ballroom",
  fingerprint: "study",
  cipher: "library",
  camera: "monitor",
  safe: "vault",
  footprints: "garden",
  wiring: "monitor",
  seating: "dining",
  clock: "clocktower",
  password: "vault",
  spotdiff: "hall",
  missing: "study",
  gems: "vault",
  jigsaw: "library",
  shadow: "ballroom",
  perfume: "study",
  seal: "library",
  dance: "ballroom",
  coins: "vault",
};

function roomFor(): Room {
  if (!(state.conn && state.code)) return "hall";
  const p = state.phase;
  switch (p.kind) {
    case "lobby":
      return "hall";
    case "intro":
    case "finale":
      return "ballroom";
    case "minigame":
      return MINIGAME_ROOM[p.game];
    case "roundResult":
      return currentRoom ?? "study";
    case "accusation":
      return "staircase";
  }
}

function updateBackground() {
  const room = roomFor();
  if (room === currentRoom) return;
  currentRoom = room;
  const layer = document.createElement("div");
  layer.className = "bg-room";
  layer.innerHTML = roomBg(room);
  bgLayer.append(layer);
  // 古い背景は新しい背景が出きってから消す
  const old = [...bgLayer.children].slice(0, -1);
  setTimeout(() => old.forEach((o) => o.remove()), 900);
}
let minigame: MinigameView | null = null;

function me(): PlayerInfo | undefined {
  return state.players.find((p) => p.id === state.myId);
}

function onServer(msg: ServerMsg) {
  switch (msg.t) {
    case "welcome":
      state.myId = msg.playerId;
      state.code = msg.roomCode;
      break;
    case "room":
      if (state.phase.kind !== "intro" && msg.phase.kind === "intro") {
        // 新しいゲームの開始
        state.clues = [];
        state.crossed = new Set();
        state.crossedTreasures = new Set();
        state.autoApplied = new Set();
        state.nbTab = "suspects";
        state.nbSeenClues = 0;
        state.drop = null;
        state.tipRound = 0;
        state.insider = null;
        state.finale = null;
        state.roundResult = null;
        state.solvedRounds = new Set();
      }
      state.players = msg.players;
      announceAsked(state.phase, msg.phase, msg.players);
      if (msg.phase.kind === "minigame") noteKind(msg.phase.game);
      if (msg.phase.kind === "minigame" && msg.phase.lastSpurt && !(state.phase.kind === "minigame" && state.phase.lastSpurt)) lastSpurtNotice(msg.phase.round);
      state.phase = msg.phase;
      state.guests = msg.guests;
      state.treasures = msg.treasures;
      state.accusedIds = msg.accusedIds;
      state.earlyAccused = msg.earlyAccused ?? [];
      state.insiderMode = !!msg.insiderMode;
      const newly = (msg.solvedIds ?? []).filter((id) => !state.solvedIds.includes(id) && id !== state.myId);
      state.solvedIds = msg.solvedIds ?? [];
      state.gaveUpIds = msg.gaveUpIds ?? [];
      if (newly.length > 0 && state.phase.kind === "minigame") sfx("tick");
      state.difficulty = msg.difficulty ?? "normal";
      state.readyIds = msg.readyIds;
      state.clockOffset = msg.serverTime - Date.now();
      break;
    case "puzzle":
      state.puzzle = { round: msg.round, puzzle: msg.puzzle };
      break;
    case "answerResult":
      minigame?.onResult(msg.correct, msg.penaltyMs, msg.feedback);
      if (msg.correct) document.querySelector(".giveup-btn")?.remove();
      if (msg.correct && state.phase.kind === "minigame") state.solvedRounds.add(state.phase.round);
      answerEffect(msg.correct);
      return;
    case "roundResult":
      state.roundResult = { round: msg.round, ranking: msg.ranking, clue: msg.clue, cards: msg.cards, event: msg.event, scene: msg.scene };
      {
        const before = state.guests.length - state.crossed.size;
        addClues([msg.clue, msg.scene, msg.event]);
        // 質問カードを選ぶまでは、減った人数は幕間の出来事のぶんだけ
        state.drop = { round: msg.round, before, after: state.guests.length - state.crossed.size };
      }
      break;
    case "cardAnswer":
      if (state.roundResult?.round === msg.round) {
        state.roundResult.clue = msg.clue;
        const before = state.drop?.round === msg.round ? state.drop.before : state.guests.length - state.crossed.size;
        addClues([msg.clue]);
        state.drop = { round: msg.round, before, after: state.guests.length - state.crossed.size };
        sfx("clue");
      } else addClues([msg.clue]);
      break;
    case "clues":
      state.clues = msg.clues;
      autoApplyClues();
      break;
    case "role":
      state.insider = { culpritId: msg.culpritId, treasureId: msg.treasureId };
      screenKey = ""; // 開幕の画面に役目を出し直す
      break;
    case "tipSent":
      state.tipRound = msg.round;
      document.querySelector(".tip-box")?.replaceWith(el(`<p class="tip-done">メモを渡しました。</p>`));
      return;
    case "chatter":
      showChatter(msg.name, msg.text);
      return;
    case "finale":
      state.finale = msg.result;
      break;
    case "error":
      // 参加できなかった(部屋がない・始まっている など)。タイトルに戻して理由を出す
      state.error = msg.message;
      state.needUpdate = msg.update === "app";
      leaveRoom("title");
      titleOnline = true; // 「みんなで遊ぶ」の画面に戻して、コードを入れ直せるように
      screenKey = "";
      render();
      return;
  }
  render();
}

// ---------------- 描画 ----------------

function render() {
  const inRoom = state.conn && state.code;
  const key = !inRoom
    ? state.view
    : state.phase.kind === "minigame"
      ? `minigame-${state.phase.round}-${state.puzzle?.round ?? 0}-${state.phase.briefing ? "brief" : "play"}`
      : state.phase.kind === "roundResult"
        ? `result-${state.phase.round}-${state.roundResult?.round ?? 0}-${state.roundResult?.clue ? 1 : 0}`
        : state.phase.kind === "finale"
          ? `finale-${state.finale ? 1 : 0}`
          : state.phase.kind;

  updateBackground();
  if (audioUnlocked) playTrack(trackFor());
  if (key !== screenKey) {
    screenKey = key;
    document.querySelectorAll(".early-overlay, .howto-overlay").forEach((x) => x.remove());
    resumeClock();
    minigame = null;
    app.innerHTML = "";
    if (!inRoom) {
      const scr = state.view === "cases" ? casesScreen() : state.view === "practice" ? practiceScreen() : state.view === "achievements" ? achievementsScreen() : state.view === "guide" ? guideScreen() : titleScreen();
      scr.classList.add("screen-in");
      app.append(scr);
      placeSoundControls();
      return;
    }
    app.append(
      el(`<header class="topbar"></header>`),
      el(`<div class="layout"><main class="stage"></main><aside class="notebook"></aside></div>`),
    );
    const stage = app.querySelector<HTMLElement>(".stage")!;
    try {
      mountStage(stage);
      stage.firstElementChild?.classList.add("screen-in");
      tutorialGuide(stage);
      phaseBanner();
    } catch (e) {
      // 画面の組み立てに失敗しても、上の帯と手帳は出し、原因を画面に残す
      showError(e);
    }
  } else if (!inRoom) {
    return;
  } else {
    updateStage();
  }
  renderTopbar();
  renderNotebook();
}

// ---------------- エラー表示 ----------------

/** 思わぬエラーを画面の下に出す(配布版では開発ツールが開けないため) */
function showError(e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  console.error(err);
  let box = document.querySelector<HTMLElement>(".error-toast");
  if (!box) {
    box = el(`<div class="error-toast"></div>`);
    document.body.append(box);
  }
  const where = state.phase.kind + ("round" in state.phase ? state.phase.round : "");
  box.textContent = `エラー(${where}): ${err.message} ${(err.stack ?? "").split("\n").slice(1, 3).join(" / ")}`;
  box.hidden = false;
  setTimeout(() => box && (box.hidden = true), 20000);
}
window.addEventListener("error", (ev) => showError(ev.error ?? ev.message));
window.addEventListener("unhandledrejection", (ev) => showError(ev.reason));

// ---------------- 演出 ----------------

/** 最後の1人になったときの知らせ(残り時間が20秒に縮む) */
function lastSpurtNotice(round: number) {
  const solved = state.solvedRounds.has(round);
  const box = el(`<div class="spurt ${solved ? "" : "me"}"><b>ラストスパート!</b><span>${solved ? "残りは1人。20秒で締め切ります" : "あなたが最後のひとりです。残り20秒!"}</span></div>`);
  document.body.append(box);
  sfx("tick");
  setTimeout(() => box.remove(), 3500);
}

let lastBannerKey = "";
/** フェーズが変わったときに大きく見出しを出す */
function phaseBanner() {
  const p = state.phase;
  let en = "";
  let ja = "";
  let sub = "";
  if (p.kind === "intro") [en, ja, sub] = ["THE MASQUERADE", "舞踏会の幕が上がる", state.solo ? `事件ファイル${state.solo.id}「${state.solo.title}」` : "怪盗は招待客の中に"];
  else if (p.kind === "minigame") [en, ja, sub] = [`INVESTIGATION ${p.round}`, `捜査 ${p.round}`, `${MINIGAME_LABEL[p.game]}  ${levelStars(p.level)}`];
  else if (p.kind === "accusation") [en, ja, sub] = ["ACCUSATION", "告発の時間", "仮面の下の素顔を暴け"];
  else return;
  const key = `${p.kind}-${"round" in p ? p.round : ""}`;
  if (key === lastBannerKey) return;
  lastBannerKey = key;
  sfx("phase");
  const b = el(`<div class="phase-banner"><div class="inner"><div class="en">${en}</div><div class="line"></div>
    <div class="ja">${esc(ja)}</div><div class="line"></div><div class="sub">${esc(sub)}</div></div></div>`);
  document.body.append(b);
  setTimeout(() => b.remove(), 1700);
}

/** 難しさの星(★★☆) */
function levelStars(level: Level | undefined): string {
  const n = level ?? 2;
  return "★".repeat(n) + "☆".repeat(3 - n);
}

/** 正解・不正解のはんこと効果音 */
function answerEffect(correct: boolean) {
  const area = app.querySelector<HTMLElement>(".mg-area");
  if (!area) return;
  sfx(correct ? "correct" : "wrong");
  area.classList.remove("flash-ok", "flash-ng", "shake");
  void area.offsetWidth;
  area.classList.add(correct ? "flash-ok" : "flash-ng");
  if (!correct) area.classList.add("shake");
  const stamp = el(`<div class="stamp ${correct ? "ok" : "ng"}">${correct ? "解明!" : "ちがう…"}</div>`);
  area.append(stamp);
  if (!correct) setTimeout(() => stamp.remove(), 1500);
}

/** ミニゲーム開始前の 3・2・1 */
/** ミニゲームの遊び方(始まる前の作戦カードに出す) */
const MINIGAME_BRIEF: Record<MinigameKind, string> = {
  testimony: "執事の記録と食い違う証言をひとつ見つけ出せ",
  fingerprint: "現場の指紋とまったく同じものを選べ",
  cipher: "対応表で暗号を解き、英単語を答えよ",
  camera: "見取り図の誰がどこで何を持っていたか覚えよ",
  safe: "ダイヤルの手応えが一番強い数字を3つ探せ",
  footprints: "怪盗の靴跡をたどり、最後の部屋を当てよ",
  wiring: "タイルを回して、全部のランプに電気を通せ",
  seating: "証言どおりに招待客を席へ並べよ",
  clock: "証言をつないで時刻を割り出し、針を合わせよ",
  password: "ヒントを頼りに、仮面の色の合言葉を見破れ",
  spotdiff: "事件の前と後の絵を見比べ、違う場所を見つけよ",
  missing: "飾り棚を覚え、消えた品を当てよ",
  gems: "宝石の中に混じった偽物をひとつ見抜け",
  jigsaw: "破られた肖像画の破片を、元の場所と向きに戻せ",
  shadow: "壁の影絵から、影を作っている品を見破れ",
  perfume: "見本と同じ色になるよう、香水を調合せよ",
  seal: "左右反対に残る封蝋の跡から、押した指輪を見抜け",
  dance: "光ったタイルの順番を覚えて、同じ足取りで踏め",
  coins: "ばらまかれた硬貨の合計を、偽金貨に惑わされず数えよ",
};

/** 練習: 初めて遊ぶミニゲームなら遊び方カードを出し、「始める」のあとで 3・2・1 */
function startWithHowTo(area: HTMLElement, kind: MinigameKind, done: () => void) {
  if (!needsHowTo(kind)) return countdown(area, done);
  area.classList.add("counting");
  const ov = el(`<div class="howto-overlay howto-brief"></div>`);
  ov.append(
    howToCard(kind, () => {
      ov.remove();
      area.classList.remove("counting");
      if (area.isConnected) countdown(area, done);
    }),
  );
  document.body.append(ov);
}

/** 3・2・1 の長さ(サーバーの COUNTDOWN_MS と同じ) */
const COUNTDOWN_MS = 3000;

/** ミニゲームの見出しカード(MISSION n・名前・やること) */
function briefHtml(): string {
  const p = state.phase;
  return p.kind === "minigame"
    ? `<div class="brief"><div class="brief-en">MISSION ${p.round}</div><div class="brief-title">${MINIGAME_LABEL[p.game]} <span class="level">${levelStars(p.level)}</span></div><p>${MINIGAME_BRIEF[p.game]}</p></div>`
    : "";
}

/** 説明を読み終えた人に出す「ほかの探偵を待っています」 */
function briefWaitText(): string {
  const waiting = state.players.filter((p) => p.connected && !p.cpu && !state.readyIds.includes(p.id)).map((p) => p.name);
  return waiting.length ? `説明を読んでいる探偵を待っています: ${waiting.map(esc).join("、")}` : "まもなく始まります";
}

/**
 * ミニゲームの説明(時間はまだ進まない)。初めてのミニゲームは遊び方カード、見たことがあれば見出しだけ。
 * 読み終えたら「準備OK」を送り、全員そろうとサーバーが開始時刻を決める
 */
function briefingView(area: HTMLElement, kind: MinigameKind) {
  const p = state.phase;
  if (p.kind !== "minigame") return;
  const mine = state.myId ? state.readyIds.includes(state.myId) : false;
  area.classList.add("counting");
  const waitBox = () => {
    const box = el(`<div class="countdown brief-wait">${briefHtml()}<p class="muted brief-wait-text">${state.solo ? "" : briefWaitText()}</p></div>`);
    area.append(box);
  };
  if (!mine && needsHowTo(kind)) {
    // 遊び方は画面いっぱいに大きく出す(手帳の上にも重ねる)
    const ov = el(`<div class="howto-overlay howto-brief"></div>`);
    ov.append(
      howToCard(kind, () => {
        ov.remove();
        state.conn?.send({ t: "ready" });
        if (area.isConnected) waitBox();
      }),
    );
    document.body.append(ov);
    return;
  }
  waitBox();
  if (!mine) state.conn?.send({ t: "ready" });
}

/**
 * 3・2・1。at(手元の時刻)に「捜査開始」になり done を呼ぶ。
 * オンラインはサーバーが決めた開始時刻に合わせるので、全員が同じ時に始まる
 */
function countdown(area: HTMLElement, done: () => void, at = Date.now() + COUNTDOWN_MS) {
  const box = el(`<div class="countdown">${briefHtml()}<div class="count-num"></div></div>`);
  const num = box.querySelector<HTMLElement>(".count-num")!;
  area.classList.add("counting");
  area.append(box);
  const finish = () => {
    box.remove();
    area.classList.remove("counting");
    done();
  };
  const left = at - Date.now();
  if (left <= 0) return finish(); // 入り直したときなど、もう始まっている
  const steps = ["3", "2", "1"];
  steps.forEach((t, i) => {
    const wait = left - (3 - i) * 1000;
    if (wait < -900) return;
    setTimeout(() => {
      if (!box.isConnected) return;
      num.innerHTML = `<span>${t}</span>`;
      sfx("count");
    }, Math.max(0, wait));
  });
  setTimeout(() => {
    if (!box.isConnected) return;
    sfx("go");
    finish();
    // 「捜査開始」は問題の上に一瞬だけ重ねる(時間はもう進んでいるので、操作のじゃまはしない)
    const go = el(`<div class="go-flash"><span>捜査開始</span></div>`);
    area.append(go);
    setTimeout(() => go.remove(), 600);
  }, left);
}

/**
 * ミニゲームの見出し。右に「遊び方」ボタン(いつでも説明を見直せる。1人モードと練習では読む間は時間が止まる)と「諦める」ボタン。
 * 諦めるは押し間違えないよう、2回押して決める
 */
function howToHead(inner: string, kind: MinigameKind, onGiveUp?: () => void, canPause = false): HTMLElement {
  const head = el(`<div class="mg-head">${inner}${onGiveUp ? `<button class="giveup-btn" title="このミニゲームを諦める(時間切れと同じ扱い)">諦める</button>` : ""}<button class="howto-btn" title="遊び方を見る">? 遊び方</button></div>`);
  const gb = head.querySelector<HTMLButtonElement>(".giveup-btn");
  if (gb && onGiveUp) {
    let armed: ReturnType<typeof setTimeout> | null = null;
    gb.addEventListener("click", () => {
      if (!armed) {
        gb.classList.add("armed");
        gb.textContent = "本当に諦める?";
        armed = setTimeout(() => {
          armed = null;
          gb.classList.remove("armed");
          gb.textContent = "諦める";
        }, 3000);
        return;
      }
      clearTimeout(armed);
      gb.remove();
      onGiveUp();
    });
  }
  head.querySelector(".howto-btn")!.addEventListener("click", () => {
    if (document.querySelector(".howto-overlay")) return;
    // 1人モードと練習は、読んでいる間は時間を止める(オンラインはほかの人がいるので止めない)
    // 説明中・3・2・1 の間はまだ時間が進んでいないので止めない(問題が開いてから)
    const pause = canPause && !(state.phase.kind === "minigame" && state.phase.briefing) && !document.querySelector(".mg-area.counting");
    const ov = el(`<div class="howto-overlay"></div>`);
    const close = () => {
      ov.remove();
      if (pause && isPaused()) {
        resumeClock();
        if (state.solo) state.conn?.send({ t: "pause", on: false });
      }
    };
    ov.append(howToCard(kind, close, "閉じる"));
    ov.addEventListener("click", (e) => e.target === ov && close());
    document.body.append(ov);
    if (pause) {
      pauseClock();
      if (state.solo) state.conn?.send({ t: "pause", on: true });
    }
  });
  return head;
}

/** 諦めたあと、ミニゲームの上にかぶせる札(下の操作はできなくする) */
function giveUpCover(area: HTMLElement, text: string) {
  area.classList.add("gave-up");
  area.querySelector(".giveup-cover")?.remove();
  area.append(el(`<div class="giveup-cover"><p>${esc(text)}</p></div>`));
}

/** 右上の歯車ボタン(設定画面を開く)。Esc キーでも開ける */
function soundControls(): HTMLElement {
  const box = el(`<div class="sound-ctl"><button class="settings-btn" title="設定(Esc)" aria-label="設定">⚙</button></div>`);
  box.querySelector(".settings-btn")!.addEventListener("click", () => openSettings());
  return box;
}
const soundBox = soundControls();
document.body.append(soundBox);
/** 音の切り替えは、ゲーム中は上の帯の右端に、タイトルなどでは右上の角に置く */
function placeSoundControls() {
  const bar = app.querySelector<HTMLElement>(".topbar");
  if (bar) bar.append(soundBox);
  else if (soundBox.parentElement !== document.body) document.body.append(soundBox);
  soundBox.classList.toggle("in-bar", !!bar);
}

/** 場面ごとの曲 */
function trackFor(): Track {
  if (!(state.conn && state.code)) return "waltz";
  switch (state.phase.kind) {
    case "minigame":
      return "investigate";
    case "accusation":
      return "tension";
    default:
      return "waltz";
  }
}

// 最初の操作で音を出せるようにして、曲を始める
let audioUnlocked = false;
const unlock = () => {
  if (audioUnlocked) return;
  audioUnlocked = true;
  unlockAudio();
  playTrack(trackFor());
};
document.addEventListener("pointerdown", unlock, { capture: true });
document.addEventListener("keydown", unlock, { capture: true });
followScene(trackFor);
initSettings({ scene: trackFor, inGame: () => !!(state.conn && state.code) });
void checkForUpdate();

function ornateTitle(en: string, ja: string): string {
  return `<div class="ornate-title"><span class="en">${en}</span><span class="ja">${ja}</span></div>`;
}

// ボタンを押したときの音
document.addEventListener("pointerdown", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b && !b.disabled && !b.closest(".sound-ctl")) sfx("click");
});

function renderTopbar() {
  const bar = app.querySelector<HTMLElement>(".topbar");
  if (!bar) return;
  const phaseLabel: Record<Phase["kind"], string> = {
    lobby: "待合室",
    intro: "開幕",
    minigame: "捜査",
    roundResult: "捜査結果",
    accusation: "告発",
    finale: "結末",
  };
  const p = state.phase;
  const roundText = "round" in p ? ` ${p.round}/${p.totalRounds}` : "";
  bar.innerHTML = `
    <div class="room">${
      state.solo ? `事件ファイル${state.solo.id} <strong>${esc(state.solo.title)}</strong>` : `部屋 <strong>${esc(state.code ?? "")}</strong>`
    } <span class="phase">${phaseLabel[p.kind]}${roundText}</span>
      ${
        state.status === "lost"
          ? `<span class="conn-warn">接続が切れました。「退出」してから「続きに戻る」で入り直せます</span>`
          : state.status !== "open"
            ? `<span class="conn-warn">再接続中…</span>`
            : ""
      }</div>
    <div class="timer" data-ends="${"endsAt" in p ? p.endsAt : ""}" data-paused="${p.kind === "minigame" && p.pausedLeft !== undefined ? p.pausedLeft : ""}" data-total="${phaseTotal(p)}"></div>
    <ul class="players">${state.players
      .map(
        (pl) =>
          `<li class="${pl.id === state.myId ? "me" : ""} ${pl.connected ? "" : "off"} ${state.solvedIds.includes(pl.id) ? "solved" : ""}" title="${pl.cpu ? "CPU" : achievementName(pl.title) ? `《${achievementName(pl.title)}》` : ""}">${avatarHtml(pl.avatar, 24)}${pl.isHost && !state.solo ? "👑" : ""}${esc(pl.name)}${pl.cpu ? `<small class="cpu">CPU</small>` : ""}${state.solvedIds.includes(pl.id) ? `<small class="ok">解明</small>` : ""}${state.gaveUpIds.includes(pl.id) ? `<small class="gaveup">諦め</small>` : ""}${state.earlyAccused.some((e) => e.playerId === pl.id) ? `<small class="early" title="早期告発ずみ">告発済</small>` : ""} <b>${pl.score}</b></li>`,
      )
      .join("")}</ul>`;
  bar.append(leaveButton());
  placeSoundControls();
  tickTimer();
}

function phaseTotal(p: Phase): number {
  return p.kind === "minigame" ? 90 : p.kind === "accusation" ? 90 : p.kind === "lobby" || p.kind === "finale" ? 0 : 30;
}

function tickTimer() {
  const t = app.querySelector<HTMLElement>(".timer");
  if (!t) return;
  const ends = Number(t.dataset.ends);
  if (!ends) {
    t.textContent = "";
    return;
  }
  // 一時停止中(1人モードで遊び方を読んでいる)は止めた時点の残りを出す
  const paused = t.dataset.paused ? Number(t.dataset.paused) : null;
  const left = Math.max(0, Math.ceil((paused ?? ends - (Date.now() + state.clockOffset)) / 1000));
  const total = Number(t.dataset.total) || 90;
  const frac = Math.min(1, left / total);
  const ang = frac * 2 * Math.PI;
  const x = 17 + 13 * Math.sin(ang);
  const y = 17 - 13 * Math.cos(ang);
  t.innerHTML = `<svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#140d1c" stroke="#d9b45a" stroke-width="2"/>
    <path d="M17 17 L17 4 A13 13 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z" fill="${left <= 10 ? "#d6304a" : "#d9b45a"}" opacity="0.75"/>
    <circle cx="17" cy="17" r="2" fill="#f6dc8c"/><rect x="15" y="-1" width="4" height="4" fill="#d9b45a"/></svg><span>${left}</span>`;
  if (left <= 5 && left > 0 && t.dataset.lastTick !== String(left)) {
    t.dataset.lastTick = String(left);
    sfx("tick");
  }
  t.classList.toggle("urgent", left <= 10);
  t.classList.toggle("paused", paused !== null);
  // 残り10秒は画面のふちが赤く脈打つ(まだ解いていないときだけ)
  const solving = state.phase.kind === "minigame" && !app.querySelector(".stamp.ok");
  document.body.classList.toggle("danger", solving && left <= 10 && left > 0);
}
setInterval(tickTimer, 250);

function renderNotebook() {
  const nb = app.querySelector<HTMLElement>(".notebook");
  if (!nb) return;
  if (state.guests.length === 0) {
    nb.innerHTML = `<h3>探偵手帳</h3><p class="muted small">ゲームが始まると、招待客と手がかりがここに並びます。</p>`;
    return;
  }
  // 「容疑者と品」と「手がかり」の2つの札に分けて、1画面に収める
  const unseen = state.clues.length - state.nbSeenClues;
  nb.innerHTML = `<div class="nb-head"><h3>探偵手帳</h3><button class="nb-help" title="手帳の使い方">?</button></div>
    <p class="nb-help-text small" hidden>必ず正しい手がかりは自動で候補から消えます。うわさ話とメモは、信じるなら「消す」を押してください。招待客や品をクリックしても消したり戻したりできます。</p>
    ${state.insider ? `<p class="insider-note">内通者: 怪盗は${esc(state.guests.find((g) => g.id === state.insider!.culpritId)?.name ?? "")}</p>` : ""}
    <div class="nb-tabs"><button class="nb-tab ${state.nbTab === "suspects" ? "on" : ""}" data-tab="suspects">容疑者と品</button><button class="nb-tab ${state.nbTab === "clues" ? "on" : ""}" data-tab="clues">手がかり <b>${state.clues.length}</b>${unseen > 0 && state.nbTab !== "clues" ? `<i class="nb-new">新${unseen}</i>` : ""}</button></div>
    <div class="nb-page nb-suspects" ${state.nbTab === "suspects" ? "" : "hidden"}>
      <div class="nb-count"></div>
      <div class="nb-guests"></div>
      <ul class="nb-treasures"></ul>
    </div>
    <div class="nb-page" ${state.nbTab === "clues" ? "" : "hidden"}><ol class="nb-clues"></ol></div>`;
  if (state.nbTab === "clues") state.nbSeenClues = state.clues.length;
  nb.querySelector(".nb-help")!.addEventListener("click", () => {
    const t = nb.querySelector<HTMLElement>(".nb-help-text")!;
    t.hidden = !t.hidden;
  });
  nb.querySelectorAll<HTMLButtonElement>(".nb-tab").forEach((b) =>
    b.addEventListener("click", () => {
      state.nbTab = b.dataset.tab as "suspects" | "clues";
      renderNotebook();
    }),
  );
  const list = nb.querySelector(".nb-clues")!;
  if (state.clues.length === 0) list.append(el(`<li class="muted">まだありません</li>`));
  for (const c of state.clues) {
    const li = el(`<li class="clue-${c.kind}"><span class="tag">${CLUE_LABEL[c.kind]}</span>${decorateTraits(withFaces(c.text, state.guests, 18))}</li>`);
    const gs = c.clears ?? [];
    const ts = c.clearsTreasure ?? [];
    if (gs.length + ts.length > 0) {
      const done = gs.every((id) => state.crossed.has(id)) && ts.every((id) => state.crossedTreasures.has(id));
      const btn = el(`<button class="apply ${done ? "done" : ""}">${done ? "手帳に反映ずみ" : c.kind === "rumor" ? "うわさを信じて消す" : c.kind === "tip" ? "メモを信じて消す" : "この手がかりで消す"}</button>`);
      btn.addEventListener("click", () => {
        gs.forEach((id) => state.crossed.add(id));
        ts.forEach((id) => state.crossedTreasures.add(id));
        renderNotebook();
      });
      li.append(btn);
      // 指を乗せると、消える相手が光る
      const mark = (on: boolean) => {
        gs.forEach((id) => nb.querySelector(`.nb-guest[data-id="${id}"]`)?.classList.toggle("hint", on));
        ts.forEach((id) => nb.querySelector(`.nb-treasure[data-id="${id}"]`)?.classList.toggle("hint", on));
      };
      li.addEventListener("mouseenter", () => mark(true));
      li.addEventListener("mouseleave", () => mark(false));
    }
    list.append(li);
  }
  const tl = nb.querySelector(".nb-treasures")!;
  for (const t of state.treasures) {
    const b = el(`<li><button class="nb-treasure ${state.crossedTreasures.has(t.id) ? "crossed" : ""}" data-id="${t.id}">${treasureSvg(t.id, 22)}<span>${esc(t.name)}</span></button></li>`);
    b.querySelector("button")!.addEventListener("click", (e) => {
      if (state.crossedTreasures.has(t.id)) state.crossedTreasures.delete(t.id);
      else state.crossedTreasures.add(t.id);
      (e.currentTarget as HTMLElement).classList.toggle("crossed");
      updateNbCount();
    });
    tl.append(b);
  }
  const grid = nb.querySelector(".nb-guests")!;
  for (const g of state.guests) {
    const b = el(`<button class="nb-guest ${state.crossed.has(g.id) ? "crossed" : ""}" data-id="${g.id}" title="${esc(traitText(g))}">
      ${guestSvg(g, 34)}<span><b class="nb-name">${esc(g.name)}</b>${shortTraits(g)}${maskHistoryHtml(g)}</span></button>`);
    b.addEventListener("click", () => {
      if (state.crossed.has(g.id)) state.crossed.delete(g.id);
      else state.crossed.add(g.id);
      b.classList.toggle("crossed");
      updateNbCount();
    });
    grid.append(b);
  }
  updateNbCount();
}

/** 必ず正しい手がかり(うわさ・メモ以外)は、受け取った時点で手帳から消す */
const SURE_KINDS: ClueKind[] = ["decisive", "witness", "event", "notice", "scene"];
/** 手がかりを手帳に足して、確かなものは自動で消す(同じものは2回足さない) */
function addClues(cs: (Clue | undefined)[]) {
  for (const c of cs) if (c && !state.clues.some((x) => x.round === c.round && x.kind === c.kind)) state.clues.push(c);
  // 手帳の並びを捜査の順にする(質問カードの答えは幕間の出来事より後に届く)
  state.clues.sort((a, b) => a.round - b.round);
  autoApplyClues();
}

function autoApplyClues() {
  for (const c of state.clues) {
    if (!SURE_KINDS.includes(c.kind)) continue;
    const key = `${c.kind}-${c.round}`;
    if (state.autoApplied.has(key)) continue;
    state.autoApplied.add(key);
    c.clears?.forEach((id) => state.crossed.add(id));
    c.clearsTreasure?.forEach((id) => state.crossedTreasures.add(id));
  }
}

/** 変装ルール: 捜査ごとの仮面の色を小さな丸で並べる */
function maskHistoryHtml(g: Guest): string {
  if (!g.maskHistory || g.maskHistory.length < 2) return "";
  return `<span class="mask-hist" title="捜査ごとの仮面の色">${g.maskHistory
    .map((m, i) => `<i class="mh mh-${m}" title="捜査${i + 1}: ${MASK_LABEL[m]}"></i>`)
    .join("")}</span>`;
}

/** 手帳の「残り候補」(自分で消した数から数える) */
function updateNbCount() {
  const box = app.querySelector<HTMLElement>(".nb-count");
  if (!box) return;
  const g = state.guests.length - state.crossed.size;
  const t = state.treasures.length - state.crossedTreasures.size;
  box.innerHTML = `<span class="${g === 1 ? "one" : ""}">容疑者 残り<b>${g}</b>人</span><span class="${t === 1 ? "one" : ""}">品 残り<b>${t}</b>つ</span>`;
}

/** 特徴を小さな札で並べる(仮面の色・背・手袋・香水) */
function shortTraits(g: Guest): string {
  const icons = traitChips(g);
  if (icons) return icons;
  const scent = { rose: ["バラ", "rose"], jasmine: ["ジャ", "jasmine"], none: ["－", "none"] }[g.perfume];
  return `<span class="traits" title="${esc(traitText(g))}"><i class="t-mask" style="--c:${MASK_COLOR[g.mask]}">${MASK_LABEL[g.mask]}</i><i class="t-h">${g.height === "tall" ? "高" : "低"}</i><i class="t-glove ${g.gloves}">手</i><i class="t-scent ${scent[1]}">${scent[0]}</i></span>`;
}

function traitText(g: Guest): string {
  return `仮面:${MASK_LABEL[g.mask]} / ${HEIGHT_LABEL[g.height]} / ${GLOVES_LABEL[g.gloves]} / ${PERFUME_LABEL[g.perfume]}`;
}

/** 称号の小さな札 */
function titleBadge(id: string | undefined): string {
  const n = achievementName(id);
  return n ? `<small class="title-badge">《${esc(n)}》</small>` : "";
}

/** 実績の一覧と称号選び */
function achievementsScreen(): HTMLElement {
  const have = unlocked();
  const cur = myTitle();
  const st = stats();
  const root = el(`<div class="ach-screen">
    <div class="cases-head"><button class="back">← タイトルへ</button>${ornateTitle("ACHIEVEMENTS", "実績と称号")}</div>
    <p class="muted">取った実績は称号として名前の前に付けられます。部屋のみんなにも見えます。 遊んだ回数 ${st.games}回</p>
    <div class="ach-grid">
      <button class="ach-card none ${cur ? "" : "selected"}" data-id=""><b>称号なし</b><small>名前だけを表示します</small></button>
      ${ACHIEVEMENTS.map((a) => {
        const got = !!have[a.id];
        return `<button class="ach-card ${got ? "got" : "locked"} ${cur === a.id ? "selected" : ""}" data-id="${a.id}" ${got ? "" : "disabled"}>
          <b>${got || !a.secret ? `《${esc(a.name)}》` : "《？？？》"}</b><small>${got || !a.secret ? esc(a.desc) : "取るまで秘密"}</small>${got ? `<span class="ach-date">${new Date(have[a.id]).toLocaleDateString("ja-JP")}</span>` : ""}</button>`;
      }).join("")}
    </div>
  </div>`);
  root.querySelector(".back")!.addEventListener("click", () => {
    state.view = "title";
    render();
  });
  root.querySelectorAll<HTMLButtonElement>(".ach-card:not([disabled])").forEach((b) =>
    b.addEventListener("click", () => {
      setMyTitle(b.dataset.id || null);
      root.querySelectorAll(".ach-card").forEach((x) => x.classList.toggle("selected", x === b));
    }),
  );
  return root;
}

/** プレイヤーの顔(部屋の情報から引く) */
function faceOf(playerId: string, size: number, extra = ""): string {
  const p = state.players.find((x) => x.id === playerId);
  return p ? avatarHtml(p.avatar, size, extra) : "";
}

// ---------------- 各画面 ----------------

/** タイトルで「みんなで遊ぶ」側を開いていたか(部屋に入れなかったとき、同じ画面に戻すため) */
let titleOnline = false;

function titleScreen(): HTMLElement {
  const savedName = localStorage.getItem("km.name") || randomDetectiveName();
  const root = el(`<div class="title-screen">
    <div class="title-hero">
      <div class="title-art">${titleArtSvg()}</div>
      <h1><span class="en">Le Bal Masqué</span><span class="ja">怪盗と探偵の<br/>仮面舞踏会</span></h1>
      <p class="subtitle">今宵、舞踏会に怪盗がまぎれ込む。<br/>招待客8人の中から正体を暴け。</p>
    </div>
    <div class="title-side">
    ${state.error ? `<p class="error">${esc(state.error)}</p>` : ""}
    ${state.error && state.needUpdate ? `<div class="update-row"><input class="update-url" readonly value="${esc(RELEASES_URL)}"/><button class="copy-update" type="button">URLをコピー</button></div>` : ""}
    <div class="panel">
    <div class="avatar-pick-label">探偵の顔</div>
    <div class="avatar-pick">${Array.from({ length: AVATAR_COUNT }, (_, i) => `<button type="button" class="av-btn ${i === myAvatar() ? "selected" : ""}" data-av="${i}" title="${AVATAR_LABEL[i]}">${avatarHtml(i, 46)}</button>`).join("")}</div>
    <label>探偵の名前 <span class="name-row"><input class="name" maxlength="16" value="${esc(savedName)}" placeholder="名前を入力"/><button class="dice" type="button" title="ランダムな名前にする">🎲</button></span></label>
    <div class="title-actions title-menu">
      ${lastRoom() ? `<button class="rejoin">続きに戻る(部屋 ${esc(lastRoom()!.code)})</button>` : ""}
      <button class="to-guide">はじめての方へ(1分で分かる遊び方)</button>
      <button class="to-online primary big">みんなで遊ぶ(オンライン)</button>
      <button class="solo">1人で事件に挑む(事件ファイル)</button>
      <button class="practice">ミニゲームの練習</button>
      <button class="to-ach">実績と称号 <small>(${Object.keys(unlocked()).length}/${ACHIEVEMENTS.length})</small></button>
    </div>
    <div class="title-actions title-online" hidden>
      <p class="online-lead small">部屋を作って、表示される4文字のコードを友達に伝えます。友達はコードを入れて「招待に応じる」を押します。</p>
      <button class="create primary big">舞踏会を開く(部屋を作る)</button>
      <div class="join-row"><input class="code" maxlength="4" placeholder="部屋コード"/><button class="join">招待に応じる</button></div>
      <details class="server"><summary>サーバー設定</summary>
        <input class="server-url" value="${esc(getServerUrl())}"/><button class="save-server">保存</button></details>
      <button class="online-back">← もどる</button>
    </div>
    </div>
    <p class="app-build small">版 ${esc(APP_BUILD)}(通信 v${PROTOCOL_VERSION})</p>
    </div>
  </div>`);
  const nameInput = root.querySelector<HTMLInputElement>(".name")!;
  root.querySelector(".copy-update")?.addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(RELEASES_URL);
      b.textContent = "✓ コピー済(ブラウザに貼って開く)";
    } catch {
      root.querySelector<HTMLInputElement>(".update-url")?.select();
      b.textContent = "コピー失敗(選んでCtrl+C)";
    }
  });
  // タイトルは2段: はじめのメニューと、「みんなで遊ぶ」(部屋を作る・入る)
  const menu = root.querySelector<HTMLElement>(".title-menu")!;
  const online = root.querySelector<HTMLElement>(".title-online")!;
  const showOnline = (on: boolean) => {
    titleOnline = on;
    menu.hidden = on;
    online.hidden = !on;
    online.classList.toggle("page-in", on);
    menu.classList.toggle("page-in", !on);
  };
  root.querySelector(".to-online")!.addEventListener("click", () => showOnline(true));
  root.querySelector(".online-back")!.addEventListener("click", () => showOnline(false));
  // 部屋に入れなかったときは、そのまま「みんなで遊ぶ」の画面に戻す
  if (titleOnline) showOnline(true);
  const codeInput = root.querySelector<HTMLInputElement>(".code")!;
  const dice = root.querySelector<HTMLButtonElement>(".dice")!;
  dice.addEventListener("click", (e) => {
    e.preventDefault();
    nameInput.value = randomDetectiveName();
    localStorage.setItem("km.name", nameInput.value);
    dice.classList.remove("roll");
    void dice.offsetWidth; // アニメーションをやり直す
    dice.classList.add("roll");
  });
  root.querySelectorAll<HTMLButtonElement>(".av-btn").forEach((b) =>
    b.addEventListener("click", () => {
      setMyAvatar(Number(b.dataset.av));
      root.querySelectorAll(".av-btn").forEach((x) => x.classList.toggle("selected", x === b));
    }),
  );
  codeInput.addEventListener("input", () => (codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z]/g, "")));

  const enter = (code: string) => {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    localStorage.setItem("km.name", name);
    state.error = null;
    state.solo = null;
    state.code = code;
    state.conn = new Connection(code, name, onServer, (s) => {
      state.status = s;
      renderTopbar();
    });
    state.conn.connect();
    render();
  };
  root.querySelector(".rejoin")?.addEventListener("click", () => {
    const r = lastRoom();
    if (!r) return;
    prepareRejoin(r.code, r.playerId);
    enter(r.code);
  });

  root.querySelector(".create")!.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    if (!nameInput.value.trim()) return nameInput.focus();
    btn.disabled = true;
    try {
      enter(await createRoom());
    } catch (err) {
      state.error = `${(err as Error).message}(サーバー: ${getServerUrl()})`;
      state.needUpdate = false;
      titleOnline = true;
      screenKey = "";
      render();
    }
  });
  root.querySelector(".join")!.addEventListener("click", () => {
    if (codeInput.value.length === 4) enter(codeInput.value);
    else codeInput.focus();
  });
  root.querySelector(".to-guide")!.addEventListener("click", () => {
    state.view = "guide";
    render();
  });
  root.querySelector(".to-ach")!.addEventListener("click", () => {
    state.view = "achievements";
    render();
  });
  root.querySelector(".practice")!.addEventListener("click", () => {
    state.view = "practice";
    render();
  });
  root.querySelector(".solo")!.addEventListener("click", () => {
    if (!nameInput.value.trim()) return nameInput.focus();
    localStorage.setItem("km.name", nameInput.value.trim());
    state.view = "cases";
    state.error = null;
    render();
  });
  root.querySelector(".save-server")!.addEventListener("click", () => {
    setServerUrl(root.querySelector<HTMLInputElement>(".server-url")!.value);
  });
  return root;
}

// ---------------- はじめての方へ ----------------

const GUIDE_CARDS: { key: string; title: string; lines: string[] }[] = [
  {
    key: "guide-1",
    title: "怪盗は招待客8人の中に",
    lines: ["仮面舞踏会に怪盗がまぎれ込みました。あなたは招かれた探偵のひとりです。", "招待客8人の中から怪盗を見つけ、盗まれた宝も言い当てましょう。"],
  },
  {
    key: "guide-2",
    title: "ミニゲームで手がかりを集める",
    lines: [
      "捜査は4回。全員が同じミニゲームを同時に解き、速いほど良い手がかりがもらえます。",
      "解いた人は「質問カード」を選べます。1位は怪盗の特徴を聞く3枚から、2位以下はアリバイを調べるカードから。3人以上のときの最下位は、嘘が混じる「うわさ話」です。",
    ],
  },
  {
    key: "guide-3",
    title: "手帳で絞り込んで告発",
    lines: [
      "確かな手がかりで怪盗ではないと分かった人は、右の探偵手帳で自動的に暗くなります。",
      "最後に、残った人の中から怪盗と盗まれた品を告発。当たれば +10点と +5点。ミニゲームの順位点と合わせて、最高点の人が名探偵です。",
    ],
  },
];

/** 絵がまだないときは、ゲームの中の絵で代わりにする */
function guideArt(i: number): string {
  const url = imageUrl(GUIDE_CARDS[i].key);
  if (url) return `<img src="${url}" alt=""/>`;
  const c = generateCase(() => 0.37);
  if (i === 0) return `<div class="guide-fallback">${c.guests.slice(0, 4).map((g) => guestSvg(g, 64)).join("")}</div>`;
  if (i === 1) return `<div class="guide-fallback big">🔍</div>`;
  return `<div class="guide-fallback">${c.guests.slice(0, 3).map((g) => guestSvg(g, 64)).join("")}</div>`;
}

function guideScreen(): HTMLElement {
  localStorage.setItem("km.guideSeen", "1");
  const root = el(`<div class="guide-screen">
    <div class="cases-head"><button class="back">← タイトルへ戻る</button>${ornateTitle("HOW TO PLAY", "はじめての方へ")}</div>
    <div class="guide-cards">${GUIDE_CARDS.map(
      (c, i) => `<section class="guide-card"><div class="guide-num">${i + 1}</div><div class="guide-art">${guideArt(i)}</div>
        <h3>${esc(c.title)}</h3>${c.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</section>`,
    ).join("")}</div>
    <p class="guide-more">ミニゲームの遊び方は、初めて遊ぶときに画面に出ます。ゲーム中も見出しの「? 遊び方」でいつでも見られます。</p>
    <div class="guide-actions"><button class="primary go-solo">練習の事件で遊んでみる(1人・約8分)</button><button class="back2">タイトルへ戻る</button></div>
  </div>`);
  const back = () => {
    state.view = "title";
    render();
  };
  root.querySelector(".back")!.addEventListener("click", back);
  root.querySelector(".back2")!.addEventListener("click", back);
  root.querySelector(".go-solo")!.addEventListener("click", () => {
    if (!localStorage.getItem("km.name")) localStorage.setItem("km.name", randomDetectiveName());
    startSolo(CASE_FILES[0]);
  });
  return root;
}

// ---------------- 1人モード ----------------

interface SoloRecord {
  solved: boolean;
  stars: number; // 犯人・盗品・ミニゲーム合計1位で最大3
}

function loadProgress(): Record<number, SoloRecord> {
  try {
    return JSON.parse(localStorage.getItem("km.solo.progress") ?? "{}");
  } catch {
    return {};
  }
}

function saveProgress(id: number, rec: SoloRecord) {
  const all = loadProgress();
  const prev = all[id];
  all[id] = { solved: rec.solved || !!prev?.solved, stars: Math.max(rec.stars, prev?.stars ?? 0) };
  localStorage.setItem("km.solo.progress", JSON.stringify(all));
}

function startSolo(def: CaseFileDef) {
  state.conn?.close();
  state.solo = def;
  state.code = `#${def.id}`;
  state.error = null;
  screenKey = "";
  const name = localStorage.getItem("km.name") || "探偵";
  state.conn = new LocalConnection(def, name, onServer, (st) => (state.status = st));
  state.conn.connect();
  render();
}

/** ミニゲームの練習: 好きなゲームと難しさを選んで、手元だけで遊ぶ(得点や手がかりはなし) */
function practiceScreen(): HTMLElement {
  let level: Level = 1;
  const root = el(`<div class="practice-screen">
    ${ornateTitle("PRACTICE", "ミニゲームの練習")}
    <div class="cases-head"><button class="back">← タイトルへ戻る</button>
      <div class="difficulty"><span class="label">難しさ</span>${([1, 2, 3] as Level[]).map((l) => `<button class="diff ${l === 1 ? "on" : ""}" data-l="${l}">${levelStars(l)}</button>`).join("")}</div></div>
    <div class="practice-list">${(Object.keys(MINIGAME_LABEL) as MinigameKind[]).map((k) => `<button class="practice-game" data-k="${k}">${MINIGAME_LABEL[k]}${bestText(k, 1)}</button>`).join("")}</div>
    <div class="practice-stage"></div>
  </div>`);
  const stage = root.querySelector<HTMLElement>(".practice-stage")!;
  const list = root.querySelector<HTMLElement>(".practice-list")!;
  const refreshBest = () =>
    list.querySelectorAll<HTMLButtonElement>(".practice-game").forEach((b) => {
      const k = b.dataset.k as MinigameKind;
      b.innerHTML = `${MINIGAME_LABEL[k]}${bestText(k, level)}`;
    });
  root.querySelectorAll<HTMLButtonElement>(".diff").forEach((b) =>
    b.addEventListener("click", () => {
      level = Number(b.dataset.l) as Level;
      root.querySelectorAll(".diff").forEach((x) => x.classList.toggle("on", x === b));
      refreshBest();
    }),
  );
  const play = (kind: MinigameKind) => {
    list.style.display = "none";
    root.classList.add("playing"); // 遊んでいる間は見出しをしまって、ミニゲームを1画面に収める
    stage.innerHTML = "";
    document.querySelectorAll(".howto-overlay").forEach((x) => x.remove());
    const guests = generateCase(Math.random).guests;
    const gen = generatePuzzle(kind, Math.random, guests, level);
    let penalty = 0;
    const area = el(`<div class="mg-area mg-${kind}"></div>`);
    stage.append(
      howToHead(`<h2 class="mg-title">練習 ── ${MINIGAME_LABEL[kind]}</h2><span class="level">${levelStars(level)}</span>`, kind, () =>
        giveUpCover(area, "諦めました。「もう一度」で別の問題に挑戦できます。"),
        true,
      ),
    );
    const actions = el(`<div class="practice-actions"><button class="again">もう一度</button><button class="others">ほかのゲームを選ぶ</button></div>`);
    stage.append(area, actions);
    actions.querySelector(".again")!.addEventListener("click", () => play(kind));
    actions.querySelector(".others")!.addEventListener("click", () => {
      root.classList.remove("playing");
      stage.innerHTML = "";
      list.style.display = "";
      refreshBest();
    });
    startWithHowTo(area, kind, () => {
      const view = mountMinigame(area, gen.puzzle, guests, (answer, elapsedMs) => {
        const correct = gen.check ? gen.check(answer) : checkAnswer(gen.answer, answer);
        if (correct) {
          const total = elapsedMs + penalty;
          const key = `km.best.${kind}.${level}`;
          const best = Number(localStorage.getItem(key) ?? Infinity);
          if (total < best) localStorage.setItem(key, String(total));
          actions.prepend(el(`<p class="practice-time">${(total / 1000).toFixed(1)}秒${penalty ? `(ペナルティ +${penalty / 1000}秒こみ)` : ""}${total < best ? ` <b>自己ベスト!</b>` : ""}</p>`));
        } else penalty += gen.wrongPenaltyMs ?? 5000;
        view.onResult(correct, penalty, correct ? undefined : gen.feedback?.(answer));
        answerEffect(correct);
        // 練習ではほかの探偵はいないので、待っている旨の文を消す
        area.querySelectorAll<HTMLElement>(".mg-status").forEach((x) => (x.textContent = (x.textContent ?? "").replace(/\s*ほかの探偵を待っています…?/, "")));
      });
      growToFit(area);
    });
  };
  list.querySelectorAll<HTMLButtonElement>(".practice-game").forEach((b) => b.addEventListener("click", () => play(b.dataset.k as MinigameKind)));
  root.querySelector(".back")!.addEventListener("click", () => {
    state.view = "title";
    render();
  });
  return root;
}

function bestText(kind: MinigameKind, level: Level): string {
  const v = localStorage.getItem(`km.best.${kind}.${level}`);
  return v ? `<small>ベスト ${(Number(v) / 1000).toFixed(1)}秒</small>` : `<small>未挑戦</small>`;
}

/** 事件ファイル: 左に一覧、右に選んだ事件の説明(1画面に収める) */
function casesScreen(): HTMLElement {
  const progress = loadProgress();
  const isLocked = (i: number) => i > 0 && !progress[CASE_FILES[i - 1].id]?.solved;
  const root = el(`<div class="cases-screen">
    ${ornateTitle("CASE FILES", "事件ファイル")}
    <div class="cases-head"><button class="back">← タイトルへ戻る</button>
    <p class="muted small">CPUのライバル探偵と、ミニゲームの順位と推理を競います。サーバーにはつながずに遊べます。</p></div>
    <div class="cases-body"><div class="case-list"></div><div class="case-detail"></div></div>
  </div>`);
  const list = root.querySelector(".case-list")!;
  const detail = root.querySelector<HTMLElement>(".case-detail")!;
  const select = (i: number) => {
    const def = CASE_FILES[i];
    const rec = progress[def.id];
    list.querySelectorAll(".case-row").forEach((x, j) => x.classList.toggle("on", j === i));
    const art = imageUrl(`case-${def.id}`) ?? imageUrl("bg-ballroom");
    detail.innerHTML = `<div class="case-art" ${art ? `style="background-image:url('${art}')"` : ""}><div class="case-no">FILE ${def.id}</div><div class="case-title">${esc(def.title)}</div></div>
      <div class="case-text">
        <p class="case-intro">${esc(def.intro)}</p>
        ${def.ruleText ? `<p class="case-rule small">特別ルール: ${esc(def.ruleText)}</p>` : ""}
        <p class="case-meta small">難しさ: ${DIFFICULTY_LABEL[def.difficulty]} / ライバル: ${def.rivals.map((r) => esc(r.name)).join("、")}</p>
        ${rec ? `<p class="case-stars">${"★".repeat(rec.stars)}${"☆".repeat(3 - rec.stars)}${rec.solved ? " 解決済み" : ""}</p>` : ""}
      </div>
      <button class="case-go primary big">この事件に挑む</button>`;
    detail.querySelector(".case-go")!.addEventListener("click", () => startSolo(def));
  };
  CASE_FILES.forEach((def, i) => {
    const rec = progress[def.id];
    const locked = isLocked(i);
    const b = el(`<button class="case-row case-card ${rec?.solved ? "solved" : ""}" ${locked ? "disabled" : ""}>
      <span class="case-no">FILE ${def.id}</span><span class="case-title">${locked ? "？？？" : esc(def.title)}</span>
      <span class="case-mark">${locked ? "🔒" : rec ? "★".repeat(rec.stars) + "☆".repeat(3 - rec.stars) : "NEW"}</span>
    </button>`);
    b.addEventListener("click", () => select(i));
    list.append(b);
  });
  // 最初は、まだ解いていない一番新しい事件を選んでおく
  const firstOpen = CASE_FILES.findIndex((d, i) => !isLocked(i) && !progress[d.id]?.solved);
  select(firstOpen >= 0 ? firstOpen : 0);
  root.querySelector(".back")!.addEventListener("click", () => {
    state.view = "title";
    render();
  });
  return root;
}

function mountStage(stage: HTMLElement) {
  const p = state.phase;
  switch (p.kind) {
    case "lobby":
      stage.append(lobbyScreen());
      break;
    case "intro":
      stage.append(introScreen());
      break;
    case "minigame": {
      const area = el(`<div class="mg-area mg-${p.game}"></div>`);
      const gaveUp = state.gaveUpIds.includes(state.myId ?? "");
      const canGiveUp = !gaveUp && !state.solvedRounds.has(p.round) && !p.briefing;
      stage.append(
        howToHead(
          `<h2 class="mg-title">捜査${p.round} ── ${MINIGAME_LABEL[p.game]}</h2><span class="level" title="難しさ">${levelStars(p.level)}</span>`,
          p.game,
          canGiveUp
            ? () => {
                state.conn?.send({ t: "giveUp", round: p.round });
                giveUpCover(area, "諦めました。ほかの探偵を待っています…(得点なし。手がかりは時間切れと同じ扱い)");
              }
            : undefined,
          !!state.solo,
        ),
      );
      stage.append(area);
      if (gaveUp) giveUpCover(area, "諦めました。ほかの探偵を待っています…");
      if (state.puzzle && state.puzzle.round === p.round) {
        const puzzle = state.puzzle.puzzle;
        if (p.briefing) {
          // 説明を読む時間(時間は進まない)。幕間の見出しが消えるのを待ってから出す
          setTimeout(() => area.isConnected && briefingView(area, p.game), 900);
        } else {
          // 全員そろった。サーバーが決めた開始時刻に合わせて 3・2・1
          const at = (p.startsAt ?? Date.now() + state.clockOffset) - state.clockOffset;
          countdown(area, () => {
            if (!area.isConnected) return;
            minigame = mountMinigame(area, puzzle, state.guests, (answer, elapsedMs) =>
              state.conn?.send({ t: "answer", round: p.round, answer, elapsedMs }),
            );
            growToFit(area);
          }, at);
        }
      } else {
        area.append(el(`<p class="muted">問題を受け取っています…</p>`));
      }
      break;
    }
    case "roundResult":
      stage.append(roundResultScreen());
      break;
    case "accusation":
      stage.append(accusationScreen());
      break;
    case "finale":
      stage.append(finaleScreen());
      break;
  }
}

/** 練習の事件(事件ファイル1)だけ、画面の要所に案内を出す */
function tutorialGuide(stage: HTMLElement) {
  if (!state.solo?.rules?.tutorial) return;
  const p = state.phase;
  let lines: string[] = [];
  if (p.kind === "roundResult" && p.round === 1)
    lines = [
      "解いた人は「質問カード」を1枚選びます。1位は怪盗の特徴を聞くカードを3枚から、2位はアリバイを調べるカードを2枚から選べます。",
      "いちばん多くの候補を消せそうな質問を選ぶのがコツ。点数がいちばん低い人は、次の捜査のミニゲームも選べます。",
      "怪盗ではないと分かった人は、右の手帳で自動的に暗くなりました。明るいままの人が残りの候補です。",
    ];
  else if (p.kind === "roundResult" && p.round === 2)
    lines = ["「幕間の出来事」は全員が見られる手がかりです。", "自信があれば「作戦」から早期告発もできます。早く当てるほどボーナス点が付きます。"];
  else if (p.kind === "accusation") lines = ["手帳で暗くなっていない人が、残りの候補です。", "怪盗だと思う人と、盗まれた品をひとつずつ選んで告発しましょう。"];
  if (lines.length === 0) return;
  // 画面の下に浮かべて出す(画面の中身を押し下げない)。「わかった」で閉じる
  const box = el(`<div class="guide guide-float"><span class="guide-tag">案内</span><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><button class="guide-close">わかった</button></div>`);
  box.querySelector(".guide-close")!.addEventListener("click", () => box.remove());
  stage.append(box);
}

function updateStage() {
  // 同じ画面のまま、人数や告発状況だけ変わったときの部分更新
  const lobby = app.querySelector<HTMLElement>(".stage .lobby");
  if (lobby) lobby.replaceWith(lobbyScreen());
  const readyBar = app.querySelector<HTMLElement>(".ready-bar");
  if (readyBar) readyBar.replaceWith(readyBarEl());
  const briefWait = app.querySelector<HTMLElement>(".brief-wait-text");
  if (briefWait && !state.solo) briefWait.innerHTML = briefWaitText();
  if (askedListRef) {
    const n = el(askedListHtml());
    askedListRef.replaceWith(n);
    askedListRef = n;
  }
  const nextPick = app.querySelector<HTMLElement>(".next-pick");
  if (nextPick) nextPick.replaceWith(nextPickEl());
  const waiting = app.querySelector<HTMLElement>(".accuse-waiting");
  if (waiting) waiting.textContent = accuseWaitingText();
  const rematch = app.querySelector<HTMLElement>(".finale-actions");
  if (rematch) {
    const n = finaleActions();
    n.className = rematch.className;
    rematch.replaceWith(n);
  }
}

/** 1人モードの「次へ」ボタンの文言(どこへ進むかを書く) */
function soloNextLabel(): string {
  const p = state.phase;
  if (p.kind === "intro") return "捜査を始める";
  if (p.kind === "roundResult") return p.round < p.totalRounds ? "次の捜査へ" : "告発へ";
  return "次へ";
}

function readyBarEl(): HTMLElement {
  const mine = state.myId ? state.readyIds.includes(state.myId) : false;
  const waiting = state.players.filter((p) => p.connected && !state.readyIds.includes(p.id)).map((p) => p.name);
  const root = el(`<div class="ready-bar">
    <button class="ready-btn ${mine ? "" : "primary"}" ${mine ? "disabled" : ""}>${state.solo ? soloNextLabel() : mine ? "準備OK" : "準備OK(全員そろうと次へ)"}</button>
    ${state.solo ? "" : `<span class="muted small">${waiting.length ? `待っています: ${waiting.map(esc).join("、")}` : "全員そろいました"}</span>`}</div>`);
  root.querySelector(".ready-btn")!.addEventListener("click", () => state.conn?.send({ t: "ready" }));
  return root;
}

function lobbyScreen(): HTMLElement {
  if (!state.myId) return el(`<div class="lobby panel"><p>部屋 <strong>${esc(state.code ?? "")}</strong> に入っています…</p></div>`);
  const isHost = me()?.isHost;
  const root = el(`<div class="lobby panel">
    ${ornateTitle("ANTECHAMBER", "控えの間")}
    <p class="code-lead">友達にこの部屋コードを伝えてください(最大4人)。</p>
    <div class="code-row"><strong class="big-code">${esc(state.code ?? "")}</strong><button class="copy-code" title="部屋コードをコピー">コピー</button></div>
    <ul class="lobby-players">${state.players.map((p) => `<li>${avatarHtml(p.avatar, 34)}${p.isHost ? "👑 " : ""}${titleBadge(p.title)}${esc(p.name)}${p.id === state.myId ? "(あなた)" : ""}</li>`).join("")}</ul>
    <div class="difficulty"><span class="label">難しさ</span>${(Object.keys(DIFFICULTY_LABEL) as Difficulty[])
      .map((d) => `<button class="diff ${d === state.difficulty ? "on" : ""}" data-d="${d}" ${isHost ? "" : "disabled"}>${DIFFICULTY_LABEL[d]}</button>`)
      .join("")}<p class="muted small">捜査が進むほど、ミニゲームは難しくなります。</p></div>
    <div class="insider-opt"><button class="insider-toggle ${state.insiderMode ? "on" : ""}" ${isHost ? "" : "disabled"}>内通者モード: ${state.insiderMode ? "あり" : "なし"}</button>
      <p class="muted small">${INSIDER_MIN_PLAYERS}人以上で遊ぶときだけ有効。探偵のうち1人がこっそり怪盗の内通者になり、答えを知ったうえで嘘のメモなどで捜査を邪魔します。</p></div>
    ${
      isHost
        ? `<button class="start primary">舞踏会を始める</button><p class="muted small">1人でも始められます(CPUと遊ぶならタイトルの「1人で事件に挑む」へ)</p>`
        : `<p class="muted">ホストが始めるのを待っています…</p>`
    }
    <button class="lobby-leave">部屋を出てタイトルへ戻る</button>
  </div>`);
  root.querySelectorAll<HTMLButtonElement>(".diff").forEach((b) =>
    b.addEventListener("click", () => {
      const d = b.dataset.d as Difficulty;
      state.difficulty = d;
      root.querySelectorAll(".diff").forEach((x) => x.classList.toggle("on", x === b));
      state.conn?.send({ t: "settings", difficulty: d });
    }),
  );
  root.querySelector(".lobby-leave")?.addEventListener("click", () => leaveRoom("title"));
  root.querySelector(".copy-code")?.addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(state.code ?? "");
      b.textContent = "✓ コピー済";
    } catch {
      b.textContent = "コピー失敗";
    }
    window.setTimeout(() => (b.textContent = "コピー"), 1500);
  });
  root.querySelector(".insider-toggle")?.addEventListener("click", () => state.conn?.send({ t: "settings", insider: !state.insiderMode }));
  root.querySelector(".start")?.addEventListener("click", () => state.conn?.send({ t: "start", difficulty: state.difficulty }));
  return root;
}

/** 内通者に選ばれた人にだけ見せる札 */
function insiderCard(): string {
  const ins = state.insider;
  if (!ins) return "";
  const g = state.guests.find((x) => x.id === ins.culpritId);
  const t = state.treasures.find((x) => x.id === ins.treasureId);
  if (!g || !t) return "";
  return `<div class="insider-card"><div class="tag">あなたは怪盗の内通者</div>
    <div class="insider-body">${guestSvg(g, 70)}<div><p>怪盗は <b>${esc(g.name)}</b>、狙いは ${treasureSvg(t.id, 24)}「${esc(t.name)}」。</p>
    <p class="small">探偵が怪盗を外すたびに +${INSIDER_PER_MISS}点。嘘のメモで捜査をかく乱しましょう。告発はしません。ほかの人には内緒です。</p></div></div></div>`;
}

/** 予告状の「ただし、～」の部分(盗まない品のヒント)を目立たせる */
function noticeHtml(): string {
  const text = state.phase.kind === "intro" ? state.phase.notice : (state.clues.find((c) => c.kind === "notice")?.text ?? "");
  if (!text) return "今宵、舞踏会の招待客にまぎれ、ひとつの宝をいただきに参上する。 ── 怪盗";
  return esc(text).replace(/(ただし、[^。]+。)/, `<span class="hint">$1</span>`);
}

function introScreen(): HTMLElement {
  const insiderWarn =
    !state.insider && state.insiderMode && state.players.filter((p) => !p.cpu).length >= INSIDER_MIN_PLAYERS
      ? `<p class="insider-warn">この中の誰かが怪盗の内通者です。嘘のメモに気をつけてください。最後に内通者を当てると +${INSIDER_VOTE_POINTS}点。</p>`
      : "";
  // 1枚目: 予告状と事件のあらすじ
  const p1 = pageEl(`<div class="notice"><div class="head">予 告 状</div><span>${noticeHtml()}</span>
      <svg class="seal" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="#8c1f3a"/><circle cx="24" cy="24" r="15" fill="none" stroke="#5a1426" stroke-width="2"/>
      <path d="M12 22 Q24 14 36 22 L34 28 Q29 25 24 28 Q19 25 14 28 Z" fill="#f6dc8c"/></svg></div>
    ${state.solo ? `<p class="case-lead">事件ファイル${state.solo.id}「${esc(state.solo.title)}」 ── ${esc(state.solo.intro)}</p>` : ""}
    ${state.solo?.ruleText ? `<p class="case-rule-lead">特別ルール: ${esc(state.solo.ruleText)}</p>` : ""}
    <p class="page-note">予告状の「ただし」には、盗まれない品のヒントが隠れています(手帳に書き写しました)。</p>`);
  // 2枚目: 招待客8人
  const p2 = pageEl(`<p class="page-lead">招待客は8人。この中のひとりが怪盗です。</p>
    <div class="guest-gallery">${state.guests
      .map((g) => `<figure class="guest">${guestSvg(g, 72)}<figcaption><b>${esc(g.name)}</b>${traitChips(g) ?? `<small>${esc(traitText(g))}</small>`}</figcaption></figure>`)
      .join("")}</div>`);
  // 3枚目: 捜査の流れ(と、内通者の知らせ)
  const p3 = pageEl(`${insiderCard()}${insiderWarn}
    <ol class="flow-steps">
      <li><b>捜査は4回</b><span>毎回ちがうミニゲームを、ほかの探偵と同時に解きます。</span></li>
      <li><b>速いほど良い質問カード</b><span>解いた人は質問カードを1枚選んで手がかりを得ます。1位は怪盗の特徴を聞く3枚から、2位以下はアリバイを調べるカードから。</span></li>
      <li><b>負けていたら巻き返し</b><span>点数がいちばん低い人は、次の捜査のミニゲームを2つから選べます。</span></li>
      <li><b>手帳で絞り込む</b><span>怪盗ではないと分かった人は、右の探偵手帳で暗くなります。</span></li>
      <li><b>最後に告発</b><span>残った人の中から、怪盗と盗まれた品をひとつずつ選びます。</span></li>
    </ol>`);
  const pages = [
    { label: "予告状", body: p1 },
    { label: "招待客", body: p2 },
    { label: state.insider ? "あなたの役目" : "捜査の流れ", body: p3 },
  ];
  const root = el(`<div class="intro"></div>`);
  root.append(pager(pages, { last: readyBarEl(), className: "intro-pager" }));
  return root;
}

function roundResultScreen(): HTMLElement {
  const r = state.roundResult;
  if (!r) return el(`<p class="muted">結果を集計しています…</p>`);
  if (r.clue || !r.cards) sfx("clue");
  // 順位は1行ずつの小さな札にして、主役は「自分の手がかり」と「減った容疑者」にする
  const rows = r.ranking
    .map(
      (x, i) =>
        `<li class="${x.playerId === state.myId ? "me" : ""}"><span class="rk">${i + 1}位</span>${faceOf(x.playerId, 22)}<span class="nm">${esc(x.name)}</span>
        <span class="tm">${x.solved ? `${(x.timeMs / 1000).toFixed(1)}秒` : x.gaveUp ? "諦め" : "時間切れ"}</span><span class="pt">+${x.points}</span><span class="ck">${CLUE_LABEL[x.clueKind]}</span></li>`,
    )
    .join("");
  const drop = state.drop && state.drop.round === r.round ? state.drop : null;
  const dropHtml = drop
    ? drop.after < drop.before
      ? `<div class="drop">容疑者 <b class="from">${drop.before}</b><span class="arrow">→</span><b class="to">${drop.after}</b>人 <small class="muted">確かな手がかりは手帳から自動で消えました</small></div>`
      : `<div class="drop">容疑者 <b class="to">${drop.after}</b>人のまま <small class="muted">${r.clue?.kind === "rumor" ? "うわさ話は信じるなら手帳の「うわさを信じて消す」で消せます" : /はっきりしなかった/.test(r.clue?.text ?? "") ? "アリバイがはっきりしない人は怪しいですが、怪盗とは限りません" : ""}</small></div>`
    : "";
  // 手がかり / 幕間の出来事 / 順位 / 作戦 をページに分ける。「準備OK」はどのページでも下に出す
  const pages = [
    {
      label: r.clue ? "あなたの手がかり" : "質問カードを選ぶ",
      body: r.clue
        ? pageEl(`<div class="clue-card clue-${r.clue.kind}"><div class="tag">あなたへの${CLUE_LABEL[r.clue.kind]}</div><p>${decorateTraits(withFaces(r.clue.text, state.guests, 26))}</p>
    ${r.clue.kind === "rumor" ? `<p class="small muted">うわさ話は3割ほど嘘が混じります。自動では消えません</p>` : ""}</div>${dropHtml}`)
        : questionCardsEl(r),
    },
  ];
  if (r.scene)
    pages.push({
      label: "現場の手がかり",
      body: pageEl(`<div class="clue-card clue-scene"><div class="tag">現場の手がかり(解いた人だけ)</div><p>${decorateTraits(withFaces(r.scene.text, state.guests, 26))}</p></div>`),
    });
  if (r.event)
    pages.push({
      label: "幕間の出来事",
      body: pageEl(`<div class="clue-card clue-event"><div class="tag">幕間の出来事(全員が見ています)</div><p>${decorateTraits(withFaces(r.event.text, state.guests, 26))}</p></div>`),
    });
  const rankingPage = pageEl(`<ol class="ranking-mini">${rows}</ol>${askedListHtml()}
    ${state.solo ? "" : `<p class="muted small page-note">手がかりは自分にしか見えません。声で教え合うかどうかはあなた次第。</p>`}`);
  // ページ送りは表示中のページしか画面に置かないので、見ていないあいだも更新できるよう覚えておく
  askedListRef = rankingPage.querySelector<HTMLElement>(".asked-list");
  pages.push({ label: "順位と質問", body: rankingPage });
  const early = earlyAccuseEl(r.round);
  const tip = tipBoxEl(r.round);
  if (early.tagName !== "SPAN" || tip.tagName !== "SPAN") {
    const labels = [early.tagName !== "SPAN" ? "早期告発" : "", tip.tagName !== "SPAN" ? "メモ" : ""].filter(Boolean).join("・");
    const body = pageEl(``, "tactics-body");
    body.append(early, tip);
    pages.push({ label: `作戦(${labels})`, body });
  }
  const footer = el(`<div class="result-footer"></div>`);
  footer.append(nextPickEl(), readyBarEl());
  const root = el(`<div class="round-result">${ornateTitle(`REPORT ${r.round}`, `捜査${r.round}の結果`)}</div>`);
  root.append(pager(pages, { footer, className: "result-pager" }));
  return root;
}

/** みんなが選んだ質問(答えは本人だけが知っている) */
let askedListRef: HTMLElement | null = null;

function askedListHtml(): string {
  const p = state.phase;
  const asked = p.kind === "roundResult" ? (p.asked ?? []) : [];
  const name = (id: string) => state.players.find((x) => x.id === id)?.name ?? "だれか";
  return `<div class="asked-list"><h4>みんなの質問 <small class="muted">答えは聞いた本人にしか分かりません</small></h4>${
    asked.length
      ? `<ul>${asked.map((a) => `<li>${faceOf(a.playerId, 20)}<b>${esc(name(a.playerId))}</b>「${decorateTraits(withFaces(a.text, state.guests, 20))}」</li>`).join("")}</ul>`
      : `<p class="muted small">まだだれも質問していません。</p>`
  }</div>`;
}

/** ほかの探偵が質問カードを選んだら、つぶやきの吹き出しで知らせる */
function announceAsked(prev: Phase, next: Phase, players: PlayerInfo[]) {
  if (next.kind !== "roundResult") return;
  const before = prev.kind === "roundResult" && prev.round === next.round ? (prev.asked?.length ?? 0) : 0;
  for (const a of (next.asked ?? []).slice(before)) {
    if (a.playerId === state.myId) continue;
    const who = players.find((x) => x.id === a.playerId)?.name ?? "だれか";
    showChatter(who, `「${a.text}」と質問した`);
  }
}

/** 質問カードを並べる。選ぶと答えが届き、手がかりの画面に変わる */
function questionCardsEl(r: NonNullable<State["roundResult"]>): HTMLElement {
  const cards = r.cards ?? [];
  const lead =
    cards[0]?.tier === "decisive"
      ? "1位のあなたは、怪盗について質問できます。答えは必ず本当です。いちばん多くの候補を消せそうな質問を選びましょう。"
      : cards.length > 1
        ? "アリバイを調べる招待客を選んでください。怪盗のアリバイは必ず「はっきりしない」。怪盗でない人も、まれにはっきりしません。"
        : "このアリバイを調べます。怪盗のアリバイは必ず「はっきりしない」。怪盗でない人も、まれにはっきりしません。";
  const art = imageUrl(cards[0]?.tier === "decisive" ? "qcard-decisive" : "qcard-witness");
  const body = pageEl(`<p class="card-lead">${esc(lead)}</p>
    <div class="q-cards q-${cards[0]?.tier ?? "witness"}">${cards
      .map(
        (c, i) => `<button class="q-card ${art ? "has-art" : ""}" data-i="${i}" ${art ? `style="--q-art:url('${art}')"` : ""} ${r.asked !== undefined ? "disabled" : ""}><span class="q-mark">?</span><span class="q-text">${decorateTraits(withFaces(c.text, state.guests, 30))}</span><span class="q-pick">これを聞く</span></button>`,
      )
      .join("")}</div>
    <p class="small muted">時間内に選ばないと、どれか1枚が選ばれます。</p>`);
  body.querySelectorAll<HTMLButtonElement>(".q-card").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number(b.dataset.i);
      r.asked = i;
      body.querySelectorAll<HTMLButtonElement>(".q-card").forEach((x) => {
        x.disabled = true;
        x.classList.toggle("chosen", x === b);
      });
      sfx("tick");
      state.conn?.send({ t: "askCard", round: r.round, index: i });
    }),
  );
  return body;
}

/** 捜査結果の下に出す「次の捜査を選ぶ」(点数がいちばん低い人だけが選べる) */
function nextPickEl(): HTMLElement {
  const p = state.phase;
  const np = p.kind === "roundResult" ? p.nextPick : undefined;
  if (!np || p.kind !== "roundResult") return el(`<span class="next-pick"></span>`);
  const who = state.players.find((x) => x.id === np.chooserId);
  const name = who ? esc(who.name) : "だれか";
  if (np.chosen) return el(`<div class="next-pick done">次の捜査は <b>${esc(MINIGAME_LABEL[np.chosen])}</b>${np.chooserId === state.myId ? "(あなたが選びました)" : `(${name}が選びました)`}</div>`);
  if (np.chooserId !== state.myId)
    return el(`<div class="next-pick">${name}が次の捜査を選んでいます: ${np.options.map((g) => esc(MINIGAME_LABEL[g])).join(" か ")}</div>`);
  const root = el(`<div class="next-pick mine"><span>点数がいちばん低いあなたが、次の捜査を選べます:</span>${np.options
    .map((g, i) => `<button class="pick-game ${i === 0 ? "" : "alt"}" data-g="${g}">${esc(MINIGAME_LABEL[g])}</button>`)
    .join("")}<small class="muted">選ばなければ左のもの</small></div>`);
  root.querySelectorAll<HTMLButtonElement>(".pick-game").forEach((b) =>
    b.addEventListener("click", () => {
      root.querySelectorAll<HTMLButtonElement>(".pick-game").forEach((x) => (x.disabled = true));
      state.conn?.send({ t: "pickNext", round: p.round, game: b.dataset.g as MinigameKind });
    }),
  );
  return root;
}

function accuseWaitingText(): string {
  const waiting = state.players.filter((p) => p.connected && !state.accusedIds.includes(p.id)).map((p) => p.name);
  if (state.solo) return state.myId && state.accusedIds.includes(state.myId) ? "ライバルの告発を待っています" : "";
  return waiting.length ? `告発を待っています: ${waiting.join("、")}` : "全員の告発がそろいました";
}

/** 捜査結果の画面に置く「メモを渡す」(本当でも嘘でもよい) */
function tipBoxEl(round: number): HTMLElement {
  const total = state.phase.kind === "roundResult" ? state.phase.totalRounds : 4;
  const others = state.players.filter((p) => p.id !== state.myId && !p.cpu && p.connected);
  if (round >= total || others.length === 0) return el(`<span></span>`);
  if (state.tipRound === round) return el(`<p class="tip-done">メモを渡しました。</p>`);
  let to: string | null = others.length === 1 ? others[0].id : null;
  let guestId: number | null = null;
  const box = el(`<div class="tip-box">
    <h4>ほかの探偵にメモを渡す <small class="muted">「○○は怪盗ではない」と伝えます。本当でも嘘でもかまいません</small></h4>
    <div class="tip-to">${others.map((p) => `<button class="chip ${p.id === to ? "selected" : ""}" data-id="${esc(p.id)}">${esc(p.name)}へ</button>`).join("")}</div>
    <div class="tip-guests">${state.guests.map((g) => `<button class="chip" data-g="${g.id}">${guestFace(g, 24)}${esc(g.name)}</button>`).join("")}</div>
    <button class="tip-send" disabled>メモを渡す</button>
  </div>`);
  const send = box.querySelector<HTMLButtonElement>(".tip-send")!;
  const refresh = () => {
    send.disabled = to === null || guestId === null;
    if (to !== null && guestId !== null) {
      const g = state.guests.find((x) => x.id === guestId)!;
      send.textContent = `「${g.name}は怪盗ではない」と渡す`;
    }
  };
  box.querySelectorAll<HTMLButtonElement>(".tip-to .chip").forEach((b) =>
    b.addEventListener("click", () => {
      box.querySelectorAll(".tip-to .chip").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      to = b.dataset.id!;
      refresh();
    }),
  );
  box.querySelectorAll<HTMLButtonElement>(".tip-guests .chip").forEach((b) =>
    b.addEventListener("click", () => {
      box.querySelectorAll(".tip-guests .chip").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      guestId = Number(b.dataset.g);
      refresh();
    }),
  );
  send.addEventListener("click", () => {
    if (to === null || guestId === null) return;
    state.conn?.send({ t: "tip", to, guestId });
    send.disabled = true;
  });
  return box;
}

/** 捜査結果の画面に置く「今すぐ告発する」 */
function earlyAccuseEl(round: number): HTMLElement {
  const total = state.phase.kind === "roundResult" ? state.phase.totalRounds : 4;
  const mine = myEarly();
  if (state.insider) return el(`<span></span>`);
  if (mine) return el(`<p class="early-done">捜査${mine.round}のあとに早期告発しました。結果は最後に発表されます。</p>`);
  if (round >= total) return el(`<span></span>`);
  const box = el(`<div class="early-box"><button class="early-btn">今すぐ告発する(早期告発)</button>
    <span class="small muted">当たれば +${EARLY_BONUS[round] ?? 0}点。外れても最後の告発はやり直せません</span></div>`);
  box.querySelector("button")!.addEventListener("click", () => {
    const ov = el(`<div class="early-overlay"></div>`);
    const close = (sent: boolean) => {
      ov.remove();
      // 送ったあとは、ボタンを「告発しました」に変える(部屋の更新を待たない)
      if (sent) box.replaceWith(el(`<p class="early-done">捜査${round}のあとに早期告発しました。結果は最後に発表されます。</p>`));
    };
    ov.append(accusationScreen({ round, onClose: close }));
    document.body.append(ov);
  });
  return box;
}

function myEarly(): EarlyAccused | undefined {
  return state.earlyAccused.find((e) => e.playerId === state.myId);
}

/** early を渡すと早期告発の画面になる(捜査結果の画面に重ねて出す) */
function accusationScreen(early?: { round: number; onClose: (sent: boolean) => void }): HTMLElement {
  let guestId: number | null = null;
  let treasureId: number | null = null;
  const mine = myEarly();
  if (!early && mine)
    return el(`<div class="accusation">${ornateTitle("ACCUSATION", "告発の時間")}
      <p>あなたは捜査${mine.round}のあとに早期告発しました。ほかの探偵の告発を待っています。</p>
      <p class="accuse-waiting muted">${esc(accuseWaitingText())}</p></div>`);
  if (!early && state.insider)
    return el(`<div class="accusation">${ornateTitle("ACCUSATION", "告発の時間")}
      <p>あなたは内通者なので告発しません。探偵たちが怪盗を外すのを祈りましょう。</p>
      <p class="accuse-waiting muted">${esc(accuseWaitingText())}</p></div>`);
  const voteTargets = !early && state.insiderMode ? state.players.filter((p) => !p.cpu && p.id !== state.myId) : [];
  let vote: string | null = null;
  const already = state.myId ? state.accusedIds.includes(state.myId) : false;
  const bonus = early ? (EARLY_BONUS[early.round] ?? 0) : 0;
  const root = el(`<div class="accusation">
    ${early ? ornateTitle("EARLY ACCUSATION", "早期告発") : ornateTitle("ACCUSATION", "告発の時間")}
    ${
      early
        ? `<p>今ここで告発すると、怪盗を当てたときに <b class="gold">+${bonus}点</b> が上乗せされます。そのかわり、このあと手がかりが増えても告発は変えられません。結果は最後にまとめて発表されます。</p>`
        : `<p>怪盗だと思う招待客と、盗まれた品を選んでください。全員同時に発表されます。</p>`
    }
    <div class="accuse-guests"></div>
    <div class="accuse-treasures"></div>
    ${voteTargets.length >= 2 ? `<div class="vote-row"><span>内通者だと思う探偵(当たれば +${INSIDER_VOTE_POINTS}点・選ばなくてもよい):</span>${voteTargets.map((p) => `<button class="chip vote" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>` : ""}
    <div class="accuse-actions"><button class="accuse primary" disabled>この人物を告発する</button>${early ? `<button class="cancel">やめておく</button>` : ""}</div>
    <p class="accuse-waiting muted"></p>
  </div>`);
  if (early) root.querySelector(".cancel")!.addEventListener("click", () => early.onClose(false));
  root.querySelectorAll<HTMLButtonElement>(".vote").forEach((b) =>
    b.addEventListener("click", () => {
      const on = !b.classList.contains("selected");
      root.querySelectorAll(".vote").forEach((x) => x.classList.remove("selected"));
      b.classList.toggle("selected", on);
      vote = on ? b.dataset.id! : null;
    }),
  );
  const btn = root.querySelector<HTMLButtonElement>(".accuse")!;
  const refresh = () => (btn.disabled = guestId === null || treasureId === null || btn.dataset.sent === "1");
  const gWrap = root.querySelector(".accuse-guests")!;
  for (const g of state.guests) {
    const b = el(`<button class="accuse-guest ${state.crossed.has(g.id) ? "crossed" : ""}">${guestSvg(g, 60)}<span>${esc(g.name)}</span>${shortTraits(g)}</button>`);
    b.addEventListener("click", () => {
      gWrap.querySelectorAll(".selected").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      guestId = g.id;
      refresh();
    });
    gWrap.append(b);
  }
  const tWrap = root.querySelector(".accuse-treasures")!;
  for (const t of state.treasures) {
    const b = el(`<button class="accuse-treasure ${state.crossedTreasures.has(t.id) ? "crossed" : ""}">${treasureSvg(t.id, 30)}<span>${esc(t.name)}</span></button>`);
    b.addEventListener("click", () => {
      tWrap.querySelectorAll(".selected").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      treasureId = t.id;
      refresh();
    });
    tWrap.append(b);
  }
  btn.addEventListener("click", () => {
    if (guestId === null || treasureId === null) return;
    state.conn?.send({ t: "accuse", guestId, treasureId, ...(vote ? { insiderVote: vote } : {}) });
    if (early) {
      early.onClose(true);
      return;
    }
    btn.dataset.sent = "1";
    btn.textContent = "告発しました";
    refresh();
  });
  if (already) {
    btn.dataset.sent = "1";
    btn.textContent = "告発しました";
  }
  if (!early) root.querySelector(".accuse-waiting")!.textContent = accuseWaitingText();
  // 手帳で1人(1つ)に絞れていたら、はじめから選んでおく
  const leftG = [...gWrap.querySelectorAll<HTMLButtonElement>(".accuse-guest:not(.crossed)")];
  const leftT = [...tWrap.querySelectorAll<HTMLButtonElement>(".accuse-treasure:not(.crossed)")];
  if (!already && leftG.length === 1) leftG[0].click();
  if (!already && leftT.length === 1) leftT[0].click();
  return root;
}

/** 部屋(または1人モード)から抜けて、タイトルか事件ファイル一覧へ戻る。前のゲームの表示が残らないように片づける */
function leaveRoom(to: "title" | "cases") {
  if (!state.solo) forgetLastRoom();
  titleOnline = false;
  state.conn?.close();
  state.conn = null;
  state.code = null;
  state.solo = null;
  state.myId = null;
  state.status = "closed";
  state.players = [];
  state.phase = { kind: "lobby" };
  state.guests = [];
  state.treasures = [];
  state.accusedIds = [];
  state.readyIds = [];
  state.puzzle = null;
  state.roundResult = null;
  state.clues = [];
  state.finale = null;
  state.crossed = new Set();
  state.crossedTreasures = new Set();
  state.earlyAccused = [];
  state.tipRound = 0;
  state.solvedIds = [];
  state.gaveUpIds = [];
  state.solvedRounds = new Set();
  state.insider = null;
  state.view = to;
  minigame = null;
  screenKey = "";
  document.body.classList.remove("danger");
  document.querySelectorAll(".early-overlay, .unmask-show, .chatter-stack").forEach((x) => x.remove());
  render();
}

/** 上の帯の「退出」。押し間違いを防ぐため、2回押すと抜ける */
function leaveButton(): HTMLElement {
  const label = state.solo ? "やめる" : "退出";
  const b = el(`<button class="leave-btn" title="${state.solo ? "この事件をやめて事件ファイル一覧へ" : "部屋を出てタイトルへ"}">${label}</button>`);
  let armed = 0;
  b.addEventListener("click", () => {
    if (state.phase.kind === "finale" || Date.now() - armed < 3000) {
      leaveRoom(state.solo ? "cases" : "title");
      return;
    }
    armed = Date.now();
    b.textContent = "もう一度押すと抜けます";
    b.classList.add("armed");
    window.setTimeout(() => {
      if (!b.isConnected) return;
      b.textContent = label;
      b.classList.remove("armed");
    }, 3000);
  });
  return b;
}

function finaleActions(): HTMLElement {
  if (state.solo) {
    const def = state.solo;
    const root = el(`<div class="finale-actions"><button class="retry primary">もう一度この事件に挑む</button><button class="to-cases">事件ファイル一覧へ</button></div>`);
    root.querySelector(".retry")!.addEventListener("click", () => startSolo(def));
    root.querySelector(".to-cases")!.addEventListener("click", () => leaveRoom("cases"));
    return root;
  }
  const root = el(`<div class="finale-actions">${
    me()?.isHost ? `<button class="rematch primary">もう一度遊ぶ</button>` : `<p class="muted">ホストが次のゲームを始めるのを待っています</p>`
  }<button class="leave">タイトルへ戻る</button></div>`);
  root.querySelector(".rematch")?.addEventListener("click", () => state.conn?.send({ t: "rematch" }));
  root.querySelector(".leave")!.addEventListener("click", () => leaveRoom("title"));
  return root;
}

function soloVerdict(f: FinaleResult): string {
  if (!state.solo) return "";
  const mine = f.accusations.find((a) => a.playerId === state.myId);
  const solved = mine?.guestId === f.culpritId;
  const stars = Number(solved) + Number(mine?.treasureId === f.treasureId) + Number(f.finalScores[0]?.playerId === state.myId);
  saveProgress(state.solo.id, { solved, stars });
  return `<div class="verdict ${solved ? "ok" : "ng"}">${solved ? "事件解決!" : "怪盗に逃げられた…"} <span class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span>
    <p class="small muted">★は 犯人を当てる / 盗品を当てる / 総合1位 で1つずつ。${solved ? "次の事件ファイルが開きました。" : "犯人を当てると次の事件ファイルが開きます。"}</p></div>`;
}

function finaleScreen(): HTMLElement {
  const f = state.finale;
  if (!f) return el(`<p class="muted">結末を待っています…</p>`);
  const culprit = state.guests.find((g) => g.id === f.culpritId)!;
  const treasure = state.treasures.find((t) => t.id === f.treasureId)!;
  const winner = f.finalScores[0];
  sfx("reveal");
  const accRows = f.accusations
    .map((a) => {
      const g = state.guests.find((x) => x.id === a.guestId);
      const t = state.treasures.find((x) => x.id === a.treasureId);
      return `<tr><td class="who-cell">${faceOf(a.playerId, 26)}${esc(a.name)}</td><td class="${a.guestId === f.culpritId ? "hit" : "miss"}">${g ? esc(g.name) : "(告発なし)"}</td>
        <td class="${a.treasureId === f.treasureId ? "hit" : "miss"}">${t ? esc(t.name) : "-"}</td><td>+${a.points}${a.early ? `<br/><small class="early-tag">捜査${a.early}で早期告発${a.bonus ? ` (+${a.bonus})` : ""}</small>` : ""}</td></tr>`;
    })
    .join("");
  // 1枚目: 正体と名探偵 / 2枚目: 答え合わせ / 3枚目: 名場面と得点 / 4枚目: みんなの手帳
  const p1 = pageEl(`<div class="reveal"><div class="culprit-art">${guestSvg(culprit, 130)}</div><div><p class="culprit-name">怪盗の正体は <strong>${esc(culprit.name)}</strong></p>
      <p class="stolen">${treasureSvg(treasure.id, 40)}盗まれたのは「${esc(treasure.name)}」</p></div></div>
    ${winner ? `<p class="winner">${faceOf(winner.playerId, 56, "winner-face")}名探偵は ${esc(winner.name)}!<span class="winner-score">${winner.score}点</span></p>` : ""}
    ${soloVerdict(f)}`);
  const p2 = pageEl(`<table class="ranking"><thead><tr><th>探偵</th><th>告発した人物</th><th>盗品</th><th>点</th></tr></thead><tbody>${accRows}</tbody></table>
    ${
      f.insider
        ? `<div class="insider-result"><p>内通者は <b>${esc(f.insider.name)}</b> でした(探偵が怪盗を外した分 +${f.insider.points}点)</p>
      <ul>${f.insider.votes.map((v) => `<li>${esc(v.name)} → ${v.target ? esc(state.players.find((p) => p.id === v.target)?.name ?? "?") : "(投票なし)"} ${v.correct ? `<b class="hit">的中 +${INSIDER_VOTE_POINTS}</b>` : ""}</li>`).join("")}</ul></div>`
        : ""
    }`);
  const p3 = pageEl(`${
    f.highlights?.length
      ? `<div class="highlights">${f.highlights.map((h) => `<div class="hl"><div class="hl-title">${esc(h.title)}</div><div class="hl-name">${esc(h.name)}</div><div class="hl-detail small">${esc(h.detail)}</div></div>`).join("")}</div>`
      : ""
  }
    <h3>最終得点</h3>
    <ol class="final-scores">${f.finalScores.map((s) => `<li>${faceOf(s.playerId, 30)}${titleBadge(state.players.find((p) => p.id === s.playerId)?.title)}${esc(s.name)} <b>${s.score}点</b></li>`).join("")}</ol>`);
  const pages = [
    { label: "正体", body: p1 },
    { label: "答え合わせ", body: p2 },
    { label: "名場面と得点", body: p3 },
  ];
  const books = notebooksPage(f);
  if (books) pages.push({ label: "みんなの手帳", body: books });
  const root = el(`<div class="finale">${ornateTitle("UNMASKED", "仮面の下の素顔")}</div>`);
  // 「もう一度」などのボタンは、どのページでも下に出す
  root.append(pager(pages, { footer: finaleActions(), className: "finale-pager" }));
  if (!judged.has(f) && !alreadyJudged(f)) {
    judged.add(f);
    const fresh = judgeFinale({
      myId: state.myId ?? "",
      myName: me()?.name ?? "",
      finale: f,
      roundsSolved: state.solvedRounds.size,
      totalRounds: 4,
      soloProgress: state.solo ? loadProgress() : undefined,
    });
    if (fresh.length) window.setTimeout(() => showAchievementToast(fresh), state.solo ? 6500 : 4500);
  }
  if (!unmaskPlayed.has(f)) {
    unmaskPlayed.add(f);
    root.append(unmaskShow(culprit, treasure));
  }
  return root;
}

const unmaskPlayed = new WeakSet<FinaleResult>();
const judged = new WeakSet<FinaleResult>();

/**
 * 同じ試合を二度数えないための印(入り直すと結末が送り直されるため)。
 * 対戦の部屋だけ端末に覚えておく(1人モードは結末が送り直されない)
 */
function alreadyJudged(f: FinaleResult): boolean {
  if (state.solo) return false;
  const key = `${state.code}|${f.culpritId}|${f.treasureId}|${f.finalScores.map((s) => `${s.playerId}:${s.score}`).join(",")}`;
  let seen: string[] = [];
  try {
    seen = JSON.parse(localStorage.getItem("km.judged") ?? "[]");
  } catch {}
  if (seen.includes(key)) return true;
  localStorage.setItem("km.judged", JSON.stringify([...seen, key].slice(-30)));
  return false;
}

/** 新しく取った実績を右下に出す */
function showAchievementToast(list: AchievementDef[]) {
  const t = el(`<div class="ach-toast"><div class="ach-head">実績解除!</div>${list
    .map((a) => `<div class="ach-item"><b>《${esc(a.name)}》</b><small>${esc(a.desc)}</small></div>`)
    .join("")}<div class="small muted">タイトルの「実績と称号」で称号に選べます</div></div>`);
  document.body.append(t);
  sfx("correct");
  window.setTimeout(() => {
    t.classList.add("out");
    window.setTimeout(() => t.remove(), 500);
  }, 7000);
}

/** 結末の「みんなの手帳」: 誰がどの手がかりを持っていたか、うわさ・メモが本当だったか。1人ずつ切り替えて見る */
function notebooksPage(f: FinaleResult): HTMLElement | null {
  const books = (f.notebooks ?? []).filter((b) => b.clues.length > 0);
  if (books.length === 0) return null;
  const page = pageEl(`<p class="page-lead small">うわさ話とメモが本当だったか、嘘だったかが分かります。</p>
    <div class="book-tabs">${books.map((b, i) => `<button class="book-tab ${i === 0 ? "on" : ""}" data-i="${i}">${esc(b.name)}</button>`).join("")}</div>
    <div class="book"></div>`);
  const box = page.querySelector<HTMLElement>(".book")!;
  const show = (i: number) => {
    box.innerHTML = `<ol>${books[i].clues
      .map(
        (c) => `<li class="clue-${c.kind}"><span class="tag">${CLUE_LABEL[c.kind]}</span>${decorateTraits(withFaces(c.text, state.guests, 18))}${
          c.truth === undefined ? "" : c.truth ? ` <b class="truth ok">本当</b>` : ` <b class="truth lie">嘘</b>`
        }</li>`,
      )
      .join("")}</ol>`;
    page.querySelectorAll(".book-tab").forEach((x, j) => x.classList.toggle("on", j === i));
  };
  page.querySelectorAll<HTMLButtonElement>(".book-tab").forEach((b) => b.addEventListener("click", () => show(Number(b.dataset.i))));
  show(0);
  return page;
}

/** CPUライバルのつぶやきを画面の左下に吹き出しで出す */
function showChatter(name: string, text: string) {
  let stack = document.querySelector<HTMLElement>(".chatter-stack");
  if (!stack) {
    stack = el(`<div class="chatter-stack"></div>`);
    document.body.append(stack);
  }
  const face = state.players.find((p) => p.name === name)?.avatar;
  const b = el(`<div class="chatter">${face !== undefined ? avatarHtml(face, 30) : ""}<b>${esc(name)}</b>${withFaces(text, state.guests, 20)}</div>`);
  stack.append(b);
  while (stack.children.length > 2) stack.firstElementChild?.remove();
  window.setTimeout(() => {
    b.classList.add("out");
    window.setTimeout(() => b.remove(), 400);
  }, 6500);
}

/** 正体を明かす演出: 影になった招待客をスポットライトが渡り歩き、怪盗で止まって仮面が外れる */
function unmaskShow(culprit: Guest, treasure: Treasure): HTMLElement {
  const guests = state.guests;
  const ov = el(`<div class="unmask-show">
    <p class="us-lead">怪盗の正体は……</p>
    <div class="us-row">${guests.map((g) => `<div class="us-guest" data-id="${g.id}">${guestSvg(g, 96)}</div>`).join("")}</div>
    <div class="us-final"><div class="us-art"><div class="us-fig">${guestSvg(culprit, 220)}</div>
      <svg class="us-mask" style="top:${culprit.height === "tall" ? 9 : 25}%" viewBox="0 0 60 24"><path d="M2 8 Q14 0 26 7 Q30 9 34 7 Q46 0 58 8 Q56 20 42 19 Q34 18 30 13 Q26 18 18 19 Q4 20 2 8 Z" fill="${MASK_COLOR[culprit.mask]}" stroke="#140d1c" stroke-width="1.5"/>
      <ellipse cx="17" cy="11" rx="5" ry="3" fill="#140d1c"/><ellipse cx="43" cy="11" rx="5" ry="3" fill="#140d1c"/></svg></div>
      <p class="us-name">${esc(culprit.name)}</p>
      <p class="us-stolen">${treasureSvg(treasure.id, 36)}盗まれたのは「${esc(treasure.name)}」</p></div>
    <p class="us-skip small">クリックで飛ばす</p>
  </div>`);
  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const close = () => {
    timers.forEach(clearTimeout);
    ov.classList.add("out");
    window.setTimeout(() => ov.remove(), 400);
  };
  ov.addEventListener("click", close);
  // スポットライトの移動: だんだん遅くなって怪盗で止まる
  const cells = [...ov.querySelectorAll<HTMLElement>(".us-guest")];
  const target = guests.findIndex((g) => g.id === culprit.id);
  const hops = 10 + ((target - 10 + cells.length * 4) % cells.length); // 最後が target になる歩数
  let t = 700;
  for (let i = 0; i <= hops; i++) {
    const idx = i % cells.length;
    at(t, () => {
      cells.forEach((c, j) => c.classList.toggle("lit", j === idx));
      sfx("tick");
    });
    t += 90 + i * i * 2.2;
  }
  at(t + 500, () => {
    ov.classList.add("final");
    sfx("reveal");
  });
  at(t + 1500, () => ov.classList.add("unmasked"));
  at(t + 5200, close);
  return ov;
}

void loadAssets().finally(render);
