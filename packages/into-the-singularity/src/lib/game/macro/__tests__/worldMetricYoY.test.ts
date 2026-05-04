import { describe, expect, it } from 'vitest';
import { computeWorldPageYoY } from '../worldMetricYoY';
import { createMacroHistoryEntry, createMacroHistorySnapshot, createMacroState } from './helpers/macroTestUtils';

const CURRENT = new Date('2027-06-15');

describe('computeWorldPageYoY', () => {
    it('fiat inflation: higher inflation vs baseline is good (green)', () => {
        const macro = createMacroState({ monetaryStandard: 'fiat', inflationRate: 0.04 });
        const baseSnap = createMacroHistorySnapshot({ inflationRate: 0.03, monetaryStandard: 'fiat' });
        const baseline = createMacroHistoryEntry(new Date('2026-01-01'), baseSnap);
        const y = computeWorldPageYoY(macro, [baseline], CURRENT).inflation;
        expect(y.kind).toBe('arrow');
        if (y.kind === 'arrow') {
            expect(y.sentiment).toBe('good');
            expect(y.direction).toBe('up');
        }
    });

    it('bitcoin deflation: stronger deflation vs baseline is good', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.03,
            inflationRate: 0,
            globalGdpBtc: 1e6
        });
        const baseSnap = createMacroHistorySnapshot({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.02,
            globalGdpBtc: 1e6
        });
        const baseline = createMacroHistoryEntry(new Date('2026-01-01'), baseSnap);
        const y = computeWorldPageYoY(macro, [baseline], CURRENT).inflation;
        expect(y.kind).toBe('arrow');
        if (y.kind === 'arrow') {
            expect(y.sentiment).toBe('good');
            expect(y.text).not.toContain('%');
        }
    });

    it('hides GDP YoY when monetary regimes differ and baseline is fiat', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 100,
            globalGdp: 100_000_000_000_000
        });
        const baseSnap = createMacroHistorySnapshot({
            monetaryStandard: 'fiat',
            globalGdp: 100_000_000_000_000
        });
        const baseline = createMacroHistoryEntry(new Date('2026-01-01'), baseSnap);
        expect(computeWorldPageYoY(macro, [baseline], CURRENT).globalGdp.kind).toBe('hidden');
    });

    it('monetary standard row shows neutral arrow when regime changed', () => {
        const macro = createMacroState({ monetaryStandard: 'bitcoin', globalGdpBtc: 1 });
        const baseSnap = createMacroHistorySnapshot({
            monetaryStandard: 'fiat',
            globalGdpBtc: undefined
        });
        const baseline = createMacroHistoryEntry(new Date('2026-01-01'), baseSnap);
        const y = computeWorldPageYoY(macro, [baseline], CURRENT).monetaryStandard;
        expect(y.kind).toBe('neutral');
        if (y.kind === 'neutral') {
            expect(y.text).toContain('→');
        }
    });

    it('suppresses tiny GDP changes', () => {
        const macro = createMacroState({ monetaryStandard: 'fiat', globalGdp: 100_000_000_000_000 });
        const baseSnap = createMacroHistorySnapshot({
            monetaryStandard: 'fiat',
            globalGdp: 100_000_000_000_000 * (1 + 1e-12)
        });
        const baseline = createMacroHistoryEntry(new Date('2026-01-01'), baseSnap);
        expect(computeWorldPageYoY(macro, [baseline], CURRENT).globalGdp.kind).toBe('hidden');
    });
});
