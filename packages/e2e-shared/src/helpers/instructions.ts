import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../constants/test-players.js';

/**
 * Dismiss the shared GameInstructionsModal (close button, Got it!, or Escape).
 */
export async function skipInstructions(page: Page): Promise<void> {
    const nameInput = page.getByTestId('player-name-input');
    const homeScreen = page.getByTestId('home-screen');

    const alreadyPast =
        (await nameInput.isVisible({ timeout: 1000 }).catch(() => false)) ||
        (await homeScreen.isVisible({ timeout: 1000 }).catch(() => false));

    if (alreadyPast) {
        return;
    }

    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);

    const instructionsModal = page.getByTestId('instructions-modal');
    const modalVisible = await instructionsModal.isVisible({ timeout: TIMEOUTS.ELEMENT_LOAD }).catch(() => false);

    if (!modalVisible) {
        return;
    }

    const closeButton = page.getByTestId('instructions-close-btn');
    if (await closeButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await closeButton.click({ force: true }).catch(() => closeButton.click());
        await page.waitForTimeout(1000);
        if (await isPastInstructions(page)) {
            return;
        }
    }

    const gotItButton = page.getByRole('button', { name: /Got it!/i });
    if (await gotItButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await gotItButton.click({ force: true }).catch(() => gotItButton.click());
        await page.waitForTimeout(1000);
        if (await isPastInstructions(page)) {
            return;
        }
    }

    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const startTime = Date.now();
    while (Date.now() - startTime < 10000) {
        if (await isPastInstructions(page)) {
            return;
        }
        await page.waitForTimeout(300);
    }

    if (!(await isPastInstructions(page))) {
        throw new Error('Failed to dismiss instructions modal');
    }
}

async function isPastInstructions(page: Page): Promise<boolean> {
    return (
        (await page
            .getByTestId('player-name-input')
            .isVisible({ timeout: 300 })
            .catch(() => false)) ||
        (await page
            .getByTestId('home-screen')
            .isVisible({ timeout: 300 })
            .catch(() => false))
    );
}
