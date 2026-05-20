import { describe, it, expect } from 'vitest';
import { parseRagMode, useKeywordRag } from './ragMode';

describe('ragMode', () => {
    it('parseRagMode accepts keyword and vectorize', () => {
        expect(parseRagMode('keyword')).toBe('keyword');
        expect(parseRagMode('  VECTORIZE ')).toBe('vectorize');
        expect(parseRagMode('invalid')).toBeUndefined();
    });

    it('useKeywordRag respects RAG_MODE=keyword even with RULES_INDEX', () => {
        expect(useKeywordRag({ RAG_MODE: 'keyword', RULES_INDEX: {} as VectorizeIndex })).toBe(true);
    });

    it('useKeywordRag uses vectorize path when RAG_MODE=vectorize and index is bound', () => {
        expect(useKeywordRag({ RAG_MODE: 'vectorize', RULES_INDEX: {} as VectorizeIndex })).toBe(false);
    });

    it('useKeywordRag defaults to keyword without RULES_INDEX', () => {
        expect(useKeywordRag({})).toBe(true);
    });

    it('useKeywordRag defaults to vectorize with RULES_INDEX', () => {
        expect(useKeywordRag({ RULES_INDEX: {} as VectorizeIndex })).toBe(false);
    });
});
