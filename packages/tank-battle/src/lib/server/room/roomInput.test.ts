import { describe, expect, it } from 'vitest';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { collectInputsForTick, INPUT_HOLD_TICKS } from '$lib/server/room/roomInput';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';

function makeState(tick = 10): TankBattleState {
    return {
        gameId: 'tb-test',
        phase: 'playing',
        gameplaySettings: { bulletDamage: 10, tankSpeed: 7, bulletSpeed: 20 },
        countdownTicksRemaining: 0,
        mapId: 'arena-classic',
        arenaWidth: 800,
        arenaHeight: 600,
        players: [{ slotIndex: 0, name: 'Human', color: '#fff', isAI: false }],
        tanks: {
            0: {
                slotIndex: 0,
                x: 100,
                y: 100,
                angle: 0,
                vx: 0,
                vy: 0,
                health: 100,
                maxHealth: 100,
                alive: true,
                input: NEUTRAL_TANK_INPUT,
                hasActiveBullet: false,
                fireCooldownRemaining: 0,
                firePressed: false
            }
        },
        walls: [],
        bullets: [],
        eliminated: [],
        tick,
        nextBulletId: 1,
        rngSeed: 'tb-test',
        rngState: null,
        actionSeq: 0
    };
}

describe('collectInputsForTick', () => {
    it('returns neutral input when hold window expired', () => {
        const state = makeState(20);
        const slotInputs = new Map([
            [
                0,
                {
                    input: { rotateLeft: true, rotateRight: false, thrustForward: false, thrustReverse: false, fire: false },
                    lastInputTick: 20 - INPUT_HOLD_TICKS - 1,
                    seq: 1
                }
            ]
        ]);

        const inputs = collectInputsForTick(slotInputs, state, state.tick);
        expect(inputs).toEqual([{ slotIndex: 0, input: NEUTRAL_TANK_INPUT }]);
    });

    it('keeps input within hold window', () => {
        const state = makeState(20);
        const freshInput = {
            rotateLeft: false,
            rotateRight: true,
            thrustForward: true,
            thrustReverse: false,
            fire: false
        };
        const slotInputs = new Map([[0, { input: freshInput, lastInputTick: 20, seq: 2 }]]);

        const inputs = collectInputsForTick(slotInputs, state, state.tick);
        expect(inputs).toEqual([{ slotIndex: 0, input: freshInput }]);
    });
});
