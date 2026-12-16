// ブラウザ自動プレイの共通部分。
// 前提: 中継サーバー(npm run dev:server, 8787)とクライアント(npm run dev:client, 1420)が起動していること。
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export const URL = process.env.E2E_URL || "http://localhost:1420/";
export const SHOTDIR = process.env.SHOTDIR || "e2e/out";
mkdirSync(SHOTDIR, { recursive: true });

/** ブラウザを開く。CHROME_PATH があればそれを使う。 */
export async function openBrowser() {
  const opts = { args: ["--no-sandbox"] };
  if (process.env.CHROME_PATH) opts.executablePath = process.env.CHROME_PATH;
  return chromium.launch(opts);
}

/** 遊び方カードを出すミニゲームの一覧(client/src/howto.ts を見る代わりに、ここでは全部まとめて「見た」にする) */
export const ALL_KINDS = ["testimony", "fingerprint", "cipher", "camera", "safe", "footprints", "wiring", "seating", "clock", "password", "spotdiff", "missing", "gems", "jigsaw", "shadow", "perfume", "seal", "dance", "coins"];

/**
 * 別々の人として新しいページを作る。画面上のエラーは errs に集める。
 * 既定では「はじめての方へ」とミニゲームの遊び方カードを見たことにする(fresh: true で初めての人)。
 */
export async function newPlayer(browser, errs, label, viewport, { fresh = false } = {}) {
  // E2E_VW / E2E_VH で窓の大きさを変えられる(狭い画面の確認用)
  viewport ??= { width: Number(process.env.E2E_VW) || 1280, height: Number(process.env.E2E_VH) || 800 };
  const ctx = await browser.newContext({ viewport });
  if (!fresh)
    await ctx.addInitScript((kinds) => {
      localStorage.setItem("km.guideSeen", "1");
      localStorage.setItem("km.howtoSeen", JSON.stringify(kinds));
    }, ALL_KINDS);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(`[${label}] ${e.message}`));
  p.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // 存在しない部屋に入ろうとした確認などで出る通信エラーは想定内
    if (/WebSocket|Failed to load resource/.test(t)) return;
    errs.push(`[${label}] ${t}`);
  });
  return p;
}

export function shooter(prefix) {
  return async (p, name) => {
    await p.screenshot({ path: join(SHOTDIR, `${prefix}-${name}.png`) });
    // 窓からはみ出してスクロールが出ていないか(出ていれば知らせる。止めはしない)
    const over = await p.evaluate(() => {
      const d = document.documentElement;
      return Math.max(0, d.scrollHeight - d.clientHeight, d.scrollWidth - d.clientWidth);
    });
    if (over > 1) console.log(`  ⚠ ${prefix}-${name}: 窓から ${over}px はみ出しています`);
  };
}

export function check(cond, msg) {
  if (!cond) throw new Error(`確認に失敗: ${msg}`);
  console.log(`  ✓ ${msg}`);
}

/** 開幕は3ページ(予告状・招待客・捜査の流れ)。最後のページまで送って「次へ/準備OK」を押す */
export async function readyIntro(p, shot) {
  await p.waitForSelector(".intro .pager");
  let i = 0;
  while (await p.isVisible(".intro .pager-next")) {
    if (shot) await shot(p, `intro-${++i}`);
    await p.click(".intro .pager-next");
  }
  if (shot) await shot(p, `intro-${++i}`);
  await p.click(".ready-btn");
}

/** 事件ファイルの一覧で n 番目を選んで挑む */
export async function pickCase(p, n = 1) {
  await p.waitForSelector(".case-list");
  await p.click(`.case-row:nth-child(${n})`);
  await p.click(".case-go");
}

/** タイトルで「みんなで遊ぶ」を開く(部屋を作る・入る欄はその先にある) */
export async function online(p) {
  if (await p.isVisible(".create")) return;
  if (await p.isVisible(".online-back")) return;
  await p.click(".to-online");
}

/** 捜査結果の画面で、質問カードがあれば1枚選び、答え(手がかり)が出るのを確かめる。次の捜査を選べるなら、もう一方を選ぶ */
export async function handleResult(p, shot) {
  const card = await p.waitForSelector(".q-card", { timeout: 2500 }).catch(() => null);
  if (card) {
    if (shot) { await p.waitForTimeout(700); await shot("cards"); }
    await p.click(".q-card:last-child");
    await p.waitForSelector(".round-result .clue-card", { timeout: 5000 });
  }
  // 質問が届くたびに部屋の表示が更新され、要素が差し替わるので、ハンドルではなくセレクタで押す
  const pick = await p.$(".next-pick.mine .pick-game.alt");
  if (pick) {
    await p.click(".next-pick.mine .pick-game.alt");
    await p.waitForSelector(".next-pick.done", { timeout: 5000 });
  }
  return { card: !!card, pick: !!pick };
}
