import { test, expect } from './fixtures/base-test';
import {
    assertGameHasPlayerNames,
    CONCURRENT_JOIN_PLAYERS,
    expectWaitingRoomOrGameInterface,
    namesFromGameRecord,
    runConcurrentJoins,
    withBrowserPages
} from 'e2e-shared/helpers/concurrentJoin';
import { createBoggleGame, joinBoggleGame, navigateToGame } from './helpers/game-setup';
import { GAME_SETTINGS } from './fixtures/test-data';

const JOINERS = [
    CONCURRENT_JOIN_PLAYERS.P2,
    CONCURRENT_JOIN_PLAYERS.P3,
    CONCURRENT_JOIN_PLAYERS.P4,
    CONCURRENT_JOIN_PLAYERS.P5
];

test.describe('Concurrent lobby join @concurrent-join', () => {
    test.setTimeout(120000);

    test('four players joining at once get unique seats', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const hostPage = await hostContext.newPage();

        try {
            const { gameId } = await createBoggleGame(hostPage, CONCURRENT_JOIN_PLAYERS.HOST, GAME_SETTINGS.QUINT);
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await withBrowserPages(browser, JOINERS.length, async (joinerPages) => {
                await runConcurrentJoins(joinerPages, gameId, JOINERS, joinBoggleGame);

                for (const page of joinerPages) {
                    await expectWaitingRoomOrGameInterface(page);
                }
            });

            await assertGameHasPlayerNames(
                hostPage,
                gameId,
                [CONCURRENT_JOIN_PLAYERS.HOST, ...JOINERS],
                namesFromGameRecord
            );
        } finally {
            await hostContext.close();
        }
    });
});
