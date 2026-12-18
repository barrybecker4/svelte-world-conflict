import { test, expect } from './fixtures/base-test';

test.describe('Bitcoin migration @smoke', () => {
    test('a Hard player can abandon a plan, rescue the urgent wallet and review the final warning', async ({
        page
    }) => {
        await page.goto('/practice?seed=42&difficulty=hard');
        const urgent = page.getByTestId(/^wallet-w\d+$/).filter({ hasText: 'At risk' });
        await expect(urgent).toHaveCount(1);
        await expect(urgent).toContainText(/−\d+ at Q=1/);
        const safe = page
            .getByTestId(/^wallet-w\d+$/)
            .filter({ hasText: 'Exposed at' })
            .first();
        await safe.click();
        await page.getByTestId('scheme-slh-dsa').click();
        await expect(page.getByTestId('migrate-btn')).toBeDisabled();
        await page.getByTestId('clear-plan-btn').click();
        await expect(page.getByTestId('plan-reminder')).toHaveCount(0);
        await urgent.click();
        await page.getByTestId('scheme-falcon').click();
        await page.getByTestId('migrate-btn').click();
        await expect(urgent).toHaveCount(0);
        await expect(page.getByTestId('rescue-target')).toContainText('54 saved · 50 more to win');

        const ready = page.getByTestId('ready-btn');
        for (let turn = 0; turn < 4; turn++) await ready.click();
        await expect(page.getByTestId('rescue-target')).toContainText('Last turn');
        await ready.click();
        await expect(page.getByTestId('end-recap')).toBeVisible();
        await expect(page.getByTestId('run-score-missing')).toBeVisible();
        await expect(page.getByTestId('warning-cinema')).toContainText(/Draft BIP 36[01]/);
        await page.getByTestId('warning-dismiss').click();
        await page
            .getByTestId(/^warning-thumb-/)
            .first()
            .click();
        await expect(page.getByTestId('warning-cinema')).toContainText('Illustrative scenario');
        await page.getByTestId('quiz-choice-c').click();
        await expect(page.getByTestId('quiz-status')).toContainText('Correct');
        await page.getByTestId('rematch-btn').click();
        await expect(urgent).toHaveCount(1);
        await expect(page.getByTestId('warning-cinema')).toHaveCount(0);
    });

    test('the Lab distinguishes a second deposit from disclosing a key at broadcast', async ({ page }) => {
        await page.goto('/lab');
        await expect(page.getByTestId('lab-mode-chrome')).toHaveAttribute('data-hydrated', 'true');
        const next = page.getByTestId('lab-quiz-next');
        await next.click();
        await next.click();
        await expect(page.getByTestId('quiz-prompt')).toContainText('P2WPKH');
        await page.getByTestId('quiz-choice-a').click();
        await expect(page.getByTestId('quiz-continue')).toHaveCount(0);
        await page.getByTestId('quiz-choice-b').click();
        await expect(page.getByTestId('quiz-status')).toContainText('Correct');
        await page.getByTestId('quiz-continue').click();
        await expect(page.getByTestId('quiz-prompt')).toContainText('Taproot');
        await expect(page.getByTestId('size-bars')).toContainText('548–4,615');
    });
});
