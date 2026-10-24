# Kachol-Lavan: the Seagallop harbors (one layout shared by the seven far regions, Navel Rock and Birth Island)
# become Israel Railways stations: the water turns into a platform and a track, and the docked ferry (walking
# sprite 108, one 64x64 picture, palette tag 0x1114 used by it only) becomes a train standing on the track.
#   python train_station.py game.gba out_dir
# Writes:
#   station_blocks.png  64x16: platform edge, track (upper half), track (lower half), ballast, imported as new
#                       blocks of the harbor tileset (Blocks & tiles -> import a picture, area palette 7)
#   station_train.json  {"gfx": hex of 2048 bytes (8x8 tiles, row by row), "pal": 16 GBA colours}
#   station_preview.png both, enlarged
import json, os, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from gba import Rom
from maprender import MapGfx

CAR = os.path.join(HERE, 'art', 'train_car.webp')
PRIM, SEC = 0x2d4b04, 0x2d511c
WALK = 0x282                                   # the paved walk in front of the station building

def rgb555(c): return (c[0] >> 3) | ((c[1] >> 3) << 5) | ((c[2] >> 3) << 10)

BALLAST = [(132, 120, 104), (112, 100, 88), (152, 140, 120)]
SLEEPER, SLEEPER_D = (120, 80, 48), (88, 56, 32)
RAIL, RAIL_HI, RAIL_D = (168, 168, 176), (224, 224, 232), (64, 64, 72)
YELLOW, EDGE, DROP = (248, 208, 64), (240, 240, 240), (56, 56, 64)

def ballast(d, x0, y0, w, h):
    d.rectangle([x0, y0, x0 + w - 1, y0 + h - 1], fill=BALLAST[0])
    for y in range(h):
        for x in range(w):
            v = (x * 7 + y * 13 + (x * y) % 5) % 11            # a fixed speckle that repeats every 16 pixels
            if v == 0: d.point((x0 + x, y0 + y), fill=BALLAST[1])
            elif v == 5: d.point((x0 + x, y0 + y), fill=BALLAST[2])

def blocks(rom):
    g = MapGfx(rom, PRIM, SEC)
    im = Image.new('RGB', (64, 16)); d = ImageDraw.Draw(im)
    # 1. platform edge: the walk, a yellow safety line, a white edge and the drop to the track
    im.paste(g.metatile(WALK).convert('RGB'), (0, 0))
    d.rectangle([0, 9, 15, 10], fill=YELLOW); d.line([0, 13, 15, 13], fill=EDGE); d.rectangle([0, 14, 15, 15], fill=DROP)
    # 2-3. the track, 32 pixels high: ballast, a sleeper every 8 pixels, rails at y 10 and y 24
    tr = Image.new('RGB', (16, 32)); t = ImageDraw.Draw(tr)
    ballast(t, 0, 0, 16, 32)
    for x in (2, 10):
        t.rectangle([x, 5, x + 3, 29], fill=SLEEPER); t.line([x + 3, 5, x + 3, 29], fill=SLEEPER_D)
    for y in (9, 23):
        t.line([0, y, 15, y], fill=RAIL_HI); t.line([0, y + 1, 15, y + 1], fill=RAIL); t.line([0, y + 2, 15, y + 2], fill=RAIL_D)
    im.paste(tr.crop((0, 0, 16, 16)), (16, 0)); im.paste(tr.crop((0, 16, 16, 32)), (32, 0))
    # 4. plain ballast below the track
    ballast(d, 48, 0, 16, 16)
    return im

def train():
    """the cab end of the double-decker, standing on the frame's floor with its wheels at y 58 (the near rail)"""
    car = Image.open(CAR).convert('RGBA'); car = car.crop(car.split()[3].getbbox())
    car = car.crop((0, 0, int(car.size[0] * 0.56), car.size[1]))
    w = 62; h = round(car.size[1] * w / car.size[0])
    car = car.resize((w, h), Image.BOX)
    im = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    sh = ImageDraw.Draw(im); sh.rectangle([2, 57, 61, 59], fill=(40, 40, 48, 255))     # shadow on the ballast
    im.alpha_composite(car, (1, 58 - h))
    a = im.split()[3]; rgb = Image.new('RGB', im.size); rgb.paste(im, mask=a)
    q = rgb.point(lambda v: v & 0xF8).quantize(colors=15, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    qp = q.getpalette(); pal = [(0, 0, 0)] + [tuple(qp[i * 3:i * 3 + 3]) for i in range(15)]
    px = [[(q.getpixel((x, y)) + 1) if a.getpixel((x, y)) > 128 else 0 for x in range(64)] for y in range(64)]
    out = bytearray()
    for ty in range(8):
        for tx in range(8):
            for y in range(8):
                for x in range(0, 8, 2):
                    out.append(px[ty * 8 + y][tx * 8 + x] | (px[ty * 8 + y][tx * 8 + x + 1] << 4))
    return px, pal, bytes(out)

if __name__ == '__main__':
    rom, od = Rom(sys.argv[1]), sys.argv[2]
    b = blocks(rom); b.save(os.path.join(od, 'station_blocks.png'))
    px, pal, gfx = train()
    json.dump({'gfx': gfx.hex(), 'pal': [rgb555(c) for c in pal]}, open(os.path.join(od, 'station_train.json'), 'w'))
    # preview: a strip of platform + track with the train on it
    S = 4; prev = Image.new('RGB', (96, 64))
    g = MapGfx(rom, PRIM, SEC)
    for x in range(0, 96, 16):
        prev.paste(g.metatile(WALK).convert('RGB'), (x, 0)); prev.paste(b.crop((0, 0, 16, 16)), (x, 16))
        prev.paste(b.crop((16, 0, 32, 16)), (x, 32)); prev.paste(b.crop((32, 0, 48, 16)), (x, 48))
    t = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    for y in range(64):
        for x in range(64):
            if px[y][x]: t.putpixel((x, y), pal[px[y][x]] + (255,))
    prev.paste(t, (16, 0), t)           # object at the bottom of the frame = bottom of the track's lower block
    prev.resize((96 * S, 64 * S), Image.NEAREST).save(os.path.join(od, 'station_preview.png'))
    print('ok')
