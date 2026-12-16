import { test, expect } from './fixtures/base-test';

const CORRECT_CHOICE_ID: Record<number, string> = {
    0: 'b',
    1: 'c',
    2: 'a'
};

async function completeLevelThroughQuiz(
    page: import('@playwright/test').Page,
    levelId: number,
    runTask: () => Promise<void>
) {
    await page.goto(`/campaign/${levelId}`);
    const shell = page.getByTestId(`level-shell-${levelId}`);
    await expect(shell).toHaveAttribute('data-hydrated', 'true', { timeout: 30000 });
    await page.getByTestId('level-intro-continue').click();
    await expect(page.getByTestId('level-task-hint')).toBeVisible({ timeout: 15000 });
    await runTask();
    await page.getByTestId('level-to-attacker').click();
    await page.getByTestId('level-skip-attacker').click();
    await page.getByTestId('level-to-quiz').click();
    await page.getByTestId(`quiz-choice-${CORRECT_CHOICE_ID[levelId]}`).click();
    await expect(page.getByTestId('quiz-status')).toContainText('Correct');
    await page.getByTestId('quiz-continue').click();
    await expect(page.getByTestId('level-complete')).toBeVisible();
}

test.describe('Campaign smoke', () => {
    // Levels 0–2 plus tutorial/nav; hydration waits make the full path longer than 2m in CI.
    test.setTimeout(180000);

    test('levels 0–2 are completable and unlock sequentially', async ({ page }) => {
        await page.goto('/campaign');
        await expect(page.getByTestId('campaign-hub')).toBeVisible({ timeout: 30000 });
        const chrome = page.getByTestId('campaign-mode-chrome');
        await expect(chrome).toHaveAttribute('data-hydrated', 'true', { timeout: 30000 });
        await page.getByTestId('how-to-play-btn').click();
        await expect(page.getByTestId('instructions-modal')).toBeVisible();
        await expect(page.getByText('What the campaign is')).toBeVisible();
        await page.getByTestId('instructions-close-btn').click();
        await expect(page.getByTestId('progress-level-0')).toBeVisible();

        await completeLevelThroughQuiz(page, 0, async () => {
            await page.getByTestId('schnorr-sign').click();
            await page.getByTestId('schnorr-shor').click();
            await expect(page.getByTestId('level-to-attacker')).toBeEnabled();
        });

        await page.goto('/campaign');
        await expect(page.getByTestId('progress-level-1')).toBeVisible();

        await completeLevelThroughQuiz(page, 1, async () => {
            await page.getByTestId('hash-ladder-sign').click();
            await expect(page.getByTestId('level-to-attacker')).toBeEnabled();
        });

        await completeLevelThroughQuiz(page, 2, async () => {
            await page.getByTestId('merkle-leaf-2').click();
            await expect(page.getByTestId('level-to-attacker')).toBeEnabled();
        });

        await page.goto('/campaign');
        await expect(page.getByTestId('progress-map-status')).toContainText('Level');
    });

    test('locked level redirects to hub', async ({ page }) => {
        await page.goto('/campaign/5');
        await expect(page.getByTestId('campaign-hub')).toBeVisible({ timeout: 30000 });
    });
});
