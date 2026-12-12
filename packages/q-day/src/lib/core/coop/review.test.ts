import { describe, expect, it } from 'vitest';
import { createCoopState } from './createGame';
import { reduce } from './reducer';
import { buildRunReview } from './review';
import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import { COOP_SCHEMES } from './types';

describe('buildRunReview', () => {
    it('names a better scheme and fit gap for a soft migration', () => {
        let state = createCoopState({
            seed: 1,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = { ...state, blockBytesRemaining: 50_000 };
        // Migrate cold vault to falcon (soft) and the rest optimally.
        for (const wallet of state.wallets) {
            const scheme =
                wallet.archetype === 'cold-vault'
                    ? ('falcon' as const)
                    : bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
            state = reduce(state, {
                type: 'chooseScheme',
                walletId: wallet.id,
                scheme,
                seatIndex: 0
            });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.phase).toBe('won');
        expect(state.runReview).not.toBeNull();
        const cold = state.runReview!.wallets.find(w => w.archetype === 'cold-vault')!;
        expect(cold.betterScheme).toBe('slh-dsa');
        expect(cold.fitGap).toBeGreaterThan(0);
        expect(cold.verdict).toMatch(/slh-dsa/i);
        expect(state.runReview!.credit.some(line => line.kind === 'fit' && line.lost > 0)).toBe(true);
        expect(state.runReview!.lessons.some(l => /Cold vault/i.test(l))).toBe(true);
    });

    it('produces wallet and exposure findings on a loss', () => {
        let state = createCoopState({
            seed: 3,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 2,
            qDayThreshold: 2
        });
        for (let i = 0; i < 4 && state.phase === 'planning'; i++) {
            state = reduce(state, { type: 'markReady', seatIndex: 0 });
            state = reduce(state, { type: 'advanceEpoch' });
        }
        expect(state.phase).toBe('lost');
        expect(state.runScore).toBeNull();
        expect(state.runReview).not.toBeNull();
        expect(state.runReview!.wallets.every(w => !w.migrated)).toBe(true);
        expect(state.runReview!.credit.some(line => line.kind === 'unmigrated')).toBe(true);
        expect(state.runReview!.lessons.length).toBeGreaterThan(0);
    });

    it('tracks bytesSpent and migratedAtEpoch on wallets', () => {
        let state = createCoopState({
            seed: 7,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        // Avoid Hardware Lead discount so bytes match the base scheme cost.
        state = {
            ...state,
            seats: state.seats.map(seat => (seat.slotIndex === 0 ? { ...seat, role: 'wallet-owner' as const } : seat))
        };
        const wallet = state.wallets[0]!;
        const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme,
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        const migrated = state.wallets[0]!;
        expect(migrated.migratedAtEpoch).toBe(0);
        expect(migrated.bytesSpent).toBe(migrationCostBytes(scheme));
        expect(migrated.startingValue).toBeGreaterThan(0);
    });

    it('buildRunReview works from a finished state without mutating', () => {
        let state = createCoopState({
            seed: 8,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }],
            maxEpochs: 1,
            qDayThreshold: 1
        });
        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        state = reduce(state, { type: 'advanceEpoch' });
        const review = buildRunReview(state);
        expect(review.wallets).toHaveLength(5);
        expect(review.difficulty).toBe('easy');
    });

    it('counts quantum exposure losses against migratedRatio and score credit', () => {
        let state = createCoopState({
            seed: 42,
            difficulty: 'hard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = {
            ...state,
            blockBytesRemaining: 50_000,
            migrationsPerEpoch: null,
            wallets: state.wallets.map((w, i) =>
                i === 0
                    ? {
                          ...w,
                          value: Math.max(0, w.value - 20),
                          valueLostToExposure: 20
                      }
                    : w
            )
        };
        for (const wallet of state.wallets) {
            const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
            state = reduce(state, { type: 'chooseScheme', walletId: wallet.id, scheme, seatIndex: 0 });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.phase).toBe('won');
        expect(state.runReview!.migratedRatio).toBeLessThan(1);
        const exposureLine = state.runReview!.credit.find(line => line.kind === 'exposure')!;
        expect(exposureLine.lost).toBe(state.runScore!.exposurePenalty);
        expect(state.runScore!.tier).not.toBe('textbook');
    });
});
