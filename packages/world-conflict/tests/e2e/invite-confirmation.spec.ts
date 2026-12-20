import { expect, test } from '@playwright/test';

test('an invite prefills a name, keeps seat choice on failure, and resumes only after joining', async ({ page }) => {
    const gameId = 'wc-invite-test';
    const players = [{ slotIndex: 0, name: 'Host' }];
    const joins: unknown[] = [];
    await page.addInitScript(() => localStorage.setItem('wc_player_name', 'Guest'));
    await page.route(`**/api/game/${gameId}`, route =>
        route.fulfill({
            json: {
                gameId,
                status: 'PENDING',
                players,
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'Open' },
                        { slotIndex: 2, type: 'Open' },
                        { slotIndex: 3, type: 'Open' }
                    ]
                }
            }
        })
    );
    await page.route(`**/api/game/${gameId}/join`, route => {
        joins.push(route.request().postDataJSON());
        if (joins.length === 1) {
            return route.fulfill({ status: 409, json: { error: 'Slot already taken' } });
        }
        const player = { name: 'Guest', slotIndex: 2 };
        players.push(player);
        return route.fulfill({ json: { player } });
    });

    await page.goto(`/game/${gameId}`);
    const name = page.getByTestId('player-name-input');
    const seat = page.getByRole('combobox', { name: 'Choose seat' });
    const join = page.getByTestId('player-name-submit');
    await expect(name).toHaveValue('Guest');
    await seat.selectOption({ label: 'Lavender' });
    expect(joins).toEqual([]);
    await join.click();
    await expect(page.getByRole('alert')).toContainText('Slot already taken');
    await expect(name).toHaveValue('Guest');
    await expect(seat).toHaveValue('3');
    expect(joins).toEqual([{ playerName: 'Guest', preferredSlot: 3 }]);

    await seat.selectOption({ label: 'Amber' });
    await join.click();
    await expect(name).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('waiting-room')).toBeVisible();
    await expect(name).toBeHidden();
    expect(joins).toEqual([
        { playerName: 'Guest', preferredSlot: 3 },
        { playerName: 'Guest', preferredSlot: 2 }
    ]);
});
