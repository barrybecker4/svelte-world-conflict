import { describe, expect, it } from 'vitest';
import { getMergedServerEnv } from '$lib/server/auth/authConfig';
import { isNearLevelUpStartEnabled, nearLevelUpStartFromEnv } from '$lib/server/devFlags';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { tryStartFromLobby } from '@dnd/game-core/lifecycle/startFromLobby';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';

describe('near level-up start (live env)', () => {
    it('loads dev flags from merged server env', async () => {
        const env = await getMergedServerEnv({
            env: { DND_KV: {} as KVNamespace, AUTH_KV: {} as KVNamespace }
        } as App.Platform);
        expect(nearLevelUpStartFromEnv(env)).toBe(true);
    });

    it('defaults on in Vite dev unless opted out', async () => {
        await expect(isNearLevelUpStartEnabled(undefined)).resolves.toBe(true);
    });

    it('creates solo games with 299 XP when flag enabled', async () => {
        const nearLevelUpStart = await isNearLevelUpStartEnabled(undefined);
        expect(nearLevelUpStart).toBe(true);

        const game = createNewGameRecord(
            'dnd-near-xp-test',
            'Hero',
            1,
            PLAYER_COLORS,
            'sunless-citadel',
            { nearLevelUpStart }
        );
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
