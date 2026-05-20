import { describe, it, expect } from 'vitest';
import { sceneImageSeed } from './sceneImageSeed';

describe('sceneImageSeed', () => {
    it('is deterministic for same game and slots', () => {
        expect(sceneImageSeed('game-a', [1, 0])).toBe(sceneImageSeed('game-a', [0, 1]));
    });

    it('differs for different games', () => {
        expect(sceneImageSeed('game-a', [0])).not.toBe(sceneImageSeed('game-b', [0]));
    });
});
