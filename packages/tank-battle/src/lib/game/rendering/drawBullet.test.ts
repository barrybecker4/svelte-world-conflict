import { describe, expect, it, vi } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    bulletTrailGeometry,
    bulletTravelTicks,
    clampTrailLength,
    drawBullet,
    estimateMuzzlePosition
} from './drawBullet';

describe('bulletTravelTicks', () => {
    it('treats age 1 as still at the muzzle (spawn tick holds without travel)', () => {
        expect(bulletTravelTicks(0)).toBe(0);
        expect(bulletTravelTicks(1)).toBe(0);
        expect(bulletTravelTicks(2)).toBe(1);
        expect(bulletTravelTicks(3)).toBe(2);
    });
});

describe('estimateMuzzlePosition', () => {
    it('does not walk back a velocity step while the bullet is held at the muzzle', () => {
        expect(estimateMuzzlePosition(100, 50, 20, 0, 1)).toEqual({ x: 100, y: 50 });
    });

    it('walks back only completed travel ticks of velocity', () => {
        expect(estimateMuzzlePosition(120, 50, 20, 0, 2)).toEqual({ x: 100, y: 50 });
        expect(estimateMuzzlePosition(160, 50, 20, 0, 3)).toEqual({ x: 120, y: 50 });
    });
});

describe('clampTrailLength', () => {
    it('suppresses trail at the muzzle and shortens the first travel steps', () => {
        expect(clampTrailLength(0, 1)).toBe(0);
        expect(clampTrailLength(100, 1)).toBeCloseTo(100 * TANK_BATTLE_CONSTANTS.BULLET_TRAIL_EARLY_SCALE);
        expect(clampTrailLength(100, 2)).toBeCloseTo(100 * TANK_BATTLE_CONSTANTS.BULLET_TRAIL_EARLY_SCALE);
        expect(clampTrailLength(100, 3)).toBeCloseTo(100);
    });
});

describe('bulletTrailGeometry', () => {
    it('returns null when velocity is zero', () => {
        expect(bulletTrailGeometry(10, 20, 0, 0)).toBeNull();
    });

    it('places the transparent tail opposite travel (toward the turret)', () => {
        const trail = bulletTrailGeometry(100, 50, 40, 0, 80);
        expect(trail).not.toBeNull();
        expect(trail!.tipX).toBe(100);
        expect(trail!.tipY).toBe(50);
        expect(trail!.tailX).toBeCloseTo(20);
        expect(trail!.tailY).toBeCloseTo(50);
    });

    it('grows trail with distance from the muzzle', () => {
        const short = bulletTrailGeometry(100, 50, 100, 0, 12);
        expect(short!.length).toBeCloseTo(12);
        expect(short!.tailX).toBeCloseTo(88);

        const longer = bulletTrailGeometry(300, 50, 100, 0, 200);
        expect(longer!.length).toBeCloseTo(200);
    });

    it('returns null when still at the muzzle', () => {
        expect(bulletTrailGeometry(100, 50, 100, 0, 0)).toBeNull();
    });

    it('caps trail length at BULLET_TRAIL_MAX_PX', () => {
        const trail = bulletTrailGeometry(0, 0, 100, 0, 1000);
        expect(trail!.length).toBe(TANK_BATTLE_CONSTANTS.BULLET_TRAIL_MAX_PX);
    });
});

describe('drawBullet', () => {
    it('strokes a gradient streak then fills the tip when moving past the muzzle', () => {
        const gradient = { addColorStop: vi.fn() };
        const ctx = {
            createLinearGradient: vi.fn(() => gradient),
            save: vi.fn(),
            restore: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            arc: vi.fn(),
            fill: vi.fn(),
            strokeStyle: '',
            fillStyle: '',
            lineWidth: 0,
            lineCap: '',
            shadowColor: '',
            shadowBlur: 0
        } as unknown as CanvasRenderingContext2D;

        // After first travel tick (age 2): auth at tip+speed; draw tip halfway.
        drawBullet(ctx, 150, 50, 100, 0, { authX: 200, authY: 50, age: 2 });

        expect(ctx.createLinearGradient).toHaveBeenCalled();
        expect(ctx.stroke).toHaveBeenCalled();
        expect(ctx.arc).toHaveBeenCalledWith(
            150,
            50,
            TANK_BATTLE_CONSTANTS.BULLET_DRAW_RADIUS,
            0,
            Math.PI * 2
        );
        expect(ctx.fill).toHaveBeenCalled();
    });

    it('draws only the tip at the muzzle (no trail behind the tank)', () => {
        const ctx = {
            createLinearGradient: vi.fn(),
            save: vi.fn(),
            restore: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            arc: vi.fn(),
            fill: vi.fn(),
            strokeStyle: '',
            fillStyle: '',
            lineWidth: 0,
            lineCap: '',
            shadowColor: '',
            shadowBlur: 0
        } as unknown as CanvasRenderingContext2D;

        // Spawn-tick hold: auth and visual both at muzzle (age 1, no travel yet)
        drawBullet(ctx, 100, 50, 100, 0, { authX: 100, authY: 50, age: 1 });

        expect(ctx.createLinearGradient).not.toHaveBeenCalled();
        expect(ctx.stroke).not.toHaveBeenCalled();
        expect(ctx.arc).toHaveBeenCalled();
    });

    it('draws only the tip circle when stationary', () => {
        const ctx = {
            createLinearGradient: vi.fn(),
            save: vi.fn(),
            restore: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            arc: vi.fn(),
            fill: vi.fn(),
            strokeStyle: '',
            fillStyle: '',
            lineWidth: 0,
            lineCap: '',
            shadowColor: '',
            shadowBlur: 0
        } as unknown as CanvasRenderingContext2D;

        drawBullet(ctx, 10, 20, 0, 0);

        expect(ctx.createLinearGradient).not.toHaveBeenCalled();
        expect(ctx.stroke).not.toHaveBeenCalled();
        expect(ctx.arc).toHaveBeenCalledWith(
            10,
            20,
            TANK_BATTLE_CONSTANTS.BULLET_DRAW_RADIUS,
            0,
            Math.PI * 2
        );
    });
});
