import type { SchemeId } from '../types';

/** Reference bytes, not transaction weights. Sources and draft versions: BITCOIN.md. */
export interface RealSizeEntry {
    schemeId: SchemeId | 'schnorr';
    label: string;
    signatureBytes: number;
    signatureBytesMax?: number;
    publicKeyBytes: number;
    note: string;
}

export const SHRINCS_FALLBACK_BYTES = 5777;
const shrincsSizes = { signatureBytes: 548, signatureBytesMax: 4615, publicKeyBytes: 48 };
export const SHRINCS_SIZE_NOTE = `Draft BIP 363: stateful ${shrincsSizes.signatureBytes}–${shrincsSizes.signatureBytesMax.toLocaleString('en-US')} B or stateless ${SHRINCS_FALLBACK_BYTES.toLocaleString('en-US')} B with the same ${shrincsSizes.publicKeyBytes} B public key.`;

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
        label: 'SHRINCS (draft BIP 363)',
        ...shrincsSizes,
        note: SHRINCS_SIZE_NOTE
    }
];
