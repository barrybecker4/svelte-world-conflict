import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { advanceBulletWithCollisions, clampTankToArena, separateTankPair } from '$lib/game/simulation/collisions';
import { damageWall } from '$lib/game/simulation/damage';
import { applyTankInput, tryFireBullet, updateTankPosition } from '$lib/game/simulation/tankPhysics';
import type { BulletState, TankBattleState, TankInput, TankState } from '$lib/game/entities/gameTypes';

const RECONCILE_POSITION_THRESHOLD = 10;
const RECONCILE_ANGLE_THRESHOLD = 0.35;
/** Only snap local prediction on large divergence (collision / real desync), not latency drift. */
const HARD_CORRECTION_POSITION = 40;
const HARD_CORRECTION_ANGLE = 1.0;

export function cloneBattleState(state: TankBattleState): TankBattleState {
    // structuredClone fails on Svelte 5 $state proxies; game state is plain JSON data
    return JSON.parse(JSON.stringify(state)) as TankBattleState;
}

export function poseError(
    serverTank: TankState,
    predictedTank: TankState
): { posError: number; angleError: number } {
    return {
        posError: Math.hypot(serverTank.x - predictedTank.x, serverTank.y - predictedTank.y),
        angleError: Math.abs(serverTank.angle - predictedTank.angle)
    };
}

export function shouldBlendPredictedPose(posError: number, angleError: number): boolean {
    return posError < RECONCILE_POSITION_THRESHOLD && angleError < RECONCILE_ANGLE_THRESHOLD;
}

function localBulletsFrom(state: TankBattleState, slotIndex: number): BulletState[] {
    return state.bullets.filter(bullet => bullet.ownerId === slotIndex);
}

/** Display-only: align a just-fired server bullet with the visible turret barrel. */
export function alignBulletToDisplayTurret(bullet: BulletState, tank: TankState): BulletState {
    if (bullet.age > 1) {
        return { ...bullet };
    }

    const speed = Math.hypot(bullet.vx, bullet.vy) || TANK_BATTLE_CONSTANTS.BULLET_SPEED;
    const barrel = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
    const vx = Math.cos(tank.angle) * speed;
    const vy = Math.sin(tank.angle) * speed;

    return {
        ...bullet,
        x: tank.x + Math.cos(tank.angle) * barrel,
        y: tank.y + Math.sin(tank.angle) * barrel,
        vx,
        vy
    };
}

function resolveDisplayBullets(
    predicted: TankBattleState,
    authoritative: TankBattleState,
    displayTank: TankState,
    localSlotIndex: number
): BulletState[] {
    const otherBullets = authoritative.bullets
        .filter(bullet => bullet.ownerId !== localSlotIndex)
        .map(bullet => ({ ...bullet }));

    const predictedLocalBullets = localBulletsFrom(predicted, localSlotIndex);
    if (predictedLocalBullets.length > 0) {
        return [...otherBullets, ...predictedLocalBullets.map(bullet => ({ ...bullet }))];
    }

    const predictedTank = predicted.tanks[localSlotIndex];
    if (!predictedTank?.hasActiveBullet) {
        return otherBullets;
    }

    const serverLocalBullets = localBulletsFrom(authoritative, localSlotIndex);
    return [
        ...otherBullets,
        ...serverLocalBullets.map(bullet => alignBulletToDisplayTurret(bullet, displayTank))
    ];
}

function advancePredictedLocalBullets(predicted: TankBattleState, slotIndex: number): void {
    const remaining: BulletState[] = [];
    const activeWalls = predicted.walls.filter(w => !w.destroyed);

    for (const bullet of predicted.bullets) {
        if (bullet.ownerId !== slotIndex) {
            remaining.push(bullet);
            continue;
        }

        const { hitWall } = advanceBulletWithCollisions(
            bullet,
            activeWalls,
            predicted.arenaWidth,
            predicted.arenaHeight
        );
        bullet.age += 1;

        if (bullet.age > TANK_BATTLE_CONSTANTS.BULLET_MAX_AGE_TICKS || hitWall) {
            const tank = predicted.tanks[slotIndex];
            if (tank) tank.hasActiveBullet = false;
            if (hitWall) {
                const wall = predicted.walls.find(w => w.id === hitWall.id);
                if (wall) damageWall(wall);
            }
            continue;
        }

        remaining.push(bullet);
    }

    predicted.bullets = remaining;
}

export function applyLocalInputPrediction(
    predicted: TankBattleState,
    slotIndex: number,
    input: TankInput,
    _now: number
): void {
    const tank = predicted.tanks[slotIndex];
    if (!tank?.alive || predicted.phase !== 'playing') return;

    tank.input = { ...input };
    if (input.fire) {
        tank.firePressed = true;
    }

    applyTankInput(tank);

    const fireResult = tryFireBullet(tank, predicted.nextBulletId);
    if (fireResult) {
        predicted.bullets.push(fireResult.bullet);
        predicted.nextBulletId = fireResult.nextId;
        tank.hasActiveBullet = true;
    }

    const activeWalls = predicted.walls.filter(w => !w.destroyed);
    const otherTanks = predicted.players
        .map(p => predicted.tanks[p.slotIndex])
        .filter(
            (other): other is TankState =>
                other !== undefined && other.alive && other.slotIndex !== slotIndex
        );
    updateTankPosition(tank, activeWalls, otherTanks, predicted.arenaWidth, predicted.arenaHeight);

    const aliveTanks = predicted.players
        .map(p => predicted.tanks[p.slotIndex])
        .filter((other): other is TankState => other !== undefined && other.alive);
    for (let i = 0; i < aliveTanks.length; i++) {
        for (let j = i + 1; j < aliveTanks.length; j++) {
            separateTankPair(aliveTanks[i], aliveTanks[j]);
        }
    }
    for (const aliveTank of aliveTanks) {
        clampTankToArena(aliveTank, predicted.arenaWidth, predicted.arenaHeight);
    }

    tank.firePressed = false;

    advancePredictedLocalBullets(predicted, slotIndex);
}

/** Authoritative world with local tank pose taken from client prediction. */
export function buildDisplayState(
    predicted: TankBattleState,
    authoritative: TankBattleState,
    localSlotIndex: number | null
): TankBattleState {
    const display = cloneBattleState(authoritative);
    if (localSlotIndex === null) return display;

    const predictedTank = predicted.tanks[localSlotIndex];
    const displayTank = display.tanks[localSlotIndex];
    if (!predictedTank || !displayTank) return display;

    displayTank.x = predictedTank.x;
    displayTank.y = predictedTank.y;
    displayTank.angle = predictedTank.angle;
    displayTank.vx = predictedTank.vx;
    displayTank.vy = predictedTank.vy;

    for (const wall of display.walls) {
        const predictedWall = predicted.walls.find(w => w.id === wall.id);
        if (!predictedWall) continue;
        if (predictedWall.health < wall.health || predictedWall.destroyed !== wall.destroyed) {
            wall.health = predictedWall.health;
            wall.destroyed = predictedWall.destroyed;
        }
    }

    display.bullets = resolveDisplayBullets(predicted, authoritative, displayTank, localSlotIndex);

    return display;
}

/** @deprecated Use buildDisplayState for rendering. */
export function reconcilePredictedState(
    predicted: TankBattleState,
    authoritative: TankBattleState,
    localSlotIndex: number | null
): TankBattleState {
    return buildDisplayState(predicted, authoritative, localSlotIndex);
}

export function resetPredictedFromAuthoritative(authoritative: TankBattleState): TankBattleState {
    return cloneBattleState(authoritative);
}

/** Sync server snapshot into prediction while preserving local pose when still plausible. */
export function mergeAuthoritativeIntoPredicted(
    predicted: TankBattleState,
    authoritative: TankBattleState,
    localSlotIndex: number | null
): TankBattleState {
    const merged = cloneBattleState(authoritative);
    if (localSlotIndex === null) return merged;

    const serverTank = merged.tanks[localSlotIndex];
    const predictedTank = predicted.tanks[localSlotIndex];
    if (!serverTank || !predictedTank) return merged;

    const { posError, angleError } = poseError(serverTank, predictedTank);
    const needsHardCorrection =
        posError > HARD_CORRECTION_POSITION || angleError > HARD_CORRECTION_ANGLE;
    if (!needsHardCorrection) {
        serverTank.x = predictedTank.x;
        serverTank.y = predictedTank.y;
        serverTank.angle = predictedTank.angle;
        serverTank.vx = predictedTank.vx;
        serverTank.vy = predictedTank.vy;
    }

    for (const wall of merged.walls) {
        const predictedWall = predicted.walls.find(w => w.id === wall.id);
        if (!predictedWall) continue;
        if (predictedWall.health < wall.health || predictedWall.destroyed !== wall.destroyed) {
            wall.health = predictedWall.health;
            wall.destroyed = predictedWall.destroyed;
        }
    }

    const serverHasLocalBullet = merged.bullets.some(bullet => bullet.ownerId === localSlotIndex);
    const predictedLocalBullets = localBulletsFrom(predicted, localSlotIndex);
    const serverTankAuth = authoritative.tanks[localSlotIndex];
    const serverShotEnded = !serverHasLocalBullet && !serverTankAuth?.hasActiveBullet;
    const clientShotEnded = !predictedTank.hasActiveBullet;

    merged.bullets = merged.bullets.filter(bullet => bullet.ownerId !== localSlotIndex);

    if (clientShotEnded) {
        serverTank.hasActiveBullet = false;
    } else if (predictedLocalBullets.length > 0) {
        merged.bullets.push(...predictedLocalBullets.map(bullet => ({ ...bullet })));
        serverTank.hasActiveBullet = true;
    } else if (serverShotEnded) {
        serverTank.hasActiveBullet = false;
    } else if (predictedTank.hasActiveBullet && serverHasLocalBullet) {
        merged.bullets.push(
            ...localBulletsFrom(authoritative, localSlotIndex).map(bullet => ({ ...bullet }))
        );
        serverTank.hasActiveBullet = true;
    } else {
        serverTank.hasActiveBullet = false;
    }

    return merged;
}
