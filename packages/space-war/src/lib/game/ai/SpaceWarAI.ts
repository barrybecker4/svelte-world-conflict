import type { ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { getAiConfig } from '$lib/game/ai/aiDifficultyConfig';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import { wrappedDelta } from '$lib/game/simulation/toroidal';

function normalizeAngle(angle: number): number {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
}

function findNearestEnemy(state: SpaceWarState, ship: ShipState): ShipState | null {
    let nearest: ShipState | null = null;
    let nearestDist = Infinity;

    for (const other of Object.values(state.ships)) {
        if (other.slotIndex === ship.slotIndex) continue;
        if (!other.alive || other.respawnTicksRemaining > 0) continue;
        if (other.isCloaked) continue;

        const { dist } = wrappedDelta(ship.x, ship.y, other.x, other.y, state.worldWidth, state.worldHeight);
        if (dist < nearestDist) {
            nearestDist = dist;
            nearest = other;
        }
    }
    return nearest;
}

export function processSpaceWarAI(state: SpaceWarState): void {
    const rng = getStateRng(state);

    for (const player of state.players) {
        if (!player.isAI) continue;
        const ship = state.ships[player.slotIndex];
        if (!ship?.alive || ship.respawnTicksRemaining > 0 || ship.hyperspacePhase !== null) continue;

        const config = getAiConfig(player.difficulty ?? 'easy');
        const target = findNearestEnemy(state, ship);
        if (!target) {
            ship.control = { rotate: 'straight', thrust: false, cloak: false, shiftEnergy: 'none' };
            continue;
        }

        const { dx, dy, dist } = wrappedDelta(
            ship.x,
            ship.y,
            target.x,
            target.y,
            state.worldWidth,
            state.worldHeight
        );
        const targetAngle = Math.atan2(dy, dx);
        let angleDiff = normalizeAngle(targetAngle - ship.angle);

        if (rng.next() < 0.05 && player.difficulty === 'easy') {
            angleDiff = -angleDiff;
        }

        if (angleDiff > config.aimThreshold) {
            ship.control.rotate = 'right';
        } else if (angleDiff < -config.aimThreshold) {
            ship.control.rotate = 'left';
        } else {
            ship.control.rotate = 'straight';
        }

        ship.control.thrust = dist > config.preferredRange && rng.next() < config.thrustChance;
        ship.control.cloak = false;
        ship.control.shiftEnergy = ship.shieldEnergy < 20 ? 'toShield' : 'none';

        if (Math.abs(angleDiff) < config.fireThreshold) {
            if (dist < state.gameplaySettings.phaserRange && rng.next() < config.phaserChance) {
                ship.firePhaserPending = true;
            }
            if (rng.next() < config.photonChance) {
                ship.firePhotonPending = true;
            }
        }

        if (ship.shieldEnergy < 10 && rng.next() < config.hyperspaceChance) {
            ship.hyperspacePending = true;
        }
    }

    persistRngState(state, rng);
}
