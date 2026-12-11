import { test, expect } from './fixtures/base-test';
import { navigateToGame } from './helpers/game-setup';
import { TIMEOUTS } from './fixtures/test-data';

const GAME_PREFIX = 'qd_game_';

async function setStorage(page: import('@playwright/test').Page, gameId: string, slot: number, name: string) {
    await page.evaluate(
        ({ key, slot, name }) => {
            localStorage.setItem(
                key,
                JSON.stringify({
                    playerId: String(slot),
                    playerSlotIndex: slot,
                    playerName: name
                })
            );
        },
        { key: `${GAME_PREFIX}${gameId}`, slot, name }
    );
}

async function createShortCoop(page: import('@playwright/test').Page, hostName: string) {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName: hostName,
            maxPlayers: 2,
            seed: 7,
            maxEpochs: 2,
            qDayThreshold: 2
        },
        timeout: 10000
    });
    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
    };
    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`create failed: ${JSON.stringify(json)}`);
    }
    await page.goto('/');
    await setStorage(page, json.gameId, json.player.slotIndex, json.player.name);
    return { gameId: json.gameId, slot: json.player.slotIndex, name: json.player.name };
}

async function playOneEpoch(page: import('@playwright/test').Page) {
    const wallet = page.getByTestId('wallet-w0');
    await expect(wallet).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    await wallet.click();
    await page.getByTestId('scheme-ml-dsa').click();
    const migrate = page.getByTestId('migrate-btn');
    if (await migrate.isEnabled()) {
        await migrate.click();
    }
    await page.getByTestId('ready-btn').click();
}

test.describe('Co-op smoke @smoke', () => {
    test.setTimeout(180000);

    test('host + joiner complete a short co-op game', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const host = await context1.newPage();
        const joiner = await context2.newPage();

        try {
            const { gameId } = await createShortCoop(host, 'HostCoop');
            await navigateToGame(host, gameId);

            const joinRes = await joiner.request.post(`/api/game/${gameId}/join`, {
                data: { playerName: 'JoinCoop' },
                timeout: 10000
            });
            const joinJson = (await joinRes.json()) as {
                player?: { slotIndex: number; name: string };
                game?: { status: string };
            };
            expect(joinRes.ok()).toBeTruthy();
            expect(joinJson.player).toBeTruthy();
            await joiner.goto('/');
            await setStorage(joiner, gameId, joinJson.player!.slotIndex, joinJson.player!.name);
            await navigateToGame(joiner, gameId);

            await expect(host.getByTestId('waiting-room')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            await host.getByTestId('start-game-btn').click();

            await expect(host.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            await expect(joiner.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            await expect(host.getByTestId('coop-game-info-panel')).toBeVisible();
            await expect(host.getByTestId('coop-meters')).toBeVisible();
            await expect(host.getByTestId('how-to-play-btn')).toBeVisible();

            // Advance epochs until end recap (maxEpochs=2 → a few ready cycles).
            for (let i = 0; i < 4; i++) {
                const endedHost = await host
                    .getByTestId('end-recap')
                    .isVisible()
                    .catch(() => false);
                if (endedHost) break;
                await playOneEpoch(host);
                await playOneEpoch(joiner);
                await host.waitForTimeout(300);
            }

            await expect(host.getByTestId('end-recap')).toBeVisible({ timeout: 30000 });
            await expect(joiner.getByTestId('end-recap')).toBeVisible({ timeout: 30000 });
            await expect(host.getByTestId('migrated-ratio')).toBeVisible();
            // Graded score appears on wins; short games may win or lose.
            const score = host.getByTestId('run-score');
            if (await score.isVisible().catch(() => false)) {
                await expect(score).toBeVisible();
            }
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('practice offline board starts from seed', async ({ page }) => {
        await page.goto('/practice?seed=42', { waitUntil: 'networkidle' });
        await expect(page.getByTestId('practice-page')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        await expect(page.getByTestId('coop-game-info-panel')).toBeVisible();
        await expect(page.getByTestId('coop-meters')).toBeVisible();
        await expect(page.getByTestId('wallet-list')).toBeVisible();
        await expect(page.getByTestId('ready-btn')).toBeVisible();
        await page.getByTestId('how-to-play-btn').click();
        await expect(page.getByTestId('instructions-modal')).toBeVisible();
        await expect(page.getByText('Your mission')).toBeVisible();
    });
});
