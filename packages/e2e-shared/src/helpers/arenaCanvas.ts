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

/** Hold keys long enough for arena movement to be visible. */
export async function holdKeys(page: Page, keys: string[], durationMs: number): Promise<void> {
    for (const key of keys) {
        await page.keyboard.down(key);
    }
    await page.waitForTimeout(durationMs);
    for (const key of [...keys].reverse()) {
        await page.keyboard.up(key);
    }
}

export async function tapKey(page: Page, key: string, times = 1, gapMs = 160): Promise<void> {
    for (let i = 0; i < times; i++) {
        await page.keyboard.press(key);
        if (i < times - 1) {
            await page.waitForTimeout(gapMs);
        }
    }
}

/** Pointer-drag across a canvas (web-hockey mallet, etc.). */
export async function dragOnLocator(
    page: Page,
    locator: import('@playwright/test').Locator,
    cycles = 3
): Promise<void> {
    const box = await locator.boundingBox();
    if (!box) return;
    const x0 = box.x + box.width * 0.35;
    const y0 = box.y + box.height * 0.65;
    for (let c = 0; c < cycles; c++) {
        await page.mouse.move(x0, y0);
        await page.mouse.down();
        await page.mouse.move(x0 + box.width * 0.22, y0 - box.height * 0.18, { steps: 10 });
        await page.mouse.move(x0 + box.width * 0.08, y0 - box.height * 0.04, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(180);
    }
}
