import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { dragOnLocator } from 'e2e-shared/helpers/arenaCanvas';
import {
    createWebHockeyRoomViaApi,
    joinWebHockeyGame,
    readHudScores,
    startWebHockeyFromWaitingRoom,
    navigateToGame
} from './helpers/game-setup';

/**
 * Two human browsers + AI in one room must show the same HUD scores/phase
 * while playing (regression for cross-browser score desync).
 */
test.describe('Room viewer parity @multi', () => {
    test.describe.configure({ mode: 'serial' });
    test.setTimeout(120000);

    test('two humans + AI keep matching HUD scores while playing', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const hostPage = await context1.newPage();
        const guestPage = await context2.newPage();

        try {
            await hostPage.goto('/');
            await skipInstructions(hostPage);

            const { gameId } = await createWebHockeyRoomViaApi(hostPage, 'HostHuman', {
                // One Open left after guest joins so lobby stays PENDING until host starts
                // (remaining Open → easy AI ⇒ 2 humans + 1 AI room match).
                openHumanSlots: 2,
                aiSlots: 0,
                scoreTo: 3,
                tableSize: 3
            });

            // Join via API while host stays on home (avoid sticky WaitingRoom mount).
            await joinWebHockeyGame(guestPage, gameId, 'GuestHuman');
            await expect(guestPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await startWebHockeyFromWaitingRoom(hostPage);

            const activeRes = await hostPage.request.get(`/api/game/${gameId}`, { timeout: 10000 });
            const activeBody = await activeRes.text();
            if (!activeRes.ok()) {
                throw new Error(`Active GET failed: ${activeRes.status()} ${activeBody}`);
            }

            // Browser fetch through Vite can hang; fulfill from a captured ACTIVE payload.
            for (const page of [hostPage, guestPage]) {
                await page.route(`**/api/game/${gameId}`, async route => {
                    if (route.request().method() !== 'GET') {
                        await route.continue();
                        return;
                    }
                    await route.fulfill({
                        status: 200,
                        contentType: 'application/json',
                        body: activeBody
                    });
                });
            }

            await hostPage.goto(`/game/${gameId}`);
            await expect(hostPage.getByTestId('web-hockey-game')).toBeVisible({ timeout: 15000 });
            await guestPage.goto(`/game/${gameId}`);
            await expect(guestPage.getByTestId('web-hockey-game')).toBeVisible({ timeout: 15000 });

            const hostCanvas = hostPage.getByTestId('arena-canvas');
            const guestCanvas = guestPage.getByTestId('arena-canvas');
            await expect(hostCanvas).toBeVisible();
            await expect(guestCanvas).toBeVisible();

            await hostPage.waitForTimeout(4500);

            await expect
                .poll(
                    async () => {
                        const a = await readHudScores(hostPage);
                        const b = await readHudScores(guestPage);
                        return a.phase === b.phase && JSON.stringify(a.scores) === JSON.stringify(b.scores);
                    },
                    { timeout: 5000, intervals: [200, 300, 400] }
                )
                .toBe(true);

            const deadline = Date.now() + 12000;
            while (Date.now() < deadline) {
                await Promise.all([
                    dragOnLocator(hostPage, hostCanvas, 1),
                    dragOnLocator(guestPage, guestCanvas, 1)
                ]);

                await expect
                    .poll(
                        async () => {
                            const a = await readHudScores(hostPage);
                            const b = await readHudScores(guestPage);
                            return (
                                a.phase === b.phase &&
                                JSON.stringify(a.scores) === JSON.stringify(b.scores)
                            );
                        },
                        { timeout: 1500, intervals: [150, 250, 400] }
                    )
                    .toBe(true);

                if (await hostPage.getByTestId('result-overlay').isVisible().catch(() => false)) {
                    break;
                }
            }

            const finalHost = await readHudScores(hostPage);
            const finalGuest = await readHudScores(guestPage);
            expect(finalHost.phase).toBe(finalGuest.phase);
            expect(finalHost.scores).toEqual(finalGuest.scores);
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
