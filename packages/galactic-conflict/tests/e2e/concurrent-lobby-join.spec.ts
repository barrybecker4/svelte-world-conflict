import { test, expect } from './fixtures/base-test';
import {
    assertGameHasPlayerNames,
    CONCURRENT_JOIN_PLAYERS,
    expectWaitingRoomOrGameInterface,
    namesFromGameRecord,
    runConcurrentJoins,
    withBrowserPages
} from 'e2e-shared/helpers/concurrentJoin';
import { createGameWithSeed, joinExistingGame, navigateToGame } from './helpers/game-setup';
import { GAME_SETTINGS } from './fixtures/test-data';

const JOINERS = [CONCURRENT_JOIN_PLAYERS.P2, CONCURRENT_JOIN_PLAYERS.P3, CONCURRENT_JOIN_PLAYERS.P4];

function openMultiplayerSlots(hostName: string) {
    return [
        { type: 'Set' as const, name: hostName, slotIndex: 0 },
        { type: 'Open' as const, slotIndex: 1 },
        { type: 'Open' as const, slotIndex: 2 },
        { type: 'Open' as const, slotIndex: 3 },
        { type: 'Open' as const, slotIndex: 4 }
    ];
}

test.describe('Concurrent lobby join @concurrent-join', () => {
    test.setTimeout(120000);

    test('three players joining at once get unique seats', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const hostPage = await hostContext.newPage();

        try {
            const { gameId } = await createGameWithSeed(hostPage, CONCURRENT_JOIN_PLAYERS.HOST, {
                playerSlots: openMultiplayerSlots(CONCURRENT_JOIN_PLAYERS.HOST),
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await withBrowserPages(browser, JOINERS.length, async joinerPages => {
                await runConcurrentJoins(joinerPages, gameId, JOINERS, joinExistingGame);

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
