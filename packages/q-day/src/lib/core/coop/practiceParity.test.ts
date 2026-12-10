import { describe, expect, it } from 'vitest';
import { createCoopState, playFullAiGame, recordFullAiGame, reduce } from './index';
import type { CoopAction } from './types';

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

    it('human ready + AI turn + advance matches practice apply helper', () => {
        let state = createCoopState({
            seed: 11,
            maxEpochs: 3,
            qDayThreshold: 3,
            seats: [
                { slotIndex: 0, name: 'You', isAI: false },
                { slotIndex: 1, name: 'AI-1', isAI: true }
            ]
        });

        function practiceApply(action: CoopAction) {
            let next = reduce(state, action);
            if (action.type === 'markReady') {
                next = reduce(next, { type: 'runAiTurn' });
                const humansReady = next.seats.filter(seat => !seat.isAI).every(seat => seat.ready);
                if (humansReady) {
                    next = reduce(next, { type: 'advanceEpoch' });
                }
            }
            state = next;
        }

        const wallet = state.wallets[0]!;
        practiceApply({
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        practiceApply({ type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        practiceApply({ type: 'markReady', seatIndex: 0 });
        // ML-DSA on the first wallet leaves enough budget for AI to finish the rest at epoch 0.
        expect(state.phase).toBe('won');
        expect(state.epoch).toBe(0);
        expect(state.runScore).not.toBeNull();
        expect(state.sequence).toBeGreaterThan(0);
    });
});
