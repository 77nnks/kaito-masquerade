// クライアントとサーバー(Durable Object)で共有する型。
// 犯人・盗品・ミニゲームの正解はサーバーだけが持ち、ここには載せない。

export type MaskColor = "red" | "blue" | "gold" | "green";
export type Height = "tall" | "short";
export type Gloves = "white" | "black";
export type Perfume = "rose" | "jasmine" | "none";

export interface Guest {
  id: number; // 0..7
  name: string;
  mask: MaskColor;
  height: Height;
  gloves: Gloves;
  perfume: Perfume;
}

export interface Treasure {
  id: number;
  name: string;
}

export type ClueKind = "decisive" | "witness" | "rumor";

export interface Clue {
  kind: ClueKind;
  text: string;
  round: number;
}

export type MinigameKind = "testimony" | "fingerprint" | "cipher";

// --- ミニゲームの問題(正解は含まない) ---

export interface TestimonyPuzzle {
  kind: "testimony";
  log: string[]; // 執事の記録(確かな事実)
  statements: { speaker: string; text: string }[]; // この中の1つが記録と食い違う
}

export interface FingerprintParams {
  pattern: "whorl" | "loop" | "arch";
  cx: number; // 中心のずれ(-1..1)
  cy: number;
  ridges: number;
  tilt: number; // 度
  breaks: { ridge: number; angle: number }[]; // 線の途切れ(特徴点)
}

export interface FingerprintPuzzle {
  kind: "fingerprint";
  target: FingerprintParams;
  candidates: FingerprintParams[];
}

export interface CipherPuzzle {
  kind: "cipher";
  encoded: string[]; // 記号の並び
  table: { symbol: string; letter: string }[]; // 対応表(順番はばらばら)
  hint: string;
}

export type Puzzle = TestimonyPuzzle | FingerprintPuzzle | CipherPuzzle;

// --- ロビー・進行 ---

export interface PlayerInfo {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  score: number;
}

export type Phase =
  | { kind: "lobby" }
  | { kind: "intro"; endsAt: number }
  | { kind: "minigame"; round: number; totalRounds: number; game: MinigameKind; endsAt: number }
  | { kind: "roundResult"; round: number; totalRounds: number; endsAt: number }
  | { kind: "accusation"; endsAt: number }
  | { kind: "finale" };

export interface RoundRanking {
  playerId: string;
  name: string;
  solved: boolean;
  timeMs: number;
  points: number;
  clueKind: ClueKind;
}

export interface FinaleResult {
  culpritId: number;
  treasureId: number;
  accusations: { playerId: string; name: string; guestId: number | null; treasureId: number | null; points: number }[];
  finalScores: { playerId: string; name: string; score: number }[];
}

// --- サーバー → クライアント ---

export type ServerMsg =
  | { t: "welcome"; playerId: string; roomCode: string }
  | { t: "room"; players: PlayerInfo[]; phase: Phase; guests: Guest[]; treasures: Treasure[]; accusedIds: string[]; readyIds: string[]; serverTime: number }
  | { t: "puzzle"; round: number; puzzle: Puzzle }
  | { t: "answerResult"; correct: boolean; penaltyMs: number }
  | { t: "roundResult"; round: number; ranking: RoundRanking[]; clue: Clue }
  | { t: "clues"; clues: Clue[] } // 再接続時に自分の手がかりを返す
  | { t: "finale"; result: FinaleResult }
  | { t: "error"; message: string };

// --- クライアント → サーバー ---

export type ClientMsg =
  | { t: "hello"; name: string; playerId?: string }
  | { t: "start" }
  | { t: "ready" } // 開幕・捜査結果の画面で「次へ進んでよい」
  | { t: "answer"; round: number; answer: number | string; elapsedMs: number }
  | { t: "accuse"; guestId: number; treasureId: number }
  | { t: "rematch" };

export const MASK_LABEL: Record<MaskColor, string> = { red: "赤", blue: "青", gold: "金", green: "緑" };
export const HEIGHT_LABEL: Record<Height, string> = { tall: "背が高い", short: "背が低い" };
export const GLOVES_LABEL: Record<Gloves, string> = { white: "白い手袋", black: "黒い手袋" };
export const PERFUME_LABEL: Record<Perfume, string> = { rose: "薔薇の香水", jasmine: "ジャスミンの香水", none: "香水なし" };

export const MINIGAME_LABEL: Record<MinigameKind, string> = {
  testimony: "証言の食い違い",
  fingerprint: "指紋照合",
  cipher: "暗号解読",
};

export const CLUE_LABEL: Record<ClueKind, string> = {
  decisive: "決定的証拠",
  witness: "目撃証言",
  rumor: "うわさ話",
};
