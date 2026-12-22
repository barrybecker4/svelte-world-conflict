import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createCallGame, joinCallGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createCallGame(page, hostName, { maxPlayers: 4 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            // Min 3 players; auto-start when all configured seats fill.
            return createCallGame(page, hostName, { maxPlayers: 3 });
        },
        joinGame: joinCallGame,
        navigateToGame,
        /** After host+joiner, fill the third seat via API so the lobby can auto-start. */
        async startFilledLobby(page, gameId) {
            const res = await page.request.post(`/api/game/${gameId}/join`, {
                data: { playerName: 'Dana' }
            });
            if (!res.ok()) {
                throw new Error(`third join failed: ${await res.text()}`);
            }
        }
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Join game',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 2,
        earlyStart: 'current'
    }
);
