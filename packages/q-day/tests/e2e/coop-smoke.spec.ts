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

async function migrateWallet(page: import('@playwright/test').Page, id: string) {
    await page.getByTestId(`wallet-${id}`).click();
    await page.getByTestId('scheme-ml-dsa').click();
    await page.getByTestId('migrate-btn').click();
    await expect(page.getByTestId(`wallet-${id}`)).toContainText('✓ ML-DSA');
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

            await expect(host.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            await expect(joiner.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            await expect(host.getByTestId('coop-game-info-panel')).toBeVisible();
            await expect(host.getByTestId('coop-meters')).toBeVisible();
            await expect(host.getByTestId('how-to-play-btn')).toBeVisible();

            await host.getByTestId('wallet-w4').click();
            await host.getByTestId('scheme-falcon').click();
            await expect(joiner.getByTestId('wallet-planned-w4')).toContainText('HostCoop', {
                timeout: TIMEOUTS.GAME_LOAD
            });
            await host.getByTestId('clear-plan-btn').click();
            await expect(joiner.getByTestId('wallet-planned-w4')).toHaveCount(0, { timeout: TIMEOUTS.GAME_LOAD });

            // Four of five wallets always cover at least half the starting value.
            for (let epoch = 0; epoch < 2; epoch++) {
                for (const page of [host, joiner]) {
                    await expect(page.getByTestId('meter-epoch')).toContainText(`${epoch}/2`, {
                        timeout: TIMEOUTS.GAME_LOAD
                    });
                }
                await migrateWallet(host, `w${epoch * 2}`);
                await migrateWallet(joiner, `w${epoch * 2 + 1}`);
                await host.getByTestId('ready-btn').click();
                await expect(host.getByTestId('waiting-on-teammates')).toBeVisible();
                await joiner.getByTestId('ready-btn').click();
            }

            await expect(host.getByTestId('end-recap')).toBeVisible({ timeout: 30000 });
            await expect(joiner.getByTestId('end-recap')).toBeVisible({ timeout: 30000 });
            for (const id of ['migrated-ratio', 'run-score', 'recap-wallet-w4']) {
                await expect(host.getByTestId(id)).toBeVisible();
                await expect(joiner.getByTestId(id)).toHaveText(await host.getByTestId(id).innerText(), {
                    useInnerText: true
                });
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
