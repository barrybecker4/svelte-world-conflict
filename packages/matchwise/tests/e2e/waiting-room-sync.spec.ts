import { test, expect } from './fixtures/base-test';
import { WAITING_ROOM_TIMEOUTS } from 'e2e-shared/constants/test-players';
import {
    enterLobbyWithName,
    gameCardLocator,
    joinGameViaLobby,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from 'e2e-shared/helpers/lobbyNavigation';
import { createMatchwiseGame, joinMatchwiseGame, navigateToGame, startMatchwiseGame } from './helpers/game-setup';

const HOST = 'WRSyncHost';
const JOINER = 'WRSyncJoiner';

test.describe('Waiting room sync @waiting-room', () => {
    test.setTimeout(120000);

    test('joiner waiting room shows host within 2s', async ({ browser }) => {
        const hostCtx = await browser.newContext();
        const joinerCtx = await browser.newContext();
        const hostPage = await hostCtx.newPage();
        const joinerPage = await joinerCtx.newPage();

        try {
            const { gameId } = await createMatchwiseGame(hostPage, HOST, { maxPlayers: 3 });
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinMatchwiseGame(joinerPage, gameId, JOINER);
            await expect(joinerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await expect(joinerPage.getByText(HOST, { exact: true })).toBeVisible({
                timeout: WAITING_ROOM_TIMEOUTS.WEBSOCKET_UPDATE
            });
        } finally {
            await hostCtx.close();
            await joinerCtx.close();
        }
    });

    test('host and joiner reach game interface when lobby fills (auto-start)', async ({ browser }) => {
        const hostCtx = await browser.newContext();
        const joinerCtx = await browser.newContext();
        const hostPage = await hostCtx.newPage();
        const joinerPage = await joinerCtx.newPage();

        try {
            const { gameId } = await createMatchwiseGame(hostPage, HOST, { maxPlayers: 2 });
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinMatchwiseGame(joinerPage, gameId, JOINER);

            await expect(hostPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(joinerPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await hostCtx.close();
            await joinerCtx.close();
        }
    });

    test('host and joiner reach game interface after host starts early', async ({ browser }) => {
        const hostCtx = await browser.newContext();
        const joinerCtx = await browser.newContext();
        const hostPage = await hostCtx.newPage();
        const joinerPage = await joinerCtx.newPage();

        try {
            const { gameId } = await createMatchwiseGame(hostPage, HOST, { maxPlayers: 2 });
            await navigateToGame(hostPage, gameId);
            await joinMatchwiseGame(joinerPage, gameId, JOINER);
            await startMatchwiseGame(hostPage, gameId);

            await expect(hostPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(joinerPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await hostCtx.close();
            await joinerCtx.close();
        }
    });

    test('host waiting room shows joiner when joiner uses lobby', async ({ browser }) => {
        const hostCtx = await browser.newContext();
        const joinerCtx = await browser.newContext();
        const hostPage = await hostCtx.newPage();
        const joinerPage = await joinerCtx.newPage();

        try {
            const { gameId } = await createMatchwiseGame(hostPage, HOST, { maxPlayers: 3 });
            await navigateToGame(hostPage, gameId);
            await enterLobbyWithName(joinerPage, JOINER);
            await waitForGameInLobby(joinerPage, gameId);
            await waitForLobbySubscriptionReady(joinerPage);
            await joinGameViaLobby(joinerPage, gameId, JOINER);

            await expect(hostPage.getByText(JOINER, { exact: true })).toBeVisible({
                timeout: WAITING_ROOM_TIMEOUTS.WEBSOCKET_UPDATE
            });
            await expect(gameCardLocator(joinerPage, gameId)).toBeVisible();
        } finally {
            await hostCtx.close();
            await joinerCtx.close();
        }
    });
});
