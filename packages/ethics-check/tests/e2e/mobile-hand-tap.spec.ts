import { devices } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { createEthicsCheckGame, joinEthicsCheckGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

const PHONE_PROFILES = [
    { name: 'Pixel 7', device: devices['Pixel 7'] },
    { name: 'iPhone 13', device: devices['iPhone 13'] }
] as const;

for (const profile of PHONE_PROFILES) {
    test.describe(`Ethics Check mobile hand tap (${profile.name})`, () => {
        test.setTimeout(120_000);

        test('asker can tap-select a Dilemma; closed drawer does not steal hits', async ({ browser }) => {
            const askerCtx = await browser.newContext({
                ...profile.device,
                hasTouch: true,
                isMobile: true
            });
            const answererCtx = await browser.newContext({
                ...profile.device,
                hasTouch: true,
                isMobile: true
            });
            const page1 = await askerCtx.newPage();
            const page2 = await answererCtx.newPage();

            try {
                const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 2 });
                await navigateToGame(page1, gameId);
                await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);

                await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
                await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
                await expect(page1.getByTestId('ask-headline')).toContainText(
                    `Pick one ${TEST_PLAYERS.PLAYER2} would say`,
                    { timeout: 15_000 }
                );

                const drawer = page1.getByTestId('collapsible-side-panel');
                await expect(drawer).toHaveAttribute('data-drawer-inert', 'true');

                const hit = await page1.evaluate(() => {
                    const card = document.querySelector('[data-testid="hand-card"]');
                    if (!card) return { error: 'no-card' as const };
                    const rect = card.getBoundingClientRect();
                    const el = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
                    return {
                        hitsCard: !!el?.closest?.('[data-testid="hand-card"]'),
                        hitsPanel: !!el?.closest?.('.collapsible-panel'),
                        panelPointerEvents: getComputedStyle(document.querySelector('.collapsible-panel') as Element)
                            .pointerEvents
                    };
                });
                expect(hit.hitsCard).toBe(true);
                expect(hit.hitsPanel).toBe(false);
                expect(hit.panelPointerEvents).toBe('none');

                const card = page1.getByTestId('hand-card').last();
                await expect(card).toBeEnabled();
                await card.tap();
                await expect(card).toHaveClass(/selected/);

                const ask = page1.getByRole('button', { name: `Ask ${TEST_PLAYERS.PLAYER2}` });
                await expect(ask).toBeEnabled();
                await expect(ask).toBeInViewport({ ratio: 1 });
                await ask.tap();

                await expect(page2.getByRole('button', { name: 'Yes', exact: true })).toBeVisible({
                    timeout: 10_000
                });
                await page2.getByRole('button', { name: 'Yes', exact: true }).tap();
                await expect(page1.getByTestId('turn-headline')).toBeInViewport({ ratio: 1 });

                const toggle = page1.getByTestId('side-panel-toggle');
                await expect(toggle).toBeVisible();
                await toggle.tap();
                await expect(drawer).toHaveAttribute('data-drawer-inert', 'false');
                await expect(page1.locator('.collapsible-panel.open')).toHaveCount(1);
                await toggle.tap();
                await expect(drawer).toHaveAttribute('data-drawer-inert', 'true');
            } finally {
                await askerCtx.close();
                await answererCtx.close();
            }
        });
    });
}
