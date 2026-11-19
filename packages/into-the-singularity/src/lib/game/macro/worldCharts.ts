import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '#lib/game/types.js';
import { buildWorldChartRecord, type ChartData } from './charts/worldChartRegistry';

export interface WorldChartsInput {
    historyData: AggregatedDataPoint[];
    macro: MacroState | null;
}

export interface WorldChartsResult {
    gdpChartData: ChartData;
    globalGdpChartData: ChartData;
    inflationChartData: ChartData;
    unemploymentChartData: ChartData;
    interestChartData: ChartData;
    sentimentChartData: ChartData;
    bitcoinChartData: ChartData;
    fiatChartData: ChartData;
    aiWorkforceChartData: ChartData;
    aiProductivityChartData: ChartData;
}

export function buildWorldCharts(input: WorldChartsInput): WorldChartsResult {
    return buildWorldChartRecord(input.historyData, input.macro);
}
