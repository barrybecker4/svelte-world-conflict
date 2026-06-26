import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';
import {
    advanceBulletWithCollisions,
    bulletHitsTankThisTick,
    clampTankToArena,
    separateTankPair
} from './collisions';
import { damageTank, damageWall } from './damage';
import { applyTankInput, tryFireBullet, updateTankPosition } from './tankPhysics';
import { checkWinCondition } from './winCondition';

export function advancePhase(state: TankBattleState): void {
    if (state.phase === 'countdown') {
        if (state.countdownTicksRemaining > 0) {
            state.countdownTicksRemaining--;
        }
        if (state.countdownTicksRemaining <= 0) {
            state.phase = 'playing';
        }
    }
}

export function simulateTick(state: TankBattleState): void {
    advancePhase(state);

    if (state.phase === 'finished') return;

    const canMove = state.phase === 'playing';
    const activeWalls = state.walls.filter(w => !w.destroyed);
    const tankStartPositions = new Map<number, { x: number; y: number }>();

    for (const player of state.players) {
        const tank = state.tanks[player.slotIndex];
        if (tank) {
            tankStartPositions.set(player.slotIndex, { x: tank.x, y: tank.y });
        }
    }

    const { bulletDamage, tankSpeed, bulletSpeed } = state.gameplaySettings;
    const reverseSpeed = tankSpeed * 0.625;

    for (const player of state.players) {
        const tank = state.tanks[player.slotIndex];
        if (!tank || !tank.alive) continue;

        if (tank.fireCooldownRemaining > 0) {
            tank.fireCooldownRemaining--;
        }

        if (canMove) {
            applyTankInput(tank, tankSpeed, reverseSpeed);

            const fireResult = tryFireBullet(tank, state.nextBulletId, bulletSpeed);
            if (fireResult) {
                state.bullets.push(fireResult.bullet);
                state.nextBulletId = fireResult.nextId;
                tank.hasActiveBullet = true;
            }

            const otherTanks = state.players
                .map(p => state.tanks[p.slotIndex])
                .filter(
                    (other): other is TankState =>
                        other !== undefined && other.alive && other.slotIndex !== tank.slotIndex
                );
            updateTankPosition(tank, activeWalls, otherTanks, state.arenaWidth, state.arenaHeight);
        }

        tank.firePressed = false;
    }

    if (canMove) {
        const aliveTanks = state.players
            .map(p => state.tanks[p.slotIndex])
            .filter((t): t is TankState => t !== undefined && t.alive);
        for (let i = 0; i < aliveTanks.length; i++) {
            for (let j = i + 1; j < aliveTanks.length; j++) {
                separateTankPair(aliveTanks[i], aliveTanks[j]);
            }
        }
        for (const tank of aliveTanks) {
            clampTankToArena(tank, state.arenaWidth, state.arenaHeight);
        }
    }

    if (!canMove) {
        state.tick++;
        return;
    }

    const remainingBullets: typeof state.bullets = [];

    for (const bullet of state.bullets) {
        const bulletStartX = bullet.x;
        const bulletStartY = bullet.y;
        const { hitWall } = advanceBulletWithCollisions(
            bullet,
            activeWalls,
            state.arenaWidth,
            state.arenaHeight
        );
        bullet.age++;

        if (bullet.age > TANK_BATTLE_CONSTANTS.BULLET_MAX_AGE_TICKS) {
            clearBulletOwner(state, bullet.ownerId);
            continue;
        }

        let bulletDestroyed = false;

        if (!bulletDestroyed) {
            for (const player of state.players) {
                const tank = state.tanks[player.slotIndex];
                const tankStart = tankStartPositions.get(player.slotIndex);
                if (
                    !tank ||
                    !tankStart ||
                    !bulletHitsTankThisTick(
                        bullet,
                        tank,
                        bulletStartX,
                        bulletStartY,
                        tankStart.x,
                        tankStart.y
                    )
                ) {
                    continue;
                }

                damageTank(tank, bulletDamage);
                clearBulletOwner(state, bullet.ownerId);
                bulletDestroyed = true;
                break;
            }
        }

        if (!bulletDestroyed && hitWall) {
            const wall = state.walls.find(w => w.id === hitWall.id);
            if (wall) damageWall(wall, bulletDamage);
            clearBulletOwner(state, bullet.ownerId);
            bulletDestroyed = true;
        }

        if (!bulletDestroyed) {
            remainingBullets.push(bullet);
        }
    }

    state.bullets = remainingBullets;
    checkWinCondition(state);

    state.tick++;
}

function clearBulletOwner(state: TankBattleState, ownerId: number): void {
    const tank = state.tanks[ownerId];
    if (tank) {
        tank.hasActiveBullet = false;
    }
}
