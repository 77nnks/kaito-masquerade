// クライアントとサーバー(Durable Object)で共有する型。
// 犯人・盗品・ミニゲームの正解はサーバーだけが持ち、ここには載せない。

/**
 * 通信の版。古いアプリが新しい中継サーバーにつながると、知らないミニゲームや項目を受けて止まるため、
 * 接続時(hello)にこの番号を照合し、違えば部屋に入れずに更新を促す。
 * このファイルのメッセージ・問題の形、または既存ミニゲームの答えの形を変えたら1つ上げる
 * (CI が、このファイルを変えたのに番号が同じままだと止める)。
 */
export const PROTOCOL_VERSION = 6;

/** 最新版のアプリを置いている場所(版が古いときに案内する) */
export const RELEASES_URL = "https://github.com/77nnks/kaito-masquerade/releases/latest";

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
  maskHistory?: MaskColor[]; // 変装ルールのとき、捜査ごとの仮面の色(捜査1から順に)
}

export interface Treasure {
  id: number;
  name: string;
}

export type ClueKind = "decisive" | "witness" | "rumor" | "notice" | "event" | "tip" | "scene";

export interface Clue {
  kind: ClueKind;
  text: string;
  round: number;
  /** この手がかりが「怪盗ではない」と言っている招待客(文章から読み取れる範囲。うわさは確かではない) */
  clears?: number[];
  /** この手がかりが「盗まれていない」と言っている品 */
  clearsTreasure?: number[];
}

export type MinigameKind =
  | "testimony"
  | "fingerprint"
  | "cipher"
  | "camera"
  | "safe"
  | "footprints"
  | "wiring"
  | "seating"
  | "clock"
  | "password"
  | "spotdiff"
  | "missing"
  | "gems"
  | "jigsaw"
  | "shadow"
  | "perfume"
  | "seal"
  | "dance"
  | "coins";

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
  /** 候補の指紋の持ち主(招待客の id)。練習では付かない */
  owners?: number[];
}

export interface CipherPuzzle {
  kind: "cipher";
  encoded: string[]; // 記号の並び
  table: { symbol: string; letter: string }[]; // 対応表(順番はばらばら)
  hint: string;
}

// 防犯カメラの記憶: 大広間の見取り図(目印はいつも同じ場所)に人物が立ち、品を持っている。
// 映像を viewMs だけ見せてから質問に答える(何度でも見直せる)。答えは "1-3" のように選んだ番号をつなげる
export interface CameraPuzzle {
  kind: "camera";
  scene: { spot: CameraSpot; guestId: number; item: number }[]; // item は SHADOW_ITEM_LABEL の番号(絵は obj-<番号>)
  viewMs: number;
  questions: CameraQuestion[];
}

/** 見取り図の目印。並び順は固定(where の選択肢もこの順) */
export const CAMERA_SPOTS = ["clock", "stairs", "fireplace", "window", "piano", "door"] as const;
export type CameraSpot = (typeof CAMERA_SPOTS)[number];
export const CAMERA_SPOT_LABEL: Record<CameraSpot, string> = {
  clock: "柱時計",
  stairs: "大階段",
  fireplace: "暖炉",
  window: "窓辺",
  piano: "ピアノ",
  door: "扉",
};

/**
 * who: spot にいた人物は?(options は招待客の id)
 * item: guestId の人物が持っていた品は?(options は品の番号)
 * where: guestId の人物、または item を持っていた人物はどこにいた?(options は CAMERA_SPOTS 全部)
 */
export type CameraQuestion =
  | { ask: "who"; spot: CameraSpot; options: number[] }
  | { ask: "item"; guestId: number; options: number[] }
  | { ask: "where"; guestId?: number; item?: number; options: CameraSpot[] };

// 金庫破り: 3つの数字。feel[桁][目盛り] が手応えの強さ(0～1)。
// 手応えの山から答えを探すゲームなので、この値は答えの手がかりを含む(身内用なので許容)
export interface SafePuzzle {
  kind: "safe";
  dialSize: number;
  feel: number[][];
}

// 配電盤の修理: 回路のタイルを回して、電源から全部のランプに電気を通す。
// tiles[i] はつながる向きのビット(北1・東2・南4・西8)。答えは各タイルを右に回した回数を "," でつないだもの。
// つながっていれば正解(作ったときの答えと同じでなくてよい)
export interface WiringPuzzle {
  kind: "wiring";
  cols: number;
  rows: number;
  tiles: number[];
  source: number;
  lamps: number[];
}

// 席次表の推理: 証言どおりに招待客を席に並べる。答えは左の席から順に people の番号を "," でつないだもの
export interface SeatingPuzzle {
  kind: "seating";
  people: string[];
  clues: string[];
}

// 時計塔の針: 証言をつないで、ある出来事の時刻に時計の針を合わせる。答えは 0時からの分(12時間で割った余り)
export interface ClockPuzzle {
  kind: "clock";
  statements: string[];
  question: string;
}

// 怪盗の合言葉: 仮面の色の並びを当てる。送るたびに「位置も色も同じ数(hit)・色だけ合う数(blow)」が返る
export interface PasswordPuzzle {
  kind: "password";
  slots: number;
  colors: number; // 使う色の数(PASSWORD_COLORS の先頭から)
}

// --- 絵で解くミニゲーム ---

export type ItemKind =
  | "vase"
  | "candle"
  | "clock"
  | "bust"
  | "painting"
  | "books"
  | "goblet"
  | "mask"
  | "perfume"
  | "globe"
  | "teapot"
  | "musicbox";

/** 展示品ひとつ。color は ITEM_COLORS の番号、detail は飾りの違い(0～2) */
export interface SceneItem {
  kind: ItemKind;
  color: number;
  flip: boolean;
  detail: number;
}

export const ITEM_COLORS = ["#d6304a", "#3a7bd5", "#e0b23c", "#3fae6a", "#9b59d0", "#efe4c9"];
export const ITEM_LABEL: Record<ItemKind, string> = {
  vase: "花瓶",
  candle: "燭台",
  clock: "置き時計",
  bust: "胸像",
  painting: "小さな絵",
  books: "本",
  goblet: "杯",
  mask: "仮面",
  perfume: "香水瓶",
  globe: "地球儀",
  teapot: "ティーポット",
  musicbox: "オルゴール",
};

// 間違い探し: 事件の前(before)と後(after)の展示室。違う場所をすべて選ぶ。答えは場所の番号を小さい順に "," でつなぐ
export interface SpotDiffPuzzle {
  kind: "spotdiff";
  cols: number;
  rows: number;
  before: (SceneItem | null)[];
  after: (SceneItem | null)[];
  count: number;
}

// 消えた品: 棚を viewMs だけ見せ、並べ替えた棚から消えた品を options の中から選ぶ。答えは options の番号を小さい順に "," で
export interface MissingPuzzle {
  kind: "missing";
  before: SceneItem[];
  after: SceneItem[];
  viewMs: number;
  options: SceneItem[];
  count: number;
}

/** 宝石。facets は面の数、spark はきらめきの位置、rot は回転(度) */
export interface GemParams {
  shape: number;
  color: number;
  facets: number;
  spark: number;
  inclusion: number;
  rot: number;
}

// 宝石の鑑定: ひとつだけ混じった偽物を選ぶ(回転だけの違いは偽物ではない)。答えは番号
export interface GemsPuzzle {
  kind: "gems";
  gems: GemParams[];
}

// 破れた肖像画: 破片を元の位置と向きに戻す。pieces[i] は手元の i 番目の破片(元の番号 src と、回っている角度 rot×90度)。
// 破片を描くのに src が要るので答えの手がかりを含む(金庫破りと同じく身内用なので許容)。
// 答えは位置 k ごとに「置いた破片の番号.右に回した回数」を k の順に "," でつなぐ(例 "2.1,0.0,1.3")
export interface JigsawPuzzle {
  kind: "jigsaw";
  cols: number;
  rows: number;
  portrait: { persona: number; mask: number; bg: number; seed: number };
  pieces: { src: number; rot: number }[];
}

export const PASSWORD_COLORS = ["#d6304a", "#3a7bd5", "#e0b23c", "#3fae6a", "#f2efe6", "#9b59d0", "#e07b39"];
export const PASSWORD_COLOR_LABEL = ["赤", "青", "金", "緑", "白", "紫", "橙"];

export type ShoeKind = "pointed" | "heel" | "boot" | "slipper";

// 足跡をたどれ: 現場の部屋から怪盗の靴跡を順にたどり、最後にたどり着いた部屋を選ぶ
export interface FootprintsPuzzle {
  kind: "footprints";
  cols: number;
  rows: number;
  rooms: string[];
  crimeRoom: number;
  thiefShoe: ShoeKind;
  trails: { from: number; to: number; shoe: ShoeKind }[];
}

export type Puzzle =
  | TestimonyPuzzle
  | FingerprintPuzzle
  | CipherPuzzle
  | CameraPuzzle
  | SafePuzzle
  | FootprintsPuzzle
  | WiringPuzzle
  | SeatingPuzzle
  | ClockPuzzle
  | PasswordPuzzle
  | SpotDiffPuzzle
  | MissingPuzzle
  | GemsPuzzle
  | JigsawPuzzle
  | ShadowPuzzle
  | PerfumePuzzle
  | SealPuzzle
  | DancePuzzle
  | CoinsPuzzle;

/** 影絵合わせ: 重なった影(どの品の影かは見た目だけで判断する)から、影を作っている品をすべて選ぶ */
export interface ShadowPuzzle {
  kind: "shadow";
  /** 影の画像のキー(品の番号とは別の名前)と置き方。x,y は 0～1、rot は度 */
  shadows: { key: string; x: number; y: number; rot: number; flip: boolean; scale: number }[];
  options: number[]; // 選択肢の品の番号(SHADOW_ITEM_LABEL)
  count: number; // 選ぶ数
}

/** 香水の調合: 元の香水を何滴ずつ混ぜると、見本と同じ色になるか */
export interface PerfumePuzzle {
  kind: "perfume";
  bases: string[]; // 元の香水の色(#rrggbb)
  target: string; // 見本の色
  maxDrops: number; // 1本あたりの最大の滴数
}

// --- 脳トレ3本(封蝋の印章・ダンスの足取り・金貨の勘定) ---

/**
 * 封蝋の印章: 手紙の封蝋を押した指輪を選ぶ。封蝋には指輪の彫りが左右反対に残る。
 * 模様は size×size のマス(1 = 彫りあり、行ごとに上から)。向きは模様に織り込み済み、tilt は見た目だけの傾き(度)
 */
export interface SealPuzzle {
  kind: "seal";
  size: number;
  seal: { cells: number[]; tilt: number };
  rings: { cells: number[] }[];
}

/**
 * ダンスの足取り: 床のタイルが光った順番を覚えて、同じ順に踏む(reverse なら逆の順)。
 * 覚えるゲームなので、光る順番は問題に入れて送る(消えた品と同じ)
 */
export interface DancePuzzle {
  kind: "dance";
  size: number; // 床は size×size
  steps: number[]; // 光るタイルの番号(左上から 0,1,2…)
  stepMs: number; // 1歩ぶんの光る時間
  reverse: boolean;
}

/** 金貨の勘定: 卓に散らばった硬貨の合計を数える。偽金貨(仮面の刻印)は数えない */
export interface CoinsPuzzle {
  kind: "coins";
  values: number[]; // 硬貨の種類ごとの値(COIN_LABEL の順)
  coins: { type: number; fake: boolean; x: number; y: number; rot: number }[]; // x,y は 0～1
}

export const COIN_LABEL = ["銅貨", "銀貨", "金貨"];

/** 影絵合わせの品(絵は img/obj-<番号>.webp) */
export const SHADOW_ITEM_LABEL = ["ティーポット", "燭台", "バイオリン", "懐中時計", "グランドピアノ", "王冠", "地球儀", "こうもり傘", "木馬", "鳥かご", "シルクハット", "帆船の模型", "蓄音機", "チェスのナイト", "砂時計", "鍵"];

// --- ロビー・進行 ---

export interface PlayerInfo {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  score: number;
  cpu: boolean; // 1人モードのライバル探偵
  avatar: number; // 探偵の顔(0～AVATAR_COUNT-1)
  title?: string; // 称号(shared/src/achievements.ts の id)
}

/** 探偵の顔の種類。絵は client/public/assets/img/avatar-<番号>.webp */
export const AVATAR_COUNT = 8;
export const AVATAR_LABEL = ["鹿撃ち帽の探偵", "クローシュ帽の婦人", "片眼鏡の紳士", "リボンの少女", "虫眼鏡の少年", "羽根飾りの貴婦人", "シルクハットの紳士", "丸眼鏡の家政婦"];

/** 難しさ(部屋全体の設定)と、ラウンドごとの段階(1～3) */
export type Difficulty = "easy" | "normal" | "hard";
export type Level = 1 | 2 | 3;
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "やさしい", normal: "ふつう", hard: "むずかしい" };
/** ラウンドが進むほど難しくなる。4ラウンドより多いときは最後の値をくり返す */
export const LEVEL_SCHEDULE: Record<Difficulty, Level[]> = {
  easy: [1, 1, 1, 2],
  normal: [1, 2, 2, 3],
  hard: [2, 3, 3, 3],
};

export type Phase =
  | { kind: "lobby" }
  | { kind: "intro"; endsAt: number; notice: string } // endsAt: 0 = 時計を出さない(説明を読む画面)
  // minigame: briefing のあいだは説明を読む時間で、時間は進まない(endsAt: 0)。全員が「始める」を押すと
  // startsAt(3・2・1 が終わって問題が開くサーバー時刻)と endsAt が決まる。pausedLeft があるときは一時停止中(1人モードのみ)
  | { kind: "minigame"; round: number; totalRounds: number; game: MinigameKind; level: Level; endsAt: number; lastSpurt?: boolean; briefing?: boolean; startsAt?: number; pausedLeft?: number }
  | { kind: "roundResult"; round: number; totalRounds: number; endsAt: number; nextPick?: NextPick; asked?: AskedQuestion[] }
  | { kind: "accusation"; endsAt: number }
  | { kind: "finale" };

/**
 * 次の捜査を選ぶ人(点数がいちばん低い探偵)と、2つの選択肢。chosen が決まるまでは options[0] が予定。
 * 最後の捜査のあとには付かない
 */
export interface NextPick {
  chooserId: string;
  options: MinigameKind[];
  chosen?: MinigameKind;
}

/** 誰がどの質問カードを選んだか(答えは本人にしか届かないが、質問は全員に見せる) */
export interface AskedQuestion {
  playerId: string;
  text: string;
}

/** 質問カード(答えは選んだあとに届く)。tier: decisive=1位の特徴の質問、witness=2位以下のアリバイの質問 */
export interface QuestionCard {
  text: string;
  tier: "decisive" | "witness";
}

export interface RoundRanking {
  playerId: string;
  name: string;
  solved: boolean;
  gaveUp?: boolean; // 諦めた(扱いは時間切れと同じ)
  timeMs: number;
  points: number;
  clueKind: ClueKind;
}

/** 早期告発した人と、何ラウンド目の後だったか(誰を告発したかは結末まで伏せる) */
export interface EarlyAccused {
  playerId: string;
  round: number;
}

/** 早期告発で怪盗を当てたときの上乗せ点。早いほど大きい */
export const EARLY_BONUS: Record<number, number> = { 1: 9, 2: 6, 3: 3 };

export interface FinaleResult {
  culpritId: number;
  treasureId: number;
  accusations: { playerId: string; name: string; guestId: number | null; treasureId: number | null; points: number; early?: number; bonus?: number }[];
  finalScores: { playerId: string; name: string; score: number }[];
  insider?: InsiderResult;
  /** 結末で全員の手帳を見せる。うわさとメモには、本当だったかどうかを付ける */
  notebooks?: { playerId: string; name: string; clues: (Clue & { truth?: boolean })[] }[];
  /** 名場面(最速の解明、いちばんの嘘つき など) */
  highlights?: { title: string; name: string; detail: string }[];
}

/** 内通者モードの結末 */
export interface InsiderResult {
  playerId: string;
  name: string;
  points: number; // 怪盗を外した探偵1人につき +INSIDER_PER_MISS
  votes: { playerId: string; name: string; target: string | null; correct: boolean }[];
}

export const INSIDER_MIN_PLAYERS = 3; // 内通者モードは人間3人以上のときだけ
export const INSIDER_PER_MISS = 4;
export const INSIDER_VOTE_POINTS = 3;

// --- サーバー → クライアント ---

export type ServerMsg =
  | { t: "welcome"; playerId: string; roomCode: string }
  | { t: "room"; players: PlayerInfo[]; phase: Phase; guests: Guest[]; treasures: Treasure[]; accusedIds: string[]; earlyAccused: EarlyAccused[]; insiderMode: boolean; solvedIds: string[]; gaveUpIds: string[]; readyIds: string[]; difficulty: Difficulty; serverTime: number }
  | { t: "puzzle"; round: number; puzzle: Puzzle }
  | { t: "answerResult"; correct: boolean; penaltyMs: number; feedback?: { hit: number; blow: number } }
  // event: 全員に同じ幕間の出来事。cards があるときは clue はまだなく、カードを選ぶと cardAnswer で届く
  // scene: ミニゲームを解いた人だけがもらう「現場の手がかり」(防犯カメラ・指紋・足跡で、その夜の招待客について分かったこと)
  | { t: "roundResult"; round: number; ranking: RoundRanking[]; clue?: Clue; cards?: QuestionCard[]; event?: Clue; scene?: Clue }
  | { t: "cardAnswer"; round: number; clue: Clue } // 選んだ質問カードの答え(時間内に選ばなければサーバーが1枚選ぶ)
  | { t: "clues"; clues: Clue[] } // 再接続時に自分の手がかりを返す
  | { t: "finale"; result: FinaleResult }
  | { t: "chatter"; name: string; text: string } // CPUライバルのつぶやき
  | { t: "tipSent"; round: number } // メモを渡せた(1ラウンドに1回)
  // 内通者モードで内通者に選ばれた人にだけ送る。内通者は答えを知っている役なので、例外として本人にだけ答えを渡す
  | { t: "role"; role: "insider"; culpritId: number; treasureId: number }
  | { t: "error"; message: string; update?: "app" | "server" }; // update: 版が合わない(app=アプリが古い、server=中継サーバーが古い)

// --- クライアント → サーバー ---

export type ClientMsg =
  | { t: "hello"; name: string; playerId?: string; avatar?: number; title?: string; protocol?: number } // protocol: PROTOCOL_VERSION(古いアプリは送らない)
  | { t: "start"; difficulty?: Difficulty }
  | { t: "settings"; difficulty?: Difficulty; insider?: boolean } // 部屋主が難しさ・内通者モードを選ぶ(待合室のみ)
  | { t: "ready" } // 開幕・ミニゲームの説明・捜査結果の画面で「次へ進んでよい」
  | { t: "answer"; round: number; answer: number | string; elapsedMs: number }
  | { t: "giveUp"; round: number } // ミニゲームを諦める(時間切れと同じ扱い: 得点なし・うわさ話。全員が解くか諦めると早く終わる)
  | { t: "pause"; on: boolean } // 遊び中に「遊び方」を開いている間、時間を止める(人間が1人のときだけ効く)
  | { t: "askCard"; round: number; index: number } // 捜査結果の画面で、質問カードを1枚選ぶ
  | { t: "pickNext"; round: number; game: MinigameKind } // 点数がいちばん低い探偵が、次の捜査を2つから選ぶ
  | { t: "tip"; to: string; guestId: number } // 捜査結果の画面で、ほかの探偵に「○○は怪盗ではない」とメモを渡す(嘘でもよい)
  | { t: "accuse"; guestId: number; treasureId: number; insiderVote?: string } // insiderVote: 内通者だと思う人(内通者モードのみ)。 告発の時間、または捜査結果の画面(早期告発)で送る
  | { t: "rematch" };

export const MASK_LABEL: Record<MaskColor, string> = { red: "赤", blue: "青", gold: "金", green: "緑" };
export const HEIGHT_LABEL: Record<Height, string> = { tall: "背が高い", short: "背が低い" };
export const GLOVES_LABEL: Record<Gloves, string> = { white: "白い手袋", black: "黒い手袋" };
export const PERFUME_LABEL: Record<Perfume, string> = { rose: "薔薇の香水", jasmine: "ジャスミンの香水", none: "香水なし" };

export const MINIGAME_LABEL: Record<MinigameKind, string> = {
  testimony: "証言の食い違い",
  fingerprint: "指紋照合",
  cipher: "暗号解読",
  camera: "防犯カメラの記憶",
  safe: "金庫破り",
  footprints: "足跡をたどれ",
  wiring: "配電盤の修理",
  seating: "席次表の推理",
  clock: "時計塔の針",
  password: "怪盗の合言葉",
  spotdiff: "展示室の間違い探し",
  missing: "消えた品",
  gems: "宝石の鑑定",
  jigsaw: "破れた肖像画",
  shadow: "影絵合わせ",
  perfume: "香水の調合",
  seal: "封蝋の印章",
  dance: "ダンスの足取り",
  coins: "金貨の勘定",
};

export const SHOE_LABEL: Record<ShoeKind, string> = {
  pointed: "先の尖った革靴",
  heel: "ハイヒール",
  boot: "長靴",
  slipper: "室内履き",
};

export const CLUE_LABEL: Record<ClueKind, string> = {
  decisive: "決定的証拠",
  witness: "目撃証言",
  rumor: "うわさ話",
  notice: "予告状",
  event: "幕間の出来事",
  tip: "メモ",
  scene: "現場の手がかり",
};
