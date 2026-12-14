// 実績の記録と判定(端末ごと)。結末の画面で1試合に1回だけ判定する。
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, type AchievementDef } from "../../shared/src/achievements";
import { CASE_FILES } from "../../shared/src/cases";
import { type FinaleResult, MINIGAME_LABEL, type MinigameKind } from "../../shared/src/protocol";

const KEY = "km.achievements"; // { id: 取った日時 }
const STATS = "km.stats";
const TITLE = "km.title";
export const ALL_KIND_COUNT = Object.keys(MINIGAME_LABEL).length;

interface Stats {
  games: number;
  streak: number; // 1位が続いている回数
  kinds: MinigameKind[]; // 遊んだことのあるミニゲーム
}

function read<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
  } catch {
    return fallback;
  }
}

export function unlocked(): Record<string, string> {
  return read<Record<string, string>>(KEY, {});
}

export function stats(): Stats {
  return read<Stats>(STATS, { games: 0, streak: 0, kinds: [] });
}

export function myTitle(): string | undefined {
  const t = localStorage.getItem(TITLE);
  return t && ACHIEVEMENT_IDS.has(t) && unlocked()[t] ? t : undefined;
}

export function setMyTitle(id: string | null) {
  if (id) localStorage.setItem(TITLE, id);
  else localStorage.removeItem(TITLE);
}

/** ミニゲームを遊んだ記録(結果に関係なく、始まったら数える) */
export function noteKind(kind: MinigameKind) {
  const s = stats();
  if (s.kinds.includes(kind)) return;
  s.kinds.push(kind);
  localStorage.setItem(STATS, JSON.stringify(s));
}

export interface FinaleContext {
  myId: string;
  myName: string;
  finale: FinaleResult;
  roundsSolved: number; // この試合で自分が解いた捜査の数
  totalRounds: number;
  soloProgress?: Record<number, { solved: boolean; stars: number }>;
}

/** 結末で判定し、新しく取った実績を返す */
export function judgeFinale(ctx: FinaleContext): AchievementDef[] {
  const f = ctx.finale;
  const got = new Set<string>();
  const s = stats();
  s.games += 1;
  const mine = f.accusations.find((a) => a.playerId === ctx.myId);
  const top = f.finalScores[0];
  const won = !!top && top.playerId === ctx.myId && (f.finalScores[1]?.score ?? -1) < top.score;
  s.streak = won ? s.streak + 1 : 0;

  got.add("first");
  if (mine?.guestId === f.culpritId) got.add("unmask");
  if (mine?.guestId === f.culpritId && mine?.treasureId === f.treasureId) got.add("perfect");
  if (won) got.add("champion");
  if (s.streak >= 3) got.add("streak3");
  if (mine?.early && mine.guestId === f.culpritId) got.add("early");
  if (mine?.early === 1 && mine.guestId === f.culpritId) got.add("early1");
  if (ctx.totalRounds > 0 && ctx.roundsSolved >= ctx.totalRounds) got.add("allsolve");
  if (f.highlights?.some((h) => h.title === "最速の解明" && h.name === ctx.myName)) got.add("fastest");
  const lied = (f.notebooks ?? []).some(
    (nb) => nb.playerId !== ctx.myId && nb.clues.some((c) => c.kind === "tip" && c.truth === false && c.text.startsWith(`${ctx.myName}からのメモ`)),
  );
  if (lied) got.add("liar");
  if (f.insider) {
    if (f.insider.votes.some((v) => v.playerId === ctx.myId && v.correct)) got.add("insiderhunt");
    const detectives = f.accusations.filter((a) => a.playerId !== f.insider!.playerId);
    if (f.insider.playerId === ctx.myId && detectives.length > 0 && detectives.every((a) => a.guestId !== f.culpritId)) got.add("insiderwin");
  }
  if (s.games >= 10) got.add("regular");
  if (s.kinds.length >= ALL_KIND_COUNT) got.add("allgames");
  if (ctx.soloProgress) {
    const p = ctx.soloProgress;
    if (CASE_FILES.every((c) => p[c.id]?.solved)) got.add("casebook");
    if (Object.values(p).some((r) => r.stars >= 3)) got.add("threestars");
  }

  localStorage.setItem(STATS, JSON.stringify(s));
  const have = unlocked();
  const fresh = ACHIEVEMENTS.filter((a) => got.has(a.id) && !have[a.id]);
  const now = new Date().toISOString();
  for (const a of fresh) have[a.id] = now;
  localStorage.setItem(KEY, JSON.stringify(have));
  return fresh;
}
