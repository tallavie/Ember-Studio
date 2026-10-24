# Kachol-Lavan: everything graphic for the new Pokémon in one file for the editor (new_mons.js):
# front / back pictures (from art/mons/<name>.json, made by mon_sprite.py), normal + shiny palettes, the 32x32 menu
# icon (2 frames, in the best of the game's 3 icon palettes) and the picture coordinates the game needs.
#   python make_mons.py game.gba out.json
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mon_preview import shiny_fn, c555
from mon_sprite import rgb555

HERE = os.path.dirname(os.path.abspath(__file__))
ICON_PALS = 0x3D37B0                                    # FireRed (US) v1.1: 3 x 16 colours
# name, shiny rule
FAMILIES = {'bag': 'hue:0.42', 'dog': 'gray:0.02-0.17', 'coin': 'hue:0.1', 'gecko': 'hue:0.5',
            'hoopoe': 'hue:0.55', 'camel': 'hue:0.6', 'crab': 'hue:0.35', 'fennec': 'hue:0.55',
            'lionfish': 'hue:0.5', 'starling': 'hue:0.55', 'date': 'hue:0.7', 'tilapia': 'hue:0.08', 'olive': 'hue:0.5',
            'boar': 'hue:0.55', 'cat': 'hue:0.5', 'cham': 'hue:0.5', 'lion': 'gray:0.05-0.2', 'scorp': 'hue:0.3', 'fly': 'hue:0.5',
            'tsedek': 'hue:0.55', 'sunrise': 'hue:0.55', 'ammon': 'hue:0.35', 'salt': 'hue:0.95', 'crane': 'hue:0.6'}

def unpack(hexs):
    b = bytes.fromhex(hexs); ix = np.zeros((64, 64), np.uint8); i = 0
    for ty in range(8):
        for tx in range(8):
            for y in range(8):
                for x in range(0, 8, 2):
                    v = b[i]; i += 1; ix[ty * 8 + y, tx * 8 + x] = v & 15; ix[ty * 8 + y, tx * 8 + x + 1] = v >> 4
    return ix

def coords(ix):
    """(size byte, y offset): tiles wide/high of what is drawn, and how far its lowest row is above the bottom"""
    ys, xs = np.nonzero(ix)
    w, h = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
    return (int((min(8, -(-w // 8)) << 4) | min(8, -(-h // 8))), int(63 - ys.max()))

def icon(front, pal, icon_pals):
    """the front made 32x32 (majority vote, outline kept), in the icon palette that fits best"""
    from mon_sprite import shrink, outline_ring
    ys, xs = np.nonzero(front); crop = front[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    sm = shrink(crop, 30, 29, 1)
    best = None
    for k, ip in enumerate(icon_pals):
        P = np.array(ip[1:]); m = [0] + [1 + int(((P - np.array(pal[c])) ** 2).sum(axis=1).argmin()) for c in range(1, len(pal))]
        err = sum(((np.array(ip[m[c]]) - np.array(pal[c])) ** 2).sum() * (sm == c).sum() for c in range(1, len(pal)))
        if best is None or err < best[0]: best = (err, k, m)
    _, k, m = best
    lum = [0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] for c in icon_pals[k]]
    dark = 1 + int(np.argmin(lum[1:]))
    sm = np.vectorize(lambda c: m[c])(sm).astype(np.uint8)
    frame = np.zeros((32, 32), np.uint8); h, w = sm.shape
    frame[31 - h:31, (32 - w) // 2:(32 - w) // 2 + w] = sm
    frame = outline_ring(frame, dark)
    f2 = np.zeros_like(frame); f2[:-1] = frame[1:]          # second frame: one pixel higher (the menu's hop)
    b = bytearray()
    for f in (frame, f2):
        for ty in range(4):
            for tx in range(4):
                for y in range(8):
                    for x in range(0, 8, 2): b.append(int(f[ty * 8 + y, tx * 8 + x]) | (int(f[ty * 8 + y, tx * 8 + x + 1]) << 4))
    return k, bytes(b)

if __name__ == '__main__':
    rom = open(sys.argv[1], 'rb').read()
    icon_pals = [[c555(int.from_bytes(rom[ICON_PALS + k * 32 + i * 2:ICON_PALS + k * 32 + i * 2 + 2], 'little')) for i in range(16)] for k in range(3)]
    out = {}
    for fam, rule in FAMILIES.items():
        sh = shiny_fn(rule)
        for st in (1, 2, 3):
            path = os.path.join(HERE, 'art', 'mons', '%s%d.json' % (fam, st))
            if not os.path.isfile(path): continue
            j = json.load(open(path))
            pal = [c555(v) for v in j['pal']]; front, back = unpack(j['front']), unpack(j['back'])
            k, ic = icon(front, pal, icon_pals)
            out['%s%d' % (fam, st)] = {'front': front.flatten().tolist(), 'back': back.flatten().tolist(), 'pal': pal,
                                      'shiny': [pal[0]] + [sh(p) for p in pal[1:]], 'icon': ic.hex(), 'iconPal': k,
                                      'frontCoords': coords(front), 'backCoords': coords(back)}
    json.dump(out, open(sys.argv[2], 'w'))
    print('ok', len(out))
