import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../character/types';
import {
    appendTheaterBatch,
    buildTheaterRollBatch,
    buildTheaterRolls,
    bumpTheaterRoundForThread,
    mergeRollTheaterState,
    MAX_THEATER_BATCHES,
    resetTheaterRoundForThread,
    resolvedRollsIncludeCombat
} from './theaterRolls';
import type { PlannedRoll, ResolvedRoll } from './resolveRolls';

function stubSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: '0',
        ownerSlot: 0,
        name: 'Briana',
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 16,
        abilities: { STR: 16, DEX: 10, CON: 14, INT: 8, WIS: 12, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 10,
        notes: '',
        ...overrides
    };
}

describe('buildTheaterRolls', () => {
    const sheets = { '0': stubSheet(), '1': stubSheet({ id: '1', ownerSlot: 1, name: 'Karlach' }) };

    it('enriches PC attack with actor name and strips nat suffix from label', () => {
        const planned: PlannedRoll[] = [
            { id: 'r1', label: 'Briana attack', kind: 'attack', sheetId: '0', vsAc: 10 }
        ];
        const resolved: ResolvedRoll[] = [
            {
                id: 'r1',
                label: 'Briana attack (nat 20)',
                kind: 'attack',
                natural: 20,
                modifier: 3,
                total: 23,
                hit: true,
                success: true
            }
        ];
        const entries = buildTheaterRolls(planned, resolved, sheets);
        expect(entries[0]?.actorSheetId).toBe('0');
        expect(entries[0]?.actorName).toBe('Briana');
        expect(entries[0]?.label).toBe('Briana attack');
        expect(entries[0]?.flair).toBe('crit');
    });

    it('enriches enemy attack without sheetId', () => {
        const planned: PlannedRoll[] = [
            { id: 'srv-en-1-atk', label: 'Zombie claw', kind: 'attack', modifier: 3, vsAc: 16 }
        ];
        const resolved: ResolvedRoll[] = [
            {
                id: 'srv-en-1-atk',
                label: 'Zombie claw',
                kind: 'attack',
                natural: 14,
                modifier: 3,
                total: 17,
                hit: true,
                success: true
            }
        ];
        const entries = buildTheaterRolls(planned, resolved, sheets);
        expect(entries[0]?.actorSheetId).toBeUndefined();
        expect(entries[0]?.actorName).toBe('Zombie claw');
    });

    it('enriches PC-targeting damage with target and actor from prereq attack', () => {
        const planned: PlannedRoll[] = [
            { id: 'srv-en-1-atk', label: 'Zombie claw', kind: 'attack', modifier: 3, vsAc: 16 },
            {
                id: 'srv-en-1-dmg',
                label: 'Zombie claw damage',
                kind: 'damage',
                expression: '1d6+1',
                sheetId: '0',
                onlyIfRollId: 'srv-en-1-atk'
            }
        ];
        const resolved: ResolvedRoll[] = [
            {
                id: 'srv-en-1-atk',
                label: 'Zombie claw',
                kind: 'attack',
                natural: 14,
                modifier: 3,
                total: 17,
                hit: true,
                success: true
            },
            {
                id: 'srv-en-1-dmg',
                label: 'Zombie claw damage',
                kind: 'damage',
                modifier: 0,
                total: 5,
                expression: '1d6+1',
                success: true
            }
        ];
        const entries = buildTheaterRolls(planned, resolved, sheets);
        const dmg = entries[1];
        expect(dmg?.actorName).toBe('Zombie claw');
        expect(dmg?.targetSheetId).toBe('0');
        expect(dmg?.targetName).toBe('Briana');
    });

    it('marks skipped damage', () => {
        const planned: PlannedRoll[] = [
            { id: 'r1', label: 'Briana attack', kind: 'attack', sheetId: '0', vsAc: 30 },
            {
                id: 'r2',
                label: 'Briana damage',
                kind: 'damage',
                expression: '1d8+3',
                onlyIfRollId: 'r1'
            }
        ];
        const resolved: ResolvedRoll[] = [
            {
                id: 'r1',
                label: 'Briana attack',
                kind: 'attack',
                natural: 5,
                modifier: 3,
                total: 8,
                hit: false,
                success: false
            },
            {
                id: 'r2',
                label: 'Briana damage',
                kind: 'damage',
                modifier: 0,
                total: 0,
                skipped: true
            }
        ];
        const entries = buildTheaterRolls(planned, resolved, sheets);
        expect(entries[1]?.skipped).toBe(true);
        expect(entries[1]?.actorName).toBe('Briana');
    });

    it('enriches check with success and fumble flair', () => {
        const planned: PlannedRoll[] = [
            { id: 'c1', label: 'Perception check', kind: 'check', sheetId: '1', dc: 12 }
        ];
        const resolved: ResolvedRoll[] = [
            {
                id: 'c1',
                label: 'Perception check',
                kind: 'check',
                natural: 1,
                modifier: 2,
                total: 3,
                success: false
            }
        ];
        const entries = buildTheaterRolls(planned, resolved, sheets);
        expect(entries[0]?.actorName).toBe('Karlach');
        expect(entries[0]?.success).toBe(false);
        expect(entries[0]?.flair).toBe('fumble');
    });
});

describe('appendTheaterBatch', () => {
    it('caps batches at MAX_THEATER_BATCHES', () => {
        let state = appendTheaterBatch(undefined, {
            t: 1,
            threadId: 'main',
            entries: []
        });
        for (let i = 2; i <= MAX_THEATER_BATCHES + 3; i++) {
            state = appendTheaterBatch(state, { t: i, threadId: 'main', entries: [] });
        }
        expect(state.batches).toHaveLength(MAX_THEATER_BATCHES);
        expect(state.batches[0]?.t).toBe(4);
        expect(state.batches[state.batches.length - 1]?.t).toBe(MAX_THEATER_BATCHES + 3);
    });
});

describe('bumpTheaterRoundForThread', () => {
    it('increments per thread independently', () => {
        const first = bumpTheaterRoundForThread(undefined, 'main');
        expect(first.round).toBe(1);
        const second = bumpTheaterRoundForThread(first.state, 'main');
        expect(second.round).toBe(2);
        const east = bumpTheaterRoundForThread(second.state, 'east');
        expect(east.round).toBe(1);
        expect(east.state.roundByThread).toEqual({ main: 2, east: 1 });
    });
});

describe('resetTheaterRoundForThread', () => {
    it('clears round for one thread without affecting others', () => {
        const state = bumpTheaterRoundForThread(undefined, 'main').state;
        const withEast = bumpTheaterRoundForThread(state, 'east').state;
        const reset = resetTheaterRoundForThread(withEast, 'main');
        expect(reset.roundByThread).toEqual({ east: 1 });
    });

    it('returns unchanged state when thread has no counter', () => {
        expect(resetTheaterRoundForThread(undefined, 'main')).toEqual({ batches: [] });
    });
});

describe('resolvedRollsIncludeCombat', () => {
    it('returns true for attack or damage rolls', () => {
        expect(resolvedRollsIncludeCombat([{ kind: 'attack' }])).toBe(true);
        expect(resolvedRollsIncludeCombat([{ kind: 'damage' }])).toBe(true);
    });

    it('returns false for skill checks and saves only', () => {
        expect(resolvedRollsIncludeCombat([{ kind: 'check' }])).toBe(false);
        expect(resolvedRollsIncludeCombat([{ kind: 'save' }])).toBe(false);
    });
});

describe('mergeRollTheaterState', () => {
    it('keeps prior batches when incoming only bumps round counter', () => {
        const prev = {
            batches: [{ t: 1, threadId: 'main', round: 3, entries: [] }],
            roundByThread: { main: 3 }
        };
        const incoming = { batches: [], roundByThread: { main: 5 } };
        expect(mergeRollTheaterState(prev, incoming)).toEqual({
            batches: prev.batches,
            roundByThread: { main: 5 }
        });
    });

    it('prefers incoming batches and merges round counters', () => {
        const prev = {
            batches: [{ t: 1, threadId: 'main', round: 2, entries: [] }],
            roundByThread: { main: 2 }
        };
        const incoming = {
            batches: [
                { t: 1, threadId: 'main', round: 2, entries: [] },
                { t: 2, threadId: 'main', round: 5, entries: [] }
            ],
            roundByThread: { main: 5 }
        };
        expect(mergeRollTheaterState(prev, incoming)?.batches).toHaveLength(2);
        expect(mergeRollTheaterState(prev, incoming)?.roundByThread).toEqual({ main: 5 });
    });
});

describe('buildTheaterRollBatch', () => {
    it('includes threadId, timestamp, and round', () => {
        const batch = buildTheaterRollBatch([], [], {}, 'thread-a', 999, 3);
        expect(batch.threadId).toBe('thread-a');
        expect(batch.t).toBe(999);
        expect(batch.round).toBe(3);
    });
});
