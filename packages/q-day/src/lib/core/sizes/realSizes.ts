import type { SchemeId } from '../types';

/**
 * Display-only real-world size figures.
 * SHRINCS: current draft BIP (SHRINCS.md, 2026) — PK 48 B, stateful 548–4619 B, fallback 5777 B.
 * Earlier Blockstream posts cited ~324 B for first stateful sig under older params; not current.
 */
export interface RealSizeEntry {
    schemeId: SchemeId | 'schnorr';
    label: string;
    signatureBytes: number;
    signatureBytesMax?: number;
    publicKeyBytes: number;
    note: string;
}

export const REAL_SIZES: RealSizeEntry[] = [
    {
        schemeId: 'schnorr',
        label: 'Schnorr (BIP340)',
        signatureBytes: 64,
        publicKeyBytes: 32,
        note: 'Baseline classical signature'
    },
    {
        schemeId: 'ml-dsa',
        label: 'ML-DSA-44',
        signatureBytes: 2420,
        publicKeyBytes: 1312,
        note: 'FIPS 204'
    },
    {
        schemeId: 'falcon',
        label: 'Falcon-512',
        signatureBytes: 666,
        publicKeyBytes: 897,
        note: 'FN-DSA approximate compressed size'
    },
    {
        schemeId: 'slh-dsa',
        label: 'SLH-DSA-128s',
        signatureBytes: 7856,
        publicKeyBytes: 32,
        note: 'FIPS 205'
    },
    {
        schemeId: 'shrincs',
        label: 'SHRINCS (draft BIP)',
        signatureBytes: 548,
        signatureBytesMax: 4619,
        publicKeyBytes: 48,
        note: 'Stateful range; fallback 5777 B (draft BIP 2026)'
    }
];

export const SHRINCS_FALLBACK_BYTES = 5777;
