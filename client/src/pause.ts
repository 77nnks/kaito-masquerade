// 遊び中に「遊び方」を開いている間、時間を止める(1人モードと練習だけ)。
// 各ミニゲームのタイムは手元で測るので、止めていた時間をここで数えて差し引く。

let total = 0;
let since: number | null = null;

export function pauseClock() {
  if (since === null) since = performance.now();
}

export function resumeClock() {
  if (since === null) return;
  total += performance.now() - since;
  since = null;
}

/** これまでに止めていた時間の合計(止めている最中のぶんも含む) */
export function pausedMs(): number {
  return total + (since === null ? 0 : performance.now() - since);
}

export function isPaused(): boolean {
  return since !== null;
}

/**
 * 止めていた時間を除いて ms たったら fn を呼ぶ(覚える時間など、ミニゲームの中の時計用)。
 * 戻り値の elapsed() は、止めていた時間を除いた経過時間
 */
export function pausableTimer(ms: number, fn: () => void): { elapsed: () => number } {
  const start = performance.now();
  const p0 = pausedMs();
  const elapsed = () => performance.now() - start - (pausedMs() - p0);
  const check = () => {
    const left = ms - elapsed();
    if (left <= 0) fn();
    else setTimeout(check, Math.min(left, 200));
  };
  setTimeout(check, Math.min(ms, 200));
  return { elapsed };
}
