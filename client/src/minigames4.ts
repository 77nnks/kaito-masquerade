// 絵で解くミニゲーム2本の画面(影絵合わせ・香水の調合)。絵は ChatGPT で描いた画像。
import { type PerfumePuzzle, SHADOW_ITEM_LABEL, type ShadowPuzzle } from "../../shared/src/protocol";
import { mixPerfume } from "../../server/src/game/minigames4";
import { imageUrl } from "./assets";
import { el } from "./dom";
import type { MinigameView } from "./minigames";
import { sfx } from "./sfx";

function status(root: HTMLElement, first: string) {
  const line = el(`<p class="mg-status">${first}</p>`);
  root.append(line);
  return {
    note(text: string) {
      line.className = "mg-status";
      line.textContent = text;
    },
    wrong(penaltyMs: number) {
      line.className = "mg-status wrong";
      line.textContent = `ちがいます! ペナルティ合計 +${penaltyMs / 1000}秒`;
    },
    solved(penaltyMs: number) {
      line.className = "mg-status solved";
      line.textContent = `正解! ${penaltyMs ? `(ペナルティ +${penaltyMs / 1000}秒) ` : ""}ほかの探偵を待っています…`;
    },
  };
}

/** 品の絵(なければ名前の札) */
function objImg(i: number, size: number): string {
  const url = imageUrl(`obj-${i}`);
  return url
    ? `<img class="obj-img" src="${url}" alt="" style="width:${size}px;height:${size}px" draggable="false"/>`
    : `<span class="obj-img obj-none" style="width:${size}px;height:${size}px">${SHADOW_ITEM_LABEL[i]}</span>`;
}

export function shadow(root: HTMLElement, p: ShadowPuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">壁に映った影絵は、怪盗が持ち出そうとしている品の影。重なった影をよく見て、影を作っている品を<strong>${p.count}つ</strong>選べ。${
      p.shadows.some((s) => s.rot !== 0 || s.flip) ? "影は傾いたり、裏返しになったりしています。" : ""
    }</div>`),
  );
  const wall = el(`<div class="shadow-wall"></div>`);
  for (const s of p.shadows) {
    const url = imageUrl(`shadow-${s.key}`);
    const t = `translate(-50%,-50%) rotate(${s.rot}deg) scale(${s.flip ? -s.scale : s.scale}, ${s.scale})`;
    wall.append(
      el(
        url
          ? `<img class="shadow-piece" src="${url}" alt="" draggable="false" style="left:${s.x * 100}%;top:${s.y * 100}%;transform:${t}"/>`
          : `<span class="shadow-piece shadow-none" style="left:${s.x * 100}%;top:${s.y * 100}%;transform:${t}">?</span>`,
      ),
    );
  }
  root.append(wall);
  const picked = new Set<number>();
  let done = false;
  const opts = el(`<div class="shadow-options"></div>`);
  const submit = el(`<button class="primary">この品の影だ</button>`) as HTMLButtonElement;
  const render = () => {
    opts.querySelectorAll<HTMLElement>(".shadow-opt").forEach((b) => b.classList.toggle("marked", picked.has(Number(b.dataset.i))));
    submit.disabled = done || picked.size !== p.count;
  };
  p.options.forEach((item, i) => {
    const b = el(`<button class="shadow-opt" data-i="${i}" data-item="${item}">${objImg(item, 56)}<small>${SHADOW_ITEM_LABEL[item]}</small></button>`);
    b.addEventListener("click", () => {
      if (done) return;
      if (picked.has(i)) picked.delete(i);
      else if (picked.size < p.count) picked.add(i);
      render();
    });
    opts.append(b);
  });
  root.append(opts, submit);
  const st = status(root, `品を${p.count}つ選んで「この品の影だ」。まちがえると5秒加算されます。`);
  submit.addEventListener("click", () => send([...picked].sort((x, y) => x - y).join(",")));
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        wall.classList.add("solved");
        st.solved(penalty);
      } else {
        sfx("wrong");
        st.wrong(penalty);
      }
      render();
    },
  };
}

function bottle(color: string | null, size: number, cls = ""): string {
  const url = imageUrl("perfume-bottle");
  const c = color ?? "transparent";
  return url
    ? `<span class="bottle ${cls}" style="--liq:${c};width:${size}px;height:${size}px;-webkit-mask-image:url(${url});mask-image:url(${url})"><img src="${url}" alt="" draggable="false"/></span>`
    : `<span class="bottle bottle-none ${cls}" style="--liq:${c};width:${size}px;height:${size}px"></span>`;
}

export function perfume(root: HTMLElement, p: PerfumePuzzle, send: (a: string) => void): MinigameView {
  root.append(
    el(`<div class="mg-intro">怪盗が残した香水の色(見本)と同じになるよう、元の香水を何滴ずつ混ぜるかを決めて「調合する」。1本あたり最大<strong>${p.maxDrops}滴</strong>。割合が同じなら滴数がちがっても正解です。</div>`),
  );
  const drops = p.bases.map(() => 0);
  let done = false;
  const stage = el(`<div class="perfume-stage">
    <div class="perfume-target"><div class="pf-label">見本</div>${bottle(p.target, 120)}</div>
    <div class="perfume-mix"><div class="pf-label">あなたの調合</div><div class="pf-mix-bottle"></div></div>
  </div>`);
  const bases = el(`<div class="perfume-bases"></div>`);
  const mixBox = stage.querySelector(".pf-mix-bottle")!;
  const submit = el(`<button class="primary">調合する</button>`) as HTMLButtonElement;
  const render = () => {
    mixBox.innerHTML = bottle(mixPerfume(p.bases, drops), 120);
    bases.querySelectorAll<HTMLElement>(".pf-count").forEach((x, i) => (x.textContent = `${drops[i]}滴`));
    submit.disabled = done || drops.every((d) => d === 0);
  };
  p.bases.forEach((c, i) => {
    const row = el(`<div class="pf-base">${bottle(c, 64)}<div class="pf-ctrl"><button class="pf-minus" aria-label="減らす">−</button><b class="pf-count"></b><button class="pf-plus" aria-label="増やす">＋</button></div></div>`);
    row.querySelector(".pf-minus")!.addEventListener("click", () => {
      if (done || drops[i] === 0) return;
      drops[i]--;
      render();
    });
    row.querySelector(".pf-plus")!.addEventListener("click", () => {
      if (done || drops[i] >= p.maxDrops) return;
      drops[i]++;
      render();
    });
    bases.append(row);
  });
  root.append(stage, bases, submit);
  const st = status(root, "＋/−で滴数を決めて「調合する」。まちがえると5秒加算されます。");
  submit.addEventListener("click", () => send(drops.join(",")));
  render();
  return {
    onResult(correct, penalty) {
      if (correct) {
        done = true;
        stage.classList.add("solved");
        st.solved(penalty);
      } else {
        sfx("wrong");
        st.wrong(penalty);
      }
      render();
    },
  };
}
