import { describe, it, expect } from 'vitest';
import { buildWorldFateBullets } from '../worldFateRecapLines';

describe('buildWorldFateBullets', () => {
    it('picks among template variants deterministically from variantSalt', () => {
        const a = buildWorldFateBullets({
            occurredEventIds: ['genocide_unwanted_demographics'],
            variantSalt: 'salt-a'
        });
        const b = buildWorldFateBullets({
            occurredEventIds: ['genocide_unwanted_demographics'],
            variantSalt: 'salt-a'
        });
        const c = buildWorldFateBullets({
            occurredEventIds: ['genocide_unwanted_demographics'],
            variantSalt: 'salt-b-different'
        });
        expect(a[0]).toBe(b[0]);
        expect(a.length).toBeGreaterThan(0);
        expect(/genocide|extermination/i.test(a[0])).toBe(true);
        expect(c[0]).toBeTruthy();
    });

    it('orders extinction before CBDC stack when both apply', () => {
        const lines = buildWorldFateBullets({
            extinctionReached: true,
            occurredEventIds: ['global_cbdc_launch', 'cbdc_social_credit_mesh'],
            monetaryStandard: 'fiat',
            variantSalt: 'x'
        });
        expect(lines[0]).toMatch(/extinction|Extinction/i);
        expect(lines.some(l => /CBDC|social credit|behavior/i.test(l))).toBe(true);
    });

    it('includes ASI crisis recap when ai_singularity_crisis occurred', () => {
        const lines = buildWorldFateBullets({
            occurredEventIds: ['ai_singularity_crisis'],
            variantSalt: 'asi-salt'
        });
        expect(lines.some(l => /ASI|breakout|frontier stack/i.test(l))).toBe(true);
    });
});
