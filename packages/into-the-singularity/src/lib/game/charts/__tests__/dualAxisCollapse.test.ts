import { describe, expect, it } from 'vitest';
import { collapseDualAxisDatasetsIfSingleUnit } from '../dualAxisCollapse';
import type { Dataset } from 'shared-ui';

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
});
