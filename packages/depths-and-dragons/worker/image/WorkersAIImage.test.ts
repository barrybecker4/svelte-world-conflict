import { describe, it, expect } from 'vitest';
import { buildKleinFormData, DEFAULT_KLEIN_GUIDANCE } from './WorkersAIImage';

describe('buildKleinFormData', () => {
    it('includes guidance and dimensions', () => {
        const form = buildKleinFormData('a tavern scene', {
            guidance: 4,
            width: 512,
            height: 512
        });
        expect(form.get('prompt')).toBe('a tavern scene');
        expect(form.get('guidance')).toBe('4');
        expect(form.get('width')).toBe('512');
        expect(form.get('height')).toBe('512');
    });

    it('uses default guidance when omitted', () => {
        const form = buildKleinFormData('scene', {});
        expect(form.get('guidance')).toBe(String(DEFAULT_KLEIN_GUIDANCE));
    });

    it('does not send seed (Workers AI Klein schema rejects it)', () => {
        const form = buildKleinFormData('scene', { seed: 42, guidance: 3 });
        expect(form.get('seed')).toBeNull();
    });
});
