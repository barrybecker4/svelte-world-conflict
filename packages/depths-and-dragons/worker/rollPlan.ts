import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { MAX_ROLLS_PER_TURN } from '../src/lib/game/dice/dice';
import { selectEventsForPrompt } from '../src/lib/game/event/eventLogVisibility';
import { formatChatMessageForLlm } from './formatChatForLlm';

export {
    parseRollPlan,
    rollPlanParseFailureReason,
    rollPlanSchema,
    unwrapRollPlanRoot
} from '../src/lib/game/dice/rollPlanSchema';

export const ROLL_PLAN_SCHEMA_HINT = `Schema: { "rolls": [{ "id": "r1", "label": string, "kind": "attack"|"save"|"check"|"damage", "sheetId"?: string (PC slot, e.g. "0"), "ability"?: "STR"|"DEX"|"CON"|"INT"|"WIS"|"CHA", "modifier"?: number (NPC/enemy only), "vsAc"?: number, "dc"?: number, "expression"?: string (damage, e.g. "1d8+3"), "onlyIfRollId"?: string (damage after hit) }] }
Rules: List every contested roll this beat only. Include PC attacks from player actions, enemy attacks (use modifier, no sheetId), saves, and damage tied to attacks via onlyIfRollId. Do not output d20 results. Max ${MAX_ROLLS_PER_TURN} rolls.`;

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
    return `You plan dice rolls for a 5e SRD combat/skill beat. Output only valid JSON.
Rules:
- If every player turn is OOC Ask (rules, leveling, table/meta talk), return { "rolls": [] } — never roll dice for OOC.
- List every roll needed to resolve this beat only: PC attacks from player actions, enemy/NPC attacks, saving throws, ability checks, and damage dice on hits.
- Do not plan rolls for prior beats, recent event history alone, or fiction the players did not attempt this beat.
- For PC rolls use sheetId from PRESENT PCS. For enemies use modifier (typical +3 to +5) and omit sheetId on the attack.
- attack rolls need vsAc (target AC). save/check rolls need dc when applicable.
- damage rolls use expression like "1d8+3" and onlyIfRollId pointing to the attack roll id that must hit first. When damage is to a PC (enemy attack, trap, fall), set sheetId to that PC's sheetId.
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
