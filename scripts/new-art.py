# ChatGPT で描いた絵(探偵の顔8種・影絵合わせの品16種・香水の瓶)を切り分けて webp にする。
# 使い方: python3 scripts/new-art.py <顔の画像> <品の画像> <香水の瓶の画像>
# 出力: client/public/assets/img/ に avatar-*.webp / obj-*.webp / shadow-<キー>.webp / perfume-bottle.webp。
# 影のキーは server/src/game/minigames4.ts の SHADOW_KEYS と同じものを使う(なければ新しく作って表示する)。
import re, secrets, sys
from PIL import Image

OUT = "client/public/assets/img/"
SRC = "server/src/game/minigames4.ts"


def square(im, size, pad=0.06):
    bbox = im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
    im = im.crop(bbox)
    side = int(max(im.size) * (1 + pad * 2))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


def avatars(path):
    im = Image.open(path).convert("RGB")
    cw, ch = im.width / 4, im.height / 2
    for i in range(8):
        x, y = (i % 4) * cw, (i // 4) * ch
        inset = 10
        cell = im.crop((int(x + inset), int(y + inset), int(x + cw - inset), int(y + ch - inset)))
        side = min(cell.size)
        cell = cell.crop(((cell.width - side) // 2, 0, (cell.width - side) // 2 + side, side))
        cell.resize((256, 256), Image.LANCZOS).save(f"{OUT}avatar-{i}.webp", quality=88)


def objects(path, keys):
    im = Image.open(path).convert("RGBA")
    cw = im.width / 4
    for i in range(16):
        x, y = (i % 4) * cw, (i // 4) * cw
        inset = 16  # 枠線を避ける
        cell = im.crop((int(x + inset), int(y + inset), int(x + cw - inset), int(y + cw - inset)))
        a = cell.getchannel("A").point(lambda v: 0 if v < 40 else v)
        cell.putalpha(a)
        obj = square(cell, 256)
        obj.save(f"{OUT}obj-{i}.webp", quality=90)
        # 影: 形だけを真っ黒にする
        alpha = obj.getchannel("A").point(lambda v: 255 if v > 110 else 0)
        sh = Image.new("RGBA", obj.size, (8, 6, 12, 255))
        sh.putalpha(alpha)
        sh.save(f"{OUT}shadow-{keys[i]}.webp", quality=90)


def bottle(path):
    im = Image.open(path).convert("RGBA")
    a = im.getchannel("A").point(lambda v: 0 if v < 40 else v)
    im.putalpha(a)
    square(im, 384, pad=0.02).save(f"{OUT}perfume-bottle.webp", quality=92)


src = open(SRC, encoding="utf8").read()
m = re.search(r"SHADOW_KEYS: string\[\] = \[([^\]]*)\]", src)
keys = re.findall(r'"([^"]+)"', m.group(1)) if m else []
if len(keys) != 16:
    keys = [secrets.token_hex(4) for _ in range(16)]
    print("新しい影のキー:", keys)
avatars(sys.argv[1])
objects(sys.argv[2], keys)
bottle(sys.argv[3])
