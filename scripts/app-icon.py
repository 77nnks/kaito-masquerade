"""実行ファイルのアイコン一式を、ChatGPT で作った元画像から作る。

使い方: python scripts/app-icon.py [元画像]  (省略時は docs/images/app-icon-source.png)
出力先: client/src-tauri/icons/ と client/public/favicon.png

16〜32px は仮面のまわりを大きく切り出した絵を使い、小さくても仮面が見えるようにする。
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "docs/images/app-icon-source.png"
ICONS = ROOT / "client/src-tauri/icons"


def rounded(im: Image.Image, r: float) -> Image.Image:
    s = im.size[0]
    mask = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s * 4 - 1, s * 4 - 1], radius=int(s * 4 * r), fill=255)
    im = im.copy()
    im.putalpha(mask.resize((s, s), Image.LANCZOS))
    return im


def fit(im: Image.Image, s: int) -> Image.Image:
    return im.resize((s, s), Image.LANCZOS)


src = Image.open(SRC).convert("RGBA")
w = src.size[0]
full = rounded(fit(src, 1024), 0.2)
# 小さいサイズ用: 仮面を中心に 80% を切り出す
tight = rounded(fit(src.crop((int(w * 0.10), int(w * 0.12), int(w * 0.90), int(w * 0.92))), 1024), 0.18)

fit(tight, 32).save(ICONS / "32x32.png")
fit(full, 128).save(ICONS / "128x128.png")
fit(full, 256).save(ICONS / "128x128@2x.png")
fit(full, 512).save(ICONS / "icon.png")
frames = [fit(tight, 16), fit(tight, 24), fit(tight, 32), fit(full, 48), fit(full, 64), fit(full, 256)]
frames[-1].save(ICONS / "icon.ico", format="ICO", sizes=[f.size for f in frames], append_images=frames[:-1])
fit(full, 1024).save(ICONS / "icon.icns", format="ICNS")
fit(tight, 64).save(ROOT / "client/public/favicon.png")
print("アイコンを書き出しました:", ICONS)
