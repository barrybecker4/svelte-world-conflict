export type SceneImageSize = 'small' | 'large';

export const SCENE_IMAGE_DIMENSIONS = {
    small: { width: 512, height: 512 },
    large: { width: 1024, height: 1024 }
} as const;

export const DEFAULT_SCENE_IMAGE_SIZE: SceneImageSize = 'small';

export function sceneImageSizeFromLargeFlag(large: boolean): SceneImageSize {
    return large ? 'large' : 'small';
}

export function sceneImageDimensions(size: SceneImageSize | undefined): {
    width: number;
    height: number;
} {
    return SCENE_IMAGE_DIMENSIONS[size ?? DEFAULT_SCENE_IMAGE_SIZE];
}

export function normalizeSceneImageSize(value: unknown): SceneImageSize {
    return value === 'large' ? 'large' : 'small';
}
