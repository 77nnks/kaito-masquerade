// 説明を読んでいる間は制限時間が進まないことを確かめる。
// 1) オンライン2人: Bは初めての人(遊び方カードが出る)。Aは読み終えてBを待つ。その間、時計は出ず、Bが始めると2人同時に始まる
// 2) 1人モード: 遊び中に「? 遊び方」を開くと時計が止まる
import { openBrowser, newPlayer, shooter, check, URL, readyIntro, online, pickCase } from "./lib.mjs";

const timerText = (p) => p.textContent(".timer").then((t) => (t ?? "").trim());

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("briefing");
  try {
    const A = await newPlayer(browser, errs, "A");
    const B = await newPlayer(browser, errs, "B");
    await A.goto(URL); await B.goto(URL);
    await A.fill(".name", "探偵A"); await online(A); await A.click(".create");
    await A.waitForSelector(".big-code");
    const code = (await A.textContent(".big-code")).trim();
    await B.evaluate(() => localStorage.setItem("km.howtoSeen", "[]")); // B はミニゲームを初めて遊ぶ人
    await B.fill(".name", "探偵B"); await online(B); await B.fill(".code", code); await B.click(".join");
    await B.waitForSelector(".lobby");
    await A.click(".start");
    await A.waitForSelector(".intro");
    check((await timerText(A)) === "", "開幕の説明では時計を出さない");
    await readyIntro(A);
    await B.waitForSelector(".intro"); await readyIntro(B);
    // A は遊び方を見たことがあるので、すぐ「待っています」になる
    await A.waitForSelector(".brief-wait-text:has-text('探偵B')", { timeout: 10000 });
    await B.waitForSelector(".howto .howto-start", { timeout: 10000 });
    await B.waitForTimeout(600);
    await A.waitForTimeout(4000); // 読んでいる間に時間がたっても
    check((await timerText(A)) === "", "Bが説明を読んでいる間、Aの時計は進まない(出ない)");
    await shot(A, "1-A-waiting");
    await shot(B, "2-B-howto");
    await B.click(".howto .howto-start");
    // 2人とも 3・2・1 のあとに問題が開き、残り時間はほぼ同じ
    await A.waitForSelector(".countdown .count-num span", { timeout: 5000 });
    await shot(A, "3-A-countdown");
    await A.waitForSelector(".mg-area:not(.counting)", { timeout: 6000 });
    await B.waitForSelector(".mg-area:not(.counting)", { timeout: 6000 });
    const [ta, tb] = [Number(await timerText(A)), Number(await timerText(B))];
    check(ta >= 88 && Math.abs(ta - tb) <= 1, `始まった時点の残り時間が2人とも約90秒 (A ${ta} / B ${tb})`);
    await shot(A, "4-A-started");
    await A.close(); await B.close();

    // 1人モード: 遊び方を開くと時計が止まる
    const S = await newPlayer(browser, errs, "solo");
    await S.goto(URL);
    await S.click(".solo");
    await pickCase(S, 1);
    await S.waitForSelector(".intro");
    await S.waitForTimeout(3000);
    check((await timerText(S)) === "", "1人モードの開幕は時間制限なし");
    await readyIntro(S);
    await S.waitForSelector(".mg-area:not(.counting) > *", { timeout: 10000 });
    await S.waitForTimeout(1500);
    await S.click(".howto-btn");
    await S.waitForSelector(".howto-overlay");
    const t0 = await timerText(S);
    await S.waitForTimeout(3500);
    const t1 = await timerText(S);
    check(t0 === t1, `遊び方を読んでいる間は時計が止まる (${t0} → ${t1})`);
    await shot(S, "5-solo-paused");
    await S.click(".howto-overlay .howto-start");
    await S.waitForTimeout(2200);
    const t2 = Number(await timerText(S));
    check(t2 < Number(t1) && t2 >= Number(t1) - 3, `閉じると続きから進む (${t1} → ${t2})`);
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
