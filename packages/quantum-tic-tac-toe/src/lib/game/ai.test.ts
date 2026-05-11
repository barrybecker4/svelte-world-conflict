import { describe, it, expect } from 'vitest';
import { createInitialState, applySpookyMove } from './logic';
import { listLegalSpookyMoves } from './logic';
import { chooseAiMove } from './ai';

describe('quantum tic-tac-toe AI', () => {
    it('easy spooky move is always among legal moves', () => {
        const s = createInitialState('ai1');
        const legal = new Set(listLegalSpookyMoves(s).map(([a, b]) => `${a},${b}`));
        for (let i = 0; i < 20; i++) {
            const m = chooseAiMove(s, 0, 'easy', Math.random);
            expect(m.type).toBe('spooky');
            if (m.type !== 'spooky') continue;
            const key = m.a < m.b ? `${m.a},${m.b}` : `${m.b},${m.a}`;
            expect(legal.has(key)).toBe(true);
        }
    });

    it('medium and hard spooky moves are legal on opening', () => {
        const s = createInitialState('ai2');
        const legal = new Set(listLegalSpookyMoves(s).map(([a, b]) => `${a},${b}`));
        for (const diff of ['medium', 'hard'] as const) {
            const m = chooseAiMove(s, 0, diff, () => 0.42);
            expect(m.type).toBe('spooky');
            if (m.type !== 'spooky') continue;
            const key = m.a < m.b ? `${m.a},${m.b}` : `${m.b},${m.a}`;
            expect(legal.has(key)).toBe(true);
        }
    });

    it(
        'very_hard spooky move is legal on opening',
        { timeout: 12_000 },
        () => {
            const s = createInitialState('ai2b');
            const legal = new Set(listLegalSpookyMoves(s).map(([a, b]) => `${a},${b}`));
            const m = chooseAiMove(s, 0, 'very_hard', () => 0.42);
            expect(m.type).toBe('spooky');
            if (m.type !== 'spooky') return;
            const key = m.a < m.b ? `${m.a},${m.b}` : `${m.b},${m.a}`;
            expect(legal.has(key)).toBe(true);
        }
    );

    it(
        'very_hard collapse move is legal',
        { timeout: 12_000 },
        () => {
            let s = createInitialState('ai6');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            const m = chooseAiMove(s, 1, 'very_hard', () => 0.42);
            expect(m.type).toBe('collapse');
            if (m.type === 'collapse') {
                expect(m.optionIndex === 0 || m.optionIndex === 1).toBe(true);
            }
        }
    );

    it('collapse-phase easy move is a legal option index', () => {
        let s = createInitialState('ai3');
        s = applySpookyMove(s, 0, 8);
        s = applySpookyMove(s, 0, 4);
        s = applySpookyMove(s, 8, 4);
        expect(s.phase).toBe('collapse_choice');
        for (let i = 0; i < 15; i++) {
            const m = chooseAiMove(s, 1, 'easy', Math.random);
            expect(m.type).toBe('collapse');
            if (m.type === 'collapse') {
                expect(m.optionIndex === 0 || m.optionIndex === 1).toBe(true);
            }
        }
    });
});
