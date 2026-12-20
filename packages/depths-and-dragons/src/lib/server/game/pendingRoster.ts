import type { GameRecord } from '@dnd/game-core/types';
import { getSlotClaim, releaseSlotSession } from '@dnd/game-core/player/slotClaims';
import { emptyPlayer } from '@dnd/game-core/lifecycle/initialState';
import { validatePlayerSetup } from '../players/validatePlayerSetup';

/** Only verified, entitled accounts from the server's join context may succeed the host. */
export type LobbyRecord = GameRecord & { eligibleHostIds?: Record<number, string> };

export function lobbySnapshot(game: LobbyRecord): GameRecord {
    if (!game.eligibleHostIds && game.status !== 'PENDING') return game;
    const { eligibleHostIds, slotClaims, ...publicGame } = game;
    return publicGame;
}

export function hasCharacterSetups(game: GameRecord) {
    return game.players.every(p => {
        const setup = game.playerSetups?.[p.slotIndex];
        return setup?.characterName === p.name && validatePlayerSetup(setup).valid;
    });
}

export function releaseLobbySeat(game: LobbyRecord, slot: number): boolean {
    game.players[slot] = emptyPlayer(slot, game.players[slot]!.color);
    releaseSlotSession(game, slot);
    delete game.playerSetups?.[slot];
    delete game.eligibleHostIds?.[slot];
    if (slot !== game.hostSlotIndex) return true;

    const successor = game.players.find(p =>
        !p.isAI && p.name.trim() && getSlotClaim(game, p.slotIndex) &&
        game.eligibleHostIds?.[p.slotIndex] && game.playerSetups?.[p.slotIndex]
    );
    if (!successor) return false;
    game.hostSlotIndex = successor.slotIndex;
    game.hostUserId = game.eligibleHostIds![successor.slotIndex]!;
    game.hostEntitled = true;
    return true;
}
