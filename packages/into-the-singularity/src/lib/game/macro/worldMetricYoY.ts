import type { MacroHistoryEntry, MacroHistorySnapshot, MacroState, MonetaryStandard } from '$lib/game/types';
import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';
import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay/formatters';
import { findYearAgoBaselineEntry } from '$lib/game/macro/macroYoYBaseline';
import { MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX } from '$lib/game/constants/gameConstants';
import { calculateAIWorkforcePercentage, getEffectiveLifeExpectancy } from '$lib/game/macro/macroIndicators';
import { formatCompactCurrency, formatCompactNumber } from '$lib/utils/compactNumberFormatting';
import {
    nominalGlobalGdpAsDisplayBtc,
    nominalGlobalGdpAsDisplayBtcFromSnapshot
} from '$lib/game/utils/currencyDisplay';

const DEFAULT_GDP_USD = 100_000_000_000_000;

export type YoYVisible =
    | { kind: 'hidden' }
    | {
          kind: 'arrow';
          direction: 'up' | 'down';
          text: string;
          sentiment: 'good' | 'bad';
          ariaLabel: string;
      }
    | { kind: 'neutral'; text: string; ariaLabel: string };

const EPS_FRAC = 1e-8;
const EPS_PP_DISPLAY = 0.052;
const EPS_POP = 1;
const EPS_AI_POP = 1;
const EPS_LE_YEARS = 0.05;
const EPS_SCORE = 0.5;
const EPS_ENERGY = 0.005;
const EPS_BTC = 1e-12;
const REL_EPS_GDP = 1e-10;
const REL_EPS_MEDIAN_HOME_BTC = 1e-14;

function politicalStabilityDisplay(raw: number | undefined): number | null {
    if (raw == null || !Number.isFinite(raw)) return null;
    return raw <= 1 ? raw * 100 : raw;
}

function monetaryRegimesComparable(current: MonetaryStandard, b: MacroHistorySnapshot): boolean {
    const bm = b.monetaryStandard;
    if (bm != null) {
        return current === bm;
    }
    if (current === 'bitcoin') {
        return b.globalGdpBtc != null && Number.isFinite(b.globalGdpBtc);
    }
    return true;
}

function classifyArrow(
    delta: number,
    higherIsGood: boolean,
    epsilon: number,
    formatSigned: (d: number) => string,
    metricLabel: string,
    favorableWord: 'favorable' | 'desirable' = 'favorable'
): YoYVisible {
    if (!Number.isFinite(delta) || Math.abs(delta) < epsilon) {
        return { kind: 'hidden' };
    }
    const direction: 'up' | 'down' = delta > 0 ? 'up' : 'down';
    const good = higherIsGood ? delta > 0 : delta < 0;
    const sentiment: 'good' | 'bad' = good ? 'good' : 'bad';
    const text = formatSigned(delta);
    const moved = direction === 'up' ? 'Increased' : 'Decreased';
    const quality = good ? favorableWord : 'unfavorable';
    const ariaLabel = `${moved} ${metricLabel} by ${text} from prior year; ${quality}.`;
    return { kind: 'arrow', direction, text, sentiment, ariaLabel };
}

/** Delta magnitudes only; row label / main value carries units. */
function formatSignedPercentPointsFromFraction(deltaFrac: number): string {
    const pp = deltaFrac * 100;
    const sign = pp > 0 ? '+' : '';
    const absv = Math.abs(pp);
    const digits = absv >= 1 ? 1 : 2;
    return `${sign}${absv.toFixed(digits)}`;
}

function formatSignedPercentDisplay(deltaFrac: number): string {
    const pp = deltaFrac * 100;
    const sign = pp > 0 ? '+' : '';
    const absv = Math.abs(pp);
    const digits = absv >= 1 ? 1 : 2;
    return `${sign}${absv.toFixed(digits)}`;
}

function formatSignedCompactInt(delta: number): string {
    const sign = delta > 0 ? '+' : '';
    return `${sign}${formatCompactNumber(Math.abs(delta))}`;
}

function formatSignedUsdDelta(delta: number): string {
    const sign = delta > 0 ? '+' : '';
    return `${sign}${formatCompactCurrency(Math.abs(delta))}`;
}

function formatSignedBtcDelta(delta: number): string {
    const sign = delta > 0 ? '+' : '';
    return `${sign}${formatBitcoinAmount(Math.abs(delta))}`;
}

function formatSignedScoreDelta(delta: number): string {
    const sign = delta > 0 ? '+' : '';
    const rounded = Math.abs(delta) >= 1 ? Math.round(Math.abs(delta)) : Math.abs(delta).toFixed(1);
    return `${sign}${rounded}`;
}

export function computeWorldPageYoY(
    macro: MacroState,
    history: MacroHistoryEntry[],
    currentDate: Date,
    currencyDisplayMode: CurrencyMode = 'fiat'
): {
    globalPopulation: YoYVisible;
    biologicalHumanPopulation: YoYVisible;
    digitalHumanPopulation: YoYVisible;
    lifeExpectancy: YoYVisible;
    globalAIPopulation: YoYVisible;
    globalGdp: YoYVisible;
    gdpGrowthRate: YoYVisible;
    inflation: YoYVisible;
    unemployment: YoYVisible;
    interestRate: YoYVisible;
    debtToGdp: YoYVisible;
    energyThroughput: YoYVisible;
    medianHome: YoYVisible;
    marketSentiment: YoYVisible;
    bitcoinAdoption: YoYVisible;
    fiatConfidence: YoYVisible;
    monetaryStandard: YoYVisible;
    aiWorkforcePct: YoYVisible;
    politicalStability: YoYVisible;
    fearIndex: YoYVisible;
} {
    const b = findYearAgoBaselineEntry(history, currentDate)?.indicators ?? null;
    const bPop = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'globalPopulation'
    })?.indicators;
    const bBiologicalPop = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'biologicalHumanPopulation'
    })?.indicators;
    const bDigitalPop = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'digitalHumanPopulation'
    })?.indicators;
    const bLe = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'effectiveLifeExpectancy'
    })?.indicators;
    const bAiTot = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'globalAIPopulationTotal'
    })?.indicators;
    const bPol = findYearAgoBaselineEntry(history, currentDate, {
        requireIndicatorField: 'politicalStabilityRaw'
    })?.indicators;
    const bFear = findYearAgoBaselineEntry(history, currentDate, { requireIndicatorField: 'fearIndex' })?.indicators;

    const hidden = (): YoYVisible => ({ kind: 'hidden' });

    const globalPopulation = ((): YoYVisible => {
        if (bPop?.globalPopulation == null || macro.globalPopulation == null) return hidden();
        return classifyArrow(
            macro.globalPopulation - bPop.globalPopulation,
            true,
            EPS_POP,
            formatSignedCompactInt,
            'global population'
        );
    })();

    const lifeExpectancy = ((): YoYVisible => {
        const cur = getEffectiveLifeExpectancy(macro);
        const prev = bLe?.effectiveLifeExpectancy;
        if (prev == null || !Number.isFinite(prev)) return hidden();
        return classifyArrow(
            cur - prev,
            true,
            EPS_LE_YEARS,
            d => {
                const sign = d > 0 ? '+' : '';
                return `${sign}${Math.abs(d).toFixed(1)}`;
            },
            'life expectancy'
        );
    })();

    const biologicalHumanPopulation = ((): YoYVisible => {
        if (bBiologicalPop?.biologicalHumanPopulation == null || macro.biologicalHumanPopulation == null)
            return hidden();
        return classifyArrow(
            macro.biologicalHumanPopulation - bBiologicalPop.biologicalHumanPopulation,
            true,
            EPS_POP,
            formatSignedCompactInt,
            'biological human population'
        );
    })();

    const digitalHumanPopulation = ((): YoYVisible => {
        if (bDigitalPop?.digitalHumanPopulation == null || macro.digitalHumanPopulation == null) return hidden();
        return classifyArrow(
            macro.digitalHumanPopulation - bDigitalPop.digitalHumanPopulation,
            true,
            EPS_POP,
            formatSignedCompactInt,
            'digital human population'
        );
    })();

    const globalAIPopulation = ((): YoYVisible => {
        if (bAiTot?.globalAIPopulationTotal == null || macro.globalAIPopulation?.total == null) return hidden();
        return classifyArrow(
            macro.globalAIPopulation.total - bAiTot.globalAIPopulationTotal,
            true,
            EPS_AI_POP,
            formatSignedCompactInt,
            'global AI population'
        );
    })();

    const globalGdp = ((): YoYVisible => {
        if (!b) return hidden();
        if (!monetaryRegimesComparable(macro.monetaryStandard, b)) return hidden();
        const showBtcYoY = macro.monetaryStandard === 'bitcoin' || currencyDisplayMode === 'bitcoin';
        if (showBtcYoY) {
            const cur = nominalGlobalGdpAsDisplayBtc(macro);
            const prev = nominalGlobalGdpAsDisplayBtcFromSnapshot(b, macro);
            const delta = cur - prev;
            if (
                !Number.isFinite(delta) ||
                Math.abs(delta) < EPS_BTC ||
                Math.abs(delta / Math.max(Math.abs(prev), EPS_BTC)) < REL_EPS_GDP
            ) {
                return hidden();
            }
            return classifyArrow(delta, true, EPS_BTC, formatSignedBtcDelta, 'global GDP');
        }
        const cur = macro.globalGdp ?? DEFAULT_GDP_USD;
        const prev = b.globalGdp ?? DEFAULT_GDP_USD;
        const delta = cur - prev;
        if (!Number.isFinite(delta) || Math.abs(delta / Math.max(Math.abs(prev), 1)) < REL_EPS_GDP) return hidden();
        return classifyArrow(
            delta,
            true,
            Math.max(1, Math.abs(prev) * REL_EPS_GDP),
            formatSignedUsdDelta,
            'global GDP'
        );
    })();

    const gdpGrowthRate = ((): YoYVisible => {
        if (!b) return hidden();
        const dDisplay = macro.gdpGrowthRate * 100 - b.gdpGrowthRate * 100;
        if (!Number.isFinite(dDisplay) || Math.abs(dDisplay) < EPS_PP_DISPLAY) return hidden();
        return classifyArrow(
            dDisplay,
            true,
            EPS_PP_DISPLAY,
            d => {
                const sign = d > 0 ? '+' : '';
                return `${sign}${Math.abs(d).toFixed(1)}`;
            },
            macro.monetaryStandard === 'bitcoin' ? 'real output growth' : 'GDP growth rate'
        );
    })();

    const inflation = ((): YoYVisible => {
        if (!b) return hidden();
        if (macro.monetaryStandard === 'bitcoin') {
            const deltaDeflation = macro.btcDeflationRate - b.btcDeflationRate;
            if (!Number.isFinite(deltaDeflation) || Math.abs(deltaDeflation) < EPS_FRAC) return hidden();
            const deltaDisplayPercent = -deltaDeflation * 100;
            if (Math.abs(deltaDisplayPercent) < EPS_PP_DISPLAY) return hidden();
            const good = deltaDeflation > 0;
            const direction: 'up' | 'down' = deltaDisplayPercent > 0 ? 'up' : 'down';
            const sentiment: 'good' | 'bad' = good ? 'good' : 'bad';
            const sign = deltaDisplayPercent > 0 ? '+' : '';
            const text = `${sign}${Math.abs(deltaDisplayPercent).toFixed(1)}`;
            const ariaLabel = `Change in displayed deflation rate ${text} percentage points from prior year; ${good ? 'favorable' : 'unfavorable'}.`;
            return { kind: 'arrow', direction, text, sentiment, ariaLabel };
        }
        const delta = macro.inflationRate - b.inflationRate;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(delta, true, EPS_FRAC, formatSignedPercentDisplay, 'inflation rate');
    })();

    const unemployment = ((): YoYVisible => {
        if (!b) return hidden();
        const cur = Math.min(1, Math.max(0, macro.unemploymentRate));
        const prev = Math.min(1, Math.max(0, b.unemploymentRate));
        const delta = cur - prev;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(delta, false, EPS_FRAC, formatSignedPercentDisplay, 'unemployment rate');
    })();

    const interestRate = ((): YoYVisible => {
        if (!b) return hidden();
        const delta = macro.interestRate - b.interestRate;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(delta, false, EPS_FRAC, formatSignedPercentDisplay, 'interest rate');
    })();

    const debtToGdp = ((): YoYVisible => {
        if (!b) return hidden();
        const delta = macro.debtToGdp - b.debtToGdp;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(delta, false, EPS_FRAC, formatSignedPercentPointsFromFraction, 'debt to GDP ratio');
    })();

    const energyThroughput = ((): YoYVisible => {
        if (!b || b.energyThroughputTwPerDay == null) return hidden();
        const cur = macro.energyThroughputTwPerDay ?? 18;
        const delta = cur - b.energyThroughputTwPerDay;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_ENERGY) return hidden();
        return classifyArrow(
            delta,
            true,
            EPS_ENERGY,
            d => {
                const sign = d >= 0 ? '+' : '-';
                return `${sign}${formatCompactNumber(Math.abs(d))}`;
            },
            'energy throughput'
        );
    })();

    const medianHome = ((): YoYVisible => {
        if (!b) return hidden();
        const btcHistoryPresent =
            macro.medianHomePriceBtc != null &&
            b.medianHomePriceBtc != null &&
            Number.isFinite(macro.medianHomePriceBtc) &&
            Number.isFinite(b.medianHomePriceBtc);
        const useBtcYoY =
            btcHistoryPresent &&
            monetaryRegimesComparable(macro.monetaryStandard, b) &&
            (macro.monetaryStandard === 'bitcoin' || currencyDisplayMode === 'bitcoin');
        if (useBtcYoY) {
            const delta = macro.medianHomePriceBtc! - b.medianHomePriceBtc!;
            const refMag = Math.max(
                EPS_BTC,
                Math.abs(macro.medianHomePriceBtc!),
                Math.abs(b.medianHomePriceBtc!)
            );
            const epsilon = Math.max(EPS_BTC, refMag * REL_EPS_MEDIAN_HOME_BTC);
            if (!Number.isFinite(delta) || Math.abs(delta) < epsilon) return hidden();
            return classifyArrow(delta, false, epsilon, formatSignedBtcDelta, 'median home price');
        }
        if (!monetaryRegimesComparable(macro.monetaryStandard, b)) return hidden();
        if (macro.monetaryStandard === 'bitcoin') return hidden();
        if (b.monetaryStandard === 'bitcoin') return hidden();
        const curRe = macro.assetPrices?.realEstate;
        const prevRe = b.assetPrices?.realEstate;
        if (curRe == null || prevRe == null) return hidden();
        const curUsd = curRe * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
        const prevUsd = prevRe * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
        const delta = curUsd - prevUsd;
        if (!Number.isFinite(delta) || Math.abs(delta) < 1) return hidden();
        return classifyArrow(
            delta,
            false,
            Math.max(1, Math.abs(prevUsd) * REL_EPS_GDP),
            formatSignedUsdDelta,
            'median home price'
        );
    })();

    const marketSentiment = ((): YoYVisible => {
        if (!b) return hidden();
        const delta = macro.marketSentiment - b.marketSentiment;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(delta * 100, true, EPS_SCORE, d => formatSignedScoreDelta(d), 'market sentiment');
    })();

    const bitcoinAdoption = ((): YoYVisible => {
        if (!b || macro.monetaryStandard === 'bitcoin') return hidden();
        const delta = macro.bitcoinAdoption - b.bitcoinAdoption;
        if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) return hidden();
        return classifyArrow(
            delta,
            true,
            0.05,
            d => {
                const sign = d > 0 ? '+' : '';
                return `${sign}${Math.abs(d).toFixed(1)}`;
            },
            'Bitcoin adoption'
        );
    })();

    const fiatConfidence = ((): YoYVisible => {
        if (!b || macro.monetaryStandard === 'bitcoin') return hidden();
        const delta = macro.fiatConfidence - b.fiatConfidence;
        if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) return hidden();
        return classifyArrow(delta, true, 0.05, d => formatSignedScoreDelta(d), 'fiat confidence');
    })();

    const monetaryStandard = ((): YoYVisible => {
        if (!b?.monetaryStandard) return hidden();
        if (b.monetaryStandard === macro.monetaryStandard) return hidden();
        const label =
            macro.monetaryStandard === 'bitcoin'
                ? 'Bitcoin'
                : macro.monetaryStandard === 'transitional'
                  ? 'transitional'
                  : 'fiat';
        const ariaLabel = `Monetary standard changed from prior year to ${label}.`;
        return { kind: 'neutral', text: `→ ${label}`, ariaLabel };
    })();

    const aiWorkforcePct = ((): YoYVisible => {
        if (!b) return hidden();
        const cur = calculateAIWorkforcePercentage(macro);
        const prev = b.aiWorkforcePercentage;
        if (!Number.isFinite(prev)) return hidden();
        const delta = cur - prev;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_FRAC) return hidden();
        return classifyArrow(
            delta * 100,
            false,
            EPS_PP_DISPLAY,
            d => {
                const sign = d > 0 ? '+' : '';
                return `${sign}${Math.abs(d).toFixed(1)}`;
            },
            'AI workforce share'
        );
    })();

    const politicalStability = ((): YoYVisible => {
        const cur = politicalStabilityDisplay(macro.politicalStability);
        const prev = politicalStabilityDisplay(bPol?.politicalStabilityRaw);
        if (cur == null || prev == null) return hidden();
        const delta = cur - prev;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_SCORE) return hidden();
        return classifyArrow(delta, true, EPS_SCORE, d => formatSignedScoreDelta(d), 'political stability');
    })();

    const fearIndex = ((): YoYVisible => {
        if (bFear?.fearIndex == null) return hidden();
        const delta = macro.fearIndex - bFear.fearIndex;
        if (!Number.isFinite(delta) || Math.abs(delta) < EPS_SCORE) return hidden();
        return classifyArrow(delta, false, EPS_SCORE, d => formatSignedScoreDelta(d), 'fear index');
    })();

    return {
        globalPopulation,
        biologicalHumanPopulation,
        digitalHumanPopulation,
        lifeExpectancy,
        globalAIPopulation,
        globalGdp,
        gdpGrowthRate,
        inflation,
        unemployment,
        interestRate,
        debtToGdp,
        energyThroughput,
        medianHome,
        marketSentiment,
        bitcoinAdoption,
        fiatConfidence,
        monetaryStandard,
        aiWorkforcePct,
        politicalStability,
        fearIndex
    };
}
