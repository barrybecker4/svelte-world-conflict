import { describe, expect, it } from 'vitest';
import { extractJsonFromText, normalizeStructuredResponse } from './extractStructuredJson';

describe('extractJsonFromText', () => {
    it('parses fenced JSON', () => {
        expect(extractJsonFromText('```json\n{"correct": true, "masteryDelta": 10}\n```')).toEqual({
            correct: true,
            masteryDelta: 10
        });
    });

    it('tolerates trailing commas on quoted JSON', () => {
        expect(extractJsonFromText('{"correct": true, "masteryDelta": 5,}')).toEqual({
            correct: true,
            masteryDelta: 5
        });
    });

    it('tolerates loose keys and Python-style literals', () => {
        expect(extractJsonFromText('{correct: True, masteryDelta: 5, note: None}')).toEqual({
            correct: true,
            masteryDelta: 5,
            note: null
        });
    });

    it('throws when no object is present', () => {
        expect(() => extractJsonFromText('not json at all')).toThrow(/No JSON object/);
    });
});

describe('normalizeStructuredResponse', () => {
    it('unwraps nested response fields', () => {
        expect(normalizeStructuredResponse({ response: { correct: false, masteryDelta: 0 } })).toEqual({
            correct: false,
            masteryDelta: 0
        });
    });

    it('parses string payloads', () => {
        expect(normalizeStructuredResponse('{"a": 1}')).toEqual({ a: 1 });
    });

    it('rejects empty and unexpected shapes', () => {
        expect(() => normalizeStructuredResponse(null)).toThrow(/Empty structured/);
        expect(() => normalizeStructuredResponse(42)).toThrow(/Unexpected structured/);
    });
});
