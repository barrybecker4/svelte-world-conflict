import { describe, it, expect } from 'vitest';
import { applyCurrencyDelta } from './currency';

describe('applyCurrencyDelta', () => {
    it('subtracts gold with goldAdd', () => {
        expect(applyCurrencyDelta({ gold: 10, silver: 0 }, { goldAdd: -7 })).toEqual({ gold: 3, silver: 0 });
    });

    it('borrows gp when silverAdd goes negative', () => {
        expect(applyCurrencyDelta({ gold: 10, silver: 2 }, { silverAdd: -4 })).toEqual({ gold: 9, silver: 8 });
    });

    it('carries excess silver into gold', () => {
        expect(applyCurrencyDelta({ gold: 1, silver: 8 }, { silverAdd: 5 })).toEqual({ gold: 2, silver: 3 });
    });

    it('applies goldAdd before gold override', () => {
        expect(applyCurrencyDelta({ gold: 10, silver: 0 }, { goldAdd: -7, gold: 5 })).toEqual({ gold: 5, silver: 0 });
    });
});
