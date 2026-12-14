// 情報の多い画面を、数枚のページに分けて見せる部品。
// 上に見出しの札(どのページにも飛べる)、下に「戻る / 次へ」。
// 最後のページだけに出したいもの(準備OKのボタンなど)は last に渡す。

export interface Page {
  label: string;
  body: HTMLElement;
}

export interface PagerOptions {
  /** 最後のページの「次へ」の代わりに置くもの */
  last?: HTMLElement;
  /** どのページでも下に置くもの(結末の「もう一度遊ぶ」など) */
  footer?: HTMLElement;
  /** ページを変えたとき(効果音など) */
  onChange?: (index: number) => void;
  /** 始めのページ */
  start?: number;
  className?: string;
}

export function pager(pages: Page[], opts: PagerOptions = {}): HTMLElement {
  const root = document.createElement("div");
  root.className = `pager ${opts.className ?? ""}`;
  const tabs = document.createElement("div");
  tabs.className = "pager-tabs";
  const body = document.createElement("div");
  body.className = "pager-body";
  const nav = document.createElement("div");
  nav.className = "pager-nav";
  root.append(tabs, body, nav);

  const tabBtns = pages.map((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pager-tab";
    b.innerHTML = `<span class="pager-no">${i + 1}</span>${p.label}`;
    b.addEventListener("click", () => show(i));
    tabs.append(b);
    return b;
  });
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "pager-prev";
  prev.textContent = "◀ 戻る";
  const next = document.createElement("button");
  next.type = "button";
  next.className = "pager-next primary";
  const slot = document.createElement("div");
  slot.className = "pager-last";
  if (opts.last) slot.append(opts.last);
  nav.append(prev, slot, next);
  if (opts.footer) {
    opts.footer.classList.add("pager-footer");
    root.append(opts.footer);
  }

  let cur = -1;
  function show(i: number) {
    if (i === cur || i < 0 || i >= pages.length) return;
    cur = i;
    body.replaceChildren(pages[i].body);
    pages[i].body.classList.remove("page-in");
    void pages[i].body.offsetWidth;
    pages[i].body.classList.add("page-in");
    tabBtns.forEach((b, j) => {
      b.classList.toggle("on", j === i);
      b.classList.toggle("seen", j < i);
    });
    const isLast = i === pages.length - 1;
    prev.style.visibility = i === 0 ? "hidden" : "";
    next.style.display = isLast ? "none" : "";
    next.textContent = `次へ: ${pages[Math.min(i + 1, pages.length - 1)].label} ▶`;
    slot.style.display = isLast ? "" : "none";
    opts.onChange?.(i);
  }
  prev.addEventListener("click", () => show(cur - 1));
  next.addEventListener("click", () => show(cur + 1));
  show(Math.max(0, Math.min(opts.start ?? 0, pages.length - 1)));
  return root;
}

/** HTML 文字列からページの中身を作る */
export function pageEl(html: string, className = ""): HTMLElement {
  const d = document.createElement("div");
  d.className = `page ${className}`;
  d.innerHTML = html;
  return d;
}
