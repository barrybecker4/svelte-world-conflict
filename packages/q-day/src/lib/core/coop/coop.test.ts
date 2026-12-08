import { describe, expect, it } from 'vitest';
import { createFourAiGame } from './createGame';
import { scoreFit, bestSchemeForArchetype } from './fit';
import { playFullAiGame, reduce } from './reducer';
import { COOP_SCHEMES } from './types';

describe('coop fit', () => {
    it('prefers PQ schemes over schnorr for cold vault', () => {
        const schnorr = scoreFit('cold-vault', 'schnorr').total;
        const slh = scoreFit('cold-vault', 'slh-dsa').total;
        expect(slh).toBeGreaterThan(schnorr);
        expect(bestSchemeForArchetype('cold-vault', COOP_SCHEMES)).toBe('slh-dsa');
    });
});

describe('coop reducer', () => {
    it('8-epoch 4-AI game always terminates', () => {
        for (let seed = 1; seed <= 12; seed++) {
            const final = playFullAiGame(createFourAiGame(seed));
            expect(['won', 'lost']).toContain(final.phase);
            expect(final.epoch).toBeGreaterThan(0);
            expect(final.epoch).toBeLessThanOrEqual(final.maxEpochs);
        }
    });

    it('same seed yields identical traces', () => {
        const a = playFullAiGame(createFourAiGame(42));
        const b = playFullAiGame(createFourAiGame(42));
        expect(a).toEqual(b);
    });

    it('chooseScheme + migrate spends block budget', () => {
        let state = createFourAiGame(7);
        const wallet = state.wallets[0]!;
        state = reduce(state, {
            type: 'chooseScheme',
            walletId: wallet.id,
            scheme: 'ml-dsa',
            seatIndex: 0
        });
        const before = state.blockBytesRemaining;
        state = reduce(state, { type: 'migrate', walletId: wallet.id, seatIndex: 0 });
        expect(state.wallets[0]!.migrated).toBe(true);
        expect(state.blockBytesRemaining).toBeLessThan(before);
    });
});
