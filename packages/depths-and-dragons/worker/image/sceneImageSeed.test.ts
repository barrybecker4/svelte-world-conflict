import { describe, it, expect } from 'vitest';
import { sceneImageSeed, entityReferenceSeed } from './sceneImageSeed';

describe('sceneImageSeed', () => {
    it('is deterministic for same game and slots', () => {
        expect(sceneImageSeed('game-a', [1, 0])).toBe(sceneImageSeed('game-a', [0, 1]));
    });

    it('differs for different games', () => {
        expect(sceneImageSeed('game-a', [0])).not.toBe(sceneImageSeed('game-b', [0]));
    });

    it('is stable for the same room and differs across rooms', () => {
        expect(sceneImageSeed('game-a', [0], 'hall')).toBe(sceneImageSeed('game-a', [0], 'hall'));
        expect(sceneImageSeed('game-a', [0], 'hall')).not.toBe(sceneImageSeed('game-a', [0], 'crypt'));
    });

    it('without roomId matches legacy seed for same slots', () => {
        expect(sceneImageSeed('game-a', [0, 1])).toBe(sceneImageSeed('game-a', [1, 0]));
    });
});

describe('entityReferenceSeed', () => {
    it('is deterministic for same game and entity', () => {
        expect(entityReferenceSeed('game-a', 'pc-0')).toBe(entityReferenceSeed('game-a', 'pc-0'));
    });
});
