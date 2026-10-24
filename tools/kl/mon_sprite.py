# Kachol-Lavan: a new Pokémon's battle sprites from a reference picture (the user's art: the creature on a white
# background, the front view on the left and a small back view on the right, drawn as pixel art).
#   - the background is the white that touches the picture's border (white inside the creature stays: it has an outline);
#   - the two views are the two biggest separate shapes, left = front, right = back;
#   - the art's own pixel size is found and each art pixel is read at its centre, so the sprite stays crisp;
#   - each view is fitted in 64x64 (front: `size` pixels high at most, standing on the bottom like FireRed's sprites;
#     back: as big as fits, its lower part cut by the bottom like FireRed's back sprites) and both share one
#     palette of 15 colours + transparent.
#   python mon_sprite.py art.jpg out_prefix [size]     -> out_prefix.json (front/back 4bpp, palette), out_prefix.png
import json, sys
import numpy as np
from PIL import Image

def background(a):
    """True where the picture is the white background reachable from the border"""
    h, w, _ = a.shape
    white = (a.min(axis=2) > 232) & (a.max(axis=2) - a.min(axis=2) < 24)
    bg = np.zeros((h, w), bool)
    stack = [(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)]
    while stack:
        y, x = stack.pop()
        if bg[y, x] or not white[y, x]: continue
        bg[y, x] = True
        if y > 0: stack.append((y - 1, x))
        if y < h - 1: stack.append((y + 1, x))
        if x > 0: stack.append((y, x - 1))
        if x < w - 1: stack.append((y, x + 1))
    return bg

def shapes(fg):
    """bounding boxes of the separate shapes, biggest first: (count, x0, y0, x1, y1)"""
    h, w = fg.shape
    seen = np.zeros_like(fg); out = []; lab = np.zeros(fg.shape, np.int32); k = 0
    step = 1 if h * w < 100000 else 3
    for y0 in range(0, h, step):
        for x0 in range(0, w, step):
            if not fg[y0, x0] or seen[y0, x0]: continue
            k += 1; stack = [(y0, x0)]; n = 0; bx = [x0, y0, x0, y0]
            while stack:
                y, x = stack.pop()
                if y < 0 or x < 0 or y >= h or x >= w or seen[y, x] or not fg[y, x]: continue
                seen[y, x] = True; n += 1; lab[y, x] = k
                bx[0] = min(bx[0], x); bx[1] = min(bx[1], y); bx[2] = max(bx[2], x); bx[3] = max(bx[3], y)
                stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
            out.append((n, *bx, k))
    return sorted(out, reverse=True), lab

def pixel_size(a, box):
    """the size of one art pixel: the most common length of runs of the same colour (rows and columns)"""
    x0, y0, x1, y1 = box; c = a[y0:y1 + 1, x0:x1 + 1].astype(int)
    runs = {}
    for arr in (c, c.transpose(1, 0, 2)):
        diff = (np.abs(np.diff(arr, axis=1)).sum(axis=2) > 40)
        for row in diff[::3]:
            idx = np.flatnonzero(row)
            for L in np.diff(idx):
                if 4 <= L <= 40: runs[L] = runs.get(L, 0) + 1
    best = max(range(4, 41), key=lambda s: sum(runs.get(k, 0) for k in (s, 2 * s, 3 * s)) * (1 + 0.02 * s))
    return best

def grid(a, box, keep):
    """the art's pixel grid: (size, x phase, size, y phase). One size for both directions (art pixels are square;
    it may be fractional, e.g. 9.43 screen pixels): colour changes happen on the lines between art pixels, and the
    size whose lines line up with most changes, across and down together, wins."""
    x0, y0, x1, y1 = box; c = a[y0:y1 + 1, x0:x1 + 1].astype(int); k = keep[y0:y1 + 1, x0:x1 + 1]
    axes = []
    for axis in (1, 0):
        arr = c if axis == 1 else c.transpose(1, 0, 2); kk = k if axis == 1 else k.T
        d = (np.abs(np.diff(arr, axis=1)).sum(axis=2) > 60) & kk[:, 1:] & kk[:, :-1]
        cnt = d.sum(axis=0); pos = np.flatnonzero(cnt > 0)
        axes.append((pos + 1, cnt[pos].astype(float) + 0.5))
    def R(size, pos, w):
        ang = 2 * np.pi * (pos % size) / size; cs, sn = (w * np.cos(ang)).sum(), (w * np.sin(ang)).sum()
        return np.hypot(cs, sn) / w.sum(), (np.arctan2(sn, cs) % (2 * np.pi)) / (2 * np.pi) * size
    best = None
    for size in np.arange(1.0 if max(x1 - x0, y1 - y0) < 200 else 4.0, 16.0, 0.01):
        (rx, phx), (ry, phy) = R(size, *axes[0]), R(size, *axes[1])
        score = (rx + ry) * (1 + 0.004 * size)            # prefer the real size over its half
        if best is None or score > best[0]: best = (score, size, phx, phy)
    _, size, phx, phy = best
    return size, (x0 + phx) % size, size, (y0 + phy) % size

def read_art(a, bg, box, g, keep=None):
    """the art at its own resolution: one RGBA pixel per art pixel, the median of the middle of each cell"""
    sx, ox, sy, oy = g; x0, y0, x1, y1 = box
    i0 = int((x0 - ox) // sx) - 1; i1 = int((x1 - ox) // sx) + 1; j0 = int((y0 - oy) // sy) - 1; j1 = int((y1 - oy) // sy) + 1
    W, H = i1 - i0 + 1, j1 - j0 + 1; out = np.zeros((H, W, 4), np.uint8)
    for j in range(H):
        for i in range(W):
            cx = ox + (i0 + i + 0.5) * sx; cy = oy + (j0 + j + 0.5) * sy
            xs = slice(max(0, int(cx - sx * 0.25)), min(a.shape[1], int(cx + sx * 0.25) + 1)); ys = slice(max(0, int(cy - sy * 0.25)), min(a.shape[0], int(cy + sy * 0.25) + 1))
            m = ~bg[ys, xs] & (keep[ys, xs] if keep is not None else True)
            if m.size and m.mean() > 0.5: out[j, i, :3] = np.median(a[ys, xs][m], axis=0); out[j, i, 3] = 255
    im = Image.fromarray(out, 'RGBA'); return im.crop(im.getbbox())

def sm_w(ix, maxw, maxh):
    H, W = ix.shape; s = min(maxw / W, maxh / H, 1.0)
    return W if s >= 1.0 else max(1, round(W * s))

def shrink(ix, maxw, maxh, outline):
    """indexed art made smaller by majority vote (no blending, so it stays sharp); the outline wins a pixel when
    it covers a third of it, so thin dark lines are not lost"""
    H, W = ix.shape; s = min(maxw / W, maxh / H, 1.0)
    if s >= 1.0: return ix
    nw, nh = max(1, round(W * s)), max(1, round(H * s)); out = np.zeros((nh, nw), np.uint8)
    fx, fy = W / nw, H / nh
    for j in range(nh):
        for i in range(nw):
            xa, xb, ya, yb = i * fx, (i + 1) * fx, j * fy, (j + 1) * fy
            wts = {}
            for y in range(int(ya), min(H, int(np.ceil(yb)))):
                wy = min(yb, y + 1) - max(ya, y)
                for x in range(int(xa), min(W, int(np.ceil(xb)))):
                    wx = min(xb, x + 1) - max(xa, x); wts[ix[y, x]] = wts.get(ix[y, x], 0) + wx * wy
            tot = sum(wts.values())
            if wts.get(0, 0) > 0.5 * tot: continue
            if wts.get(outline, 0) >= 0.34 * tot: out[j, i] = outline; continue
            out[j, i] = max((k for k in wts if k), key=lambda k: wts[k])
    return out

def eyes(ix, pal):
    """the eyes in the art's own pixels: small dark spots inside the body. Spots with a light glint are eyes; without
    any glint, the best pair of alike spots side by side. [(cy, cx, h, w, glint)]"""
    H, W = ix.shape; seen = np.zeros_like(ix, bool); cand = []
    lum = [0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] for c in pal]
    dark = {k for k in range(1, len(pal)) if lum[k] < 70}
    for y in range(H):
        for x in range(W):
            if seen[y, x] or ix[y, x] not in dark: continue
            st = [(y, x)]; cells = []; edge = False
            while st:
                a, b = st.pop()
                if a < 0 or b < 0 or a >= H or b >= W or seen[a, b] or ix[a, b] not in dark: continue
                seen[a, b] = True; cells.append((a, b))
                for da, db in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    na, nb = a + da, b + db
                    if na < 0 or nb < 0 or na >= H or nb >= W or ix[na, nb] == 0: edge = True
                    st.append((na, nb))
            if edge or not (3 <= len(cells) <= 40): continue
            ys = [c[0] for c in cells]; xs = [c[1] for c in cells]
            h, w = max(ys) - min(ys) + 1, max(xs) - min(xs) + 1
            if max(h, w) > 2.5 * min(h, w) or len(cells) < 0.45 * h * w: continue
            box = [(a, b) for a in range(min(ys), max(ys) + 1) for b in range(min(xs), max(xs) + 1)]
            glint = any(lum[ix[a, b]] > 170 for a, b in box)
            cand.append(((min(ys) + max(ys)) / 2, (min(xs) + max(xs)) / 2, h, w, glint))
    g = [c for c in cand if c[4]]
    if g: return g[:3]
    best = None
    for i in range(len(cand)):
        for j in range(i + 1, len(cand)):
            p, q = cand[i], cand[j]
            if abs(p[0] - q[0]) > 2 or abs(p[1] - q[1]) < 3 or abs(p[1] - q[1]) > W * 0.5: continue
            d = abs(p[2] - q[2]) + abs(p[3] - q[3]) + abs(p[0] - q[0])
            if best is None or d < best[0]: best = (d, [p, q])
    return best[1] if best else []

def stamp(small, spots, scale, off, dark, light):
    """draw the eyes again on the small sprite: 2 or 3 pixels each way around the same centre, glint top-left"""
    sy, sx = scale; oy, ox = off
    for cy, cx, h, w, glint in spots:
        hh = int(min(3, max(2, round(h * sy)))); ww = int(min(3, max(2, round(w * sx))))
        a0 = int(round((cy + 0.5) * sy - hh / 2)) + oy; b0 = int(round((cx + 0.5) * sx - ww / 2)) + ox
        if not (0 <= a0 and a0 + hh <= 64 and 0 <= b0 and b0 + ww <= 64): continue
        small[a0:a0 + hh, b0:b0 + ww] = dark
        if glint: small[a0, b0] = light

def outline_ring(small, dark):
    """every body pixel next to transparency (or the frame's edge) becomes the outline colour"""
    o = small.copy(); H, W = small.shape
    for y in range(H):
        for x in range(W):
            if not small[y, x]: continue
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < H and 0 <= nx < W and small[ny, nx] == 0: o[y, x] = dark; break
    return o

def place(ix, front):
    """into a 64x64 frame: the front standing on the bottom (1 pixel above), centred; the back cut by the bottom"""
    f = np.zeros((64, 64), np.uint8); h, w = ix.shape
    x = (64 - w) // 2; y = 63 - h if front else 64 - min(h, 64)
    src = ix[max(0, -y):, :][:64 - max(0, y)]
    f[max(0, y):max(0, y) + src.shape[0], x:x + w] = src
    return f

def palette(frames, n=15):
    px = np.concatenate([np.asarray(f)[np.asarray(f)[:, :, 3] > 0][:, :3] for f in frames])
    # small areas of a different colour (a blue scarf on a sandy dog) would vanish in the median cut: count every
    # saturated pixel whose hue is far from the main hue several times
    import colorsys
    hls = np.array([colorsys.rgb_to_hls(*(c / 255.0)) for c in px[::4]])
    sat = hls[:, 2] > 0.25
    if sat.any():
        hist = np.histogram(hls[sat, 0], bins=12, range=(0, 1))[0]; main = (hist.argmax() + 0.5) / 12
        H = np.array([colorsys.rgb_to_hls(*(c / 255.0)) for c in px])
        d = np.minimum(np.abs(H[:, 0] - main), 1 - np.abs(H[:, 0] - main))
        odd = (H[:, 2] > 0.25) & (d > 0.12)
        if odd.any(): px = np.concatenate([px] + [px[odd]] * 6)
    strip = Image.fromarray((px & 0xF8).reshape(1, -1, 3).astype(np.uint8), 'RGB')
    q = strip.quantize(colors=n, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    p = q.getpalette()[:n * 3]
    cols = [tuple(p[i * 3:i * 3 + 3]) for i in range(n)]
    # keep the darkest colour of the art (the outline) exactly
    dark = tuple(int(v) & 0xF8 for v in px[px.sum(axis=1).argmin()])
    if dark not in cols: cols[min(range(n), key=lambda k: sum(cols[k]))] = dark
    return [(0, 0, 0)] + sorted(cols, key=lambda c: sum(c))

def index(img, pal):
    a = np.asarray(img).astype(int); P = np.array(pal[1:]); out = np.zeros(a.shape[:2], np.uint8)
    for y in range(a.shape[0]):
        for x in range(a.shape[1]):
            if a[y, x, 3]: out[y, x] = 1 + int(((P - a[y, x, :3]) ** 2).sum(axis=1).argmin())
    return out

def to4bpp(ix):
    b = bytearray()
    for ty in range(8):
        for tx in range(8):
            for y in range(8):
                for x in range(0, 8, 2): b.append(int(ix[ty * 8 + y, tx * 8 + x]) | (int(ix[ty * 8 + y, tx * 8 + x + 1]) << 4))
    return bytes(b)

def rgb555(c): return (c[0] >> 3) | ((c[1] >> 3) << 5) | ((c[2] >> 3) << 10)

def build(path, size=64, force=None):
    a = np.asarray(Image.open(path).convert('RGB'))
    bg = background(a); fg = ~bg
    allsh, lab = shapes(fg)
    big = [s for s in allsh if s[0] > a.shape[0] * a.shape[1] * 0.004]
    two = sorted(big[:2], key=lambda s: s[1])            # left = front, right = back
    # small loose bits (a glow, a spark) belong to the view whose box is nearest
    def mask(main):
        m = lab == main[5]
        for s in allsh:
            if s in two or s[0] < a.shape[0] * a.shape[1] * 0.00002: continue
            cx, cy = (s[1] + s[3]) / 2, (s[2] + s[4]) / 2
            near = min(two, key=lambda t: max(0, t[1] - cx, cx - t[3]) + max(0, t[2] - cy, cy - t[4]))
            if near is main and max(0, main[1] - cx, cx - main[3]) < 60: m |= lab == s[5]
        return m
    boxes = [t[1:5] for t in two]
    mf = mask(two[0]); g = grid(a, boxes[0], mf)
    if force: g = (force, g[1] % force, force, g[3] % force)        # the art's pixel size given by hand
    front = read_art(a, bg, boxes[0], g, mf)
    back = read_art(a, bg, boxes[1], g, mask(two[1])) if len(two) > 1 else front.transpose(Image.FLIP_LEFT_RIGHT)
    pal = palette([front, back])
    dark, light = 1, len(pal) - 1                        # the palette is sorted dark to light
    darks = {1, 2}                                       # the outline and the next darkest (pupils are often one of these)
    res = []
    for img, maxh, front_ in ((front, size, True), (back, None, False)):
        big = index(img, pal)
        if maxh is None: maxh = min(64, round(res[0][1] * 1.25))
        # a back view drawn much smaller than it should be (a tiny caterpillar seen from behind): pixels doubled
        while not front_ and big.shape[0] * 2 <= maxh and big.shape[1] * 2 <= 64: big = np.kron(big, np.ones((2, 2), np.uint8))
        sm = shrink(big, 64, maxh, dark)
        h0 = sm.shape[0]
        sm = place(sm, front_)
        # where the small picture sits in the frame and how much smaller it is
        oy = 63 - h0 if front_ else 64 - min(h0, 64); ox = (64 - (shrink_w := sm_w(big, 64, maxh))) // 2
        sc = (h0 / big.shape[0], shrink_w / big.shape[1])
        sm = outline_ring(sm, dark)
        if front_: stamp(sm, eyes(big, pal), sc, (oy, ox), dark, light)
        res.append((sm, h0))
    fi, bi = res[0][0], res[1][0]
    ps = round(g[0], 2)
    return {'ps': ps, 'pal': pal, 'front': fi, 'back': bi}

def preview(res, out):
    S = 4; pal = res['pal']
    sheet = Image.new('RGB', (64 * S * 2 + 30 + 160, 64 * S + 20), (200, 220, 200))
    for k, ix in enumerate((res['front'], res['back'])):
        im = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
        for y in range(64):
            for x in range(64):
                if ix[y, x]: im.putpixel((x, y), pal[ix[y, x]] + (255,))
        bgc = Image.new('RGBA', (64, 64), (248, 248, 232, 255)); bgc.alpha_composite(im)
        sheet.paste(bgc.resize((64 * S, 64 * S), Image.NEAREST), (10 + k * (64 * S + 10), 10))
        if k == 0: sheet.paste(bgc, (64 * S * 2 + 30, 10))   # true size
    sheet.save(out)

if __name__ == '__main__':
    path, prefix = sys.argv[1], sys.argv[2]
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 64
    res = build(path, size, float(sys.argv[4]) if len(sys.argv) > 4 else None)
    json.dump({'front': to4bpp(res['front']).hex(), 'back': to4bpp(res['back']).hex(), 'pal': [rgb555(c) for c in res['pal']], 'ps': res['ps']}, open(prefix + '.json', 'w'))
    preview(res, prefix + '.png')
    print(path, 'art pixel', res['ps'], 'colours', len(res['pal']))
