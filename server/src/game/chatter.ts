// CPUライバルのつぶやき。答え(怪盗)を直接言わないように、確信したら名前を伏せる
import type { ClueKind, Guest } from "../../../shared/src/protocol";
import { type Rng, pick } from "./rng";

export function solvedLine(rng: Rng): string {
  return pick(rng, ["よし、解けた。", "ふむ、こんなものか。", "お先に失礼。", "これでひとつ前進だ。", "見えた!"]);
}

/** 捜査結果のあとのひとこと。remaining はそのCPUがまだ消していない招待客 */
export function roundLine(rng: Rng, kind: ClueKind, remaining: Guest[]): string {
  const head =
    kind === "decisive"
      ? pick(rng, ["決定的な証拠をつかんだぞ。", "いい手がかりだ。", "これは大きい。"])
      : kind === "witness"
        ? pick(rng, ["目撃証言か、悪くない。", "ひとり消せたな。"])
        : pick(rng, ["くっ、うわさ話しか聞けなかった。", "出遅れた…。", "このうわさ、信じていいものか。"]);
  if (remaining.length <= 2) return head + pick(rng, ["もう目星はついた。", "怪盗の顔が見えてきたよ。", "あとは告発するだけだ。"]);
  const g = pick(rng, remaining);
  return head + pick(rng, [`${g.name}が怪しい気がする。`, `${g.name}の動きが気になるな。`, `まだ${remaining.length}人も残っている…。`]);
}

export function accuseLine(rng: Rng, sure: boolean): string {
  return sure ? pick(rng, ["決まりだ。告発する!", "答えは出た。"]) : pick(rng, ["…賭けるしかないか。", "勘で行くしかない。"]);
}

export function earlyLine(rng: Rng): string {
  return pick(rng, ["待ちきれない。今ここで告発する!", "答えはもう出た。先に告発させてもらう。", "最後まで待つ必要はないね。告発だ。"]);
}
