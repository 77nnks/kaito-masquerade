// 設定画面。Esc キーか右上の歯車ボタンで開く。
// 1画面に詰めず、札(音・BGM・画面・操作)で切り替える。どの札もスクロールなしで収まる量にする。
import { el } from "./dom";
import { BGM_STYLES, type Track, playTrack } from "./music";
import { DEFAULT_PREFS, type Prefs, type WindowSize, onPrefs, prefs, resetPrefs, setPrefs } from "./prefs";
import { sfx } from "./sfx";

type Tab = "sound" | "bgm" | "screen" | "keys";
const TABS: { id: Tab; label: string }[] = [
  { id: "sound", label: "音量" },
  { id: "bgm", label: "BGM" },
  { id: "screen", label: "画面" },
  { id: "keys", label: "操作" },
];

const SIZES: { id: WindowSize; label: string; w: number; h: number }[] = [
  { id: "1280x820", label: "1280×820", w: 1280, h: 820 },
  { id: "1600x1000", label: "1600×1000", w: 1600, h: 1000 },
  { id: "1920x1080", label: "1920×1080", w: 1920, h: 1080 },
];

const isTauri = () => "__TAURI_INTERNALS__" in window;

let overlay: HTMLElement | null = null;
let tab: Tab = "sound";
let ctx: { scene: () => Track; inGame: () => boolean } = { scene: () => "waltz", inGame: () => false };
/** 試聴中の場面(閉じるときにもとの場面の曲へ戻す) */
let previewing = false;

export function initSettings(opts: typeof ctx) {
  ctx = opts;
  applyLook(prefs());
  // ブラウザは操作なしに全画面にできないので、保存値ではなく今の表示に合わせる
  if (!isTauri()) setPrefs({ fullscreen: !!document.fullscreenElement });
  onPrefs((p, changed) => {
    if (changed.some((k) => k === "bigText" || k === "reduceMotion")) applyLook(p);
    if (changed.includes("fullscreen")) void applyFullscreen(p.fullscreen);
    if (changed.includes("windowSize")) void applyWindowSize(p.windowSize);
  });
  // 配布版(Tauri)は前回の表示モード・ウィンドウの大きさで始める
  if (isTauri()) {
    if (prefs().fullscreen) void applyFullscreen(true);
    else if (prefs().windowSize !== DEFAULT_PREFS.windowSize) void applyWindowSize(prefs().windowSize);
  }
  document.addEventListener("fullscreenchange", () => {
    if (!isTauri()) setPrefs({ fullscreen: !!document.fullscreenElement });
  });
  // いちばん先(window の捕捉段階)でキーを受け取る。設定画面を開いている間は、
  // 裏の画面(金庫破りの矢印キーなど)にキーを渡さない
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        toggleSettings();
      } else if (e.key === "F11") {
        e.preventDefault();
        e.stopPropagation();
        setPrefs({ fullscreen: !prefs().fullscreen });
      } else if (overlay) {
        e.stopPropagation();
      }
    },
    { capture: true },
  );
}

function applyLook(p: Prefs) {
  document.documentElement.classList.toggle("big-text", p.bigText);
  document.documentElement.classList.toggle("reduce-motion", p.reduceMotion);
}

async function applyFullscreen(on: boolean) {
  try {
    if (isTauri()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(on);
    } else if (on && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else if (!on && document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch {
    // ブラウザが許さなかったときは、設定の表示をもとに戻す
    if (!isTauri() && on !== !!document.fullscreenElement) setPrefs({ fullscreen: !!document.fullscreenElement });
  }
}

async function applyWindowSize(id: WindowSize) {
  if (!isTauri()) return;
  const s = SIZES.find((x) => x.id === id) ?? SIZES[0];
  try {
    const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    if (await w.isFullscreen()) return;
    await w.setSize(new LogicalSize(s.w, s.h));
    await w.center();
  } catch {
    /* 大きさを変えられない環境では何もしない */
  }
}

export function isSettingsOpen() {
  return !!overlay;
}

export function toggleSettings() {
  if (overlay) closeSettings();
  else openSettings();
}

export function openSettings(start?: Tab) {
  if (overlay) return;
  if (start) tab = start;
  overlay = el(`<div class="settings-overlay" role="dialog" aria-label="設定"></div>`);
  overlay.addEventListener("pointerdown", (e) => {
    if (e.target === overlay) closeSettings();
  });
  // 裏の入力欄などに残ったフォーカスを外し、設定画面の中へ移す
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.append(overlay);
  render();
  overlay.querySelector<HTMLButtonElement>(".settings-tabs button.on")?.focus();
}

export function closeSettings() {
  overlay?.remove();
  overlay = null;
  if (previewing) {
    previewing = false;
    playTrack(ctx.scene(), true);
  }
}

function render() {
  if (!overlay) return;
  const p = prefs();
  overlay.innerHTML = `
    <div class="settings-panel">
      <div class="settings-head">
        <h2>設定</h2>
        ${ctx.inGame() ? `<span class="settings-note">開いている間も時間は進みます</span>` : ""}
        <button class="settings-close" title="閉じる(Esc)">閉じる <kbd>Esc</kbd></button>
      </div>
      <div class="settings-body">
        <nav class="settings-tabs">${TABS.map((t) => `<button data-tab="${t.id}" class="${t.id === tab ? "on" : ""}">${t.label}</button>`).join("")}</nav>
        <section class="settings-page">${page(p)}</section>
      </div>
    </div>`;
  overlay.querySelector(".settings-close")!.addEventListener("click", closeSettings);
  overlay.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      tab = b.dataset.tab as Tab;
      render();
    }),
  );
  wire(overlay);
}

function slider(key: "master" | "bgm" | "sfx", label: string, toggle?: "bgmOn" | "sfxOn") {
  const p = prefs();
  const on = toggle ? p[toggle] : true;
  return `<div class="set-row">
    <span class="set-label">${label}</span>
    <input type="range" min="0" max="100" step="5" value="${p[key]}" data-range="${key}" ${on ? "" : "disabled"} />
    <span class="set-val" data-val="${key}">${p[key]}</span>
    ${toggle ? `<button class="set-toggle ${on ? "on" : ""}" data-toggle="${toggle}">${on ? "入" : "切"}</button>` : `<span></span>`}
  </div>`;
}

function choice<K extends keyof Prefs>(key: K, label: string, options: { v: Prefs[K]; text: string }[], disabled = false) {
  const cur = prefs()[key];
  return `<div class="set-row choice">
    <span class="set-label">${label}</span>
    <div class="set-choices">${options
      .map((o) => `<button data-choice="${key}" data-v="${String(o.v)}" class="${o.v === cur ? "on" : ""}" ${disabled ? "disabled" : ""}>${o.text}</button>`)
      .join("")}</div>
  </div>`;
}

function page(p: Prefs): string {
  switch (tab) {
    case "sound":
      return `
        ${slider("master", "全体の音量")}
        ${slider("bgm", "BGM", "bgmOn")}
        ${slider("sfx", "効果音", "sfxOn")}
        ${choice("sfxStyle", "効果音の種類", [
          { v: "classic", text: "標準" },
          { v: "comical", text: "にぎやか" },
        ])}
        <div class="set-row"><span class="set-label"></span><button class="set-try" data-try="sfx">効果音を鳴らしてみる</button></div>`;
    case "bgm":
      return `
        <div class="bgm-cards">${BGM_STYLES.map(
          (s) => `<button class="bgm-card ${s.id === p.bgmStyle ? "on" : ""}" data-choice="bgmStyle" data-v="${s.id}">
            <span class="bgm-name">${s.name}</span><span class="bgm-desc">${s.desc}</span></button>`,
        ).join("")}</div>
        <div class="set-row">
          <span class="set-label">場面ごとに聴く</span>
          <div class="set-choices">
            <button data-preview="waltz">舞踏会</button><button data-preview="investigate">捜査</button><button data-preview="tension">告発</button>
          </div>
        </div>
        ${p.bgmOn ? "" : `<p class="set-hint">BGM が「切」になっています。「音量」の札で入にすると鳴ります。</p>`}`;
    case "screen":
      return `
        ${choice("fullscreen", "表示", [
          { v: false, text: "ウィンドウ" },
          { v: true, text: "全画面" },
        ])}
        ${choice(
          "windowSize",
          "ウィンドウの大きさ",
          SIZES.map((s) => ({ v: s.id, text: s.label })),
          !isTauri() || p.fullscreen,
        )}
        ${isTauri() ? "" : `<p class="set-hint">ブラウザで遊んでいるときは、ブラウザの大きさに合わせます。</p>`}
        ${choice("bigText", "文字の大きさ", [
          { v: false, text: "標準" },
          { v: true, text: "大きめ" },
        ])}
        ${choice("reduceMotion", "画面の動き", [
          { v: false, text: "ふつう" },
          { v: true, text: "控えめ" },
        ])}`;
    case "keys":
      return `
        <table class="keys-table">
          <tr><td><kbd>Esc</kbd></td><td>設定を開く・閉じる</td></tr>
          <tr><td><kbd>F11</kbd></td><td>全画面とウィンドウを切り替える</td></tr>
          <tr><td><kbd>←</kbd><kbd>→</kbd> <kbd>Enter</kbd></td><td>ミニゲームによっては、矢印キーで選んで Enter で決める</td></tr>
        </table>
        <div class="set-row"><span class="set-label">初期値に戻す</span><button class="set-reset">すべての設定を初期値に戻す</button></div>`;
  }
}

function wire(root: HTMLElement) {
  root.querySelectorAll<HTMLInputElement>("[data-range]").forEach((r) => {
    const key = r.dataset.range as "master" | "bgm" | "sfx";
    r.addEventListener("input", () => {
      setPrefs({ [key]: Number(r.value) });
      root.querySelector(`[data-val="${key}"]`)!.textContent = r.value;
    });
    if (key === "sfx" || key === "master") r.addEventListener("change", () => sfx("correct"));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-toggle]").forEach((b) =>
    b.addEventListener("click", () => {
      const key = b.dataset.toggle as "bgmOn" | "sfxOn";
      setPrefs({ [key]: !prefs()[key] });
      render();
    }),
  );
  root.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      const key = b.dataset.choice as keyof Prefs;
      const raw = b.dataset.v!;
      const v = raw === "true" ? true : raw === "false" ? false : raw;
      setPrefs({ [key]: v } as Partial<Prefs>);
      if (key === "sfxStyle") sfx("correct");
      render();
    }),
  );
  root.querySelectorAll<HTMLButtonElement>("[data-preview]").forEach((b) =>
    b.addEventListener("click", () => {
      previewing = true;
      playTrack(b.dataset.preview as Track, true);
      root.querySelectorAll("[data-preview]").forEach((x) => x.classList.toggle("on", x === b));
    }),
  );
  root.querySelector<HTMLButtonElement>("[data-try]")?.addEventListener("click", () => {
    sfx("correct");
    setTimeout(() => sfx("wrong"), 600);
    setTimeout(() => sfx("reveal"), 1300);
  });
  const reset = root.querySelector<HTMLButtonElement>(".set-reset");
  reset?.addEventListener("click", () => {
    // 押し間違いを防ぐため、2回押しで戻す
    if (!reset.classList.contains("armed")) {
      reset.classList.add("armed");
      reset.textContent = "もう一度押すと戻します";
      return;
    }
    resetPrefs();
    render();
  });
}

