import type { MacroState } from '#lib/game/types.js';
import type { AggregatedDataPoint } from '../macroHistory';
import { collapseDualAxisDatasetsIfSingleUnit } from '#lib/game/charts/dualAxisCollapse.js';
import { DEFAULT_GLOBAL_GDP_USD } from '../macroConstants';
import type { ChartData } from './chartTypes';

const CURRENT_LABEL = 'Now';
const DEFAULT_CHART_COLOR = '#3b82f6';

export function currentGlobalGdpValue(macro: MacroState | null): number | null {
    if (macro == null) return null;

    const globalGdp = macro.globalGdp ?? DEFAULT_GLOBAL_GDP_USD;
    if (macro.monetaryStandard !== 'bitcoin') return globalGdp / 1e12;
    if (macro.globalGdpBtc != null) return macro.globalGdpBtc;

    const bitcoinPrice = macro.assetPrices?.bitcoin || 1;
    return globalGdp / bitcoinPrice;
}

export function historyGlobalGdpValue(point: AggregatedDataPoint, isBitcoinStandard: boolean): number {
    const indicators = point.indicators;
    if (!isBitcoinStandard) return (indicators.globalGdp ?? DEFAULT_GLOBAL_GDP_USD) / 1e12;
    if (indicators.globalGdpBtc != null) return indicators.globalGdpBtc;

    const bitcoinPrice = indicators.assetPrices?.bitcoin || 1;
    return (indicators.globalGdp ?? DEFAULT_GLOBAL_GDP_USD) / bitcoinPrice;
}

export function historyGlobalGdpUsd(point: AggregatedDataPoint): number {
    return (point.indicators.globalGdp ?? DEFAULT_GLOBAL_GDP_USD) / 1e12;
}

export function historyGlobalGdpBtc(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    if (indicators.globalGdpBtc != null) return indicators.globalGdpBtc;
    const bitcoinPrice = indicators.assetPrices?.bitcoin || 1;
    return (indicators.globalGdp ?? DEFAULT_GLOBAL_GDP_USD) / bitcoinPrice;
}

export function buildGlobalGdpChartWithDualAxis(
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
    const labels = historyData.map(p => p.label);
    if (currentBtc != null) {
        labels.push(CURRENT_LABEL);
        usdData.push(null);
        btcData.push(currentBtc);
    }
    return {
        labels,
        datasets: collapseDualAxisDatasetsIfSingleUnit([
            {
                label: 'Global GDP',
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
        ])
    };
}
