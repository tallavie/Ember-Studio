# Builds js/symbols_gen3.js: where every table the editor reads lives in each official Gen 3 version, from the symbol
# files of the pret decompilations (github.com/pret, "symbols" branch), plus the places in the game's code that point
# at each table ("references"). A hack that moved a table changes those pointers, so reading them back finds it.
#   python tools/gen_symbols.py [--fr11 FireRed11.gba] [--em Emerald.gba] [--cache dir]
# The references are read from your own clean ROMs when given (FireRed (US) 1.1, Emerald (US)); for FireRed 1.0 and
# LeafGreen they are carried over from FireRed 1.1 through the function that holds them (not checked on a real ROM).
import os, sys, json, struct, argparse, urllib.request, bisect, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
BASE = 'https://raw.githubusercontent.com/pret/%s/symbols/%s.sym'

# key: [repo, sym file, name, game code, revision byte (0xBC), clean CRC32 or None]
VERSIONS = {
    'BPRE0': ['pokefirered', 'pokefirered', 'FireRed (US) 1.0', 'BPRE', 0, 'DD88761C'],
    'BPRE1': ['pokefirered', 'pokefirered_rev1', 'FireRed (US) 1.1', 'BPRE', 1, '84EE4776'],
    'BPGE0': ['pokefirered', 'pokeleafgreen', 'LeafGreen (US) 1.0', 'BPGE', 0, 'D69C96CC'],
    'BPGE1': ['pokefirered', 'pokeleafgreen_rev1', 'LeafGreen (US) 1.1', 'BPGE', 1, None],
    'BPEE0': ['pokeemerald', 'pokeemerald', 'Emerald (US)', 'BPEE', 0, '1F1C08FB'],
    'AXVE0': ['pokeruby', 'pokeruby', 'Ruby (US) 1.0', 'AXVE', 0, None],
    'AXVE1': ['pokeruby', 'pokeruby_rev1', 'Ruby (US) 1.1', 'AXVE', 1, None],
    'AXVE2': ['pokeruby', 'pokeruby_rev2', 'Ruby (US) 1.2', 'AXVE', 2, None],
    'AXPE0': ['pokeruby', 'pokesapphire', 'Sapphire (US) 1.0', 'AXPE', 0, None],
    'AXPE1': ['pokeruby', 'pokesapphire_rev1', 'Sapphire (US) 1.1', 'AXPE', 1, None],
    'AXPE2': ['pokeruby', 'pokesapphire_rev2', 'Sapphire (US) 1.2', 'AXPE', 2, None],
}
# the editor's name for a table: the pret names it has had (the first one the version has wins)
TABLES = {
    'speciesNames': ['gSpeciesNames'], 'moveNames': ['gMoveNames'], 'moves': ['gBattleMoves'],
    'speciesInfo': ['gSpeciesInfo', 'gBaseStats'], 'abilityNames': ['gAbilityNames'],
    'abilityDescriptions': ['gAbilityDescriptionPointers', 'gAbilityDescriptions'], 'items': ['gItems'],
    'itemEffects': ['gItemEffectTable'], 'trainers': ['gTrainers'], 'trainerClassNames': ['gTrainerClassNames'],
    'trainerPics': ['gTrainerFrontPicTable'], 'trainerPals': ['gTrainerFrontPicPaletteTable'],
    'mapGroups': ['gMapGroups'], 'mapLayouts': ['gMapLayouts'], 'wild': ['gWildMonHeaders'],
    'evolutions': ['gEvolutionTable'], 'learnsets': ['gLevelUpLearnsets'], 'eggMoves': ['gEggMoves'],
    'tmCompat': ['sTMHMLearnsets', 'gTMHMLearnsets'], 'tmMoves': ['sTMHMMoves'],
    'tutorMoves': ['sTutorMoves', 'gTutorMoves'], 'tutorCompat': ['sTutorLearnsets'],
    'typeEffectiveness': ['gTypeEffectiveness'], 'typeNames': ['gTypeNames'],
    'frontPics': ['gMonFrontPicTable'], 'backPics': ['gMonBackPicTable'], 'pals': ['gMonPaletteTable'],
    'shinyPals': ['gMonShinyPaletteTable'], 'icons': ['gMonIconTable'], 'iconPalIds': ['gMonIconPaletteIndices'],
    'moveDescriptions': ['gMoveDescriptionPointers', 'gMoveDescriptions'], 'pokedex': ['gPokedexEntries'],
    'moveAnims': ['gBattleAnims_Moves'], 'animPics': ['gBattleAnimPicTable'], 'songs': ['gSongTable'],
    'scriptCmds': ['gScriptCmdTable'], 'specials': ['gSpecials'], 'objectGfx': ['gObjectEventGraphicsInfoPointers'],
    'expTables': ['gExperienceTables'], 'regionMapEntries': ['gRegionMapEntries'],
    'itemIcons': ['sItemIconTable', 'gItemIconTable'], 'ballBonus': ['sBallCatchBonuses'],
    'dexNums': ['sSpeciesToNationalPokedexNum', 'gSpeciesToNationalPokedexNum'], 'iconPalTable': ['gMonIconPaletteTable'],
    'owPals': ['sObjectEventSpritePalettes'],
}
MAX_REFS = 24
# FireRed 1.1 addresses carried to these versions by shifts (so the editor's fixed FireRed 1.1 addresses work on them too)
SHIFT_FROM, SHIFT_TO = 'BPRE1', ['BPRE0', 'BPGE0', 'BPGE1']


def load_sym(cache, repo, name):
    path = os.path.join(cache, name + '.sym')
    if not os.path.exists(path):
        os.makedirs(cache, exist_ok=True)
        print('  downloading', name + '.sym')
        urllib.request.urlretrieve(BASE % (repo, name), path)
    syms = {}
    for ln in open(path, encoding='utf8'):
        p = ln.split()
        if len(p) >= 4 and p[0].startswith('08'): syms.setdefault(p[3], (int(p[0], 16) - 0x08000000, int(p[2], 16)))
    return syms


def rom_refs(rom, off):
    b, out, i = struct.pack('<I', 0x08000000 + off), [], 0
    while len(out) < MAX_REFS:
        i = rom.find(b, i)
        if i < 0: break
        if i % 4 == 0 and not 0x100 <= i < 0x200: out.append(i)   # not the Game Freak header: that is a separate source
        i += 1
    return out


def mapper(src, dst):
    """Carry a ROM offset from one version to another through the symbol before it (same distance to the next one)."""
    so = sorted((v[0], k) for k, v in src.items()); sk = [a for a, _ in so]
    do = sorted(v[0] for v in dst.values())
    def go(off):
        i = bisect.bisect_right(sk, off) - 1
        if i < 0 or i + 1 >= len(so): return None
        a, name = so[i]
        if name not in dst: return None
        b = dst[name][0]; j = bisect.bisect_right(do, b)
        if j >= len(do) or so[i + 1][0] - a != do[j] - b: return None
        return b + off - a
    return go


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fr11', default=r'Z:\Projects\Pokemon Editor\ROMs\Base\Pokemon - Fire Red Version (U) (V1.1).gba')
    ap.add_argument('--em', default=r'Z:\Projects\Pokemon Editor\ROMs\Base\Pokemon - Emerald Version (USA, Europe).gba')
    ap.add_argument('--cache', default=os.path.join(HERE, '.symcache'))
    a = ap.parse_args()
    roms = {}
    for key, path in (('BPRE1', a.fr11), ('BPEE0', a.em)):
        if path and os.path.exists(path):
            r = open(path, 'rb').read(); crc = '%08X' % (zlib.crc32(r) & 0xFFFFFFFF)
            if crc == VERSIONS[key][5]: roms[key] = r
            else: print('  %s: CRC %s is not the clean ROM, references skipped' % (path, crc))
    syms = {k: load_sym(a.cache, v[0], v[1]) for k, v in VERSIONS.items()}
    out = {}
    for key, (repo, sym, name, code, rev, crc) in VERSIONS.items():
        s = syms[key]; tables = {}
        source = 'rom' if key in roms else ('BPRE1' if repo == 'pokefirered' and 'BPRE1' in roms else None)
        go = mapper(syms['BPRE1'], s) if source == 'BPRE1' else None
        for tk, names in TABLES.items():
            n = next((x for x in names if x in s), None)
            if not n: continue
            off, size = s[n]
            if key in roms: refs = rom_refs(roms[key], off)
            elif go:
                src = next((x for x in names if x in syms['BPRE1']), None)
                refs = [m for m in (go(r) for r in rom_refs(roms['BPRE1'], syms['BPRE1'][src][0])) if m is not None] if src else []
            else: refs = []
            tables[tk] = [off, size, refs]
        out[key] = {'name': name, 'code': code, 'rev': rev, 'crc': crc, 'refs': source, 'tables': tables}
        print('  %-6s %-20s %2d tables, references: %s' % (key, name, len(tables), source or 'none'))
    shift = {}
    for key in SHIFT_TO:
        segs = []
        for a, d in sorted((v[0], syms[key][n][0] - v[0]) for n, v in syms[SHIFT_FROM].items() if n in syms[key]):
            if not segs or segs[-1][1] != d: segs.append([a, d])
        shift[key] = segs
        print('  %s: %d shifts from %s' % (key, len(segs), SHIFT_FROM))
    out['_shift'] = shift
    js = ('// Generated by tools/gen_symbols.py from the pret symbol files - do not edit by hand.\n'
          '// For each official version: table -> [offset, size, [offsets in the code that point at it]].\n'
          '// refs: "rom" = read from a clean ROM, "BPRE1" = carried over from FireRed 1.1 (not checked), null = none.\n'
          '// _shift: FireRed 1.0 / LeafGreen: [FireRed 1.1 offset, how far what follows it moved], sorted.\n'
          "'use strict';\nconst Gen3Symbols = " + json.dumps(out, separators=(',', ':')) + ';\n')
    dst = os.path.join(APP, 'js', 'symbols_gen3.js')
    open(dst, 'w', encoding='utf8', newline='\n').write(js)
    print('wrote', dst, '%d KB' % (len(js) >> 10))


if __name__ == '__main__':
    main()
