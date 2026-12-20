import { createNamedSeatJoinHandler, type CreateNamedSeatJoinHandlerOptions } from './namedSeatJoin';
import {
    createNamedSeatLeaveHandler,
    type NamedSeatLeaveGame,
    type NamedSeatLeaveStorage
} from './namedSeatLeave';
import type { NamedSeatLobbyStorage } from './namedSeatLobbyStorage';

export type NamedSeatPartyGame = NamedSeatLeaveGame;

export type NamedSeatPartyStorage<TGame extends NamedSeatPartyGame> = NamedSeatLobbyStorage<TGame> &
    NamedSeatLeaveStorage<TGame>;

export type CreateNamedSeatPartyRouteKitOptions<
    TPlatform,
    TGame extends NamedSeatPartyGame,
    TPlayer
> = {
    createStorage: (platform: TPlatform) => NamedSeatPartyStorage<TGame>;
    applyJoin: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['applyJoin'];
    redactForResponse: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['redactForResponse'];
    notifyRosterChange: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['notifyRosterChange'];
    notifyClosed: (gameId: string) => Promise<void>;
    /** Default true. Set false for Games without a player-event route (e.g. matchwise, tic-tac-toe). */
    includePlayerEvent?: boolean;
    handlePlayerEventError?: (error: unknown) => Response;
    maxAttempts?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['maxAttempts'];
    verifyMode?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['verifyMode'];
    allowRejoinOnActive?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['allowRejoinOnActive'];
    onSuccess?: CreateNamedSeatJoinHandlerOptions<TPlatform, TGame, TPlayer>['onSuccess'];
};

export type NamedSeatPartyRouteKit = {
    join: ReturnType<typeof createNamedSeatJoinHandler>;
    leave: ReturnType<typeof createNamedSeatLeaveHandler>;
    playerEvent?: ReturnType<typeof createNamedSeatLeaveHandler>;
};

/** Named-seat join, pending leave and optional disconnect (ADR 0011/0012). */
export function createNamedSeatPartyRouteKit<
    TPlatform,
    TGame extends NamedSeatPartyGame,
    TPlayer
>(options: CreateNamedSeatPartyRouteKitOptions<TPlatform, TGame, TPlayer>): NamedSeatPartyRouteKit {
    const join = createNamedSeatJoinHandler<TPlatform, TGame, TPlayer>(options);
    const leave = createNamedSeatLeaveHandler<TPlatform, TGame>(options);
    if (options.includePlayerEvent === false) return { join, leave };
    const playerEvent = createNamedSeatLeaveHandler<TPlatform, TGame>(
        { ...options, handleError: options.handlePlayerEventError },
        'disconnect'
    );
    return { join, leave, playerEvent };
}
