import type { AggregatedDataPoint } from './macroHistory';
import type { MacroState } from '$lib/game/types';
import { calculateAIWorkforcePercentage } from './macroIndicators';

interface ChartDataset {
    label: string;
    data: number[];
    color: string;
}

const CURRENT_LABEL = 'Now';
const DEFAULT_CHART_COLOR = '#3b82f6';

function singleSeries(
    historyData: AggregatedDataPoint[],
    label: string,
    getValue: (d: AggregatedDataPoint) => number,
    color: string,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    const labels = historyData.map(d => d.label);
    const data = historyData.map(getValue);
    if (currentValue !== null && currentValue !== undefined) {
        labels.push(CURRENT_LABEL);
        data.push(currentValue);
    }
    return {
        labels,
        datasets: [{ label, data, color }]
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

    const inflationCurrent =
        macro == null
            ? null
            : isBitcoin
              ? -macro.btcDeflationRate * 100
              : macro.inflationRate * 100;
    const globalGdpCurrent =
        macro == null
            ? null
            : isBitcoin
              ? (macro.globalGdp ?? 100_000_000_000_000) / (macro.assetPrices?.bitcoin || 1)
              : (macro.globalGdp ?? 100_000_000_000_000) / 1e12;

    return {
        gdpChartData: singleSeries(
            historyData,
            'GDP Growth Rate',
            d => d.indicators.gdpGrowthRate * 100,
            DEFAULT_CHART_COLOR,
            macro ? macro.gdpGrowthRate * 100 : null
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
                  DEFAULT_CHART_COLOR,
                  globalGdpCurrent
              )
            : singleSeries(
                  historyData,
                  'Global GDP ($T)',
                  d => (d.indicators.globalGdp ?? 100_000_000_000_000) / 1e12,
                  DEFAULT_CHART_COLOR,
                  globalGdpCurrent
              ),
        inflationChartData: singleSeries(
            historyData,
            isBitcoin ? 'Deflation Rate' : 'Inflation Rate',
            d => (isBitcoin ? -d.indicators.btcDeflationRate * 100 : d.indicators.inflationRate * 100),
            DEFAULT_CHART_COLOR,
            inflationCurrent
        ),
        unemploymentChartData: singleSeries(
            historyData,
            'Unemployment Rate',
            d => d.indicators.unemploymentRate * 100,
            DEFAULT_CHART_COLOR,
            macro ? Math.min(100, Math.max(0, macro.unemploymentRate * 100)) : null
        ),
        interestChartData: singleSeries(
            historyData,
            'Interest Rate',
            d => d.indicators.interestRate * 100,
            DEFAULT_CHART_COLOR,
            macro ? macro.interestRate * 100 : null
        ),
        sentimentChartData: singleSeries(
            historyData,
            'Market Sentiment',
            d => d.indicators.marketSentiment * 100,
            DEFAULT_CHART_COLOR,
            macro ? macro.marketSentiment * 100 : null
        ),
        bitcoinChartData: singleSeries(
            historyData,
            'Bitcoin Adoption',
            d => d.indicators.bitcoinAdoption,
            DEFAULT_CHART_COLOR,
            macro ? macro.bitcoinAdoption : null
        ),
        fiatChartData: singleSeries(
            historyData,
            'Fiat Confidence',
            d => d.indicators.fiatConfidence,
            DEFAULT_CHART_COLOR,
            macro ? macro.fiatConfidence : null
        ),
        aiWorkforceChartData: singleSeries(
            historyData,
            'AI Workforce Percentage',
            d => d.indicators.aiWorkforcePercentage * 100,
            DEFAULT_CHART_COLOR,
            macro ? calculateAIWorkforcePercentage(macro) * 100 : null
        )
    };
}
