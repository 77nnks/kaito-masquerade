// 1人モードの事件ファイル。招待客・犯人・ミニゲームは挑むたびに変わる(同じ事件を何度でも遊べるように)。
// 事件ごとに変わるのは、ライバル探偵の強さと物語。
import type { Difficulty } from "./protocol";

export interface CaseFileDef {
  id: number;
  difficulty: Difficulty;
  title: string;
  intro: string;
  rivals: { name: string; skill: number }[]; // skill: 0～1(高いほど速く正確)
  rules?: CaseRules;
  ruleText?: string; // 事件ファイルに出す特別ルールの説明
}

/** 事件ファイルごとの特別ルール(1人モードだけ) */
export interface CaseRules {
  minigameMs?: number; // ミニゲームの制限時間
  pictureOnly?: boolean; // 文章を読むミニゲームを出さない
  disguise?: boolean; // 怪盗が捜査ごとに仮面の色を変える
  tutorial?: boolean; // 画面の要所に遊び方の案内を出す(クライアントだけが使う)
}

export const CASE_FILES: CaseFileDef[] = [
  {
    id: 1,
    difficulty: "easy",
    title: "はじめての舞踏会",
    intro: "探偵として初めて招かれた舞踏会。ライバルは見習い探偵のミナトひとり。案内に沿って、捜査の流れをつかもう。",
    // 2人で遊ぶので最下位の「うわさ話(嘘まじり)」は出ない。最初の事件は練習を兼ねる
    rivals: [{ name: "見習いのミナト", skill: 0.25 }],
    rules: { tutorial: true, pictureOnly: true },
    ruleText: "練習の事件: 画面に案内が出ます。絵で解く捜査だけで、嘘の手がかりはありません",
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
  {
    id: 6,
    difficulty: "normal",
    title: "絵画の間の沈黙",
    intro: "画廊を借り切った舞踏会。言葉より先に、目が真実を語る夜だ。",
    rivals: [
      { name: "画商のセドリック", skill: 0.6 },
      { name: "私立探偵オルガ", skill: 0.6 },
    ],
    rules: { pictureOnly: true },
    ruleText: "絵や図で解く捜査だけが出ます",
  },
  {
    id: 7,
    difficulty: "normal",
    title: "三人の名探偵",
    intro: "同じ招待状を持つ探偵が、あなたのほかに三人。手柄の奪い合いになる。",
    rivals: [
      { name: "警部補ハリス", skill: 0.6 },
      { name: "新聞記者のリコ", skill: 0.55 },
      { name: "画商のセドリック", skill: 0.65 },
    ],
    ruleText: "ライバルが3人います",
  },
  {
    id: 8,
    difficulty: "hard",
    title: "零時の鐘まで",
    intro: "零時の鐘が鳴れば、怪盗は霧の中へ消える。考える時間は残り少ない。",
    rivals: [
      { name: "老警部ギルバート", skill: 0.7 },
      { name: "私立探偵オルガ", skill: 0.7 },
    ],
    rules: { minigameMs: 60_000 },
    ruleText: "捜査の制限時間が60秒です",
  },
  {
    id: 9,
    difficulty: "hard",
    title: "名探偵たちの夜会",
    intro: "名だたる探偵が一堂に会した。だが、誰が本当の名探偵かは今夜決まる。",
    rivals: [
      { name: "名探偵ヴェラ", skill: 0.85 },
      { name: "老警部ギルバート", skill: 0.8 },
      { name: "私立探偵オルガ", skill: 0.8 },
    ],
    rules: { pictureOnly: true },
    ruleText: "強いライバルが3人。絵や図で解く捜査だけが出ます",
  },
  {
    id: 10,
    difficulty: "hard",
    title: "千の仮面の怪盗",
    intro: "最後の舞踏会。怪盗は捜査のたびに仮面を付け替え、招待客の中に溶け込もうとしている。",
    rivals: [
      { name: "名探偵ヴェラ", skill: 0.9 },
      { name: "老警部ギルバート", skill: 0.85 },
    ],
    rules: { disguise: true },
    ruleText: "変装: 怪盗は捜査のたびに必ず仮面の色を変えます(ほかの客も踊りの相手と仮面を交換することがあります)。仮面の色の手がかりは、その捜査のときの色の話です。手帳で仮面の移り変わりを確かめましょう",
  },
];
