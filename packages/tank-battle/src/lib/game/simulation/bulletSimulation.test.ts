import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, Player, WallSegment } from '$lib/game/entities/gameTypes';
import { MAP_DEFINITIONS } from '$lib/game/maps';
import type { MapDefinition } from '$lib/game/maps/types';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
import {
    advanceBulletWithCollisions,
    circleInsideArena,
    sweptCircleRectCollision,
    type Rect
} from './collisions';

function makePlayers(): Player[] {
    return [
        { slotIndex: 0, name: 'A', color: '#fff', isAI: false },
        { slotIndex: 1, name: 'B', color: '#000', isAI: true }
    ];
}

function probePointsForMap(
    arenaWidth: number,
    arenaHeight: number,
    spawns: MapDefinition['spawns']
): { x: number; y: number }[] {
    const points = [
        ...spawns,
        { x: arenaWidth / 2, y: arenaHeight / 2 },
        { x: arenaWidth * 0.25, y: arenaHeight * 0.25 },
        { x: arenaWidth * 0.75, y: arenaHeight * 0.75 },
        { x: 80, y: arenaHeight / 2 },
        { x: arenaWidth - 80, y: arenaHeight / 2 }
    ];
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS + 2;
    return points.filter(p => p.x > r && p.x < arenaWidth - r && p.y > r && p.y < arenaHeight - r);
}

function segmentTunnelledWall(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    walls: WallSegment[]
): boolean {
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    for (const wall of walls) {
        if (wall.destroyed) continue;
        const rect: Rect = wall;
        if (sweptCircleRectCollision(prevX, prevY, x, y, r, rect)) {
            return true;
        }
    }
    return false;
}

describe('bulletSimulation', () => {
    describe('map-wide tunneling sweep', () => {
        for (const map of MAP_DEFINITIONS) {
            it(`prevents wall tunneling on ${map.id}`, () => {
                const sampleState = createInitialState('tb-sweep', map.id, makePlayers());
                const probes = probePointsForMap(
                    sampleState.arenaWidth,
                    sampleState.arenaHeight,
                    map.spawns
                );

                for (const probe of probes) {
                    for (let deg = 0; deg < 360; deg += 5) {
                        const angle = (deg * Math.PI) / 180;
                        const vx = Math.cos(angle) * TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default;
                        const vy = Math.sin(angle) * TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default;

                        const state = createInitialState('tb-sweep', map.id, makePlayers());
                        state.phase = 'playing';

                        const bullet: BulletState = {
                            id: 'b-sweep',
                            x: probe.x,
                            y: probe.y,
                            vx,
                            vy,
                            ownerId: 0,
                            age: 1
                        };

                        for (let tick = 0; tick < 25; tick++) {
                            const walls = state.walls.filter((wall: WallSegment) => !wall.destroyed);
                            const prevX = bullet.x;
                            const prevY = bullet.y;

                            const { hitWall } = advanceBulletWithCollisions(
                                bullet,
                                walls,
                                state.arenaWidth,
                                state.arenaHeight
                            );
                            bullet.age += 1;

                            if (hitWall) {
                                const wall = state.walls.find(
                                    (segment: WallSegment) => segment.id === hitWall.id
                                );
                                if (wall) {
                                    wall.health -= state.gameplaySettings.bulletDamage;
                                    if (wall.health <= 0) {
                                        wall.health = 0;
                                        wall.destroyed = true;
                                    }
                                }
                                break;
                            }

                            if (segmentTunnelledWall(prevX, prevY, bullet.x, bullet.y, walls)) {
                                throw new Error(
                                    `${map.id} tunnel at (${probe.x},${probe.y}) angle ${deg} tick ${tick}`
                                );
                            }

                            if (bullet.age > TANK_BATTLE_CONSTANTS.BULLET_MAX_AGE_TICKS) break;
                        }
                    }
                }
            });
        }
    });

    describe('boundary ricochet matrix', () => {
        const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;

        it('ricochets off the right edge on arena-open', () => {
            const state = createInitialState('tb-open', 'arena-open', makePlayers());
            const bullet: BulletState = {
                id: 'b-edge',
                x: state.arenaWidth - r - 5,
                y: state.arenaHeight / 2,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            };

            const { hitWall } = advanceBulletWithCollisions(
                bullet,
                [],
                state.arenaWidth,
                state.arenaHeight
            );

            expect(hitWall).toBeUndefined();
            expect(bullet.vx).toBeLessThan(0);
            expect(bullet.x + r).toBeLessThanOrEqual(state.arenaWidth);
        });

        it('ricochets off the left edge', () => {
            const state = createInitialState('tb-open', 'arena-open', makePlayers());
            const bullet: BulletState = {
                id: 'b-edge',
                x: r + 5,
                y: state.arenaHeight / 2,
                vx: -TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            };

            advanceBulletWithCollisions(bullet, [], state.arenaWidth, state.arenaHeight);

            expect(bullet.vx).toBeGreaterThan(0);
            expect(bullet.x - r).toBeGreaterThanOrEqual(0);
        });

        it('ricochets off the top edge', () => {
            const state = createInitialState('tb-open', 'arena-open', makePlayers());
            const bullet: BulletState = {
                id: 'b-edge',
                x: state.arenaWidth / 2,
                y: r + 5,
                vx: 0,
                vy: -TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                ownerId: 0,
                age: 1
            };

            advanceBulletWithCollisions(bullet, [], state.arenaWidth, state.arenaHeight);

            expect(bullet.vy).toBeGreaterThan(0);
            expect(bullet.y - r).toBeGreaterThanOrEqual(0);
        });

        it('ricochets off the bottom edge', () => {
            const state = createInitialState('tb-open', 'arena-open', makePlayers());
            const bullet: BulletState = {
                id: 'b-edge',
                x: state.arenaWidth / 2,
                y: state.arenaHeight - r - 5,
                vx: 0,
                vy: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                ownerId: 0,
                age: 1
            };

            advanceBulletWithCollisions(bullet, [], state.arenaWidth, state.arenaHeight);

            expect(bullet.vy).toBeLessThan(0);
            expect(bullet.y + r).toBeLessThanOrEqual(state.arenaHeight);
        });

        it('keeps bullets inside the arena circle inset after a corner bounce', () => {
            const state = createInitialState('tb-open', 'arena-open', makePlayers());
            const bullet: BulletState = {
                id: 'b-corner',
                x: state.arenaWidth - r - 8,
                y: state.arenaHeight - r - 8,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default * 0.7,
                vy: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default * 0.7,
                ownerId: 0,
                age: 1
            };

            advanceBulletWithCollisions(bullet, [], state.arenaWidth, state.arenaHeight);

            expect(
                circleInsideArena(
                    bullet.x,
                    bullet.y,
                    r,
                    state.arenaWidth,
                    state.arenaHeight
                )
            ).toBe(true);
        });
    });
});
