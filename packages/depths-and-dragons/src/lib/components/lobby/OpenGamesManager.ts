import { OpenGamesManager as BaseOpenGamesManager, getLobbySlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '@dnd/game-core/types';
import { getClientErrorMessage, persistSlotClaimAndNavigate } from '#lib/client/game/slotClaimNavigation.js';
import {
    createDndLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay,
    type OpenGameDisplay
} from '#lib/client/lobby/lobbyState.js';

export type { OpenGameDisplay };

const storage = createClientStorage({ prefix: 'dnd_' });

function validateJoinInputs(playerSetup: PlayerSetup | null): string | null {
    if (!storage.loadPlayerName()?.trim()) return 'Enter your name first';
    if (!playerSetup) return 'Character setup is required';
    return null;
}

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, Record<string, unknown>> {
    /** When set, join opens character setup instead of joining immediately */
    onJoinRequested?: (gameId: string) => void;

    constructor() {
        super({
            fetchGames: async () => {
                const { games } = await GameApiClient.listOpenGames();
                return (games as Array<Record<string, unknown>>) ?? [];
            },
            toDisplay: g => toOpenGameDisplay(g),
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createDndLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => getLobbySlotInfo(game as OpenGameDisplay, slotIndex),
            joinGame: (gameId, { setError }) => {
                if (this.onJoinRequested) {
                    this.onJoinRequested(gameId);
                    return;
                }
                return this.completeJoinWith(gameId, null, setError);
            }
        });
    }

    async completeJoin(gameId: string, playerSetup: PlayerSetup | null): Promise<void> {
        await this.completeJoinWith(gameId, playerSetup, message => this.error.set(message));
    }

    private async completeJoinWith(
        gameId: string,
        playerSetup: PlayerSetup | null,
        setError: (message: string | null) => void
    ): Promise<void> {
        const validationError = validateJoinInputs(playerSetup);
        if (validationError) {
            setError(validationError);
            return;
        }
        setError(null);
        try {
            const claimId = crypto.randomUUID();
            const result = await GameApiClient.joinGame(gameId, playerSetup!, undefined, claimId);
            await persistSlotClaimAndNavigate(gameId, result, playerSetup!);
        } catch (e) {
            setError(getClientErrorMessage(e, 'Failed to join'));
        }
    }
}
