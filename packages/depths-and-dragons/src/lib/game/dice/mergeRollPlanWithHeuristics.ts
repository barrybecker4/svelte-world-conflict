import type { ChatMessage, CharacterSheet } from '../types';
import { primaryAttackAbility } from './dnd5eModifiers';
import type { PlannedRoll, RollPlan } from './resolveRolls';
import { ATTACK_VERB_RE, nextRollId } from './rollHeuristics';

function hasAttackForSheet(plan: RollPlan, sheetId: string): boolean {
    return plan.rolls.some(
        (r) => r.kind === 'attack' && r.sheetId === sheetId
    );
}

export function mergeRollPlanWithHeuristics(
    plan: RollPlan,
    userBatch: ChatMessage[],
    sheets: Record<string, CharacterSheet>
): RollPlan {
    const rolls = [...plan.rolls];
    for (const msg of userBatch) {
        if (msg.authorSlot === 'DM') continue;
        if (msg.kind !== 'action') continue;
        if (!ATTACK_VERB_RE.test(msg.text)) continue;
        const sheetId = String(msg.authorSlot);
        if (!sheets[sheetId]) continue;
        if (hasAttackForSheet({ rolls }, sheetId)) continue;
        const sheet = sheets[sheetId]!;
        const ability = primaryAttackAbility(sheet.class);
        rolls.push({
            id: nextRollId(rolls),
            label: `${sheet.name} attack`,
            kind: 'attack',
            sheetId,
            ability,
            vsAc: 13
        });
    }
    return { rolls };
}
