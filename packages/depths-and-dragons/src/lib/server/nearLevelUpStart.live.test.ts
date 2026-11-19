import { describe, expect, it } from 'vitest';
import { isNearLevelUpStartEnabled } from '#lib/server/devFlags.js';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { tryStartFromLobby } from '@dnd/game-core/lifecycle/startFromLobby';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';

describe('near level-up start (Vite DEV)', () => {
    it('defaults on in Vite dev unless opted out', async () => {
        await expect(isNearLevelUpStartEnabled(undefined)).resolves.toBe(true);
    });

    it('creates solo games with 299 XP when flag enabled', async () => {
        const nearLevelUpStart = await isNearLevelUpStartEnabled(undefined);
        expect(nearLevelUpStart).toBe(true);

        const game = createNewGameRecord('dnd-near-xp-test', 'Hero', 1, PLAYER_COLORS, 'sunless-citadel', {
            nearLevelUpStart
        });
        setPlayerSetup(game, 0, {
            characterName: 'Hero',
            race: 'Human',
            charClass: 'Fighter',
            gender: 'Male'
        });
        tryStartFromLobby(game, Date.now());
        expect(game.dnd.sheets['0']?.xp).toBe(299);
    });
});
