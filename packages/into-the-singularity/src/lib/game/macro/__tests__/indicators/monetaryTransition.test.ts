import { describe, expect, it } from 'vitest';
import {
    checkMonetaryStandardTransition,
    wouldTransitionToBitcoin
} from '../../macroIndicators';
import { createGameState, createMacroState } from '../helpers/macroTestUtils';

describe('checkMonetaryStandardTransition', () => {
    it('moves to transitional and resets fiat confidence when adoption reaches 25%', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 25,
            fiatConfidence: 70
        });

        checkMonetaryStandardTransition(macro, createGameState(macro));

        expect(macro.monetaryStandard).toBe('transitional');
        expect(macro.fiatConfidence).toBe(0);
    });

    it('moves to transitional on low confidence even when adoption is lower', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 18,
            fiatConfidence: 55
        });

        checkMonetaryStandardTransition(macro, createGameState(macro));

        expect(macro.monetaryStandard).toBe('transitional');
        expect(macro.fiatConfidence).toBe(55);
    });

    it('preserves bitcoin standard once a bitcoin-standard event sets it', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            bitcoinAdoption: 100,
            fiatConfidence: 0
        });

        checkMonetaryStandardTransition(macro, createGameState(macro));

        expect(macro.monetaryStandard).toBe('bitcoin');
    });
});

describe('wouldTransitionToBitcoin', () => {
    it('returns true for hard adoption and confidence thresholds', () => {
        expect(
            wouldTransitionToBitcoin(
                createMacroState({ bitcoinAdoption: 99, fiatConfidence: 50 })
            )
        ).toBe(true);

        expect(
            wouldTransitionToBitcoin(
                createMacroState({ bitcoinAdoption: 65, fiatConfidence: 35 })
            )
        ).toBe(true);
    });

    it('returns false below the bitcoin standard thresholds', () => {
        expect(
            wouldTransitionToBitcoin(
                createMacroState({ bitcoinAdoption: 50, fiatConfidence: 40 })
            )
        ).toBe(false);
    });
});
