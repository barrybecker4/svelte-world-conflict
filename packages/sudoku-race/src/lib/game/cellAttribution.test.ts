import { describe, expect, it } from 'vitest';
import { attributionSlot, attributionTitle, playerBySlot } from './cellAttribution';
import type { Player } from './types';

const players: Player[] = [
    { slotIndex: 0, name: 'Alice', color: '#60a5fa' },
    { slotIndex: 1, name: 'Bob', color: '#a78bfa' }
];

describe('cellAttribution', () => {
    it('resolves player by slot', () => {
        expect(playerBySlot(players, 1)?.name).toBe('Bob');
        expect(playerBySlot(players, 9)).toBeUndefined();
    });

    it('skips givens and uncredited cells', () => {
        const givens = [
            [5, 0],
            [0, 0]
        ];
        const entered = [
            [-1, 0],
            [-1, -1]
        ];
        expect(attributionSlot(givens, entered, 0, 0)).toBeNull();
        expect(attributionSlot(givens, entered, 0, 1)).toBe(0);
        expect(attributionSlot(givens, entered, 1, 0)).toBeNull();
        expect(attributionSlot(givens, null, 0, 1)).toBeNull();
    });

    it('builds tooltip text', () => {
        expect(attributionTitle('Alice', undefined)).toBe('Entered by Alice');
        expect(attributionTitle('Alice', 'Conflicts in row')).toBe(
            'Entered by Alice. Conflicts in row'
        );
        expect(attributionTitle(undefined, 'Conflicts in row')).toBe('Conflicts in row');
        expect(attributionTitle(undefined, undefined)).toBeUndefined();
    });
});
