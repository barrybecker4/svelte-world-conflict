import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createGameWithSeed, joinExistingGame, navigateToGame } from './helpers/game-setup';
import { GAME_SETTINGS } from './fixtures/test-data';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createGameWithSeed(page, hostName, {
                playerSlots: [
                    { type: 'Set', name: hostName, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createGameWithSeed(page, hostName, {
                playerSlots: [
                    { type: 'Set', name: hostName, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });
        },
        joinGame: joinExistingGame,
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
