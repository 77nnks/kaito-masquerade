// ミニゲームの自動解答(画面に見えている情報だけを使う)。e2e の各シナリオから使う。
/* eslint-disable */
import { readFileSync } from "node:fs";
/** 影絵合わせの画像キー(server/src/game/minigames4.ts の SHADOW_KEYS) */
function SHADOW_KEYS() {
  const src = readFileSync(new URL("../server/src/game/minigames4.ts", import.meta.url), "utf8");
  const m = src.match(/SHADOW_KEYS: string\[\] = \[([^\]]*)\]/);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
}
async function solveNew(p, solved) {
  if (await p.$(".wiring")) {
    const rots = await p.evaluate(() => {
      const board = document.querySelector(".wiring");
      const cols = Number(board.dataset.cols), rows = Number(board.dataset.rows);
      const tiles = [...board.querySelectorAll(".wire-tile")].map((t) => Number(t.dataset.mask));
      const rot = (m, k) => { for (let i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15; return m; };
      const res = new Array(tiles.length).fill(0);
      const ok = (i, m) => {
        const x = i % cols, y = Math.floor(i / cols);
        if (y === 0 && m & 1) return false;
        if (x === cols - 1 && m & 2) return false;
        if (y === rows - 1 && m & 4) return false;
        if (x === 0 && m & 8) return false;
        if (y > 0 && !!(rot(tiles[i - cols], res[i - cols]) & 4) !== !!(m & 1)) return false;
        if (x > 0 && !!(rot(tiles[i - 1], res[i - 1]) & 2) !== !!(m & 8)) return false;
        return true;
      };
      const go = (i) => {
        if (i === tiles.length) return true;
        for (let k = 0; k < 4; k++) { if (ok(i, rot(tiles[i], k))) { res[i] = k; if (go(i + 1)) return true; } }
        return false;
      };
      go(0);
      return res;
    });
    // 全タイルを回し終える前でも、最後のランプが点くと自動送信されて結果画面に進む。
    for (let i = 0; i < rots.length; i++) {
      for (let k = 0; k < rots[i]; k++) {
        await p.click(`.wire-tile:nth-child(${i + 1})`);
        if (!(await p.$('.wire-tile[data-role="lamp"]:not(.lit)'))) return true;
      }
    }
    return true;
  }
  if (await p.$(".dining")) {
    const order = await p.evaluate(() => {
      const names = [...document.querySelectorAll(".seat-chip span")].map((s) => s.textContent);
      const clues = [...document.querySelectorAll(".log-box li")].map((l) => l.textContent.replace(/\s+/g, ""));
      const n = names.length;
      const perms = (k) => (k === 0 ? [[]] : perms(k - 1).flatMap((pp) => Array.from({ length: pp.length + 1 }, (_, i) => [...pp.slice(0, i), k - 1, ...pp.slice(i)])));
      const idx = (nm) => names.indexOf(nm);
      const holds = (c, o) => {
        const pos = (nm) => o.indexOf(idx(nm));
        let m;
        if ((m = c.match(/^(.+)は左から(\d+)番目の席だった$/))) return pos(m[1]) === Number(m[2]) - 1;
        if ((m = c.match(/^(.+)は端の席だった$/))) return pos(m[1]) === 0 || pos(m[1]) === n - 1;
        if ((m = c.match(/^(.+)と(.+)は隣どうしだった$/))) return Math.abs(pos(m[1]) - pos(m[2])) === 1;
        if ((m = c.match(/^(.+)と(.+)は隣ではなかった$/))) return Math.abs(pos(m[1]) - pos(m[2])) !== 1;
        if ((m = c.match(/^(.+)のすぐ右隣は(.+)だった$/))) return pos(m[2]) === pos(m[1]) + 1;
        if ((m = c.match(/^(.+)は(.+)より左に座っていた$/))) return pos(m[1]) < pos(m[2]);
        if ((m = c.match(/^(.+)と(.+)の間には、ちょうど1人座っていた$/))) return Math.abs(pos(m[1]) - pos(m[2])) === 2;
        throw new Error("unknown clue " + c);
      };
      const sol = perms(n).find((o) => clues.every((c) => holds(c, o)));
      return sol.map((i) => names[i]);
    });
    for (let s = 0; s < order.length; s++) {
      await p.click(`.seat-chip:has-text("${order[s]}")`);
      await p.click(`.seat:nth-child(${s + 1})`);
    }
    await p.click(".mg-area button.primary");
    return true;
  }
  if (await p.$(".clock-face")) {
    const ans = await p.evaluate(() => {
      const st = [...document.querySelectorAll(".clock-memo li")].map((l) => l.textContent.replace(/\s+/g, ""));
      const q = document.querySelector(".clock-q").textContent.replace(/\s+/g, "").replace(/時刻に、時計の針を合わせよ$/, "");
      const toMin = (t) => { const m = t.match(/(\d+)時間(?:(\d+)分)?|(\d+)分/); return m[1] ? Number(m[1]) * 60 + Number(m[2] ?? 0) : Number(m[3]); };
      const bl = st.find((t) => t.includes("執事の記録"));
      const bm = bl.match(/^(.+)のは午後(\d+)時(ちょうど|(\d+)分)/);
      const known = new Map([[bm[1], (Number(bm[2]) % 12) * 60 + (bm[4] ? Number(bm[4]) : 0)]]);
      for (let k = 0; k < 6; k++) for (const t of st) {
        const m = t.match(/^(.+)のは、(.+?)(\d+時間(?:\d+分)?|\d+分)(後だった|前のことだ|前だった)$/);
        if (!m) continue;
        const [, x, y, dur, kind] = m; const d = toMin(dur);
        if (kind === "後だった") { if (known.has(y) && !known.has(x)) known.set(x, known.get(y) + d); }
        else if (kind === "前のことだ") { if (known.has(y) && !known.has(x)) known.set(x, known.get(y) - d); }
        else if (known.has(x) && !known.has(y)) known.set(y, known.get(x) + d);
      }
      return ((known.get(q) % 720) + 720) % 720;
    });
    for (let h = 0; h < Math.floor(ans / 60); h++) await p.click('.clock-buttons button[data-d="60"]');
    for (let m = 0; m < (ans % 60) / 5; m++) await p.click('.clock-buttons button[data-d="5"]');
    await p.click(".clock-side button.primary");
    return true;
  }
  if (await p.$(".pw-main")) {
    for (let t = 0; t < 40; t++) {
      if (await solved()) break;
      const guess = await p.evaluate(() => {
        const slots = document.querySelectorAll(".pw-slot").length;
        const colors = document.querySelectorAll(".pw-color").length;
        const hist = [...document.querySelectorAll(".pw-log li")].map((li) => ({
          g: [...li.querySelectorAll("svg path")].map((pa) => pa.getAttribute("fill")),
          hit: li.querySelectorAll(".hit").length, blow: li.querySelectorAll(".blow").length,
        }));
        const pal = [...document.querySelectorAll(".pw-color svg path")].map((pa) => pa.getAttribute("fill"));
        const all = [];
        const rec = (cur) => { if (cur.length === slots) { all.push(cur); return; } for (let c = 0; c < colors; c++) if (!cur.includes(c)) rec([...cur, c]); };
        rec([]);
        const fb = (a, g) => { let h = 0, b = 0; g.forEach((x, i) => { if (a[i] === x) h++; else if (a.includes(x)) b++; }); return [h, b]; };
        return all.find((code) => hist.every((h) => { const g = h.g.map((f) => pal.indexOf(f)); const [hh, bb] = fb(code, g); return hh === h.hit && bb === h.blow; }));
      });
      await p.click(".pw-clear");
      for (const c of guess) await p.click(`.pw-color:nth-child(${c + 1})`);
      await p.click(".pw-main button.primary");
      await p.waitForTimeout(250);
    }
    return true;
  }
  if (await p.$(".spot-wrap")) {
    const idx = await p.evaluate(() => {
      const [a, b] = [...document.querySelectorAll(".spot-wrap .shelf")].map((s) => [...s.querySelectorAll(".shelf-slot")].map((x) => x.innerHTML));
      return a.map((h, i) => (h !== b[i] ? i : -1)).filter((i) => i >= 0);
    });
    for (const i of idx) await p.click(`.spot-panel:first-child .shelf-slot[data-i="${i}"]`);
    await p.click(".spot-actions button.primary");
    return true;
  }
  if (await p.$(".missing-stage")) {
    await p.waitForSelector(".missing-opt", { timeout: 15000 });
    const idx = await p.evaluate(() => {
      const left = new Set([...document.querySelectorAll(".missing-stage .shelf-slot")].map((x) => x.dataset.kind));
      return [...document.querySelectorAll(".missing-opt")].map((o, i) => (left.has(o.dataset.kind) ? -1 : i)).filter((i) => i >= 0);
    });
    for (const i of idx) await p.click(`.missing-opt[data-i="${i}"]`);
    await p.click(".missing-stage button.primary");
    return true;
  }
  if (await p.$(".gem-tray")) {
    const i = await p.evaluate(() => {
      const k = [...document.querySelectorAll(".gem-btn")].map((b) => b.innerHTML.replace(/rotate\([^)]*\)/, ""));
      return k.findIndex((x) => k.filter((y) => y === x).length === 1);
    });
    await p.click(`.gem-btn:nth-child(${i + 1})`);
    return true;
  }
  if (await p.$(".jig-board")) {
    const plan = await p.evaluate(() => {
      const cols = getComputedStyle(document.querySelector(".jig-board")).gridTemplateColumns.split(" ").length;
      return [...document.querySelectorAll(".jig-piece")].map((b) => {
        const [x, y, w, h] = b.querySelector("svg").getAttribute("viewBox").split(" ").map(Number);
        const deg = Number(/rotate\((-?\d+)deg\)/.exec(b.querySelector(".piece").style.transform)[1]);
        return { i: Number(b.dataset.i), slot: Math.round(y / h) * cols + Math.round(x / w), turns: ((4 - (deg / 90) % 4) % 4) };
      });
    });
    for (const pc of plan) {
      await p.click(`.jig-piece[data-i="${pc.i}"]`);
      for (let r = 0; r < pc.turns; r++) await p.click(".jig-actions button:not(.primary)");
      await p.click(`.jig-slot:nth-child(${pc.slot + 1})`);
    }
    await p.click(".jig-actions button.primary");
    return true;
  }
  if (await p.$(".shadow-wall")) {
    // 影の画像の名前(キー)から品を引く対応表は、サーバーのコードから読む
    const keys = SHADOW_KEYS();
    const picks = await p.evaluate((keys) => {
      const items = [...document.querySelectorAll(".shadow-piece")].map((im) => {
        const m = (im.getAttribute("src") || "").match(/shadow-([^.]+)\.webp/);
        return m ? keys.indexOf(m[1]) : -1;
      });
      return [...document.querySelectorAll(".shadow-opt")].map((b, i) => (items.includes(Number(b.dataset.item)) ? i : -1)).filter((i) => i >= 0);
    }, keys);
    for (const i of picks) await p.click(`.shadow-opt[data-i="${i}"]`);
    await p.click(".mg-area button.primary");
    return true;
  }
  if (await p.$(".perfume-stage")) {
    const drops = await p.evaluate(() => {
      const col = (el) => el.style.getPropertyValue("--liq").trim();
      const target = col(document.querySelector(".perfume-target .bottle"));
      const bases = [...document.querySelectorAll(".pf-base .bottle")].map(col);
      const max = Number((document.querySelector(".mg-intro strong")?.textContent || "3").replace(/\D/g, "")) || 3;
      const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
      const mix = (d) => { const t = d.reduce((a, b) => a + b, 0); if (!t) return null; return "#" + [0, 1, 2].map((k) => Math.round(bases.reduce((s, c, i) => s + hex(c)[k] * d[i], 0) / t).toString(16).padStart(2, "0")).join(""); };
      const rec = (d) => { if (d.length === bases.length) return mix(d) === target ? d : null; for (let x = 0; x <= max; x++) { const r = rec([...d, x]); if (r) return r; } return null; };
      return rec([]);
    });
    if (!drops) throw new Error("香水の調合: 答えが見つからない");
    for (let i = 0; i < drops.length; i++) for (let k = 0; k < drops[i]; k++) await p.click(`.pf-base:nth-child(${i + 1}) .pf-plus`);
    await p.click(".mg-area button.primary");
    return true;
  }
  if (await p.$(".seal-stage")) {
    const i = await p.evaluate(() => {
      const wax = document.querySelector(".seal-wax").dataset.cells.split("").map(Number);
      const n = Math.round(Math.sqrt(wax.length));
      const rot = (c) => c.map((_, i) => c[(n - 1 - (i % n)) * n + Math.floor(i / n)]);
      const flip = (c) => c.map((_, i) => c[Math.floor(i / n) * n + (n - 1 - (i % n))]);
      const rots = [];
      let x = wax;
      for (let k = 0; k < 4; k++, x = rot(x)) rots.push(x.join(""));
      return [...document.querySelectorAll(".seal-ring")].findIndex((b) => rots.includes(flip(b.dataset.cells.split("").map(Number)).join("")));
    });
    await p.click(`.seal-ring[data-i="${i}"]`);
    return true;
  }
  if (await p.$(".dance-floor")) {
    // 最初の光り方を見逃しても解けるよう、光り終わってから「もう一度見る」で順番を記録する
    await p.waitForSelector(".dance-replay:not([disabled])", { timeout: 30000 });
    await p.evaluate(() => {
      window.__danceSeen = [];
      new MutationObserver((ms) => {
        for (const m of ms) if (m.target.classList.contains("lit") && m.oldValue && !m.oldValue.includes("lit")) window.__danceSeen.push(Number(m.target.dataset.i));
      }).observe(document.querySelector(".dance-floor"), { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    });
    await p.click(".dance-replay");
    await p.waitForTimeout(300);
    await p.waitForSelector(".dance-replay:not([disabled])", { timeout: 30000 });
    const { seen, reverse } = await p.evaluate(() => ({ seen: window.__danceSeen, reverse: document.querySelector(".mg-intro").textContent.includes("逆の順番") }));
    for (const i of reverse ? [...seen].reverse() : seen) await p.click(`.dance-tile[data-i="${i}"]`);
    return true;
  }
  if (await p.$(".coin-table")) {
    const total = await p.$$eval(".coin", (cs) => cs.reduce((s, c) => s + Number(c.dataset.v), 0));
    await p.fill(".coin-input", String(total));
    await p.click(".coin-form button.primary");
    return true;
  }
  return false;
}

/** 今のミニゲームを解く。shot(名前) を渡すと途中の画面を保存する。 */
export async function solve(p, name, shot = async () => {}) {
  await p.waitForSelector(".mg-area .mg-intro", { timeout: 40000 });
  await p.waitForTimeout(300);
  const solved = async () => (await p.$(".mg-status.solved")) || !(await p.$(".mg-area"));
  if (await solveNew(p, solved)) return;
  if (await p.$(".statement")) {
    const n = (await p.$$(".statement")).length;
    for (let i = 0; i < n; i++) {
      await p.click(`.statement:nth-child(${i + 1})`);
      await p.waitForTimeout(250);
      if (await solved()) break;
    }
  } else if (await p.$(".fp-card")) {
    const target = await p.$eval(".fp-target svg", s => s.innerHTML);
    const cards = await p.$$eval(".fp-card", cs => cs.map(c => c.querySelector("svg").innerHTML)); // 持ち主の顔の絵より前にある指紋の絵
    await p.click(`.fp-card:nth-child(${cards.indexOf(target) + 1})`);
  } else if (await p.$(".cipher-input")) {
    const word = await p.evaluate(() => {
      const m = new Map([...document.querySelectorAll(".cipher-table .cell")].map(c => [c.querySelector(".sym").textContent, c.querySelector(".ltr").textContent]));
      return [...document.querySelectorAll(".cipher-text span")].map(s => m.get(s.textContent)).join("");
    });
    await p.fill(".cipher-input", word); await p.press(".cipher-input", "Enter");
  } else if (await p.$(".cam-map")) {
    // 映っている間に、目印・人物・品の組を読み取っておく(ほかの人を解いている間に映像が終わっていたら見直す)
    if (!(await p.$(".cam-person"))) {
      await p.waitForSelector(".cam-replay:not([hidden])", { timeout: 15000 });
      await p.click(".cam-replay");
    }
    await p.waitForSelector(".cam-person", { timeout: 15000 });
    const scene = await p.$$eval(".cam-person", fs => fs.map(f => ({ spot: f.dataset.spot, guest: f.querySelector("figcaption").textContent, item: f.querySelector(".obj-img").getAttribute("alt") ?? f.querySelector(".obj-img").textContent })));
    if (name === "A") await shot("cam-scene");
    await p.waitForSelector(".cam-ask:not([hidden])", { timeout: 15000 });
    if (name === "A") await shot("cam-questions");
    for (let guard = 0; guard < 6 && !(await solved()); guard++) {
      const q = await p.evaluate(() => ({
        lit: document.querySelector(".cam-mark.lit")?.dataset.spot ?? null,
        pickable: !!document.querySelector(".cam-map.pickable"),
        text: document.querySelector(".cam-qtext")?.textContent ?? "",
      }));
      let row;
      if (q.lit) row = scene.find(r => r.spot === q.lit);
      else row = scene.find(r => q.text.includes(r.guest)) ?? scene.find(r => q.text.includes(r.item));
      if (q.pickable) await p.click(`.cam-mark[data-spot="${row.spot}"]`);
      else if (q.lit) await p.click(`.cam-choice:has-text("${row.guest}")`);
      else await p.click(`.cam-choice:has-text("${row.item}")`);
      await p.waitForTimeout(150);
    }
  } else if (await p.$(".safe")) {
    for (let step = 0; step < 3; step++) {
      let best = -1, bestPos = 0;
      for (let k = 0; k < 40; k++) {
        const w = await p.$eval(".gauge-bar", b => parseFloat(b.style.width));
        const pos = Number(await p.textContent(".safe-num"));
        if (w > best) { best = w; bestPos = pos; }
        await p.keyboard.press("ArrowRight");
      }
      const cur = Number(await p.textContent(".safe-num"));
      const d = (bestPos - cur + 40) % 40;
      for (let k = 0; k < d; k++) await p.keyboard.press("ArrowRight");
      if (name === "A" && step === 0) await shot("safe");
      await p.keyboard.press("Enter");
    }
  } else if (await p.$(".mansion")) {
    if (name === "A") await shot("footprints");
    const n = (await p.$$(".mansion .room")).length;
    for (let i = 0; i < n; i++) {
      await p.click(`.mansion .room[data-room="${i}"] rect`, { force: true });
      await p.waitForTimeout(200);
      if (await solved()) break;
    }
  }
}
