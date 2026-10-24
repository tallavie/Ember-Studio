# Kachol-Lavan: an approval sheet for a new Pokémon family (one row per stage: front, back, shiny front).
#   python mon_preview.py out.png shiny stage1.json stage2.json ...
# shiny: "hue:0.42" turns every coloured hue by that much; "gray:0.02-0.17" makes the colours whose hue is in that
# range (e.g. sandy fur) gray-white and leaves the rest (a blue scarf) as it is.
import colorsys, json, sys
from PIL import Image

def c555(v): return ((v & 31) << 3, ((v >> 5) & 31) << 3, ((v >> 10) & 31) << 3)

def decode(hexs, pal):
    b = bytes.fromhex(hexs); im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); i = 0
    for ty in range(8):
        for tx in range(8):
            for y in range(8):
                for x in range(0, 8, 2):
                    v = b[i]; i += 1
                    for k, c in enumerate((v & 15, v >> 4)):
                        if c: im.putpixel((tx * 8 + x + k, ty * 8 + y), pal[c] + (255,))
    return im

def shiny_fn(spec):
    kind, arg = spec.split(':')
    def f(rgb):
        h, l, s = colorsys.rgb_to_hls(*[x / 255 for x in rgb])
        if kind == 'hue' and s > 0.12: h = (h + float(arg)) % 1
        if kind == 'gray':
            lo, hi = map(float, arg.split('-'))
            if lo <= h <= hi: s *= 0.15; l = min(1, l * 1.08)
        r, g, b = colorsys.hls_to_rgb(h, l, s)
        return (int(r * 255) & 0xF8, int(g * 255) & 0xF8, int(b * 255) & 0xF8)
    return f

if __name__ == '__main__':
    out, spec, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    sh = shiny_fn(spec); S = 3
    sheet = Image.new('RGB', (3 * (64 * S + 8) + 8, len(files) * (64 * S + 8) + 8), (40, 44, 52))
    for row, f in enumerate(files):
        j = json.load(open(f)); pal = [c555(v) for v in j['pal']]; sp = [pal[0]] + [sh(p) for p in pal[1:]]
        for col, im in enumerate((decode(j['front'], pal), decode(j['back'], pal), decode(j['front'], sp))):
            bg = Image.new('RGBA', (64, 64), (232, 240, 216, 255)); bg.alpha_composite(im)
            sheet.paste(bg.resize((64 * S, 64 * S), Image.NEAREST), (8 + col * (64 * S + 8), 8 + row * (64 * S + 8)))
    sheet.save(out); print(out)
