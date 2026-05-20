import type { ChatMessage, CharacterSheet } from '../types';
import { primaryAttackAbility } from './dnd5eModifiers';
import { abilityModifier } from './dnd5eModifiers';
import type { PlannedRoll, RollPlan } from './resolveRolls';

/** Max fair rolls per beat — only direct player action resolution, not speculative combat. */
export const MAX_ON_DEMAND_ROLLS = 4;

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

function defaultMeleeDamageExpression(sheet: CharacterSheet): string {
    const mod = abilityModifier(sheet.abilities[primaryAttackAbility(sheet.class)]);
    const bonus = mod > 0 ? `+${mod}` : mod < 0 ? String(mod) : '';
    return `1d8${bonus}`;
}

/**
 * Fair rolls only when a seated PC posts an in-fiction Action that clearly attacks.
 * No roll-plan LLM, no enemy routine, no OOC/meta beats.
 */
export function deriveOnDemandRolls(
    userBatch: ChatMessage[],
    sheets: Record<string, CharacterSheet>
): RollPlan {
    if (userBatch.length === 0 || userBatch.every((m) => m.kind === 'ooc')) {
        return { rolls: [] };
    }

    const rolls: PlannedRoll[] = [];

    for (const msg of userBatch) {
        if (rolls.length >= MAX_ON_DEMAND_ROLLS) break;
        if (msg.authorSlot === 'DM') continue;
        if (msg.kind !== 'action') continue;
        if (!ATTACK_VERB_RE.test(msg.text)) continue;

        const sheetId = String(msg.authorSlot);
        const sheet = sheets[sheetId];
        if (!sheet) continue;

        const attackId = nextRollId(rolls);
        rolls.push({
            id: attackId,
            label: `${sheet.name} attack`,
            kind: 'attack',
            sheetId,
            ability: primaryAttackAbility(sheet.class),
            vsAc: 13
        });

        if (rolls.length >= MAX_ON_DEMAND_ROLLS) break;
        rolls.push({
            id: nextRollId(rolls),
            label: `${sheet.name} damage`,
            kind: 'damage',
            expression: defaultMeleeDamageExpression(sheet),
            onlyIfRollId: attackId
        });
    }

    return { rolls: rolls.slice(0, MAX_ON_DEMAND_ROLLS) };
}

export function shouldPlanRollsForBatch(userBatch: ChatMessage[]): boolean {
    if (userBatch.length === 0 || userBatch.every((m) => m.kind === 'ooc')) return false;
    return userBatch.some(
        (m) => m.kind === 'action' && typeof m.authorSlot === 'number' && ATTACK_VERB_RE.test(m.text)
    );
}
