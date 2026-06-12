import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player, TankBattleState, TankInput, TankState } from '$lib/game/entities/gameTypes';
import { buildWallsFromMap, getArenaDimensions, getMapById } from '$lib/game/maps';

const defaultInput = (): TankInput => ({
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
});

export function createInitialState(gameId: string, mapId: string, players: Player[]): TankBattleState {
    const map = getMapById(mapId);
    const { width, height } = getArenaDimensions(map);
    const now = Date.now();
    const tanks: Record<number, TankState> = {};

    players.forEach((player, index) => {
        const spawn = map.spawns[index] ?? map.spawns[0]!;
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
            firePressed: false
        };
    });

    return {
        gameId,
        phase: 'countdown',
        countdownEndsAt: now + TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * 1000,
        mapId: map.id,
        arenaWidth: width,
        arenaHeight: height,
        players,
        tanks,
        walls: buildWallsFromMap(map),
        bullets: [],
        eliminated: [],
        tick: 0,
        lastTickAt: now,
        nextBulletId: 1
    };
}
