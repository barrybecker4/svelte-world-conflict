import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import { NEUTRAL_SHIP_CONTROL } from '$lib/game/constants/shipControl';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameSettings, Player, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { generatePlanets, findRandomSafePosition } from '$lib/game/planets/generatePlanets';

export function createInitialState(
    gameId: string,
    players: Player[],
    settings?: Partial<GameSettings>
): SpaceWarState {
    const cfg = SPACE_WAR_CONSTANTS.CONFIG;
    const gameplaySettings = {
        planetCount: settings?.planetCount ?? cfg.PLANET_COUNT.default,
        worldWidth: settings?.worldWidth ?? cfg.WORLD_WIDTH.default,
        worldHeight: settings?.worldHeight ?? cfg.WORLD_HEIGHT.default,
        gravityMultiplier: settings?.gravityMultiplier ?? cfg.GRAVITY_MULTIPLIER.default,
        phaserRange: settings?.phaserRange ?? cfg.PHASER_RANGE.default,
        shipMaxSpeed: settings?.shipMaxSpeed ?? cfg.SHIP_MAX_SPEED.default,
        shipThrustAccel: settings?.shipThrustAccel ?? cfg.SHIP_THRUST_ACCEL.default,
        respawnDelaySec: settings?.respawnDelaySec ?? cfg.RESPAWN_DELAY_SEC.default,
        matchMinutes: settings?.matchMinutes ?? cfg.MATCH_MINUTES.default
    };

    const width = gameplaySettings.worldWidth;
    const height = gameplaySettings.worldHeight;

    const rngSeed = `sw-${gameId}`;
    const rng = new RandomNumberGenerator(rngSeed);
    const planets = generatePlanets(gameplaySettings.planetCount, width, height, rng);

    const ships: Record<number, ShipState> = {};
    const halfCapacity = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY / 2;

    for (const player of players) {
        const pos = findRandomSafePosition(planets, width, height, rng);
        ships[player.slotIndex] = {
            slotIndex: player.slotIndex,
            x: pos.x,
            y: pos.y,
            angle: rng.next() * Math.PI * 2,
            vx: 0,
            vy: 0,
            weaponEnergy: halfCapacity,
            shieldEnergy: halfCapacity,
            weaponCapacity: halfCapacity,
            shieldCapacity: halfCapacity,
            alive: true,
            invulnerableTicks: 0,
            respawnTicksRemaining: 0,
            isCloaked: false,
            hyperspacePhase: null,
            hyperspaceTicksRemaining: 0,
            hyperspaceOriginX: null,
            hyperspaceOriginY: null,
            hyperspaceOriginAngle: null,
            control: { ...NEUTRAL_SHIP_CONTROL },
            firePhaserPending: false,
            firePhotonPending: false,
            hyperspacePending: false,
            lastImpulseEnergyTick: 0,
            lastCloakEnergyTick: 0
        };
        player.kills = 0;
        player.deaths = 0;
    }

    const rngSaved = rng.getState();

    return {
        gameId,
        phase: 'playing',
        gameplaySettings,
        countdownTicksRemaining: 0,
        matchTicksRemaining: gameplaySettings.matchMinutes * 60 * SPACE_WAR_CONSTANTS.TICK_RATE_HZ,
        worldWidth: width,
        worldHeight: height,
        players,
        ships,
        planets,
        photons: [],
        explosions: [],
        tick: 0,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: rngSaved.seed,
        rngState: rngSaved.state,
        actionSeq: 0
    };
}
