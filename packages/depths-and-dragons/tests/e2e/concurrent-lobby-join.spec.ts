import { test, expect } from './fixtures/base-test';
import {
    assertGameHasPlayerNames,
    CONCURRENT_JOIN_PLAYERS,
    expectWaitingRoomOrGameInterface,
    namesFromGameRecord,
    runConcurrentJoins,
    withBrowserPages
} from 'e2e-shared/helpers/concurrentJoin';
import { createDepthsGame, joinDepthsGame, navigateToGame } from './helpers/game-setup';

const JOINERS = [CONCURRENT_JOIN_PLAYERS.P2, CONCURRENT_JOIN_PLAYERS.P3, CONCURRENT_JOIN_PLAYERS.P4];

test.describe('Concurrent lobby join @concurrent-join', () => {
    test.setTimeout(180000);

    test('three players joining at once get unique seats', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const hostPage = await hostContext.newPage();

        try {
            const { gameId } = await createDepthsGame(hostPage, CONCURRENT_JOIN_PLAYERS.HOST, { maxPlayers: 4 });
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 60000 });

            await withBrowserPages(browser, JOINERS.length, async (joinerPages) => {
                await runConcurrentJoins(joinerPages, gameId, JOINERS, joinDepthsGame);

                for (const page of joinerPages) {
                    await expectWaitingRoomOrGameInterface(page, 120000);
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
