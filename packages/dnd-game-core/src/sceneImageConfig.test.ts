import { describe, it, expect } from 'vitest';
import {
    DEFAULT_SCENE_IMAGE_SIZE,
    SCENE_IMAGE_DIMENSIONS,
    normalizeSceneImageSize,
    sceneImageDimensions,
    sceneImageSizeFromLargeFlag
} from './sceneImageConfig';

describe('sceneImageConfig', () => {
    it('defaults to small', () => {
        expect(DEFAULT_SCENE_IMAGE_SIZE).toBe('small');
    });

    it('maps large checkbox to sceneImageSize', () => {
        expect(sceneImageSizeFromLargeFlag(false)).toBe('small');
        expect(sceneImageSizeFromLargeFlag(true)).toBe('large');
    });

    it('normalizes unknown size to small', () => {
        expect(normalizeSceneImageSize(undefined)).toBe('small');
        expect(normalizeSceneImageSize('large')).toBe('large');
        expect(normalizeSceneImageSize('other')).toBe('small');
    });

    it('returns dimensions for small and large', () => {
        expect(sceneImageDimensions('small')).toEqual(SCENE_IMAGE_DIMENSIONS.small);
        expect(sceneImageDimensions('large')).toEqual(SCENE_IMAGE_DIMENSIONS.large);
        expect(sceneImageDimensions(undefined)).toEqual(SCENE_IMAGE_DIMENSIONS.small);
    });
});
