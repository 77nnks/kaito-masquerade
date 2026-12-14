// 展示品・宝石・肖像画の絵(SVG)。色と飾りの違いがはっきり見えるように描く。
// assets/manifest.json に "item-<種類>" の画像があれば、品物の形はそちらを使う(色と飾りは上に重ねる)。
import { type GemParams, ITEM_COLORS, type ItemKind, type SceneItem } from "../../shared/src/protocol";
import { imageUrl } from "./assets";
import { guestSvg } from "./guests";

const INK = "#1a1220";
const GOLD = "#d9b45a";

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, "0")).join("")}`;
}

/** 品物の形。c は本体の色、d は飾りの色 */
const SHAPES: Record<ItemKind, (c: string, d: string) => string> = {
  vase: (c) => `<path d="M22 8 H38 V13 C38 16 46 22 46 34 C46 46 38 52 30 52 C22 52 14 46 14 34 C14 22 22 16 22 13 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`,
  candle: (c) => `<rect x="26" y="18" width="8" height="24" fill="#efe4c9" stroke="${INK}" stroke-width="1.5"/><path d="M30 6 C27 11 27 15 30 17 C33 15 33 11 30 6 Z" fill="#ffcf6b"/>
    <path d="M16 42 H44 L40 48 H20 Z M24 48 H36 V54 H24 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`,
  clock: (c) => `<path d="M14 54 V22 C14 12 46 12 46 22 V54 Z" fill="${c}" stroke="${INK}" stroke-width="2"/><circle cx="30" cy="28" r="10" fill="#efe4c9" stroke="${INK}" stroke-width="1.5"/>
    <path d="M30 28 V21 M30 28 L35 31" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
  bust: (c) => `<ellipse cx="30" cy="18" rx="9" ry="10" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M14 44 C14 32 22 28 30 28 C38 28 46 32 46 44 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>
    <rect x="18" y="44" width="24" height="10" fill="${shade(c, 0.7)}" stroke="${INK}" stroke-width="2"/>`,
  painting: (c) => `<rect x="10" y="10" width="40" height="40" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><rect x="15" y="15" width="30" height="30" fill="${c}"/>
    <path d="M15 40 L25 28 L32 36 L37 31 L45 40 V45 H15 Z" fill="${shade(c, 0.6)}"/><circle cx="38" cy="22" r="3" fill="#efe4c9"/>`,
  books: (c) => `<rect x="12" y="38" width="36" height="8" fill="${c}" stroke="${INK}" stroke-width="2"/><rect x="15" y="30" width="32" height="8" fill="${shade(c, 0.7)}" stroke="${INK}" stroke-width="2"/>
    <rect x="11" y="46" width="38" height="8" fill="${shade(c, 1.25)}" stroke="${INK}" stroke-width="2"/><path d="M36 30 L44 12 L48 14 L41 30 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`,
  goblet: (c) => `<path d="M16 10 H44 C44 26 38 32 30 32 C22 32 16 26 16 10 Z" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M28 32 H32 V46 H28 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>
    <path d="M18 52 C18 46 42 46 42 52 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`,
  mask: (c) => `<path d="M6 24 C14 12 24 14 30 20 C36 14 46 12 54 24 C52 38 40 44 32 38 Q30 36 28 38 C20 44 8 38 6 24 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="19" cy="26" rx="6" ry="4" fill="${INK}"/><ellipse cx="41" cy="26" rx="6" ry="4" fill="${INK}"/><path d="M8 40 L4 54 M10 42 L10 54" stroke="${GOLD}" stroke-width="2"/>`,
  perfume: (c) => `<rect x="26" y="8" width="8" height="10" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/><path d="M16 26 C16 18 44 18 44 26 V48 C44 53 16 53 16 48 Z" fill="${c}" stroke="${INK}" stroke-width="2" fill-opacity="0.85"/>
    <path d="M22 26 V44" stroke="#ffffff88" stroke-width="3" stroke-linecap="round"/>`,
  globe: (c) => `<circle cx="30" cy="26" r="16" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M20 18 C26 22 24 30 30 32 C36 34 34 24 40 22" fill="none" stroke="${shade(c, 0.55)}" stroke-width="3"/>
    <path d="M12 26 A18 18 0 0 0 48 26" fill="none" stroke="${GOLD}" stroke-width="2.5"/><path d="M30 44 V50 M20 54 H40" stroke="${INK}" stroke-width="3"/>`,
  teapot: (c) => `<path d="M14 26 C14 18 42 18 42 26 V40 C42 48 14 48 14 40 Z" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M42 28 C52 26 52 40 42 40" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M14 30 L4 22 L8 20 L16 28" fill="${c}" stroke="${INK}" stroke-width="2"/><circle cx="28" cy="16" r="3" fill="${GOLD}" stroke="${INK}"/>`,
  musicbox: (c) => `<rect x="10" y="28" width="40" height="22" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M10 28 L16 14 H44 L50 28" fill="${shade(c, 1.2)}" stroke="${INK}" stroke-width="2"/>
    <path d="M50 38 H56 M56 34 V42" stroke="${GOLD}" stroke-width="2.5"/>`,
};

/** 飾り(0: なし、1: 金の帯、2: 白い星) */
function ornament(detail: number): string {
  if (detail === 1) return `<rect x="12" y="36" width="36" height="4" fill="${GOLD}" opacity="0.95"/>`;
  if (detail === 2) return `<path d="M30 30 l2.2 4.6 5 .6 -3.7 3.4 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -3.7 -3.4 5 -.6z" fill="#fff" stroke="${INK}" stroke-width="0.8"/>`;
  return "";
}

export function itemSvg(it: SceneItem, size = 64): string {
  const c = ITEM_COLORS[it.color];
  const url = imageUrl(`item-${it.kind}`);
  const body = url ? `<image href="${url}" x="4" y="4" width="52" height="52"/>` : SHAPES[it.kind](c, GOLD);
  const tint = url ? `<rect x="22" y="52" width="16" height="5" rx="2" fill="${c}"/>` : "";
  return `<svg class="item-svg" viewBox="0 0 60 60" width="${size}" height="${size}"><g transform="${it.flip ? "translate(60 0) scale(-1 1)" : ""}">${body}${ornament(it.detail)}${tint}</g></svg>`;
}

// ---------------- 宝石 ----------------

const GEM_COLORS = ["#d6304a", "#3a7bd5", "#3fae6a", "#9b59d0", "#e0b23c"];

export function gemSvg(g: GemParams, size = 72): string {
  const c = GEM_COLORS[g.color % GEM_COLORS.length];
  const R = 24;
  const outline =
    g.shape === 0
      ? Array.from({ length: g.facets }, (_, i) => {
          const a = (i / g.facets) * Math.PI * 2 - Math.PI / 2;
          return `${(30 + Math.cos(a) * R).toFixed(1)},${(30 + Math.sin(a) * R).toFixed(1)}`;
        }).join(" ")
      : g.shape === 1
        ? `30,4 52,24 30,56 8,24`
        : `14,10 46,10 54,30 46,50 14,50 6,30`;
  // 面の線: 中心から外へ facets 本
  const lines = Array.from({ length: g.facets }, (_, i) => {
    const a = (i / g.facets) * Math.PI * 2 - Math.PI / 2;
    return `<line x1="30" y1="30" x2="${(30 + Math.cos(a) * R * 0.95).toFixed(1)}" y2="${(30 + Math.sin(a) * R * 0.95).toFixed(1)}"/>`;
  }).join("");
  const sp = [
    [20, 18],
    [40, 18],
    [40, 40],
    [20, 40],
  ][g.spark % 4];
  const inc = ["", `<circle cx="34" cy="34" r="2.2" fill="${INK}" opacity="0.7"/>`, `<path d="M24 34 l6 -3" stroke="${INK}" stroke-width="1.6" opacity="0.7"/>`][g.inclusion % 3];
  return `<svg class="gem-svg" viewBox="0 0 60 60" width="${size}" height="${size}"><g transform="rotate(${g.rot} 30 30)">
    <polygon points="${outline}" fill="${c}" stroke="${INK}" stroke-width="2"/>
    <clipPath id="gc${g.shape}-${g.facets}"><polygon points="${outline}"/></clipPath>
    <g clip-path="url(#gc${g.shape}-${g.facets})" stroke="#ffffff70" stroke-width="1.2">${lines}<circle cx="30" cy="30" r="9" fill="${shade(c, 1.3)}" stroke="#ffffff90"/></g>
    ${inc}<path d="M${sp[0]} ${sp[1] - 5} L${sp[0] + 1.5} ${sp[1] - 1.5} L${sp[0] + 5} ${sp[1]} L${sp[0] + 1.5} ${sp[1] + 1.5} L${sp[0]} ${sp[1] + 5} L${sp[0] - 1.5} ${sp[1] + 1.5} L${sp[0] - 5} ${sp[1]} L${sp[0] - 1.5} ${sp[1] - 1.5} Z" fill="#fff"/>
  </g></svg>`;
}

// ---------------- 肖像画 ----------------

const PERSONA_NAMES = [
  "紅薔薇の伯爵夫人",
  "白髭の老提督",
  "銀狐の画商",
  "眠たげな詩人",
  "双子の姉",
  "双子の弟",
  "仮面の楽団長",
  "遅れてきた令嬢",
  "古書蒐集家",
  "無口な庭師",
  "噂好きの男爵",
  "旅の占い師",
];
const PORTRAIT_BG = [
  ["#3a0e1c", "#8c1f3a"],
  ["#14203a", "#3a7bd5"],
  ["#1d2a1a", "#3fae6a"],
  ["#2a1834", "#9b59d0"],
];
const MASKS = ["red", "blue", "gold", "green"] as const;

/** 額縁つきの肖像画(300×300)。破片はこの絵を切り分けて使う */
export function portraitSvgInner(p: { persona: number; mask: number; bg: number; seed: number }): string {
  const url = imageUrl(`portrait-${p.persona}`);
  const [dark, light] = PORTRAIT_BG[p.bg % PORTRAIT_BG.length];
  const guest = guestSvg(
    { id: p.persona, name: PERSONA_NAMES[p.persona % 12], mask: MASKS[p.mask % 4], height: "tall", gloves: p.seed % 2 ? "white" : "black", perfume: (["rose", "jasmine", "none"] as const)[p.seed % 3] },
    150,
  )
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");
  // 背景の模様(破片の向きが分かるように、上下左右で違う飾り)
  const stars = Array.from({ length: 7 }, (_, i) => {
    const x = 30 + ((p.seed * (i + 3) * 37) % 240);
    const y = 30 + ((p.seed * (i + 7) * 53) % 90);
    return `<circle cx="${x}" cy="${y}" r="${1.5 + (i % 3)}" fill="#f6dc8c" opacity="0.7"/>`;
  }).join("");
  const inner = url
    ? `<image href="${url}" x="20" y="20" width="260" height="260" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="20" y="20" width="260" height="260" fill="${dark}"/>
       <circle cx="${70 + (p.seed % 160)}" cy="70" r="30" fill="#efe4c9" opacity="0.85"/>${stars}
       <path d="M20 230 Q150 200 280 230 V280 H20 Z" fill="${light}" opacity="0.5"/>
       <path d="M20 20 H90 C70 60 60 140 40 280 H20 Z" fill="${light}" opacity="0.35"/>
       <g transform="translate(95 40) scale(1.1)">${guest}</g>`;
  return `${inner}<rect x="10" y="10" width="280" height="280" fill="none" stroke="${GOLD}" stroke-width="20"/>
    <rect x="2" y="2" width="296" height="296" fill="none" stroke="#8a6a26" stroke-width="4"/>
    <path d="M140 0 L150 12 L160 0 Z M0 140 L12 150 L0 160 Z" fill="#fff0b8"/>`;
}
