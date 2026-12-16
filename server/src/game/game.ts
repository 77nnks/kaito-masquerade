// 部屋1つ分のゲーム進行。通信やタイマーは外から渡すので、Durable Objectなしでもテストできる。
import type {
  ClientMsg,
  Clue,
  ClueKind,
  Difficulty,
  FinaleResult,
  AskedQuestion,
  MinigameKind,
  NextPick,
  Phase,
  PlayerInfo,
  Puzzle,
  RoundRanking,
  ServerMsg,
} from "../../../shared/src/protocol";
import { AVATAR_COUNT, EARLY_BONUS, INSIDER_MIN_PLAYERS, MINIGAME_LABEL, INSIDER_PER_MISS, INSIDER_VOTE_POINTS, LEVEL_SCHEDULE } from "../../../shared/src/protocol";
import { ACHIEVEMENT_IDS } from "../../../shared/src/achievements";
import { accuseLine, earlyLine, roundLine } from "./chatter";
import type { CaseRules } from "../../../shared/src/cases";
import {
  type CaseFile,
  type Knowledge,
  type Question,
  CARD_COUNTS,
  answerQuestion,
  changeMasks,
  generateCase,
  makeClue,
  makeEventClue,
  makeNotice,
  makeQuestions,
  newKnowledge,
  pickQuestion,
  questionText,
  startMaskHistory,
} from "./case";
import { type Generated, checkAnswer, generatePuzzle } from "./minigames";
import { type Rng, shuffle } from "./rng";

export interface GameIO {
  send(playerId: string, msg: ServerMsg): void;
  now(): number;
  setTimer(ms: number, fn: () => void): () => void; // 戻り値で取り消し
  rng: Rng;
  newId(): string;
}

export interface Timings {
  introMs: number;
  minigameMs: number;
  roundResultMs: number;
  accusationMs: number;
  wrongPenaltyMs: number;
}

export const DEFAULT_TIMINGS: Timings = {
  // 開幕は予告状・招待客・捜査の流れの3ページを読む時間。時計は出さず、全員が準備OKで進む。
  // 人間が1人(1人モード)なら時間制限なし。2人以上のときだけ、席を外した人で止まらないよう、この時間で打ち切る
  introMs: 180_000,
  minigameMs: 90_000,
  roundResultMs: 30_000, // 手がかりを教え合う時間。全員が準備OKなら早めに進む
  accusationMs: 90_000,
  wrongPenaltyMs: 5_000,
};

export const MAX_PLAYERS = 4;
export const ALL_MINIGAMES: MinigameKind[] = [
  "testimony",
  "fingerprint",
  "cipher",
  "camera",
  "safe",
  "footprints",
  "wiring",
  "seating",
  "clock",
  "password",
  "spotdiff",
  "missing",
  "gems",
  "jigsaw",
  "shadow",
  "perfume",
  "seal",
  "dance",
  "coins",
];
export const ROUNDS_PER_GAME = 4; // 19本の中から毎回ちがう4本を選ぶ
/** 文章を読んで解くミニゲーム。1ゲームに1本までにする */
export const TEXT_MINIGAMES: MinigameKind[] = ["testimony", "seating", "clock", "cipher"];

/** 4本を選ぶ。文章を読むものは1本まで */
/** 捜査1に出してよい、ルールが一目で分かるミニゲーム */
export const EASY_START: MinigameKind[] = ["gems", "shadow", "spotdiff", "missing", "fingerprint", "footprints", "dance", "coins"];

export function pickRounds(rng: Rng, all: MinigameKind[] = ALL_MINIGAMES): MinigameKind[] {
  const out: MinigameKind[] = [];
  let text = 0;
  for (const g of shuffle(rng, all)) {
    if (out.length >= ROUNDS_PER_GAME) break;
    if (TEXT_MINIGAMES.includes(g)) {
      if (text >= 1) continue;
      text++;
    }
    out.push(g);
  }
  // 捜査1は、見てすぐやることが分かるミニゲームにする(初めての人がつまずかないように)
  if (out.length > 0 && !EASY_START.includes(out[0])) {
    const i = out.findIndex((g) => EASY_START.includes(g));
    if (i > 0) [out[0], out[i]] = [out[i], out[0]];
    else {
      const pool = EASY_START.filter((g) => all.includes(g) && !out.includes(g));
      if (pool.length > 0) out[0] = pool[Math.floor(rng() * pool.length)];
    }
  }
  return out;
}
/** 最後の1人になったときの残り時間 */
export const LAST_SPURT_MS = 20_000;
/** ミニゲームの説明を読み終えて全員がそろってから、問題が開くまでの 3・2・1 */
export const COUNTDOWN_MS = 3_000;
/** 2人以上のとき、説明を読み終えない人がいても、この時間で打ち切って始める(席を外した人で止まらないように) */
export const BRIEFING_MAX_MS = 120_000;
const RANK_POINTS = [3, 2, 1, 0]; // ミニゲームの順位点(仮)
const SCORE_CULPRIT = 10;
const SCORE_TREASURE = 5;

interface Player {
  id: string;
  name: string;
  connected: boolean;
  joinedAt: number;
  score: number;
  clues: Clue[];
  knowledge: Knowledge;
  cpu?: { skill: number }; // 1人モードのライバル探偵(0～1、高いほど速く正確)
  avatar: number;
  title?: string;
  /** 捜査結果の画面で、まだ選んでいない質問カード */
  pendingCards?: { round: number; kind: ClueKind; questions: Question[] };
  /** 最後に送った捜査結果(結果の画面で入り直したときに送り直す) */
  lastResult?: Extract<ServerMsg, { t: "roundResult" }>;
}

interface Submission {
  solved: boolean;
  timeMs: number;
  penaltyMs: number;
  gaveUp?: boolean; // 諦めた(時間切れと同じ扱い)
}

/** 解いたか諦めたかで、もうこのラウンドを待たなくてよい */
const finished = (s: Submission | undefined) => !!s && (s.solved || !!s.gaveUp);

const EVENT_AFTER_ROUND = 2;

export class Game {
  private players = new Map<string, Player>();
  private phase: Phase = { kind: "lobby" };
  private caseFile: CaseFile | null = null;
  private puzzle: Puzzle | null = null;
  private answer: number | string | null = null;
  private submissions = new Map<string, Submission>();
  private accusations = new Map<string, { guestId: number; treasureId: number }>();
  /** 早期告発(捜査結果の画面で、最後を待たずに告発したもの) */
  private early = new Map<string, { guestId: number; treasureId: number; round: number }>();
  /** そのラウンドにメモを渡したか(プレイヤーID → ラウンド) */
  private tipsSent = new Map<string, number>();
  /** 内通者モード(部屋主が選ぶ)と、選ばれた内通者 */
  private insiderMode = false;
  private insiderId: string | null = null;
  private votes = new Map<string, string>();
  /** 名場面用: いちばん速い解明 */
  private fastest: { playerId: string; ms: number; game: MinigameKind } | null = null;
  private lastFinale: FinaleResult | null = null;
  private cancelTimer: (() => void) | null = null;
  private pendingNext: (() => void) | null = null;
  private ready = new Set<string>();
  private rounds: MinigameKind[] = [];
  private difficulty: Difficulty = "normal";
  private gen: Generated<Puzzle> | null = null;
  private cpuTimers: (() => void)[] = [];
  private cpuPlan: { cpu: Player; t: number; answer: number | string }[] = [];
  private flushing = false;
  /** ミニゲームが始まった時刻(3・2・1 の後。CPUの解答時間はここから数える)と、一時停止を始めた時刻 */
  private startedAt = 0;
  private pausedAt: number | null = null;
  private rules: CaseRules = {};

  constructor(
    readonly roomCode: string,
    private io: GameIO,
    private timings: Timings = DEFAULT_TIMINGS,
  ) {}

  /** CPUのつぶやきを人間の全員に送る */
  private chatter(cpu: Player, text: string) {
    for (const p of this.players.values()) if (p.connected && !p.cpu) this.send(p.id, { t: "chatter", name: cpu.name, text });
  }

  private send(playerId: string, msg: ServerMsg) {
    if (this.players.get(playerId)?.cpu) return;
    this.io.send(playerId, msg);
  }

  // ---- 接続 ----

  /** hello を受けたときに呼ぶ。参加できたらプレイヤーIDを返す。送信の準備ができたら resendState を呼ぶこと */
  join(name: string, requestedId?: string, avatar?: number, title?: string): string | { error: string } {
    const trimmed = name.trim().slice(0, 16) || "名無しの探偵";
    const face = validAvatar(avatar);
    const badge = typeof title === "string" && ACHIEVEMENT_IDS.has(title) ? title : undefined;
    if (requestedId && this.players.has(requestedId)) {
      const p = this.players.get(requestedId)!;
      p.connected = true;
      p.name = trimmed;
      if (face !== null) p.avatar = face;
      p.title = badge;
      return p.id;
    }
    if (this.phase.kind !== "lobby") {
      // 途中で抜けた人が同じ名前で入り直したら、その席に戻す
      const back = [...this.players.values()].find((p) => !p.connected && !p.cpu && p.name === trimmed);
      if (back) {
        back.connected = true;
        return back.id;
      }
      return { error: "この部屋はもうゲームが始まっています(途中で抜けた人は、同じ名前で入り直すと戻れます)" };
    }
    if (this.players.size >= MAX_PLAYERS) return { error: `この部屋は満員です(最大${MAX_PLAYERS}人)` };
    const p: Player = {
      id: this.io.newId(),
      name: trimmed,
      connected: true,
      joinedAt: this.io.now(),
      score: 0,
      clues: [],
      knowledge: newKnowledge(),
      avatar: face ?? this.freeAvatar(),
      title: badge,
    };
    this.players.set(p.id, p);
    return p.id;
  }

  /** 参加・再接続した人に現在の状態を送り、全員に部屋の状態を配る */
  resendState(playerId: string) {
    const p = this.players.get(playerId);
    if (!p) return;
    this.send(p.id, { t: "welcome", playerId: p.id, roomCode: this.roomCode });
    this.broadcastRoom();
    if (p.clues.length > 0) this.send(p.id, { t: "clues", clues: p.clues });
    if (p.id === this.insiderId && this.phase.kind !== "lobby") this.sendRole();
    if (this.phase.kind === "minigame" && this.puzzle) {
      this.send(p.id, { t: "puzzle", round: this.phase.round, puzzle: this.puzzle });
    }
    // 捜査結果の画面で入り直したら、結果(選んでいない質問カード、選んだ答え)を送り直す
    const ph = this.phase;
    if (ph.kind === "roundResult" && p.lastResult?.round === ph.round) {
      this.send(p.id, p.lastResult);
      const answered = p.clues.find((cl) => cl.round === ph.round && (cl.kind === "decisive" || cl.kind === "witness"));
      if (!p.lastResult.clue && !p.pendingCards && answered) this.send(p.id, { t: "cardAnswer", round: p.lastResult.round, clue: answered });
    }
    if (this.phase.kind === "finale" && this.lastFinale) this.send(p.id, { t: "finale", result: this.lastFinale });
  }

  leave(playerId: string) {
    const p = this.players.get(playerId);
    if (!p) return;
    if (this.phase.kind === "lobby") this.players.delete(playerId);
    else p.connected = false;
    this.broadcastRoom();
    this.checkEarlyEnd();
  }

  /** 1人モード用: CPUのライバル探偵を加える(待合室でのみ) */
  addCpu(name: string, skill: number): string | null {
    if (this.phase.kind !== "lobby" || this.players.size >= MAX_PLAYERS) return null;
    const id = this.io.newId();
    this.players.set(id, {
      id,
      name,
      connected: true,
      joinedAt: this.io.now() + 1_000_000, // ホストにはならない
      score: 0,
      clues: [],
      knowledge: newKnowledge(),
      cpu: { skill: Math.max(0, Math.min(1, skill)) },
      avatar: this.freeAvatar(),
    });
    this.broadcastRoom();
    return id;
  }

  /** まだ誰も使っていない顔(全部使われていれば乱数で選ぶ) */
  private freeAvatar(): number {
    const used = new Set([...this.players.values()].map((p) => p.avatar));
    const free = [...Array(AVATAR_COUNT).keys()].filter((i) => !used.has(i));
    const pool = free.length ? free : [...Array(AVATAR_COUNT).keys()];
    return pool[Math.floor(this.io.rng() * pool.length)];
  }

  private cpus(): Player[] {
    return [...this.players.values()].filter((p) => p.cpu);
  }

  private afterCpu(ms: number, fn: () => void) {
    this.cpuTimers.push(this.io.setTimer(ms, fn));
  }

  get playerCount(): number {
    return [...this.players.values()].filter((p) => p.connected).length;
  }

  private hostId(): string | null {
    const ps = [...this.players.values()].filter((p) => p.connected && !p.cpu).sort((a, b) => a.joinedAt - b.joinedAt);
    return ps[0]?.id ?? null;
  }

  // ---- メッセージ ----

  handle(playerId: string, msg: ClientMsg) {
    const p = this.players.get(playerId);
    if (!p) return;
    switch (msg.t) {
      case "start":
        if (this.phase.kind !== "lobby" || playerId !== this.hostId()) return;
        if (msg.difficulty && msg.difficulty in LEVEL_SCHEDULE) this.difficulty = msg.difficulty;
        this.startGame();
        break;
      case "settings":
        if (this.phase.kind !== "lobby" || playerId !== this.hostId()) return;
        if (msg.difficulty && msg.difficulty in LEVEL_SCHEDULE) this.difficulty = msg.difficulty;
        if (typeof msg.insider === "boolean") this.insiderMode = msg.insider;
        this.broadcastRoom();
        break;
      case "rematch":
        if (this.phase.kind !== "finale" || playerId !== this.hostId()) return;
        this.resetToLobby();
        break;
      case "answer":
        this.onAnswer(p, msg.round, msg.answer, msg.elapsedMs);
        break;
      case "giveUp":
        this.onGiveUp(p, msg.round);
        break;
      case "pause":
        this.setPaused(p, !!msg.on);
        break;
      case "tip":
        this.sendTip(p, msg.to, msg.guestId);
        break;
      case "askCard":
        this.askCard(p, msg.round, msg.index);
        break;
      case "pickNext":
        this.pickNext(p, msg.round, msg.game);
        break;
      case "accuse":
        if (!this.caseFile) return;
        if (!this.caseFile.guests.some((g) => g.id === msg.guestId)) return;
        if (!this.caseFile.treasures.some((t) => t.id === msg.treasureId)) return;
        if (this.phase.kind === "roundResult" && this.phase.round < this.phase.totalRounds) {
          this.earlyAccuse(p, msg.guestId, msg.treasureId);
          return;
        }
        if (this.phase.kind !== "accusation" || this.early.has(p.id) || p.id === this.insiderId) return;
        this.accusations.set(p.id, { guestId: msg.guestId, treasureId: msg.treasureId });
        if (this.insiderId && msg.insiderVote && msg.insiderVote !== p.id && this.players.has(msg.insiderVote)) this.votes.set(p.id, msg.insiderVote);
        this.broadcastRoom();
        this.checkEarlyEnd();
        break;
      case "ready":
        if (!this.waitsForReady()) return;
        this.ready.add(p.id);
        this.broadcastRoom();
        this.checkEarlyEnd();
        break;
      case "hello":
        break;
    }
  }

  // ---- 進行 ----

  private setPhase(phase: Phase, durationMs: number | null, next: (() => void) | null) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cpuTimers.forEach((c) => c());
    this.cpuTimers = [];
    this.phase = phase;
    this.ready.clear();
    this.pausedAt = null;
    // CPUはいつでも準備OK
    if (this.waitsForReady()) this.cpus().forEach((p) => this.ready.add(p.id));
    this.pendingNext = next;
    if (durationMs !== null && next) this.cancelTimer = this.io.setTimer(durationMs, next);
    this.broadcastRoom();
  }

  /** 1人モードの事件ファイルの特別ルール(待合室でのみ変えられる) */
  setRules(rules: CaseRules) {
    if (this.phase.kind === "lobby") this.rules = { ...rules };
  }

  /** 「準備OK」を待つ画面か(開幕・ミニゲームの説明・捜査結果) */
  private waitsForReady(): boolean {
    const ph = this.phase;
    return ph.kind === "intro" || ph.kind === "roundResult" || (ph.kind === "minigame" && !!ph.briefing);
  }

  /** つながっている人間が1人だけ(1人モード)なら、説明を読む時間に上限を付けない */
  private readingCap(ms: number): number | null {
    const humans = [...this.players.values()].filter((p) => p.connected && !p.cpu);
    return humans.length <= 1 ? null : ms;
  }

  private get minigameMs(): number {
    return this.rules.minigameMs ?? this.timings.minigameMs;
  }

  private startGame() {
    this.caseFile = generateCase(this.io.rng);
    if (this.rules.disguise) startMaskHistory(this.caseFile);
    this.rounds = pickRounds(this.io.rng, this.rules.pictureOnly ? ALL_MINIGAMES.filter((g) => !TEXT_MINIGAMES.includes(g)) : ALL_MINIGAMES);
    for (const p of this.players.values()) {
      p.score = 0;
      p.clues = [];
      p.knowledge = newKnowledge();
      p.pendingCards = undefined;
      p.lastResult = undefined;
    }
    this.lastFinale = null;
    this.accusations.clear();
    this.early.clear();
    this.tipsSent.clear();
    this.votes.clear();
    this.fastest = null;
    // 内通者モード: 人間が3人以上いるときだけ、人間の中から1人を選ぶ
    const humans = [...this.players.values()].filter((p) => !p.cpu && p.connected);
    this.insiderId = this.insiderMode && humans.length >= INSIDER_MIN_PLAYERS ? humans[Math.floor(this.io.rng() * humans.length)].id : null;
    const notice = makeNotice(this.io.rng, this.caseFile);
    for (const p of this.players.values()) {
      p.clues = [notice];
      notice.clearsTreasure?.forEach((id) => p.knowledge.eliminatedTreasures.add(id));
    }
    // 開幕は説明を読む画面なので時計を出さない(endsAt: 0)。全員が準備OKで進む
    this.setPhase({ kind: "intro", endsAt: 0, notice: notice.text }, this.readingCap(this.timings.introMs), () => this.startRound(1));
    for (const p of this.players.values()) if (!p.cpu) this.send(p.id, { t: "clues", clues: p.clues });
    this.sendRole();
  }

  private startRound(round: number) {
    if (!this.caseFile) return;
    const game = this.rounds[round - 1];
    const rng = this.io.rng;
    if (this.rules.disguise && round > 1) changeMasks(rng, this.caseFile);
    const guests = this.caseFile.guests;
    const schedule = LEVEL_SCHEDULE[this.difficulty];
    const level = schedule[Math.min(round, schedule.length) - 1];
    const gen = generatePuzzle(game, rng, guests, level, this.caseFile.culpritId);
    this.puzzle = gen.puzzle;
    this.answer = gen.answer;
    this.gen = gen;
    this.submissions.clear();
    // 問題を先に送ってから場面を切り替える(画面が「問題待ち」を挟まないように)
    for (const p of this.players.values()) {
      if (p.connected) this.send(p.id, { t: "puzzle", round, puzzle: gen.puzzle });
    }
    // まず説明の画面(briefing)。時間はまだ進めない。全員が「始める」を押したら beginMinigame
    this.cpuPlan = [];
    this.setPhase(
      { kind: "minigame", round, totalRounds: this.rounds.length, game, level, endsAt: 0, briefing: true },
      this.readingCap(BRIEFING_MAX_MS),
      () => this.beginMinigame(),
    );
  }

  /** 全員が説明を読み終えた。3・2・1 のあとに問題が開き、そこから制限時間が進む(全員同じサーバー時刻で始まる) */
  private beginMinigame() {
    const ph = this.phase;
    if (ph.kind !== "minigame" || !ph.briefing) return;
    const round = ph.round;
    const gen = this.gen!;
    const startsAt = this.io.now() + COUNTDOWN_MS;
    this.startedAt = startsAt;
    const { briefing: _b, ...rest } = ph;
    this.setPhase({ ...rest, startsAt, endsAt: startsAt + this.minigameMs }, COUNTDOWN_MS + this.minigameMs, () => this.endRound());
    for (const cpu of this.cpus()) {
      // うまい探偵ほど速く、まちがえにくい。たまに時間切れになる
      const skill = cpu.cpu!.skill;
      if (this.io.rng() < 0.25 * (1 - skill)) continue;
      const base = 60_000 - 45_000 * skill;
      const t = Math.round(base * (0.7 + this.io.rng() * 0.6));
      const answer = gen.answer;
      if (t < this.minigameMs) {
        this.cpuPlan.push({ cpu, t, answer });
        this.afterCpu(COUNTDOWN_MS + t, () => {
          this.onAnswer(cpu, round, answer, t);
        });
      }
    }
  }

  private onAnswer(p: Player, round: number, given: number | string, elapsedMs: number) {
    if (this.phase.kind !== "minigame" || this.phase.briefing || this.phase.round !== round || this.answer === null) return;
    const sub = this.submissions.get(p.id) ?? { solved: false, timeMs: Infinity, penaltyMs: 0 };
    if (sub.solved || sub.gaveUp) return;
    const gen = this.gen;
    const correct = gen?.check ? gen.check(given) : checkAnswer(this.answer, given);
    if (correct) {
      sub.solved = true;
      // 時間は各自のPCで測った値を信用する(身内用なので不正対策はしない)
      const safeElapsed = Math.max(0, Math.min(Number(elapsedMs) || 0, this.minigameMs));
      sub.timeMs = safeElapsed + sub.penaltyMs;
      this.submissions.set(p.id, sub);
      this.send(p.id, { t: "answerResult", correct: true, penaltyMs: sub.penaltyMs });
      this.broadcastRoom(); // 誰が解いたかを上の帯に出す
      this.checkEarlyEnd();
      this.maybeLastSpurt();
    } else {
      sub.penaltyMs += gen?.wrongPenaltyMs ?? this.timings.wrongPenaltyMs;
      this.submissions.set(p.id, sub);
      const feedback = gen?.feedback?.(given);
      this.send(p.id, { t: "answerResult", correct: false, penaltyMs: sub.penaltyMs, ...(feedback ? { feedback } : {}) });
    }
  }

  /** 諦める: 時間切れと同じ扱い(得点なし・うわさ話)。全員が解くか諦めると早く終わる */
  private onGiveUp(p: Player, round: number) {
    if (this.phase.kind !== "minigame" || this.phase.briefing || this.phase.round !== round) return;
    const sub = this.submissions.get(p.id) ?? { solved: false, timeMs: Infinity, penaltyMs: 0 };
    if (sub.solved || sub.gaveUp) return;
    sub.gaveUp = true;
    this.submissions.set(p.id, sub);
    this.broadcastRoom();
    // 諦めただけでは、まだ解いている人の残り時間は縮めない
    this.checkEarlyEnd();
  }

  /**
   * 人間が全員解いたら(または諦めたら)、CPUを待たずに早送りする(1人モードの待ち時間をなくす)。
   * CPUの解答時間は最初に決めてあるので、順位は待った場合と同じになる。
   */
  private fastForwardCpus(): boolean {
    if (this.phase.kind !== "minigame" || this.flushing) return false;
    const humans = [...this.players.values()].filter((p) => p.connected && !p.cpu);
    if (humans.length === 0 || !humans.every((p) => finished(this.submissions.get(p.id)))) return false;
    if (this.cpus().length === 0) return false;
    const round = this.phase.round;
    this.flushing = true;
    this.cpuTimers.forEach((c) => c());
    this.cpuTimers = [];
    for (const { cpu, t, answer } of this.cpuPlan) this.onAnswer(cpu, round, answer, t);
    this.cpuPlan = [];
    this.flushing = false;
    if (this.phase.kind === "minigame") this.endRound();
    return true;
  }

  /**
   * 一時停止(遊び中に「遊び方」を開いたとき)。ほかの人を待たせないよう、人間が1人(1人モード)のときだけ。
   * 止めている間は締め切りもCPUの解答も進まない。
   */
  private setPaused(p: Player, on: boolean) {
    const ph = this.phase;
    if (ph.kind !== "minigame" || ph.briefing || p.cpu || this.readingCap(1) !== null) return;
    const now = this.io.now();
    if (on) {
      // 3・2・1 の間はまだ始まっていないので止めない
      if (this.pausedAt !== null || now < this.startedAt || finished(this.submissions.get(p.id))) return;
      this.pausedAt = now;
      this.cancelTimer?.();
      this.cancelTimer = null;
      this.cpuTimers.forEach((c) => c());
      this.cpuTimers = [];
      this.phase = { ...ph, pausedLeft: Math.max(0, ph.endsAt - now) };
    } else {
      if (this.pausedAt === null) return;
      const paused = now - this.pausedAt;
      this.pausedAt = null;
      this.startedAt += paused;
      const left = ph.pausedLeft ?? Math.max(0, ph.endsAt - now);
      const { pausedLeft: _p, ...rest } = ph;
      this.phase = { ...rest, endsAt: now + left, ...(rest.startsAt ? { startsAt: rest.startsAt + paused } : {}) };
      this.cancelTimer = this.io.setTimer(left, () => this.endRound());
      const round = ph.round;
      for (const { cpu, t, answer } of this.cpuPlan) {
        if (finished(this.submissions.get(cpu.id))) continue;
        this.afterCpu(Math.max(0, this.startedAt + t - now), () => this.onAnswer(cpu, round, answer, t));
      }
    }
    this.broadcastRoom();
  }

  /** 2人以上で、まだ解いていないのが1人だけになったら、残り時間を縮める(待つ人の退屈を減らす) */
  private maybeLastSpurt() {
    const ph = this.phase;
    if (ph.kind !== "minigame" || ph.lastSpurt || ph.pausedLeft !== undefined) return;
    const active = [...this.players.values()].filter((p) => p.connected);
    if (active.length < 2) return;
    const left = active.filter((p) => !finished(this.submissions.get(p.id)));
    if (left.length !== 1 || left[0].cpu) return;
    const remain = ph.endsAt - this.io.now();
    const spurt = LAST_SPURT_MS;
    if (remain <= spurt) return;
    this.cancelTimer?.();
    this.phase = { ...ph, endsAt: this.io.now() + spurt, lastSpurt: true };
    this.cancelTimer = this.io.setTimer(spurt, () => this.endRound());
    this.broadcastRoom();
  }

  private checkEarlyEnd() {
    const active = [...this.players.values()].filter((p) => p.connected);
    if (active.length === 0) return;
    if (this.fastForwardCpus()) return;
    if (this.phase.kind === "minigame" && this.phase.briefing) {
      if (active.every((p) => this.ready.has(p.id))) this.pendingNext?.();
    } else if (this.phase.kind === "minigame" && active.every((p) => finished(this.submissions.get(p.id)))) this.endRound();
    else if (this.phase.kind === "accusation" && active.every((p) => this.accusations.has(p.id))) this.finish();
    else if (
      (this.phase.kind === "intro" || this.phase.kind === "roundResult") &&
      active.every((p) => this.ready.has(p.id))
    )
      this.pendingNext?.();
  }

  private endRound() {
    if (this.phase.kind !== "minigame" || !this.caseFile) return;
    const round = this.phase.round;
    const all = [...this.players.values()];
    const ranked = all
      .map((p) => ({ p, sub: this.submissions.get(p.id) ?? { solved: false, timeMs: Infinity, penaltyMs: 0 } }))
      .sort((a, b) => Number(b.sub.solved) - Number(a.sub.solved) || (a.sub.solved ? a.sub.timeMs - b.sub.timeMs : 0));

    for (const { p, sub } of ranked)
      if (sub.solved && (!this.fastest || sub.timeMs < this.fastest.ms)) this.fastest = { playerId: p.id, ms: sub.timeMs, game: this.rounds[round - 1] };
    const n = ranked.length;
    const ranking: RoundRanking[] = ranked.map(({ p, sub }, i) => {
      let kind: ClueKind;
      if (!sub.solved) kind = "rumor";
      else if (i === 0) kind = "decisive";
      else if (n >= 3 && i === n - 1) kind = "rumor"; // 3人以上のときだけ最下位はうわさ話
      else kind = "witness";
      // 練習の事件(tutorial)は嘘の手がかりを出さない。時間切れでも目撃証言にする
      if (kind === "rumor" && this.rules.tutorial) kind = "witness";
      const points = sub.solved ? RANK_POINTS[i] ?? 0 : 0;
      p.score += points;
      return { playerId: p.id, name: p.name, solved: sub.solved, ...(sub.gaveUp ? { gaveUp: true } : {}), timeMs: sub.timeMs, points, clueKind: kind };
    });

    // 試合のなかほど(2ラウンド目の後)に、全員へ同じ幕間の出来事
    const event = round === EVENT_AFTER_ROUND ? makeEventClue(this.io.rng, this.caseFile, round) : undefined;
    // 防犯カメラ・指紋照合・足跡をたどれを解いた人には、その夜の招待客についての「現場の手がかり」も付く
    const sceneInfo = this.gen?.scene;
    const scene: Clue | undefined = sceneInfo ? { kind: "scene", round, text: sceneInfo.text, clears: [sceneInfo.guestId] } : undefined;
    const asked: AskedQuestion[] = [];
    ranking.forEach((r, i) => {
      const p = this.players.get(r.playerId)!;
      const c = this.caseFile!;
      const opts = { disguise: this.rules.disguise };
      // 解いた人は質問カードを選ぶ(1位は特徴の質問3枚、2位はアリバイ2枚、それ以降は1枚)
      let clue: Clue | undefined;
      let questions: Question[] = [];
      // 現場の手がかりを先に手帳へ入れ、その人を聞くだけの無駄なカードが出ないようにする
      const mine = r.solved ? scene : undefined;
      if (mine) {
        p.clues.push(mine);
        mine.clears?.forEach((id) => p.knowledge.eliminatedGuests.add(id));
      }
      if (r.clueKind === "decisive" || r.clueKind === "witness") {
        const tier = r.clueKind === "decisive" ? "decisive" : "witness";
        questions = makeQuestions(this.io.rng, c, p.knowledge, tier, CARD_COUNTS[Math.min(i, CARD_COUNTS.length - 1)]);
      }
      if (questions.length === 0) clue = makeClue(this.io.rng, c, p.knowledge, r.clueKind, round, opts);
      else if (p.cpu) {
        const q = questions[pickQuestion(this.io.rng, c, p.knowledge, questions, p.cpu.skill)];
        clue = answerQuestion(this.io.rng, c, p.knowledge, q, r.clueKind, round, opts);
        asked.push({ playerId: p.id, text: questionText(c, q, round, opts) });
      } else p.pendingCards = { round, kind: r.clueKind, questions };
      if (clue) p.clues.push(clue);
      if (event) {
        p.clues.push(event);
        event.clears?.forEach((id) => p.knowledge.eliminatedGuests.add(id));
      }
      p.lastResult = {
        t: "roundResult",
        round,
        // Infinity は JSON にできないので -1 にする
        ranking: ranking.map((x) => ({ ...x, timeMs: Number.isFinite(x.timeMs) ? x.timeMs : -1 })),
        ...(clue ? { clue } : {}),
        ...(p.pendingCards ? { cards: questions.map((q) => ({ text: questionText(c, q, round, opts), tier: r.clueKind === "decisive" ? ("decisive" as const) : ("witness" as const) })) } : {}),
        ...(event ? { event } : {}),
        ...(mine ? { scene: mine } : {}),
      };
      if (p.connected) this.send(p.id, p.lastResult);
    });

    this.puzzle = null;
    this.answer = null;
    this.gen = null;
    const endsAt = this.io.now() + this.timings.roundResultMs;
    const go = round < this.rounds.length ? () => this.startRound(round + 1) : () => this.startAccusation();
    // 選ばなかった質問カードは、次へ進む前にサーバーが1枚選んで答える
    const next = () => {
      this.resolvePendingCards();
      go();
    };
    const nextPick = round < this.rounds.length ? this.makeNextPick(round, ranking) : undefined;
    this.setPhase({ kind: "roundResult", round, totalRounds: this.rounds.length, endsAt, asked, ...(nextPick ? { nextPick } : {}) }, this.timings.roundResultMs, next);
    // 選ぶ人がCPUなら、すぐにどちらかを選ぶ
    if (nextPick && this.players.get(nextPick.chooserId)?.cpu)
      this.pickNext(this.players.get(nextPick.chooserId)!, round, nextPick.options[Math.floor(this.io.rng() * nextPick.options.length)]);
    // CPUのひとこと(結果画面が出てから少し後に)
    for (const cpu of this.cpus()) {
      const c = this.caseFile;
      this.afterCpu(1500 + Math.round(this.io.rng() * 3000), () => {
        const r = ranking.find((x) => x.playerId === cpu.id);
        if (this.phase.kind !== "roundResult" || !r || this.early.has(cpu.id)) return;
        const left = c.guests.filter((g) => !cpu.knowledge.eliminatedGuests.has(g.id));
        // 1人に絞れたCPUは、ときどき待ちきれずに早期告発する
        if (left.length === 1 && round < this.rounds.length && this.io.rng() < 0.6) {
          const ts = c.treasures.filter((t) => !cpu.knowledge.eliminatedTreasures.has(t.id));
          this.chatter(cpu, earlyLine(this.io.rng));
          this.earlyAccuse(cpu, left[0].id, ts[Math.floor(this.io.rng() * ts.length)].id);
          return;
        }
        this.chatter(cpu, roundLine(this.io.rng, r.clueKind, left));
        // ときどき人間の誰かにメモを渡す。3割は嘘(まだ疑っている相手を「怪盗ではない」と言う)
        const humans = [...this.players.values()].filter((p) => !p.cpu && p.connected);
        if (humans.length > 0 && round < this.rounds.length && this.io.rng() < 0.5) {
          const cleared = c.guests.filter((g) => cpu.knowledge.eliminatedGuests.has(g.id));
          // 練習の事件では嘘をつかない(消せた人がまだいなければ渡さない)
          const lie = this.rules.tutorial ? false : cleared.length === 0 || this.io.rng() < 0.3;
          const pool = lie ? left : cleared;
          if (pool.length === 0) return;
          const to = humans[Math.floor(this.io.rng() * humans.length)];
          this.afterCpu(1200 + Math.round(this.io.rng() * 2000), () => {
            if (this.phase.kind === "roundResult") this.sendTip(cpu, to.id, pool[Math.floor(this.io.rng() * pool.length)].id);
          });
        }
      });
    }
  }

  /** 質問カードを1枚選んで、答えを手がかりとして受け取る */
  private askCard(p: Player, round: number, index: number) {
    const pc = p.pendingCards;
    if (!pc || pc.round !== round || this.phase.kind !== "roundResult" || this.phase.round !== round || !this.caseFile) return;
    const q = pc.questions[index];
    if (!q) return;
    p.pendingCards = undefined;
    const opts = { disguise: this.rules.disguise };
    const clue = answerQuestion(this.io.rng, this.caseFile, p.knowledge, q, pc.kind, round, opts);
    // 質問は全員に見せる(答えは本人だけ)
    const ph = this.phase;
    this.phase = { ...ph, asked: [...(ph.asked ?? []), { playerId: p.id, text: questionText(this.caseFile, q, round, opts) }] };
    this.broadcastRoom();
    // 幕間の出来事より前に並べる(手帳の順番を捜査の順にする)
    const at = p.clues.findIndex((cl) => cl.kind === "event" && cl.round > round);
    if (at >= 0) p.clues.splice(at, 0, clue);
    else p.clues.push(clue);
    if (p.connected) this.send(p.id, { t: "cardAnswer", round, clue });
  }

  /** 時間内に選ばれなかった質問カードを、適当に1枚選んで答える */
  private resolvePendingCards() {
    for (const p of this.players.values()) {
      const pc = p.pendingCards;
      if (!pc) continue;
      this.askCard(p, pc.round, Math.floor(this.io.rng() * pc.questions.length));
      p.pendingCards = undefined;
    }
  }

  /**
   * 次の捜査を選ぶ人と選択肢。点数がいちばん低い人(同点ならこの捜査の順位が低い人)が、
   * 予定のミニゲームとほかの1本から選ぶ。文章を読むものは1試合1本まで、という決まりは守る
   */
  private makeNextPick(round: number, ranking: RoundRanking[]): NextPick | undefined {
    const order = new Map(ranking.map((r, i) => [r.playerId, i]));
    const chooser = [...this.players.values()]
      .filter((p) => p.connected)
      .sort((a, b) => a.score - b.score || (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0))[0];
    if (!chooser) return undefined;
    const planned = this.rounds[round];
    const allowed = this.rules.pictureOnly ? ALL_MINIGAMES.filter((g) => !TEXT_MINIGAMES.includes(g)) : ALL_MINIGAMES;
    const others = this.rounds.filter((_, i) => i !== round);
    const textUsed = others.some((g) => TEXT_MINIGAMES.includes(g));
    const pool = allowed.filter((g) => !this.rounds.includes(g) && !(textUsed && TEXT_MINIGAMES.includes(g)));
    if (pool.length === 0) return undefined;
    const alt = pool[Math.floor(this.io.rng() * pool.length)];
    return { chooserId: chooser.id, options: [planned, alt] };
  }

  private pickNext(p: Player, round: number, game: MinigameKind) {
    const ph = this.phase;
    if (ph.kind !== "roundResult" || ph.round !== round || !ph.nextPick || ph.nextPick.chooserId !== p.id || ph.nextPick.chosen) return;
    if (!ph.nextPick.options.includes(game)) return;
    this.rounds[round] = game;
    this.phase = { ...ph, nextPick: { ...ph.nextPick, chosen: game } };
    this.broadcastRoom();
  }

  /** メモを渡す。中身が本当かどうかはサーバーも確かめない(嘘をついてよい) */
  private sendTip(from: Player, to: string, guestId: number) {
    const c = this.caseFile;
    const target = this.players.get(to);
    if (!c || this.phase.kind !== "roundResult" || this.phase.round >= this.phase.totalRounds) return;
    if (!target || target.id === from.id) return;
    const guest = c.guests.find((g) => g.id === guestId);
    if (!guest) return;
    const round = this.phase.round;
    if (this.tipsSent.get(from.id) === round) return;
    this.tipsSent.set(from.id, round);
    const clue: Clue = { kind: "tip", round, text: `${from.name}からのメモ「${guest.name}は怪盗ではない」`, clears: [guestId] };
    target.clues.push(clue);
    if (!from.cpu) this.send(from.id, { t: "tipSent", round });
    if (!target.cpu && target.connected) {
      this.send(target.id, { t: "clues", clues: target.clues });
      this.send(target.id, { t: "chatter", name: from.name, text: "あなたにメモを渡しました。手帳を見てください。" });
    }
  }

  private sendRole() {
    const c = this.caseFile;
    if (!c || !this.insiderId) return;
    this.send(this.insiderId, { t: "role", role: "insider", culpritId: c.culpritId, treasureId: c.treasureId });
  }

  private earlyAccuse(p: Player, guestId: number, treasureId: number) {
    if (this.phase.kind !== "roundResult" || this.early.has(p.id) || p.id === this.insiderId) return;
    this.early.set(p.id, { guestId, treasureId, round: this.phase.round });
    this.broadcastRoom();
  }

  private startAccusation() {
    this.accusations.clear();
    for (const [id, a] of this.early) this.accusations.set(id, { guestId: a.guestId, treasureId: a.treasureId });
    // 内通者は告発しない(全員そろったかの判定では済んだことにする)
    if (this.insiderId) this.accusations.set(this.insiderId, { guestId: -1, treasureId: -1 });
    const endsAt = this.io.now() + this.timings.accusationMs;
    this.setPhase({ kind: "accusation", endsAt }, this.timings.accusationMs, () => this.finish());
    for (const cpu of this.cpus()) {
      if (this.early.has(cpu.id)) continue;
      this.afterCpu(2000 + Math.round(this.io.rng() * 4000), () => {
        if (this.phase.kind !== "accusation" || !this.caseFile) return;
        // 手がかりで消せなかった候補から選ぶ
        const k = cpu.knowledge;
        const guests = this.caseFile.guests.filter((g) => !k.eliminatedGuests.has(g.id));
        const treasures = this.caseFile.treasures.filter((t) => !k.eliminatedTreasures.has(t.id));
        this.chatter(cpu, accuseLine(this.io.rng, guests.length === 1));
        this.accusations.set(cpu.id, {
          guestId: guests[Math.floor(this.io.rng() * guests.length)].id,
          treasureId: treasures[Math.floor(this.io.rng() * treasures.length)].id,
        });
        this.broadcastRoom();
        this.checkEarlyEnd();
      });
    }
  }

  private finish() {
    if (this.phase.kind !== "accusation" || !this.caseFile) return;
    const c = this.caseFile;
    const accusations = [...this.players.values()].map((p) => {
      const a = p.id === this.insiderId ? undefined : this.accusations.get(p.id);
      let points = 0;
      if (a?.guestId === c.culpritId) points += SCORE_CULPRIT;
      if (a?.treasureId === c.treasureId) points += SCORE_TREASURE;
      const e = this.early.get(p.id);
      const bonus = e && a?.guestId === c.culpritId ? (EARLY_BONUS[e.round] ?? 0) : 0;
      points += bonus;
      p.score += points;
      return {
        playerId: p.id,
        name: p.name,
        guestId: a?.guestId ?? null,
        treasureId: a?.treasureId ?? null,
        points,
        ...(e ? { early: e.round, bonus } : {}),
      };
    });
    let insider: FinaleResult["insider"];
    const ins = this.insiderId ? this.players.get(this.insiderId) : undefined;
    if (ins) {
      const detectives = [...this.players.values()].filter((p) => p.id !== ins.id);
      const misses = detectives.filter((p) => this.accusations.get(p.id)?.guestId !== c.culpritId).length;
      const points = misses * INSIDER_PER_MISS;
      ins.score += points;
      const votes = detectives
        .filter((p) => !p.cpu)
        .map((p) => {
          const target = this.votes.get(p.id) ?? null;
          const correct = target === ins.id;
          if (correct) {
            p.score += INSIDER_VOTE_POINTS;
            const row = accusations.find((x) => x.playerId === p.id);
            if (row) row.points += INSIDER_VOTE_POINTS;
          }
          return { playerId: p.id, name: p.name, target, correct };
        });
      insider = { playerId: ins.id, name: ins.name, points, votes };
    }
    // 全員の手帳(うわさ・メモは、怪盗を「怪盗ではない」と言っていたら嘘)
    const notebooks = [...this.players.values()].map((p) => ({
      playerId: p.id,
      name: p.name,
      clues: p.clues
        .filter((cl) => cl.kind !== "notice" && cl.kind !== "event")
        .map((cl) => (cl.kind === "rumor" || cl.kind === "tip" ? { ...cl, truth: !(cl.clears ?? []).includes(c.culpritId) } : cl)),
    }));
    // 名場面
    const highlights: NonNullable<FinaleResult["highlights"]> = [];
    if (this.fastest) {
      const fp = this.players.get(this.fastest.playerId);
      if (fp) highlights.push({ title: "最速の解明", name: fp.name, detail: `${MINIGAME_LABEL[this.fastest.game]}を${(this.fastest.ms / 1000).toFixed(1)}秒` });
    }
    // 嘘のメモ: 怪盗を「怪盗ではない」と書いたメモ
    const liars = new Map<string, number>();
    for (const p of this.players.values())
      for (const cl of p.clues)
        if (cl.kind === "tip" && (cl.clears ?? []).includes(c.culpritId)) {
          const from = cl.text.replace(/からのメモ.*$/, "");
          liars.set(from, (liars.get(from) ?? 0) + 1);
        }
    const topLiar = [...liars].sort((a, b) => b[1] - a[1])[0];
    if (topLiar) highlights.push({ title: "いちばんの嘘つき", name: topLiar[0], detail: `怪盗をかばうメモを${topLiar[1]}回` });
    for (const a of accusations)
      if (a.early && a.guestId === c.culpritId) highlights.push({ title: "早期告発の名探偵", name: a.name, detail: `捜査${a.early}のあとに見抜いた` });
    const exact = accusations.filter((a) => a.guestId === c.culpritId && a.treasureId === c.treasureId);
    if (exact.length === 1) highlights.push({ title: "ただひとりの完全解決", name: exact[0].name, detail: "怪盗も盗品も当てた" });
    const result: FinaleResult = {
      culpritId: c.culpritId,
      treasureId: c.treasureId,
      notebooks,
      highlights,
      ...(insider ? { insider } : {}),
      accusations: accusations.filter((x) => x.playerId !== this.insiderId),
      finalScores: [...this.players.values()]
        .map((p) => ({ playerId: p.id, name: p.name, score: p.score }))
        .sort((a, b) => b.score - a.score),
    };
    this.lastFinale = result;
    // 結果を先に送ってから場面を切り替える
    for (const p of this.players.values()) if (p.connected) this.send(p.id, { t: "finale", result });
    this.setPhase({ kind: "finale" }, null, null);
  }

  private resetToLobby() {
    for (const [id, p] of this.players) if (!p.connected) this.players.delete(id);
    this.caseFile = null;
    this.lastFinale = null;
    this.early.clear();
    this.setPhase({ kind: "lobby" }, null, null);
  }

  // ---- 状態の配信 ----

  private broadcastRoom() {
    const host = this.hostId();
    const players: PlayerInfo[] = [...this.players.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({ id: p.id, name: p.name, connected: p.connected, isHost: p.id === host, score: p.score, cpu: !!p.cpu, avatar: p.avatar, ...(p.title ? { title: p.title } : {}) }));
    // 犯人と盗品は送らない。招待客の見た目と盗品の候補だけ送る
    const msg: ServerMsg = {
      t: "room",
      players,
      phase: this.phase,
      guests: this.caseFile?.guests ?? [],
      treasures: this.caseFile?.treasures ?? [],
      accusedIds: [...this.accusations.keys()],
      earlyAccused: [...this.early].map(([playerId, e]) => ({ playerId, round: e.round })),
      insiderMode: this.insiderMode,
      solvedIds: this.phase.kind === "minigame" ? [...this.submissions].filter(([, s]) => s.solved).map(([id]) => id) : [],
      gaveUpIds: this.phase.kind === "minigame" ? [...this.submissions].filter(([, s]) => s.gaveUp).map(([id]) => id) : [],
      readyIds: [...this.ready],
      difficulty: this.difficulty,
      serverTime: this.io.now(),
    };
    for (const p of this.players.values()) if (p.connected) this.send(p.id, msg);
  }

  // テスト用
  get _debug() {
    return {
      phase: this.phase,
      caseFile: this.caseFile,
      answer: this.answer,
      accusations: this.accusations,
      rounds: this.rounds,
      clues: (id: string) => this.players.get(id)?.clues ?? [],
      humans: () => [...this.players.values()].filter((p) => p.connected && !p.cpu).map((p) => p.id),
    };
  }
}

function validAvatar(a: unknown): number | null {
  return typeof a === "number" && Number.isInteger(a) && a >= 0 && a < AVATAR_COUNT ? a : null;
}
