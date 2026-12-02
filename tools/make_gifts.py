"""生成三份像素风礼物图（包包 / 红包 / 项链）。

直接在 32x32 的逻辑像素上作画，再用最近邻放大 6 倍输出到 gifts/，
这样无论显示多大都是硬边像素，不会糊。

    python3 tools/make_gifts.py
"""
from pathlib import Path
from PIL import Image, ImageDraw
import math

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'gifts'
OUT.mkdir(exist_ok=True)
S = 32          # 逻辑像素
SCALE = 6       # 输出 192x192

# 调色板
INK = (86, 58, 50, 255)
PINK = (231, 164, 156, 255)
PINK_L = (248, 203, 193, 255)
PINK_D = (199, 127, 120, 255)
GOLD = (230, 181, 92, 255)
GOLD_L = (252, 231, 170, 255)
GOLD_D = (172, 126, 54, 255)
CREAM = (255, 245, 226, 255)

RED = (216, 73, 73, 255)
RED_L = (238, 121, 107, 255)
RED_D = (176, 54, 54, 255)
RED_INK = (120, 38, 38, 255)

GEM = (213, 91, 105, 255)
GEM_L = (246, 156, 156, 255)
GEM_D = (160, 54, 70, 255)


def canvas():
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    return im, im.load()


def rrect(d, box, radius, fill):
    d.rounded_rectangle(box, radius=radius, fill=fill)


def bag():
    im, p = canvas()
    d = ImageDraw.Draw(im)
    # 提手：圆环的上半圈，外深内粉
    cx, cy = 16, 14
    for y in range(0, 15):
        for x in range(0, S):
            dist = math.hypot((x + .5) - cx, (y + .5) - cy)
            if 8.6 <= dist <= 11.0:
                p[x, y] = INK
            if 9.4 <= dist <= 10.5:
                p[x, y] = PINK
    # 包身
    rrect(d, (5, 12, 26, 28), 4, INK)
    rrect(d, (6, 13, 25, 27), 3, PINK)
    # 翻盖
    rrect(d, (5, 12, 26, 18), 4, INK)
    rrect(d, (6, 13, 25, 17), 3, PINK_L)
    d.line((6, 18, 25, 18), fill=PINK_D)
    # 翻盖两侧的小缝线
    for x in (8, 9, 21, 22):
        p[x, 16] = CREAM
    # 金属锁扣
    for x in range(14, 18):
        p[x, 17] = GOLD
        p[x, 18] = GOLD
        p[x, 19] = GOLD_D
    p[14, 17] = GOLD_L
    p[15, 17] = GOLD_L
    p[15, 18] = GOLD_D
    # 身体高光 / 阴影 / 小脚
    for y in range(19, 27):
        p[7, y] = PINK_L
    for y in range(19, 27):
        p[24, y] = PINK_D
    d.line((8, 26, 23, 26), fill=PINK_D)
    p[8, 28] = INK
    p[23, 28] = INK
    return im


def envelope():
    im, p = canvas()
    d = ImageDraw.Draw(im)
    # 封套
    rrect(d, (7, 4, 24, 28), 3, RED_INK)
    rrect(d, (8, 5, 23, 27), 2, RED)
    # 左侧高光 + 右侧阴影
    for y in range(7, 26):
        p[8, y] = RED_L
    for y in range(8, 26):
        p[22, y] = RED_D
    # 顶部翻盖 + 金色压边
    d.rectangle((9, 5, 22, 7), fill=RED_L)
    d.line((9, 8, 22, 8), fill=GOLD)
    for x in (10, 13, 16, 19, 22):
        p[x, 9] = GOLD_D
    # 金色爱心纹样
    HEART = [
        '..GGG...GGG..',
        '.GGGGG.GGGGG.',
        'GGGGGGGGGGGGG',
        'GGGGGGGGGGGGG',
        '.GGGGGGGGGGG.',
        '..GGGGGGGGG..',
        '...GGGGGGG...',
        '....GGGGG....',
        '.....GGG.....',
        '......G......',
    ]
    ox, oy = 10, 11
    for ry, row in enumerate(HEART):
        for rx, ch in enumerate(row):
            if ch != '.':
                p[ox + rx, oy + ry] = GOLD if ry < 8 else GOLD_D
    # 爱心左上高光
    for (x, y) in [(12, 12), (13, 12), (12, 13), (13, 13), (14, 12)]:
        p[x, y] = GOLD_L
    # 底部小横线
    d.line((12, 26, 19, 26), fill=RED_D)
    return im


def necklace():
    im, p = canvas()
    d = ImageDraw.Draw(im)
    # 项链链条：1 像素细链 + 高光，更秀气
    cx, cy, rx, ry = 16, 8, 12, 14
    for i in range(360):
        t = math.pi * i / 360
        xi = int(round(cx + rx * math.cos(t)))
        yi = int(round(cy + ry * math.sin(t)))
        p[xi, yi] = GOLD
        if i % 13 == 0:
            p[xi, yi] = GOLD_L
        if i % 19 == 0 and yi > cy + 2:
            p[xi, yi + 1] = GOLD_D
    # 链子两端的小扣
    for (x, y) in [(4, 7), (5, 7), (4, 8), (5, 8), (27, 7), (28, 7), (27, 8), (28, 8)]:
        p[x, y] = GOLD_D if x in (5, 27) else GOLD
    # 爱心吊坠：手绘 13x10 像素，金色描边 + 宝石填充（保留顶部凹口）
    HEART = [
        '..GGG...GGG..',
        '.GRRRG.GRRRG.',
        'GRRRRRRRRRRRG',
        'GRRRRRRRRRRRG',
        '.GRRRRRRRRRG.',
        '..GRRRRRRRRG..',
        '...GRRRRRG...',
        '....GRRRG....',
        '.....GRG.....',
        '......G......',
    ]
    ox, oy = 10, 21
    for ry, row in enumerate(HEART):
        for rx, ch in enumerate(row):
            if ch == 'G':
                p[ox + rx, oy + ry] = GOLD_D if ry > 5 else GOLD
            elif ch == 'R':
                p[ox + rx, oy + ry] = GEM
    # 宝石高光
    for (x, y) in [(13, 23), (14, 23), (13, 24), (12, 24), (15, 24)]:
        p[x, y] = GEM_L
    # 吊坠扣
    for (x, y) in [(15, 19), (16, 19), (17, 19), (15, 20), (16, 20), (17, 20)]:
        p[x, y] = GOLD_D
    p[16, 20] = GOLD_L
    # 小星星
    for (x, y) in [(7, 10), (6, 11), (7, 11), (8, 11), (7, 12),
                   (24, 13), (23, 14), (24, 14), (25, 14), (24, 15)]:
        p[x, y] = GOLD_L
    return im


def save(name, im):
    big = im.resize((S * SCALE, S * SCALE), Image.NEAREST)
    big.save(OUT / name)
    return big


arts = [('gift-bag.png', bag()), ('gift-envelope.png', envelope()), ('gift-necklace.png', necklace())]
preview = Image.new('RGBA', (S * SCALE * 3 + 80, S * SCALE + 40), (251, 249, 240, 255))
for i, (name, im) in enumerate(arts):
    big = save(name, im)
    preview.alpha_composite(big, (20 + i * (S * SCALE + 20), 20))
preview.save('/tmp/gift-preview.png')
print('written:', ', '.join(n for n, _ in arts))
