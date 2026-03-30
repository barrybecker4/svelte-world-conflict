import { describe, it, expect } from 'vitest';
import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';
import type { GameEvent, MacroState } from '$lib/game/types';
import { dateToChartXIndex, buildChartVerticalMarkers, eventMarkerDirective } from '../chartVerticalMarkers';

function point(iso: string, label: string): AggregatedDataPoint {
    return {
        date: new Date(iso),
        label,
        indicators: {} as AggregatedDataPoint['indicators']
    };
}

describe('dateToChartXIndex', () => {
    it('maps to closest history bucket', () => {
        const hist = [point('2025-01-01T12:00:00Z', 'Jan 1'), point('2025-01-20T12:00:00Z', 'Jan 20')];
        const labels = ['Jan 1', 'Jan 20', 'Now'];
        const end = new Date('2025-02-01T12:00:00Z');
        expect(dateToChartXIndex(new Date('2025-01-02T12:00:00Z'), hist, labels, end)).toBe(0);
        expect(dateToChartXIndex(new Date('2025-01-19T12:00:00Z'), hist, labels, end)).toBe(1);
    });

    it('maps dates on or after last history point to trailing Now column', () => {
        const hist = [point('2025-01-01T12:00:00Z', 'a'), point('2025-02-01T12:00:00Z', 'b')];
        const labels = ['a', 'b', 'Now'];
        const end = new Date('2025-03-01T12:00:00Z');
        expect(dateToChartXIndex(new Date('2025-02-10T12:00:00Z'), hist, labels, end)).toBe(2);
    });

    it('maps Current trailing column like Now', () => {
        const hist = [point('2025-01-01T12:00:00Z', 'x')];
        const labels = ['x', 'Current'];
        const end = new Date('2025-02-01T12:00:00Z');
        expect(dateToChartXIndex(new Date('2025-02-01T12:00:00Z'), hist, labels, end)).toBe(1);
    });

    it('uses index zero when history is empty but labels exist (desync guard)', () => {
        const labels = ['Only'];
        const end = new Date('2025-02-01T12:00:00Z');
        expect(dateToChartXIndex(new Date('2025-01-15T12:00:00Z'), [], labels, end)).toBe(0);
    });
});

describe('eventMarkerDirective', () => {
    it('treats black_swan without isGood as bad color', () => {
        const ev = {
            id: 'x',
            type: 'black_swan' as const,
            timestamp: new Date(),
            title: 'T',
            description: ''
        };
        expect(eventMarkerDirective(ev)).toEqual({ add: true, color: '#f87171' });
    });

    it('uses tech color for patent_discovered', () => {
        const ev = {
            id: 'p',
            type: 'patent_discovered' as const,
            timestamp: new Date(),
            title: 'Patent',
            description: ''
        };
        expect(eventMarkerDirective(ev)).toEqual({ add: true, color: '#a855f7' });
    });
});

describe('buildChartVerticalMarkers', () => {
    const hist = [point('2025-01-01T12:00:00Z', 'a'), point('2025-02-01T12:00:00Z', 'b')];
    const labels = ['a', 'b', 'Now'];
    const end = new Date('2025-03-01T12:00:00Z');

    it('returns empty when no history', () => {
        expect(
            buildChartVerticalMarkers({
                labels,
                chartHistoryData: [],
                chartWindowEnd: end,
                eventLog: [],
                macro: null
            })
        ).toEqual([]);
    });

    it('ignores events outside chart window', () => {
        const log: GameEvent[] = [
            {
                id: '1',
                type: 'world_event',
                timestamp: new Date('2024-06-01T12:00:00Z'),
                title: 'Old',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        expect(m).toHaveLength(0);
    });

    it('assigns palette by event type', () => {
        const log: GameEvent[] = [
            {
                id: 'a',
                type: 'black_swan',
                timestamp: new Date('2025-01-10T12:00:00Z'),
                title: 'Bad',
                description: '',
                isGood: false
            },
            {
                id: 'b',
                type: 'black_swan',
                timestamp: new Date('2025-01-11T12:00:00Z'),
                title: 'Good',
                description: '',
                isGood: true
            },
            {
                id: 'c',
                type: 'tech_unlock',
                timestamp: new Date('2025-01-12T12:00:00Z'),
                title: 'Tech',
                description: ''
            },
            {
                id: 'd',
                type: 'world_event',
                timestamp: new Date('2025-01-13T12:00:00Z'),
                title: 'World',
                description: ''
            },
            {
                id: 'e',
                type: 'macro_change',
                timestamp: new Date('2025-01-14T12:00:00Z'),
                title: 'Macro',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        const byTitle = Object.fromEntries(m.map(x => [x.label, x.color]));
        expect(m).toHaveLength(4);
        expect(byTitle['Bad']).toBe('#f87171');
        expect(byTitle['Good']).toBe('#4ade80');
        expect(byTitle['Tech']).toBe('#a855f7');
        expect(byTitle['World']).toBe('#7dd3fc');
        expect(byTitle['Macro']).toBeUndefined();
    });

    it('skips achieved milestone when tech_unlock already recorded that milestone', () => {
        const log: GameEvent[] = [
            {
                id: 't',
                type: 'tech_unlock',
                timestamp: new Date('2025-01-15T12:00:00Z'),
                title: 'Unlock',
                description: '',
                data: { milestone: 'advanced_llms' }
            }
        ];
        const macro: Partial<MacroState> = {
            achievedMilestoneDates: { advanced_llms: '2025-01-15T12:00:00.000Z' }
        };
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: macro as MacroState
        });
        expect(m.filter(x => x.label === 'Advanced LLMs')).toHaveLength(0);
        expect(m.some(x => x.label === 'Unlock')).toBe(true);
    });

    it('dedupes same xIndex and label from duplicate event log rows', () => {
        const log: GameEvent[] = [
            {
                id: 'dup1',
                type: 'tech_unlock',
                timestamp: new Date('2025-01-12T12:00:00Z'),
                title: 'Same Title',
                description: ''
            },
            {
                id: 'dup2',
                type: 'tech_unlock',
                timestamp: new Date('2025-01-12T12:00:00Z'),
                title: 'Same Title',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        expect(m.filter(x => x.label === 'Same Title')).toHaveLength(1);
    });

    it('includes events exactly on chart window start and end', () => {
        const log: GameEvent[] = [
            {
                id: 'start',
                type: 'world_event',
                timestamp: new Date('2025-01-01T12:00:00Z'),
                title: 'At start',
                description: ''
            },
            {
                id: 'end',
                type: 'world_event',
                timestamp: end,
                title: 'At end',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        expect(m.map(x => x.label).sort()).toEqual(['At end', 'At start']);
    });

    it('colors black_swan without isGood like a bad swan', () => {
        const log: GameEvent[] = [
            {
                id: 'u',
                type: 'black_swan',
                timestamp: new Date('2025-01-10T12:00:00Z'),
                title: 'Uncertain',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        expect(m).toHaveLength(1);
        expect(m[0].color).toBe('#f87171');
    });

    it('shows patent_discovered with tech marker color', () => {
        const log: GameEvent[] = [
            {
                id: 'pat',
                type: 'patent_discovered',
                timestamp: new Date('2025-01-11T12:00:00Z'),
                title: 'New patent',
                description: ''
            }
        ];
        const m = buildChartVerticalMarkers({
            labels,
            chartHistoryData: hist,
            chartWindowEnd: end,
            eventLog: log,
            macro: null
        });
        expect(m).toHaveLength(1);
        expect(m[0].color).toBe('#a855f7');
    });
});
