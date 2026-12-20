import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/base-test';

async function openMode(page: Page, mode: 'campaign' | 'lab' | 'practice' | 'coop') {
    await page.goto('/');
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await page.getByTestId('configure-new-game-btn').click();
    if (
        await page
            .getByTestId('player-name-input')
            .isVisible()
            .catch(() => false)
    ) {
        await page.getByTestId('player-name-input').fill('Robin');
        await page.getByTestId('player-name-submit').click();
    }
    await page.getByTestId(`mode-${mode}`).click();
}

async function matchWallets(page: Page) {
    for (const [wallet, scheme] of Object.entries({
        'cold-storage': 'slh-dsa',
        'mobile-wallet': 'shrincs',
        'exchange-hot': 'ml-dsa',
        bandwidth: 'falcon',
        legacy: 'schnorr'
    })) {
        await page.getByTestId(`scenario-pick-${wallet}`).selectOption(scheme);
    }
    await page.getByTestId('scenario-submit').click();
    await expect(page.getByTestId('scenario-status')).toContainText('5/5');
}

test('Campaign: finish all eight levels, skip one demo and reload the map', async ({ page }) => {
    test.setTimeout(60000);
    await openMode(page, 'campaign');
    await page.getByTestId('progress-level-0').click();
    const tasks = [
        ['schnorr-sign', 'schnorr-shor'],
        ['hash-ladder-sign', 'hash-ladder-reuse'],
        ['merkle-leaf-2', 'merkle-leaf-1'],
        ['hypertree-sign', 'hypertree-sign', 'hypertree-sign'],
        [
            'ticket-sign',
            'ticket-restore-naive',
            'ticket-sign',
            'ticket-reset',
            'ticket-sign',
            'ticket-restore-careful',
            'ticket-sign'
        ],
        ['z-cloud-rejection', 'z-cloud-rejection'],
        ['lattice-basis-public', 'lattice-gaussian'],
        []
    ];
    const answers = ['b', 'c', 'a', 'b', 'c', 'b', 'a', 'c'];
    for (const [level, controls] of tasks.entries()) {
        await expect(page.getByTestId(`level-shell-${level}`)).toHaveAttribute('data-hydrated', 'true');
        await page.getByTestId('level-intro-continue').click();
        for (const id of controls) await page.getByTestId(id).click();
        if (level === 7) await matchWallets(page);
        await page.getByTestId('level-to-attacker').click();
        if (level !== 1) {
            await page.getByTestId('attacker-run-all').click();
            await expect(page.getByTestId('attacker-outcome')).toHaveText(/forged|blocked/, { timeout: 10000 });
        }
        await page.getByTestId('level-skip-attacker').click();
        await page.getByTestId('level-to-quiz').click();
        await page.getByTestId(`quiz-choice-${answers[level]}`).click();
        await page.getByTestId('quiz-continue').click();
        await expect(page.getByTestId('level-complete')).toContainText(level === 1 ? '2 stars' : '3 stars');
        await page.getByTestId(level === 7 ? 'level-back-map' : 'level-next').click();
    }
    await expect(page.getByTestId('campaign-hub')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('progress-level-7').getByLabel('3 of 3 stars')).toBeVisible();
    await expect(page.getByTestId('progress-level-1').getByLabel('2 of 3 stars')).toBeVisible();
});

test('Lab: distinguish ticket exhaustion from recovery, reset and complete the quiz deck', async ({ page }) => {
    await openMode(page, 'lab');
    await page.getByTestId('lab-cat-hash').click();
    const goals = page.getByTestId('ticket-book').getByLabel('Exploration goals');
    await page.getByTestId('ticket-restore-careful').click();
    await page.getByTestId('ticket-sign').click();
    await expect(goals).not.toContainText('✓');
    await page.getByTestId('ticket-reset').click();
    for (let i = 0; i < 5; i++) await page.getByTestId('ticket-sign').click();
    await expect(page.getByTestId('ticket-book-status')).toContainText(/fallback/i);
    await expect(goals).not.toContainText('✓ Careful restore');
    await page.getByTestId('ticket-restore-careful').click();
    await page.getByTestId('ticket-sign').click();
    await expect(goals).toContainText('✓ Careful restore');
    await page.getByTestId('ticket-reset').click();
    await expect(goals).not.toContainText('✓');
    await page.getByTestId('lab-cat-compare').click();
    await matchWallets(page);
    await page.getByTestId('lab-cat-quiz').click();
    const answers = ['b', 'b', 'b', 'a', 'c', 'b', 'c', 'a', 'b', 'c', 'b', 'a', 'c'];
    await page.getByTestId('lab-quiz-next').click();
    for (const answer of [...answers.slice(1), answers[0]]) {
        await page.getByTestId(`quiz-choice-${answer}`).click();
        await page.getByTestId('quiz-continue').click();
    }
    await expect(page.getByTestId('lab-quiz-score')).toContainText('13/13 mastered');
    await expect(page.getByTestId('quiz-continue')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(page.getByTestId('lab-quiz-score')).toContainText('0/13');
    await expect(page.getByTestId('quiz-choice-b')).toBeEnabled();
});

const migrations = ['slh-dsa', 'shrincs', 'ml-dsa', 'falcon', 'ml-dsa'];

async function migrate(page: Page, index: number) {
    await page.getByTestId(`wallet-w${index}`).click();
    await page.getByTestId(`scheme-${migrations[index]}`).click();
    await page.getByTestId('migrate-btn').click();
}

test('Practice: save every wallet, replay the same run and inspect the AI finish', async ({ page }) => {
    await openMode(page, 'practice');
    await page.getByTestId('practice-start').click();
    const opening = await page.getByTestId('wallet-list').innerText();
    for (const index of migrations.keys()) {
        await migrate(page, index);
        if (index < 4) await page.getByTestId('ready-btn').click();
    }
    await expect(page.getByTestId('migrated-ratio')).toHaveText('100%');
    await expect(page.getByTestId('run-score-speed')).toHaveText('100');
    await page.getByTestId('practice-seed').fill('87');
    await page.getByTestId('practice-difficulty').selectOption('hard');
    await page.getByTestId('rematch-btn').click();
    await expect(page.getByTestId('wallet-list')).toHaveText(opening, { useInnerText: true });
    await page.getByTestId('practice-ai-demo').click();
    await page.getByTestId('demo-next').click();
    await page.getByTestId('demo-skip').click();
    await expect(page.getByTestId('migrated-ratio')).toHaveText('100%');
});

test('Lobby co-op: two players finish together while a spectator watches', async ({ page: host, browser }) => {
    test.setTimeout(60000);
    await openMode(host, 'coop');
    await host.getByTestId('config-create-coop').click();
    if (
        await host
            .getByTestId('player-name-input')
            .isVisible()
            .catch(() => false)
    ) {
        await host.getByTestId('player-name-input').fill('Robin');
        await host.getByTestId('player-name-submit').click();
    }
    await expect(host.getByTestId('waiting-room')).toBeVisible();
    await expect(host.getByTestId('role-flavor-note')).toContainText('special ability');
    const roomCode = (await host.getByTestId('room-code').innerText()).trim();
    const playKey = host.url().split('/play/')[1];
    const gameId = playKey
        ? await host.evaluate(key => sessionStorage.getItem(`shared-ui:play:${key}`), playKey)
        : null;
    const guestContext = await browser.newContext();
    const spectatorContext = await browser.newContext();
    const guest = await guestContext.newPage();
    const spectator = await spectatorContext.newPage();
    try {
        await guest.goto(`/join/${roomCode}`);
        await guest.getByTestId('player-name-input').fill('Pat');
        await guest.getByTestId('player-name-submit').click();
        await guest.getByTestId('claim-seat-1').click();
        await guest.getByTestId('join-game-btn').click();
        const lastSeat = guest.getByText('You are taking the last open seat');
        if (await lastSeat.isVisible().catch(() => false)) {
            await guest.getByRole('button', { name: 'Join game', exact: true }).last().click();
        }
        await expect(guest.getByTestId('game-interface')).toBeVisible();
        await expect(host.getByTestId('game-interface')).toBeVisible();
        if (!gameId) throw new Error('Could not resolve Q-Day game id for spectator');
        await spectator.goto(`/game/${gameId}?spectate=1`);
        await expect(spectator.getByTestId('spectator-banner')).toBeVisible();
        await expect(spectator.getByTestId('migrate-btn')).toHaveCount(0);
        await guest.getByTestId('relay-boost-btn').click();
        await expect(guest.getByTestId('relay-boost-btn')).toHaveCount(0);
        await host.getByTestId('wallet-w0').click();
        await host.getByTestId('claim-btn').click();
        await expect(guest.getByTestId('wallet-claim-w0')).toContainText('Robin');
        await host.getByTestId('ready-btn').click();
        await expect(host.getByTestId('waiting-on-teammates')).toBeVisible();
        await expect(host.getByTestId('scheme-slh-dsa')).toBeDisabled();
        await host.getByTestId('unready-btn').click();
        await expect(host.getByTestId('scheme-slh-dsa')).toBeEnabled();
        for (const index of migrations.keys()) {
            await migrate(index % 2 === 0 ? host : guest, index);
            if (index === 4) break;
            await expect(host.getByTestId(`wallet-w${index}`)).toContainText('✓');
            await host.getByTestId('ready-btn').click();
            await expect(host.getByTestId('waiting-on-teammates')).toBeVisible();
            await guest.getByTestId('ready-btn').click();
            for (const page of [host, guest]) {
                await expect(page.getByTestId('meter-epoch')).toContainText(`${index + 1}/6`);
            }
        }
        for (const page of [host, guest, spectator]) {
            await expect(page.getByTestId('migrated-ratio')).toHaveText('100%');
        }
        await expect(spectator.getByTestId('rematch-btn')).toHaveCount(0);
        await guest.getByTestId('rematch-btn').click();
        await expect(guest.getByTestId('waiting-room')).toBeVisible({ timeout: 15000 });
        await expect(guest.getByTestId('start-game-btn')).toBeVisible();
        await host.getByTestId('rematch-btn').click();
        await expect(host.getByTestId('game-interface')).toBeVisible({ timeout: 15000 });
        await expect(guest.getByTestId('game-interface')).toBeVisible({ timeout: 15000 });
        for (const page of [host, guest]) {
            await expect(page.getByTestId('meter-epoch')).toContainText('0/6');
            await expect(page.getByTestId('seat-0')).toContainText('Robin');
            await expect(page.getByTestId('seat-1')).toContainText('Pat');
        }
    } finally {
        await guestContext.close();
        await spectatorContext.close();
    }
});
