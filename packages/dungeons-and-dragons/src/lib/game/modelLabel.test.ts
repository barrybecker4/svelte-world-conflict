import { describe, expect, it } from 'vitest';
import { formatNarrativeModelLabel } from './modelLabel';

describe('formatNarrativeModelLabel', () => {
    it('strips Workers AI catalog prefix', () => {
        expect(formatNarrativeModelLabel('@cf/meta/llama-3.3-70b-instruct-fp8-fast')).toBe(
            'llama-3.3-70b-instruct-fp8-fast'
        );
    });

    it('leaves other model ids unchanged', () => {
        expect(formatNarrativeModelLabel('gpt-4o')).toBe('gpt-4o');
    });
});
