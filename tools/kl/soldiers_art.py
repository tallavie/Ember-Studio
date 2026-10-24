# Kachol-Lavan: the soldiers at the IDF checkpoints from the user's sheet (data/kachol_lavan/characters/soldiers_ref.png):
# a soldier on the left half, a woman soldier on the right; each has front, back, facing left, facing right.
# -> 9 frames of 16x32 each, one palette for both (they stand together at the checkpoints). Written by soldiers_ow.js.
#   python soldiers_art.py out.json preview.png
import json, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ref_to_intro, ref_to_ow
from sara_art import quantize, tiles, pal16

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, '..', '..', 'data', 'kachol_lavan', 'characters', 'soldiers_ref.png')
MALE = [(31, 9, 114, 150), (147, 9, 231, 150), (33, 160, 113, 314), (148, 160, 228, 314)]      # front, back, left, right
FEMALE = [(349, 9, 431, 150), (464, 9, 551, 150), (341, 160, 433, 314), (467, 160, 559, 314)]
ORDER = ['0', '1', '2', '0', 'm0', '1', 'm1', '2', '2']   # down, up, left, walk down x2, walk up x2, walk left x2


def frames(boxes):
    ref_to_ow.BOXES = boxes
    return ref_to_ow.frames(SHEET, ORDER)


if __name__ == '__main__':
    ref_to_intro.ISLANDS = False
    fm, ff = frames(MALE), frames(FEMALE)
    grids, pal = quantize(fm + ff)
    P = pal16(pal)
    json.dump({'male': [tiles(g, 16, 32).hex() for g in grids[:9]], 'female': [tiles(g, 16, 32).hex() for g in grids[9:]], 'pal': P},
              open(sys.argv[1], 'w'))
    c = lambda v: ((v & 31) << 3, ((v >> 5) & 31) << 3, ((v >> 10) & 31) << 3)
    prev = Image.new('RGB', (17 * 9, 70), (120, 180, 120))
    for k, g in enumerate(grids):
        for y in range(32):
            for x in range(16):
                if g[y][x]: prev.putpixel(((k % 9) * 17 + x, (k // 9) * 36 + y + 2), c(P[g[y][x]]))
    prev.resize((prev.width * 5, prev.height * 5), Image.NEAREST).save(sys.argv[2])
    print('ok')
