import { describe, expect, it } from 'vitest';
import { clampGameSettings, resolveGameplaySettings } from './resolveSettings';

describe('resolveSettings speed', () => {
    it('defaults to 5 body-widths per second', () => {
        const settings = clampGameSettings({});
        expect(settings.speed).toBe(5);
        const resolved = resolveGameplaySettings(settings);
        expect(resolved.speedUnitsPerSec).toBe(5 * settings.snakeThickness);
    });

    it('snaps continuous speed to 0.1 steps', () => {
        expect(clampGameSettings({ speed: 3.14 }).speed).toBe(3.1);
        expect(clampGameSettings({ speed: 0 }).speed).toBe(0.1);
        expect(clampGameSettings({ speed: 99 }).speed).toBe(10);
    });

    it('maps legacy preset names to numeric speeds', () => {
        expect(clampGameSettings({ speed: 'slow' as unknown as number }).speed).toBe(2.5);
        expect(clampGameSettings({ speed: 'normal' as unknown as number }).speed).toBe(5);
        expect(clampGameSettings({ speed: 'fast' as unknown as number }).speed).toBe(8);
    });

    it('scales world speed with thickness', () => {
        const resolved = resolveGameplaySettings(
            clampGameSettings({ speed: 2, snakeThickness: 12 })
        );
        expect(resolved.speedUnitsPerSec).toBe(24);
    });
});
