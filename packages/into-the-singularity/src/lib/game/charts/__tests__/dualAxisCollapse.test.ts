import { describe, expect, it } from 'vitest';
import { collapseDualAxisDatasetsIfSingleUnit } from '../dualAxisCollapse';
import type { Dataset } from '#lib/game/charts/chartViewTypes.js';

describe('collapseDualAxisDatasetsIfSingleUnit', () => {
    const usd: Dataset = { label: 'A ($)', data: [1, null], color: '#000', yAxisID: 'y' };
    const btc: Dataset = { label: 'A (₿)', data: [null, 2], color: '#000', yAxisID: 'y1' };

    it('keeps both when each has a value', () => {
        expect(collapseDualAxisDatasetsIfSingleUnit([usd, btc])).toEqual([usd, btc]);
    });

    it('returns only BTC on y when USD is all null', () => {
        const u: Dataset = { ...usd, data: [null, null] };
        expect(collapseDualAxisDatasetsIfSingleUnit([u, btc])).toEqual([{ ...btc, yAxisID: 'y' }]);
    });

    it('returns only USD on y when BTC is all null', () => {
        const b: Dataset = { ...btc, data: [null, null] };
        expect(collapseDualAxisDatasetsIfSingleUnit([usd, b])).toEqual([{ ...usd, yAxisID: 'y' }]);
    });

    it('returns first dataset unchanged when not exactly two datasets', () => {
        expect(collapseDualAxisDatasetsIfSingleUnit([usd])).toEqual([usd]);
        expect(collapseDualAxisDatasetsIfSingleUnit([usd, btc, usd])).toEqual([usd, btc, usd]);
    });

    it('returns USD dataset when both series are entirely null or non-finite', () => {
        const u: Dataset = { ...usd, data: [null, null] };
        const b: Dataset = { ...btc, data: [null, null] };
        expect(collapseDualAxisDatasetsIfSingleUnit([u, b])).toEqual([u]);
    });

    it('treats NaN as empty like null for collapse decision', () => {
        const u: Dataset = { ...usd, data: [NaN, null] };
        const b: Dataset = { ...btc, data: [null, 2] };
        expect(collapseDualAxisDatasetsIfSingleUnit([u, b])).toEqual([{ ...btc, yAxisID: 'y' }]);
    });
});
