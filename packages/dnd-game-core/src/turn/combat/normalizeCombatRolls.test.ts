import { describe, expect, it } from 'vitest';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import {
    orderRollsForResolution,
    reserveRollCapacity,
    stripUnanchoredPcAttackRolls,
    trimRollsToCap
} from './normalizeCombatRolls';

describe('stripUnanchoredPcAttackRolls', () => {
    it('removes placeholder PC attacks without sheetId and linked damage', () => {
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'llm-atk', label: 'Barry attack', kind: 'attack', vsAc: 12 },
                {
                    id: 'llm-dmg',
                    label: 'Barry damage',
                    kind: 'damage',
                    expression: '1d8',
                    onlyIfRollId: 'llm-atk'
                },
                { id: 'srv-pc-0-atk', label: 'Barry Longsword', kind: 'attack', sheetId: '0', vsAc: 12 }
            ]
        };
        const next = stripUnanchoredPcAttackRolls(plan);
        expect(next.rolls.map(r => r.id)).toEqual(['srv-pc-0-atk']);
    });
});

describe('trimRollsToCap', () => {
    it('drops unprotected LLM rolls before server combat pairs', () => {
        const filler = Array.from({ length: 10 }, (_, i) => ({
            id: `f${i}`,
            label: `Filler ${i}`,
            kind: 'check' as const,
            dc: 10
        }));
        const rolls = [
            ...filler,
            { id: 'srv-en-1-atk', label: 'Kobold claw', kind: 'attack' as const, modifier: 3, vsAc: 14 },
            {
                id: 'srv-en-1-dmg',
                label: 'Kobold damage',
                kind: 'damage' as const,
                expression: '1d4+1',
                sheetId: '0',
                onlyIfRollId: 'srv-en-1-atk'
            }
        ];
        const trimmed = trimRollsToCap(rolls);
        expect(trimmed.some(r => r.id === 'srv-en-1-atk')).toBe(true);
        expect(trimmed.some(r => r.id === 'srv-en-1-dmg')).toBe(true);
        expect(trimmed.length).toBeLessThanOrEqual(12);
    });
});

describe('orderRollsForResolution', () => {
    it('places server enemy rolls before LLM filler', () => {
        const ordered = orderRollsForResolution([
            { id: 'f1', label: 'Check', kind: 'check', dc: 10 },
            { id: 'srv-en-1-atk', label: 'Kobold claw', kind: 'attack', modifier: 3, vsAc: 14 },
            { id: 'a0', label: 'Barry attack', kind: 'attack', sheetId: '0', vsAc: 12 }
        ]);
        expect(ordered[0]?.id).toBe('srv-en-1-atk');
    });
});

describe('reserveRollCapacity', () => {
    it('trims LLM rolls to leave room for server injections', () => {
        const filler = Array.from({ length: 11 }, (_, i) => ({
            id: `f${i}`,
            label: `Filler ${i}`,
            kind: 'check' as const,
            dc: 10
        }));
        const reserved = reserveRollCapacity(filler, 4);
        expect(reserved.length).toBeLessThanOrEqual(8);
    });
});
