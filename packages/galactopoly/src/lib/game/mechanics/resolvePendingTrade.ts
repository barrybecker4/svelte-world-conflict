import type { TradeOffer } from '#lib/game/entities/gameTypes.js';

function slotEquals(a: number | undefined, b: number | undefined): boolean {
    if (a === undefined || b === undefined) return false;
    return Number(a) === Number(b);
}

export type ResolvePendingTradeResult =
    | { kind: 'found'; trade: TradeOffer }
    /** Id missing and player has no pending trades — safe idempotent no-op. */
    | { kind: 'gone' }
    /**
     * Id missing but the player still has pending trade(s). Callers should not
     * report success; the client likely has a desynced local id (issue #558).
     */
    | { kind: 'missing' };

/**
 * Resolve which pending trade a player is acting on.
 * Prefer an exact id match; if the client has a desynced local id (issue #558),
 * fall back to the sole pending trade that involves this player.
 */
export function resolvePendingTradeForPlayer(
    pendingTrades: TradeOffer[] | undefined,
    tradeId: string | undefined,
    playerSlot: number
): ResolvePendingTradeResult {
    const trades = pendingTrades ?? [];
    if (tradeId) {
        const byId = trades.find(t => t.id === tradeId);
        if (byId) return { kind: 'found', trade: byId };
    }

    const involvingPlayer = trades.filter(
        t =>
            t.status === 'pending' &&
            (slotEquals(t.initiatorSlot, playerSlot) || slotEquals(t.recipientSlot, playerSlot))
    );
    if (involvingPlayer.length === 1) {
        return { kind: 'found', trade: involvingPlayer[0]! };
    }
    if (involvingPlayer.length === 0) {
        return { kind: 'gone' };
    }
    return { kind: 'missing' };
}
