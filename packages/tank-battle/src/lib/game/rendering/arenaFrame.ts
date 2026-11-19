import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerGlow } from '#lib/game/constants/playerConfigs.js';
import type { PositionSnapshot } from '#lib/client/interpolation/snapshotInterpolation.js';
import { resolveBulletRenderPos, resolveTankRenderPose } from '#lib/client/interpolation/snapshotInterpolation.js';
import { drawBullet } from '#lib/game/rendering/drawBullet.js';
import { drawTank } from '#lib/game/rendering/drawTank.js';
import {
    getExplosionShakeOffset,
    updateAndDrawExplosion,
    type ExplosionEffect
} from '#lib/game/rendering/drawExplosion.js';
import { updateAndDrawImpact, type ImpactEffect } from '#lib/game/rendering/drawImpact.js';
import { getTankDamageLevel } from '#lib/game/rendering/tankDamageLevel.js';
import { healthBarColor } from '#lib/game/rendering/healthBarColor.js';
import { wallFillStyle, wallStrokeStyle } from '#lib/game/rendering/wallStyles.js';

function drawArenaGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
    ctx.lineWidth = 1;
    const step = TANK_BATTLE_CONSTANTS.TILE_SIZE;
    for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }
}

function drawTankHealthBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    health: number,
    maxHealth: number
): void {
    const barW = 20;
    const barH = 2;
    const pct = health / maxHealth;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x - barW / 2, y, barW, barH);
    ctx.fillStyle = healthBarColor(pct);
    ctx.fillRect(x - barW / 2, y, barW * pct, barH);
}

export interface RenderArenaFrameResult {
    remainingExplosions: ExplosionEffect[];
    remainingImpacts: ImpactEffect[];
}

export function renderArenaFrame(
    ctx: CanvasRenderingContext2D,
    gameState: TankBattleState,
    activeExplosions: ExplosionEffect[],
    activeImpacts: ImpactEffect[],
    countdownText: string,
    now: number,
    renderPositions: PositionSnapshot | null = null
): RenderArenaFrameResult {
    const w = gameState.arenaWidth;
    const h = gameState.arenaHeight;

    const shake = getExplosionShakeOffset(activeExplosions, now);
    ctx.save();
    ctx.translate(shake.x, shake.y);

    ctx.fillStyle = '#0a0f1a';
    ctx.fillRect(-shake.x, -shake.y, w, h);

    drawArenaGrid(ctx, w, h);

    for (const wall of gameState.walls) {
        if (wall.destroyed) continue;
        const healthPct = wall.health / wall.maxHealth;
        ctx.fillStyle = wallFillStyle(healthPct);
        ctx.strokeStyle = wallStrokeStyle(healthPct);
        ctx.lineWidth = 1;
        ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
        ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.width - 1, wall.height - 1);
    }

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(34, 211, 238, 0.5)';
    ctx.shadowBlur = 8;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.shadowBlur = 0;

    for (const bullet of gameState.bullets) {
        const { x, y } = resolveBulletRenderPos(bullet, renderPositions);
        const interpolated = renderPositions?.projectiles.find(p => p.id === bullet.id);
        const vx = interpolated?.vx ?? bullet.vx;
        const vy = interpolated?.vy ?? bullet.vy;
        drawBullet(ctx, x, y, vx, vy, {
            authX: bullet.x,
            authY: bullet.y,
            age: bullet.age
        });
    }

    const remainingExplosions: ExplosionEffect[] = [];
    for (const explosion of activeExplosions) {
        if (updateAndDrawExplosion(ctx, explosion, now)) {
            remainingExplosions.push(explosion);
        }
    }

    for (const player of gameState.players) {
        const tank = gameState.tanks[player.slotIndex];
        if (!tank?.alive) continue;
        const pose = resolveTankRenderPose(tank, player.slotIndex, renderPositions);
        const damageLevel = getTankDamageLevel(tank.health, tank.maxHealth);
        drawTank(ctx, pose.x, pose.y, pose.angle, player.color, getPlayerGlow(player.slotIndex), damageLevel, now);
        drawTankHealthBar(ctx, pose.x, pose.y - 20, tank.health, tank.maxHealth);
    }

    const remainingImpacts: ImpactEffect[] = [];
    for (const impact of activeImpacts) {
        if (updateAndDrawImpact(ctx, impact, now)) {
            remainingImpacts.push(impact);
        }
    }

    if (countdownText) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, w, h);
        ctx.font = 'bold 72px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#22d3ee';
        ctx.shadowColor = 'rgba(34, 211, 238, 0.8)';
        ctx.shadowBlur = 20;
        ctx.fillText(countdownText, w / 2, h / 2);
        ctx.shadowBlur = 0;
    }

    ctx.restore();

    return { remainingExplosions, remainingImpacts };
}
