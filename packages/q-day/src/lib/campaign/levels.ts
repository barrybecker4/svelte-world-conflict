import { schemeDisplayName, type SchemeId } from '../core/index.js';
import type { AttackerId } from '../core/attackers/types.js';

export type LevelId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface LevelDefinition {
    id: LevelId;
    title: string;
    schemeId: SchemeId;
    attackers: AttackerId[];
    takeaway: string;
    intro: string;
    taskHint: string;
    tradeOff: string;
}

export const LEVELS: LevelDefinition[] = [
    {
        id: 0,
        title: 'The Problem',
        schemeId: 'schnorr',
        attackers: ['shor'],
        takeaway: 'Why we need new signatures.',
        intro: 'A fresh Bitcoin Taproot payment already shows a public key. Sign a TOY message, then see why that matters if a powerful enough quantum computer arrives.',
        taskHint: 'Sign a message with the toy Schnorr key, then run Shor.',
        tradeOff:
            'Schnorr is compact. The TOY imagines a machine powerful enough to forge a spend, not a prediction of when one will exist.'
    },
    {
        id: 1,
        title: 'The Hash Ladder',
        schemeId: 'slh-dsa',
        attackers: ['brute-force', 'reuse'],
        takeaway: 'One-time keys and the checksum.',
        intro: 'Hash ladders (WOTS) reveal rungs when you sign. Attackers can only climb up — unless you reuse a ladder.',
        taskHint: 'Set the rungs for a 4-bit message, then try forging after a second signature.',
        tradeOff: 'Simple hash security story; each ladder is one-time.'
    },
    {
        id: 2,
        title: 'The Merkle Tower',
        schemeId: 'slh-dsa',
        attackers: ['reuse'],
        takeaway: 'Many signatures from one public key.',
        intro: 'A Merkle tree turns many one-time leaves into one public root. Click a leaf and study its authentication path.',
        taskHint: 'Sign with a leaf and confirm the auth-path siblings.',
        tradeOff: 'One public root, many leaves — but reusing a leaf is dangerous.'
    },
    {
        id: 3,
        title: 'The Stateless Library',
        schemeId: 'slh-dsa',
        attackers: ['reuse'],
        takeaway: 'Stateless, big signatures, tiny keys.',
        intro: `${schemeDisplayName('slh-dsa')} picks leaves from the message — no ticket counter. Toy capacity is tiny, so collisions appear fast.`,
        taskHint: 'Sign several messages and watch the collision meter.',
        tradeOff: 'No state to lose; signatures are large and capacity is finite in the toy.'
    },
    {
        id: 4,
        title: 'The Ticket Book',
        schemeId: 'shrincs',
        attackers: ['reuse'],
        takeaway: 'Small signatures but state risk, with a graceful fallback.',
        intro: 'Draft SHRINCS offers two paths: track one-time tickets for smaller signatures, or sign without a counter. What happens if you restore an old backup?',
        taskHint: 'Spend tickets, then compare naive vs careful restore.',
        tradeOff: 'Stateful path is compact; careful restore avoids reuse, naive restore does not.'
    },
    {
        id: 5,
        title: 'The Dartboard',
        schemeId: 'ml-dsa',
        attackers: ['averaging'],
        takeaway: 'Why rejection sampling exists; medium size, fast.',
        intro: `${schemeDisplayName('ml-dsa')} hides the secret by rejecting leaky responses. Toggle rejection and watch averaging.`,
        taskHint: 'Compare averaging with rejection on vs off.',
        tradeOff: 'Rejection sampling costs retries but stops the averaging leak.'
    },
    {
        id: 6,
        title: 'The Locksmith',
        schemeId: 'falcon',
        attackers: ['lattice-reduction'],
        takeaway: 'Smallest lattice signatures, delicate sampler.',
        intro: `${schemeDisplayName('falcon')} signs with short lattice vectors from a good secret basis. The public basis is weak on purpose in the toy.`,
        taskHint: 'Compare good vs public basis clouds; note Gaussian sampling.',
        tradeOff: 'Compact signatures; implementation and sampling quality matter.'
    },
    {
        id: 7,
        title: 'Compare and Choose',
        schemeId: 'schnorr',
        attackers: ['grover'],
        takeaway: 'No silver bullet; trade-offs.',
        intro: 'Match each fictional wallet to its priorities. These TOY choices are not Bitcoin upgrades you can switch on today.',
        taskHint: 'Assign each scenario to a scheme using size bars as a hint.',
        tradeOff: 'Size, state, and quantum story all compete.'
    }
];

export function getLevel(id: number): LevelDefinition | undefined {
    return LEVELS.find(level => level.id === id);
}

export function isLevelId(value: number): value is LevelId {
    return Number.isInteger(value) && value >= 0 && value <= 7;
}
