import { describe, it, expect } from 'vitest';
import { extractJsonFromText, extractStructuredPayload } from './extractStructuredJson';

describe('extractStructuredJson', () => {
    it('parses JSON inside markdown fences', () => {
        const raw = extractJsonFromText('Here:\n```json\n{"deltas":[],"events":[]}\n```');
        expect(raw).toEqual({ deltas: [], events: [] });
    });

    it('unwraps nested response field', () => {
        const raw = extractStructuredPayload({
            response: '{"deltas":[{"sheetId":"0"}],"events":[]}'
        });
        expect(raw).toEqual({ deltas: [{ sheetId: '0' }], events: [] });
    });

    it('handles trailing commas', () => {
        const raw = extractJsonFromText('{"deltas": [], "events": [],}');
        expect(raw).toEqual({ deltas: [], events: [] });
    });

    it('parses single-quoted object literals', () => {
        const raw = extractJsonFromText("{'deltas': [], 'events': []}");
        expect(raw).toEqual({ deltas: [], events: [] });
    });

    it('parses unquoted keys', () => {
        const raw = extractJsonFromText('{deltas: [], events: []}');
        expect(raw).toEqual({ deltas: [], events: [] });
    });

    it('unwraps Workers-style response with single-quoted inner JSON', () => {
        const raw = extractStructuredPayload({
            response: "{'deltas': [{'sheetId': '0', 'hp': {'current': 8}}], 'events': []}"
        });
        expect(raw).toEqual({
            deltas: [{ sheetId: '0', hp: { current: 8 } }],
            events: []
        });
    });

    it('coerces nested response object via narrative text path', () => {
        const raw = extractStructuredPayload({
            response: { deltas: [{ sheetId: '0' }], events: [] }
        });
        expect(raw).toEqual({ deltas: [{ sheetId: '0' }], events: [] });
    });
});
