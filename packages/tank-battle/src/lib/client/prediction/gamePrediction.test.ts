import { describe, expect, it } from 'vitest';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import {
    cloneBattleState,
    reconcilePredictedState,
    resetPredictedFromAuthoritative
} from '$lib/client/prediction/gamePrediction';

function makeState(overrides: Partial<TankBattleState['tanks'][0]> = {}): TankBattleState {
    return {
        gameId: 'tb-test',
        phase: 'playing',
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
                input: {
                    rotateLeft: false,
                    rotateRight: false,
                    thrustForward: false,
                    thrustReverse: false,
                    fire: false
                },
                hasActiveBullet: false,
                firePressed: false,
                ...overrides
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

describe('reconcilePredictedState', () => {
    it('uses predicted local tank pose when close to authoritative snapshot', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0.1 });
        const predicted = resetPredictedFromAuthoritative(authoritative);
        predicted.tanks[0]!.x = 103;
        predicted.tanks[0]!.y = 101;
        predicted.tanks[0]!.angle = 0.12;

        const display = reconcilePredictedState(predicted, authoritative, 0);
        expect(display.tanks[0]?.x).toBe(103);
        expect(display.tanks[0]?.y).toBe(101);
        expect(display.tanks[0]?.angle).toBe(0.12);
    });

    it('snaps to authoritative local tank pose when prediction diverges', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 200;
        predicted.tanks[0]!.y = 200;
        predicted.tanks[0]!.angle = 2;

        const display = reconcilePredictedState(predicted, authoritative, 0);
        expect(display.tanks[0]?.x).toBe(100);
        expect(display.tanks[0]?.y).toBe(100);
        expect(display.tanks[0]?.angle).toBe(0);
    });
});
