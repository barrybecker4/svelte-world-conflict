import { describe, expect, it } from 'vitest';
import { addPhaserFlashes, PHASER_FLASH_MS, phaserFlashAlpha } from '#lib/game/simulation/phaserBeam.js';

const spawn = (slotIndex: number) => ({ slotIndex, angle: 0, beamLength: 100 });

describe('phaserFlashAlpha', () => {
    it('holds full brightness, then fades out by PHASER_FLASH_MS', () => {
        expect(phaserFlashAlpha(0, 0)).toBe(1);
        expect(phaserFlashAlpha(0, PHASER_FLASH_MS * 0.3)).toBe(1);
        const mid = phaserFlashAlpha(0, PHASER_FLASH_MS * 0.7);
        expect(mid).toBeGreaterThan(0);
        expect(mid).toBeLessThan(1);
        expect(phaserFlashAlpha(0, PHASER_FLASH_MS)).toBe(0);
    });
});

describe('addPhaserFlashes', () => {
    it("keeps another ship's beam visible when a new one fires", () => {
        const first = addPhaserFlashes([], [spawn(0)], 0);
        const both = addPhaserFlashes(first, [spawn(1)], 50);
        expect(both.map(f => f.slotIndex)).toEqual([0, 1]);
        expect(both[1]?.startedAt).toBe(50);
    });

    it('a later flash lives its full duration regardless of earlier ones', () => {
        const first = addPhaserFlashes([], [spawn(0)], 0);
        const second = addPhaserFlashes(first, [spawn(0)], 90);
        expect(phaserFlashAlpha(second[1]!.startedAt, 100)).toBe(1);
    });

    it('drops expired flashes', () => {
        const first = addPhaserFlashes([], [spawn(0)], 0);
        const later = addPhaserFlashes(first, [spawn(1)], PHASER_FLASH_MS + 1);
        expect(later.map(f => f.slotIndex)).toEqual([1]);
    });
});
