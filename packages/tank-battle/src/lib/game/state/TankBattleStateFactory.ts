import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameSettings, Player, TankBattleState, TankInput, TankState } from '$lib/game/entities/gameTypes';
import { buildWallsFromMap, getArenaDimensions, getMapById } from '$lib/game/maps';
import { resolveTankSpawnPositions } from '$lib/game/simulation/collisions';

const defaultInput = (): TankInput => ({
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
});

export function createInitialState(
    gameId: string,
    mapId: string,
    players: Player[],
    settings?: Partial<GameSettings>
): TankBattleState {
    const gs = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS;
    const gameplaySettings = {
        bulletDamage: settings?.bulletDamage ?? gs.BULLET_DAMAGE.default,
        tankSpeed: settings?.tankSpeed ?? gs.TANK_SPEED.default,
        bulletSpeed: settings?.bulletSpeed ?? gs.BULLET_SPEED.default
    };
    const map = getMapById(mapId);
    const { width, height } = getArenaDimensions(map);
    const tanks: Record<number, TankState> = {};

    players.forEach(player => {
        const spawn = map.spawns[player.slotIndex] ?? map.spawns[0]!;
        tanks[player.slotIndex] = {
            slotIndex: player.slotIndex,
            x: spawn.x,
            y: spawn.y,
            angle: spawn.angle,
            vx: 0,
            vy: 0,
            health: TANK_BATTLE_CONSTANTS.TANK_MAX_HP,
            maxHealth: TANK_BATTLE_CONSTANTS.TANK_MAX_HP,
            alive: true,
            input: defaultInput(),
            hasActiveBullet: false,
            fireCooldownRemaining: 0,
            firePressed: false
        };
    });

    const walls = buildWallsFromMap(map);
    resolveTankSpawnPositions(Object.values(tanks), walls, width, height);

    const rngSeed = `tb-${gameId}`;
    const rng = new RandomNumberGenerator(rngSeed);
    const rngSaved = rng.getState();

    return {
        gameId,
        phase: 'countdown',
        gameplaySettings,
        countdownTicksRemaining: TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ,
        mapId: map.id,
        arenaWidth: width,
        arenaHeight: height,
        players,
        tanks,
        walls,
        bullets: [],
        eliminated: [],
        tick: 0,
        nextBulletId: 1,
        rngSeed: rngSaved.seed,
        rngState: rngSaved.state,
        actionSeq: 0
    };
}
