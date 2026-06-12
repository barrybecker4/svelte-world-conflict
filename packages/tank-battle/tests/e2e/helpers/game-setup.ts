import type { Page } from '@playwright/test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';

export async function createTankBattleGame(page: Page, playerName: string): Promise<{ gameId: string }> {
    await page.goto('/');
    await skipInstructions(page);

    const nameInput = page.getByTestId('player-name-input');
    if (await nameInput.isVisible({ timeout: 3000 }).catch(() => false)) {
        await nameInput.fill(playerName);
        await page.getByTestId('player-name-submit').click();
        await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: 10000 });
    }

    await page.getByRole('button', { name: 'Configure new game' }).click();
    await page.getByRole('button', { name: 'Launch Battle' }).click();

    await page.waitForURL(/\/game\/.+/);
    const gameId = page.url().split('/game/')[1] ?? '';
    return { gameId };
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
}
