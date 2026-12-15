// 2人で部屋を作り、4ラウンド遊んで告発・結末まで進める。
import { openBrowser, newPlayer, shooter, check, URL, readyIntro, online, handleResult } from "./lib.mjs";
import { solve } from "./solvers.mjs";

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("multi");
  try {
    const A = await newPlayer(browser, errs, "A");
    const B = await newPlayer(browser, errs, "B");
    await A.goto(URL); await B.goto(URL);
    await A.fill(".name", "探偵A"); await online(A); await A.click(".create");
    await A.waitForSelector(".big-code");
    const code = (await A.textContent(".big-code")).trim();
    check(/^[A-Z0-9]{4}$/.test(code), `部屋コードが4文字 (${code})`);
    await B.fill(".name", "探偵B"); await online(B); await B.fill(".code", code); await B.click(".join");
    await B.waitForSelector(".lobby");
    await A.waitForTimeout(500);
    await shot(A, "01-lobby");
    await A.click(".start");
    await A.waitForSelector(".intro");
    await shot(A, "02-intro");
    await readyIntro(A);
    await B.waitForSelector(".intro"); await readyIntro(B);
    for (let r = 1; r <= 4; r++) {
      await A.waitForSelector(".mg-title", { timeout: 40000 });
      const title = (await A.textContent(".mg-title")).trim();
      await solve(A, "A", (n) => shot(A, `r${r}-${n}`));
      const okA = await A.waitForSelector(".mg-status.solved", { timeout: 15000 }).then(() => true, () => false);
      check(okA, `ラウンド${r}「${title}」をAが解いた`);
      await solve(B, "B");
      // 2人とも正解するとすぐ結果に進む(時間切れの90秒より十分早い)
      await A.waitForSelector(".round-result", { timeout: 20000 });
      check(true, `ラウンド${r}をBも解いて結果に進んだ`);
      await B.waitForSelector(".round-result");
      const [ra, rb] = await Promise.all([handleResult(A, () => shot(A, `03-result${r}-cards`)), handleResult(B, () => shot(B, `03-result${r}-cards-B`))]);
      if (r === 1) check(ra.card && rb.card, "ラウンド1で2人とも質問カードを選べた");
      if (r < 4) check(ra.pick || rb.pick, `ラウンド${r}で点数の低い方が次の捜査を選べた`);
      await shot(A, `03-result${r}`);
      await A.click(".ready-btn"); await B.click(".ready-btn");
    }
    await A.waitForSelector(".accusation", { timeout: 40000 });
    await A.click(".accuse-guest:nth-child(3)"); await A.click(".accuse-treasure:nth-child(2)"); await A.click(".accuse");
    await B.waitForSelector(".accusation");
    await B.click(".accuse-guest:nth-child(4)"); await B.click(".accuse-treasure:nth-child(1)"); await B.click(".accuse");
    await A.waitForSelector(".finale .reveal", { timeout: 20000 });
    await A.waitForSelector(".unmask-show", { state: "detached", timeout: 20000 }).catch(() => {});
    await shot(A, "04-finale");
    check(true, "告発して結末の画面まで進んだ");
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
