import { test, expect } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createQDayGame, joinQDayGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createQDayGame(page, hostName, { maxPlayers: 3 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createQDayGame(page, hostName);
        },
        joinGame: joinQDayGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Choose seat',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'ais'
    }
);

test.describe('Q-Day seat selection @waiting-room', () => {
    test('invite confirmation honors the chosen role seat', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const guestContext = await browser.newContext();
        const hostPage = await hostContext.newPage();
        const guestPage = await guestContext.newPage();
        try {
            const { gameId } = await createQDayGame(hostPage, 'WRHost', { maxPlayers: 3 });
            await navigateToGame(hostPage, gameId);
            await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            const roomCode = (await hostPage.getByTestId('room-code').innerText()).trim();

            await guestPage.goto(`/join/${roomCode}`);
            await expect(guestPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await guestPage.getByTestId('player-name-input').fill('WRJoiner');
            await guestPage.getByTestId('player-name-submit').click();
            await expect(guestPage.getByText('Joining as WRJoiner')).toBeVisible();
            await expect(guestPage.getByTestId('join-game-btn')).toHaveCount(0);
            await guestPage.getByTestId('claim-seat-2').click();
            await expect(guestPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await expect(hostPage.getByTestId('claim-seat-2')).toHaveCount(0, { timeout: 15000 });
            await expect(hostPage.getByTestId('waiting-room').getByText('WRJoiner', { exact: true })).toBeVisible({
                timeout: 15000
            });
            await expect(hostPage.getByTestId('waiting-room').getByText('Security Researcher')).toBeVisible();
        } finally {
            await hostContext.close();
            await guestContext.close();
        }
    });

    test('losing a seat race keeps the player in the waiting room with an error', async ({ browser }) => {
        const hostContext = await browser.newContext();
        const firstContext = await browser.newContext();
        const secondContext = await browser.newContext();
        const hostPage = await hostContext.newPage();
        const firstPage = await firstContext.newPage();
        const secondPage = await secondContext.newPage();
        try {
            const { gameId } = await createQDayGame(hostPage, 'WRHost', { maxPlayers: 3 });
            await navigateToGame(hostPage, gameId);
            const roomCode = (await hostPage.getByTestId('room-code').innerText()).trim();

            for (const [page, name] of [
                [firstPage, 'Pat'],
                [secondPage, 'Sam']
            ] as const) {
                await page.goto(`/join/${roomCode}`);
                await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                await page.getByTestId('player-name-input').fill(name);
                await page.getByTestId('player-name-submit').click();
                await expect(page.getByText(`Joining as ${name}`)).toBeVisible();
            }

            await firstPage.getByTestId('claim-seat-2').click();
            await expect(firstPage.getByTestId('waiting-room').getByText('Pat', { exact: true })).toBeVisible({
                timeout: 15000
            });
            const secondClaim = secondPage.getByTestId('claim-seat-2');
            if (await secondClaim.isVisible().catch(() => false)) {
                await secondClaim.click();
                await expect(secondPage.getByRole('alert')).toBeVisible({ timeout: 10000 });
            } else {
                await expect(secondPage.getByText('Joining as Sam')).toBeVisible();
            }
            await expect(secondPage.getByTestId('waiting-room')).toBeVisible();
            await expect(hostPage.getByTestId('waiting-room').getByText('Sam', { exact: true })).toHaveCount(0);
        } finally {
            await hostContext.close();
            await firstContext.close();
            await secondContext.close();
        }
    });
});
