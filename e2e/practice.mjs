// 本編で抽選されなかった種目も、練習画面で1つずつ解く。
import assert from "node:assert/strict";
import { ALL_KINDS, URL, check, newPlayer, openBrowser, shooter } from "./lib.mjs";
import { solve } from "./solvers.mjs";

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("practice");
  try {
    const page = await newPlayer(browser, errs, "practice");
    const openPractice = async () => {
      await page.goto(URL);
      await page.click(".practice");
      await page.waitForSelector(".practice-game");
    };
    await openPractice();
    const kinds = await page.locator(".practice-game").evaluateAll((buttons) => buttons.map((b) => b.dataset.k));
    assert.deepEqual(kinds.sort(), [...ALL_KINDS].sort(), "練習の種目と自動プレイの一覧が一致する");

    const failures = [];
    for (const kind of ALL_KINDS) {
      try {
        await page.click(`.practice-game[data-k="${kind}"]`);
        await page.waitForSelector(`.mg-area.mg-${kind}`);
        // 問題が出たところを撮る(画面の広さの確認用)
        await page.waitForSelector(`.mg-area.mg-${kind} .mg-intro`, { timeout: 15000 }).catch(() => {});
        await shot(page, kind);
        await solve(page, "A");
        // 正解したときだけ記録が表示される。前の種目の結果は「ほかのゲームを選ぶ」で消える。
        await page.waitForSelector(".practice-time", { timeout: 5000 });
        if (errs.length) throw new Error(errs.join(" / "));
        check(true, `${kind} を解いた`);
        await page.click(".others");
        await page.waitForSelector(".practice-list");
      } catch (error) {
        await shot(page, `${kind}-failed`).catch(() => {});
        failures.push(`練習「${kind}」で失敗: ${error.stack || error}`);
        // 失敗を記録したうえで残りの種目も確認する。
        errs.length = 0;
        await openPractice();
      }
    }
    // 諦めるボタン: 1回目は確認、2回目で諦めて操作できなくなる
    await page.click(`.practice-game[data-k="gems"]`);
    await page.waitForSelector(".mg-area .mg-intro", { timeout: 15000 });
    await page.click(".giveup-btn");
    check((await page.textContent(".giveup-btn")).includes("本当に"), "諦めるは2回押して決める");
    await page.click(".giveup-btn");
    await page.waitForSelector(".giveup-cover");
    await shot(page, "giveup");
    check(!(await page.$(".giveup-btn")), "諦めたあとはボタンが消える");
    if (failures.length) throw new Error(failures.join("\n"));
  } finally {
    await browser.close();
  }
}
