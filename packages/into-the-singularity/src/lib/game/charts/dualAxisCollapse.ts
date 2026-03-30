/** Drop the unused axis when a USD+BTC chart has values in only one unit (single y-axis on the left). */
export function collapseDualAxisDatasetsIfSingleUnit<
    T extends { label: string; data: (number | null)[]; color: string; yAxisID?: 'y' | 'y1' }
>(datasets: T[]): T[] {
    if (datasets.length !== 2) return datasets;
    const usd = datasets[0];
    const btc = datasets[1];
    const usdHas = usd.data.some(v => v != null && Number.isFinite(Number(v)));
    const btcHas = btc.data.some(v => v != null && Number.isFinite(Number(v)));
    if (usdHas && btcHas) return datasets;
    if (btcHas) {
        return [{ ...btc, yAxisID: 'y' as const }];
    }
    if (usdHas) {
        return [{ ...usd, yAxisID: 'y' as const }];
    }
    return [usd];
}
