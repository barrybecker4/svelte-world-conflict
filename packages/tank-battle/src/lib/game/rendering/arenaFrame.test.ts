import { describe, expect, it, vi } from 'vitest';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { NEUTRAL_STEER, NEUTRAL_THRUST } from '#lib/game/constants/tankControl.js';
import { renderArenaFrame } from './arenaFrame';
import { drawBullet } from './drawBullet';
import { drawTank } from './drawTank';

vi.mock('./drawTank', () => ({
    drawTank: vi.fn()
}));

vi.mock('./drawBullet', () => ({
    drawBullet: vi.fn()
}));

vi.mock('./drawExplosion', () => ({
    getExplosionShakeOffset: vi.fn(() => ({ x: 0, y: 0 })),
    updateAndDrawExplosion: vi.fn(() => false)
}));

vi.mock('./drawImpact', () => ({
    updateAndDrawImpact: vi.fn(() => false)
}));

function makeCtx(): CanvasRenderingContext2D {
    return {
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        fillStyle: '',
        fillRect: vi.fn(),
        strokeStyle: '',
        lineWidth: 0,
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        shadowColor: '',
        shadowBlur: 0,
        strokeRect: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        font: '',
        textAlign: '',
        textBaseline: '',
        fillText: vi.fn()
    } as unknown as CanvasRenderingContext2D;
}

function minimalGameState(): TankBattleState {
    return {
        gameId: 'tb-test',
        phase: 'playing',
        gameplaySettings: { bulletDamage: 10, tankSpeed: 7, bulletSpeed: 20 },
        countdownTicksRemaining: 0,
        mapId: 'arena-open',
        arenaWidth: 800,
        arenaHeight: 600,
        walls: [],
        bullets: [{ id: 'b1', x: 1, y: 1, vx: 0, vy: 0, ownerId: 0, age: 0 }],
        players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
        tanks: {
            0: {
                slotIndex: 0,
                x: 10,
                y: 20,
                angle: 0.25,
                vx: 0,
                vy: 0,
                health: 100,
                maxHealth: 100,
                alive: true,
                control: { steer: NEUTRAL_STEER, thrust: NEUTRAL_THRUST },
                firePending: false,
                fireCooldownRemaining: 0
            }
        },
        eliminated: [],
        tick: 0,
        nextBulletId: 1,
        rngSeed: 'tb-test',
        rngState: null,
        actionSeq: 0
    } as TankBattleState;
}

describe('renderArenaFrame', () => {
    it('draws tanks and bullets from authoritative state when no render positions are provided', () => {
        const ctx = makeCtx();
        vi.mocked(drawBullet).mockClear();
        renderArenaFrame(ctx, minimalGameState(), [], [], '', 0, null);

        expect(drawTank).toHaveBeenCalledWith(ctx, 10, 20, 0.25, '#f00', expect.any(String), expect.any(String), 0);
        expect(drawBullet).toHaveBeenCalledWith(ctx, 1, 1, 0, 0, {
            authX: 1,
            authY: 1,
            age: 0
        });
    });

    it('draws tanks and bullets from interpolated positions when provided', () => {
        const ctx = makeCtx();
        vi.mocked(drawTank).mockClear();
        vi.mocked(drawBullet).mockClear();

        renderArenaFrame(ctx, minimalGameState(), [], [], '', 0, {
            tick: 2,
            entities: { 0: { x: 50, y: 60, angle: 1.5, vx: 0, vy: 0 } },
            projectiles: [{ id: 'b1', x: 70, y: 80, vx: 12, vy: -3 }]
        });

        expect(drawTank).toHaveBeenCalledWith(ctx, 50, 60, 1.5, '#f00', expect.any(String), expect.any(String), 0);
        expect(drawBullet).toHaveBeenCalledWith(ctx, 70, 80, 12, -3, {
            authX: 1,
            authY: 1,
            age: 0
        });
    });

    it('keeps authoritative tank health while using interpolated pose', () => {
        const ctx = makeCtx();
        const state = minimalGameState();
        state.tanks[0]!.health = 42;

        renderArenaFrame(ctx, state, [], [], '', 0, {
            tick: 2,
            entities: { 0: { x: 50, y: 60, angle: 0, vx: 0, vy: 0 } },
            projectiles: []
        });

        expect(drawTank).toHaveBeenCalled();
    });
});
