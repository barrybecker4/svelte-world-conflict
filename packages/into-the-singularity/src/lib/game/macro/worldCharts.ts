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
    const labels = historyData.map(point => point.label);
    const data = historyData.map(getValue);
    if (currentValue !== null && currentValue !== undefined) {
        labels.push(CURRENT_LABEL);
        data.push(currentValue);
    }
    return { labels, datasets: [{ label, data, color }] };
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

function computeInflationCurrent(macro: MacroState | null): number | null {
    if (macro == null) return null;
    const standard = macro.monetaryStandard;
    if (standard === 'bitcoin') return -macro.btcDeflationRate * 100;
    return macro.inflationRate * 100;
}

function computeGlobalGdpCurrent(macro: MacroState | null): number | null {
    if (macro == null) return null;
    const gdp = macro.globalGdp ?? 100_000_000_000_000;
    const standard = macro.monetaryStandard;
    if (standard === 'bitcoin') {
        if (macro.globalGdpBtc != null) return macro.globalGdpBtc;
        const bitcoinPrice = macro.assetPrices?.bitcoin || 1;
        return gdp / bitcoinPrice;
    }
    return gdp / 1e12;
}

function getGdpGrowthRateFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.gdpGrowthRate * 100;
}

function getGlobalGdpFromPointBitcoin(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    if (indicators.globalGdpBtc != null) return indicators.globalGdpBtc;
    const gdp = indicators.globalGdp ?? 100_000_000_000_000;
    const prices = indicators.assetPrices;
    const bitcoinPrice = prices?.bitcoin || 1;
    return gdp / bitcoinPrice;
}

function getGlobalGdpFromPointFiat(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    const gdp = indicators.globalGdp ?? 100_000_000_000_000;
    return gdp / 1e12;
}

function getInflationFromPoint(point: AggregatedDataPoint, isBitcoin: boolean): number {
    const indicators = point.indicators;
    if (isBitcoin) return -indicators.btcDeflationRate * 100;
    return indicators.inflationRate * 100;
}

function getUnemploymentFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.unemploymentRate * 100;
}

function getInterestFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.interestRate * 100;
}

function getSentimentFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.marketSentiment * 100;
}

function getBitcoinAdoptionFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.bitcoinAdoption;
}

function getFiatConfidenceFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.fiatConfidence;
}

function getAiWorkforceFromPoint(point: AggregatedDataPoint): number {
    const indicators = point.indicators;
    return indicators.aiWorkforcePercentage * 100;
}

function buildGdpChartData(
    input: WorldChartsInput,
    currentValue: number | null,
    isBitcoin: boolean
): { labels: string[]; datasets: ChartDataset[] } {
    const label = isBitcoin ? 'Real output growth' : 'GDP Growth Rate';
    return singleSeries(input.historyData, label, getGdpGrowthRateFromPoint, DEFAULT_CHART_COLOR, currentValue);
}

function buildGlobalGdpChartData(
    input: WorldChartsInput,
    isBitcoin: boolean,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    const label = isBitcoin ? 'Global GDP (₿)' : 'Global GDP ($T)';
    const getValue = isBitcoin ? getGlobalGdpFromPointBitcoin : getGlobalGdpFromPointFiat;
    return singleSeries(input.historyData, label, getValue, DEFAULT_CHART_COLOR, currentValue);
}

function buildInflationChartData(
    input: WorldChartsInput,
    isBitcoin: boolean,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    const getValue = (d: AggregatedDataPoint) => getInflationFromPoint(d, isBitcoin);
    return singleSeries(
        input.historyData,
        'Inflation Rate',
        getValue,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildUnemploymentChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'Unemployment Rate',
        getUnemploymentFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildInterestChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'Interest Rate',
        getInterestFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildSentimentChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'Market Sentiment',
        getSentimentFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildBitcoinChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'Bitcoin Adoption',
        getBitcoinAdoptionFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildFiatChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'Fiat Confidence',
        getFiatConfidenceFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

function buildAiWorkforceChartData(
    input: WorldChartsInput,
    currentValue: number | null
): { labels: string[]; datasets: ChartDataset[] } {
    return singleSeries(
        input.historyData,
        'AI Workforce Percentage',
        getAiWorkforceFromPoint,
        DEFAULT_CHART_COLOR,
        currentValue
    );
}

export function buildWorldCharts(input: WorldChartsInput): WorldChartsResult {
    const macro = input.macro;
    const isBitcoin = macro?.monetaryStandard === 'bitcoin';
    const inflationCurrent = computeInflationCurrent(macro);
    const globalGdpCurrent = computeGlobalGdpCurrent(macro);

    const gdpCurrent = macro ? macro.gdpGrowthRate * 100 : null;
    const unemploymentCurrent = macro ? Math.min(100, Math.max(0, macro.unemploymentRate * 100)) : null;
    const interestCurrent = macro ? macro.interestRate * 100 : null;
    const sentimentCurrent = macro ? macro.marketSentiment * 100 : null;
    const bitcoinCurrent = macro ? macro.bitcoinAdoption : null;
    const fiatCurrent = macro ? macro.fiatConfidence : null;
    const aiWorkforceCurrent = macro ? calculateAIWorkforcePercentage(macro) * 100 : null;

    return {
        gdpChartData: buildGdpChartData(input, gdpCurrent, isBitcoin ?? false),
        globalGdpChartData: buildGlobalGdpChartData(input, isBitcoin ?? false, globalGdpCurrent),
        inflationChartData: buildInflationChartData(input, isBitcoin ?? false, inflationCurrent),
        unemploymentChartData: buildUnemploymentChartData(input, unemploymentCurrent),
        interestChartData: buildInterestChartData(input, interestCurrent),
        sentimentChartData: buildSentimentChartData(input, sentimentCurrent),
        bitcoinChartData: buildBitcoinChartData(input, bitcoinCurrent),
        fiatChartData: buildFiatChartData(input, fiatCurrent),
        aiWorkforceChartData: buildAiWorkforceChartData(input, aiWorkforceCurrent)
    };
}
