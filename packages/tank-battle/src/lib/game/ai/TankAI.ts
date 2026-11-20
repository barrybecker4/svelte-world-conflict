import { DEFAULT_AI_DIFFICULTY, type TankBattleState } from '#lib/game/entities/gameTypes.js';
import { getAiConfig } from './aiDifficultyConfig';
import { getStateRng, persistRngState } from './stateRng';
import { normalizeAngle, dist2d } from 'multiplayer-framework/shared';

export function processTankAI(state: TankBattleState): void {
    const rng = getStateRng(state);

    for (const player of state.players) {
        if (!player.isAI) continue;

        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) continue;

        const config = getAiConfig(player.difficulty ?? DEFAULT_AI_DIFFICULTY);
        tank.control = { steer: 'straight', thrust: 'parked' };

        const enemies = state.players
            .filter(p => p.slotIndex !== player.slotIndex)
            .map(p => state.tanks[p.slotIndex])
            .filter(t => t?.alive);

        if (enemies.length === 0) {
            continue;
        }

        const target = enemies.reduce((nearest, t) => {
            const d1 = dist2d(tank, nearest!);
            const d2 = dist2d(tank, t!);
            return d2 < d1 ? t! : nearest!;
        }, enemies[0]!);

        const angleToTarget = Math.atan2(target.y - tank.y, target.x - tank.x);
        const angleDiff = normalizeAngle(angleToTarget - tank.angle);

        if (Math.abs(angleDiff) > config.aimThreshold) {
            tank.control.steer = angleDiff > 0 ? 'right' : 'left';
        } else if (rng.chance(config.thrustChance)) {
            tank.control.thrust = 'forwards';
        }

        if (Math.abs(angleDiff) < config.fireThreshold && rng.chance(config.fireChance)) {
            tank.firePending = true;
        }

        if (player.difficulty === 'easy' && rng.chance(0.05)) {
            tank.control.steer =
                tank.control.steer === 'left' ? 'right' : tank.control.steer === 'right' ? 'left' : 'straight';
        }
    }

    persistRngState(state, rng);
}
