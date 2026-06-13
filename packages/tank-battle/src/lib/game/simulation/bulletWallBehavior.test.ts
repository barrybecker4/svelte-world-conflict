import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, WallSegment } from '$lib/game/entities/gameTypes';
import { MAP_DEFINITIONS } from '$lib/game/maps';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
import {
    advanceBulletWithCollisions,
    bulletCircleRectCollision,
    circleInsideArena
} from './collisions';
import { simulateTick } from './tick';

const speed = TANK_BATTLE_CONSTANTS.BULLET_SPEED;
const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;

function makeBullet(overrides: Partial<BulletState> = {}): BulletState {
    return {
        id: 'b',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        ownerId: 0,
        age: 1,
        ...overrides
    };
}

function hasNeighborWall(
    target: WallSegment,
    walls: WallSegment[],
    side: 'west' | 'east' | 'north' | 'south'
): boolean {
    return walls.some(w => {
        if (w.destroyed || w.id === target.id) return false;
        switch (side) {
            case 'west':
                return w.x + w.width === target.x && w.y === target.y && w.height === target.height;
            case 'east':
                return w.x === target.x + target.width && w.y === target.y && w.height === target.height;
            case 'north':
                return w.y + w.height === target.y && w.x === target.x && w.width === target.width;
            case 'south':
                return w.y === target.y + target.height && w.x === target.x && w.width === target.width;
        }
    });
}

function velocityFlipped(prevVx: number, prevVy: number, vx: number, vy: number): boolean {
    return (
        (prevVx > 0 && vx < 0) ||
        (prevVx < 0 && vx > 0) ||
        (prevVy > 0 && vy < 0) ||
        (prevVy < 0 && vy > 0)
    );
}

function rayFirstWallId(
    x: number,
    y: number,
    vx: number,
    vy: number,
    walls: WallSegment[],
    arenaWidth: number,
    arenaHeight: number
): string | null {
    const bullet = makeBullet({ x, y, vx, vy });
    for (let t = 0; t < 80; t++) {
        const { hitWall } = advanceBulletWithCollisions(
            bullet,
            walls,
            arenaWidth,
            arenaHeight
        );
        if (hitWall) return hitWall.id;
        if (bullet.vx === 0 && bullet.vy === 0) return null;
    }
    return null;
}

describe('bullet wall behavior', () => {
    it('zeros velocity and stops moving when a wall is hit', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        const walls = state.walls.filter(w => !w.destroyed);
        const target = walls.find(w => w.x === 240 && w.y === 40)!;
        const bullet = makeBullet({
            x: target.x - 12,
            y: target.y + target.height / 2,
            vx: speed,
            vy: 0
        });

        const { hitWall } = advanceBulletWithCollisions(
            bullet,
            walls,
            state.arenaWidth,
            state.arenaHeight
        );

        expect(hitWall?.id).toBe(target.id);
        expect(bullet.vx).toBe(0);
        expect(bullet.vy).toBe(0);
    });

    it('simulateTick removes the bullet the same tick a wall is damaged', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        state.phase = 'playing';
        const target = state.walls.find(w => w.x === 240 && w.y === 40)!;
        const healthBefore = target.health;

        state.bullets = [
            makeBullet({
                x: target.x - 12,
                y: target.y + target.height / 2,
                vx: speed,
                vy: 0
            })
        ];
        state.tanks[0]!.hasActiveBullet = true;

        simulateTick(state, Date.now());

        expect(state.bullets).toHaveLength(0);
        expect(target.health).toBe(healthBefore - TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE);
    });

    it('hits the targeted sub-tile on a direct face-on shot', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        const walls = state.walls.filter(w => !w.destroyed);
        const failures: string[] = [];

        for (const target of walls) {
            const cy = target.y + target.height / 2;
            const cx = target.x + target.width / 2;
            const shots = [
                {
                    x: target.x - 20,
                    y: cy,
                    vx: speed,
                    vy: 0,
                    label: 'from-west',
                    side: 'west' as const
                },
                {
                    x: target.x + target.width + 20,
                    y: cy,
                    vx: -speed,
                    vy: 0,
                    label: 'from-east',
                    side: 'east' as const
                },
                {
                    x: cx,
                    y: target.y - 20,
                    vx: 0,
                    vy: speed,
                    label: 'from-north',
                    side: 'north' as const
                },
                {
                    x: cx,
                    y: target.y + target.height + 20,
                    vx: 0,
                    vy: -speed,
                    label: 'from-south',
                    side: 'south' as const
                }
            ];

            for (const shot of shots) {
                if (hasNeighborWall(target, walls, shot.side)) continue;
                if (!circleInsideArena(shot.x, shot.y, r, state.arenaWidth, state.arenaHeight)) {
                    continue;
                }

                const bullet = makeBullet(shot);
                let hitWall: WallSegment | undefined;
                for (let tick = 0; tick < 15; tick++) {
                    const result = advanceBulletWithCollisions(
                        bullet,
                        walls,
                        state.arenaWidth,
                        state.arenaHeight
                    );
                    if (result.hitWall) {
                        hitWall = result.hitWall;
                        break;
                    }
                }
                if (!hitWall) {
                    failures.push(`${target.id} ${shot.label} missed`);
                    continue;
                }
                if (hitWall.id !== target.id) {
                    failures.push(`${target.id} ${shot.label} hit ${hitWall.id}`);
                }
                if (bullet.vx !== 0 || bullet.vy !== 0) {
                    failures.push(`${target.id} ${shot.label} kept moving after hit`);
                }
            }
        }

        expect(failures, failures.join('\n')).toEqual([]);
    });

    it('never flips velocity before the first wall hit on a face-on shot', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        const walls = state.walls.filter(w => !w.destroyed);
        const failures: string[] = [];

        for (const target of walls) {
            if (hasNeighborWall(target, walls, 'west')) continue;
            const cy = target.y + target.height / 2;
            const x = target.x - 20;
            const y = cy;
            if (!circleInsideArena(x, y, r, state.arenaWidth, state.arenaHeight)) continue;

            const bullet = makeBullet({ x, y, vx: speed, vy: 0 });
            for (let tick = 0; tick < 20; tick++) {
                const prevVx = bullet.vx;
                const prevVy = bullet.vy;
                const { hitWall } = advanceBulletWithCollisions(
                    bullet,
                    walls,
                    state.arenaWidth,
                    state.arenaHeight
                );
                if (velocityFlipped(prevVx, prevVy, bullet.vx, bullet.vy)) {
                    failures.push(`${target.id} flipped at tick ${tick}`);
                    break;
                }
                if (hitWall) {
                    if (hitWall.id !== target.id) {
                        failures.push(`${target.id} hit ${hitWall.id} at tick ${tick}`);
                    }
                    break;
                }
            }
        }

        expect(failures, failures.join('\n')).toEqual([]);
    });

    it('never ends a tick overlapping a wall without reporting hitWall', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        state.phase = 'playing';
        const walls = state.walls.filter(w => !w.destroyed);
        const failures: string[] = [];

        for (let deg = 0; deg < 360; deg += 8) {
            const a = (deg * Math.PI) / 180;
            const vx = Math.cos(a) * speed;
            const vy = Math.sin(a) * speed;
            const bullet = makeBullet({
                x: state.arenaWidth / 2,
                y: state.arenaHeight / 2,
                vx,
                vy
            });

            for (let tick = 0; tick < 40; tick++) {
                const { hitWall } = advanceBulletWithCollisions(
                    bullet,
                    walls,
                    state.arenaWidth,
                    state.arenaHeight
                );
                if (hitWall) break;

                for (const wall of walls) {
                    if (bulletCircleRectCollision(bullet.x, bullet.y, r, wall)) {
                        failures.push(`deg ${deg} tick ${tick} overlaps ${wall.id}`);
                        break;
                    }
                }
                if (failures.length > 20) break;
            }
            if (failures.length > 20) break;
        }

        expect(failures).toEqual([]);
    });

    it('damages the first wall segment along the bullet path on every map', () => {
        const failures: string[] = [];

        for (const map of MAP_DEFINITIONS) {
            const state = createInitialState('t', map.id, [
                { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
            ]);
            const walls = state.walls.filter(w => !w.destroyed);

            for (const target of walls.slice(0, 40)) {
                const cy = target.y + target.height / 2;
                const x = target.x - 20;
                const y = cy;
                if (!circleInsideArena(x, y, r, state.arenaWidth, state.arenaHeight)) continue;

                const hitId = rayFirstWallId(
                    x,
                    y,
                    speed,
                    0,
                    walls,
                    state.arenaWidth,
                    state.arenaHeight
                );
                if (!hitId) {
                    failures.push(`${map.id} ${target.id} never hit a wall`);
                    continue;
                }

                const hitWall = walls.find(w => w.id === hitId)!;
                if (hitWall.x > target.x + 0.1) {
                    failures.push(
                        `${map.id} ${target.id} first hit ${hitId} beyond target face`
                    );
                }
            }
        }

        expect(failures).toEqual([]);
    });

    it('does not keep moving after a wall hit in simulateTick', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        state.phase = 'playing';
        const target = state.walls.find(w => w.x === 240 && w.y === 40)!;

        state.bullets = [
            makeBullet({
                x: target.x - 12,
                y: target.y + target.height / 2,
                vx: speed,
                vy: 0
            })
        ];
        state.tanks[0]!.hasActiveBullet = true;

        simulateTick(state, Date.now());

        expect(state.bullets).toHaveLength(0);
        expect(target.health).toBeLessThan(target.maxHealth);
    });
});
