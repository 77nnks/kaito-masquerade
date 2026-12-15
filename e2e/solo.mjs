// 1人モード: 事件ファイル1を最初から結末まで遊ぶ。
import { openBrowser, newPlayer, shooter, check, URL, readyIntro, pickCase, handleResult } from "./lib.mjs";
import { solve } from "./solvers.mjs";

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("solo");
  try {
    const A = await newPlayer(browser, errs, "solo");
    await A.goto(URL);
    await A.click(".solo");
    await A.waitForSelector(".case-list");
    await shot(A, "00-cases");
    await pickCase(A, 1);
    await A.waitForSelector(".intro");
    await readyIntro(A, (pg, n) => shot(pg, `01-${n}`));
    for (let r = 1; r <= 4; r++) {
      await A.waitForSelector(".mg-area .mg-intro", { timeout: 40000 });
      const title = (await A.textContent(".mg-title")).trim();
      await solve(A, "A", (n) => shot(A, `r${r}-${n}`));
      // 解くとCPUを早送りしてすぐ結果画面になる。時間切れ(90秒)より十分早く
      // 「正解」か結果画面が出たことで、解けたと確かめる
      const ok = await A.waitForSelector(".mg-status.solved, .round-result", { timeout: 15000 }).then(() => true, () => false);
      check(ok, `ラウンド${r}「${title}」を解いた`);
      await A.waitForSelector(".round-result", { timeout: 100000 });
      // 幕間の見出し(1.6秒)が消えてから撮る
      await A.waitForTimeout(1800);
      const res = await handleResult(A, () => shot(A, `02-result${r}-cards`));
      if (r === 1) check(res.card, "1位のラウンドで質問カードを選んで答えを受け取った");
      await shot(A, `02-result${r}`);
      await A.click(".ready-btn");
    }
    await A.waitForSelector(".accusation", { timeout: 40000 });
    await A.waitForTimeout(1800);
    await shot(A, "02-accuse");
    await A.click(".accuse-guest:nth-child(1)"); await A.click(".accuse-treasure:nth-child(1)"); await A.click(".accuse");
    await A.waitForSelector(".unmask-show", { timeout: 20000 });
    await A.waitForSelector(".unmask-show", { state: "detached", timeout: 20000 });
    await shot(A, "03-finale");
    // 結末のほかのページも撮る
    for (let i = 2; await A.isVisible(".finale .pager-next"); i++) {
      await A.click(".finale .pager-next");
      await A.waitForTimeout(500);
      await shot(A, `03-finale-${i}`);
    }
    await A.click(".to-cases");
    await A.waitForSelector(".case-list");
    check(true, "結末から事件ファイルの一覧に戻れた");
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
