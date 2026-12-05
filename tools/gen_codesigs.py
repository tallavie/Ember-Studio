# Builds js/codesigs_gen3.js: a fingerprint of every function of the clean game that reads one of the editor's tables,
# so js/codescan.js can find those functions in a hack (in place, moved, or replaced) and read from their literal pools
# where the hack keeps each table.
#   python tools/gen_codesigs.py [--fr11 FireRed11.gba] [--em Emerald.gba]
# Only hashes, sizes and offsets are written - never bytes of the game. Needs the pret symbol files that
# tools/gen_symbols.py downloads into tools/.symcache.
#
# A fingerprint masks what changes when the code moves or a table is repointed: the two halves of each BL, every
# literal-pool word the function loads with "ldr rX, [pc, #n]", and switch tables (words that point inside the function).
# Everything else must be equal. The hash is FNV-1a over the unmasked bytes; "blocks" are the same hash over each
# 32-byte block (to tell a small patch from a different function); the anchor is 16 unmasked bytes found with a
# rolling hash over halfwords (H = sum hw[i] * B^(7-i), 32-bit), the same one js/codescan.js computes.
import os, sys, json, struct, argparse, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from gen_symbols import TABLES, VERSIONS  # noqa: E402

SYM = os.path.join(HERE, '.symcache')
BASES = {'BPRE1': 'pokefirered_rev1', 'BPEE0': 'pokeemerald'}
CODE_END = {'BPRE1': 0x1E0000, 'BPEE0': 0x240000}     # Thumb code of the clean game ends before this (data after)
ANCHOR = 16
B = 0x01000193
M32 = 0xFFFFFFFF


def fnv(data, keep):
    h = 0x811C9DC5
    for b, k in zip(data, keep):
        if k: h = ((h ^ b) * 0x01000193) & M32
    return h


def roll(hws):
    h = 0
    for w in hws: h = (h * B + w) & M32
    return h


def load_sym(name):
    out = {}
    for ln in open(os.path.join(SYM, name + '.sym'), encoding='utf8'):
        p = ln.split()
        if len(p) >= 4 and p[0].startswith('08'): out.setdefault(p[3], (int(p[0], 16) - 0x08000000, int(p[2], 16), p[1]))
    return out


def analyse(rom, a, n):
    """keep mask + literal-pool slots of the Thumb function at a (n bytes)."""
    keep = [True] * n; slots = []
    i = 0
    while i + 1 < n:
        hw = rom[a + i] | rom[a + i + 1] << 8
        if hw & 0xF800 == 0xF000 and i + 3 < n and (rom[a + i + 2] | rom[a + i + 3] << 8) & 0xF800 in (0xF800, 0xE800):
            for k in range(4): keep[i + k] = False
            i += 4; continue
        if hw & 0xF800 == 0x4800:
            t = ((a + i + 4) & ~3) + (hw & 0xFF) * 4 - a
            if 0 <= t <= n - 4 and t not in slots: slots.append(t)
        i += 2
    for t in slots:
        for k in range(4): keep[t + k] = False
    for t in range((4 - a % 4) % 4, n - 3, 4):                # switch tables: words pointing inside the function
        w = struct.unpack_from('<I', rom, a + t)[0]
        if w >> 24 == 8 and a <= (w & 0x1FFFFFE) < a + n:
            for k in range(4): keep[t + k] = False
    return keep, sorted(slots)


def anchor_at(keep):
    for s in range(0, len(keep) - ANCHOR + 1, 2):
        if all(keep[s:s + ANCHOR]): return s
    return -1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fr11', default=r'Z:\Projects\Pokemon Editor\ROMs\Base\Pokemon - Fire Red Version (U) (V1.1).gba')
    ap.add_argument('--em', default=r'Z:\Projects\Pokemon Editor\ROMs\Base\Pokemon - Emerald Version (USA, Europe).gba')
    a = ap.parse_args()
    out = {}
    for key, path in (('BPRE1', a.fr11), ('BPEE0', a.em)):
        rom = open(path, 'rb').read(); crc = '%08X' % (zlib.crc32(rom) & M32)
        if crc != VERSIONS[key][5]: sys.exit('%s: CRC %s is not the clean %s' % (path, crc, VERSIONS[key][2]))
        sym = load_sym(BASES[key])
        tables = {}
        for tk, names in TABLES.items():
            n = next((x for x in names if x in sym), None)
            if n: off, size, _ = sym[n]; tables[tk] = (off, max(size, 4))
        trange = sorted((o, o + s, k) for k, (o, s) in tables.items())
        funcs = sorted((v[0], v[1], name) for name, v in sym.items()
                       if v[2] in 'gl' and not name.startswith(('.', '$')) and 16 <= v[1] <= 4000 and v[0] < CODE_END[key] and v[0] % 2 == 0)
        sigs, dropped = [], {'no anchor': 0, 'not unique': 0}
        seen = set()
        for fa, fn_size, name in funcs:
            if fa in seen: continue
            seen.add(fa)
            keep, slots = analyse(rom, fa, fn_size)
            reads = []
            for t in slots:
                v = struct.unpack_from('<I', rom, fa + t)[0]
                if v >> 24 != 8: continue
                o = v & 0x1FFFFFF
                for lo, hi, tk in trange:
                    if lo <= o < hi: reads.append([t, tk, o - lo]); break
            if not reads: continue
            s = anchor_at(keep)
            if s < 0: dropped['no anchor'] += 1; continue
            data = rom[fa:fa + fn_size]
            full = fnv(data, keep)
            # unique in the clean game: the anchor's bytes, then the whole masked function, only at its own address
            pat, hits, i = data[s:s + ANCHOR], 0, rom.find(data[s:s + ANCHOR])
            while i >= 0 and hits < 2:
                st = i - s
                if st >= 0 and st % 2 == 0 and fnv(rom[st:st + fn_size], keep) == full: hits += 1
                i = rom.find(pat, i + 1)
            if hits != 1: dropped['not unique'] += 1; continue
            hws = [data[s + k] | data[s + k + 1] << 8 for k in range(0, ANCHOR, 2)]
            blocks = [fnv(data[b:b + 32], keep[b:b + 32]) for b in range(0, fn_size, 32)]
            masked, run = [], None                             # masked byte ranges [offset, length]
            for j, k in enumerate(keep):
                if not k:
                    if run and run[0] + run[1] == j: run[1] += 1
                    else: run = [j, 1]; masked.append(run)
            sigs.append([name, fa, fn_size, s, roll(hws), full, blocks, masked, reads])
        out[key] = sigs
        nt = len({r[1] for sg in sigs for r in sg[8]})
        print('  %s: %d functions read %d tables (%s dropped)' % (key, len(sigs), nt, ', '.join('%d %s' % (v, k) for k, v in dropped.items())))
    js = ('// Generated by tools/gen_codesigs.py - do not edit by hand. Fingerprints (hashes, no game bytes) of the functions\n'
          '// of the clean game that read the editor\'s tables. Per base version:\n'
          '// [name, address, size, anchor offset, anchor hash, full hash, [32-byte block hashes], [[masked offset, length]],\n'
          '//  [[literal-pool slot offset, table, addend]]]\n'
          "'use strict';\nconst CodeSigs = " + json.dumps(out, separators=(',', ':')) + ';\n')
    dst = os.path.join(APP, 'js', 'codesigs_gen3.js')
    open(dst, 'w', encoding='utf8', newline='\n').write(js)
    print('wrote', dst, '%d KB' % (len(js) >> 10))


if __name__ == '__main__':
    main()
