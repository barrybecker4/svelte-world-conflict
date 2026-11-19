import { describe, expect, it } from 'vitest';
import { clampGameSettings, resolveGameplaySettings } from './resolveSettings';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';

describe('resolveSettings', () => {
    it('resolves default speed from thickness', () => {
        const settings = clampGameSettings({});
        expect(settings.speed).toBe(5);
        const resolved = resolveGameplaySettings(settings);
        expect(resolved.speedUnitsPerSec).toBe(5 * settings.snakeThickness);
    });

    it('preserves wrapBoard true into gameplay settings', () => {
        const settings = clampGameSettings({ wrapBoard: true });
        expect(settings.wrapBoard).toBe(true);
        expect(resolveGameplaySettings(settings).wrapBoard).toBe(true);

        const state = createInitialState(
            'sn-wrap-settings',
            [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
            { wrapBoard: true }
        );
        expect(state.gameplaySettings.wrapBoard).toBe(true);
    });
});
