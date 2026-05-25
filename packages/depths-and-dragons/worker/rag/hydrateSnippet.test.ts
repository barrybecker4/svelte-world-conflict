import { describe, expect, it } from 'vitest';
import { hydrateRagSnippet } from './hydrateSnippet';

describe('hydrateRagSnippet', () => {
    it('prefers stored chunk text over metadata', () => {
        const snippet = hydrateRagSnippet(
            'srd-chunk-0',
            { section: 'Combat', text: 'stored text' },
            { section: 'Meta', text: 'meta text' },
            'SRD'
        );
        expect(snippet.text).toBe('stored text');
        expect(snippet.section).toBe('Combat');
    });

    it('falls back to metadata when stored chunk is missing', () => {
        const snippet = hydrateRagSnippet(
            'srd-chunk-full-only',
            undefined,
            { section: 'Concentration', text: 'Constitution saving throw.' },
            'SRD'
        );
        expect(snippet.text).toBe('Constitution saving throw.');
        expect(snippet.section).toBe('Concentration');
    });
});
