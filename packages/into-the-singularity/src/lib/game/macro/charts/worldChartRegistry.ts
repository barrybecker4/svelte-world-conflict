import type { MacroState } from '$lib/game/types';
import type { AggregatedDataPoint } from '../macroHistory';
import { calculateAIWorkforcePercentage } from '../macroIndicators';
import { parseMacroTransitionDate } from '../bitcoinStandardTransitionDate';
import { buildGlobalGdpChartWithDualAxis, currentGlobalGdpValue, historyGlobalGdpValue } from './globalGdpChartSeries';
import type { ChartData } from './chartTypes';
import type { ChartThresholds } from './chartTypes';

export type { ChartDataset, ChartData } from './chartTypes';

export type WorldChartKey =
    | 'gdpChartData'
    | 'globalGdpChartData'
    | 'inflationChartData'
    | 'unemploymentChartData'
    | 'interestChartData'
    | 'sentimentChartData'
    | 'bitcoinChartData'
    | 'fiatChartData'
    | 'aiWorkforceChartData'
    | 'aiProductivityChartData';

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

function currentInflationValue(macro: MacroState | null): number | null {
    if (macro == null) return null;
    if (macro.monetaryStandard === 'bitcoin') return -macro.btcDeflationRate * 100;
    return macro.inflationRate * 100;
}

/** History points before BTC standard store fiat inflation; snapshots keep btcDeflationRate at 0 there. */
export function inflationHistoryDisplayPercent(
    point: AggregatedDataPoint,
    isBitcoinStandard: boolean,
    transitionDate: Date | null
): number {
    if (!isBitcoinStandard) return point.indicators.inflationRate * 100;
    if (transitionDate != null && point.date < transitionDate) {
        return point.indicators.inflationRate * 100;
    }
    return -point.indicators.btcDeflationRate * 100;
}

function appendIfPresent<T>(values: T[], currentValue: T | null): T[] {
    if (currentValue == null) return values;
    return [...values, currentValue];
}

function thresholdsForChartKey(key: WorldChartKey): ChartThresholds | undefined {
    switch (key) {
        case 'gdpChartData':
            return { goodAbove: 10, badBelow: 3 };
        case 'inflationChartData':
            return { badAbove: 7, goodBelow: 1 };
        case 'unemploymentChartData':
            return { badAbove: 12, goodBelow: 3 };
        case 'sentimentChartData':
            return { goodAbove: 90, badBelow: 30 };
        case 'fiatChartData':
            return { goodAbove: 90, badBelow: 20 };
        default:
            return undefined;
    }
}

function buildSingleSeriesChart(
    key: WorldChartKey,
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
                color: DEFAULT_CHART_COLOR,
                thresholds: thresholdsForChartKey(key)
            }
        ]
    };
}

function chartDefinitions(): ChartDefinition[] {
    return [
        {
            key: 'gdpChartData',
            label: isBitcoinStandard => (isBitcoinStandard ? 'Real output growth' : 'GDP Growth Rate'),
            getHistoryValue: point => point.indicators.gdpGrowthRate * 100,
            getCurrentValue: macro => (macro ? macro.gdpGrowthRate * 100 : null)
        },
        {
            key: 'globalGdpChartData',
            label: isBitcoinStandard => (isBitcoinStandard ? 'Global GDP (₿)' : 'Global GDP ($T)'),
            getHistoryValue: historyGlobalGdpValue,
            getCurrentValue: currentGlobalGdpValue
        },
        {
            key: 'inflationChartData',
            label: () => 'Inflation Rate',
            getHistoryValue: point => point.indicators.inflationRate * 100,
            getCurrentValue: currentInflationValue
        },
        {
            key: 'unemploymentChartData',
            label: () => 'Unemployment Rate',
            getHistoryValue: point => point.indicators.unemploymentRate * 100,
            getCurrentValue: macro => (macro ? Math.min(100, Math.max(0, macro.unemploymentRate * 100)) : null)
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
            getCurrentValue: macro => (macro ? calculateAIWorkforcePercentage(macro) * 100 : null)
        },
        {
            key: 'aiProductivityChartData',
            label: () => 'AI productivity gain',
            getHistoryValue: point => (point.indicators.aiProductivityGain ?? 0) * 100,
            getCurrentValue: macro => (macro != null ? macro.aiProductivityGain * 100 : null)
        }
    ];
}

export function buildWorldChartRecord(
    historyData: AggregatedDataPoint[],
    macro: MacroState | null
): Record<WorldChartKey, ChartData> {
    const isBitcoinStandard = macro?.monetaryStandard === 'bitcoin';
    const transitionDate = parseMacroTransitionDate(macro);
    const result = {} as Record<WorldChartKey, ChartData>;

    for (const chartDefinition of chartDefinitions()) {
        if (chartDefinition.key === 'globalGdpChartData' && isBitcoinStandard && transitionDate != null) {
            result.globalGdpChartData = buildGlobalGdpChartWithDualAxis(historyData, macro, transitionDate);
            continue;
        }
        const getHistoryValue = (point: AggregatedDataPoint) => {
            if (chartDefinition.key === 'inflationChartData') {
                return inflationHistoryDisplayPercent(point, isBitcoinStandard ?? false, transitionDate);
            }
            return chartDefinition.getHistoryValue(point, isBitcoinStandard ?? false);
        };
        result[chartDefinition.key] = buildSingleSeriesChart(
            chartDefinition.key,
            historyData,
            chartDefinition.label(isBitcoinStandard ?? false),
            getHistoryValue,
            chartDefinition.getCurrentValue(macro)
        );
    }

    return result;
}
