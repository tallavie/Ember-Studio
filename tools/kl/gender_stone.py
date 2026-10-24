# Kachol-Lavan: evolution stones that work on one gender only (the chameleon of Tel Aviv: a male with the Pride Stone,
# a female with the Rainbow Stone). Two new evolution methods next to FireRed's EVO_ITEM (7):
#   16 = the stone, males only     17 = the stone, females only
# GetEvolutionTargetSpecies (FireRed 1.1, 0x08042ED8) checks stones at 0x080431A0 ("method == 7 && param == item");
# those 12 bytes become a jump to this hook. It runs with r1 = the evolution entry, r3 = the evolution table,
# r7 = species, r8 = the Pokémon, sb = the item, and goes back to "found" (0x08043190) or "next" (0x080431AC).
# The gender is the game's own rule: personality & 0xFF below the species' gender ratio = female (0 = always male,
# 254 = always female, 255 = no gender: no match).
# The code uses only literals for addresses, so it runs wherever it is written (4-byte aligned).
#   python gender_stone.py -> hex of the hook, hex of the 12 bytes at 0x431A0 (with HOOK as the hook's address)
import sys
from keystone import Ks, KS_ARCH_ARM, KS_MODE_THUMB

BASE_STATS = 0x082547F4
GET_MON_DATA = 0x0803FBFC
FOUND, NEXT = 0x08043190, 0x080431AC

HOOK = f'''
    ldrh r0, [r1]
    cmp r0, #7
    beq plain
    cmp r0, #16
    beq gendered
    cmp r0, #17
    beq gendered
    b next
plain:
    ldrh r0, [r1, #2]
    mov r2, sb
    cmp r0, r2
    beq found
next:
    ldr r0, =0x{NEXT | 1:08X}
    bx r0
found:
    ldr r0, =0x{FOUND | 1:08X}
    bx r0
gendered:
    ldrh r0, [r1, #2]
    mov r2, sb
    cmp r0, r2
    bne next
    push {{r1, r3}}
    mov r0, r8
    movs r1, #0
    movs r2, #0
    ldr r3, =0x{GET_MON_DATA | 1:08X}
    bl call_r3
    pop {{r1, r3}}
    lsls r0, r0, #24
    lsrs r0, r0, #24
    movs r2, #28
    muls r2, r7
    push {{r3}}
    ldr r3, =0x{BASE_STATS:08X}
    adds r2, r2, r3
    pop {{r3}}
    ldrb r2, [r2, #16]
    cmp r2, #255
    beq next
    cmp r0, r2
    blo female
    ldrh r0, [r1]
    cmp r0, #16
    beq found
    b next
female:
    ldrh r0, [r1]
    cmp r0, #17
    beq found
    b next
call_r3:
    bx r3
    .align 2
'''


def assemble():
    ks = Ks(KS_ARCH_ARM, KS_MODE_THUMB)
    code, _ = ks.asm(HOOK, 0)
    return bytes(code)


if __name__ == '__main__':
    print(assemble().hex())
