import { describe, it, expect } from 'vitest';
import {
    hybridAnchorScoreFromPolicyLedger,
    resolveBtcGradualRegimeFromPolicyLedger
} from '../btcGradualRegimeFromPolicyLedger';
import { createMacroState } from './helpers/macroTestUtils';
import type { MacroState } from '$lib/game/types';

function withLedger(ledger: Record<string, 'yes' | 'no'>): MacroState {
    return createMacroState({
        policyOutcomeLedger: new Map(Object.entries(ledger))
    });
}

describe('hybridAnchorScoreFromPolicyLedger', () => {
    it('leans hybrid when public obligations stay fiat-denominated', () => {
        const s = hybridAnchorScoreFromPolicyLedger(
            withLedger({
                btc_public_obligations_btc: 'no',
                btc_public_sector_holdings: 'no',
                btc_self_custody_tax_regime: 'yes'
            })
        );
        expect(s).toBeGreaterThan(2);
    });

    it('leans scheduled full when governments mandate public BTC and BTC tax wages', () => {
        const s = hybridAnchorScoreFromPolicyLedger(
            withLedger({
                btc_public_obligations_btc: 'yes',
                btc_public_sector_holdings: 'yes',
                ubi_btc_levy_vs_fiat_tax: 'yes'
            })
        );
        expect(s).toBeLessThan(-1);
    });
});

describe('resolveBtcGradualRegimeFromPolicyLedger', () => {
    it('respects rng band around the threshold', () => {
        const leanHybrid = withLedger({
            btc_public_obligations_btc: 'no',
            btc_public_sector_holdings: 'no',
            btc_self_custody_tax_regime: 'yes',
            strict_crypto_regulation: 'yes'
        });
        expect(resolveBtcGradualRegimeFromPolicyLedger(leanHybrid, () => 1)).toBe('hybrid_permanent');

        const leanFull = withLedger({
            btc_public_obligations_btc: 'yes',
            btc_public_sector_holdings: 'yes'
        });
        expect(resolveBtcGradualRegimeFromPolicyLedger(leanFull, () => 0)).toBe('scheduled_full');
    });
});
