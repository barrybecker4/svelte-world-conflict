import { describe, expect, it, vi } from 'vitest';
import { createDmSessionCallbacks, type DmSessionHandlerContext } from './createDmSessionCallbacks';
import type { GameRecord, PendingLevelUp } from '@dnd/game-core/types';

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
                '1': {
                    ownerSlot: 1,
                    name: 'Fifi',
                    level: 1,
                    xp: 301,
                    class: 'Rogue',
                    race: 'Halfling',
                    hp: { current: 9, max: 9 }
                } as GameRecord['dnd']['sheets'][string]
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
        setGame: (g) => {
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
});
