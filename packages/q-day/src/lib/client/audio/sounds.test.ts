import { describe, expect, it } from 'vitest';
import { SOUND_CONFIGS, SOUNDS } from './sounds';

describe('Q-Day sounds', () => {
    it('defines a synth config for every named sound', () => {
        for (const sound of Object.values(SOUNDS)) {
            expect(SOUND_CONFIGS[sound], sound).toBeDefined();
        }
    });
});
