import type { GameRecord } from '#lib/game/types.js';
import { secsUntilTurnEnd } from '#lib/game/timer.js';

export type TurnExpiryFlags = {
    /** Session key (`slot:turnEndsAt`) for which we already scheduled a reload. */
    expiredSessionKey: string | null;
};

export type TurnExpiryResult = TurnExpiryFlags & {
    shouldReload: boolean;
};

export function turnExpirySessionKey(game: GameRecord): string | null {
    if (game.babble.playMode !== 'turn' || game.babble.turnEndsAt == null) return null;
    return `${game.babble.currentPlayerSlot}:${game.babble.turnEndsAt}`;
}

export function stepTurnExpiry(
    game: GameRecord | null,
    flags: TurnExpiryFlags,
    now = Date.now()
): TurnExpiryResult {
    if (!game || game.status !== 'ACTIVE' || game.babble.playMode !== 'turn') {
        return { expiredSessionKey: null, shouldReload: false };
    }

    const sessionKey = turnExpirySessionKey(game);
    if (sessionKey == null) {
        return { expiredSessionKey: null, shouldReload: false };
    }

    if (secsUntilTurnEnd(game.babble.turnEndsAt, now) > 0) {
        return { expiredSessionKey: null, shouldReload: false };
    }

    if (flags.expiredSessionKey === sessionKey) {
        return { expiredSessionKey: sessionKey, shouldReload: false };
    }

    return { expiredSessionKey: sessionKey, shouldReload: true };
}
