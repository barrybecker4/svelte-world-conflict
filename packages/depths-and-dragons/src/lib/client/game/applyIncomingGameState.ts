import type { SheetDelta } from '@dnd/game-core/bookkeeping/schema';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import { applySheetDelta } from '@dnd/game-core/sheet/apply/applySheetDelta';
import { normalizeCharacterSheet } from '@dnd/game-core/sheet/apply/sheetDefaults';
import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';
import type { GameRecord, PendingLevelUp } from '@dnd/game-core/types';
import type { DmPhase } from '#lib/client/dmPhase.js';
import { isDmTurnInProgress } from '#lib/client/dmTurnClient.js';
import { filterGameRecordForSlot } from '@dnd/game-core/chat/chatVisibility';
import { mergeGameDuringDmTurn, mergeGameWhenIdle } from '#lib/client/game/mergeIncomingGameState.js';

export { explorationMapLayoutChanged } from '#lib/client/game/pickForwardMapState.js';
export { syncSceneUrlsFromGame } from '#lib/client/game/syncSceneUrls.js';

export function mergePendingLevelUpIntoGame(game: GameRecord, sheetId: string, pending: PendingLevelUp): GameRecord {
    return {
        ...game,
        dnd: {
            ...game.dnd,
            pendingLevelUps: {
                ...game.dnd.pendingLevelUps,
                [sheetId]: pending
            }
        }
    };
}

export function applyLevelUpDeltasToGame(game: GameRecord, deltas: SheetDelta[], change?: LevelUpChange): GameRecord {
    let sheets = { ...game.dnd.sheets };
    for (const delta of deltas) {
        const key = resolveSheetKey(sheets, delta.sheetId) ?? String(delta.sheetId);
        const sheet = sheets[key];
        if (!sheet) continue;
        sheets[key] = applySheetDelta(normalizeCharacterSheet(sheet), delta);
    }
    if (change?.spellSlotsAfter) {
        const sheet = sheets[change.sheetId];
        if (sheet) {
            sheets[change.sheetId] = {
                ...sheet,
                spellSlots: {
                    byLevel: Object.fromEntries(
                        Object.entries(change.spellSlotsAfter.byLevel).map(([k, v]) => [k, { ...v }])
                    )
                }
            };
        }
    }
    return { ...game, dnd: { ...game.dnd, sheets } };
}

export function applyLevelUpCommittedToGame(
    game: GameRecord,
    sheetId: string,
    completed: boolean,
    nextPending?: PendingLevelUp
): GameRecord {
    const pending = { ...game.dnd.pendingLevelUps };
    if (completed) delete pending[sheetId];
    if (nextPending) pending[sheetId] = nextPending;
    const pendingLevelUps = Object.keys(pending).length > 0 ? pending : undefined;
    return {
        ...game,
        dnd: { ...game.dnd, pendingLevelUps }
    };
}

export type ApplyIncomingGameStateInput = {
    prev: GameRecord | null;
    incoming: GameRecord;
    dmPhase: DmPhase;
    playerSlot: number;
    resetDm?: boolean;
};

export type ApplyIncomingGameStateResult = {
    game: GameRecord;
    resetDm: boolean;
    sceneUrlsPatch?: Record<string, string>;
};

export function filterIncomingGame(g: GameRecord, playerSlot: number): GameRecord {
    return filterGameRecordForSlot(g, playerSlot);
}

export function applyIncomingGameState(input: ApplyIncomingGameStateInput): ApplyIncomingGameStateResult {
    const forceReset = input.resetDm === true;
    const prev = input.prev;
    const incoming =
        input.incoming.status === 'ACTIVE' || input.incoming.status === 'PAUSED'
            ? filterIncomingGame(input.incoming, input.playerSlot)
            : input.incoming;

    if (
        prev?.lastUpdateAt != null &&
        incoming.lastUpdateAt != null &&
        incoming.lastUpdateAt < prev.lastUpdateAt &&
        !forceReset
    ) {
        return { game: prev, resetDm: false };
    }

    if (!forceReset && isDmTurnInProgress(input.dmPhase) && prev) {
        return mergeGameDuringDmTurn(prev, incoming, input.dmPhase, input.playerSlot);
    }

    return mergeGameWhenIdle(prev, incoming, input.playerSlot);
}
