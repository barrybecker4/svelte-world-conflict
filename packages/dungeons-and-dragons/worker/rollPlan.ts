import { z } from 'zod';
import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { MAX_ROLLS_PER_TURN } from '../src/lib/game/dice/dice';
import type { RollPlan } from '../src/lib/game/dice/resolveRolls';
import { selectEventsForPrompt } from '../src/lib/game/event/eventLogVisibility';
import { formatChatMessageForLlm } from './formatChatForLlm';

const ABILITY_KEYS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;

const coerceNumber = z.union([z.number(), z.string()]).transform((v) => {
    if (typeof v === 'number') return v;
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
});

const plannedRollSchema = z.object({
    id: z.string(),
    label: z.string(),
    kind: z.enum(['attack', 'save', 'check', 'damage']),
    sheetId: z.union([z.string(), z.number()]).transform(String).optional(),
    ability: z
        .string()
        .optional()
        .transform((s) => {
            if (!s) return undefined;
            const key = s.trim().toUpperCase();
            return (ABILITY_KEYS as readonly string[]).includes(key)
                ? (key as (typeof ABILITY_KEYS)[number])
                : undefined;
        }),
    modifier: coerceNumber.optional(),
    vsAc: coerceNumber.optional(),
    dc: coerceNumber.optional(),
    expression: z.string().optional(),
    onlyIfRollId: z.string().optional()
});

export const rollPlanSchema = z.object({
    rolls: z.array(plannedRollSchema).max(MAX_ROLLS_PER_TURN)
});

export const ROLL_PLAN_SCHEMA_HINT = `Schema: { "rolls": [{ "id": "r1", "label": string, "kind": "attack"|"save"|"check"|"damage", "sheetId"?: string (PC slot, e.g. "0"), "ability"?: "STR"|"DEX"|"CON"|"INT"|"WIS"|"CHA", "modifier"?: number (NPC/enemy only), "vsAc"?: number, "dc"?: number, "expression"?: string (damage, e.g. "1d8+3"), "onlyIfRollId"?: string (damage after hit) }] }
Rules: List every contested roll this beat only. Include PC attacks from player actions, enemy attacks (use modifier, no sheetId), saves, and damage tied to attacks via onlyIfRollId. Do not output d20 results. Max ${MAX_ROLLS_PER_TURN} rolls.`;

function unwrapRollPlanRoot(raw: unknown): unknown {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.rolls)) return raw;
    for (const key of ['response', 'result', 'output', 'data', 'message', 'text', 'content'] as const) {
        if (o[key] != null) return unwrapRollPlanRoot(o[key]);
    }
    return raw;
}

export function rollPlanParseFailureReason(raw: unknown): string {
    const result = rollPlanSchema.safeParse(unwrapRollPlanRoot(raw));
    if (result.success) return '';
    return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parseRollPlan(raw: unknown): RollPlan | null {
    const result = rollPlanSchema.safeParse(unwrapRollPlanRoot(raw));
    return result.success ? result.data : null;
}

function formatSheetCombatSnapshot(game: GameRecord, presentSlots: number[]): string {
    const lines: string[] = [];
    for (const slot of presentSlots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (!sheet) continue;
        lines.push(
            `- sheetId "${slot}" ${sheet.name} (${sheet.class} L${sheet.level}): AC ${sheet.ac}, ` +
                `STR ${sheet.abilities.STR}, DEX ${sheet.abilities.DEX}, CON ${sheet.abilities.CON}, ` +
                `INT ${sheet.abilities.INT}, WIS ${sheet.abilities.WIS}, CHA ${sheet.abilities.CHA}`
        );
    }
    return lines.join('\n') || '(none)';
}

export function buildRollPlanSystem(): string {
    return `You plan dice rolls for a D&D 5e combat/skill beat. Output only valid JSON.
Rules:
- If every player turn is OOC Ask (rules, leveling, table/meta talk), return { "rolls": [] } — never roll dice for OOC.
- List every roll needed to resolve this beat only: PC attacks from player actions, enemy/NPC attacks, saving throws, ability checks, and damage dice on hits.
- Do not plan rolls for prior beats, recent event history alone, or fiction the players did not attempt this beat.
- For PC rolls use sheetId from PRESENT PCS. For enemies use modifier (typical +3 to +5) and omit sheetId.
- attack rolls need vsAc (target AC). save/check rolls need dc when applicable.
- damage rolls use expression like "1d8+3" and onlyIfRollId pointing to the attack roll id that must hit first.
- Use stable ids r1, r2, r3 in order. Do not include final d20 values or rolled totals.
- If nothing needs dice this beat, return { "rolls": [] }.`;
}

export function buildRollPlanUser(
    game: GameRecord,
    userBatch: ChatMessage[],
    presentSlots: number[],
    historyThreadIds: string[]
): string {
    const playerTurns = userBatch
        .map((m) => formatChatMessageForLlm(m, game.dnd.sheets))
        .join('\n');
    const recent = selectEventsForPrompt(game.dnd.log, historyThreadIds)
        .slice(-2)
        .map((e) => `- [${e.kind}] ${e.text}`)
        .join('\n');
    const pcs = formatSheetCombatSnapshot(game, presentSlots);
    return `Player turns:\n"""${playerTurns}"""\n\nRecent events:\n${recent || '(none)'}\n\nPRESENT PCS:\n${pcs}`;
}
