import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import { getPlayerColor, getPlayerGlow } from '$lib/game/constants/playerConfigs';
import { unwrapNearReference, toroidalCopiesInView } from '$lib/game/simulation/toroidal';
import { phaserBeamDisplayEndpoints, type PhaserFlashDisplay } from '$lib/game/simulation/phaserBeam';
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
import {
    drawHyperspaceEffect,
    getHyperspaceShipAlpha
} from '$lib/game/rendering/drawHyperspace';
import { hyperspacePhaseProgress } from '$lib/game/simulation/hyperspace';
import { collectDamagingPlanetContacts } from '$lib/game/simulation/collisions';
import { drawPlanetContactSparks } from '$lib/game/rendering/drawPlanetContactSparks';

export interface RenderArenaOptions {
    cameraX: number;
    cameraY: number;
    viewportWidth: number;
    viewportHeight: number;
    localSlotIndex: number | null;
    phaserFlashes?: PhaserFlashDisplay[];
    localPredictedAngle?: number | null;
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
    const { worldWidth, worldHeight } = state;
    const refX = cameraX + viewportWidth / 2;
    const refY = cameraY + viewportHeight / 2;

    const shake = getExplosionShakeOffset(activeExplosions, now);

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    const stars = getStarField(state.gameId, worldWidth, worldHeight);

    ctx.save();
    ctx.translate(-cameraX + shake.x, -cameraY + shake.y);

    drawStarField(ctx, stars, refX, refY, cameraX, cameraY, viewportWidth, viewportHeight, worldWidth, worldHeight);

    for (const planet of state.planets) {
        const margin = planet.radius + 20;
        for (const { x, y } of toroidalCopiesInView(
            planet.x,
            planet.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            viewportWidth,
            viewportHeight,
            margin
        )) {
            drawPlanet(ctx, x, y, planet.radius);
        }
    }

    for (const photon of state.photons) {
        const { x, y } = unwrapNearReference(photon.x, photon.y, refX, refY, worldWidth, worldHeight);
        if (!isVisible(x, y, cameraX, cameraY, viewportWidth, viewportHeight, 20)) continue;
        drawPhoton(ctx, x, y);
    }

    for (const ship of Object.values(state.ships)) {
        if (!ship.alive && ship.respawnTicksRemaining <= 0) continue;
        if (ship.respawnTicksRemaining > 0) continue;

        const isLocal = ship.slotIndex === localSlotIndex;
        const displayAngle =
            isLocal && options.localPredictedAngle != null ? options.localPredictedAngle : ship.angle;
        if (ship.isCloaked && !isLocal && ship.hyperspacePhase === null) continue;

        if (ship.hyperspacePhase === 'out') {
            const originX = ship.hyperspaceOriginX ?? ship.x;
            const originY = ship.hyperspaceOriginY ?? ship.y;
            const originAngle = ship.hyperspaceOriginAngle ?? ship.angle;
            const { x, y } = unwrapNearReference(originX, originY, refX, refY, worldWidth, worldHeight);
            if (!isVisible(x, y, cameraX, cameraY, viewportWidth, viewportHeight, 80)) continue;

            const color = getPlayerColor(ship.slotIndex);
            const glow = getPlayerGlow(ship.slotIndex);
            drawHyperspaceEffect(
                ctx,
                x,
                y,
                originAngle,
                color,
                glow,
                'out',
                hyperspacePhaseProgress(ship),
                ship.slotIndex,
                now
            );
            continue;
        }

        const { x, y } = unwrapNearReference(ship.x, ship.y, refX, refY, worldWidth, worldHeight);
        if (!isVisible(x, y, cameraX, cameraY, viewportWidth, viewportHeight, 80)) continue;

        const color = getPlayerColor(ship.slotIndex);
        const glow = getPlayerGlow(ship.slotIndex);

        if (ship.hyperspacePhase === 'in') {
            const progress = hyperspacePhaseProgress(ship);
            drawHyperspaceEffect(
                ctx,
                x,
                y,
                displayAngle,
                color,
                glow,
                'in',
                progress,
                ship.slotIndex,
                now
            );
            const shipAlpha = getHyperspaceShipAlpha('in', progress);
            if (shipAlpha > 0.02) {
                drawShip(ctx, { ...ship, x, y, angle: displayAngle }, color, glow, {
                    ghosted: ship.isCloaked && isLocal,
                    localPlayer: isLocal,
                    alpha: shipAlpha
                });
            }
            continue;
        }

        drawShip(ctx, { ...ship, x, y, angle: displayAngle }, color, glow, {
            ghosted: ship.isCloaked && isLocal,
            localPlayer: isLocal
        });
    }

    const planetContacts = collectDamagingPlanetContacts(state)
        .map(contact => {
            const { x, y } = unwrapNearReference(
                contact.contactX,
                contact.contactY,
                refX,
                refY,
                worldWidth,
                worldHeight
            );
            return { ...contact, contactX: x, contactY: y };
        })
        .filter(contact =>
            isVisible(contact.contactX, contact.contactY, cameraX, cameraY, viewportWidth, viewportHeight, 30)
        );
    if (planetContacts.length > 0) {
        drawPlanetContactSparks(ctx, planetContacts, now);
    }

    for (const effect of activeImpacts) {
        const { x, y } = unwrapNearReference(effect.x, effect.y, refX, refY, worldWidth, worldHeight);
        if (!isVisible(x, y, cameraX, cameraY, viewportWidth, viewportHeight, 30)) continue;
        updateAndDrawPhotonImpact(ctx, { ...effect, x, y }, now);
    }

    for (const effect of activeExplosions) {
        const { x, y } = unwrapNearReference(effect.x, effect.y, refX, refY, worldWidth, worldHeight);
        if (!isVisible(x, y, cameraX, cameraY, viewportWidth, viewportHeight, 80)) continue;
        updateAndDrawExplosion(ctx, { ...effect, x, y }, now);
    }

    if (options.phaserFlashes) {
        for (const f of options.phaserFlashes) {
            const ship = state.ships[f.slotIndex];
            if (!ship || !ship.alive || ship.respawnTicksRemaining > 0) continue;

            const isLocal = f.slotIndex === localSlotIndex;
            const angle =
                isLocal && options.localPredictedAngle != null
                    ? options.localPredictedAngle
                    : ship.angle;

            const { originX, originY, endX, endY } = phaserBeamDisplayEndpoints(
                { shipX: ship.x, shipY: ship.y, angle, beamLength: f.beamLength },
                refX,
                refY,
                worldWidth,
                worldHeight
            );
            drawPhaserBeam(ctx, originX, originY, endX, endY, f.alpha);
        }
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
    margin: number
): boolean {
    return x >= cameraX - margin && x <= cameraX + vw + margin && y >= cameraY - margin && y <= cameraY + vh + margin;
}
