import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import { reduceSpaceWar } from '#lib/game/actions/reduce.js';
import { destroyShip, tryFirePhaser } from '#lib/game/simulation/combat.js';
import { createInitialState } from '#lib/game/state/SpaceWarStateFactory.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function makePlayers(): Player[] {
    return [
        { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 },
        { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, kills: 0, deaths: 0 }
    ];
}

function tickUntilRespawned(state: ReturnType<typeof createInitialState>, slotIndex: number): void {
    const ship = state.ships[slotIndex]!;
    let guard = 0;
    while ((!ship.alive || ship.respawnTicksRemaining > 0) && guard < 10_000) {
        reduceSpaceWar(state, { type: 'tickFrame' });
        guard++;
    }
}

describe('respawn control reset', () => {
    it('clears sticky thrust/cloak so a respawned ship is controllable and can fire', () => {
        const state = createInitialState('sw-respawn', makePlayers(), { respawnDelaySec: 2, planetCount: 0 });
        state.phase = 'playing';
        const ship = state.ships[0]!;

        ship.control = {
            rotate: 'left',
            thrust: true,
            cloak: true,
            shiftEnergy: 'toWeapon'
        };
        ship.isCloaked = true;
        ship.firePhaserPending = true;
        ship.firePhotonPending = true;
        ship.hyperspacePending = true;

        destroyShip(state, 0);
        expect(ship.alive).toBe(false);
        expect(ship.control).toEqual(NEUTRAL_SHIP_CONTROL);

        // Inputs while dead are ignored and must not re-stick after respawn.
        reduceSpaceWar(state, { type: 'thrust', slotIndex: 0, active: true });
        reduceSpaceWar(state, { type: 'cloak', slotIndex: 0, active: true });
        expect(ship.control).toEqual(NEUTRAL_SHIP_CONTROL);

        tickUntilRespawned(state, 0);

        expect(ship.alive).toBe(true);
        expect(ship.respawnTicksRemaining).toBe(0);
        expect(ship.control).toEqual(NEUTRAL_SHIP_CONTROL);
        expect(ship.isCloaked).toBe(false);
        expect(ship.firePhaserPending).toBe(false);
        expect(ship.firePhotonPending).toBe(false);
        expect(ship.hyperspacePending).toBe(false);

        const energyBefore = ship.weaponEnergy;
        tryFirePhaser(state, ship);
        expect(ship.weaponEnergy).toBe(energyBefore - SPACE_WAR_CONSTANTS.PHASER_ENERGY_COST);
    });

    it('accepts new thrust after respawn when prior thrust was sticky', () => {
        const state = createInitialState('sw-respawn-2', makePlayers(), { respawnDelaySec: 2, planetCount: 0 });
        state.phase = 'playing';
        const ship = state.ships[0]!;
        ship.control.thrust = true;

        destroyShip(state, 0);
        tickUntilRespawned(state, 0);

        expect(ship.control.thrust).toBe(false);
        reduceSpaceWar(state, { type: 'thrust', slotIndex: 0, active: true });
        expect(ship.control.thrust).toBe(true);
    });
});
