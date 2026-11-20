"""Extract the supplied reference sheet without inventing character details."""
from pathlib import Path
from collections import deque
import json, shutil
from PIL import Image, ImageFilter, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets'
OUT.mkdir(exist_ok=True)
SOURCE = ROOT / 'reference.png'
if not SOURCE.exists():
    shutil.copy('/var/folders/2_/fl1kst5d77n39kt03pzl1m2w0000gn/T/codex-clipboard-0d209435-1dde-488b-9cf3-62e6a538b264.png', SOURCE)
sheet = Image.open(SOURCE).convert('RGB')
BOXES = {
    'girl-front': (22, 542, 79, 616), 'girl-back': (199, 541, 254, 616),
    'girl-side': (259, 541, 314, 616), 'girl-sleep': (319, 541, 378, 616),
    'boy-front': (21, 622, 79, 699), 'boy-back': (140, 932, 198, 1008),
    'boy-side': (204, 932, 255, 1008),
    'couple': (396, 642, 493, 738), 'couple-sit': (514, 646, 625, 739),
    'bed': (263, 48, 432, 182), 'nightstand': (435, 91, 496, 153),
    'wardrobe': (499, 42, 576, 153), 'shelf': (594, 40, 662, 115),
    'desk': (269, 191, 393, 286), 'tv': (418, 192, 521, 280),
    'window': (279, 287, 374, 369), 'fence': (388, 289, 505, 370),
    'flowers': (547, 304, 596, 371), 'vase': (597, 309, 634, 370),
    'bear': (682, 300, 745, 372), 'plant': (151, 381, 204, 460),
    'tree': (13, 360, 80, 443), 'rug': (477, 390, 598, 459),
    'lamp': (328, 397, 359, 451), 'record': (323, 455, 368, 504),
    'cabinet': (414, 449, 477, 507), 'small-plant': (165, 465, 197, 504),
}
metadata = {}
# 这些素材内部有被围住的纯白背景（例如栅栏的缝隙），需要整体抠白
KEY_WHITE = {'fence', 'tree'}
for name, box in BOXES.items():
    im = sheet.crop(box).convert('RGBA')
    w, h = im.size
    px = im.load()
    # Only remove near-white pixels connected to the crop perimeter.
    # Interior skin, eyes and dress highlights remain intact.
    seen = set()
    q = deque([(x, 0) for x in range(w)] + [(x, h-1) for x in range(w)] + [(0,y) for y in range(h)] + [(w-1,y) for y in range(h)])
    while q:
        x,y=q.popleft()
        if (x,y) in seen: continue
        seen.add((x,y))
        r,g,b,a=px[x,y]
        if min(r,g,b) < 225 or max(r,g,b)-min(r,g,b)>22: continue
        px[x,y]=(r,g,b,0)
        for xx,yy in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]:
            if 0<=xx<w and 0<=yy<h: q.append((xx,yy))
    # 栅栏这类素材内部还有被围住的白色背景，整体抠掉
    if name in KEY_WHITE:
        for y in range(h):
            for x in range(w):
                r,g,b,a = px[x,y]
                if min(r,g,b) > 222 and max(r,g,b)-min(r,g,b) < 26:
                    px[x,y] = (r,g,b,0)
    # 去掉原图缩放留下的白毛边（由外向内剥两圈）
    if name not in {'bed', 'window'}:
        passes = 2 if name in KEY_WHITE else 1
        for _ in range(passes):
            edge = []
            for y in range(1, h-1):
                for x in range(1, w-1):
                    r,g,b,a = px[x,y]
                    if a == 0 or min(r,g,b) < 185: continue
                    if px[x-1,y][3] == 0 or px[x+1,y][3] == 0 or px[x,y-1][3] == 0 or px[x,y+1][3] == 0:
                        edge.append((x, y))
            if not edge: break
            for x, y in edge:
                r,g,b,_ = px[x,y]
                px[x,y] = (r,g,b,0)
    # Discard detached annotation flecks, keeping the principal sprite.
    groups=[]
    visited=set()
    for sy in range(h):
        for sx in range(w):
            if (sx,sy) in visited or px[sx,sy][3]==0: continue
            component=[]; queue=deque([(sx,sy)]); visited.add((sx,sy))
            while queue:
                ax,ay=queue.popleft(); component.append((ax,ay))
                for bx,by in [(ax-1,ay),(ax+1,ay),(ax,ay-1),(ax,ay+1)]:
                    if 0<=bx<w and 0<=by<h and (bx,by) not in visited and px[bx,by][3]:
                        visited.add((bx,by)); queue.append((bx,by))
            groups.append(component)
    largest=max((len(g) for g in groups),default=0)
    for group in groups:
        if len(group)<max(12,largest*.018):
            for x,y in group: px[x,y]=(0,0,0,0)
    bounds=im.getbbox()
    if bounds: im=im.crop(bounds)
    # Sharpen original-size RGB first, then use integer nearest-neighbour scale.
    alpha=im.getchannel('A')
    im=im.filter(ImageFilter.UnsharpMask(radius=.65, percent=110, threshold=3))
    im.putalpha(alpha)
    metadata[name]={'width':im.width,'height':im.height}
    im.resize((im.width*4,im.height*4),Image.Resampling.NEAREST).save(OUT / (name+'.png'), optimize=True)
(OUT/'manifest.json').write_text(json.dumps(metadata,indent=2))
sheet.resize((sheet.width*3,sheet.height*3),Image.Resampling.NEAREST).save(OUT/'reference-3x.png',optimize=True)

preview=Image.new('RGB',(1400,920),'#f4f1e8')
d=ImageDraw.Draw(preview)
d.text((35,25),'REFERENCE EXTRACTION / 4x pixel-preserving upscale',fill='#52604c')
for i,name in enumerate(BOXES):
    x=30+(i%7)*196; y=65+(i//7)*170
    im=Image.open(OUT/(name+'.png'))
    im.thumbnail((175,130),Image.Resampling.NEAREST)
    preview.paste(im,(x+(175-im.width)//2,y+130-im.height),im)
    d.text((x+5,y+137),name,fill='#52604c')
preview.save(ROOT/'assets-preview.png')
print(f'Prepared {len(BOXES)} transparent assets in {OUT}')
