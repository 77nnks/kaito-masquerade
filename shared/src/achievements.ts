// 実績と称号。記録は端末ごと(クライアントの localStorage)。
// 称号は実績の名前で、選んだものが部屋の全員に見える(サーバーはこの一覧にある id だけを受け付ける)。

export interface AchievementDef {
  id: string;
  name: string; // 称号として表示する名前
  desc: string; // 取り方
  secret?: boolean; // 取るまで取り方を伏せる
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first", name: "舞踏会デビュー", desc: "ゲームを最後まで遊ぶ" },
  { id: "unmask", name: "仮面を剥ぐ者", desc: "怪盗を当てる" },
  { id: "perfect", name: "完全解決", desc: "怪盗と盗品を両方当てる" },
  { id: "champion", name: "名探偵", desc: "得点で1位になる" },
  { id: "streak3", name: "不敗の探偵", desc: "3回続けて1位になる" },
  { id: "early", name: "電光石火", desc: "早期告発で怪盗を当てる" },
  { id: "early1", name: "千里眼", desc: "捜査1の後の早期告発で怪盗を当てる", secret: true },
  { id: "allsolve", name: "謎解きの達人", desc: "1試合の捜査4つをすべて解く" },
  { id: "fastest", name: "最速の解明", desc: "結末の名場面で「最速の解明」に選ばれる" },
  { id: "liar", name: "ペテン師", desc: "怪盗をかばう嘘のメモを渡す", secret: true },
  { id: "insiderhunt", name: "内通者狩り", desc: "内通者を当てる" },
  { id: "insiderwin", name: "影の協力者", desc: "内通者として、探偵の誰にも怪盗を当てさせない", secret: true },
  { id: "regular", name: "舞踏会の常連", desc: "ゲームを10回遊ぶ" },
  { id: "allgames", name: "百戦錬磨", desc: "ミニゲームを全種類遊ぶ" },
  { id: "casebook", name: "事件簿の主", desc: "1人モードの事件ファイルをすべて解決する" },
  { id: "threestars", name: "三つ星探偵", desc: "1人モードの事件ファイルで★3をとる" },
];

export const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));

export function achievementName(id: string | undefined | null): string | null {
  return ACHIEVEMENTS.find((a) => a.id === id)?.name ?? null;
}
