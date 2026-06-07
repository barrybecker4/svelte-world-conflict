import type { CharacterSheet } from '../types';
import type { AbilityKey } from './classSavingThrows';
import { createRng, MAX_ROLLS_PER_TURN, rollDie, rollDiceExpression } from './dice';
import { modifierForRoll } from './dnd5eModifiers';

export type RollKind = 'attack' | 'save' | 'check' | 'damage';

export interface PlannedRoll {
    id: string;
    label: string;
    kind: RollKind;
    sheetId?: string;
    ability?: AbilityKey;
    modifier?: number;
    vsAc?: number;
    dc?: number;
    expression?: string;
    onlyIfRollId?: string;
}

export interface RollPlan {
    rolls: PlannedRoll[];
}

export interface ResolvedRoll {
    id: string;
    label: string;
    kind: RollKind;
    natural?: number;
    modifier: number;
    total: number;
    expression?: string;
    success?: boolean;
    hit?: boolean;
    skipped?: boolean;
}

export interface ResolveRollsContext {
    sheets: Record<string, CharacterSheet>;
    rng?: () => number;
}

function sheetModifier(
    sheet: CharacterSheet | undefined,
    roll: PlannedRoll
): number {
    if (sheet && roll.kind !== 'damage') {
        return modifierForRoll(
            sheet,
            roll.kind === 'attack' ? 'attack' : roll.kind === 'save' ? 'save' : 'check',
            roll.ability
        );
    }
    if (roll.modifier !== undefined) return roll.modifier;
    return 0;
}

function resolveAttack(roll: PlannedRoll, sheet: CharacterSheet | undefined, rng: () => number): ResolvedRoll {
    const natural = rollDie(20, rng);
    const modifier = sheetModifier(sheet, roll);
    const total = natural + modifier;
    const vsAc = roll.vsAc;
    let hit: boolean | undefined;
    if (vsAc !== undefined) {
        hit = total >= vsAc;
    }
    let label = roll.label;
    if (natural === 20) label += ' (nat 20)';
    else if (natural === 1) label += ' (nat 1)';
    return {
        id: roll.id,
        label,
        kind: roll.kind,
        natural,
        modifier,
        total,
        hit,
        success: hit
    };
}

function resolveD20Roll(
    roll: PlannedRoll,
    sheet: CharacterSheet | undefined,
    rng: () => number,
    compare: 'dc' | 'none'
): ResolvedRoll {
    const natural = rollDie(20, rng);
    const modifier = sheetModifier(sheet, roll);
    const total = natural + modifier;
    let success: boolean | undefined;
    if (compare === 'dc' && roll.dc !== undefined) {
        success = total >= roll.dc;
    }
    return {
        id: roll.id,
        label: roll.label,
        kind: roll.kind,
        natural,
        modifier,
        total,
        success
    };
}

function resolveDamage(roll: PlannedRoll, rng: () => number): ResolvedRoll | null {
    const expr = roll.expression?.trim();
    if (!expr) return null;
    const total = rollDiceExpression(expr, rng);
    if (total === null) return null;
    return {
        id: roll.id,
        label: roll.label,
        kind: roll.kind,
        modifier: 0,
        total,
        expression: expr,
        success: true
    };
}

export function resolveRolls(plan: RollPlan, ctx: ResolveRollsContext): ResolvedRoll[] {
    const rng = ctx.rng ?? createRng();
    const rolls = plan.rolls.slice(0, MAX_ROLLS_PER_TURN);
    const resolved: ResolvedRoll[] = [];
    const byId = new Map<string, ResolvedRoll>();

    for (const roll of rolls) {
        if (roll.kind === 'damage') continue;
        const sheet = roll.sheetId ? ctx.sheets[roll.sheetId] : undefined;
        let result: ResolvedRoll;
        if (roll.kind === 'attack') {
            result = resolveAttack(roll, sheet, rng);
        } else {
            result = resolveD20Roll(roll, sheet, rng, roll.dc !== undefined ? 'dc' : 'none');
        }
        resolved.push(result);
        byId.set(roll.id, result);
    }

    for (const roll of rolls) {
        if (roll.kind !== 'damage') continue;
        if (roll.onlyIfRollId) {
            const prereq = byId.get(roll.onlyIfRollId);
            if (prereq?.hit === false) {
                resolved.push({
                    id: roll.id,
                    label: roll.label,
                    kind: roll.kind,
                    modifier: 0,
                    total: 0,
                    skipped: true
                });
                continue;
            }
        }
        const dmg = resolveDamage(roll, rng);
        if (dmg) resolved.push(dmg);
    }

    return resolved;
}

export function formatResolvedRollLine(r: ResolvedRoll): string {
    if (r.skipped) return `- ${r.id}: ${r.label} — (skipped, attack missed)`;
    if (r.kind === 'damage' && r.expression) {
        return `- ${r.id}: ${r.label} — ${r.expression} = ${r.total}`;
    }
    const nat = r.natural !== undefined ? `d20 ${r.natural}` : r.expression ?? '';
    const mod =
        r.modifier >= 0 ? `+${r.modifier}` : String(r.modifier);
    const outcome =
        r.hit !== undefined
            ? r.hit
                ? ' (hit)'
                : ' (miss)'
            : r.success !== undefined
              ? r.success
                  ? ' (success)'
                  : ' (fail)'
              : '';
    return `- ${r.id}: ${r.label} — ${nat} ${mod} = ${r.total}${outcome}`;
}

export function formatResolvedRollsForPrompt(rolls: ResolvedRoll[]): string {
    if (rolls.length === 0) return '';
    const hasPcDamage = rolls.some(
        (r) => r.kind === 'damage' && !r.skipped && r.total > 0
    );
    const hasSkippedPcDamage = rolls.some((r) => r.kind === 'damage' && r.skipped);
    let mandate = hasPcDamage
        ? '\nMANDATORY: Narrate every PC damage result above as a real wound — do not soften, stall, or skip injury.'
        : '';
    if (!hasPcDamage) {
        mandate +=
            '\nMANDATORY: Do not narrate the PC taking numeric damage, losing HP, or being burned/wounded by attacks unless a PC-targeting damage roll above dealt it (skipped/missing damage = no injury).';
        if (hasSkippedPcDamage) {
            mandate += ' Server rolls show the attack missed or damage was skipped — describe a near miss or failed strike, not a full hit.';
        }
    }
    return (
        'SERVER ROLLS (authoritative — use these exact results; do not change naturals or totals; do not invent other rolls):\n' +
        rolls.map(formatResolvedRollLine).join('\n') +
        mandate
    );
}

export function formatResolvedRollsForChat(rolls: ResolvedRoll[]): string {
    if (rolls.length === 0) return '';
    return 'Dice:\n' + rolls.map(formatResolvedRollLine).join('\n');
}
