import { test, expect } from './fixtures/base-test';
import { expectWaitingRoomPlayerVisible } from 'e2e-shared/helpers/concurrentJoin';
import { createBoggleGame, joinBoggleGame, navigateToGame } from './helpers/game-setup';
import { GAME_SETTINGS } from './fixtures/test-data';

const HOST = 'WaitingRoomHost';
const JOINER = 'WaitingRoomJoiner';

test.describe('Waiting room realtime sync @waiting-room', () => {
    test.setTimeout(60000);

    test('host waiting room shows joiner within 2s', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const joinerContext = await browser.newContext();
        const hostPage = await hostContext.newPage();
        const joinerPage = await joinerContext.newPage();

        try {
            const settings = { maxPlayers: 3, roundDurationMinutes: 2 };
            const { gameId } = await createBoggleGame(hostPage, HOST, settings);
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await expect(hostPage.getByText('1/3 players')).toBeVisible();

            await joinBoggleGame(joinerPage, gameId, JOINER);
            await expect(joinerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await expectWaitingRoomPlayerVisible(hostPage, JOINER, 2000);
            await expect(hostPage.getByText('2/3 players')).toBeVisible({ timeout: 2000 });
        } finally {
            await hostContext.close();
            await joinerContext.close();
        }
    });
});
