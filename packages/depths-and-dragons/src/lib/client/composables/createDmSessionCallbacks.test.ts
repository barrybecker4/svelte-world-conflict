import { describe, expect, it, vi } from 'vitest';
import { createDmSessionCallbacks, type DmSessionHandlerContext } from './createDmSessionCallbacks';
import { onLevelUpCommitted } from './dmSessionLevelUpHandlers';
import type { CharacterSheet, GameRecord, PendingLevelUp } from '@dnd/game-core/types';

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

function game(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Bar', color: '#f00' },
            { slotIndex: 1, name: 'Fifi', color: '#0f0' }
        ],
        lastUpdateAt: 1000,
        dnd: {
            scenarioId: 'test',
            sheets: {
                '1': sheet({
                    ownerSlot: 1,
                    name: 'Fifi',
                    level: 1,
                    xp: 301,
                    class: 'Rogue',
                    race: 'Halfling',
                    hp: { current: 9, max: 9 },
                    inventory: []
                })
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

function makeCtx(overrides: Partial<DmSessionHandlerContext> = {}): DmSessionHandlerContext {
    let currentGame: GameRecord | null = game();
    return {
        getPlayerSlot: () => 1,
        getGame: () => currentGame,
        getUiPhase: () => 'playing',
        getDmPhase: () => 'idle',
        getDmTurnStartedAt: () => null,
        setGame: g => {
            currentGame = g;
        },
        setDmPhase: vi.fn(),
        setDmError: vi.fn(),
        setStreamingText: vi.fn(),
        appendStreamingText: vi.fn(),
        setDmModel: vi.fn(),
        setDmTurnStartedAt: vi.fn(),
        setBookkeepingError: vi.fn(),
        setSessionWorkerWarning: vi.fn(),
        setCastError: vi.fn(),
        setSceneImageError: vi.fn(),
        setGameOutcome: vi.fn(),
        getSessionConnected: () => true,
        setSessionConnected: vi.fn(),
        setSessionConnectError: vi.fn(),
        applyGameState: vi.fn(),
        resetDmUi: vi.fn(),
        startDmWatchdog: vi.fn(),
        stopDmWatchdog: vi.fn(),
        cancelPostDmStateSync: vi.fn(),
        schedulePostDmStateSync: vi.fn(),
        rememberSceneImage: vi.fn(),
        transitionWaitingHostToPlay: vi.fn(),
        loadGame: vi.fn(),
        syncPollIfNeeded: vi.fn(),
        onRollsResolved: vi.fn(),
        syncTheaterFromGame: vi.fn(),
        resetLevelUpHpRoll: vi.fn(),
        setLevelUpHpRollTotal: vi.fn(),
        setLevelUpHpRolling: vi.fn(),
        setLevelUpRejected: vi.fn(),
        ...overrides
    };
}

describe('createDmSessionCallbacks', () => {
    it('merges levelUpPending into client game state', () => {
        const ctx = makeCtx();
        const callbacks = createDmSessionCallbacks(ctx);
        const pending: PendingLevelUp = {
            targetLevel: 2,
            fromLevel: 1,
            steps: ['hp'],
            completedSteps: [],
            createdAt: Date.now()
        };

        callbacks.onLevelUpPending?.({
            sheetId: '1',
            pending,
            preview: {
                sheetId: '1',
                name: 'Fifi',
                fromLevel: 1,
                toLevel: 2,
                hpBefore: { current: 9, max: 9 },
                hpAfter: { current: 9, max: 9 },
                spellSlotsBefore: { byLevel: {} },
                spellSlotsAfter: { byLevel: {} }
            }
        });

        expect(ctx.getGame()?.dnd.pendingLevelUps?.['1']).toEqual(pending);
    });

    it('applies level-up commit deltas to the client sheet', () => {
        const ctx = makeCtx();
        onLevelUpCommitted(ctx, {
            sheetId: '1',
            deltas: [{ sheetId: '1', level: 2, hp: { current: 15, max: 15 } }],
            completed: true,
            change: {
                sheetId: '1',
                name: 'Fifi',
                fromLevel: 1,
                toLevel: 2,
                hpBefore: { current: 9, max: 9 },
                hpAfter: { current: 15, max: 15 },
                spellSlotsBefore: { byLevel: {} },
                spellSlotsAfter: { byLevel: {} }
            }
        });
        expect(ctx.getGame()?.dnd.sheets['1']?.level).toBe(2);
        expect(ctx.getGame()?.dnd.sheets['1']?.hp).toEqual({ current: 15, max: 15 });
        expect(ctx.getGame()?.dnd.pendingLevelUps?.['1']).toBeUndefined();
    });

    it('rolls back optimistic chat on rejection during queued phase', () => {
        let currentGame: GameRecord | null = game();
        currentGame = {
            ...currentGame,
            dnd: {
                ...currentGame.dnd,
                chatTail: [
                    {
                        id: 'local-1',
                        t: Date.now(),
                        authorSlot: 1,
                        kind: 'speech',
                        text: 'hello'
                    }
                ]
            }
        };
        const resetDmUi = vi.fn();
        const ctx = makeCtx({
            getGame: () => currentGame,
            setGame: g => {
                currentGame = g;
            },
            getDmPhase: () => 'queued',
            resetDmUi
        });
        const callbacks = createDmSessionCallbacks(ctx);
        callbacks.onChatRejected?.('blocked', 'hello');
        expect(currentGame?.dnd.chatTail).toHaveLength(0);
        expect(resetDmUi).toHaveBeenCalled();
    });

    it('sets dm error state on dm error', () => {
        const setDmError = vi.fn();
        const stopDmWatchdog = vi.fn();
        const ctx = makeCtx({ setDmError, stopDmWatchdog });
        const callbacks = createDmSessionCallbacks(ctx);
        callbacks.onDmError?.('worker exploded');
        expect(setDmError).toHaveBeenCalledWith('worker exploded');
        expect(stopDmWatchdog).toHaveBeenCalled();
    });

    it('marks session disconnected when silent reload fails on connect', async () => {
        const setSessionConnected = vi.fn();
        const loadGame = vi.fn().mockRejectedValue(new Error('reload failed'));
        const ctx = makeCtx({ setSessionConnected, loadGame, getSessionConnected: () => false });
        const callbacks = createDmSessionCallbacks(ctx);
        callbacks.onConnected?.();
        await Promise.resolve();
        await Promise.resolve();
        expect(setSessionConnected).toHaveBeenCalledWith(false);
    });
});
