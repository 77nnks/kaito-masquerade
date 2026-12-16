// ミニゲームの遊び方カード。その端末で初めて遊ぶミニゲームだけ、始める前に出す。
// 説明を読んでいる間は時間が進まない。全員が「始める」を押すとサーバーが開始時刻を決め、3・2・1 のあとから数える。
import { MINIGAME_LABEL, type MinigameKind } from "../../shared/src/protocol";
import { el, esc } from "./dom";
import { imageUrl } from "./assets";

export interface HowTo {
  goal: string; // やること
  steps: string[]; // 操作
  tip: string; // コツ
}

/** まちがえたときの罰(どのミニゲームも同じ) */
export const PENALTY_TEXT = "まちがえると、自分のタイムに5秒加算されます。";

export const HOWTO: Record<MinigameKind, HowTo> = {
  testimony: {
    goal: "執事の記録(必ず正しい)と食い違う証言を、ひとつ見つけます。",
    steps: ["証言を読み、記録と合わないと思うものをクリックします。"],
    tip: "時刻と場所が記録と合うかを、1つずつ確かめましょう。",
  },
  fingerprint: {
    goal: "左の「現場の指紋」とまったく同じ指紋を、右から選びます。",
    steps: ["同じだと思う指紋をクリックします。"],
    tip: "線の途切れる位置や、渦の向きに注目しましょう。",
  },
  cipher: {
    goal: "記号の対応表を使って暗号を読み、英単語にします。",
    steps: ["記号を1つずつ英字に置き換え、入力欄に打ちます。", "Enter か「解読」で答えます。"],
    tip: "対応表は記号の横の英字を読むだけです。",
  },
  camera: {
    goal: "大広間の見取り図に、招待客が数秒だけ映ります。どの目印のそばに、誰が、何を持っていたかを覚えます。",
    steps: [
      "映像が消えたら質問に1つずつ答えます。顔や品の絵を選ぶか、見取り図の目印をクリックします。",
      "忘れたら「映像をもう一度見る」で何度でも見直せます。",
    ],
    tip: "目印はいつも同じ場所。「柱時計のそばに楽団長、シルクハット」のように場所から覚えると楽です。",
  },
  safe: {
    goal: "金庫のダイヤルを、手応えがいちばん強い目盛りで3回止めると開きます。",
    steps: [
      "ホイール・ドラッグ・←→キーでダイヤルを回します。",
      "「手応え」の棒がいちばん長くなった所で「ここで止める」(Enter)。",
      "3つ止めると、開くかどうか試します。",
    ],
    tip: "回した目盛りの手応えはダイヤルの内側の輪に残ります。いちばん明るく光る所が本物。まちがえても、合っていた数字は残ります。",
  },
  footprints: {
    goal: "現場(赤い部屋)から、指定された靴の足跡をたどります。",
    steps: ["足跡が最後にたどり着いた部屋をクリックします。"],
    tip: "ほかの靴の足跡はまぎらわしいだけ。指定の靴だけを追いましょう。",
  },
  wiring: {
    goal: "配電盤のタイルを回して、電源から全部のランプに電気を通します。",
    steps: ["タイルをクリックすると右に回ります(右クリックで左回し)。", "全部のランプが点くと、自動で報告します。"],
    tip: "電源のそばから順に、線がつながるように回しましょう。",
  },
  seating: {
    goal: "給仕たちの証言に合うように、招待客を左から順に席へ並べます。",
    steps: ["招待客をクリックしてから、席をクリックします。", "全員座らせたら「この席順で報告する」。"],
    tip: "「左から○番目」「端の席」など、場所が決まる証言から座らせましょう。",
  },
  clock: {
    goal: "証言をつないで時刻を計算し、時計塔の針を合わせます。",
    steps: ["文字盤をドラッグするか、±ボタンで針を動かします。", "「この時刻で報告する」で答えます。"],
    tip: "「○分後」「○分前」を足し引きするだけです。メモを取ってもかまいません。",
  },
  password: {
    goal: "金庫室の扉は、3つの仮面の色の合言葉で開きます(同じ色は使いません)。",
    steps: [
      "色を3つ並べて「合言葉を唱える」。",
      "扉が答えます: ●は色も場所も合っている数、○は色だけ合っている数。",
      "答えをヒントに並べ直し、3つとも●になれば正解です。",
    ],
    tip: "1回目は適当でかまいません。●と○の数から、使われている色を絞りましょう。",
  },
  spotdiff: {
    goal: "事件の前と後の展示室を見比べ、変わった場所を見つけます。",
    steps: ["違うと思う場所をクリックして印をつけます(左右どちらの絵でも同じ)。", "印がそろったら「これで報告する」。"],
    tip: "色・向き・飾りの小さな違いにも注意しましょう。",
  },
  missing: {
    goal: "飾り棚を数秒だけ見て覚えます。そのあと品が消えた棚に変わります。",
    steps: ["消えた品を選んで「この品が消えた」。"],
    tip: "棚の並びを、上の段から順に覚えましょう。",
  },
  gems: {
    goal: "宝石の中に、偽物がひとつだけ混じっています。",
    steps: ["左の「本物の見本」と見比べて、どこか違う宝石をクリックします。"],
    tip: "形・色・面の数・きらめき・内側のきずを見比べましょう。",
  },
  jigsaw: {
    goal: "破られた肖像画の破片を、額の元の場所に戻します。",
    steps: [
      "右の破片を選んでから、額の中の場所をクリックします。",
      "傾いた破片は「選んだ破片を回す」(右クリックでも可)で向きを直します。",
      "全部戻したら「修復完了」。",
    ],
    tip: "絵の端や空の色をつなげると、場所が分かりやすいです。",
  },
  shadow: {
    goal: "壁の影絵は、品がいくつか重なった影です。影を作っている品を見破ります。",
    steps: ["下の品から、指定の数だけ選びます。", "「この品の影だ」で答えます。"],
    tip: "影の飛び出た部分(取っ手・脚・先端)から品を探しましょう。",
  },
  perfume: {
    goal: "見本と同じ色の香水を調合します。",
    steps: ["香水ごとに＋/−で滴数を決めます(1本あたり最大3滴)。", "「調合する」で答えます。"],
    tip: "混ぜる割合が同じなら、滴数がちがっても正解です。",
  },
  seal: {
    goal: "封蝋を押した指輪を見抜きます。指輪の彫りを押すと、封蝋には左右が反対の形が残ります。",
    steps: ["左の封蝋と、右の指輪を見比べます。", "封蝋を左右反対にした形と同じ彫りの指輪をクリックします。"],
    tip: "封蝋とそっくり同じ向きの指輪は罠です。指輪は回して置かれていることもあります。",
  },
  dance: {
    goal: "床のタイルが光った順番を覚えて、同じ順に踏みます。",
    steps: ["タイルが1枚ずつ光るのを見て覚えます。", "光り終わったら、タイルを順にクリックします。全部踏むと答えになります。"],
    tip: "★3では逆の順番(最後に光ったタイルから)で踏みます。忘れたら「もう一度見る」。",
  },
  coins: {
    goal: "卓にばらまかれた硬貨の合計を数えます。",
    steps: ["硬貨に書かれた数を足し合わせます。", "合計を入れて「この金額だ」(Enterでも可)。"],
    tip: "★3では仮面の刻印がある偽金貨が混じります。偽金貨は数えません。",
  },
};

const SEEN_KEY = "km.howtoSeen";

function seen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

/** この端末で、まだ遊び方カードを見ていないミニゲームか */
export function needsHowTo(kind: MinigameKind): boolean {
  return !seen().has(kind);
}

export function markHowToSeen(kind: MinigameKind) {
  const s = seen();
  s.add(kind);
  localStorage.setItem(SEEN_KEY, JSON.stringify([...s]));
}

/** 遊び方カード。「始める」を押すと onStart を呼んで消える */
export function howToCard(kind: MinigameKind, onStart: () => void, startLabel = "わかった、始める"): HTMLElement {
  const h = HOWTO[kind];
  const img = imageUrl(`howto-${kind}`);
  const card = el(`<div class="howto">
    <div class="howto-head"><span class="howto-en">HOW TO PLAY</span><h3>${esc(MINIGAME_LABEL[kind])}</h3></div>
    <div class="howto-body">
      ${img ? `<img class="howto-img" src="${img}" alt="${esc(MINIGAME_LABEL[kind])}の画面"/>` : ""}
      <div class="howto-text">
        <p class="howto-goal">${esc(h.goal)}</p>
        <ol>${h.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <p class="howto-tip"><b>コツ</b> ${esc(h.tip)}</p>
        <p class="howto-penalty">${esc(PENALTY_TEXT)}</p>
      </div>
    </div>
    <div class="howto-actions"><button class="primary howto-start">${esc(startLabel)}</button></div>
  </div>`);
  card.querySelector(".howto-start")!.addEventListener("click", () => {
    markHowToSeen(kind);
    card.remove();
    onStart();
  });
  return card;
}
