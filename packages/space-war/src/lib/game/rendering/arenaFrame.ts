import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import { getPlayerColor, getPlayerGlow } from '$lib/game/constants/playerConfigs';
import { getWrapOffsets } from '$lib/client/camera/viewport';
import { drawShip, drawPlanet, drawPhoton, drawExplosion, drawPhaserBeam } from '$lib/game/rendering/drawShip';
import { drawStarField, getStarField } from '$lib/game/rendering/starField';

export interface RenderArenaOptions {
    cameraX: number;
    cameraY: number;
    viewportWidth: number;
    viewportHeight: number;
    localSlotIndex: number | null;
    phaserFlash?: { x: number; y: number; angle: number; range: number; alpha: number } | null;
}

export function renderArenaFrame(
    ctx: CanvasRenderingContext2D,
    state: SpaceWarState,
    options: RenderArenaOptions
): void {
    const { cameraX, cameraY, viewportWidth, viewportHeight, localSlotIndex } = options;
    const offsets = getWrapOffsets(
        cameraX,
        cameraY,
        state.worldWidth,
        state.worldHeight,
        viewportWidth,
        viewportHeight
    );

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    const stars = getStarField(state.gameId, state.worldWidth, state.worldHeight);

    ctx.save();
    ctx.translate(-cameraX, -cameraY);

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

        for (const explosion of state.explosions) {
            const progress = 1 - explosion.ticksRemaining / 20;
            drawExplosion(ctx, explosion.x, explosion.y, progress);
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

        ctx.restore();
    }

    if (options.phaserFlash) {
        const f = options.phaserFlash;
        const endX = f.x + Math.cos(f.angle) * f.range;
        const endY = f.y + Math.sin(f.angle) * f.range;
        drawPhaserBeam(ctx, f.x, f.y, endX, endY, f.alpha);
    }

    ctx.restore();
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
