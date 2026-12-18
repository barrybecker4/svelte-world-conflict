import { describe, expect, it } from 'vitest';
import { createCoopState } from '../../core/coop/createGame.js';
import { reduce } from '../../core/coop/reducer.js';
import type { CoopState } from '../../core/coop/types.js';
import { soundsForCoopTransition } from './coopCues';
import { SOUNDS } from './sounds';

function soloGame(seed = 7): CoopState {
    return createCoopState({
        seed,
        difficulty: 'easy',
        seats: [{ slotIndex: 0, name: 'You', isAI: false }]
    });
}

describe('soundsForCoopTransition', () => {
    it('stays quiet when the snapshot did not change', () => {
        const state = soloGame();
        expect(soundsForCoopTransition(state, state)).toEqual([]);
    });

    it('plays a plan cue when a scheme is staged', () => {
        const before = soloGame();
        const wallet = before.wallets[0]!;
        const after = reduce(before, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        expect(soundsForCoopTransition(before, after)).toContain(SOUNDS.PLAN);
    });

    it('plays a migrate cue after a successful migration', () => {
        let state = soloGame();
        const wallet = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        const before = state;
        const after = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        expect(after.wallets[0]!.migrated).toBe(true);
        expect(soundsForCoopTransition(before, after)).toContain(SOUNDS.MIGRATE);
    });

    it('plays ready, then clock and event cues when the epoch advances', () => {
        const start = soloGame(11);
        const ready = reduce(start, { type: 'markReady', seatIndex: 0 });
        expect(soundsForCoopTransition(start, ready)).toContain(SOUNDS.READY);

        const next = reduce(ready, { type: 'advanceEpoch' });
        const cues = soundsForCoopTransition(ready, next);
        expect(next.quantumLevel).toBe(ready.quantumLevel + 1);
        expect(cues).toContain(SOUNDS.CLOCK);
        expect(cues).toContain(SOUNDS.EVENT);
    });

    it('plays a warning cue when a warning sign is dealt', () => {
        let after = soloGame(3);
        for (let i = 0; i < 8; i++) {
            const before = reduce(after, { type: 'markReady', seatIndex: 0 });
            after = reduce(before, { type: 'advanceEpoch' });
            const dealtWarning = after.log.slice(before.log.length).some(entry => entry.kind === 'warning');
            if (dealtWarning) {
                expect(soundsForCoopTransition(before, after)).toContain(SOUNDS.WARNING);
                return;
            }
            if (after.phase === 'won' || after.phase === 'lost') break;
        }
        throw new Error('expected a warning sign within the first epochs');
    });

    it('plays Shor-loss when an exposed wallet drains', () => {
        let state = soloGame(5);
        state = {
            ...state,
            wallets: state.wallets.map((wallet, index) => (index === 0 ? { ...wallet, exposure: 1 } : wallet))
        };
        const ready = reduce(state, { type: 'markReady', seatIndex: 0 });
        const next = reduce(ready, { type: 'advanceEpoch' });
        expect(next.log.some(entry => entry.kind === 'shor-loss')).toBe(true);
        expect(soundsForCoopTransition(ready, next)).toContain(SOUNDS.SHOR_LOSS);
    });

    it('plays win or loss when the run ends', () => {
        const before = soloGame();
        const won = { ...before, phase: 'won' as const, sequence: before.sequence + 1 };
        const lost = { ...before, phase: 'lost' as const, sequence: before.sequence + 1 };
        expect(soundsForCoopTransition(before, won)).toEqual([SOUNDS.GAME_WON]);
        expect(soundsForCoopTransition(before, lost)).toEqual([SOUNDS.GAME_LOST]);
    });

    it('ignores a rematch that resets to a new seed', () => {
        const first = soloGame(1);
        const second = soloGame(2);
        expect(soundsForCoopTransition(first, second)).toEqual([]);
    });
});
