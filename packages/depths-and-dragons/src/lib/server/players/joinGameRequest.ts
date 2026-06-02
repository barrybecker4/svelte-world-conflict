import { validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import { tryStartFromLobby } from '@dnd/game-core/lifecycle/startFromLobby';
import { assignSlotClaim } from '@dnd/game-core/player/slotClaims';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';
import type { GameRecord, PlayerSetup } from '@dnd/game-core/types';

export type JoinGameRequest = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
    claimId?: string;
};

export type JoinGameValidationResult =
    | { ok: true; slot: number; claimId: string; playerSetup: PlayerSetup }
    | { ok: false; status: number; error: string };

export function validateJoinGameRequest(
    game: GameRecord,
    body: JoinGameRequest
): JoinGameValidationResult {
    const playerName = body.playerName.trim();
    if (!playerName) {
        return { ok: false, status: 400, error: 'Player name is required' };
    }
    if (game.status !== 'PENDING') {
        return { ok: false, status: 400, error: 'Game already started' };
    }

    const playerSetup = body.playerSetup;
    const dup = validatePlayerNameNotDuplicate(
        playerSetup.characterName,
        game.players as Parameters<typeof validatePlayerNameNotDuplicate>[1]
    );
    if (!dup.valid) {
        return { ok: false, status: 400, error: dup.error ?? 'Invalid name' };
    }

    let slot = body.slotIndex;
    if (slot === undefined || slot === null) {
        slot = game.players.findIndex((p) => !p.name.trim());
    }
    if (slot < 0 || slot >= game.players.length) {
        return { ok: false, status: 400, error: 'Game is full' };
    }
    if (game.players[slot]!.name.trim()) {
        return { ok: false, status: 400, error: 'That seat is already taken' };
    }

    const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
    return { ok: true, slot, claimId, playerSetup };
}

export type JoinGameApplyResult = {
    started: boolean;
    slot: number;
    claimId: string;
};

export function applyJoinGameRequest(
    game: GameRecord,
    slot: number,
    claimId: string,
    playerSetup: PlayerSetup,
    now = Date.now()
): JoinGameApplyResult {
    game.players[slot] = { ...game.players[slot]!, name: playerSetup.characterName };
    setPlayerSetup(game, slot, playerSetup);
    assignSlotClaim(game, slot, claimId);
    const started = tryStartFromLobby(game, now);
    return { started, slot, claimId };
}
