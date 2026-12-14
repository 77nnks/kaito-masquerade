// 1人モード: 事件ファイル1を最初から結末まで遊ぶ。
import { openBrowser, newPlayer, shooter, check, URL } from "./lib.mjs";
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
    await A.click(".case-card:nth-child(1)");
    await A.waitForSelector(".intro");
    await shot(A, "01-intro");
    await A.click(".ready-btn");
    for (let r = 1; r <= 4; r++) {
      await A.waitForSelector(".mg-area .mg-intro", { timeout: 40000 });
      const title = (await A.textContent(".mg-title")).trim();
      await solve(A, "A", (n) => shot(A, `r${r}-${n}`));
      await A.waitForSelector(".round-result", { timeout: 100000 });
      check(true, `ラウンド${r}「${title}」を解いた`);
      await shot(A, `02-result${r}`);
      await A.click(".ready-btn");
    }
    await A.waitForSelector(".accusation", { timeout: 40000 });
    await A.click(".accuse-guest:nth-child(1)"); await A.click(".accuse-treasure:nth-child(1)"); await A.click(".accuse");
    await A.waitForSelector(".unmask-show", { timeout: 20000 });
    await A.waitForSelector(".unmask-show", { state: "detached", timeout: 20000 });
    await shot(A, "03-finale");
    await A.click(".to-cases");
    await A.waitForSelector(".case-list");
    check(true, "結末から事件ファイルの一覧に戻れた");
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
