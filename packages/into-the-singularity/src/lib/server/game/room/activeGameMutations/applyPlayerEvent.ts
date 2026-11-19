import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import { persistMutationSnapshotOnly } from './persistAndBroadcast';
import type { MutationLoopContext, MutationResult } from './types';

export type PlayerEventBody = {
    type: 'reconnect' | 'disconnect';
    playerId: string;
};

export async function applyPlayerEventMutation(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: PlayerEventBody
): Promise<MutationResult> {
    if (body.type === 'reconnect') {
        return applyReconnect(loop, gameStorage, workerUrl, body.playerId);
    }
    return applyDisconnect(loop, gameStorage, workerUrl, body.playerId);
}

async function applyReconnect(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    playerId: string
): Promise<MutationResult> {
    const macro = loop.state.macro;
    if (!macro?.awayPlayerId || macro.awayPlayerId !== playerId) {
        return {
            ok: true,
            status: 200,
            body: { success: true, message: 'Reconnect acknowledged (no away state for this player)' }
        };
    }

    clearAwayState(macro);
    loop.gameRecord.gameState = loop.state;
    await persistMutationSnapshotOnly(loop, gameStorage, workerUrl);

    return { ok: true, status: 200, body: { success: true, message: 'Reconnect processed; away state cleared' } };
}

async function applyDisconnect(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    playerId: string
): Promise<MutationResult> {
    const player = loop.gameRecord.players.find(p => p.playerId === playerId);
    const playerName = player?.name ?? 'A player';

    loop.state.timeControl.setPlayerVote(playerId, 0);
    const macro = loop.state.macro;
    macro.awayPlayerId = playerId;
    macro.awayPlayerName = playerName;
    macro.awaySince = Date.now();
    macro.bootVotes = new Set<string>();

    setCompanyTimeVoteZero(loop.state, playerId);
    loop.gameRecord.gameState = loop.state;
    await persistMutationSnapshotOnly(loop, gameStorage, workerUrl);

    return {
        ok: true,
        status: 200,
        body: {
            success: true,
            message: 'Player marked away; time stopped. Others can vote to boot.',
            awayPlayerId: playerId,
            awayPlayerName: playerName
        }
    };
}

function clearAwayState(macro: {
    awayPlayerId?: string | null;
    awayPlayerName?: string | null;
    awaySince?: number;
    bootVotes?: Set<string>;
}): void {
    macro.awayPlayerId = null;
    macro.awayPlayerName = null;
    macro.awaySince = undefined;
    macro.bootVotes = new Set();
}

function setCompanyTimeVoteZero(
    gameState: { companies: Map<string, { founderId: string; timeVote?: number }> },
    playerId: string
): void {
    for (const company of gameState.companies.values()) {
        if (company.founderId === playerId) {
            company.timeVote = 0;
            break;
        }
    }
}
