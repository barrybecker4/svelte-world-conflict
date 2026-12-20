import type { Page } from '@playwright/test';
import { expect } from '../fixtures/base-test';

/** Seat 0 pawn 0 starts at (10,3). One-step forward to (9,3) is always legal on an empty board. */
export async function moveFirstPawnForward(page: Page): Promise<void> {
    await expect(page.getByTestId('board')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('pawn-0-0').click();
    await page.getByTestId('cell-9-3').click();
    await expect(page.getByTestId('turn-status')).toContainText(/places a wall/i, { timeout: 15000 });
}

/** Place a legal wall after a pawn move (empty board → any aimable slot works). */
export async function placeFirstWall(page: Page): Promise<void> {
    const wall = page.getByTestId('wall-h-0-0');
    await expect(wall).toBeVisible({ timeout: 15000 });
    await wall.click();
    await expect(wall).toHaveCount(0, { timeout: 15000 });
}

export async function resignViaUi(page: Page): Promise<void> {
    await page.getByTestId('resign-btn').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Resign', exact: true }).click();
    await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 20000 });
}
