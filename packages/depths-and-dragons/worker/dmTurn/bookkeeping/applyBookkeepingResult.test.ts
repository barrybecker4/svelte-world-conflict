import { describe, it, expect, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import type { BookkeepingIntegrityResult } from '@dnd/game-core/bookkeeping/integrity/bookkeepingIntegrity';
import { buildBookkeepingIntegrityContext } from '@dnd/game-core/bookkeeping/integrity/bookkeepingIntegrity';
import { createStarterSheet } from '@dnd/game-core/lifecycle/phases';
import { applyBookkeepingResult } from './applyBookkeepingResult';
import type { DmTurnHost } from '../types';
import type { LLMProvider } from '../../llm';

vi.mock('../../compressThreadLog', () => ({
    compressThreadLog: vi.fn(async () => undefined)
}));

function emptyBookkeeping(levelUps: LevelUpChange[] = []): BookkeepingIntegrityResult {
    return {
        appliedDiff: { deltas: [], events: [] },
        policyStats: {
            strippedSpellSlotUses: 0,
            mergedBeatPlanSpellSlotUses: 0,
            strippedPartyRegroup: false,
            strippedBlueprintMovement: false,
            sanitizedObjective: false,
            mergedBeatPlanDoorStates: 0,
            strippedUnauthorizedDefeats: 0,
            strippedPendingLevelUpFields: 0,
            strippedOocObjectiveCompletion: false
        },
        combatDefeatEntityIds: [],
        pcDamageSheetIds: [],
        autoAwards: [],
        awardedKeys: [],
        levelUps
    };
}

function levelUpChange(sheetId: string, name: string): LevelUpChange {
    const slots = { byLevel: {} as Record<string, { max: number; used: number }> };
    return {
        sheetId,
        name,
        fromLevel: 1,
        toLevel: 2,
        hpBefore: { max: 10, current: 10 },
        hpAfter: { max: 14, current: 14 },
        spellSlotsBefore: slots,
        spellSlotsAfter: slots
    };
}

describe('applyBookkeepingResult', () => {
    it('broadcasts dmNarrativeEnd and levelUpPending for pending level-ups', async () => {
        const sheet = createStarterSheet(0, 'Hero', 'Fighter');
        const game: GameRecord = {
            gameId: 'g1',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'Hero', color: '#f00', isAI: false }],
            dnd: {
                scenarioId: 'tutorial-cave',
                sheets: { '0': sheet },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                pendingLevelUps: {
                    '0': {
                        targetLevel: 2,
                        fromLevel: 1,
                        steps: ['hp'],
                        completedSteps: [],
                        createdAt: Date.now()
                    }
                }
            },
            createdAt: 0,
            lastUpdateAt: 1
        };
        const broadcastToThread = vi.fn();
        const host = {
            env: {},
            broadcastToThread,
            broadcastToGame: vi.fn()
        } as unknown as DmTurnHost;
        const preview = levelUpChange('0', 'Hero');
        const integrityCtx = buildBookkeepingIntegrityContext({
            game,
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            presentSlots: [0]
        });

        await applyBookkeepingResult({
            host,
            gameId: 'g1',
            threadId: 'main',
            game,
            narrative: 'Victory.',
            integrityCtx,
            validationWarnings: [],
            provider: {} as LLMProvider,
            bookkeeping: emptyBookkeeping([preview]),
            diffCompressNow: false
        });

        expect(broadcastToThread).toHaveBeenCalledWith(
            'g1',
            'main',
            expect.objectContaining({ type: 'dmNarrativeEnd' }),
            game
        );
        expect(broadcastToThread).toHaveBeenCalledWith(
            'g1',
            'main',
            expect.objectContaining({
                type: 'levelUpPending',
                sheetId: '0',
                pending: expect.objectContaining({ fromLevel: 1, targetLevel: 2 }),
                preview: expect.objectContaining({ name: 'Hero', toLevel: 2 })
            }),
            game
        );
    });
});
