import { describe, expect, it } from 'vitest';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player, TankInput } from '$lib/game/entities/gameTypes';
import { reduceTankBattle } from '$lib/game/actions/reduce';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';

function makePlayers(count: number): Player[] {
    return Array.from({ length: count }, (_, i) => ({
        slotIndex: i,
        name: `Player ${i}`,
        color: '#fff',
        isAI: false
    }));
}

function tickWithInputs(
    state: ReturnType<typeof createInitialState>,
    inputs: Array<{ slotIndex: number; input: TankInput }>
) {
    reduceTankBattle(state, { type: 'tickFrame', tick: state.tick, inputs });
}

describe('reduceTankBattle replay', () => {
    it('produces identical state when replaying the same input sequence twice', () => {
        const players = makePlayers(2);
        const sequence: TankInput[] = [
            { ...NEUTRAL_TANK_INPUT, thrustForward: true },
            { ...NEUTRAL_TANK_INPUT, thrustForward: true },
            { ...NEUTRAL_TANK_INPUT, rotateRight: true, thrustForward: true }
        ];

        function runReplay() {
            const state = createInitialState('tb-replay', 'arena-open', players);
            const countdownTicks = TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
            for (let i = 0; i < countdownTicks; i++) {
                tickWithInputs(state, []);
            }
            expect(state.phase).toBe('playing');

            for (const input of sequence) {
                tickWithInputs(state, [{ slotIndex: 0, input }]);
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
