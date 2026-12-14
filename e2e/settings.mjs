// 設定画面: Esc で開閉・札ごとにスクロールなし・値の保存・BGMの種類の切り替え。
import { openBrowser, newPlayer, shooter, check, URL } from "./lib.mjs";

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("settings");
  try {
    const A = await newPlayer(browser, errs, "A");
    await A.goto(URL); await A.waitForTimeout(800);
    await A.mouse.click(5, 5);
    await A.keyboard.press("Escape"); await A.waitForTimeout(300);
    check(!!(await A.$(".settings-overlay")), "Esc で設定画面が開く");
    check(await A.evaluate(() => !!document.activeElement?.closest(".settings-overlay")), "開くと設定画面の中にフォーカスが移る");
    await A.evaluate(() => { window.__keys = 0; document.addEventListener("keydown", () => window.__keys++); });
    await A.keyboard.press("ArrowRight"); await A.keyboard.press("Enter");
    check((await A.evaluate(() => window.__keys)) === 0, "開いている間は裏の画面にキーが届かない(金庫破りの矢印キーなど)");
    for (const tab of ["sound", "bgm", "screen", "keys"]) {
      await A.click(`[data-tab="${tab}"]`); await A.waitForTimeout(200);
      const [sh, ch] = await A.evaluate(() => { const s = document.querySelector(".settings-page"); return [s.scrollHeight, s.clientHeight]; });
      check(sh <= ch + 1, `「${tab}」の札はスクロールなしで収まる`);
      await shot(A, `0${["sound", "bgm", "screen", "keys"].indexOf(tab) + 1}-${tab}`);
    }
    await A.click('[data-tab="bgm"]');
    for (const style of ["comical", "edm", "classic"]) {
      await A.click(`[data-v="${style}"]`);
      await A.click('[data-preview="investigate"]'); await A.waitForTimeout(600);
    }
    await A.click('[data-v="edm"]');
    await A.click('[data-tab="sound"]');
    await A.locator('[data-range="bgm"]').fill("40");
    await A.click('[data-tab="screen"]');
    await A.click('[data-choice="bigText"][data-v="true"]');
    check(await A.evaluate(() => document.documentElement.classList.contains("big-text")), "文字を大きめにできる");
    await A.keyboard.press("Escape"); await A.waitForTimeout(300);
    check(!(await A.$(".settings-overlay")), "もう一度 Esc で閉じる");
    await A.reload(); await A.waitForTimeout(800);
    const saved = await A.evaluate(() => JSON.parse(localStorage.getItem("km.settings")));
    check(saved.bgmStyle === "edm" && saved.bgm === 40 && saved.bigText === true, "設定が保存され、開き直しても残る");
    check(await A.evaluate(() => document.documentElement.classList.contains("big-text")), "開き直しても文字の大きさが反映される");
    await A.click(".sound-ctl .settings-btn"); await A.waitForTimeout(300);
    check(!!(await A.$(".settings-overlay")), "右上の歯車でも設定画面が開く");
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
