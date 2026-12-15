# 絵と音の素材: 生成プロンプト集と素材一覧

ゲームの絵は、何も置かなくてもコード(SVG)で描かれます。
画像生成(Codex など)で作った絵に差し替えたいときは、このファイルのプロンプトで生成します。
生成したファイルは `client/public/assets/` に置き、`client/public/assets/manifest.json` に登録します。
登録したものだけが差し替わり、登録していないものはコードの絵のままです。

```json
{
  "images": {
    "title": "img/title.webp",
    "bg-ballroom": "img/bg-ballroom.webp"
  },
  "sfx": {
    "correct": "sfx/correct.ogg"
  }
}
```

## 画風のきまり(全プロンプト共通)

すべてのプロンプトの先頭に、下の「共通スタイル」をそのまま付けてください。画風をそろえるためです。

> **共通スタイル**: Elegant shadow-puppet silhouette illustration, 1920s masquerade ball in a European mansion at night. Figures and furniture are pure near-black silhouettes (#08060c) with no inner detail. Background in deep velvet purple and wine red (#1f1229, #3a0e1c), with thin gold art-deco ornament lines (#d9b45a) and cool moonlight (#7d8fc8) through windows. Only small accents have color: masks, candle flames, jewels. Flat shapes, soft gradients, subtle paper texture, no text, no letters, no watermark.

- 色: 影は #08060c、壁は紫 #1f1229、ワイン色 #3a0e1c、金 #d9b45a、月明かり #7d8fc8。
- 人物や家具に細かい描き込みを入れない(輪郭だけで何か分かる形にする)。
- 文字は入れない(画面の文字はゲームが描きます)。
- 背景は暗めに。上にパネルや文字が重なるため、画面中央を明るくしすぎない。

## 現在の素材(2026-12-14)

タイトル画・背景10枚・盗品4つは ChatGPT の画像生成で作り、`client/public/assets/img/*.webp` に置いています(背景 1536×1024、タイトル 1260×840、盗品 256×256 の透過)。
作り直すときは同じ名前で上書きすれば反映されます。

## 素材一覧

| キー | ファイル(例) | サイズ | 使う場所 | 備考 |
|---|---|---|---|---|
| `title` | img/title.webp | 1260×780 | タイトル画面の絵 | 背景は透過 PNG/WebP 推奨 |
| `bg-hall` | img/bg-hall.webp | 1920×1080 | タイトル・控えの間 | |
| `bg-ballroom` | img/bg-ballroom.webp | 1920×1080 | 開幕・「証言の食い違い」・結末 | |
| `bg-study` | img/bg-study.webp | 1920×1080 | 「指紋照合」 | |
| `bg-library` | img/bg-library.webp | 1920×1080 | 「暗号解読」 | |
| `bg-monitor` | img/bg-monitor.webp | 1920×1080 | 「防犯カメラの記憶」 | |
| `camera-map` | img/camera-map.webp | 1536×1024 | 「防犯カメラの記憶」の見取り図 | ChatGPT 製。大広間を真上から見た図で、左上=柱時計・上中央=大階段・右上=暖炉・左下=窓・下中央=グランドピアノ・右下=扉。人物と文字なし。目印の札の位置は `client/src/camera.ts` の ART_POS |
| `bg-vault` | img/bg-vault.webp | 1920×1080 | 「金庫破り」 | |
| `bg-garden` | img/bg-garden.webp | 1920×1080 | 「足跡をたどれ」 | |
| `bg-staircase` | img/bg-staircase.webp | 1920×1080 | 告発 | |
| `case-1`〜`case-10` | img/case-1.webp〜img/case-10.webp | 1500×500 | 事件ファイルの選択画面 | 番号は `shared/src/cases.ts` の id |
| `treasure-0` | img/treasure-0.webp | 256×256 | 青い涙のサファイア | 透過 |
| `treasure-1` | img/treasure-1.webp | 256×256 | 月影の懐中時計 | 透過 |
| `treasure-2` | img/treasure-2.webp | 256×256 | 女王の肖像画 | 透過 |
| `treasure-3` | img/treasure-3.webp | 256×256 | 黄金の仮面 | 透過 |

背景はゲーム内で 50% の濃さに落とし、周りを暗くして表示します。

### 招待客の立ち絵はコードのまま

招待客12人(毎回8人が登場)の立ち絵は `client/src/guests.ts` で描いています。
仮面の色・背の高さ・手袋・香水が試合ごとに変わり、推理の手がかりになります。
固定の画像にすると特徴が合わなくなるため、差し替えの対象にしていません。
姿を描き直すときは `guests.ts` の人物ごとの定義を直してください。

### 謎解きの絵(品・宝石・肖像画)もコードのまま

「展示室の間違い探し」「消えた品」「宝石の鑑定」「破れた肖像画」の絵は `client/src/items.ts` で描いています。
色・向き・飾り・面の数などの小さな違いそのものが問題の答えなので、固定の画像には差し替えられません。
品の形を描き直すときは `items.ts` を直し、左右対称の品を増やしたら `server/src/game/minigames3.ts` の `SYMMETRIC_KINDS` にも足してください(向きを変えても見分けられないため)。

背景は次の部屋を使います: 間違い探し=玄関ホール、消えた品=書斎、宝石の鑑定=金庫室、破れた肖像画=図書室。

## プロンプト

### title(タイトル画)
共通スタイル + A golden venetian half-mask floating under a crystal chandelier, a single red feather and ribbon flowing from the mask, the faint silhouette of a phantom thief in a top hat and cape standing behind it. Centered composition, transparent background, glow around the chandelier.

### bg-hall(玄関ホール)
共通スタイル + Grand entrance hall of a mansion, double staircases curving up on both sides, a tall arched window in the center with moonlight, two framed portraits, a chandelier, red carpet. Wide shot, symmetrical, no people.

### bg-ballroom(大広間)
共通スタイル + Ballroom with a row of tall arched windows and marble pillars, three chandeliers, silhouettes of masked couples dancing in the distance. Wide shot, the center kept dark and empty.

### bg-study(書斎)
共通スタイル + Private study, a large writing desk with a desk lamp casting warm light, bookshelves on both sides, an arched window behind the desk, a magnifying glass and papers on the desk. No people.

### bg-library(図書室)
共通スタイル + Two-story library with towering bookshelves, a rolling ladder, a round rose window with moonlight in the center, a reading table with a candle. No people.

### bg-monitor(警備室)
共通スタイル + Security room hidden in the mansion, a wall of twelve small greenish CCTV monitors, a control desk with blinking red and green lamps, an empty chair seen from behind. Retro 1920s-meets-modern mood.

### bg-vault(金庫室)
共通スタイル + Underground vault room, a huge round steel vault door with a spoked handle in the center, gold rivets around it, iron bars on both sides, a single hanging lamp.

### bg-garden(月夜の庭園)
共通スタイル + Mansion garden at night, full moon, starry sky, trimmed hedges, cypress trees, a stone fountain, a gravel path leading away. Footprints faintly visible on the path.

### bg-staircase(大階段)
共通スタイル + Grand staircase with red carpet rising to an arched window, two large framed portraits on the walls, heavy wine-red curtains on both edges, dramatic mood for an accusation.

### bg-dining(食堂)
共通スタイル + Formal dining room, a long banquet table with white tablecloth seen from the side, a row of high-backed chairs, candelabras and silver dishes on the table, a chandelier above, tall windows with moonlight. No people.

### bg-clocktower(時計塔)
共通スタイル + Inside a mansion clock tower, a huge round clock face seen from behind with moonlight shining through it, large brass gears and a hanging pendulum, wooden beams and a narrow spiral stair. No people, no numbers.

### 事件ファイルの挿絵

共通スタイルで横長の絵を作り、事件ごとに WebP で保存します。画面の大きさによって上下か左右が少し切れるので、主役は中央寄りに置きます。左下にはゲーム側で事件番号と題名を重ねるため、暗めにして文字を描き込みません。

| 事件 | 絵の主役 |
|---|---|
| 1 はじめての舞踏会 | 踊る人々とシャンデリアの光に迎えられ、扉を開ける見習い探偵 |
| 2 雨の夜の晩餐会 | 稲妻が照らす空席と、晩餐の卓に倒れたグラス |
| 3 時計塔の鐘 | 金色に光る文字盤の前で揺れる大鐘と歯車 |
| 4 消えた招待状 | 同じ封蝋の招待状が二通、片方に伸びる黒い手袋 |
| 5 怪盗最後の夜 | 赤い幕と薔薇の花びらの中で一礼する怪盗 |
| 6 絵画の間の沈黙 | 月光が差す画廊でこちらを見つめる仮面の婦人の肖像画 |
| 7 三人の名探偵 | 書斎の机で招待状を見比べる警部補、記者、画商 |
| 8 零時の鐘まで | 零時寸前の懐中時計と、霧の中の橋を逃げる怪盗 |
| 9 名探偵たちの夜会 | ガラス張りの温室で証拠品を囲む名探偵たち |
| 10 千の仮面の怪盗 | 色とりどりの仮面が渦巻く中、次の仮面を掲げる怪盗 |

### treasure-0 〜 3(盗まれそうな品)
共通スタイル + Single object icon, centered, transparent background, gold rim light:
- treasure-0: a teardrop-shaped blue sapphire pendant on a thin gold chain.
- treasure-1: an antique gold pocket watch with a crescent moon engraved on the lid.
- treasure-2: a small framed portrait of a queen in silhouette with a gold crown.
- treasure-3: a golden venetian mask with a red feather.

## 効果音

効果音も、何も置かなければコードで合成した音が鳴ります。
差し替えるときは `manifest.json` の `sfx` に登録します(ogg / mp3 / wav)。

| キー | 鳴る場面 | 長さの目安 |
|---|---|---|
| `click` | ボタンを押したとき | 0.1秒 |
| `hover` | (予備) | 0.1秒 |
| `correct` | 正解 | 0.6秒 |
| `wrong` | 不正解 | 0.5秒 |
| `tick` | 残り5秒の秒針 | 0.1秒 |
| `phase` | 幕間の見出し | 1秒 |
| `count` | 3・2・1 | 0.2秒 |
| `go` | 捜査開始 | 0.6秒 |
| `clue` | 手がかりを受け取る | 0.8秒 |
| `reveal` | 犯人の仮面がはがれる | 1.5秒 |

## 追加の素材(2026-12-14)

ChatGPT で描き、`scripts/new-art.py` で切り分けています。

| キー | ファイル | 使う場所 | 作り方 |
|---|---|---|---|
| `avatar-0`〜`avatar-7` | img/avatar-*.webp(256×256) | 探偵の顔(タイトルで選ぶ・上の帯・控えの間・結果・結末) | 4列×2行の1枚絵を切り分け |
| `obj-0`〜`obj-15` | img/obj-*.webp(256×256、透過) | 影絵合わせの選択肢 | 4列×4行の1枚絵を切り分け |
| `shadow-<キー>` | img/shadow-*.webp | 影絵合わせの影 | 品の形を黒く塗りつぶしたもの。名前は品の番号と別(`SHADOW_KEYS`) |
| `perfume-bottle` | img/perfume-bottle.webp(384×384、透過) | 香水の調合 | 白い瓶を描かせ、ゲーム側で色をつける |

### avatar(探偵の顔)
Character sheet of 8 detective player avatars, exact grid of 4 columns and 2 rows, elegant shadow-puppet silhouette, 1920s masquerade ball. Each detective is a head-and-shoulders bust, pure near-black silhouette with a small colored domino eye mask, on a round glowing backdrop of its own color (crimson, teal, gold, pink, orange, violet, ice blue, green). Background deep velvet purple (#1f1229). No text.

### obj(影絵合わせの品)
Transparent background sprite sheet of 16 antique objects, exact 4×4 grid (teapot, candelabra, violin, pocket watch, grand piano, crown, globe, umbrella, rocking horse, bird cage, top hat with cane, sailing ship model, gramophone, chess knight, hourglass, ornate key). Each with a distinctive outline. Rich painted illustration, gold, burgundy and teal. No text.

### perfume-bottle(香水の瓶)
A single ornate crystal perfume bottle, front view, transparent background. Glass and liquid in pure white and light grey only, with crisp dark grey outlines (the game tints it).

## 実行ファイルのアイコン(2026-12-14)

ChatGPT で描いた1枚(`docs/images/app-icon-source.png`)から、`python scripts/app-icon.py` で
`client/src-tauri/icons/` の一式(icon.ico・icon.icns・各サイズの PNG)と `client/public/favicon.png` を書き出します。
16〜32px は仮面のまわりを大きく切り出した絵に差し替え、タスクバーやエクスプローラーの小さい表示でも金の仮面が見えるようにしています。
作り直すときは元画像を差し替えてスクリプトを実行し直します。

### app-icon(1回目のあと、下の指示で簡単にした)
Create an image: a Windows app icon for a party game called "Phantom Thief & Detective Masquerade". Square 1024x1024. Style: elegant shadow-puppet silhouette, 1920s masquerade ball at night. Center: one bold, simple shape that reads clearly even at 16x16 pixels — an ornate gold Venetian eye mask (#d9b45a) worn by a near-black silhouette of a phantom thief in a top hat (#08060c), with a single small red accent (a rose or jewel). Background: deep velvet purple to wine red gradient (#1f1229 to #3a0e1c) with a soft moonlight rim glow (#7d8fc8) behind the silhouette. Thick, high-contrast shapes, large mask occupying about 60% of the icon, very few details, no thin lines, no text, no letters, no watermark, flat vector-like look.

続けて: Make it much simpler for a tiny app icon: remove all background people, buildings and windows. Keep only the phantom thief silhouette (top hat, head, shoulders) with the big gold mask and the red rose, on a plain smooth purple-to-wine gradient with a large pale moon disc behind the head. Make the mask even bigger and bolder with fewer ornaments. Fill the full square edge to edge.

## 質問カード(2026-12-15)

ChatGPT で2枚並べて描いた1枚(`docs/images/qcards-source.png`)を、左右に切り分けて 420px 幅の webp にしました
(`qcard-decisive.webp` = 1位の特徴の質問、`qcard-witness.webp` = 2位以下のアリバイの質問)。文字は画面側で中央の羊皮紙に重ねます。

### qcards
Create an image: two ornate playing-card style "question cards" for a Victorian masquerade-ball detective game, placed side by side on a plain flat dark background with a clear gap between them. Each card is portrait 2:3, front-facing, flat (no perspective, no shadow), filling most of the height. Left card: deep crimson and gold filigree border, a small gold Venetian mask emblem at the top, a large empty cream parchment panel in the center (leave it completely blank, no text, no letters, no question mark). Right card: midnight navy and silver filigree border, a small silver magnifying glass and pocket-watch emblem at the top, the same large empty cream parchment panel in the center (completely blank). Elegant, high contrast, painterly but clean. No text anywhere.
