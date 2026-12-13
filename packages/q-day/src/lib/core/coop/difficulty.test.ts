import { describe, expect, it } from 'vitest';
import { createCoopState, minExposureForPace } from './createGame';
import { earliestFullMigrationEpoch, getDifficultyPreset } from './difficulty';
import { reduce } from './reducer';
import { computeRunScore } from './score';
import { bestSchemeForArchetype, migrationCostBytes } from './fit';
import { COOP_SCHEMES } from './types';

describe('difficulty presets', () => {
    it('defaults createCoopState to Easy (uncapped)', () => {
        const state = createCoopState({
            seed: 1,
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        expect(state.difficulty).toBe('easy');
        expect(state.migrationsPerEpoch).toBeNull();
        expect(state.blockBytesPerEpoch).toBe(12_000);
        expect(getDifficultyPreset(state.difficulty).label).toBe('Easy');
    });

    it('Standard caps at 1 migration and rejects a second in the same epoch', () => {
        let state = createCoopState({
            seed: 5,
            difficulty: 'standard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        expect(state.migrationsPerEpoch).toBe(1);
        expect(state.blockBytesPerEpoch).toBe(7_000);
        expect(state.qDayThreshold).toBe(6);
        expect(state.healthCostThreshold).toBe(80);

        const wallet = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets[0]!.migrated).toBe(true);
        expect(state.migrationsThisEpoch).toBe(1);

        const second = state.wallets[1]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: second.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        const before = state.sequence;
        state = reduce(state, { type: 'migrate', walletId: second.id, seatIndex: 0 });
        expect(state.wallets[1]!.migrated).toBe(false);
        expect(state.sequence).toBe(before);
        expect(state.phase).toBe('planning');
    });

    it('Standard cannot finish a cheap all-wallet dump at epoch 0', () => {
        let state = createCoopState({
            seed: 9,
            difficulty: 'standard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = { ...state, blockBytesRemaining: 50_000 };
        for (const wallet of state.wallets) {
            state = reduce(state, {
                type: 'chooseScheme',
                walletId: wallet.id,
                scheme: 'falcon',
                seatIndex: 0
            });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.wallets.filter(w => w.migrated)).toHaveLength(1);
        expect(state.phase).toBe('planning');
        expect(state.epoch).toBe(0);
    });

    it('Standard earliest full migration is epoch 4 with five wallets', () => {
        expect(earliestFullMigrationEpoch(5, 1)).toBe(4);
    });

    it('floors Standard wallet exposure so an on-pace full migration beats Shor loss', () => {
        expect(minExposureForPace(5, 1, 1)).toBe(5);
        const state = createCoopState({
            seed: 42,
            difficulty: 'standard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        const earliest = earliestFullMigrationEpoch(state.wallets.length, state.migrationsPerEpoch);
        expect(state.wallets.every(wallet => wallet.exposure > earliest)).toBe(true);
    });

    it('keeps Easy exposure at the preset base when migrations are uncapped', () => {
        expect(minExposureForPace(5, null, 3)).toBe(3);
        const state = createCoopState({
            seed: 42,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        expect(state.wallets.every(wallet => wallet.exposure >= 3 && wallet.exposure <= 6)).toBe(true);
    });

    it('Easy still allows a first-epoch full migration when bytes allow', () => {
        let state = createCoopState({
            seed: 3,
            difficulty: 'easy',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = { ...state, blockBytesRemaining: 20_000 };
        for (const wallet of state.wallets) {
            const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
            state = reduce(state, {
                type: 'chooseScheme',
                walletId: wallet.id,
                scheme,
                seatIndex: 0
            });
            state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        }
        expect(state.phase).toBe('won');
        expect(state.epoch).toBe(0);
        expect(state.runScore?.speed).toBe(100);
    });

    it('carries unused bytes into the next epoch on Standard (SLH-DSA affordable)', () => {
        let state = createCoopState({
            seed: 11,
            difficulty: 'standard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        // Spend nothing; advance once — leftover + refill should exceed SLH-DSA cost.
        state = reduce(state, { type: 'markReady', seatIndex: 0 });
        state = reduce(state, { type: 'advanceEpoch' });
        expect(state.blockBytesRemaining).toBeGreaterThanOrEqual(migrationCostBytes('slh-dsa'));
        expect(state.blockBytesRemaining).toBeLessThanOrEqual(state.blockBytesPerEpoch * 2);

        const cold = state.wallets.find(w => w.archetype === 'cold-vault')!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: cold.id,
            scheme: 'slh-dsa',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: cold.id, seatIndex: 0 });
        expect(cold.id && state.wallets.find(w => w.id === cold.id)!.migrated).toBe(true);
    });

    it('speed reaches 100 when finishing at the earliest capped epoch', () => {
        expect(earliestFullMigrationEpoch(5, 1)).toBe(4);
        let state = createCoopState({
            seed: 2,
            difficulty: 'standard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        state = {
            ...state,
            epoch: 4,
            wallets: state.wallets.map(w => {
                const scheme = bestSchemeForArchetype(w.archetype, COOP_SCHEMES);
                return {
                    ...w,
                    scheme,
                    migrated: true,
                    chosenScheme: scheme,
                    migratedAtEpoch: 4,
                    bytesSpent: migrationCostBytes(scheme)
                };
            }),
            totalBytesSpent: state.wallets.reduce(
                (sum, w) => sum + migrationCostBytes(bestSchemeForArchetype(w.archetype, COOP_SCHEMES)),
                0
            )
        };
        const score = computeRunScore(state);
        expect(score.speed).toBe(100);
    });

    it('Hard allows only one migration per epoch and uses leaner bytes', () => {
        let state = createCoopState({
            seed: 4,
            difficulty: 'hard',
            seats: [{ slotIndex: 0, name: 'You', isAI: false }]
        });
        expect(state.migrationsPerEpoch).toBe(1);
        expect(state.maxEpochs).toBe(6);
        expect(state.blockBytesPerEpoch).toBe(5_500);
        expect(state.qDayThreshold).toBe(5);
        const first = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: first.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: first.id, seatIndex: 0 });
        expect(state.wallets[0]!.migrated).toBe(true);

        const second = state.wallets[1]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: second.id,
            scheme: 'falcon',
            seatIndex: 0
        });
        state = reduce(state, { type: 'migrate', walletId: second.id, seatIndex: 0 });
        expect(state.wallets[1]!.migrated).toBe(false);
    });
});
