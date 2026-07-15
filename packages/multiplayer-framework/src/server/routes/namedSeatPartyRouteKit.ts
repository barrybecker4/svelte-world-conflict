import {
    createNamedSeatJoinHandler,
    type CreateNamedSeatJoinHandlerOptions,
    type NamedSeatJoinStorage,
    type PendingNamedSeatGame
} from './namedSeatJoin';
import type { PendingGameLike } from '../../shared';
import {
    createPendingDisconnectPlayerEventHandler,
    type CreatePendingDisconnectPlayerEventHandlerOptions,
    type PendingDisconnectStorageLike
} from './pendingDisconnectPlayerEvent';
import { createNamedSeatEmptySeatFromColors } from './namedSeatColorSeat';

export type NamedSeatPartyGame = PendingNamedSeatGame & PendingGameLike;

export type NamedSeatPartyStorage<TGame extends NamedSeatPartyGame> = NamedSeatJoinStorage<TGame> &
    PendingDisconnectStorageLike<TGame>;

export type CreateNamedSeatPartyRouteKitOptions<
    TPlatform,
    TGame extends NamedSeatPartyGame,
    TPlayer
> = {
    createStorage: (platform: TPlatform) => NamedSeatPartyStorage<TGame>;
    applyJoin: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['applyJoin'];
    redactForResponse: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['redactForResponse'];
    notifyRosterChange: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['notifyRosterChange'];
    /** Colors used to rebuild empty seats on pending disconnect. Required when playerEvent is enabled. */
    playerColors?: readonly string[];
    /** Default true. Set false for Games without a player-event route (e.g. matchwise, tic-tac-toe). */
    includePlayerEvent?: boolean;
    handlePlayerEventError?: CreatePendingDisconnectPlayerEventHandlerOptions<TPlatform, TGame>['handleError'];
    maxAttempts?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['maxAttempts'];
    verifyMode?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['verifyMode'];
    allowRejoinOnActive?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['allowRejoinOnActive'];
    onSuccess?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['onSuccess'];
};

export type NamedSeatPartyRouteKit = {
    join: ReturnType<typeof createNamedSeatJoinHandler>;
    playerEvent?: ReturnType<typeof createPendingDisconnectPlayerEventHandler>;
};

/**
 * Bundles named-seat join + optional pending-disconnect player-event handlers for party Games.
 * Games supply storage, applyJoin, redact, notify, and colors; HTTP retry/version/ADR-0011/0012 stay here.
 */
export function createNamedSeatPartyRouteKit<
    TPlatform,
    TGame extends NamedSeatPartyGame,
    TPlayer
>(options: CreateNamedSeatPartyRouteKitOptions<TPlatform, TGame, TPlayer>): NamedSeatPartyRouteKit {
    const includePlayerEvent = options.includePlayerEvent !== false;

    const join = createNamedSeatJoinHandler<TPlatform, TGame, TPlayer>({
        createStorage: options.createStorage,
        applyJoin: options.applyJoin,
        redactForResponse: options.redactForResponse,
        notifyRosterChange: options.notifyRosterChange,
        maxAttempts: options.maxAttempts,
        verifyMode: options.verifyMode,
        allowRejoinOnActive: options.allowRejoinOnActive,
        onSuccess: options.onSuccess
    });

    if (!includePlayerEvent) {
        return { join };
    }

    if (!options.playerColors?.length) {
        throw new Error('createNamedSeatPartyRouteKit: playerColors required when includePlayerEvent is true');
    }

    const playerEvent = createPendingDisconnectPlayerEventHandler<TPlatform, TGame>({
        createStorage: options.createStorage,
        emptySeatForSlot: createNamedSeatEmptySeatFromColors(options.playerColors),
        notifyLobbyRosterChange: options.notifyRosterChange,
        handleError: options.handlePlayerEventError
    });

    return { join, playerEvent };
}
