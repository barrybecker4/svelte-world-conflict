import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('modern-screenshot', () => ({
    domToJpeg: vi.fn()
}));

import { domToJpeg } from 'modern-screenshot';
import { captureGameScreenshot } from './captureGameScreenshot';

describe('captureGameScreenshot', () => {
    beforeEach(() => {
        vi.mocked(domToJpeg).mockReset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('returns a jpeg data URL on success', async () => {
        const dataUrl = 'data:image/jpeg;base64,abc';
        vi.mocked(domToJpeg).mockResolvedValue(dataUrl);

        const result = await captureGameScreenshot();

        expect(result).toBe(dataUrl);
        expect(domToJpeg).toHaveBeenCalledWith(
            document.body,
            expect.objectContaining({
                quality: 0.7,
                backgroundColor: '#0f172a'
            })
        );
    });

    it('returns null when capture throws', async () => {
        vi.mocked(domToJpeg).mockRejectedValue(new Error('boom'));
        expect(await captureGameScreenshot()).toBeNull();
    });

    it('returns null for non-jpeg results', async () => {
        vi.mocked(domToJpeg).mockResolvedValue('data:image/png;base64,abc');
        expect(await captureGameScreenshot()).toBeNull();
    });

    it('filters out modal backdrop nodes', async () => {
        vi.mocked(domToJpeg).mockResolvedValue('data:image/jpeg;base64,abc');
        await captureGameScreenshot();

        const callArgs = vi.mocked(domToJpeg).mock.calls[0] as unknown as [
            Node,
            { filter?: (node: Node) => boolean }
        ];
        const options = callArgs[1];
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop';
        const other = document.createElement('div');

        expect(options.filter?.(backdrop)).toBe(false);
        expect(options.filter?.(other)).toBe(true);
    });
});
