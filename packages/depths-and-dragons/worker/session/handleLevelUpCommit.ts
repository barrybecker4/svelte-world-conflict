import type { SheetDelta } from '@dnd/game-core/bookkeeping/schema';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { activeThreadIdForSlot } from '@dnd/game-core/party/partyLayout';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import {
    appendLevelUpCelebrationNarrative,
    pendingLevelUpEventPayload
} from '@dnd/game-core/sheet/progression/levelUpNarrative';
import {
    applyHpRollPreview,
    applyLevelUpStepCommit,
    LevelUpCommitError
} from '@dnd/game-core/sheet/progression/levelUpCommit';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import type {
    LevelUpAsiChoices,
    LevelUpHpChoices,
    LevelUpSpellChoices,
    LevelUpStep,
    PendingLevelUp
} from '@dnd/game-core/sheet/progression/levelUpTypes';
import { pendingLevelUpPreview } from '@dnd/game-core/sheet/progression/pendingLevelUp';
import type { GameRecord } from '@dnd/game-core/types';
import { z } from 'zod';
import type { DndWorkerEnv } from '../env';
import { persistGameRecord } from '../gameStateClient';
import { pullGameFromPagesApp } from '../pagesGameSync';
import { dndLog, dndWarn } from '../dndLog';
import type { SessionGameCache } from './gameCache';

const hpChoicesSchema = z.object({
    mode: z.enum(['average', 'roll']),
    rollTotal: z.number().optional()
});

const asiChoicesSchema = z.object({
    abilityAdd: z.object({
        STR: z.number().optional(),
        DEX: z.number().optional(),
        CON: z.number().optional(),
        INT: z.number().optional(),
        WIS: z.number().optional(),
        CHA: z.number().optional()
    })
});

const spellChoicesSchema = z.object({
    spells: z.array(
        z.object({
            id: z.string(),
            name: z.string(),
            level: z.number(),
            prepared: z.boolean().optional()
        })
    )
});

export type LevelUpHandleResult =
    | { kind: 'ignored' }
    | { kind: 'rejected'; message: string }
    | { kind: 'hpPreview'; rollTotal: number }
    | {
          kind: 'committed';
          game: GameRecord;
          gameId: string;
          threadId: string;
          sheetId: string;
          deltas: SheetDelta[];
          completed: boolean;
          change: LevelUpChange;
          nextPending: PendingLevelUp | null;
      };

function parseChoices(step: LevelUpStep, raw: unknown): LevelUpHpChoices | LevelUpAsiChoices | LevelUpSpellChoices {
    if (step === 'hp') return hpChoicesSchema.parse(raw) as LevelUpHpChoices;
    if (step === 'asi') return asiChoicesSchema.parse(raw) as LevelUpAsiChoices;
    return spellChoicesSchema.parse(raw) as LevelUpSpellChoices;
}

export async function handleLevelUpPreviewRoll(
    env: DndWorkerEnv,
    gameCache: SessionGameCache,
    data: Record<string, unknown>,
    sessionGameId: string,
    sessionPlayerId: string | undefined
): Promise<LevelUpHandleResult> {
    const gameId = String(data.gameId ?? sessionGameId);
    const playerId = String(data.playerId ?? sessionPlayerId ?? '0');
    const slot = parseInt(playerId, 10);
    if (Number.isNaN(slot)) return { kind: 'ignored' };

    let game = await gameCache.loadGameForSession(gameId);
    if (!game) {
        gameCache.invalidateGame(gameId);
        game = await pullGameFromPagesApp(env, gameId);
        if (game) {
            await persistGameRecord(env, game);
            gameCache.rememberGame(game);
        }
    }
    if (!game) return { kind: 'rejected', message: 'Game state not available.' };
    if (game.status !== 'ACTIVE') {
        return { kind: 'rejected', message: 'Game is not active.' };
    }

    ensurePartyLayout(game.dnd);
    const sheetId = String(slot);
    const sheet = game.dnd.sheets[sheetId];
    if (!sheet || sheet.ownerSlot !== slot) {
        return { kind: 'rejected', message: 'You can only roll for your own level-up.' };
    }

    try {
        const rollTotal = applyHpRollPreview(game, sheetId);
        bumpLastUpdateAt(game);
        await persistGameRecord(env, game);
        gameCache.rememberGame(game);
        return { kind: 'hpPreview', rollTotal };
    } catch (e) {
        const message = e instanceof LevelUpCommitError ? e.message : 'HP roll failed.';
        return { kind: 'rejected', message };
    }
}

export async function handleLevelUpCommit(
    env: DndWorkerEnv,
    gameCache: SessionGameCache,
    data: Record<string, unknown>,
    sessionGameId: string,
    sessionPlayerId: string | undefined
): Promise<LevelUpHandleResult> {
    const gameId = String(data.gameId ?? sessionGameId);
    const playerId = String(data.playerId ?? sessionPlayerId ?? '0');
    const step = data.step as LevelUpStep;
    if (step !== 'hp' && step !== 'asi' && step !== 'spell') {
        return { kind: 'rejected', message: 'Invalid level-up step.' };
    }

    const slot = parseInt(playerId, 10);
    if (Number.isNaN(slot)) return { kind: 'ignored' };

    let game = await gameCache.loadGameForSession(gameId);
    if (!game) {
        gameCache.invalidateGame(gameId);
        game = await pullGameFromPagesApp(env, gameId);
        if (game) {
            await persistGameRecord(env, game);
            gameCache.rememberGame(game);
        }
    }
    if (!game) return { kind: 'rejected', message: 'Game state not available.' };
    if (game.status !== 'ACTIVE') {
        return { kind: 'rejected', message: 'Game is not active.' };
    }

    ensurePartyLayout(game.dnd);
    const sheetId = String(slot);
    const sheet = game.dnd.sheets[sheetId];
    if (!sheet || sheet.ownerSlot !== slot) {
        return { kind: 'rejected', message: 'You can only commit your own level-up choices.' };
    }

    let choices: LevelUpHpChoices | LevelUpAsiChoices | LevelUpSpellChoices;
    try {
        choices = parseChoices(step, data.choices);
    } catch {
        return { kind: 'rejected', message: 'Invalid level-up choices.' };
    }

    const threadId = activeThreadIdForSlot(game.dnd.party!, slot);
    const now = Date.now();

    try {
        const result = applyLevelUpStepCommit(game, sheetId, step, choices);

        game.dnd.log.recentEvents.push({
            t: now,
            kind: 'discovery',
            text: `Level-up ceremony: ${sheet.name} completed ${step} step.`,
            actors: [sheet.name],
            threadId
        });

        bumpLastUpdateAt(game);
        await persistGameRecord(env, game);
        gameCache.rememberGame(game);

        dndLog(gameId, 'level_up_commit', {
            sheetId,
            step,
            completed: result.completed,
            threadId
        });

        return {
            kind: 'committed',
            game,
            gameId,
            threadId,
            sheetId,
            deltas: result.deltas,
            completed: result.completed,
            change: result.change,
            nextPending: result.nextPending
        };
    } catch (e) {
        const message = e instanceof LevelUpCommitError ? e.message : 'Level-up commit failed.';
        dndWarn(gameId, 'level_up_commit_rejected', { sheetId, step, message });
        return { kind: 'rejected', message };
    }
}

export function buildLevelUpCommittedBroadcast(
    game: GameRecord,
    threadId: string,
    sheetId: string,
    deltas: SheetDelta[],
    completed: boolean,
    change: LevelUpChange,
    nextPending: PendingLevelUp | null
) {
    const sheet = game.dnd.sheets[sheetId];
    const messages: Record<string, unknown>[] = [
        {
            type: 'levelUpCommitted',
            sheetId,
            deltas,
            completed,
            change,
            ...(nextPending && sheet
                ? {
                      nextPending: pendingLevelUpEventPayload(
                          sheetId,
                          nextPending,
                          pendingLevelUpPreview(sheet, nextPending)
                      )
                  }
                : {})
        }
    ];

    if (completed) {
        const celebration = appendLevelUpCelebrationNarrative(game, threadId, [change]);
        if (celebration) {
            messages.push({ type: 'dmNarrativeEnd', message: celebration });
        }
    }

    return messages;
}
