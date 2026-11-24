import type { Page } from '@playwright/test';
import { expect } from '../fixtures/base-test';

export const DEFAULT_SECRET = [0, 1, 2, 3] as const;

/** Fill ColorSlotPicker slots (testidPrefix `secret` or `compose`). */
export async function fillColorSlots(
    page: Page,
    colors: readonly number[],
    testidPrefix: 'secret' | 'compose'
): Promise<void> {
    for (let i = 0; i < colors.length; i++) {
        await page.getByTestId(`${testidPrefix}-slot-${i}`).click();
        await page.getByTestId(`palette-${colors[i]}`).click();
    }
}

export async function lockSecretViaUi(
    page: Page,
    colors: readonly number[] = DEFAULT_SECRET
): Promise<void> {
    await fillColorSlots(page, colors, 'secret');
    await page.getByTestId('lock-secret').click();
    await expect(page.getByTestId('secret-locked')).toBeVisible({ timeout: 15000 });
}

export async function submitGuessViaUi(
    page: Page,
    colors: readonly number[] = DEFAULT_SECRET
): Promise<void> {
    await expect(page.getByTestId('guess-composer')).toBeVisible({ timeout: 15000 });
    await fillColorSlots(page, colors, 'compose');
    await page.getByTestId('submit-guess').click();
    await expect(page.getByTestId('score-countdown')).toBeVisible({ timeout: 15000 });
}

export async function scorePendingViaUi(page: Page): Promise<void> {
    const scoreBtn = page.getByTestId('auto-score');
    await expect(scoreBtn).toBeVisible({ timeout: 15000 });
    await scoreBtn.click();
}

export async function resignViaUi(page: Page): Promise<void> {
    await page.getByTestId('resign-btn').click();
    await page.getByRole('button', { name: 'Resign', exact: true }).click();
}
