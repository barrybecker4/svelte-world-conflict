import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createCodeCrackerGame, joinCodeCrackerGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createCodeCrackerGame(page, hostName, {
                withAiGuesser: false,
                seats: [{ kind: 'human', name: hostName }, { kind: 'open' }, { kind: 'open' }]
            });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createCodeCrackerGame(page, hostName, {
                withAiGuesser: false,
                seats: [{ kind: 'human', name: hostName }, { kind: 'open' }]
            });
        },
        joinGame: joinCodeCrackerGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Choose seat',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'ais'
    }
);
