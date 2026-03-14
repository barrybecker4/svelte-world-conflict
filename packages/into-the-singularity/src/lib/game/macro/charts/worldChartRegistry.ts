import type { MacroState } from '$lib/game/types';
import type { AggregatedDataPoint } from '../macroHistory';
import { calculateAIWorkforcePercentage } from '../macroIndicators';

export interface ChartDataset {
    label: string;
    data: (number | null)[];
    color: string;
    yAxisID?: 'y' | 'y1';
}

export interface ChartData {
    labels: string[];
    datasets: ChartDataset[];
}

export type WorldChartKey =
    | 'gdpChartData'
    | 'globalGdpChartData'
    | 'inflationChartData'
    | 'unemploymentChartData'
    | 'interestChartData'
    | 'sentimentChartData'
    | 'bitcoinChartData'
    | 'fiatChartData'
    | 'aiWorkforceChartData';

type HistoryValueSelector = (point: AggregatedDataPoint, isBitcoinStandard: boolean) => number;
type CurrentValueSelector = (macro: MacroState | null) => number | null;
type LabelSelector = (isBitcoinStandard: boolean) => string;

interface ChartDefinition {
    key: WorldChartKey;
    label: LabelSelector;
    getHistoryValue: HistoryValueSelector;
    getCurrentValue: CurrentValueSelector;
}

const CURRENT_LABEL = 'Now';
const DEFAULT_CHART_COLOR = '#3b82f6';

function defaultGlobalGdp(): number {
    return 100_000_000_000_000;
}

function currentInflationValue(macro: MacroState | null): number | null {
    if (macro == null) return null;
    if (macro.monetaryStandard === 'bitcoin') return -macro.btcDeflationRate * 100;
    return macro.inflationRate * 100;
}

function currentGlobalGdpValue(macro: MacroState | null): number | null {
    if (macro == null) return null;

    const globalGdp = macro.globalGdp ?? defaultGlobalGdp();
    if (macro.monetaryStandard !== 'bitcoin') return globalGdp / 1e12;
    if (macro.globalGdpBtc != null) return macro.globalGdpBtc;

    const bitcoinPrice = macro.assetPrices?.bitcoin || 1;
    return globalGdp / bitcoinPrice;
}

function historyGlobalGdpValue(
    point: AggregatedDataPoint,
    isBitcoinStandard: boolean
): number {
    const indicators = point.indicators;
    if (!isBitcoinStandard) return (indicators.globalGdp ?? defaultGlobalGdp()) / 1e12;
    if (indicators.globalGdpBtc != null) return indicators.globalGdpBtc;

    const bitcoinPrice = indicators.assetPrices?.bitcoin || 1;
    return (indicators.globalGdp ?? defaultGlobalGdp()) / bitcoinPrice;
}

function historyGlobalGdpUsd(point: AggregatedDataPoint): number {
    return (point.indicators.globalGdp ?? defaultGlobalGdp()) / 1e12;
}

function historyGlobalGdpBtc(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    if (indicators.globalGdpBtc != null) return indicators.globalGdpBtc;
    const bitcoinPrice = indicators.assetPrices?.bitcoin || 1;
    return (indicators.globalGdp ?? defaultGlobalGdp()) / bitcoinPrice;
}

function getTransitionDate(macro: MacroState | null): Date | null {
    if (!macro?.bitcoinStandardTransitionDate) return null;
    const d = macro.bitcoinStandardTransitionDate;
    return d instanceof Date ? d : new Date(d as unknown as string);
}

function buildGlobalGdpChartWithDualAxis(
    historyData: AggregatedDataPoint[],
    macro: MacroState | null,
    transitionDate: Date
): ChartData {
    const usdData: (number | null)[] = [];
    const btcData: (number | null)[] = [];
    for (const point of historyData) {
        if (point.date < transitionDate) {
            usdData.push(historyGlobalGdpUsd(point));
            btcData.push(null);
        } else {
            usdData.push(null);
            btcData.push(historyGlobalGdpBtc(point));
        }
    }
    const currentBtc = currentGlobalGdpValue(macro);
    const labels = historyData.map((p) => p.label);
    if (currentBtc != null) {
        labels.push(CURRENT_LABEL);
        usdData.push(null);
        btcData.push(currentBtc);
    }
    return {
        labels,
        datasets: [
            {
                label: 'Global GDP ($T)',
                data: usdData,
                color: DEFAULT_CHART_COLOR,
                yAxisID: 'y'
            },
            {
                label: 'Global GDP (₿)',
                data: btcData,
                color: DEFAULT_CHART_COLOR,
                yAxisID: 'y1'
            }
        ]
    };
}

function appendIfPresent<T>(values: T[], currentValue: T | null): T[] {
    if (currentValue == null) return values;
    return [...values, currentValue];
}

function buildSingleSeriesChart(
    historyData: AggregatedDataPoint[],
    label: string,
    getHistoryValue: (point: AggregatedDataPoint) => number,
    currentValue: number | null
): ChartData {
    const labels = historyData.map(point => point.label);
    const values = historyData.map(getHistoryValue);
    return {
        labels: appendIfPresent(labels, currentValue == null ? null : CURRENT_LABEL),
        datasets: [
            {
                label,
                data: appendIfPresent(values, currentValue),
                color: DEFAULT_CHART_COLOR
            }
        ]
    };
}

function chartDefinitions(): ChartDefinition[] {
    return [
        {
            key: 'gdpChartData',
            label: isBitcoinStandard =>
                isBitcoinStandard ? 'Real output growth' : 'GDP Growth Rate',
            getHistoryValue: point => point.indicators.gdpGrowthRate * 100,
            getCurrentValue: macro => (macro ? macro.gdpGrowthRate * 100 : null)
        },
        {
            key: 'globalGdpChartData',
            label: isBitcoinStandard =>
                isBitcoinStandard ? 'Global GDP (₿)' : 'Global GDP ($T)',
            getHistoryValue: historyGlobalGdpValue,
            getCurrentValue: currentGlobalGdpValue
        },
        {
            key: 'inflationChartData',
            label: () => 'Inflation Rate',
            getHistoryValue: (point, isBitcoinStandard) =>
                isBitcoinStandard
                    ? -point.indicators.btcDeflationRate * 100
                    : point.indicators.inflationRate * 100,
            getCurrentValue: currentInflationValue
        },
        {
            key: 'unemploymentChartData',
            label: () => 'Unemployment Rate',
            getHistoryValue: point => point.indicators.unemploymentRate * 100,
            getCurrentValue: macro =>
                macro ? Math.min(100, Math.max(0, macro.unemploymentRate * 100)) : null
        },
        {
            key: 'interestChartData',
            label: () => 'Interest Rate',
            getHistoryValue: point => point.indicators.interestRate * 100,
            getCurrentValue: macro => (macro ? macro.interestRate * 100 : null)
        },
        {
            key: 'sentimentChartData',
            label: () => 'Market Sentiment',
            getHistoryValue: point => point.indicators.marketSentiment * 100,
            getCurrentValue: macro => (macro ? macro.marketSentiment * 100 : null)
        },
        {
            key: 'bitcoinChartData',
            label: () => 'Bitcoin Adoption',
            getHistoryValue: point => point.indicators.bitcoinAdoption,
            getCurrentValue: macro => (macro ? macro.bitcoinAdoption : null)
        },
        {
            key: 'fiatChartData',
            label: () => 'Fiat Confidence',
            getHistoryValue: point => point.indicators.fiatConfidence,
            getCurrentValue: macro => (macro ? macro.fiatConfidence : null)
        },
        {
            key: 'aiWorkforceChartData',
            label: () => 'AI Workforce Percentage',
            getHistoryValue: point => point.indicators.aiWorkforcePercentage * 100,
            getCurrentValue: macro =>
                macro ? calculateAIWorkforcePercentage(macro) * 100 : null
        }
    ];
}

export function buildWorldChartRecord(
    historyData: AggregatedDataPoint[],
    macro: MacroState | null
): Record<WorldChartKey, ChartData> {
    const isBitcoinStandard = macro?.monetaryStandard === 'bitcoin';
    const transitionDate = getTransitionDate(macro);
    const result = {} as Record<WorldChartKey, ChartData>;

    for (const chartDefinition of chartDefinitions()) {
        if (
            chartDefinition.key === 'globalGdpChartData' &&
            isBitcoinStandard &&
            transitionDate != null
        ) {
            result.globalGdpChartData = buildGlobalGdpChartWithDualAxis(
                historyData,
                macro,
                transitionDate
            );
            continue;
        }
        const getHistoryValue = (point: AggregatedDataPoint) =>
            chartDefinition.getHistoryValue(point, isBitcoinStandard ?? false);
        result[chartDefinition.key] = buildSingleSeriesChart(
            historyData,
            chartDefinition.label(isBitcoinStandard ?? false),
            getHistoryValue,
            chartDefinition.getCurrentValue(macro)
        );
    }

    return result;
}
