import type { ChatMessage, CharacterSheet } from '../types';
import type { AbilityKey } from './classSavingThrows';
import { primaryAttackAbility } from './dnd5eModifiers';
import type { PlannedRoll, RollPlan } from './resolveRolls';

const ATTACK_VERB_RE =
    /\b(attack|attacks|attacking|swing|swings|swinging|strike|strikes|striking|stab|stabs|stabbing|shoot|shoots|shooting|fire|fires|firing|slash|slashes|slashing|hit|hits|hitting|charge|charges|charging)\b/i;

function nextRollId(existing: PlannedRoll[]): string {
    let max = 0;
    for (const r of existing) {
        const m = /^r(\d+)$/i.exec(r.id);
        if (m) max = Math.max(max, Number.parseInt(m[1]!, 10));
    }
    return `r${max + 1}`;
}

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
