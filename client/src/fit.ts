// 窓の大きさに合わせて、画面全体を拡大・縮小する。
// 基準の大きさ(1280×800)で組んだ画面を、窓の幅と高さの小さいほうの比率で拡大する。
// 大きな窓や全画面では文字も絵も大きくなり、小さな窓では少し縮んでスクロールを出さない。
//
// CSS の zoom をかけると 100vh も一緒に拡大されてしまい、縮小時は下が空き、拡大時ははみ出す。
// そのため、拡大前の大きさに直した窓の高さと幅を --vh / --vw に入れ、CSS は 100vh の代わりにこれを使う。

export const BASE_W = 1280;
export const BASE_H = 800;
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 2;

export function zoomFor(w: number, h: number): number {
  const z = Math.min(w / BASE_W, h / BASE_H);
  return Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z)) * 1000) / 1000;
}

function apply() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const z = zoomFor(w, h);
  const root = document.documentElement;
  root.style.zoom = String(z);
  root.style.setProperty("--zoom", String(z));
  root.style.setProperty("--vh", `${h / z}px`);
  root.style.setProperty("--vw", `${w / z}px`);
}

export function fitToWindow() {
  apply();
  window.addEventListener("resize", apply);
}

/**
 * ミニゲームの中身を、舞台の空いている高さに合わせて大きく見せる。
 * 遊び始めに一度だけ拡大率を決め(最大 max 倍)、その後は中身が増えてはみ出したときだけ縮める。
 * 遊んでいる途中で大きさが変わり続けないようにするため、途中で大きくはしない(窓の大きさを変えたときは決め直す)。
 */
export function growToFit(area: HTMLElement, max = 1.5) {
  let scale = 1;
  const set = (s: number) => {
    scale = Math.round(s * 100) / 100;
    area.style.zoom = scale === 1 ? "" : String(scale);
  };
  // 中身(重ねて出す絵や印は除く)の、画面上での高さ
  const contentHeight = () => {
    let top = Infinity;
    let bottom = -Infinity;
    for (const c of Array.from(area.children) as HTMLElement[]) {
      const st = getComputedStyle(c);
      if (st.position === "absolute" || st.position === "fixed" || st.display === "none") continue;
      const r = c.getBoundingClientRect();
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom + parseFloat(st.marginBottom || "0") * scale);
    }
    return bottom > top ? bottom - top : 0;
  };
  const overflowRatio = () => {
    const avail = area.getBoundingClientRect().height;
    const h = contentHeight();
    const byH = h > 0 ? avail / h : 1;
    const byW = area.scrollWidth > area.clientWidth + 1 ? area.clientWidth / area.scrollWidth : Infinity;
    return Math.min(byH, byW);
  };
  const fit = (allowGrow: boolean) => {
    if (!area.isConnected) return;
    const r = overflowRatio();
    if (r < 0.99) set(Math.max(1, scale * r * 0.98));
    else if (allowGrow && r > 1.06) {
      set(Math.min(max, scale * r * 0.97));
      // 幅が狭くなって折り返し、はみ出したら縮め直す
      const r2 = overflowRatio();
      if (r2 < 1) set(Math.max(1, scale * r2 * 0.98));
    }
  };
  fit(true);
  let pending = 0;
  const later = (allowGrow: boolean) => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => fit(allowGrow));
  };
  // 正解・不正解のはんこなど、重ねて出すだけのものが出入りしたときは測り直さない(画面が動かないように)
  const isOverlay = (n: Node) => n instanceof HTMLElement && (n.classList.contains("stamp") || n.classList.contains("countdown"));
  const mo = new MutationObserver((list) => {
    if (list.every((m) => [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)].every(isOverlay))) return;
    later(false);
  });
  mo.observe(area, { childList: true, subtree: true });
  const onResize = () => {
    if (!area.isConnected) {
      window.removeEventListener("resize", onResize);
      mo.disconnect();
      return;
    }
    set(1);
    later(true);
  };
  window.addEventListener("resize", onResize);
}
