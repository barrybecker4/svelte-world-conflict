import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import type { PositionSnapshot } from 'multiplayer-framework/client';
import { getPlayerColor, getPlayerGlow } from '#lib/game/constants/playerConfigs.js';
import { toroidalCopiesInView } from '#lib/game/simulation/toroidal.js';
import {
    phaserBeamDisplayEndpoints,
    phaserFlashAlpha,
    type PhaserFlashDisplay
} from '#lib/game/simulation/phaserBeam.js';
import { drawShip, drawPlanet, drawPhoton, drawPhaserBeam } from '#lib/game/rendering/drawShip.js';
import { drawStarField, getStarField } from '#lib/game/rendering/starField.js';
import {
    getExplosionShakeOffset,
    isShipExplosionAlive,
    updateAndDrawExplosion,
    type ExplosionEffect
} from '#lib/game/rendering/drawExplosion.js';
import { isPhotonImpactAlive, updateAndDrawPhotonImpact, type ImpactEffect } from '#lib/game/rendering/drawImpact.js';
import { drawHyperspaceEffect, getHyperspaceShipAlpha } from '#lib/game/rendering/drawHyperspace.js';
import { hyperspacePhaseProgress } from '#lib/game/simulation/hyperspace.js';
import {
    collectDamagingPlanetContacts,
    type ShipPlanetContact
} from '#lib/game/simulation/collisions.js';
import { drawPlanetContactSparks } from '#lib/game/rendering/drawPlanetContactSparks.js';
import { resolvePhotonRenderPos, resolveShipRenderPose } from '#lib/client/interpolation/snapshotInterpolation.js';

export interface RenderArenaOptions {
    cameraX: number;
    cameraY: number;
    viewportWidth: number;
    viewportHeight: number;
    zoom?: number;
    localSlotIndex: number | null;
    phaserFlashes?: PhaserFlashDisplay[];
    localPredictedAngle?: number | null;
    now?: number;
    renderPositions?: PositionSnapshot | null;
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
    const zoom = options.zoom ?? 1;
    const worldViewportWidth = viewportWidth / zoom;
    const worldViewportHeight = viewportHeight / zoom;
    const now = options.now ?? performance.now();
    const renderPositions = options.renderPositions ?? null;
    const { worldWidth, worldHeight } = state;
    const refX = cameraX + worldViewportWidth / 2;
    const refY = cameraY + worldViewportHeight / 2;

    const shake = getExplosionShakeOffset(activeExplosions, now);

    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    const stars = getStarField(state.gameId, worldWidth, worldHeight);

    ctx.save();
    ctx.setTransform(zoom, 0, 0, zoom, -cameraX * zoom + shake.x, -cameraY * zoom + shake.y);

    drawStarField(
        ctx,
        stars,
        refX,
        refY,
        cameraX,
        cameraY,
        worldViewportWidth,
        worldViewportHeight,
        worldWidth,
        worldHeight
    );

    for (const planet of state.planets) {
        const margin = planet.radius + 20;
        for (const { x, y } of toroidalCopiesInView(
            planet.x,
            planet.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            margin
        )) {
            drawPlanet(ctx, x, y, planet.radius);
        }
    }

    for (const photon of state.photons) {
        const photonPos = resolvePhotonRenderPos(photon, renderPositions);
        for (const { x, y } of toroidalCopiesInView(
            photonPos.x,
            photonPos.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            20
        )) {
            drawPhoton(ctx, x, y);
        }
    }

    for (const ship of Object.values(state.ships)) {
        if (!ship.alive && ship.respawnTicksRemaining <= 0) continue;
        if (ship.respawnTicksRemaining > 0) continue;

        const isLocal = ship.slotIndex === localSlotIndex;
        const pose = resolveShipRenderPose(ship, ship.slotIndex, renderPositions);
        const displayAngle =
            isLocal && options.localPredictedAngle != null ? options.localPredictedAngle : pose.angle;
        if (ship.isCloaked && !isLocal && ship.hyperspacePhase === null) continue;

        if (ship.hyperspacePhase === 'out') {
            const originX = ship.hyperspaceOriginX ?? pose.x;
            const originY = ship.hyperspaceOriginY ?? pose.y;
            const originAngle = ship.hyperspaceOriginAngle ?? pose.angle;

            const color = getPlayerColor(ship.slotIndex);
            const glow = getPlayerGlow(ship.slotIndex);
            for (const { x, y } of toroidalCopiesInView(
                originX,
                originY,
                worldWidth,
                worldHeight,
                cameraX,
                cameraY,
                worldViewportWidth,
                worldViewportHeight,
                80
            )) {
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
            }
            continue;
        }

        const color = getPlayerColor(ship.slotIndex);
        const glow = getPlayerGlow(ship.slotIndex);

        for (const { x, y } of toroidalCopiesInView(
            pose.x,
            pose.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            80
        )) {
            if (ship.hyperspacePhase === 'in') {
                const progress = hyperspacePhaseProgress(ship);
                drawHyperspaceEffect(ctx, x, y, displayAngle, color, glow, 'in', progress, ship.slotIndex, now);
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
    }

    const planetContacts = collectDamagingPlanetContacts(state);
    const visiblePlanetContacts: ShipPlanetContact[] = [];
    for (const contact of planetContacts) {
        for (const { x, y } of toroidalCopiesInView(
            contact.contactX,
            contact.contactY,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            30
        )) {
            visiblePlanetContacts.push({ ...contact, contactX: x, contactY: y });
        }
    }
    if (visiblePlanetContacts.length > 0) {
        drawPlanetContactSparks(ctx, visiblePlanetContacts, now);
    }

    for (const effect of activeImpacts) {
        for (const { x, y } of toroidalCopiesInView(
            effect.x,
            effect.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            30
        )) {
            updateAndDrawPhotonImpact(ctx, { ...effect, x, y }, now);
        }
    }

    for (const effect of activeExplosions) {
        for (const { x, y } of toroidalCopiesInView(
            effect.x,
            effect.y,
            worldWidth,
            worldHeight,
            cameraX,
            cameraY,
            worldViewportWidth,
            worldViewportHeight,
            80
        )) {
            updateAndDrawExplosion(ctx, { ...effect, x, y }, now);
        }
    }

    if (options.phaserFlashes) {
        for (const f of options.phaserFlashes) {
            const ship = state.ships[f.slotIndex];
            if (!ship || !ship.alive || ship.respawnTicksRemaining > 0) continue;
            const alpha = phaserFlashAlpha(f.startedAt, now);
            if (alpha <= 0) continue;

            // Follow the rendered hull; keep fire-time angle so the flash does not sweep while turning.
            const pose = resolveShipRenderPose(ship, ship.slotIndex, renderPositions);
            const { originX, originY, endX, endY } = phaserBeamDisplayEndpoints(
                { shipX: pose.x, shipY: pose.y, angle: f.angle, beamLength: f.beamLength },
                refX,
                refY,
                worldWidth,
                worldHeight
            );
            drawPhaserBeam(ctx, originX, originY, endX, endY, alpha);
        }
    }

    ctx.restore();

    return {
        remainingExplosions: activeExplosions.filter(e => isShipExplosionAlive(e, now)),
        remainingImpacts: activeImpacts.filter(e => isPhotonImpactAlive(e, now))
    };
}
