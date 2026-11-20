import { test, expect } from './fixtures/base-test';
import {
    createWebHockeyPendingMultiplayerGame,
    navigateToGame,
    joinWebHockeyGame,
    startWebHockeyGame
} from './helpers/game-setup';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import type { WaitingRoomGameAdapter } from 'e2e-shared/helpers/waitingRoomSync';
import type { Page } from '@playwright/test';

const webHockeyAdapter: WaitingRoomGameAdapter = {
    createPendingMultiplayerGame: async (page: Page, hostName: string) => {
        return await createWebHockeyPendingMultiplayerGame(page, hostName);
    },
    createTwoHumanAutoStartGame: async (page: Page, hostName: string) => {
        return await createWebHockeyPendingMultiplayerGame(page, hostName);
    },
    joinGame: async (page: Page, gameId: string, playerName: string) => {
        await joinWebHockeyGame(page, gameId, playerName);
    },
    navigateToGame: async (page: Page, gameId: string) => {
        await navigateToGame(page, gameId);
    }
};

defineWaitingRoomSyncTests(webHockeyAdapter, {
    hasLobby: false,
    testTimeoutMs: 90000
});

test.describe('Web Hockey waiting room race conditions @waiting-room', () => {
    test.setTimeout(90000);

    test('player in waiting room detects game start via polling when WebSocket message missed', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const stuckPlayerContext = await browser.newContext();
        const hostPage = await hostContext.newPage();
        const stuckPlayerPage = await stuckPlayerContext.newPage();

        try {
            const { gameId } = await createWebHockeyPendingMultiplayerGame(hostPage, 'Host');
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinWebHockeyGame(stuckPlayerPage, gameId, 'StuckPlayer');
            await expect(stuckPlayerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await hostPage.evaluate(() => {
                const wsClient = (window as any).__webSocketClient;
                if (wsClient) {
                    wsClient.disconnect();
                }
            });

            await stuckPlayerPage.evaluate(() => {
                const wsClient = (window as any).__webSocketClient;
                if (wsClient) {
                    wsClient.disconnect();
                }
            });

            await startWebHockeyGame(hostPage, gameId, 0);

            await expect(hostPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

            await expect(stuckPlayerPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await hostContext.close();
            await stuckPlayerContext.close();
        }
    });

    test('player detects game start even when tab is hidden', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const hiddenTabContext = await browser.newContext();
        const hostPage = await hostContext.newPage();
        const hiddenTabPage = await hiddenTabContext.newPage();

        try {
            const { gameId } = await createWebHockeyPendingMultiplayerGame(hostPage, 'Host');
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinWebHockeyGame(hiddenTabPage, gameId, 'HiddenPlayer');
            await expect(hiddenTabPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await hiddenTabPage.evaluate(() => {
                Object.defineProperty(document, 'hidden', {
                    configurable: true,
                    get: () => true
                });
                document.dispatchEvent(new Event('visibilitychange'));
            });

            await startWebHockeyGame(hostPage, gameId, 0);

            await expect(hostPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

            await hiddenTabPage.evaluate(() => {
                Object.defineProperty(document, 'hidden', {
                    configurable: true,
                    get: () => false
                });
                document.dispatchEvent(new Event('visibilitychange'));
            });

            await expect(hiddenTabPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await hostContext.close();
            await hiddenTabContext.close();
        }
    });
});
