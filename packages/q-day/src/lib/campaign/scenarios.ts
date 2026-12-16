import { schemeDisplayName, type SchemeId } from '../core/index.js';

export interface WalletScenario {
    id: string;
    title: string;
    prompt: string;
    correctSchemeId: SchemeId;
    rationale: string;
}

/** Level 7 matching: wallet need → scheme. */
export const WALLET_SCENARIOS: WalletScenario[] = [
    {
        id: 'cold-storage',
        title: 'Cold storage vault',
        prompt: 'Rarely signs; wants the most conservative hash-only story and can tolerate huge signatures.',
        correctSchemeId: 'slh-dsa',
        rationale: `${schemeDisplayName('slh-dsa')} is hash-based and stateless; size is the cost.`
    },
    {
        id: 'mobile-wallet',
        title: 'Mobile wallet',
        prompt: 'Signs often on a phone; wants compact signatures and can keep careful device state.',
        correctSchemeId: 'shrincs',
        rationale: 'SHRINCS stateful tickets are small if state is handled carefully.'
    },
    {
        id: 'exchange-hot',
        title: 'Exchange hot wallet',
        prompt: 'High volume, no appetite for lost-state drama; medium-size lattice signatures are fine.',
        correctSchemeId: 'ml-dsa',
        rationale: `${schemeDisplayName('ml-dsa')} is stateless with solid NIST standardization.`
    },
    {
        id: 'bandwidth',
        title: 'Bandwidth-tight link',
        prompt: 'Needs the smallest lattice-style signatures and can run a careful sampler.',
        correctSchemeId: 'falcon',
        rationale: `${schemeDisplayName('falcon')} targets compact signatures when implementation quality is high.`
    },
    {
        id: 'legacy',
        title: 'Legacy today',
        prompt: 'Still on classical signatures until migration day — knows quantum is the risk.',
        correctSchemeId: 'schnorr',
        rationale: 'Schnorr/ECDSA is today’s baseline; Level 0 showed why migration matters.'
    }
];
