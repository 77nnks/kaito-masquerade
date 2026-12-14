// 招待客の特徴(仮面の色・背・手袋・香水)を絵記号の札で見せる。
// 手帳の札と、手がかりの文中の言葉に同じ記号を付けて、見比べるだけで当てはまる人が分かるようにする。
// 記号の絵(icon-mask / icon-person / icon-glove / icon-rose / icon-jasmine)は ChatGPT で作った黒い影絵で、
// CSS の mask で好きな色に塗る。絵がなければ文字の札にする。
import { GLOVES_LABEL, HEIGHT_LABEL, MASK_LABEL, PERFUME_LABEL, type Guest, type MaskColor } from "../../shared/src/protocol";
import { imageUrl } from "./assets";
import { MASK_COLOR } from "./art";

type Icon = "mask" | "person" | "glove" | "rose" | "jasmine";

function icon(name: Icon, color: string, cls: string, title: string, text = ""): string {
  const url = imageUrl(`icon-${name}`);
  if (!url) return "";
  return `<i class="ti ${cls}" title="${title}" style="--img:url('${url}');--c:${color}"><b></b>${text ? `<span>${text}</span>` : ""}</i>`;
}

const GLOVE_COLOR = { white: "#f4f0e6", black: "#1a1520" };
const SCENT = { rose: { icon: "rose" as Icon, color: "#ff7c9c", text: "バラ" }, jasmine: { icon: "jasmine" as Icon, color: "#fff3b0", text: "ジャ" } };

function maskChip(m: MaskColor): string {
  return icon("mask", MASK_COLOR[m], "ti-mask", `仮面:${MASK_LABEL[m]}`, MASK_LABEL[m]);
}
function heightChip(h: Guest["height"]): string {
  return icon("person", "#e8dcc0", `ti-h ${h}`, HEIGHT_LABEL[h], h === "tall" ? "高" : "低");
}
function gloveChip(gl: Guest["gloves"]): string {
  return icon("glove", GLOVE_COLOR[gl], `ti-glove ${gl}`, GLOVES_LABEL[gl], gl === "white" ? "白" : "黒");
}
function scentChip(p: Guest["perfume"]): string {
  if (p === "none") return imageUrl("icon-rose") ? `<i class="ti ti-none" title="${PERFUME_LABEL.none}"><span>なし</span></i>` : "";
  return icon(SCENT[p].icon, SCENT[p].color, `ti-scent ${p}`, PERFUME_LABEL[p], SCENT[p].text);
}

/** 絵記号の札が使えるか(絵がそろっているか) */
export function hasTraitIcons(): boolean {
  return (["mask", "person", "glove", "rose", "jasmine"] as Icon[]).every((n) => imageUrl(`icon-${n}`));
}

/** 手帳・告発画面の札。絵がなければ null(呼ぶ側が文字の札を出す) */
export function traitChips(g: Guest): string | null {
  if (!hasTraitIcons()) return null;
  return `<span class="traits icons">${maskChip(g.mask)}${heightChip(g.height)}${gloveChip(g.gloves)}${scentChip(g.perfume)}</span>`;
}

/** 手がかりの文中の特徴の言葉に、同じ絵記号を添える(HTMLにしたあとの文字列に使う) */
export function decorateTraits(html: string): string {
  if (!hasTraitIcons()) return html;
  return html
    .replace(/仮面は(赤|青|金|緑)/g, (all, c: string) => {
      const m = (Object.keys(MASK_LABEL) as MaskColor[]).find((k) => MASK_LABEL[k] === c)!;
      return `仮面は${icon("mask", MASK_COLOR[m], "ti-mask inline", `仮面:${c}`)}${c}`;
    })
    .replace(/背が(高|低)/g, (all, h: string) => `${heightChip(h === "高" ? "tall" : "short").replace("ti ", "ti inline ")}${all}`)
    .replace(/(白|黒)い手袋/g, (all, c: string) => `${gloveChip(c === "白" ? "white" : "black").replace("ti ", "ti inline ")}${all}`)
    .replace(/(薔薇|ジャスミン)の香水/g, (all, k: string) => `${scentChip(k === "薔薇" ? "rose" : "jasmine").replace("ti ", "ti inline ")}${all}`);
}
