// 館の部屋ごとの背景(影絵)。画面の奥に薄く敷く。
// assets/manifest.json に "bg-<部屋>" の画像があればそちらを使う。
import { imageUrl } from "./assets";

export type Room = "hall" | "ballroom" | "study" | "library" | "monitor" | "vault" | "garden" | "staircase" | "dining" | "clocktower";

export const ROOM_LABEL: Record<Room, string> = {
  hall: "玄関ホール",
  ballroom: "大広間",
  study: "書斎",
  library: "図書室",
  monitor: "警備室",
  vault: "金庫室",
  garden: "月夜の庭園",
  staircase: "大階段",
  dining: "晩餐室",
  clocktower: "時計塔",
};

const W = 1600;
const H = 900;
const SIL = "#08060c";
const WALL = "#1f1229";
const GOLD = "#d9b45a";
const MOON = "#7d8fc8";

const defs = `<defs>
  <linearGradient id="rwall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1834"/><stop offset="1" stop-color="${WALL}"/></linearGradient>
  <linearGradient id="rfloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140b1a"/><stop offset="1" stop-color="#050307"/></linearGradient>
  <linearGradient id="rmoon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${MOON}" stop-opacity="0.55"/><stop offset="1" stop-color="${MOON}" stop-opacity="0.12"/></linearGradient>
  <linearGradient id="rbeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${MOON}" stop-opacity="0.16"/><stop offset="1" stop-color="${MOON}" stop-opacity="0"/></linearGradient>
  <radialGradient id="rglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffcf6b" stop-opacity="0.35"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient>
  <pattern id="rdamask" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M30 6 C38 18 38 24 30 30 C22 24 22 18 30 6Z M30 54 C38 42 38 36 30 30 C22 36 22 42 30 54Z" fill="none" stroke="${GOLD}" stroke-opacity="0.07"/></pattern>
</defs>`;

const wall = (floorY: number) =>
  `<rect width="${W}" height="${floorY}" fill="url(#rwall)"/><rect width="${W}" height="${floorY}" fill="url(#rdamask)"/>
   <rect y="${floorY}" width="${W}" height="${H - floorY}" fill="url(#rfloor)"/>
   <rect y="${floorY - 6}" width="${W}" height="6" fill="${SIL}"/><path d="M0 ${floorY - 40} H${W}" stroke="${GOLD}" stroke-opacity="0.12"/>`;

/** アーチ窓と月明かり */
const archWindow = (x: number, y: number, w: number, h: number, floorY: number) => {
  const r = w / 2;
  return `<path d="M${x - w * 0.3} ${floorY} L${x} ${y + h} L${x + w} ${y + h} L${x + w * 1.3} ${floorY} Z" fill="url(#rbeam)"/>
  <path d="M${x} ${y + h} V${y + r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h} Z" fill="url(#rmoon)" stroke="${SIL}" stroke-width="10"/>
  <path d="M${x + r} ${y} V${y + h} M${x} ${y + h * 0.55} H${x + w}" stroke="${SIL}" stroke-width="6"/>`;
};

const pillar = (x: number, floorY: number, w = 60) =>
  `<rect x="${x}" y="0" width="${w}" height="${floorY}" fill="${SIL}"/><rect x="${x - 10}" y="${floorY - 30}" width="${w + 20}" height="30" fill="${SIL}"/><rect x="${x - 10}" y="60" width="${w + 20}" height="24" fill="${SIL}"/>
   <path d="M${x + w * 0.33} 84 V${floorY - 30} M${x + w * 0.66} 84 V${floorY - 30}" stroke="${GOLD}" stroke-opacity="0.1" stroke-width="2"/>`;

const curtain = (x: number, flip: boolean, floorY: number) => {
  const s = flip ? -1 : 1;
  return `<g transform="translate(${x} 0) scale(${s} 1)"><path d="M0 0 H200 C170 120 150 260 110 340 C90 400 70 ${floorY - 80} 60 ${floorY} H0 Z" fill="#3a0e1c"/>
  <path d="M40 0 C50 200 40 ${floorY - 200} 30 ${floorY} M90 0 C100 160 90 300 80 360" stroke="#1a0510" stroke-width="10" fill="none"/>
  <path d="M110 340 C130 350 150 345 160 336" stroke="${GOLD}" stroke-opacity="0.5" stroke-width="5" fill="none"/></g>`;
};

const chandelier = (x: number, y: number, s = 1) => {
  const arms = [-1, -0.5, 0, 0.5, 1]
    .map((k) => `<path d="M0 ${40 * s} Q${k * 70 * s} ${80 * s} ${k * 110 * s} ${44 * s}" stroke="${SIL}" stroke-width="${5 * s}" fill="none"/>
      <path d="M${k * 110 * s} ${44 * s} q-${5 * s} -${14 * s} 0 -${22 * s} q${5 * s} ${8 * s} 0 ${22 * s}" fill="#ffcf6b" opacity="0.85"/>`)
    .join("");
  return `<g transform="translate(${x} ${y})"><circle cy="${20 * s}" r="${160 * s}" fill="url(#rglow)"/><path d="M0 -${y} V${40 * s}" stroke="${SIL}" stroke-width="${3 * s}"/>${arms}<path d="M-${20 * s} ${40 * s} L0 ${90 * s} L${20 * s} ${40 * s} Z" fill="${SIL}"/></g>`;
};

const books = (x: number, y: number, w: number, h: number, rows: number, seed: number) => {
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${SIL}"/>`;
  const rh = h / rows;
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < rows; i++) {
    let bx = x + 10;
    const by = y + i * rh + 8;
    while (bx < x + w - 20) {
      const bw = 8 + rnd() * 12;
      const bh = rh - 14 - rnd() * 18;
      const tone = ["#2a1834", "#341c2a", "#1e1a30", "#3a2a1a"][Math.floor(rnd() * 4)];
      out += `<rect x="${bx.toFixed(0)}" y="${(by + rh - 10 - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${bh.toFixed(0)}" fill="${tone}"/>`;
      bx += bw + 2;
    }
    out += `<rect x="${x}" y="${(y + (i + 1) * rh - 4).toFixed(0)}" width="${w}" height="6" fill="#140b1a"/>`;
  }
  return out;
};

const portrait = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#140b1a" stroke="${GOLD}" stroke-opacity="0.45" stroke-width="8"/>
   <ellipse cx="${x + w / 2}" cy="${y + h * 0.4}" rx="${w * 0.18}" ry="${h * 0.16}" fill="${SIL}"/><path d="M${x + w * 0.18} ${y + h} Q${x + w / 2} ${y + h * 0.45} ${x + w * 0.82} ${y + h} Z" fill="${SIL}"/>`;

const couple = (x: number, floorY: number, s = 1) =>
  `<g transform="translate(${x} ${floorY}) scale(${s})" fill="${SIL}"><circle cx="-22" cy="-250" r="20"/><path d="M-40 -228 L-6 -228 L10 -120 L30 0 L-80 0 L-50 -120 Z"/><circle cx="26" cy="-268" r="20"/><path d="M8 -246 L44 -246 L46 -130 L38 0 L26 0 L24 -110 L18 0 L6 0 L4 -130 Z"/><path d="M-10 -220 Q10 -200 20 -236" stroke="${SIL}" stroke-width="10" fill="none"/></g>`;

const candelabra = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><circle cy="-40" r="70" fill="url(#rglow)"/><path d="M0 0 V-30 M-26 -30 H26 M-26 -30 V-44 M0 -30 V-50 M26 -30 V-44" stroke="${SIL}" stroke-width="5" fill="none"/>
   ${[-26, 0, 26].map((cx, i) => `<rect x="${cx - 3}" y="${i === 1 ? -64 : -58}" width="6" height="14" fill="#efe4c9" opacity="0.6"/><path d="M${cx} ${i === 1 ? -64 : -58} q-4 -8 0 -14 q4 6 0 14" fill="#ffcf6b"/>`).join("")}
   <path d="M-14 0 H14 L8 -6 H-8 Z" fill="${SIL}"/></g>`;

const chair = (x: number, y: number, s = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M-26 0 V-120 Q0 -140 26 -120 V0 H18 V-50 H-18 V0 Z" fill="${SIL}"/>`;

const gear = (x: number, y: number, r: number, teeth: number) => {
  let d = "";
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 ? r : r * 1.15;
    d += `${i ? "L" : "M"}${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)} `;
  }
  return `<path d="${d}Z" fill="${SIL}"/><circle cx="${x}" cy="${y}" r="${r * 0.35}" fill="#1a1220"/>`;
};

const ROOMS: Record<Room, () => string> = {
  dining: () => {
    const fy = 640;
    return `${wall(fy)}${[260, 700, 1140].map((x) => archWindow(x, 110, 200, 300, fy)).join("")}
    ${chandelier(800, 0, 1)}${portrait(40, 150, 150, 190)}${portrait(1410, 150, 150, 190)}
    ${[330, 530, 730, 930, 1130, 1330].map((x) => chair(x - 30, 690)).join("")}
    <rect x="160" y="680" width="1280" height="34" fill="${SIL}"/><path d="M160 690 H1440" stroke="${GOLD}" stroke-opacity="0.3" stroke-width="3"/>
    <rect x="180" y="714" width="30" height="${H - 714}" fill="${SIL}"/><rect x="1390" y="714" width="30" height="${H - 714}" fill="${SIL}"/>
    <path d="M180 714 H1420 L1400 770 H200 Z" fill="#efe4c9" opacity="0.12"/>
    ${candelabra(480, 680)}${candelabra(1120, 680)}
    ${[620, 800, 980].map((x) => `<ellipse cx="${x}" cy="676" rx="40" ry="8" fill="${SIL}"/><path d="M${x - 8} 676 L${x - 4} 650 h8 l4 26z" fill="${SIL}"/>`).join("")}`;
  },
  clocktower: () => {
    const fy = 780;
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return `<path d="M${(800 + Math.sin(a) * 250).toFixed(0)} ${(400 - Math.cos(a) * 250).toFixed(0)} L${(800 + Math.sin(a) * 280).toFixed(0)} ${(400 - Math.cos(a) * 280).toFixed(0)}" stroke="${SIL}" stroke-width="16"/>`;
    }).join("");
    return `<rect width="${W}" height="${H}" fill="#120c1c"/><rect width="${W}" height="${H}" fill="url(#rdamask)"/>
    ${gear(220, 220, 150, 14)}${gear(1380, 260, 180, 16)}${gear(330, 640, 110, 10)}${gear(1240, 700, 120, 12)}
    <circle cx="800" cy="400" r="330" fill="${SIL}"/><circle cx="800" cy="400" r="300" fill="url(#rmoon)"/>${ticks}
    <path d="M800 400 L800 180" stroke="${SIL}" stroke-width="16" stroke-linecap="round"/><path d="M800 400 L960 470" stroke="${SIL}" stroke-width="22" stroke-linecap="round"/>
    <circle cx="800" cy="400" r="24" fill="${SIL}"/>
    <path d="M760 730 L800 680 L840 730 V${H} H760 Z M790 760 h20 v40 h-20z" fill="${SIL}"/>
    <rect y="${fy}" width="${W}" height="${H - fy}" fill="${SIL}"/>`;
  },
  hall: () => {
    const fy = 700;
    return `${wall(fy)}${archWindow(700, 120, 200, 380, fy)}${pillar(470, fy)}${pillar(1070, fy)}
    <path d="M0 ${fy} L300 ${fy} L420 520 L420 ${fy}" fill="${SIL}"/><path d="M${W} ${fy} L1300 ${fy} L1180 520 L1180 ${fy}" fill="${SIL}"/>
    <path d="M0 520 H420 M1180 520 H${W}" stroke="${SIL}" stroke-width="14"/>
    ${chandelier(800, 0, 1.1)}${portrait(120, 160, 160, 200)}${portrait(1320, 160, 160, 200)}
    <path d="M560 ${fy + 60} H1040 L1120 ${H} H480 Z" fill="#3a0e1c" opacity="0.6"/>`;
  },
  ballroom: () => {
    const fy = 680;
    return `${wall(fy)}${[180, 560, 940, 1320].map((x) => archWindow(x, 110, 140, 380, fy)).join("")}
    ${[110, 470, 850, 1230, 1500].map((x) => pillar(x, fy, 50)).join("")}
    ${chandelier(400, 0, 0.9)}${chandelier(1200, 0, 0.9)}${chandelier(800, 0, 1.2)}
    ${couple(360, fy + 120, 0.9)}${couple(1240, fy + 140, 1)}${couple(820, fy + 40, 0.55)}
    <path d="M0 ${fy} L${W} ${fy}" stroke="${GOLD}" stroke-opacity="0.25"/>`;
  },
  study: () => {
    const fy = 680;
    return `${wall(fy)}${books(60, 120, 360, fy - 120, 6, 3)}${books(1180, 120, 360, fy - 120, 6, 7)}
    ${archWindow(700, 140, 200, 300, fy)}
    <circle cx="560" cy="420" r="120" fill="url(#rglow)"/>
    <path d="M540 480 L560 380 L580 480 Z M520 380 H600 L580 340 H540 Z" fill="${SIL}"/>
    <rect x="460" y="480" width="680" height="40" fill="${SIL}"/><rect x="480" y="520" width="40" height="${fy - 520 + 40}" fill="${SIL}"/><rect x="1080" y="520" width="40" height="${fy - 520 + 40}" fill="${SIL}"/>
    <path d="M760 470 h120 v10 h-120z M900 440 l30 0 l-6 40 h-18z" fill="${SIL}"/>
    <path d="M1000 470 C1030 420 1060 430 1070 470 Z" fill="${SIL}"/>`;
  },
  library: () => {
    const fy = 720;
    return `${wall(fy)}${[0, 330, 1010, 1340].map((x, i) => books(x, 40, 260, fy - 40, 8, i + 11)).join("")}
    <circle cx="800" cy="250" r="140" fill="url(#rmoon)" stroke="${SIL}" stroke-width="14"/>
    <path d="M660 250 H940 M800 110 V390" stroke="${SIL}" stroke-width="8"/><circle cx="800" cy="250" r="60" fill="none" stroke="${SIL}" stroke-width="8"/>
    <path d="M300 60 L240 ${fy} M360 60 L300 ${fy}" stroke="${SIL}" stroke-width="10"/>
    ${Array.from({ length: 12 }, (_, i) => `<path d="M${296 - i * 5} ${110 + i * 52} H${356 - i * 5}" stroke="${SIL}" stroke-width="8"/>`).join("")}
    <path d="M620 ${fy} L700 560 H900 L980 ${fy} Z" fill="${SIL}"/><circle cx="800" cy="520" r="80" fill="url(#rglow)"/>`;
  },
  monitor: () => {
    const fy = 700;
    const screens = Array.from({ length: 12 }, (_, i) => {
      const x = 300 + (i % 4) * 260;
      const y = 120 + Math.floor(i / 4) * 170;
      return `<rect x="${x}" y="${y}" width="230" height="140" rx="10" fill="#0d1a18" stroke="${SIL}" stroke-width="12"/>
        <rect x="${x + 8}" y="${y + 8}" width="214" height="124" fill="#2b5248" opacity="${0.25 + ((i * 7) % 5) / 12}"/>
        <path d="M${x + 20} ${y + 110} q30 -40 60 -10 t60 -20 t70 10" stroke="#8fd1bd" stroke-opacity="0.25" fill="none" stroke-width="3"/>
        <circle cx="${x + 20}" cy="${y + 22}" r="5" fill="#d6304a" opacity="0.7"/>`;
    }).join("");
    return `${wall(fy)}<rect x="260" y="90" width="1080" height="560" fill="${SIL}"/>${screens}
    <rect x="200" y="640" width="1200" height="70" fill="${SIL}"/>
    ${Array.from({ length: 18 }, (_, i) => `<circle cx="${280 + i * 60}" cy="672" r="5" fill="${["#d6304a", "#57c48a", "#e0b23c"][i % 3]}" opacity="0.6"/>`).join("")}
    <path d="M760 ${H} C760 820 780 780 800 780 C820 780 840 820 840 ${H} Z" fill="${SIL}"/>`;
  },
  vault: () => {
    const fy = 760;
    return `${wall(fy)}<rect width="${W}" height="${fy}" fill="#120a16" opacity="0.6"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M0 ${i * 100} H${W}" stroke="#000" stroke-opacity="0.35" stroke-width="3"/>`).join("")}
    <circle cx="800" cy="400" r="300" fill="${SIL}"/><circle cx="800" cy="400" r="260" fill="#1a1220" stroke="${GOLD}" stroke-opacity="0.35" stroke-width="6"/>
    ${Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return `<circle cx="${(800 + Math.cos(a) * 280).toFixed(0)}" cy="${(400 + Math.sin(a) * 280).toFixed(0)}" r="8" fill="${GOLD}" opacity="0.3"/>`;
    }).join("")}
    <circle cx="800" cy="400" r="90" fill="${SIL}" stroke="${GOLD}" stroke-opacity="0.4" stroke-width="4"/>
    ${[0, 60, 120].map((d) => `<rect x="560" y="394" width="480" height="14" rx="7" fill="${SIL}" stroke="${GOLD}" stroke-opacity="0.3" transform="rotate(${d} 800 400)"/>`).join("")}
    ${[80, 1420].map((x) => `<rect x="${x}" y="200" width="100" height="${fy - 200}" fill="${SIL}"/>`).join("")}
    ${Array.from({ length: 9 }, (_, i) => `<rect x="${200 + i * 26}" y="0" width="8" height="${fy}" fill="${SIL}"/><rect x="${1170 + i * 26}" y="0" width="8" height="${fy}" fill="${SIL}"/>`).join("")}`;
  },
  garden: () => {
    const fy = 600;
    return `<rect width="${W}" height="${H}" fill="#0f1024"/><circle cx="1200" cy="180" r="90" fill="#e8e3c8" opacity="0.85"/><circle cx="1200" cy="180" r="220" fill="${MOON}" opacity="0.12"/>
    ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 397) % W}" cy="${(i * 173) % 380}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity="${0.3 + (i % 4) * 0.12}"/>`).join("")}
    <path d="M0 ${fy} C200 ${fy - 60} 400 ${fy - 40} 600 ${fy - 70} C800 ${fy - 100} 1000 ${fy - 50} 1200 ${fy - 80} C1400 ${fy - 100} 1500 ${fy - 40} ${W} ${fy - 60} V${H} H0 Z" fill="#06070e"/>
    <path d="M200 ${fy - 160} h40 v-100 h80 v100 h40 v200 h-160 Z" fill="${SIL}"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${i * 280 - 20}" y="${fy - 30}" width="240" height="120" rx="40" fill="#0a0d12"/>`).join("")}
    <path d="M700 ${H} L770 ${fy - 20} H830 L900 ${H} Z" fill="#1a1a2a" opacity="0.8"/>
    <g fill="${SIL}"><ellipse cx="1000" cy="${fy - 10}" rx="110" ry="20"/><rect x="990" y="${fy - 120}" width="20" height="110"/><ellipse cx="1000" cy="${fy - 120}" rx="50" ry="12"/></g>
    <path d="M1000 ${fy - 140} q-30 -40 -60 20 M1000 ${fy - 140} q30 -40 60 20" stroke="${MOON}" stroke-opacity="0.4" stroke-width="3" fill="none"/>
    <path d="M60 ${fy} C40 ${fy - 160} 120 ${fy - 300} 100 ${fy - 420} C160 ${fy - 300} 200 ${fy - 160} 160 ${fy} Z M1440 ${fy} C1420 ${fy - 160} 1500 ${fy - 300} 1480 ${fy - 420} C1540 ${fy - 300} 1580 ${fy - 160} 1540 ${fy} Z" fill="${SIL}"/>`;
  },
  staircase: () => {
    const fy = 760;
    const steps = Array.from({ length: 14 }, (_, i) => {
      const w = 900 - i * 40;
      return `<rect x="${800 - w / 2}" y="${fy - i * 26}" width="${w}" height="26" fill="${i % 2 ? "#0b0810" : SIL}"/>`;
    }).join("");
    return `${wall(fy)}${archWindow(680, 60, 240, 260, fy - 360)}${portrait(250, 120, 220, 280)}${portrait(1130, 120, 220, 280)}
    <rect x="580" y="${fy - 380}" width="440" height="20" fill="${SIL}"/>${steps}
    <path d="M800 ${fy - 360} L${800 - 260} ${fy + 26} M800 ${fy - 360} L${800 + 260} ${fy + 26}" stroke="#3a0e1c" stroke-width="0"/>
    <path d="M690 ${fy - 360} L340 ${fy} M910 ${fy - 360} L1260 ${fy}" stroke="${SIL}" stroke-width="14"/>
    <rect x="720" y="${fy - 340}" width="160" height="${360}" fill="#3a0e1c" opacity="0.55"/>
    ${curtain(0, false, fy)}${curtain(W, true, fy)}`;
  },
};

/** 部屋の背景。生成画像が登録されていればそれを使う */
export function roomBg(room: Room): string {
  const url = imageUrl(`bg-${room}`);
  if (url) return `<img src="${url}" alt=""/>`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${defs}${ROOMS[room]()}</svg>`;
}

export const ALL_ROOMS = Object.keys(ROOMS) as Room[];
