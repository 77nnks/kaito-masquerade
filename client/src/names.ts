// さいころで決める探偵の名前(名前欄の初期値にも使う)
const HEADS = ["月夜の", "銀縁眼鏡の", "寝ぼけ眼の", "さすらいの", "紅茶好きの", "迷推理の", "名推理の", "新米", "凄腕", "雨宿りの", "虫めがねの", "パイプの", "夜更かしの", "早耳の", "猫好きの", "うっかり"];
const TAILS = ["探偵", "名探偵", "警部", "助手", "記者", "学者", "紳士", "淑女", "画家", "執事", "怪盗マニア", "見習い"];

export function randomDetectiveName(): string {
  const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  return pick(HEADS) + pick(TAILS);
}
