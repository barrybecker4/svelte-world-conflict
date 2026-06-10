import type { ChatMessage, GameDifficulty, GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { isMovementNone } from '../plan/playerBeatPlan';

const ATTACK_INTENT_RE =
    /\b(attack|strike|hit|slash|stab|shoot|fire at|swing|cleave|smash|punch|kick|chop|hack|swipe|fight|kill|slay|defeat|destroy|vanquish)\b/i;

export function slotsWithAttackIntent(
    userBatch: ChatMessage[],
    presentSlots: number[]
): number[] {
    const allowed = new Set(presentSlots);
    const slots: number[] = [];
    const seen = new Set<number>();
    for (const msg of userBatch) {
        if (msg.authorSlot === 'DM') continue;
        if (typeof msg.authorSlot !== 'number') continue;
        if (!allowed.has(msg.authorSlot)) continue;
        const isAttack =
            msg.kind === 'action' ||
            (msg.kind !== 'ooc' && ATTACK_INTENT_RE.test(msg.text));
        if (!isAttack || seen.has(msg.authorSlot)) continue;
        seen.add(msg.authorSlot);
        slots.push(msg.authorSlot);
    }
    return slots;
}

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
