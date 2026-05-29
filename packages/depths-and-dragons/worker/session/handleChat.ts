import type { ChatMessage, GameRecord } from '../../src/lib/game/types';
import type { DndWorkerEnv } from '../env';
import { persistGameRecord } from '../gameStateClient';
import { pullGameFromPagesApp } from '../pagesGameSync';
import { pcLeveledCastBlockedReason } from '../../src/lib/game/bookkeeping/spellSlotBookkeeping';
import { ensurePartyLayout } from '../../src/lib/game/party/partyMigration';
import { activeThreadIdForSlot } from '../../src/lib/game/party/partyLayout';
import { parseClientMovementIntent } from '../../src/lib/game/turn/clientMovementIntent';
import { dndLog, dndWarn } from '../dndLog';
import type { SessionGameCache } from './gameCache';
import type { TurnDebounce } from './turnDebounce';

export type ChatHandleResult =
    | { kind: 'ignored' }
    | { kind: 'rejected'; message: string; text: string }
    | { kind: 'queued'; game: GameRecord; gameId: string; threadId: string; msg: ChatMessage };

export async function handleChatMessage(
    env: DndWorkerEnv,
    gameCache: SessionGameCache,
    turnDebounce: TurnDebounce,
    data: Record<string, unknown>,
    sessionGameId: string,
    sessionPlayerId: string | undefined
): Promise<ChatHandleResult> {
    const gameId = String(data.gameId ?? sessionGameId);
    const playerId = String(data.playerId ?? sessionPlayerId ?? '0');
    const text = String(data.text ?? '').trim();
    if (!text || !gameId) return { kind: 'ignored' };

    let game = await gameCache.loadGameForSession(gameId);
    if (!game) {
        gameCache.invalidateGame(gameId);
        game = await pullGameFromPagesApp(env, gameId);
        if (game) {
            await persistGameRecord(env, game);
            gameCache.rememberGame(game);
            dndLog(gameId, 'chat_pages_recovered', { status: game.status });
        }
    }
    if (!game) {
        dndWarn(gameId, 'chat_ignored_no_game', { playerId });
        return {
            kind: 'rejected',
            message:
                'Game state not synced to the session worker yet. Reload the page; if it persists, restart `npm run dev:wrangler`.',
            text
        };
    }
    if (game.status !== 'ACTIVE') {
        const ended =
            game.status === 'COMPLETED'
                ? 'This adventure has ended.'
                : `Game is not active (status=${game.status}).`;
        return { kind: 'rejected', message: ended, text };
    }
    ensurePartyLayout(game.dnd);
    const slot = parseInt(playerId, 10);
    if (Number.isNaN(slot)) return { kind: 'ignored' };
    const threadId = activeThreadIdForSlot(game.dnd.party!, slot);

    const player = game.players[slot];
    if (!player?.name.trim() || player.isAI) return { kind: 'ignored' };
    if (!game.dnd.sheets[String(slot)]) {
        dndWarn(gameId, 'chat_ignored_no_sheet', { playerId, status: game.status });
        return {
            kind: 'rejected',
            message: 'Your character sheet is not ready yet. Refresh the page or rejoin the adventure.',
            text
        };
    }

    const kind = (data.kind as ChatMessage['kind']) ?? 'speech';
    const sheet = game.dnd.sheets[String(slot)];
    if (sheet && kind !== 'ooc') {
        const blocked = pcLeveledCastBlockedReason(sheet, text);
        if (blocked) {
            dndLog(gameId, 'chat_rejected_no_spell_slots', {
                playerId,
                threadId,
                chars: text.length
            });
            return { kind: 'rejected', message: blocked, text };
        }
    }
    const movementIntent = parseClientMovementIntent(data.movementIntent);
    const msg: ChatMessage = {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: slot,
        kind,
        text,
        threadId,
        ...(movementIntent ? { movementIntent } : {})
    };
    dndLog(gameId, 'chat_received', {
        playerId,
        threadId,
        kind,
        chars: text.length,
        hasMovementIntent: Boolean(movementIntent),
        llmInFlight: turnDebounce.isLlmInFlight(gameId, threadId),
        queued: turnDebounce.queuedCount(gameId, threadId) + 1
    });
    turnDebounce.enqueue({ msg, gameId, threadId });
    return { kind: 'queued', game, gameId, threadId, msg };
}
