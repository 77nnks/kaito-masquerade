// 影絵・シルエット風の絵をSVGで生成する
import type { FingerprintParams } from "../../shared/src/protocol";
import { imageUrl } from "./assets";

export { MASK_COLOR, guestFace, guestSvg, withFaces } from "./guests";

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

/** タイトルの絵: シャンデリアの下に浮かぶ金の仮面と、シルクハットの怪盗の影 */
export function titleArtSvg(): string {
  const url = imageUrl("title");
  if (url) return `<img src="${url}" alt=""/>`;
  const crystals = Array.from({ length: 9 }, (_, i) => {
    const x = 110 + i * 25;
    const y = 52 + Math.abs(4 - i) * -4 + 26;
    return `<line x1="${x}" y1="${y - 18}" x2="${x}" y2="${y}" stroke="#d9b45a" stroke-width="0.8"/><path d="M${x} ${y} l3 6 l-3 6 l-3 -6z" fill="#f6dc8c" opacity="0.85"/>`;
  }).join("");
  return `<svg viewBox="0 0 420 260" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="tglow" cx="50%" cy="38%" r="55%"><stop offset="0" stop-color="#f6dc8c" stop-opacity="0.35"/><stop offset="1" stop-color="#f6dc8c" stop-opacity="0"/></radialGradient>
    <linearGradient id="tgold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="0.5" stop-color="#d9b45a"/><stop offset="1" stop-color="#8a6a26"/></linearGradient>
    <linearGradient id="tred" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b3243f"/><stop offset="1" stop-color="#5a1426"/></linearGradient>
  </defs>
  <ellipse cx="210" cy="110" rx="200" ry="110" fill="url(#tglow)"/>
  <!-- シャンデリア -->
  <line x1="210" y1="0" x2="210" y2="30" stroke="#d9b45a" stroke-width="2"/>
  <path d="M120 58 Q210 92 300 58" fill="none" stroke="#d9b45a" stroke-width="2.5"/>
  <path d="M150 44 Q210 66 270 44" fill="none" stroke="#d9b45a" stroke-width="2"/>
  <circle cx="210" cy="34" r="6" fill="url(#tgold)"/>
  ${[120, 150, 180, 210, 240, 270, 300].map((x, i) => `<path d="M${x} ${i % 2 ? 44 : 58} q-4 -10 0 -16 q4 6 0 16" fill="#ffcf6b"/><circle cx="${x}" cy="${(i % 2 ? 44 : 58) - 12}" r="6" fill="#ffcf6b" opacity="0.25"/>`).join("")}
  ${crystals}
  <!-- 仮面 -->
  <g transform="translate(210 150)">
    <path d="M-128 -14 C-96 -46 -44 -40 -14 -18 Q0 -10 14 -18 C44 -40 96 -46 128 -14 C120 18 86 38 52 30 C30 26 18 12 0 12 C-18 12 -30 26 -52 30 C-86 38 -120 18 -128 -14 Z" fill="url(#tgold)" stroke="#5a3d12" stroke-width="2"/>
    <path d="M-96 -6 C-80 -22 -52 -22 -36 -6 C-52 6 -80 6 -96 -6 Z" fill="#0c0a14"/>
    <path d="M96 -6 C80 -22 52 -22 36 -6 C52 6 80 6 96 -6 Z" fill="#0c0a14"/>
    <path d="M-120 -10 C-100 8 -70 18 -40 14 M120 -10 C100 8 70 18 40 14" fill="none" stroke="#8a6a26" stroke-width="1.5"/>
    <path d="M-4 -12 Q0 -30 4 -12" fill="#8a6a26"/>
    <!-- 羽根飾り -->
    <path d="M110 -28 C130 -80 170 -100 196 -108 C170 -80 150 -50 122 -20 Z" fill="url(#tred)"/>
    <path d="M118 -24 C138 -64 166 -86 190 -100" fill="none" stroke="#f6dc8c" stroke-width="1"/>
    <path d="M100 -30 C108 -70 128 -92 146 -104 C134 -78 124 -52 112 -24 Z" fill="#2a0f1a"/>
    <!-- リボン -->
    <path d="M-128 -14 C-150 -10 -170 10 -190 40 M-128 -14 C-146 0 -156 24 -160 60" fill="none" stroke="url(#tred)" stroke-width="5" stroke-linecap="round"/>
  </g>
</svg>`;
}

/** 盗まれそうな品の絵(id: 0=サファイア 1=懐中時計 2=肖像画 3=黄金の仮面) */
export function treasureSvg(id: number, size = 28): string {
  const url = imageUrl(`treasure-${id}`);
  if (url) return `<img class="treasure-svg" src="${url}" width="${size}" height="${size}" alt=""/>`;
  const art = [
    // 青い涙のサファイア(しずく形の宝石と台座の鎖)
    `<path d="M24 6 C30 16 38 24 38 32 A14 14 0 0 1 10 32 C10 24 18 16 24 6 Z" fill="#3a7bd5" stroke="#d9b45a" stroke-width="2"/>
     <path d="M24 10 L18 30 L24 42 L30 30 Z" fill="#9cc4ff" opacity="0.5"/><path d="M16 22 Q24 26 32 22" stroke="#cfe2ff" fill="none" opacity="0.7"/>`,
    // 月影の懐中時計
    `<circle cx="24" cy="27" r="16" fill="#d9b45a" stroke="#8a6a26" stroke-width="2"/><circle cx="24" cy="27" r="12" fill="#efe4c9"/>
     <rect x="21" y="5" width="6" height="6" rx="2" fill="#d9b45a"/><path d="M24 27 L24 19 M24 27 L30 30" stroke="#2b2028" stroke-width="2" stroke-linecap="round"/>
     <path d="M30 18 A7 7 0 1 0 33 28 A5.5 5.5 0 1 1 30 18 Z" fill="#7d8fc8" opacity="0.6"/>`,
    // 女王の肖像画
    `<rect x="8" y="6" width="32" height="38" fill="#3a0e1c" stroke="#d9b45a" stroke-width="3"/>
     <ellipse cx="24" cy="21" rx="6" ry="7" fill="#0b0a10"/><path d="M12 42 Q24 22 36 42 Z" fill="#0b0a10"/><path d="M18 14 L20 10 L22 13 L24 9 L26 13 L28 10 L30 14 Z" fill="#e0b23c"/>`,
    // 黄金の仮面
    `<path d="M4 20 C12 10 20 12 24 18 C28 12 36 10 44 20 C42 30 34 36 26 30 Q24 28 22 30 C14 36 6 30 4 20 Z" fill="#e0b23c" stroke="#8a6a26" stroke-width="1.5"/>
     <ellipse cx="15" cy="21" rx="5" ry="3" fill="#0b0a10"/><ellipse cx="33" cy="21" rx="5" ry="3" fill="#0b0a10"/><path d="M40 16 C44 6 46 4 48 2 C46 10 44 14 42 18 Z" fill="#b3243f"/>`,
  ][id % 4];
  return `<svg class="treasure-svg" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${art}</svg>`;
}
