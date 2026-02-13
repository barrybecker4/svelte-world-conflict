import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';

const SHARES_OUTSTANDING = 1_000_000;

export function buildSyntheticSeries(
    history: { date: Date | string; indicators?: { assetPrices?: { stockIndex?: number }; marketSentiment?: number } }[]
): Map<string, number> {
    const series = new Map<string, number>();
    if (!history || history.length === 0) return series;

    let p = 100;
    for (let i = 0; i < history.length; i++) {
        if (i > 0) {
            const prev = history[i - 1];
            const cur = history[i];
            const prevIdx = prev?.indicators?.assetPrices?.stockIndex ?? 0;
            const curIdx = cur?.indicators?.assetPrices?.stockIndex ?? 0;

            let mult = 1;
            if (prevIdx > 0 && curIdx > 0) {
                mult = curIdx / prevIdx;
            } else {
                const prevSent = prev?.indicators?.marketSentiment ?? 0.5;
                const curSent = cur?.indicators?.marketSentiment ?? 0.5;
                mult = 1 + (curSent - prevSent) * 0.2;
            }
            mult = Math.max(0.7, Math.min(1.3, mult));
            p = p * mult;
        }

        const raw = history[i].date;
        const d = raw instanceof Date ? raw : new Date(raw);
        const dateKey = d.toISOString().split('T')[0];
        series.set(dateKey, p);
    }
    return series;
}

export interface SharePriceChartParams {
    macroHistory: {
        date: Date | string;
        indicators?: { assetPrices?: { stockIndex?: number }; marketSentiment?: number };
    }[];
    historyData: AggregatedDataPoint[];
    selectedCompany: {
        id: string;
        sharePrice: number;
        valuationAtStartOfYear: number;
    };
    sharePriceHistoryByCompany: Record<string, Record<string, number>>;
    sharePriceScaleByCompany: Record<string, number>;
}

export interface SharePriceChartResult {
    labels: string[];
    datasets: { label: string; data: number[]; color: string }[];
}

export function buildSharePriceChartData(params: SharePriceChartParams): SharePriceChartResult {
    const {
        macroHistory,
        historyData,
        selectedCompany,
        sharePriceHistoryByCompany,
        sharePriceScaleByCompany
    } = params;

    if (macroHistory.length === 0) {
        const startOfYearPrice = selectedCompany.valuationAtStartOfYear / SHARES_OUTSTANDING;
        const currentPrice = selectedCompany.sharePrice;
        if (startOfYearPrice > 0 && currentPrice > 0) {
            return {
                labels: ['Start of Year', 'Current'],
                datasets: [
                    { label: 'Share Price', data: [startOfYearPrice, currentPrice], color: '#3b82f6' }
                ]
            };
        }
        if (currentPrice > 0) {
            return {
                labels: ['Current'],
                datasets: [{ label: 'Share Price', data: [currentPrice], color: '#3b82f6' }]
            };
        }
        return { labels: [], datasets: [] };
    }

    const currentPrice = selectedCompany.sharePrice;
    if (currentPrice <= 0) return { labels: [], datasets: [] };

    const startOfYearPrice = selectedCompany.valuationAtStartOfYear / SHARES_OUTSTANDING;
    const companyHistory = sharePriceHistoryByCompany[selectedCompany.id] ?? {};
    const syntheticSeries = buildSyntheticSeries(macroHistory);
    const scale = sharePriceScaleByCompany[selectedCompany.id] ?? 1;
    const filteredPrices: number[] = [];
    let lastKnown = startOfYearPrice > 0 ? startOfYearPrice : currentPrice;

    for (const dataPoint of historyData) {
        const pointDate = dataPoint.date instanceof Date ? dataPoint.date : new Date(dataPoint.date);
        const dateKey = pointDate.toISOString().split('T')[0];
        const recorded = companyHistory[dateKey];
        if (typeof recorded === 'number' && Number.isFinite(recorded) && recorded > 0) {
            lastKnown = recorded;
            filteredPrices.push(recorded);
        } else {
            const synth = syntheticSeries.get(dateKey);
            if (typeof synth === 'number' && Number.isFinite(synth) && synth > 0) {
                const backfilled = synth * scale;
                lastKnown = backfilled;
                filteredPrices.push(backfilled);
            } else {
                filteredPrices.push(lastKnown);
            }
        }
    }

    if (filteredPrices.length > 0) filteredPrices[filteredPrices.length - 1] = currentPrice;

    const plainPrices = filteredPrices.map((p) => {
        const num = Number(p);
        return Number.isFinite(num) && num > 0 ? num : 0;
    });
    const plainLabels = historyData.map((d) => String(d.label));

    return {
        labels: plainLabels,
        datasets: [{ label: 'Share Price', data: plainPrices, color: '#3b82f6' }]
    };
}
