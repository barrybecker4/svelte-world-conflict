import { describe, expect, it } from 'vitest';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { applyInputTTL, INPUT_TTL_MS } from '$lib/server/room/roomInput';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';

function makeState(): TankBattleState {
    return {
        gameId: 'tb-test',
        phase: 'playing',
        gameplaySettings: { bulletDamage: 10, tankSpeed: 7, bulletSpeed: 20 },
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
                input: { rotateLeft: true, rotateRight: false, thrustForward: false, thrustReverse: false, fire: false },
                hasActiveBullet: false,
                firePressed: false
            }
        },
        walls: [],
        bullets: [],
        eliminated: [],
        tick: 1,
        lastTickAt: Date.now(),
        nextBulletId: 1
    };
}

describe('applyInputTTL', () => {
    it('clears stale human rotation input after TTL expires', () => {
        const state = makeState();
        const slotInputs = new Map([
            [
                0,
                {
                    input: { rotateLeft: true, rotateRight: false, thrustForward: false, thrustReverse: false, fire: false },
                    receivedAt: Date.now() - INPUT_TTL_MS - 1,
                    seq: 1
                }
            ]
        ]);

        applyInputTTL(slotInputs, state, Date.now());
        expect(state.tanks[0]?.input).toEqual(NEUTRAL_TANK_INPUT);
    });

    it('keeps fresh human input within TTL window', () => {
        const state = makeState();
        const freshInput = {
            rotateLeft: false,
            rotateRight: true,
            thrustForward: true,
            thrustReverse: false,
            fire: false
        };
        const slotInputs = new Map([[0, { input: freshInput, receivedAt: Date.now(), seq: 2 }]]);

        applyInputTTL(slotInputs, state, Date.now());
        expect(state.tanks[0]?.input).toEqual(freshInput);
    });
});
