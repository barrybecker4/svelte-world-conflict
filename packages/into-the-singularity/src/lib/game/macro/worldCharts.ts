import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '$lib/game/types';

interface ChartDataset {
    label: string;
    data: number[];
    color: string;
}

const DEFAULT_CHART_COLOR = '#3b82f6';

function singleSeries(
    historyData: AggregatedDataPoint[],
    label: string,
    getValue: (d: AggregatedDataPoint) => number,
    color: string
): { labels: string[]; datasets: ChartDataset[] } {
    return {
        labels: historyData.map(d => d.label),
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
            d => d.indicators.gdpGrowthRate * 100,
            DEFAULT_CHART_COLOR
        ),
        globalGdpChartData: isBitcoin
            ? singleSeries(
                  historyData,
                  'Global GDP (₿)',
                  d => {
                      const gdp = d.indicators.globalGdp ?? 100_000_000_000_000;
                      const btcPrice = d.indicators.assetPrices?.bitcoin || 1;
                      return gdp / btcPrice;
                  },
                  DEFAULT_CHART_COLOR
              )
            : singleSeries(
                  historyData,
                  'Global GDP ($T)',
                  d => (d.indicators.globalGdp ?? 100_000_000_000_000) / 1e12,
                  DEFAULT_CHART_COLOR
              ),
        inflationChartData: singleSeries(
            historyData,
            isBitcoin ? 'Deflation Rate' : 'Inflation Rate',
            d => (isBitcoin ? -d.indicators.btcDeflationRate * 100 : d.indicators.inflationRate * 100),
            DEFAULT_CHART_COLOR
        ),
        unemploymentChartData: singleSeries(
            historyData,
            'Unemployment Rate',
            d => d.indicators.unemploymentRate * 100,
            DEFAULT_CHART_COLOR
        ),
        interestChartData: singleSeries(
            historyData,
            'Interest Rate',
            d => d.indicators.interestRate * 100,
            DEFAULT_CHART_COLOR
        ),
        sentimentChartData: singleSeries(
            historyData,
            'Market Sentiment',
            d => d.indicators.marketSentiment * 100,
            DEFAULT_CHART_COLOR
        ),
        bitcoinChartData: singleSeries(
            historyData,
            'Bitcoin Adoption',
            d => d.indicators.bitcoinAdoption,
            DEFAULT_CHART_COLOR
        ),
        fiatChartData: singleSeries(
            historyData,
            'Fiat Confidence',
            d => d.indicators.fiatConfidence,
            DEFAULT_CHART_COLOR
        ),
        aiWorkforceChartData: singleSeries(
            historyData,
            'AI Workforce Percentage',
            d => d.indicators.aiWorkforcePercentage * 100,
            DEFAULT_CHART_COLOR
        )
    };
}
