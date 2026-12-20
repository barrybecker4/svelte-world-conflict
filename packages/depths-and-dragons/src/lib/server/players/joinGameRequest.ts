import { validatePlayerNameNotDuplicate, type PlayerLike } from 'multiplayer-framework/shared';
import { tryStartFromLobby } from '@dnd/game-core/lifecycle/startFromLobby';
import { assignSlotClaim, findSlotForClaim } from '@dnd/game-core/player/slotClaims';
import { hasCharacterSetups } from '../game/pendingRoster';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';
import type { GameRecord, PlayerSetup } from '@dnd/game-core/types';

export type JoinGameRequest = {
    playerSetup: PlayerSetup;
    slotIndex?: number;
    claimId?: string;
};

export type JoinGameValidationResult =
    | { ok: true; slot: number; claimId: string; playerSetup: PlayerSetup }
    | { ok: false; status: number; error: string };

function lobbyNotReady(game: GameRecord): JoinGameValidationResult | null {
    if (game.status !== 'PENDING') {
        return { ok: false, status: 400, error: 'Game already started' };
    }
    return null;
}

function duplicateCharacterName(game: GameRecord, playerSetup: PlayerSetup): JoinGameValidationResult | null {
    const dup = validatePlayerNameNotDuplicate(playerSetup.characterName, game.players as unknown as PlayerLike[]);
    if (!dup.valid) {
        return { ok: false, status: 400, error: dup.error ?? 'Invalid name' };
    }
    return null;
}

function resolveJoinSlot(game: GameRecord, slotIndex?: number): JoinGameValidationResult | number {
    const slot = slotIndex === undefined ? game.players.findIndex(p => !p.name.trim() && !p.isAI) : slotIndex;
    if (slotIndex === undefined && slot < 0) {
        return { ok: false, status: 400, error: 'Game is full' };
    }
    if (!Number.isInteger(slot) || game.players[slot]?.slotIndex !== slot) {
        return { ok: false, status: 400, error: 'Invalid seat' };
    }
    if (game.players[slot]!.name.trim() || game.players[slot]!.isAI) {
        return { ok: false, status: 409, error: 'That seat is already taken' };
    }
    return slot;
}

export function validateJoinGameRequest(game: GameRecord, body: JoinGameRequest): JoinGameValidationResult {
    const lobbyError = lobbyNotReady(game);
    if (lobbyError) return lobbyError;

    const dupError = duplicateCharacterName(game, body.playerSetup);
    if (dupError) return dupError;

    const slotResult = resolveJoinSlot(game, body.slotIndex);
    if (typeof slotResult !== 'number') return slotResult;

    const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
    if (findSlotForClaim(game, claimId) !== null) {
        return { ok: false, status: 409, error: 'Already seated in this game' };
    }
    return { ok: true, slot: slotResult, claimId, playerSetup: body.playerSetup };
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
    const started = hasCharacterSetups(game) && tryStartFromLobby(game, now);
    return { started, slot, claimId };
}
