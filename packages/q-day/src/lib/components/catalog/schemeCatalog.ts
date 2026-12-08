import type { SchemeId } from '#lib/core/index.js';
import {
    falconScheme,
    mlDsaScheme,
    schnorrScheme,
    shrincsScheme,
    slhDsaScheme,
    type ToySignatureScheme
} from '#lib/core/index.js';

export interface SchemeCardCopy {
    schemeId: SchemeId;
    title: string;
    pictureLabel: string;
    strengths: [string, string, string];
    risks: [string, string, string];
    scheme: ToySignatureScheme<unknown, unknown, unknown>;
}

export const SCHEME_CATALOG: SchemeCardCopy[] = [
    {
        schemeId: 'schnorr',
        title: 'Schnorr (today)',
        pictureLabel: 'Tiny discrete-log vault',
        strengths: ['Tiny signatures and keys', 'Fast to verify', 'Everyone already uses it'],
        risks: ['Quantum (Shor) breaks it', 'Secret is one number', 'No migration path alone'],
        scheme: schnorrScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'slh-dsa',
        title: 'SLH-DSA',
        pictureLabel: 'Hash tree of one-time keys',
        strengths: ['Only needs a hash', 'Conservative security story', 'Stateless'],
        risks: ['Huge signatures', 'Slow to sign', 'Toy capacity can collide'],
        scheme: slhDsaScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'shrincs',
        title: 'SHRINCS',
        pictureLabel: 'Ticket book + fallback',
        strengths: ['Smaller stateful signatures', 'Fallback if state is lost', 'Hash-based'],
        risks: ['Must track ticket state', 'Naive restore enables reuse', 'Fallback is large'],
        scheme: shrincsScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'ml-dsa',
        title: 'ML-DSA',
        pictureLabel: 'Lattice with rejection',
        strengths: ['NIST standard (FIPS 204)', 'No state to lose', 'Rejection hides the secret'],
        risks: ['Larger than Schnorr', 'Rejection off leaks via averaging', 'Toy is 2D on purpose'],
        scheme: mlDsaScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'falcon',
        title: 'Falcon',
        pictureLabel: 'Short lattice vectors',
        strengths: ['Compact signatures', 'Fast verify', 'Good basis keeps norms small'],
        risks: ['Complex to implement', 'Public basis is weak', 'Dimension dial hides real cost'],
        scheme: falconScheme as ToySignatureScheme<unknown, unknown, unknown>
    }
];
