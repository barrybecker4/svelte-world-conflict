import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '$lib/game/types';

interface ChartDataset {
    label: string;
    data: number[];
    color: string;
}

const CHART_COLORS = {
    gdp: '#3b82f6',
    inflation: '#3b82f6',
    unemployment: '#3b82f6',
    interest: '#3b82f6',
    sentiment: '#3b82f6',
    bitcoin: '#3b82f6',
    fiat: '#3b82f6'
};

function singleSeries(
    historyData: AggregatedDataPoint[],
    label: string,
    getValue: (d: AggregatedDataPoint) => number,
    color: string
): { labels: string[]; datasets: ChartDataset[] } {
    return {
        labels: historyData.map((d) => d.label),
        datasets: [{ label, data: historyData.map(getValue), color }]
    };
}

export interface WorldChartsInput {
    historyData: AggregatedDataPoint[];
    macro: MacroState | null;
}

export interface WorldChartsResult {
    gdpChartData: { labels: string[]; datasets: ChartDataset[] };
    globalGdpChartData: { labels: string[]; datasets: ChartDataset[] };
    inflationChartData: { labels: string[]; datasets: ChartDataset[] };
    unemploymentChartData: { labels: string[]; datasets: ChartDataset[] };
    interestChartData: { labels: string[]; datasets: ChartDataset[] };
    sentimentChartData: { labels: string[]; datasets: ChartDataset[] };
    bitcoinChartData: { labels: string[]; datasets: ChartDataset[] };
    fiatChartData: { labels: string[]; datasets: ChartDataset[] };
    aiWorkforceChartData: { labels: string[]; datasets: ChartDataset[] };
}

export function buildWorldCharts(input: WorldChartsInput): WorldChartsResult {
    const { historyData, macro } = input;
    const isBitcoin = macro?.monetaryStandard === 'bitcoin';

    return {
        gdpChartData: singleSeries(
            historyData,
            'GDP Growth Rate',
            (d) => d.indicators.gdpGrowthRate * 100,
            CHART_COLORS.gdp
        ),
        globalGdpChartData: singleSeries(
            historyData,
            'Global GDP ($T)',
            (d) => (d.indicators.globalGdp ?? 100_000_000_000_000) / 1e12,
            CHART_COLORS.gdp
        ),
        inflationChartData: singleSeries(
            historyData,
            isBitcoin ? 'Deflation Rate' : 'Inflation Rate',
            (d) => (isBitcoin ? -d.indicators.btcDeflationRate * 100 : d.indicators.inflationRate * 100),
            CHART_COLORS.inflation
        ),
        unemploymentChartData: singleSeries(
            historyData,
            'Unemployment Rate',
            (d) => d.indicators.unemploymentRate * 100,
            CHART_COLORS.unemployment
        ),
        interestChartData: singleSeries(
            historyData,
            'Interest Rate',
            (d) => d.indicators.interestRate * 100,
            CHART_COLORS.interest
        ),
        sentimentChartData: singleSeries(
            historyData,
            'Market Sentiment',
            (d) => d.indicators.marketSentiment * 100,
            CHART_COLORS.sentiment
        ),
        bitcoinChartData: singleSeries(
            historyData,
            'Bitcoin Adoption',
            (d) => d.indicators.bitcoinAdoption,
            CHART_COLORS.bitcoin
        ),
        fiatChartData: singleSeries(
            historyData,
            'Fiat Confidence',
            (d) => d.indicators.fiatConfidence,
            CHART_COLORS.fiat
        ),
        aiWorkforceChartData: singleSeries(
            historyData,
            'AI Workforce Percentage',
            (d) => d.indicators.aiWorkforcePercentage * 100,
            CHART_COLORS.bitcoin
        )
    };
}
