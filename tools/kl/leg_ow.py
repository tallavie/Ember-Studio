# Kachol-Lavan: the five new legendaries as 32x32 overworld characters, made from their battle pictures
# (art/mons/<name>1.json): the picture made smaller by majority vote (sharp, outline kept), in the same palette.
# Nine frames like any character: facing down / up / left and walking; "down" and "left" are the front picture
# (it already looks to the left), "up" is the back picture.
#   python leg_ow.py out.json preview.png
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mon_sprite import shrink, outline_ring
from make_mons import unpack
from mon_preview import c555

HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = ['tsedek', 'sunrise', 'ammon', 'salt', 'crane']

def small(ix, maxw=30, maxh=30):
    ys, xs = np.nonzero(ix); crop = ix[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    sm = shrink(crop, maxw, maxh, 1)
    f = np.zeros((32, 32), np.uint8); h, w = sm.shape
    f[31 - h:31, (32 - w) // 2:(32 - w) // 2 + w] = sm
    return outline_ring(f, 1)

def tiles(f):
    b = bytearray()
    for ty in range(4):
        for tx in range(4):
            for y in range(8):
                for x in range(0, 8, 2): b.append(int(f[ty * 8 + y, tx * 8 + x]) | (int(f[ty * 8 + y, tx * 8 + x + 1]) << 4))
    return bytes(b)

if __name__ == '__main__':
    out, prev = {}, Image.new('RGB', (len(NAMES) * 80, 40), (120, 180, 120))
    for k, n in enumerate(NAMES):
        j = json.load(open(os.path.join(HERE, 'art', 'mons', n + '1.json')))
        front, back = small(unpack(j['front'])), small(unpack(j['back']))
        down = up = None
        down, up = tiles(front), tiles(back)
        walk = [down, up, down, down, down, up, up, down, down]       # frames 0-8
        out[n] = {'frames': [f.hex() for f in walk], 'pal': j['pal']}
        pal = [c555(v) for v in j['pal']]
        for col, f in enumerate((front, back)):
            for y in range(32):
                for x in range(32):
                    if f[y, x]: prev.putpixel((k * 80 + col * 36 + x + 2, y + 4), pal[f[y, x]])
    json.dump(out, open(sys.argv[1], 'w'))
    prev.resize((prev.width * 3, prev.height * 3), Image.NEAREST).save(sys.argv[2])
    print('ok')
