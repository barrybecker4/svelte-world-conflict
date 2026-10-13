import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HOME_BACKGROUND_IMAGE } from './gameBranding';

const imagesDir = path.join(fileURLToPath(new URL('../../../static', import.meta.url)), 'images');

describe('gameBranding home background', () => {
    it('uses a barricade-specific asset instead of the shared Home default', () => {
        expect(HOME_BACKGROUND_IMAGE).toBe('/images/barricade-home-bg.png');
        expect(HOME_BACKGROUND_IMAGE).not.toBe('/images/home-bg.png');
    });

    it('ships the background image under static/images', () => {
        expect(existsSync(path.join(imagesDir, 'barricade-home-bg.png'))).toBe(true);
    });
});
