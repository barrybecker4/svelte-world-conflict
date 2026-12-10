import { describe, expect, it } from 'vitest';
import { createCoopState, playFullAiGame, recordFullAiGame, reduce } from './index';
import { bestSchemeForArchetype } from './fit';
import { COOP_SCHEMES, type CoopAction, type CoopState } from './types';

function soloPracticeSeats() {
    return [{ slotIndex: 0, name: 'You', isAI: false }];
}

function practiceApply(state: CoopState, action: CoopAction): CoopState {
    let next = reduce(state, action);
    if (action.type === 'markReady') {
        next = reduce(next, { type: 'runAiTurn' });
        const humansReady = next.seats.filter(seat => !seat.isAI).every(seat => seat.ready);
        if (humansReady) {
            next = reduce(next, { type: 'advanceEpoch' });
        }
    }
    return next;
}

function migratedValueRatio(state: CoopState): number {
    const startingTotal = state.wallets.reduce(
        (sum, wallet) => sum + wallet.value + (wallet.valueLostToExposure ?? 0),
        0
    );
    const migratedValue = state.wallets
        .filter(wallet => wallet.migrated)
        .reduce((sum, wallet) => sum + wallet.value, 0);
    return startingTotal === 0 ? 0 : migratedValue / startingTotal;
}

describe('practice / offline parity', () => {
    it('recordFullAiGame produces intermediate frames and ends identically to playFullAiGame', () => {
        const initial = createCoopState({
            seed: 42,
            difficulty: 'standard',
            seats: [0, 1, 2, 3].map(slotIndex => ({
                slotIndex,
                name: `AI-${slotIndex}`,
                isAI: true
            }))
        });
        const frames = recordFullAiGame(initial);
        const direct = playFullAiGame(initial);
        expect(frames.length).toBeGreaterThan(2);
        expect(frames[0]?.state).toEqual(initial);
        expect(frames[frames.length - 1]?.state).toEqual(direct);
        expect(frames.every(frame => frame.caption.length > 0)).toBe(true);
    });

    it('recordFullAiGame captures one frame per AI action so demos can be stepped', () => {
        const initial = createCoopState({
            seed: 42,
            difficulty: 'standard',
            seats: [0, 1, 2, 3].map(slotIndex => ({
                slotIndex,
                name: `AI-${slotIndex}`,
                isAI: true
            }))
        });
        const frames = recordFullAiGame(initial);
        expect(frames.length).toBeGreaterThan(8);
        const staged = frames.some(frame =>
            frame.state.wallets.some(
                wallet => !wallet.migrated && wallet.chosenScheme && wallet.chosenScheme !== 'schnorr'
            )
        );
        expect(staged).toBe(true);
        expect(frames.some(frame => frame.caption.includes('stages'))).toBe(true);
        expect(frames.some(frame => frame.caption.includes('migrates'))).toBe(true);
    });

    it('same seed AI demo equals replaying collect+advance path', () => {
        const seed = 91;
        const a = playFullAiGame(
            createCoopState({
                seed,
                seats: [0, 1, 2, 3].map(slotIndex => ({
                    slotIndex,
                    name: `AI-${slotIndex}`,
                    isAI: true
                }))
            })
        );
        const b = playFullAiGame(
            createCoopState({
                seed,
                seats: [0, 1, 2, 3].map(slotIndex => ({
                    slotIndex,
                    name: `AI-${slotIndex}`,
                    isAI: true
                }))
            })
        );
        expect(a).toEqual(b);
        expect(a.phase === 'won' || a.phase === 'lost').toBe(true);
    });

    it('solo practice ready advances the epoch without AI finishing the board', () => {
        let state = createCoopState({
            seed: 11,
            difficulty: 'standard',
            seats: soloPracticeSeats()
        });
        expect(state.seats).toHaveLength(1);
        expect(state.seats[0]!.isAI).toBe(false);

        const wallet = state.wallets[0]!;
        state = practiceApply(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        state = practiceApply(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        state = practiceApply(state, { type: 'markReady', seatIndex: 0 });

        expect(state.phase).toBe('planning');
        expect(state.epoch).toBe(1);
        expect(state.wallets.filter(entry => entry.migrated)).toHaveLength(1);
        expect(state.sequence).toBeGreaterThan(0);
    });

    it('solo practice migrate-one then ready-spam does not end at 100% migrated value', () => {
        let state = createCoopState({
            seed: 42,
            difficulty: 'standard',
            seats: soloPracticeSeats()
        });
        const wallet = state.wallets[0]!;
        const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        state = practiceApply(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme,
            seatIndex: 0
        });
        state = practiceApply(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });

        let guard = 0;
        while (state.phase === 'planning' && guard < 20) {
            state = practiceApply(state, { type: 'markReady', seatIndex: 0 });
            guard += 1;
        }

        expect(state.phase === 'won' || state.phase === 'lost').toBe(true);
        expect(state.wallets.every(entry => entry.migrated)).toBe(false);
        expect(migratedValueRatio(state)).toBeLessThan(1);
        if (state.phase === 'won') {
            expect(state.runScore?.label).not.toBe('Textbook migration');
        } else {
            expect(state.runScore).toBeNull();
        }
    });

    it('solo practice can still win by migrating every wallet under the epoch cap', () => {
        let state = createCoopState({
            seed: 42,
            difficulty: 'standard',
            seats: soloPracticeSeats()
        });

        let guard = 0;
        while (state.phase === 'planning' && guard < 20) {
            for (const wallet of state.wallets) {
                if (wallet.migrated) continue;
                if (state.migrationsPerEpoch !== null && state.migrationsThisEpoch >= state.migrationsPerEpoch) {
                    break;
                }
                const scheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
                state = practiceApply(state, {
                    type: 'chooseScheme',
                    walletId: wallet.id,
                    scheme,
                    seatIndex: 0
                });
                state = practiceApply(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
                if (state.phase !== 'planning') break;
            }
            if (state.phase === 'planning') {
                state = practiceApply(state, { type: 'markReady', seatIndex: 0 });
            }
            guard += 1;
        }

        expect(state.phase).toBe('won');
        expect(state.wallets.every(entry => entry.migrated)).toBe(true);
        expect(migratedValueRatio(state)).toBe(1);
        expect(state.runScore).not.toBeNull();
        expect(state.runScore!.total).toBeGreaterThan(0);
    });
});
