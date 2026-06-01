import { describe, expect, it } from 'vitest';
import {
    applyIncomingGameState,
    explorationMapLayoutChanged
} from './applyIncomingGameState';
import type { ExplorationMap, GameRecord } from '@dnd/game-core/types';

function mapAt(roomId: string): ExplorationMap {
    return {
        locations: { [roomId]: { id: roomId, label: roomId } },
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
                armory: { id: 'armory', label: 'Armory' },
                'goblin-hall': { id: 'goblin-hall', label: 'Goblin Hall' }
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
});
