# Kachol-Lavan: Sara Netanyahu (gym leader of Beersheba) from the user's reference sheet
# (data/kachol_lavan/characters/sara_ref.png): the "Trainer Sprite" box -> battle picture 80, the overworld poses ->
# 9 frames of 16x32 with their own palette. Written into the editor ROM by sara_ow.js (the stage stays as it is:
# a stage change would move free space under the editor's patch).
#   python sara_art.py out.json preview.png
import json, os, struct, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ref_to_intro, ref_to_ow
from zelekha_sprite import rgb555

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, '..', '..', 'data', 'kachol_lavan', 'characters', 'sara_ref.png')
PIC_BOX = (420, 64, 680, 291)                       # inside the "Trainer Sprite (64x64)" frame
POSES = [(722, 60, 795, 165), (823, 60, 896, 165),  # front, back
         (722, 170, 795, 283), (823, 170, 896, 283),  # facing left, facing right
         (722, 288, 795, 393), (823, 288, 896, 393),  # front 2, back 2
         (722, 395, 795, 502), (823, 395, 896, 502)]  # facing left 2, facing right 2
ORDER = ['0', '1', '2', '4', 'm4', '5', 'm5', '6', '2']   # down, up, left, walk down x2, walk up x2, walk left x2


def tiles(grid, w, h):
    t = bytearray(w * h // 2)
    for y in range(h):
        for x in range(w):
            o = ((y // 8) * (w // 8) + x // 8) * 32 + (y % 8) * 4 + (x % 8) // 2
            t[o] |= grid[y][x] << 4 if x & 1 else grid[y][x]
    return bytes(t)


def quantize(frs, k=14, W=16, H=32):
    """like ref_to_ow.quantize, but each distinct colour weighs sqrt(its pixel count), so the small face (skin, eyes,
    nose) keeps its own colours next to the big areas of hair and suit"""
    import numpy as np
    op = np.array([c[:3] for f in frs for c in f.get_flattened_data() if c[3]], float)
    u, cnt = np.unique(op, axis=0, return_counts=True)
    w = np.sqrt(cnt)
    C = [u[np.argmax(w)]]
    for _ in range(k - 1):                                    # farthest point first, then k-means
        d = np.min(((u[:, None] - np.array(C)[None]) ** 2).sum(2), 1) * w
        C.append(u[np.argmax(d)])
    C = np.array(C)
    for _ in range(25):
        a = np.argmin(((u[:, None] - C[None]) ** 2).sum(2), 1)
        for j in range(k):
            m = a == j
            if m.any(): C[j] = (u[m] * w[m, None]).sum(0) / w[m].sum()
    cols = [tuple(int(round(v)) for v in c) for c in C]
    near = lambda c: 1 + min(range(k), key=lambda i: sum((a - b) ** 2 for a, b in zip(c, cols[i])))
    grids = []
    for f in frs:
        g = [[near(f.getpixel((x, y))[:3]) if f.getpixel((x, y))[3] else 0 for x in range(W)] for y in range(H)]
        out = [row[:] for row in g]
        for y in range(H):                                    # dark outline where the figure meets the background
            for x in range(W):
                if g[y][x] == 0 and any(0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] not in (0, 15)
                                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    out[y][x] = 15
        grids.append(out)
    return grids, [(112, 192, 160)] + cols + [(24, 24, 32)]


def small_pic(img):
    """the reference is pixel art already: shrink it plainly (no extra colour or contrast, which turned the skin yellow)"""
    img = img.crop(img.getbbox())
    sc = min(62 / img.width, 63 / img.height)
    w, h = round(img.width * sc), round(img.height * sc)
    sm = img.resize((w, h), Image.NEAREST)          # the middle of each of its pixels, so colours stay clean
    a = sm.split()[3].point(lambda v: 255 if v >= 128 else 0); sm.putalpha(a)
    out = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); out.paste(sm, ((64 - w) // 2, 64 - h), sm)
    return out


def pal16(cols):
    cols = list(cols) + [(0, 0, 0)] * (16 - len(cols))
    return [rgb555(*c) for c in cols[:16]]


if __name__ == '__main__':
    ref_to_intro.ISLANDS = False
    img = ref_to_intro.remove_background(Image.open(SHEET).convert('RGB').crop(PIC_BOX))
    (grid,), cols = quantize([small_pic(img)], 14, 64, 64)
    pic_pal = pal16(cols)
    ref_to_ow.BOXES = POSES
    grids, ow_pal = quantize(ref_to_ow.frames(SHEET, ORDER))
    json.dump({'pic': tiles(grid, 64, 64).hex(), 'picPal': pic_pal,
               'frames': [tiles(g, 16, 32).hex() for g in grids], 'owPal': pal16(ow_pal)}, open(sys.argv[1], 'w'))
    prev = Image.new('RGB', (64 + 8 + 17 * 9, 64), (120, 180, 120))
    c = lambda v: ((v & 31) << 3, ((v >> 5) & 31) << 3, ((v >> 10) & 31) << 3)
    for y in range(64):
        for x in range(64):
            if grid[y][x]: prev.putpixel((x, y), c(pic_pal[grid[y][x]]))
    for k, g in enumerate(grids):
        for y in range(32):
            for x in range(16):
                if g[y][x]: prev.putpixel((72 + k * 17 + x, 16 + y), c(pal16(ow_pal)[g[y][x]]))
    prev.resize((prev.width * 4, prev.height * 4), Image.NEAREST).save(sys.argv[2])
    print('ok')
