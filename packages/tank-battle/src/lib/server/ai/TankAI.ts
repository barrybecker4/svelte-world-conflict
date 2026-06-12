import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { getAiConfig } from './aiDifficultyConfig';

export function processTankAI(state: TankBattleState, now: number): void {
    for (const player of state.players) {
        if (!player.isAI) continue;

        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) continue;

        const config = getAiConfig(player.difficulty ?? 'easy');
        const input: TankInput = {
            rotateLeft: false,
            rotateRight: false,
            thrustForward: false,
            thrustReverse: false,
            fire: false
        };

        const enemies = state.players
            .filter(p => p.slotIndex !== player.slotIndex)
            .map(p => state.tanks[p.slotIndex])
            .filter(t => t?.alive);

        if (enemies.length === 0) {
            tank.input = input;
            continue;
        }

        const target = enemies.reduce((nearest, t) => {
            const d1 = dist(tank, nearest!);
            const d2 = dist(tank, t!);
            return d2 < d1 ? t! : nearest!;
        }, enemies[0]!);

        const angleToTarget = Math.atan2(target.y - tank.y, target.x - tank.x);
        let angleDiff = normalizeAngle(angleToTarget - tank.angle);

        if (Math.abs(angleDiff) > config.aimThreshold) {
            if (angleDiff > 0) input.rotateRight = true;
            else input.rotateLeft = true;
        } else if (Math.random() < config.thrustChance) {
            input.thrustForward = true;
        }

        if (Math.abs(angleDiff) < config.fireThreshold && Math.random() < config.fireChance) {
            input.fire = true;
            tank.firePressed = true;
        }

        if (player.difficulty === 'easy' && Math.random() < 0.05) {
            input.rotateLeft = !input.rotateLeft;
            input.rotateRight = !input.rotateRight;
        }

        tank.input = input;
    }
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
}

function normalizeAngle(a: number): number {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
}
