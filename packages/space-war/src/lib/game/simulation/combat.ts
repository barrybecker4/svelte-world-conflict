import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { consumeLastAttacker, recordDamageAttacker } from '#lib/game/simulation/collisions.js';
import { computePhaserBeam, isPhotonInBeam } from '#lib/game/simulation/phaserBeam.js';

export function tryFirePhaser(state: SpaceWarState, ship: ShipState): void {
    if (ship.isCloaked) return;
    if (ship.weaponEnergy < SPACE_WAR_CONSTANTS.PHASER_ENERGY_COST) return;

    ship.weaponEnergy -= SPACE_WAR_CONSTANTS.PHASER_ENERGY_COST;
    const damage = SPACE_WAR_CONSTANTS.BASE_PHASER_DAMAGE;
    const beam = computePhaserBeam(state, ship);

    state.photons = state.photons.filter(
        photon => !isPhotonInBeam(ship, photon, beam.beamLength, state.worldWidth, state.worldHeight)
    );

    if (beam.hitShip) {
        applyShieldDamage(beam.hitShip, damage, ship.slotIndex, state);
    }
}

export function tryFirePhoton(state: SpaceWarState, ship: ShipState): void {
    if (ship.isCloaked) return;
    if (ship.weaponEnergy < SPACE_WAR_CONSTANTS.PHOTON_ENERGY_COST) return;

    ship.weaponEnergy -= SPACE_WAR_CONSTANTS.PHOTON_ENERGY_COST;
    const speed = SPACE_WAR_CONSTANTS.PHOTON_SPEED;
    const photon = {
        id: `photon-${state.nextPhotonId++}`,
        x: ship.x + Math.cos(ship.angle) * (SPACE_WAR_CONSTANTS.SHIP_RADIUS + 4),
        y: ship.y + Math.sin(ship.angle) * (SPACE_WAR_CONSTANTS.SHIP_RADIUS + 4),
        vx: ship.vx + Math.cos(ship.angle) * speed,
        vy: ship.vy + Math.sin(ship.angle) * speed,
        ownerId: ship.slotIndex,
        age: 0
    };
    state.photons.push(photon);
}

function applyShieldDamage(ship: ShipState, damage: number, attackerSlot: number, state: SpaceWarState): void {
    if (ship.invulnerableTicks > 0) return;
    ship.shieldEnergy -= damage;
    if (ship.shieldEnergy <= 0) {
        ship.shieldEnergy = 0;
        recordDamageAttacker(ship.slotIndex, attackerSlot);
        destroyShip(state, ship.slotIndex);
    }
}

export function destroyShip(state: SpaceWarState, slotIndex: number): void {
    const ship = state.ships[slotIndex];
    if (!ship || !ship.alive) return;

    ship.alive = false;
    ship.vx = 0;
    ship.vy = 0;
    ship.isCloaked = false;
    ship.hyperspacePhase = null;
    ship.hyperspaceOriginX = null;
    ship.hyperspaceOriginY = null;
    ship.hyperspaceOriginAngle = null;
    ship.control = { ...NEUTRAL_SHIP_CONTROL };
    ship.firePhaserPending = false;
    ship.firePhotonPending = false;
    ship.hyperspacePending = false;
    ship.respawnTicksRemaining = state.gameplaySettings.respawnDelaySec * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;

    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (player) player.deaths++;

    state.explosions.push({
        id: `explosion-${state.nextExplosionId++}`,
        x: ship.x,
        y: ship.y,
        ticksRemaining: 20
    });

    const killer = consumeLastAttacker(slotIndex);
    if (killer !== null && killer !== slotIndex) {
        const killerPlayer = state.players.find(p => p.slotIndex === killer);
        if (killerPlayer) killerPlayer.kills++;
    }
}

export { applyShieldDamage };
