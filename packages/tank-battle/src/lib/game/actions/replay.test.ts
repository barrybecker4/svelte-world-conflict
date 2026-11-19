import { describe, expect, it } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';

function makePlayers(count: number): Player[] {
    return Array.from({ length: count }, (_, i) => ({
        slotIndex: i,
        name: `Player ${i}`,
        color: '#fff',
        isAI: false
    }));
}

function tick(state: ReturnType<typeof createInitialState>) {
    reduceTankBattle(state, { type: 'tickFrame' });
}

describe('reduceTankBattle replay', () => {
    it('produces identical state when replaying the same action sequence twice', () => {
        const players = makePlayers(2);
        const sequence = [
            { thrust: 'forwards' as const },
            { thrust: 'forwards' as const },
            { steer: 'right' as const, thrust: 'forwards' as const }
        ];

        function runReplay() {
            const state = createInitialState('tb-replay', 'arena-open', players);
            const countdownTicks = TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
            for (let i = 0; i < countdownTicks; i++) {
                tick(state);
            }
            expect(state.phase).toBe('playing');

            for (const step of sequence) {
                if (step.steer) {
                    reduceTankBattle(state, { type: 'steer', slotIndex: 0, direction: step.steer });
                }
                if (step.thrust) {
                    reduceTankBattle(state, { type: 'thrust', slotIndex: 0, direction: step.thrust });
                }
                tick(state);
            }
            return state;
        }

        const a = runReplay();
        const b = runReplay();

        expect(a.tick).toBe(b.tick);
        expect(a.actionSeq).toBe(b.actionSeq);
        expect(a.tanks[0]!.x).toBe(b.tanks[0]!.x);
        expect(a.tanks[0]!.y).toBe(b.tanks[0]!.y);
        expect(a.tanks[0]!.angle).toBe(b.tanks[0]!.angle);
    });

    it('resign eliminates player and can finish the game', () => {
        const state = createInitialState('tb-resign', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;

        reduceTankBattle(state, { type: 'resign', slotIndex: 1 });

        expect(state.tanks[1]!.alive).toBe(false);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });
});
