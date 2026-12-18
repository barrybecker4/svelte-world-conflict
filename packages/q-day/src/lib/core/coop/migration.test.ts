import { describe, expect, it } from 'vitest';
import { createCoopState, createFourAiGame } from './createGame';
import { resolveEpoch } from './epoch';
import { playFullAiGame, reduce } from './reducer';
import { computeSpeedScore } from './score';
import type { CoopState } from './types';

const seats = [{ slotIndex: 0, name: 'You', isAI: false }];

function migrate(state: CoopState, walletId: string) {
    const staged = reduce(state, { type: 'chooseScheme', seatIndex: 0, walletId, scheme: 'falcon' });
    return reduce(staged, { type: 'migrate', seatIndex: 0, walletId });
}

function ready(state: CoopState) {
    return reduce(reduce(state, { type: 'markReady', seatIndex: 0 }), { type: 'advanceEpoch' });
}

describe('Hard triage', () => {
    it('puts a different wallet at immediate risk across seeds, but a lossless solo path always fits', () => {
        const first = new Set<string>();
        for (let seed = 0; seed < 64; seed++) {
            let state = createCoopState({ seed, difficulty: 'hard', seats });
            const order = [...state.wallets].sort((a, b) => a.exposure - b.exposure);
            first.add(order[0]!.id);
            expect(order[0]!.exposure).toBe(1);
            for (const wallet of order) {
                state = migrate(state, wallet.id);
                if (state.phase === 'planning') state = ready(state);
            }
            expect(state.phase).toBe('won');
            expect(state.runReview?.migratedRatio).toBe(1);
            expect(state.runScore?.speed).toBe(100);
        }
        expect(first.size).toBe(5);
    });

    it('makes ignoring the first deadline costly even at one migration per epoch', () => {
        const state = createCoopState({ seed: 42, difficulty: 'hard', seats });
        const delayed = ready(migrate(state, state.wallets.find(w => w.exposure > 1)!.id));
        expect(delayed.log.filter(e => e.kind === 'shor-loss')).toHaveLength(1);
        expect(state.wallets.every(w => w.value === w.startingValue)).toBe(true);
    });

    it('teaches the same triage in the AI demo, even when the best fit costs too much', () => {
        for (let seed = 0; seed < 64; seed++) {
            const initial = createFourAiGame(seed, 'hard');
            const end = playFullAiGame(initial);
            expect(end.wallets.find(w => w.exposure === 1)?.migratedAtEpoch).toBe(0);
            expect(end.runReview?.migratedRatio).toBe(1);
        }
    });
});

describe('migration accounting', () => {
    it('does not reroll the event deck when teammates ping or change their minds', () => {
        for (let seed = 0; seed < 12; seed++) {
            const start = createCoopState({ seed, seats, difficulty: 'standard' });
            const ping = reduce(start, { type: 'ping', seatIndex: 0, kind: 'need-boost' });
            const staged = reduce(ping, { type: 'chooseScheme', seatIndex: 0, walletId: 'w0', scheme: 'falcon' });
            const cleared = reduce(staged, { type: 'chooseScheme', seatIndex: 0, walletId: 'w0', scheme: null });
            const events = (s: CoopState) => ready(s).log.filter(e => e.epoch === 1);
            expect(events(cleared)).toEqual(events(start));
        }
    });

    it.each(['easy', 'standard', 'hard'] as const)('honours the %s refill cap even on a fee spike', difficulty => {
        let spikes = 0;
        for (let seed = 0; seed < 32; seed++) {
            const state = createCoopState({ seed, seats, difficulty });
            const next = resolveEpoch(state);
            if (next.log.some(e => e.kind === 'fee-spike')) spikes++;
            expect(next.blockBytesRemaining).toBe(next.blockBytesPerEpoch * next.byteCarryMaxMultiple);
        }
        expect(spikes).toBeGreaterThan(0);
    });

    it('never loses more than the starting balance or reports a loss on an empty wallet', () => {
        let state = createCoopState({ seed: 7, seats, maxEpochs: 12, qDayThreshold: 12, difficulty: 'hard' });
        for (let i = 0; i < 12; i++) {
            const before = state;
            state = ready(state);
            for (const wallet of state.wallets) {
                expect(wallet.value + wallet.valueLostToExposure).toBe(wallet.startingValue);
            }
            expect(state.log.slice(before.log.length).filter(e => e.kind === 'shor-loss')).toHaveLength(
                before.wallets.filter(w => w.value > 0 && w.exposure <= state.quantumLevel).length
            );
        }
    });

    it.each([49, 50])('uses the same half-value goal for full migration and timeout (saved %i of 100)', saved => {
        const state = createCoopState({ seed: 1, seats, maxEpochs: 1 });
        for (const [i, wallet] of state.wallets.entries()) {
            wallet.startingValue = 20;
            wallet.value = i === 0 ? saved - 30 : i === 4 ? 0 : 10;
            wallet.valueLostToExposure = 20 - wallet.value;
        }
        const partial = state.wallets.slice(0, 4).reduce((s, wallet) => migrate(s, wallet.id), state);
        for (const end of [ready(partial), migrate(partial, 'w4')]) {
            expect(end.runReview?.migratedRatio).toBe(saved / 100);
            expect(end.phase).toBe(saved === 50 ? 'won' : 'lost');
            expect(Boolean(end.runScore)).toBe(saved === 50);
        }
    });

    it('stops awarding speed points at Q-Day even when maxEpochs is later', () => {
        const state = createCoopState({ seed: 42, difficulty: 'standard', seats });
        expect(computeSpeedScore({ ...state, epoch: state.qDayThreshold })).toBe(0);
    });
});
