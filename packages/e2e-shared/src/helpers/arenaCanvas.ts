import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Assert the arena canvas is in the layout (not collapsed to 0×0).
 * Playwright `toBeVisible` alone rejects empty boxes, but an explicit size
 * check makes CSS container-query / flex collapse failures obvious.
 */
export async function expectArenaCanvasLaidOut(
    page: Page,
    options: { minWidth?: number; minHeight?: number; timeout?: number } = {}
): Promise<void> {
    const { minWidth = 100, minHeight = 100, timeout = 10000 } = options;
    const canvas = page.getByTestId('arena-canvas');
    await expect(canvas).toBeVisible({ timeout });

    const box = await canvas.boundingBox();
    expect(box, 'arena canvas should have a layout box').not.toBeNull();
    expect(
        box!.width,
        `arena canvas width ${box!.width}px is below ${minWidth}px (possible cqh/flex collapse)`
    ).toBeGreaterThanOrEqual(minWidth);
    expect(
        box!.height,
        `arena canvas height ${box!.height}px is below ${minHeight}px (possible cqh/flex collapse)`
    ).toBeGreaterThanOrEqual(minHeight);
}
