# Ember Studio: the sprite callback of a move animation made of frames (js/moveanim.js, FireRed 1.1).
# Places the sprite on the attacker or the target (gBattleAnimArgs[2]: 0 = attacker), then lets its frames run and
# ends the animation sprite when they are over: AnimHitSplatBasic's steps with RunStoredCallbackWhenAnimEnds instead of
# the affine version. Only literals hold addresses, so it runs wherever it is written (4-byte aligned).
#   python tools/move_anim_hook.py -> the hex for HOOK in js/moveanim.js
from keystone import Ks, KS_ARCH_ARM, KS_MODE_THUMB

ARGS = 0x02037F02                  # gBattleAnimArgs
TO_ATTACKER = 0x08075175           # InitSpritePosToAnimAttacker(sprite, respectMonPicOffsets)
TO_TARGET = 0x08075129             # InitSpritePosToAnimTarget
DESTROY = 0x08072755               # DestroyAnimSprite
STORE = 0x08074A7D                 # StoreSpriteCallbackInData6
WHEN_ANIM_ENDS = 0x08074F81        # RunStoredCallbackWhenAnimEnds

CODE = f'''
    push {{r4, lr}}
    adds r4, r0, #0
    ldr r3, =0x{ARGS:08X}
    movs r1, #4
    ldrsh r1, [r3, r1]
    cmp r1, #0
    bne target
    ldr r3, =0x{TO_ATTACKER:08X}
    b place
target:
    ldr r3, =0x{TO_TARGET:08X}
place:
    adds r0, r4, #0
    movs r1, #1
    bl call_r3
    adds r0, r4, #0
    ldr r1, =0x{DESTROY:08X}
    ldr r3, =0x{STORE:08X}
    bl call_r3
    ldr r0, =0x{WHEN_ANIM_ENDS:08X}
    str r0, [r4, #0x1c]
    pop {{r4}}
    pop {{r0}}
    bx r0
call_r3:
    bx r3
    .align 2
'''

if __name__ == '__main__':
    code, _ = Ks(KS_ARCH_ARM, KS_MODE_THUMB).asm(CODE, 0)
    print(bytes(code).hex())
