import { schemeDisplayName } from '../displayNames';
import { earliestFullMigrationEpoch, getDifficultyPreset } from './difficulty';
import { bestSchemeForArchetype, migrationCostBytes, scoreFit } from './fit';
import { computeExposurePenalty, computeRunScore, computeSpeedScore } from './score';
import { COOP_SCHEMES, type CoopState, type CreditLine, type RunReview, type WalletReview } from './types';

function walletVerdict(review: Omit<WalletReview, 'verdict'>): string {
    const used = schemeDisplayName(review.schemeUsed);
    const better = schemeDisplayName(review.betterScheme);
    if (!review.migrated) {
        if (review.valueLostToExposure > 0) {
            return `Still on Schnorr; lost ${review.valueLostToExposure} to exposure. Prefer ${better}.`;
        }
        return `Still on Schnorr. Prefer ${better} next time.`;
    }
    if (review.fitGap >= 10) {
        return `Migrated to ${used}; ${better} fits better (−${review.fitGap} fit).`;
    }
    if (review.bytesSpent > review.optimalBytes) {
        return `Good fit, but spent ${review.bytesSpent - review.optimalBytes} extra bytes vs ${better}.`;
    }
    return `Solid match with ${used}.`;
}

function buildWalletReviews(state: CoopState): WalletReview[] {
    return state.wallets.map(wallet => {
        const betterScheme = bestSchemeForArchetype(wallet.archetype, COOP_SCHEMES);
        const bestFit = scoreFit(wallet.archetype, betterScheme).total;
        const fit = wallet.migrated ? scoreFit(wallet.archetype, wallet.scheme).total : 0;
        const optimalBytes = migrationCostBytes(betterScheme);
        const base: Omit<WalletReview, 'verdict'> = {
            walletId: wallet.id,
            label: wallet.label,
            archetype: wallet.archetype,
            schemeUsed: wallet.migrated ? wallet.scheme : 'schnorr',
            betterScheme,
            fit,
            bestFit,
            fitGap: Math.max(0, bestFit - fit),
            bytesSpent: wallet.bytesSpent,
            optimalBytes,
            migratedAtEpoch: wallet.migratedAtEpoch,
            startingValue: wallet.startingValue,
            valueLostToExposure: wallet.valueLostToExposure,
            remainingValue: wallet.value,
            migrated: wallet.migrated
        };
        return { ...base, verdict: walletVerdict(base) };
    });
}

function buildCreditLines(state: CoopState, wallets: WalletReview[]): CreditLine[] {
    const lines: CreditLine[] = [];
    const score = state.phase === 'won' ? (state.runScore ?? computeRunScore(state)) : null;
    const n = Math.max(1, wallets.length);

    const idealFit = Math.round(wallets.reduce((sum, w) => sum + w.bestFit, 0) / n);
    const actualFit = score?.fit ?? Math.round(wallets.reduce((sum, w) => sum + w.fit, 0) / n);
    const fitLost = Math.max(0, idealFit - actualFit);
    const softFit = wallets.filter(w => w.migrated && w.fitGap >= 10);
    const unmigrated = wallets.filter(w => !w.migrated);
    let fitDetail = `Average fit ${actualFit}/100 (ideal archetype match ~${idealFit}).`;
    if (softFit.length > 0) {
        fitDetail += ` Soft picks: ${softFit.map(w => `${w.label}→${schemeDisplayName(w.betterScheme)}`).join(', ')}.`;
    }
    if (unmigrated.length > 0) {
        fitDetail += ` Unmigrated count as 0 fit: ${unmigrated.map(w => w.label).join(', ')}.`;
    }
    lines.push({
        kind: 'fit',
        label: 'Fit',
        earned: score ? Math.round(0.5 * score.fit) : 0,
        lost: Math.round(0.5 * fitLost),
        detail: fitDetail
    });

    const earliest = earliestFullMigrationEpoch(state.wallets.length, state.migrationsPerEpoch);
    const speed = score?.speed ?? computeSpeedScore(state);
    const idealSpeed = 100;
    const speedLost = Math.max(0, idealSpeed - speed);
    lines.push({
        kind: 'speed',
        label: 'Speed',
        earned: score ? Math.round(0.25 * score.speed) : 0,
        lost: Math.round(0.25 * speedLost),
        detail:
            state.phase === 'won'
                ? `Finished at epoch ${state.epoch} (earliest under this difficulty: ${earliest}).`
                : `Run ended at epoch ${state.epoch} without a full migration (earliest possible: ${earliest}).`
    });

    const migrated = wallets.filter(w => w.migrated);
    const optimalBytes = migrated.reduce((sum, w) => sum + w.optimalBytes, 0);
    const actualBytes = migrated.reduce((sum, w) => sum + w.bytesSpent, 0);
    const bloated = migrated.filter(w => w.bytesSpent > w.optimalBytes);
    const byteEff = score?.byteEff ?? 0;
    lines.push({
        kind: 'bytes',
        label: 'Bytes',
        earned: score ? Math.round(0.25 * byteEff) : 0,
        lost: score ? Math.round(0.25 * Math.max(0, 100 - byteEff)) : 0,
        detail:
            migrated.length === 0
                ? 'No migrations spent block bytes.'
                : `Spent ${actualBytes} vs ${optimalBytes} optimal.${
                      bloated.length
                          ? ` Oversized: ${bloated.map(w => `${w.label} (${schemeDisplayName(w.schemeUsed)})`).join(', ')}.`
                          : ''
                  }`
    });

    const exposureLost = wallets.reduce((sum, w) => sum + w.valueLostToExposure, 0);
    const exposurePenalty = computeExposurePenalty(state);
    if (exposureLost > 0 || state.phase === 'lost') {
        const hit = wallets.filter(w => w.valueLostToExposure > 0);
        lines.push({
            kind: 'exposure',
            label: 'Exposure',
            earned: 0,
            lost: exposurePenalty,
            detail:
                exposureLost === 0
                    ? 'No quantum exposure losses.'
                    : `Lost ${exposureLost} value to quantum exposure (−${exposurePenalty} score): ${hit
                          .map(w => `${w.label} (−${w.valueLostToExposure})`)
                          .join(', ')}.`
        });
    }

    if (unmigrated.length > 0) {
        const remaining = unmigrated.reduce((sum, w) => sum + w.remainingValue, 0);
        lines.push({
            kind: 'unmigrated',
            label: 'Unmigrated',
            earned: 0,
            lost: remaining,
            detail: `${unmigrated.length} wallet(s) still on Schnorr (${remaining} value): ${unmigrated
                .map(w => w.label)
                .join(', ')}.`
        });
    }

    return lines;
}

function buildLessons(state: CoopState, wallets: WalletReview[], credit: CreditLine[]): string[] {
    const lessons: string[] = [];
    for (const w of wallets) {
        if (!w.migrated) {
            lessons.push(
                `${w.label}: migrate to ${schemeDisplayName(w.betterScheme)} before exposure ${
                    state.wallets.find(entry => entry.id === w.walletId)?.exposure ?? '?'
                }.`
            );
            continue;
        }
        if (w.fitGap >= 10) {
            lessons.push(
                `${w.label}: ${schemeDisplayName(w.betterScheme)} fits better than ${schemeDisplayName(w.schemeUsed)} (−${w.fitGap} fit).`
            );
        } else if (w.bytesSpent > w.optimalBytes) {
            lessons.push(
                `${w.label}: ${schemeDisplayName(w.betterScheme)} would have spent ${w.optimalBytes} bytes instead of ${w.bytesSpent}.`
            );
        }
    }

    const speedLine = credit.find(line => line.kind === 'speed');
    if (speedLine && speedLine.lost > 0 && state.phase === 'won') {
        const earliest = earliestFullMigrationEpoch(state.wallets.length, state.migrationsPerEpoch);
        lessons.push(`Finish by epoch ${earliest} under this difficulty for full speed credit.`);
    }

    const exposureLine = credit.find(line => line.kind === 'exposure');
    if (exposureLine && exposureLine.lost > 0) {
        lessons.push('Migrate high-exposure wallets first — quantum pressure erodes unmigrated value.');
    }

    if (lessons.length === 0 && state.phase === 'won') {
        lessons.push('Textbook-quality path — scheme fit, timing, and byte spend all lined up.');
    }
    if (lessons.length === 0 && state.phase === 'lost') {
        lessons.push('Prioritize migrating high-value wallets before the quantum clock hits Q-Day.');
    }

    return lessons.slice(0, 8);
}

/** Diagnostic ledger for wins and losses. Pure; does not mutate state. */
export function buildRunReview(state: CoopState): RunReview {
    const wallets = buildWalletReviews(state);
    const startingTotal = state.wallets.reduce((sum, w) => sum + w.value + (w.valueLostToExposure ?? 0), 0);
    const migratedValue = state.wallets.filter(w => w.migrated).reduce((sum, w) => sum + w.value, 0);
    const credit = buildCreditLines(state, wallets);
    const lessons = buildLessons(state, wallets, credit);
    return {
        difficulty: state.difficulty ?? getDifficultyPreset(null).id,
        migratedRatio: startingTotal === 0 ? 0 : migratedValue / startingTotal,
        credit,
        wallets,
        lessons
    };
}
