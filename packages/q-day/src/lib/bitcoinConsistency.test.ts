import { describe, expect, it } from 'vitest';
import { BITCOIN_QUIZZES } from './campaign/quizzes';
import { SCHEME_CATALOG } from './components/catalog/schemeCatalog';
import { SCHEME_TIPS } from './coop/coopTooltipCopy';
import { bestSchemeForArchetype, migrationCostBytes } from './core/coop/fit';
import { COOP_SCHEMES } from './core/coop/types';
import { getWarningSign } from './core/coop/warnings';
import { REAL_SIZES, SHRINCS_FALLBACK_BYTES } from './core/sizes/realSizes';
import { MIGRATE_TUTORIAL_CARDS } from './tutorialContent';

describe('Bitcoin reference checks (sources in BITCOIN.md)', () => {
    it('keeps signature and public key sizes separate from TOY migration charges', () => {
        const sizes = REAL_SIZES.map(s => [s.schemeId, [s.signatureBytes, s.signatureBytesMax, s.publicKeyBytes]]);
        expect(Object.fromEntries(sizes)).toEqual({
            schnorr: [64, undefined, 32],
            'slh-dsa': [7856, undefined, 32],
            'ml-dsa': [2420, undefined, 1312],
            falcon: [666, undefined, 897],
            shrincs: [548, 4615, 48]
        });
        expect(SHRINCS_FALLBACK_BYTES).toBe(5777);
        expect(migrationCostBytes('shrincs')).toBe(3163);
    });

    it.each([
        ['P2WPKH', /broadcast.*before confirmation/i],
        ['Taproot', /output public key/i],
        ['draft BIP 360', /script tree/i],
        ['draft BIP 361', /lack the extra proof/i]
    ] as const)('the %s quiz rewards only the answer supported by the reference', (topic, answer) => {
        const quiz = BITCOIN_QUIZZES.find(q => q.prompt.includes(topic))!;
        const correct = quiz.choices.filter(choice => choice.correct);
        expect(correct).toHaveLength(1);
        expect(correct[0]!.label).toMatch(answer);
    });

    it('shows both draft signing paths consistently on the card, in help and on the board', () => {
        const card = SCHEME_CATALOG.find(s => s.schemeId === 'shrincs')!;
        for (const text of [
            card.summary,
            SCHEME_TIPS.shrincs,
            MIGRATE_TUTORIAL_CARDS.flatMap(c => c.content).join(' ')
        ]) {
            expect(text).toMatch(/draft/i);
            expect(text).toContain('548–4,615');
            expect(text).toContain('5,777');
            expect(text).toMatch(/stateless/i);
        }
    });

    it('distinguishes Taproot output keys, spend-time disclosure and proposals', () => {
        const taproot = getWarningSign('exposed-key-consolidation').body;
        expect(taproot).toMatch(/Taproot|P2TR/);
        expect(taproot).toMatch(/output key|output public key/i);
        expect(taproot).not.toMatch(/unexposed P2TR/i);
        expect(getWarningSign('mempool-front-running').body).toMatch(/P2WPKH/);
        expect(getWarningSign('emergency-soft-fork').body).toMatch(/draft BIP 360/i);
        expect(getWarningSign('burn-vs-freeze').body).toMatch(/draft BIP 361/i);
    });

    it.each([
        ['cold-vault', 'slh-dsa'],
        ['hardware-wallet', 'shrincs'],
        ['exchange-hot', 'ml-dsa'],
        ['lightning', 'falcon'],
        ['multisig-treasury', 'ml-dsa']
    ] as const)('matches the scheme guide for %s', (wallet, expected) => {
        expect(bestSchemeForArchetype(wallet, COOP_SCHEMES)).toBe(expected);
    });
});
