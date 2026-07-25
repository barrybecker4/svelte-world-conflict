import { describe, expect, it } from 'vitest';
import {
    applyIncomingGameState,
    applyLevelUpCommittedToGame,
    applyLevelUpDeltasToGame,
    explorationMapLayoutChanged,
    filterIncomingGame,
    mergePendingLevelUpIntoGame,
    syncSceneUrlsFromGame
} from './applyIncomingGameState';
import type {
    CharacterSheet,
    ChatMessage,
    ExplorationMap,
    GameRecord,
    PendingLevelUp
} from '@dnd/game-core/types';

function sheet(
    partial: Partial<CharacterSheet> & Pick<CharacterSheet, 'name' | 'ownerSlot' | 'inventory'>
): CharacterSheet {
    return {
        id: `s${partial.ownerSlot}`,
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 14,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: '',
        ...partial
    };
}

function mapAt(roomId: string): ExplorationMap {
    return {
        locations: { [roomId]: { id: roomId, label: roomId, x: 0, y: 0 } },
        connections: [],
        positions: { '0': roomId },
        exploredBySlot: { '0': [roomId] }
    };
}

function game(lastUpdateAt: number, explorationMap?: ExplorationMap): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            explorationMap
        },
        createdAt: Date.now()
    };
}

describe('applyIncomingGameState', () => {
    it('ignores stale updates', () => {
        const prev = game(2000);
        const incoming = game(1000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game).toBe(prev);
        expect(result.resetDm).toBe(false);
    });

    it('applies newer updates and resets DM UI', () => {
        const prev = game(1000);
        const incoming = game(2000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game.lastUpdateAt).toBe(2000);
        expect(result.resetDm).toBe(true);
    });

    it('keeps optimistic DM narrative during committing when server snapshot is stale', () => {
        const dm: ChatMessage = {
            id: 'dm-1',
            t: 2,
            authorSlot: 'DM',
            kind: 'system',
            text: 'The torch flickers in the damp corridor.'
        };
        const prev = game(1000);
        prev.dnd.chatTail = [dm];
        const incoming = game(2000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'committing',
            playerSlot: 0
        });
        expect(result.game.dnd.chatTail).toEqual([dm]);
        expect(result.resetDm).toBe(false);
    });

    it('resets DM UI once the server snapshot includes the local DM message', () => {
        const dm: ChatMessage = {
            id: 'dm-1',
            t: 2,
            authorSlot: 'DM',
            kind: 'system',
            text: 'The torch flickers in the damp corridor.'
        };
        const prev = game(1000);
        prev.dnd.chatTail = [dm];
        const incoming = game(2000);
        incoming.dnd.chatTail = [dm];
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'committing',
            playerSlot: 0
        });
        expect(result.game.dnd.chatTail).toEqual([dm]);
        expect(result.resetDm).toBe(true);
    });

    it('preserves optimistic DM narrative on idle updates when the server tail lags', () => {
        const dm: ChatMessage = {
            id: 'dm-1',
            t: 2,
            authorSlot: 'DM',
            kind: 'system',
            text: 'The torch flickers in the damp corridor.'
        };
        const prev = game(1000);
        prev.dnd.chatTail = [dm];
        const incoming = game(2000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game.dnd.chatTail).toEqual([dm]);
        expect(result.resetDm).toBe(false);
    });

    it('detects exploration map position changes', () => {
        expect(explorationMapLayoutChanged(mapAt('hall'), mapAt('hall'))).toBe(false);
        expect(explorationMapLayoutChanged(mapAt('hall'), mapAt('corridor'))).toBe(true);
    });

    it('applies map position changes during an in-progress DM turn even when lastUpdateAt is unchanged', () => {
        const ts = 5000;
        const prev = game(ts, mapAt('hall'));
        const incoming = game(ts, mapAt('corridor'));
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.explorationMap?.positions['0']).toBe('corridor');
        expect(result.resetDm).toBe(false);
    });

    it('applies sheet HP changes during an in-progress DM turn when lastUpdateAt is unchanged', () => {
        const ts = 5000;
        const prev = game(ts);
        prev.dnd.sheets = {
            '0': {
                id: 'sheet-0',
                ownerSlot: 0,
                name: 'Bar',
                class: 'Fighter',
                race: 'Human',
                gender: 'Male',
                level: 1,
                hp: { current: 12, max: 12 },
                ac: 16,
                abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                savingThrows: [],
                skills: [],
                inventory: [],
                spells: [],
                spellSlots: { byLevel: {} },
                languages: ['Common'],
                features: [],
                conditions: [],
                xp: 0,
                gold: 0,
                notes: ''
            }
        };
        const incoming = game(ts);
        incoming.dnd.sheets = {
            '0': { ...prev.dnd.sheets['0']!, hp: { current: 6, max: 12 } }
        };
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.sheets['0']?.hp.current).toBe(6);
    });

    it('applies door state changes during an in-progress DM turn when lastUpdateAt is unchanged', () => {
        const ts = 5000;
        const closedMap: ExplorationMap = {
            locations: {
                armory: { id: 'armory', label: 'Armory', x: 0, y: 0 },
                'goblin-hall': { id: 'goblin-hall', label: 'Goblin Hall', x: 1, y: 0 }
            },
            connections: [{ from: 'armory', to: 'goblin-hall', doorOpen: false }],
            positions: { '0': 'armory' },
            exploredBySlot: { '0': ['armory'] }
        };
        const openMap: ExplorationMap = {
            ...closedMap,
            connections: [{ from: 'armory', to: 'goblin-hall', doorOpen: true }]
        };
        const prev = game(ts, closedMap);
        const incoming = game(ts, openMap);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.explorationMap?.connections[0]?.doorOpen).toBe(true);
    });

    it('ignores stale map regression during an in-progress DM turn', () => {
        const ts = 5000;
        const deepMap: ExplorationMap = {
            locations: {
                entrance: { id: 'entrance', label: 'Entrance', x: 0, y: 0 },
                hall: { id: 'hall', label: 'Hall', x: 1, y: 0 },
                crypt: { id: 'crypt', label: 'Crypt', x: 2, y: 0 }
            },
            connections: [],
            positions: { '0': 'crypt' },
            exploredBySlot: { '0': ['entrance', 'hall', 'crypt'] }
        };
        const staleMap: ExplorationMap = {
            ...deepMap,
            positions: { '0': 'entrance' },
            exploredBySlot: { '0': ['entrance'] }
        };
        const prev = game(ts, deepMap);
        const incoming = game(ts, staleMap);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.explorationMap?.positions['0']).toBe('crypt');
    });

    it('keeps prior roll theater when idle sync omits batches', () => {
        const ts = 6000;
        const prev = game(ts);
        prev.dnd.rollTheater = {
            batches: [
                {
                    t: 1,
                    threadId: 'main',
                    entries: [
                        {
                            id: 'r1',
                            label: 'Attack',
                            kind: 'attack',
                            modifier: 0,
                            total: 12,
                            actorName: 'Alice'
                        }
                    ]
                }
            ]
        };
        const incoming = game(ts + 1000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game.dnd.rollTheater?.batches).toHaveLength(1);
        expect(result.game.dnd.rollTheater?.batches[0]?.entries[0]?.id).toBe('r1');
    });

    it('accepts incoming pendingLevelUps during DM turn', () => {
        const prev = game(1000);
        const incoming = game(1000);
        incoming.dnd.pendingLevelUps = {
            '0': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: Date.now()
            }
        };
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });

    it('uses incoming sheets when pendingLevelUps arrive during DM turn without hp change', () => {
        const prev = game(1000);
        prev.dnd.sheets = {
            '1': {
                ownerSlot: 1,
                name: 'Fifi',
                level: 1,
                xp: 250,
                hp: { current: 9, max: 9 },
                class: 'Rogue',
                race: 'Halfling'
            } as GameRecord['dnd']['sheets'][string]
        };
        const incoming = game(1000);
        incoming.dnd.sheets = {
            '1': {
                ...prev.dnd.sheets['1']!,
                xp: 301
            }
        };
        incoming.dnd.pendingLevelUps = {
            '1': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: Date.now()
            }
        };
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'committing',
            playerSlot: 1
        });
        expect(result.game.dnd.sheets['1']?.xp).toBe(301);
        expect(result.game.dnd.pendingLevelUps?.['1']?.targetLevel).toBe(2);
    });

    it('applies XP-only sheet changes during an in-progress DM turn when lastUpdateAt is unchanged', () => {
        const ts = 5000;
        const prev = game(ts);
        prev.dnd.sheets = {
            '0': {
                ownerSlot: 0,
                name: 'Bari',
                level: 1,
                xp: 299,
                class: 'Fighter',
                race: 'Human',
                hp: { current: 12, max: 12 }
            } as GameRecord['dnd']['sheets'][string]
        };
        const incoming = game(ts);
        incoming.dnd.sheets = {
            '0': { ...prev.dnd.sheets['0']!, xp: 325 }
        };
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'writing',
            playerSlot: 0
        });
        expect(result.game.dnd.sheets['0']?.xp).toBe(325);
    });

    it('applies level-up sheet changes during an in-progress DM turn when ceremony clears pending', () => {
        const ts = 5000;
        const prev = game(ts);
        prev.dnd.sheets = {
            '0': {
                ownerSlot: 0,
                name: 'Bari',
                level: 1,
                xp: 325,
                class: 'Fighter',
                race: 'Human',
                hp: { current: 12, max: 12 }
            } as GameRecord['dnd']['sheets'][string]
        };
        prev.dnd.pendingLevelUps = {
            '0': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: ts
            }
        };
        const incoming = game(ts);
        incoming.dnd.sheets = {
            '0': { ...prev.dnd.sheets['0']!, level: 2, hp: { current: 20, max: 20 } }
        };
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'committing',
            playerSlot: 0
        });
        expect(result.game.dnd.sheets['0']?.level).toBe(2);
        expect(result.game.dnd.sheets['0']?.hp.max).toBe(20);
    });
});

describe('mergePendingLevelUpIntoGame', () => {
    it('adds pending level-up for a sheet without dropping others', () => {
        const base = game(1000);
        base.dnd.pendingLevelUps = {
            '0': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: 1
            }
        };
        const pending: PendingLevelUp = {
            targetLevel: 2,
            fromLevel: 1,
            steps: ['hp'],
            completedSteps: [],
            createdAt: 2
        };
        const merged = mergePendingLevelUpIntoGame(base, '1', pending);
        expect(merged.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
        expect(merged.dnd.pendingLevelUps?.['1']?.createdAt).toBe(2);
    });
});

describe('applyLevelUpDeltasToGame', () => {
    it('applies HP and level deltas from ceremony commit', () => {
        const base = game(1000);
        base.dnd.sheets = {
            '0': sheet({
                ownerSlot: 0,
                name: 'Bari',
                level: 1,
                xp: 325,
                class: 'Fighter',
                race: 'Human',
                hp: { current: 12, max: 12 },
                inventory: []
            })
        };
        const merged = applyLevelUpDeltasToGame(base, [{ sheetId: '0', level: 2, hp: { current: 20, max: 20 } }], {
            sheetId: '0',
            name: 'Bari',
            fromLevel: 1,
            toLevel: 2,
            hpBefore: { current: 12, max: 12 },
            hpAfter: { current: 20, max: 20 },
            spellSlotsBefore: { byLevel: {} },
            spellSlotsAfter: { byLevel: { '1': { max: 2, used: 0 } } }
        });
        expect(merged.dnd.sheets['0']?.level).toBe(2);
        expect(merged.dnd.sheets['0']?.hp).toEqual({ current: 20, max: 20 });
        expect(merged.dnd.sheets['0']?.spellSlots?.byLevel['1']).toEqual({ max: 2, used: 0 });
    });
});

describe('applyLevelUpCommittedToGame', () => {
    it('clears completed pending and keeps other sheets', () => {
        const base = game(1000);
        base.dnd.pendingLevelUps = {
            '0': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: 1
            },
            '1': {
                targetLevel: 2,
                fromLevel: 1,
                steps: ['hp'],
                completedSteps: [],
                createdAt: 2
            }
        };
        const merged = applyLevelUpCommittedToGame(base, '0', true);
        expect(merged.dnd.pendingLevelUps?.['0']).toBeUndefined();
        expect(merged.dnd.pendingLevelUps?.['1']?.targetLevel).toBe(2);
    });
});

describe('syncSceneUrlsFromGame', () => {
    it('maps pending images by thread', () => {
        const g = game(1000);
        g.dnd.pendingImagesByThread = {
            main: { url: 'https://example.com/a.jpeg', prompt: 'a', status: 'ready' }
        };
        expect(syncSceneUrlsFromGame({}, g)).toEqual({
            main: 'https://example.com/a.jpeg'
        });
    });
});

describe('filterIncomingGame', () => {
    it('filters chat to player-visible messages', () => {
        const g = game(1000);
        g.dnd.chatTail = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'speech',
                text: 'hello'
            }
        ];
        const filtered = filterIncomingGame(g, 0);
        expect(filtered.dnd.chatTail).toHaveLength(1);
    });
});
