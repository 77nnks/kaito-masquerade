// 影絵・シルエット風の絵をSVGで生成する
import type { FingerprintParams, Guest } from "../../shared/src/protocol";

export const MASK_COLOR: Record<Guest["mask"], string> = {
  red: "#d6304a",
  blue: "#3a7bd5",
  gold: "#e0b23c",
  green: "#3fae6a",
};

const SIL = "#0b0a10";

/** 招待客のシルエット。仮面と手袋・香水だけ色がつく */
export function guestSvg(g: Guest, size = 96): string {
  const scale = g.height === "tall" ? 1 : 0.84;
  const dy = (1 - scale) * 160;
  const headwear = [
    // シルクハット
    `<rect x="36" y="4" width="28" height="22" rx="2" fill="${SIL}"/><rect x="28" y="24" width="44" height="5" rx="2" fill="${SIL}"/>`,
    // 羽根飾り
    `<path d="M62 22 C 70 4, 82 2, 86 0 C 80 10, 74 18, 64 26 Z" fill="${SIL}"/>`,
    // まとめ髪
    `<circle cx="50" cy="16" r="10" fill="${SIL}"/>`,
    // 三角帽
    `<path d="M30 28 L50 6 L70 28 Z" fill="${SIL}"/>`,
  ][g.id % 4];
  const dress =
    g.id % 2 === 0
      ? `<path d="M34 70 L66 70 L84 158 L16 158 Z" fill="${SIL}"/>` // ドレス
      : `<path d="M32 66 L68 66 L70 120 L62 158 L54 158 L50 122 L46 158 L38 158 L30 120 Z" fill="${SIL}"/>`; // 燕尾服
  const glove = g.gloves === "white" ? "#f2efe6" : "#1d1b26";
  const gloveStroke = g.gloves === "white" ? "none" : "#5b5670";
  const scent =
    g.perfume === "none"
      ? ""
      : g.perfume === "rose"
        ? `<g fill="#e86a8a" opacity="0.9"><circle cx="86" cy="52" r="3"/><circle cx="92" cy="42" r="2"/><circle cx="84" cy="34" r="1.6"/></g>`
        : `<g fill="#f4f1d0" opacity="0.9"><path d="M86 52 l2 -4 l2 4 l-2 4z"/><path d="M92 40 l1.5 -3 l1.5 3 l-1.5 3z"/><circle cx="84" cy="32" r="1.4"/></g>`;
  return `<svg class="guest-svg" viewBox="0 0 100 160" width="${size}" height="${size * 1.6}" aria-label="${g.name}">
  <g transform="translate(0 ${dy}) translate(50 0) scale(${scale}) translate(-50 0)">
    ${headwear}
    <ellipse cx="50" cy="40" rx="15" ry="17" fill="${SIL}"/>
    <rect x="44" y="54" width="12" height="12" fill="${SIL}"/>
    ${dress}
    <path d="M34 72 L18 112 L24 114 L38 82 Z" fill="${SIL}"/>
    <path d="M66 72 L82 112 L76 114 L62 82 Z" fill="${SIL}"/>
    <circle cx="20" cy="115" r="5" fill="${glove}" stroke="${gloveStroke}"/>
    <circle cx="80" cy="115" r="5" fill="${glove}" stroke="${gloveStroke}"/>
    <path d="M33 36 Q50 28 67 36 L64 46 Q57 42 50 46 Q43 42 36 46 Z" fill="${MASK_COLOR[g.mask]}"/>
    <ellipse cx="43" cy="39" rx="3.2" ry="2" fill="${SIL}"/>
    <ellipse cx="57" cy="39" rx="3.2" ry="2" fill="${SIL}"/>
  </g>
  ${scent}
</svg>`;
}

/** 指紋。パラメータが同じなら必ず同じ絵になる */
export function fingerprintSvg(fp: FingerprintParams, size = 140): string {
  const W = 100;
  const H = 130;
  const cx = W / 2 + fp.cx * 12;
  const cy = H / 2 + fp.cy * 12;
  const step = 5.2;
  const GAP = 14; // 途切れの角度幅(度)
  const paths: string[] = [];

  for (let i = 1; i <= fp.ridges; i++) {
    const r = i * step;
    const gaps = fp.breaks.filter((b) => b.ridge === i).map((b) => b.angle);
    let d = "";
    let pen = false;
    for (let a = 0; a <= 360; a += 3) {
      const inGap = gaps.some((g) => Math.abs(((a - g + 540) % 360) - 180) < GAP / 2);
      if (inGap) {
        pen = false;
        continue;
      }
      const [x, y] = ridgePoint(fp.pattern, cx, cy, r, a, i);
      d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
      pen = true;
    }
    paths.push(`<path d="${d}"/>`);
  }
  return `<svg class="fp-svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${(size * H) / W}">
  <defs><clipPath id="fpclip"><ellipse cx="${W / 2}" cy="${H / 2}" rx="${W / 2 - 4}" ry="${H / 2 - 4}"/></clipPath></defs>
  <ellipse cx="${W / 2}" cy="${H / 2}" rx="${W / 2 - 4}" ry="${H / 2 - 4}" fill="#efe7d6"/>
  <g clip-path="url(#fpclip)" fill="none" stroke="#2b2230" stroke-width="2" stroke-linecap="round"
     transform="rotate(${fp.tilt} ${W / 2} ${H / 2})">${paths.join("")}</g>
</svg>`;
}

function ridgePoint(pattern: FingerprintParams["pattern"], cx: number, cy: number, r: number, deg: number, i: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  switch (pattern) {
    case "whorl":
      return [cx + r * Math.cos(t), cy + r * 1.25 * Math.sin(t)];
    case "loop": {
      // 上半分は弧、下半分はまっすぐ下へ伸びるU字
      const s = Math.sin(t);
      if (s <= 0) return [cx + r * Math.cos(t), cy + r * 1.1 * s];
      return [cx + r * Math.sign(Math.cos(t) || 1) * Math.max(Math.abs(Math.cos(t)), 0.15), cy + s * 70];
    }
    case "arch": {
      // 左右に流れる山なりの線。角度を横位置として使う
      const x = -6 + (deg / 360) * 112;
      const bump = 18 * Math.exp(-((x - cx) ** 2) / 500);
      return [x, cy - 30 + i * 7.5 - bump * (1 - i / 14)];
    }
  }
}
