import { describe, it, expect } from 'vitest';
import { extractJsonFromText, extractStructuredPayload } from './extractStructuredJson';
import { normalizeStructuredLlmResponse } from './normalizeStructuredLlmResponse';
import { StructuredLlmParseError } from './structuredLlmDebug';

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

    it('unwraps nested response object', () => {
        const raw = extractStructuredPayload({
            response: { deltas: [{ sheetId: '0' }], events: [] }
        });
        expect(raw).toEqual({ deltas: [{ sheetId: '0' }], events: [] });
    });

    it('rejects result envelope without response', () => {
        expect(() =>
            normalizeStructuredLlmResponse({
                result: { deltas: [], events: [] }
            })
        ).toThrow(StructuredLlmParseError);
    });

    it('passes through bare inventory fragment for sheet-sync coercers', () => {
        expect(normalizeStructuredLlmResponse({ id: 'dagger', name: 'Dagger' })).toEqual({
            id: 'dagger',
            name: 'Dagger'
        });
    });

    it('unwraps response-wrapped bare inventory fragment', () => {
        expect(
            normalizeStructuredLlmResponse({
                response: '{"id":"dagger","name":"Dagger"}'
            })
        ).toEqual({ id: 'dagger', name: 'Dagger' });
    });

    it('passes through top-level delta arrays', () => {
        expect(normalizeStructuredLlmResponse([{ sheetId: '0', silverAdd: -9 }])).toEqual([
            { sheetId: '0', silverAdd: -9 }
        ]);
    });

    it('unwraps bookkeeping wrapper key', () => {
        const raw = normalizeStructuredLlmResponse({
            bookkeeping: {
                deltas: [],
                events: [{ kind: 'travel', text: 'Moved east', actors: [] }]
            }
        });
        expect(raw).toEqual({
            deltas: [],
            events: [{ kind: 'travel', text: 'Moved east', actors: [] }]
        });
    });

    it('repairs missing comma between properties on separate lines', () => {
        const raw = extractJsonFromText('{\n"deltas":[{"sheetId":"0"\n"hp":{"current":8,"max":12}}]\n}');
        expect(raw).toEqual({ deltas: [{ sheetId: '0', hp: { current: 8, max: 12 } }] });
    });

    it('repairs missing comma when number value is at end of line', () => {
        const raw = extractJsonFromText('{\n"deltas":[{"sheetId":0\n"hp":{"current":8,"max":12}}]\n}');
        expect(raw).toEqual({ deltas: [{ sheetId: 0, hp: { current: 8, max: 12 } }] });
    });

    it('repairs missing comma between properties on same line', () => {
        const raw = extractJsonFromText('{"deltas":[] "events":[]}');
        expect(raw).toEqual({ deltas: [], events: [] });
    });

    it('repairs missing comma after nested object', () => {
        const raw = extractJsonFromText(
            '{"deltas":[{"sheetId":"0","hp":{"current":8,"max":12}} {"sheetId":"1","hp":{"current":5,"max":10}}]}'
        );
        expect(raw).toEqual({
            deltas: [
                { sheetId: '0', hp: { current: 8, max: 12 } },
                { sheetId: '1', hp: { current: 5, max: 10 } }
            ]
        });
    });

    it('repairs missing comma with no whitespace (combat sheet-sync shape)', () => {
        // Exact V8 error: position 24 (line 2 column 23)
        const raw = extractJsonFromText('{\n"deltas":[{"sheetId":0"hp":{"current":8}}]}');
        expect(raw).toEqual({ deltas: [{ sheetId: 0, hp: { current: 8 } }] });
    });

    it('repairs missing comma between adjacent string values', () => {
        const raw = extractJsonFromText('{"deltas":[{"sheetId":"0""hp":{"current":8}}]}');
        expect(raw).toEqual({ deltas: [{ sheetId: '0', hp: { current: 8 } }] });
    });

    it('repairs unicode minus and leading plus on numbers', () => {
        expect(extractJsonFromText('{"deltas":[{"sheetId":"0","silverAdd":\u22129}]}')).toEqual({
            deltas: [{ sheetId: '0', silverAdd: -9 }]
        });
        expect(extractJsonFromText('{"deltas":[{"sheetId":"0","goldAdd":+5}]}')).toEqual({
            deltas: [{ sheetId: '0', goldAdd: 5 }]
        });
    });

    it('prefers the largest balanced object when LLM prefixes an empty object', () => {
        const raw = extractJsonFromText(
            '{}\n{"deltas":[],"events":[],"objectiveUpdate":{"subquestComplete":"belaks-journal"}}'
        );
        expect(raw).toEqual({
            deltas: [],
            events: [],
            objectiveUpdate: { subquestComplete: 'belaks-journal' }
        });
    });

    it('parses bookkeeping after subquestComplete boolean is normalized through the pipeline', async () => {
        const { parseStructuredResponse } = await import('./parseStructuredResponse');
        const { parseBookkeepingDiff } = await import('@dnd/game-core/bookkeeping/schema');
        const parsed = parseStructuredResponse(
            '{}\n{"deltas":[],"events":[],"objectiveUpdate":{"subquestComplete":true}}',
            parseBookkeepingDiff
        );
        expect(parsed.deltas).toEqual([]);
        expect(parsed.objectiveUpdate?.subquestComplete).toBeUndefined();
    });
});
