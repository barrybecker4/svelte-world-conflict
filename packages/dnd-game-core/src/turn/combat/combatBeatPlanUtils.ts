import type { GameDifficulty } from '../../game/types';
import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { isMovementNone } from '../plan/playerBeatPlan';

export function isLikelyFleeingBeat(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): boolean {
    if (isMovementNone(beatPlan.movement)) return false;
    const movement = beatPlan.movement;
    if ('levelTransition' in movement && movement.levelTransition) return true;
    const currentRoom = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
    if (!currentRoom) return false;
    return (
        'destinationRoomId' in movement &&
        Boolean(movement.destinationRoomId) &&
        movement.destinationRoomId !== currentRoom
    );
}

export function enemyAttackDamagePairs(beatPlan: PlayerBeatPlan): number {
    const attacks = beatPlan.rolls.filter(
        (r) =>
            r.kind === 'attack' &&
            (r.sheetId == null || r.sheetId === '') &&
            r.vsAc != null &&
            (r.id.startsWith('srv-en-') ||
                beatPlan.rolls.some(
                    (d) =>
                        d.kind === 'damage' &&
                        d.onlyIfRollId === r.id &&
                        d.sheetId != null &&
                        d.sheetId !== ''
                ))
    );
    let pairs = 0;
    for (const attack of attacks) {
        const hasPcDamage = beatPlan.rolls.some(
            (r) =>
                r.kind === 'damage' &&
                r.onlyIfRollId === attack.id &&
                r.sheetId != null &&
                r.sheetId !== ''
        );
        if (hasPcDamage) pairs++;
    }
    return pairs;
}

export function pcAttackRollCount(beatPlan: PlayerBeatPlan): number {
    return beatPlan.rolls.filter(
        (r) => r.kind === 'attack' && r.sheetId != null && r.sheetId !== ''
    ).length;
}

export function requiredEnemyAttackPairs(
    activeMonsterCount: number,
    difficulty: GameDifficulty
): number {
    if (activeMonsterCount === 0) return 0;
    if (difficulty === 'hard') {
        return Math.max(1, Math.min(activeMonsterCount, Math.ceil(activeMonsterCount / 2) + 1));
    }
    if (difficulty === 'medium') {
        return activeMonsterCount >= 3 ? 2 : 1;
    }
    // Easy still needs at least one enemy attack+damage pair so SERVER ROLLS and pc_damage_sync apply.
    return 1;
}

export function pcAttackRollIds(beatPlan: PlayerBeatPlan): Set<string> {
    return new Set(
        beatPlan.rolls
            .filter((r) => r.kind === 'attack' && r.sheetId != null && r.sheetId !== '')
            .map((r) => r.id)
    );
}
