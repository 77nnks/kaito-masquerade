// 1人モードの事件ファイル。招待客・犯人・ミニゲームは挑むたびに変わる(同じ事件を何度でも遊べるように)。
// 事件ごとに変わるのは、ライバル探偵の強さと物語。
import type { Difficulty } from "./protocol";

export interface CaseFileDef {
  id: number;
  difficulty: Difficulty;
  title: string;
  intro: string;
  rivals: { name: string; skill: number }[]; // skill: 0～1(高いほど速く正確)
}

export const CASE_FILES: CaseFileDef[] = [
  {
    id: 1,
    difficulty: "easy",
    title: "はじめての舞踏会",
    intro: "探偵として初めて招かれた舞踏会。ライバルの見習い探偵たちも、まだ手探りのようだ。",
    rivals: [
      { name: "見習いのミナト", skill: 0.25 },
      { name: "新聞記者のリコ", skill: 0.3 },
    ],
  },
  {
    id: 2,
    difficulty: "normal",
    title: "雨の夜の晩餐会",
    intro: "嵐で誰も館から出られない。怪盗はまだこの中にいる。",
    rivals: [
      { name: "見習いのミナト", skill: 0.4 },
      { name: "警部補ハリス", skill: 0.45 },
    ],
  },
  {
    id: 3,
    difficulty: "normal",
    title: "時計塔の鐘",
    intro: "零時の鐘が鳴り終わるまでに、宝は消えていた。",
    rivals: [
      { name: "警部補ハリス", skill: 0.55 },
      { name: "私立探偵オルガ", skill: 0.55 },
    ],
  },
  {
    id: 4,
    difficulty: "hard",
    title: "消えた招待状",
    intro: "招待状が1枚多い。誰かが他人になりすましている。",
    rivals: [
      { name: "私立探偵オルガ", skill: 0.7 },
      { name: "老警部ギルバート", skill: 0.65 },
    ],
  },
  {
    id: 5,
    difficulty: "hard",
    title: "怪盗最後の夜",
    intro: "怪盗が引退を予告した最後の舞台。名探偵たちが勢ぞろいした。",
    rivals: [
      { name: "老警部ギルバート", skill: 0.85 },
      { name: "名探偵ヴェラ", skill: 0.9 },
    ],
  },
];
