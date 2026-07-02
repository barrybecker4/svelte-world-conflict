import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import { getPlayerColor, getPlayerGlow } from '$lib/game/constants/playerConfigs';
import { getWrapOffsets } from '$lib/client/camera/viewport';
import { drawShip, drawPlanet, drawPhoton, drawPhaserBeam } from '$lib/game/rendering/drawShip';
import { drawStarField, getStarField } from '$lib/game/rendering/starField';
import {
    getExplosionShakeOffset,
    isShipExplosionAlive,
    updateAndDrawExplosion,
    type ExplosionEffect
} from '$lib/game/rendering/drawExplosion';
import {
    isPhotonImpactAlive,
    updateAndDrawPhotonImpact,
    type ImpactEffect
} from '$lib/game/rendering/drawImpact';

export interface RenderArenaOptions {
    cameraX: number;
    cameraY: number;
    viewportWidth: number;
    viewportHeight: number;
    localSlotIndex: number | null;
    phaserFlash?: { x: number; y: number; angle: number; range: number; alpha: number } | null;
    now?: number;
}

export interface RenderArenaFrameResult {
    remainingExplosions: ExplosionEffect[];
    remainingImpacts: ImpactEffect[];
}

export function renderArenaFrame(
    ctx: CanvasRenderingContext2D,
    state: SpaceWarState,
    options: RenderArenaOptions,
    activeExplosions: ExplosionEffect[] = [],
    activeImpacts: ImpactEffect[] = []
): RenderArenaFrameResult {
    const { cameraX, cameraY, viewportWidth, viewportHeight, localSlotIndex } = options;
    const now = options.now ?? performance.now();
    const offsets = getWrapOffsets(
        cameraX,
        cameraY,
        state.worldWidth,
        state.worldHeight,
        viewportWidth,
        viewportHeight
    );

    const shake = getExplosionShakeOffset(activeExplosions, now);

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    const stars = getStarField(state.gameId, state.worldWidth, state.worldHeight);

    ctx.save();
    ctx.translate(-cameraX + shake.x, -cameraY + shake.y);

    drawStarField(ctx, stars, cameraX, cameraY, viewportWidth, viewportHeight, offsets);

    for (const offset of offsets) {
        ctx.save();
        ctx.translate(offset.ox, offset.oy);

        for (const planet of state.planets) {
            if (!isVisible(planet.x, planet.y, cameraX, cameraY, viewportWidth, viewportHeight, offset, 120)) {
                continue;
            }
            drawPlanet(ctx, planet.x, planet.y, planet.radius);
        }

        for (const photon of state.photons) {
            if (!isVisible(photon.x, photon.y, cameraX, cameraY, viewportWidth, viewportHeight, offset, 20)) {
                continue;
            }
            drawPhoton(ctx, photon.x, photon.y);
        }

        for (const ship of Object.values(state.ships)) {
            if (!ship.alive && ship.respawnTicksRemaining <= 0) continue;
            if (ship.respawnTicksRemaining > 0) continue;
            if (ship.hyperspacePhase === 'out') continue;

            const isLocal = ship.slotIndex === localSlotIndex;
            if (ship.isCloaked && !isLocal) continue;

            if (!isVisible(ship.x, ship.y, cameraX, cameraY, viewportWidth, viewportHeight, offset, 30)) {
                continue;
            }

            const color = getPlayerColor(ship.slotIndex);
            const glow = getPlayerGlow(ship.slotIndex);
            drawShip(ctx, ship, color, glow, {
                ghosted: ship.isCloaked && isLocal,
                localPlayer: isLocal
            });
        }

        for (const effect of activeImpacts) {
            if (!isVisible(effect.x, effect.y, cameraX, cameraY, viewportWidth, viewportHeight, offset, 30)) {
                continue;
            }
            updateAndDrawPhotonImpact(ctx, effect, now);
        }

        for (const effect of activeExplosions) {
            if (!isVisible(effect.x, effect.y, cameraX, cameraY, viewportWidth, viewportHeight, offset, 80)) {
                continue;
            }
            updateAndDrawExplosion(ctx, effect, now);
        }

        ctx.restore();
    }

    if (options.phaserFlash) {
        const f = options.phaserFlash;
        const endX = f.x + Math.cos(f.angle) * f.range;
        const endY = f.y + Math.sin(f.angle) * f.range;
        drawPhaserBeam(ctx, f.x, f.y, endX, endY, f.alpha);
    }

    ctx.restore();

    return {
        remainingExplosions: activeExplosions.filter(e => isShipExplosionAlive(e, now)),
        remainingImpacts: activeImpacts.filter(e => isPhotonImpactAlive(e, now))
    };
}

function isVisible(
    x: number,
    y: number,
    cameraX: number,
    cameraY: number,
    vw: number,
    vh: number,
    offset: { ox: number; oy: number },
    margin: number
): boolean {
    const sx = x + offset.ox;
    const sy = y + offset.oy;
    return sx >= cameraX - margin && sx <= cameraX + vw + margin && sy >= cameraY - margin && sy <= cameraY + vh + margin;
}
