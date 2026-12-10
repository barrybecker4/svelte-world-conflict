import { REAL_SIZES, SHRINCS_FALLBACK_BYTES } from '../sizes/realSizes';
import type { SchemeId } from '../types';
import type { Archetype, FitBreakdown } from './types';

function sizeEntry(schemeId: SchemeId) {
    return REAL_SIZES.find(entry => entry.schemeId === schemeId) ?? REAL_SIZES[0]!;
}

function scoreFromBytes(bytes: number, softMax: number): number {
    const ratio = Math.min(1, bytes / softMax);
    return Math.round((1 - ratio) * 100);
}

/** Higher is better fit for the archetype. */
export function scoreFit(archetype: Archetype, schemeId: SchemeId): FitBreakdown {
    const entry = sizeEntry(schemeId);
    const sigBytes = entry.signatureBytesMax ?? entry.signatureBytes;
    const pkBytes = entry.publicKeyBytes;

    const signatureSize = scoreFromBytes(sigBytes, 8000);
    const keySize = scoreFromBytes(pkBytes, 1500);
    const stateRisk = schemeId === 'shrincs' ? 40 : 90;
    const implementationRisk = schemeId === 'falcon' ? 55 : schemeId === 'ml-dsa' ? 75 : 85;
    const quantumSafety = schemeId === 'schnorr' ? 10 : 90;

    let total = Math.round((signatureSize + keySize + stateRisk + implementationRisk + quantumSafety) / 5);

    if (archetype === 'cold-vault' && schemeId === 'slh-dsa') total += 15;
    if (archetype === 'hardware-wallet' && schemeId === 'shrincs') total += 12;
    if (archetype === 'exchange-hot' && schemeId === 'ml-dsa') total += 15;
    if (archetype === 'lightning' && schemeId === 'falcon') total += 15;
    if (archetype === 'multisig-treasury' && schemeId === 'ml-dsa') total += 10;
    if (archetype !== 'cold-vault' && schemeId === 'slh-dsa') total -= 10;
    if (schemeId === 'schnorr') total = Math.min(total, 35);
    if (schemeId === 'shrincs' && archetype === 'exchange-hot') total -= 8;

    total = Math.max(0, Math.min(100, total));

    return {
        walletId: '',
        schemeId,
        total,
        parts: {
            signatureSize,
            keySize,
            stateRisk,
            implementationRisk,
            quantumSafety
        }
    };
}

export function migrationCostBytes(schemeId: SchemeId): number {
    const entry = sizeEntry(schemeId);
    if (schemeId === 'shrincs') return Math.round((entry.signatureBytes + SHRINCS_FALLBACK_BYTES) / 2);
    return entry.signatureBytes;
}

/**
 * Effective migration cost for the current board.
 * Hard difficulty inflates cost when scheme health is below the threshold.
 */
export function effectiveMigrationCostBytes(
    schemeId: SchemeId,
    schemeHealth: number,
    healthCostThreshold: number | null
): number {
    const base = migrationCostBytes(schemeId);
    if (healthCostThreshold === null || schemeHealth >= healthCostThreshold) return base;
    const deficit = healthCostThreshold - schemeHealth;
    const inflate = 1 + deficit / 100;
    return Math.round(base * inflate);
}

export function bestSchemeForArchetype(archetype: Archetype, schemes: SchemeId[]): SchemeId {
    let best: SchemeId = schemes[0]!;
    let bestScore = -1;
    for (const schemeId of schemes) {
        if (schemeId === 'schnorr') continue;
        const scored = scoreFit(archetype, schemeId);
        if (scored.total > bestScore) {
            bestScore = scored.total;
            best = schemeId;
        }
    }
    return best;
}
