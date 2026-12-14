// 招待客の立ち絵(影絵)。名前ごとに姿かたちを変え、
// 推理に使う特徴(仮面の色・背の高さ・手袋・香水)だけは必ず見える位置に描く。
import type { Guest } from "../../shared/src/protocol";
import { imageUrl } from "./assets";
import { esc } from "./dom";

/** 生成画像(public/assets/img/guest-<key>-<仮面>-<手袋>.webp)の名前 */
const ART_KEY: Record<string, string> = {
  紅薔薇の伯爵夫人: "countess",
  白髭の老提督: "admiral",
  銀狐の画商: "dealer",
  眠たげな詩人: "poet",
  双子の姉: "twin-sister",
  双子の弟: "twin-brother",
  仮面の楽団長: "bandmaster",
  遅れてきた令嬢: "lady",
  古書蒐集家: "collector",
  無口な庭師: "gardener",
  噂好きの男爵: "baron",
  旅の占い師: "fortune",
};

export const MASK_COLOR: Record<Guest["mask"], string> = {
  red: "#d6304a",
  blue: "#3a7bd5",
  gold: "#e0b23c",
  green: "#3fae6a",
};

const S = "url(#gsil)"; // 影絵の塗り(わずかに縦グラデーション)
const RIM = "#3b2f4f"; // 輪郭のふち取り

type Pt = [number, number];

interface Persona {
  /** 体より奥に描くもの(長いマフラー、パラソルの柄など) */
  back?: string;
  /** 胴体・脚・衣装 */
  body: string;
  /** 頭にかぶるもの・髪 */
  head: string;
  /** 両手の位置。腕は肩から手まで描く */
  hands: [Pt, Pt];
  /** 腕の曲がり具合(制御点)。省略時はまっすぐ */
  elbows?: [Pt, Pt];
  /** 手に持つ小物(手袋より奥) */
  props?: string;
  /** 手袋より手前に描くもの */
  front?: string;
}

// 共通の部品
const GOWN = `<path d="M38 64 L62 64 L64 80 C74 104 84 132 90 158 L10 158 C16 132 26 104 36 80 Z" fill="${S}"/>`;
const TAILCOAT = `<path d="M34 64 L66 64 L68 112 L62 158 L54 158 L50 118 L46 158 L38 158 L32 112 Z" fill="${S}"/>`;
const LONGCOAT = `<path d="M34 64 L66 64 L72 150 L58 152 L54 158 L46 158 L42 152 L28 150 Z" fill="${S}"/>`;
const BUN = `<circle cx="50" cy="22" r="9" fill="${S}"/>`;
const TOPHAT = `<rect x="37" y="2" width="26" height="24" rx="2" fill="${S}"/><rect x="30" y="23" width="40" height="5" rx="2.5" fill="${S}"/>`;

const PERSONAS: Record<string, Persona> = {
  紅薔薇の伯爵夫人: {
    body: GOWN + `<path d="M24 120 Q50 132 76 120" stroke="${RIM}" fill="none"/><path d="M20 138 Q50 152 80 138" stroke="${RIM}" fill="none"/>`,
    head: BUN + `<path d="M38 20 L42 10 L46 18 L50 6 L54 18 L58 10 L62 20 Z" fill="${S}"/>`,
    hands: [[28, 96], [80, 70]],
    elbows: [[30, 82], [76, 86]],
    // 開いた扇子
    props: `<path d="M80 70 L66 46 A28 28 0 0 1 96 50 Z" fill="${S}" stroke="${RIM}"/><path d="M80 70 L72 47 M80 70 L80 45 M80 70 L88 46" stroke="${RIM}"/>`,
  },
  白髭の老提督: {
    body:
      LONGCOAT +
      // 肩章
      `<path d="M28 66 L40 62 L40 70 L28 72 Z M72 66 L60 62 L60 70 L72 72 Z" fill="${S}"/><path d="M28 72 l2 5 M32 72 l1 5 M36 71 l1 5 M72 72 l-2 5 M68 72 l-1 5 M64 71 l-1 5" stroke="${S}" stroke-width="1.5"/>`,
    // 二角帽
    head: `<path d="M24 22 Q50 -2 76 22 Q50 14 24 22 Z" fill="${S}"/>`,
    hands: [[26, 112], [72, 104]],
    elbows: [[28, 90], [74, 88]],
    // 杖
    props: `<path d="M72 104 L78 158" stroke="${S}" stroke-width="3"/>`,
    // 白い長いあごひげ
    front: `<path d="M38 50 Q50 80 62 50 Q56 56 50 56 Q44 56 38 50 Z" fill="#cfc8d8" opacity="0.9"/>`,
  },
  銀狐の画商: {
    body:
      LONGCOAT +
      // 毛皮の襟巻き
      `<path d="M30 64 l4 -4 l3 4 l4 -5 l3 5 l3 -5 l3 5 l3 -5 l3 5 l3 -5 l3 5 l4 -4 l4 6 L66 74 L34 74 Z" fill="#8f8a9e"/>`,
    head: TOPHAT,
    hands: [[24, 110], [82, 96]],
    elbows: [[26, 88], [78, 82]],
    // 額縁(絵)を小脇に
    props: `<rect x="74" y="80" width="20" height="26" fill="${S}" stroke="#b9934a" stroke-width="2"/>`,
  },
  眠たげな詩人: {
    back: `<path d="M38 66 C20 74 16 96 22 120 L28 118 C24 98 28 80 42 70 Z" fill="${S}"/>`,
    body: TAILCOAT,
    // ずり落ちたベレー帽
    head: `<ellipse cx="56" cy="24" rx="20" ry="8" transform="rotate(-14 56 24)" fill="${S}"/><circle cx="60" cy="15" r="2.5" fill="${S}"/>`,
    hands: [[24, 112], [74, 84]],
    elbows: [[26, 90], [76, 96]],
    // 羽根ペン
    props: `<path d="M74 84 C80 70 88 58 96 50 C92 62 86 74 76 86 Z" fill="${S}" stroke="${RIM}"/>`,
  },
  双子の姉: {
    body: `<path d="M38 64 L62 64 L74 130 L26 130 Z" fill="${S}"/><rect x="40" y="128" width="6" height="30" fill="${S}"/><rect x="54" y="128" width="6" height="30" fill="${S}"/>`,
    // 巻き毛と大きなリボン
    head: `<circle cx="36" cy="38" r="7" fill="${S}"/><circle cx="64" cy="38" r="7" fill="${S}"/><circle cx="36" cy="50" r="6" fill="${S}"/><circle cx="64" cy="50" r="6" fill="${S}"/><path d="M34 26 Q50 14 66 26 Z" fill="${S}"/><path d="M62 22 L54 14 L54 28 Z M62 22 L72 14 L72 28 Z" fill="${S}" stroke="${RIM}"/>`,
    hands: [[22, 104], [84, 92]],
    elbows: [[26, 86], [76, 80]],
  },
  双子の弟: {
    body: `<path d="M34 64 L66 64 L66 118 L34 118 Z" fill="${S}"/><path d="M36 116 L48 116 L46 158 L38 158 Z M52 116 L64 116 L62 158 L54 158 Z" fill="${S}"/><path d="M44 66 L50 70 L56 66 L56 74 L50 70 L44 74 Z" fill="${RIM}"/>`,
    // 巻き毛と鳥打ち帽
    head: `<circle cx="36" cy="40" r="6" fill="${S}"/><circle cx="64" cy="40" r="6" fill="${S}"/><path d="M32 26 Q50 8 68 24 L78 28 L34 30 Z" fill="${S}"/>`,
    hands: [[16, 92], [78, 112]],
    elbows: [[24, 78], [74, 90]],
  },
  仮面の楽団長: {
    body: TAILCOAT + `<path d="M62 112 L80 150 L70 152 L60 124 Z M38 112 L20 150 L30 152 L40 124 Z" fill="${S}"/>`,
    // 羽根飾りのついた高い帽子
    head: TOPHAT + `<path d="M60 6 C64 -8 76 -12 84 -14 C78 -4 72 4 62 12 Z" fill="${S}"/>`,
    hands: [[30, 100], [86, 46]],
    elbows: [[30, 84], [80, 62]],
    // 指揮棒
    props: `<path d="M86 46 L98 26" stroke="#e8e0cc" stroke-width="1.6" stroke-linecap="round"/>`,
  },
  遅れてきた令嬢: {
    back: `<path d="M74 92 L88 20" stroke="${S}" stroke-width="2"/><path d="M56 26 Q86 -6 116 26 Q106 22 96 28 Q86 20 76 28 Q66 22 56 26 Z" fill="${S}" transform="rotate(14 86 24)"/>`,
    body: GOWN + `<path d="M36 80 Q50 90 64 80 L66 92 Q50 100 34 92 Z" fill="${RIM}" opacity="0.6"/>`,
    // 縦ロール
    head: BUN + `<path d="M34 34 q-6 8 0 14 q-6 8 0 16" stroke="${S}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M66 34 q6 8 0 14 q6 8 0 16" stroke="${S}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    hands: [[30, 102], [74, 92]],
    elbows: [[30, 86], [72, 80]],
  },
  古書蒐集家: {
    body: LONGCOAT,
    // つばの短い帽子
    head: `<path d="M34 26 Q50 6 66 26 Z" fill="${S}"/><rect x="30" y="24" width="40" height="4" rx="2" fill="${S}"/>`,
    hands: [[22, 116], [70, 88]],
    elbows: [[26, 92], [78, 78]],
    // 本の束
    props: `<rect x="60" y="80" width="26" height="8" fill="${S}" stroke="${RIM}"/><rect x="62" y="88" width="24" height="7" fill="${S}" stroke="${RIM}"/><rect x="58" y="95" width="26" height="7" fill="${S}" stroke="${RIM}"/>`,
  },
  無口な庭師: {
    body: `<path d="M34 64 L66 64 L68 120 L32 120 Z" fill="${S}"/><path d="M38 76 L62 76 L64 128 L36 128 Z" fill="${RIM}" opacity="0.7"/><path d="M34 118 L48 118 L48 158 L36 158 Z M52 118 L66 118 L64 158 L52 158 Z" fill="${S}"/>`,
    // つばの広い帽子
    head: `<ellipse cx="50" cy="26" rx="30" ry="5" fill="${S}"/><path d="M38 26 Q50 8 62 26 Z" fill="${S}"/>`,
    hands: [[24, 114], [78, 104]],
    elbows: [[26, 92], [76, 86]],
    // 剪定ばさみ
    props: `<path d="M78 104 L94 124 M80 102 L98 116" stroke="${S}" stroke-width="3" stroke-linecap="round"/>`,
  },
  噂好きの男爵: {
    body: `<path d="M34 64 L66 64 C82 84 82 116 66 124 L34 124 C18 116 18 84 34 64 Z" fill="${S}"/><path d="M38 122 L48 122 L46 158 L38 158 Z M52 122 L62 122 L62 158 L54 158 Z" fill="${S}"/><path d="M58 86 Q66 92 60 100" stroke="#b9934a" fill="none"/>`,
    head: TOPHAT,
    hands: [[16, 104], [80, 70]],
    elbows: [[18, 86], [84, 86]],
    // シャンパングラス
    props: `<path d="M76 54 L84 54 L81 64 Z" fill="none" stroke="#e8e0cc"/><path d="M80 64 L80 70" stroke="#e8e0cc"/>`,
    // くるんとした口ひげ
    front: `<path d="M50 50 C44 48 38 52 36 48 C38 56 46 54 50 52 C54 54 62 56 64 48 C62 52 56 48 50 50 Z" fill="${S}"/>`,
  },
  旅の占い師: {
    // フード付きのショール
    body: `<path d="M32 60 L68 60 L80 158 L20 158 Z" fill="${S}"/><path d="M28 64 L72 64 L66 96 L50 104 L34 96 Z" fill="${RIM}" opacity="0.55"/><path d="M34 96 l-2 6 M40 100 l-1 6 M46 103 l0 6 M54 103 l0 6 M60 100 l1 6 M66 96 l2 6" stroke="${RIM}"/>`,
    head: `<path d="M28 48 Q26 14 50 12 Q74 14 72 48 L68 64 L32 64 Z" fill="${S}"/>`,
    hands: [[40, 96], [60, 96]],
    elbows: [[30, 84], [70, 84]],
    // 水晶玉
    props: `<circle cx="50" cy="86" r="9" fill="#b6a6e6" opacity="0.55"/><circle cx="47" cy="83" r="2.5" fill="#fff" opacity="0.6"/>`,
  },
};

// 名前が一覧にない場合の予備(id で選ぶ)
const FALLBACK = Object.keys(PERSONAS);

function personaOf(g: Guest): Persona {
  return PERSONAS[g.name] ?? PERSONAS[FALLBACK[g.id % FALLBACK.length]];
}

function arm(from: Pt, to: Pt, elbow?: Pt): string {
  const d = elbow ? `M${from[0]} ${from[1]} Q${elbow[0]} ${elbow[1]} ${to[0]} ${to[1]}` : `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`;
  return `<path d="${d}" stroke="${S}" stroke-width="8" stroke-linecap="round" fill="none"/>`;
}

/** 招待客のシルエット。仮面と手袋・香水だけ色がつく */
export function guestSvg(g: Guest, size = 96): string {
  const p = personaOf(g);
  const scale = g.height === "tall" ? 1 : 0.82;
  const dy = (1 - scale) * 160;
  const glove = g.gloves === "white" ? "#f2efe6" : "#1d1b26";
  const gloveStroke = g.gloves === "white" ? "#bdb6a6" : "#7a7390";
  const scent =
    g.perfume === "none"
      ? ""
      : g.perfume === "rose"
        ? `<g fill="#e86a8a" opacity="0.95"><path d="M86 56 c-3 -3 -3 -6 0 -6 c3 0 3 3 0 6z"/><circle cx="92" cy="42" r="2.2"/><circle cx="84" cy="34" r="1.6"/><circle cx="94" cy="28" r="1.2"/></g>`
        : `<g fill="#f4f1d0" opacity="0.95"><path d="M86 54 l2 -4 l2 4 l-2 4z"/><path d="M92 40 l1.5 -3 l1.5 3 l-1.5 3z"/><circle cx="84" cy="32" r="1.4"/><circle cx="94" cy="26" r="1.1"/></g>`;
  const art = ART_KEY[g.name] ? imageUrl(`guest-${ART_KEY[g.name]}-${g.mask}-${g.gloves}`) : null;
  if (art) {
    // 生成画像: 仮面と手袋の色は画像側で塗り分け済み。背の高さは縮小、香水は粒を重ねる
    const w = 100 * scale;
    const h = 160 * scale;
    return `<svg class="guest-svg" viewBox="0 0 100 160" width="${size}" height="${size * 1.6}" role="img" aria-label="${g.name}">
  <image href="${art}" x="${(100 - w) / 2}" y="${160 - h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax meet"/>
  ${scent}
</svg>`;
  }
  const mask = MASK_COLOR[g.mask];
  return `<svg class="guest-svg" viewBox="0 0 100 160" width="${size}" height="${size * 1.6}" role="img" aria-label="${g.name}">
  <defs><linearGradient id="gsil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1626"/><stop offset="1" stop-color="#07060b"/></linearGradient></defs>
  <g transform="translate(0 ${dy}) translate(50 0) scale(${scale}) translate(-50 0)" stroke-linejoin="round">
    ${p.back ?? ""}
    ${p.body}
    <rect x="44" y="52" width="12" height="14" fill="${S}"/>
    <ellipse cx="50" cy="40" rx="14" ry="16" fill="${S}"/>
    ${p.head}
    ${arm([37, 68], p.hands[0], p.elbows?.[0])}
    ${arm([63, 68], p.hands[1], p.elbows?.[1])}
    ${p.props ?? ""}
    <circle cx="${p.hands[0][0]}" cy="${p.hands[0][1]}" r="5" fill="${glove}" stroke="${gloveStroke}"/>
    <circle cx="${p.hands[1][0]}" cy="${p.hands[1][1]}" r="5" fill="${glove}" stroke="${gloveStroke}"/>
    <path d="M33 36 Q50 28 67 36 L64 46 Q57 42 50 46 Q43 42 36 46 Z" fill="${mask}" stroke="#00000055"/>
    <path d="M34 36 Q50 29 66 36" stroke="#ffffff55" fill="none" stroke-width="1"/>
    <ellipse cx="43" cy="39" rx="3.2" ry="2" fill="#07060b"/>
    <ellipse cx="57" cy="39" rx="3.2" ry="2" fill="#07060b"/>
    ${p.front ?? ""}
  </g>
  ${scent}
</svg>`;
}

/** 顔まわりだけを切り抜いた小さな絵(文章の中で名前の横に添える) */
export function guestFace(g: Guest, size = 22): string {
  const full = guestSvg(g, size);
  const scale = g.height === "tall" ? 1 : 0.82;
  const top = 160 - 160 * scale;
  const s = 46 * scale;
  return full
    .replace('class="guest-svg"', 'class="guest-svg guest-face"')
    .replace('viewBox="0 0 100 160"', `viewBox="${50 - s / 2} ${top} ${s} ${s}"`)
    .replace(`height="${size * 1.6}"`, `height="${size}"`);
}

/** 文章を HTML にし、招待客の名前が出てきたら顔の絵を添える */
export function withFaces(text: string, guests: Guest[], size = 22): string {
  // 「紅薔薇の伯爵夫人」は文中で「伯爵夫人」とだけ書かれることもあるので、「の」の後ろも別名にする(重ならないときだけ)
  const alias = new Map<string, Guest>();
  for (const g of guests) alias.set(g.name, g);
  const tails = guests.map((g) => [g.name.split("の").slice(1).join("の"), g] as const).filter(([t]) => t.length >= 2);
  for (const [t, g] of tails) if (tails.filter(([u]) => u === t).length === 1 && !alias.has(t)) alias.set(t, g);
  const names = [...alias.keys()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return esc(text);
  const re = new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  let out = "";
  let last = 0;
  for (const m of text.matchAll(re)) {
    const g = alias.get(m[0])!;
    out += esc(text.slice(last, m.index)) + `<span class="who">${guestFace(g, size)}<b>${esc(m[0])}</b></span>`;
    last = m.index! + m[0].length;
  }
  return out + esc(text.slice(last));
}
