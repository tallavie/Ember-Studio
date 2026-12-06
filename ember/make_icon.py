# Draws the Ember Studio icon: a cut fire gem with a flame inside, 32x32 pixel art (our own drawing; while a game is
# open the editor shows that game's Fire Stone instead, read from the ROM) -> ember/icon.ico, ember/icon.png and
# site/img/icon.png
from PIL import Image, ImageDraw
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, DARK, MID, LIGHT, TOP, FL1, FL2, SHINE = (96, 24, 16), (184, 52, 24), (226, 92, 30), (246, 140, 44), (255, 190, 80), (255, 220, 110), (255, 250, 220), (255, 255, 255)
FLAME = ['....a.....',
         '...aba....',
         '...aba.a..',
         '..abbaaba.',
         '.abcbbbba.',
         '.abccbbba.',
         'abccccbbba',
         'abcccccbba',
         'abbccccbba',
         '.abbccbba.',
         '..aabbaa..']


def gem():
    im = Image.new('RGBA', (32, 32)); d = ImageDraw.Draw(im)
    d.polygon([(16, 1), (28, 8), (28, 23), (16, 30), (3, 23), (3, 8)], fill=OUT)
    d.polygon([(16, 3), (26, 9), (26, 22), (16, 28), (5, 22), (5, 9)], fill=MID)
    d.polygon([(16, 3), (26, 9), (16, 9), (5, 9)], fill=TOP)                         # top facet
    d.polygon([(5, 9), (10, 9), (10, 22), (5, 22)], fill=LIGHT)                       # left face, lit
    d.polygon([(22, 9), (26, 9), (26, 22), (22, 22)], fill=DARK)                      # right face, in shade
    d.polygon([(5, 22), (26, 22), (16, 28)], fill=DARK)                               # bottom facet
    col = {'a': DARK, 'b': FL1, 'c': FL2}
    for y, r in enumerate(FLAME):
        for x, ch in enumerate(r):
            if ch in col: im.putpixel((11 + x, 10 + y), col[ch] + (255,))
    for p in [(8, 11), (8, 12), (7, 13), (19, 5), (20, 5)]: im.putpixel(p, SHINE + (255,))   # glints
    return im


def size(im, n):                                      # whole multiples stay sharp, the others are scaled smoothly
    return im.resize((n, n), Image.NEAREST if n % 32 == 0 else Image.LANCZOS)


if __name__ == '__main__':
    g = gem(); big = size(g, 256)
    big.save(os.path.join(HERE, 'icon.png'))
    big.save(os.path.join(os.path.dirname(HERE), 'site', 'img', 'icon.png'))
    sizes = [16, 24, 32, 48, 64, 128]
    big.save(os.path.join(HERE, 'icon.ico'), sizes=[(n, n) for n in sizes + [256]], append_images=[size(g, n) for n in sizes])
    print('icon written')
