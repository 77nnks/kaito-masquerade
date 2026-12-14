// 探偵の顔(アバター)。絵は ChatGPT で描いた img/avatar-<番号>.webp。絵がなければ色つきの丸に頭文字を出す。
import { AVATAR_COUNT, AVATAR_LABEL } from "../../shared/src/protocol";
import { imageUrl } from "./assets";

const KEY = "km.avatar";
/** 絵がないときの丸の色(絵の背景の色に合わせる) */
export const AVATAR_COLOR = ["#c8324a", "#1f9c9a", "#d9a63a", "#e06aa0", "#e27b2f", "#8e5ad6", "#7fb6e8", "#3fa864"];

export function myAvatar(): number {
  const v = Number(localStorage.getItem(KEY));
  if (Number.isInteger(v) && v >= 0 && v < AVATAR_COUNT && localStorage.getItem(KEY) !== null) return v;
  const r = Math.floor(Math.random() * AVATAR_COUNT);
  localStorage.setItem(KEY, String(r));
  return r;
}

export function setMyAvatar(i: number) {
  localStorage.setItem(KEY, String(i));
}

/** 顔の丸。size は px */
export function avatarHtml(i: number | undefined, size = 28, extra = ""): string {
  const n = typeof i === "number" && i >= 0 && i < AVATAR_COUNT ? i : 0;
  const url = imageUrl(`avatar-${n}`);
  const style = `width:${size}px;height:${size}px;--av:${AVATAR_COLOR[n]}`;
  const label = AVATAR_LABEL[n];
  return url
    ? `<img class="avatar ${extra}" src="${url}" alt="${label}" title="${label}" style="${style}" draggable="false"/>`
    : `<span class="avatar avatar-none ${extra}" title="${label}" style="${style}"></span>`;
}
