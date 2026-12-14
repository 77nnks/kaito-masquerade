// 画面の行き来: 退出・入れない部屋・1人モード中断・同じ名前で入り直し・練習モード。
import { openBrowser, newPlayer, shooter, check, URL, online, pickCase, readyIntro } from "./lib.mjs";

export async function run() {
  const browser = await openBrowser();
  const errs = [];
  const shot = shooter("nav");
  const leave = async (p) => { await p.click(".leave-btn"); await p.waitForTimeout(200); await p.click(".leave-btn"); await p.waitForTimeout(600); };
  try {
    const A = await newPlayer(browser, errs, "A");
    const B = await newPlayer(browser, errs, "B");
    await A.goto(URL); await B.goto(URL); await A.waitForTimeout(800);

    await online(A); await A.click(".create"); await A.waitForSelector(".lobby");
    await A.click(".lobby-leave"); await A.waitForTimeout(500);
    check(!!(await A.$(".title-screen")), "控えの間から退出するとタイトルに戻る");
    check(!(await A.$(".rejoin")), "自分で退出した部屋には「続きに戻る」が出ない");

    await online(A); await A.fill(".code", "ZZZZ"); await A.click(".join"); await A.waitForTimeout(2500);
    await shot(A, "01-badcode");
    check(!!(await A.$(".title-screen")), "ない部屋コードではタイトルに戻る");
    check(!!(await A.$(".error")), "ない部屋コードではエラーの説明が出る");

    await A.click(".online-back"); await A.click(".solo"); await pickCase(A, 1);
    await A.waitForSelector(".intro"); await A.waitForTimeout(500);
    await leave(A);
    check(!!(await A.$(".case-list")), "1人モードを開幕でやめると事件ファイルに戻る");
    await pickCase(A, 1); await A.waitForSelector(".intro"); await readyIntro(A);
    await A.waitForSelector(".mg-area", { timeout: 20000 }); await A.waitForTimeout(1500);
    await leave(A);
    check(!!(await A.$(".case-list")), "1人モードをミニゲーム中にやめると事件ファイルに戻る");
    await A.click(".back"); await A.waitForTimeout(300);
    check(!!(await A.$(".title-screen")), "事件ファイルからタイトルに戻る");

    await A.fill(".name", "あ"); await online(A); await A.click(".create"); await A.waitForSelector(".big-code");
    const code = (await A.textContent(".big-code")).trim();
    await B.fill(".name", "い"); await online(B); await B.fill(".code", code); await B.click(".join"); await B.waitForSelector(".lobby");
    await A.click(".start"); await B.waitForSelector(".intro");
    await leave(B);
    check(!!(await B.$(".title-screen")), "ゲーム中に退出するとタイトルに戻る");
    await B.fill(".name", "い"); await online(B); await B.fill(".code", code); await B.click(".join"); await B.waitForTimeout(1500);
    await shot(B, "02-rejoined");
    check(!!(await B.$(".topbar")), "同じ名前で途中のゲームに入り直せる");

    await leave(B);
    await B.click(".practice"); await B.click('.practice-game[data-k="cipher"]'); await B.waitForTimeout(1000); await B.click(".others"); await B.click(".back"); await B.waitForTimeout(300);
    check(!!(await B.$(".title-screen")), "練習モードからタイトルに戻る");
    check(!(await B.evaluate(() => document.body.classList.contains("danger"))), "残り時間の赤い表示が残らない");

    // 初めての人: 「はじめての方へ」が開き、初めてのミニゲームでは遊び方カードが出る
    const C = await newPlayer(browser, errs, "C", undefined, { fresh: true });
    await C.goto(URL); await C.waitForSelector(".guide-screen");
    await shot(C, "03-guide");
    check(true, "初めて起動すると「はじめての方へ」が開く");
    await C.click(".back"); await C.waitForSelector(".title-screen");
    await C.click(".practice"); await C.click('.practice-game[data-k="safe"]');
    await C.waitForSelector(".howto");
    await shot(C, "04-howto");
    check(!(await C.$(".mg-intro, .safe")), "遊び方カードを閉じるまでミニゲームは始まらない");
    await C.click(".howto-start"); await C.waitForTimeout(3500);
    check(!(await C.$(".howto")), "「始める」で遊び方カードが閉じる");
    await C.click(".howto-btn"); await C.waitForSelector(".howto-overlay");
    check(true, "ミニゲーム中も「? 遊び方」で見直せる");
    await C.click(".howto-overlay .howto-start"); await C.waitForTimeout(300);
    check(!(await C.$(".howto-overlay")), "見直したカードを閉じられる");
    await C.click(".again"); await C.waitForTimeout(800);
    check(!(await C.$(".howto")), "2回目は遊び方カードが出ない");
  } finally {
    await browser.close();
  }
  check(errs.length === 0, `画面上のエラーなし ${errs.join(" / ")}`);
}
