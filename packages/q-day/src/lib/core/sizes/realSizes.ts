import type { SchemeId } from '../types';

/**
 * Display-only real-world size figures.
 * Verified refs (sig / pk): Schnorr 64/32 (BIP-340); SLH-DSA-128s 7856/32 (FIPS 205);
 * ML-DSA-44 2420/1312 (FIPS 204); Falcon-512 666/897 (FIPS 206 unpublished);
 * SHRINCS stateful 548–4619, fallback 5777, pk 48 (draft BIP; figures may change).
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
        label: 'Schnorr (BIP-340)',
        signatureBytes: 64,
        publicKeyBytes: 32,
        note: 'Baseline classical; ~123× smaller sig than SLH-DSA-128s'
    },
    {
        schemeId: 'ml-dsa',
        label: 'ML-DSA-44 (Dilithium)',
        signatureBytes: 2420,
        publicKeyBytes: 1312,
        note: 'FIPS 204 Table 2 (NIST Category 2). Dilithium is the earlier name for ML-DSA.'
    },
    {
        schemeId: 'falcon',
        label: 'Falcon-512 (FN-DSA)',
        signatureBytes: 666,
        publicKeyBytes: 897,
        note: 'Padded. Falcon is the common name; FN-DSA / FIPS 206 is unpublished.'
    },
    {
        schemeId: 'slh-dsa',
        label: 'SLH-DSA-128s (SPHINCS+)',
        signatureBytes: 7856,
        publicKeyBytes: 32,
        note: 'FIPS 205 Table 2. SPHINCS+ is the earlier name for SLH-DSA.'
    },
    {
        schemeId: 'shrincs',
        label: 'SHRINCS (draft BIP)',
        signatureBytes: 548,
        signatureBytesMax: 4619,
        publicKeyBytes: 48,
        note: 'Stateful 548–4,619 B; fallback 5,777 B (draft may change)'
    }
];

export const SHRINCS_FALLBACK_BYTES = 5777;
