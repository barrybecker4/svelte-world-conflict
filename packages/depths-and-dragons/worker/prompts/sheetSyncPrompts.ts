import type { GameRecord } from '@dnd/game-core/types';
import { formatBeatPlanForPrompt, type PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { formatSheetSnapshot } from './formatSheetSnapshot';
import type { SheetSyncPromptContext } from './types';

export type { SheetSyncPromptContext } from './types';

export function buildSheetSyncSystem(ctx?: SheetSyncPromptContext): string {
    const oocNote = ctx?.oocKnowledgeBeat
        ? ' This is a WWIK ("What would I know?") beat — no sheet changes expected; return { "deltas": [] } unless the player explicitly reports a sheet mismatch unrelated to the knowledge check.'
        : ctx?.oocOnlyBeat
          ? ' This is an OOC-only beat: players may ask table questions or report that the character sheet panel does not match the story — interpret their wording and fix sheets when the narrative or prior fiction supports it.'
          : '';
    return `You interpret player messages and DM narrative for a D&D 5e session. Output only valid JSON with a "deltas" array.

Your only job: decide character sheet changes for the witnessing sheetIds listed in the user prompt (PC slots and any active companion sheet ids).${oocNote}

Read player turns for intent (loot, purchases, damage, healing, level-up requests, inventory questions, "my sheet still shows…", opening containers, etc.). Read the narrative for what happened in fiction. Compare every witnessing PC and listed companion to CURRENT SHEETS. Forces (armies) have no sheets — do not invent soldier sheetIds.

Emit sheet deltas when fiction or the player indicates a change is needed:
- goldAdd / silverAdd for coin gained or spent (positive to add, negative to spend; sp uses silverAdd)
- inventoryAdd / inventoryRemove for items
- hp.current / hp.max for wounds and healing (when not already reflected on the sheet)
- level, xp, xpAdd for confirmed advancement on OOC beats
- spellSlotUse when AUTHORITATIVE PLAYER BEAT PLAN lists spellCasts for that PC
- longRest: true after a long rest

Use sheetId keys exactly as in CURRENT SHEETS (e.g. "0" for PCs, "npc-mira" for companions). If no sheet changes are needed, return { "deltas": [] }.

Always wrap HP in a deltas entry with sheetId and an "hp" object — never return a bare {"current":N,"max":M} object at the top level or inside deltas without sheetId.

Always wrap inventory in a deltas entry — never return a bare {"id":string,"name":string} object at the top level or as a lone deltas entry. Thrown, dropped, or consumed items use inventoryRemove with exact item ids from CURRENT SHEETS (e.g. "javelins" not "javelin").

Do not emit events, mapUpdate, objectives, or visualEntities.`;
}

export function buildSheetSyncSchemaHint(): string {
    return `Schema: { "deltas": [ { "sheetId": string, "hp"?: { "current"?: number, "max"?: number }, "inventoryAdd"?: [{ "id": string, "name": string }], "inventoryRemove"?: [string] (item ids only — not {id,name} objects), "goldAdd"?: number, "silverAdd"?: number, "gold"?: number, "silver"?: number, "level"?: number, "xp"?: number, "xpAdd"?: number, "spellSlotUse"?: { "level": number }, "longRest"?: boolean, ... } ] }
Example: player looted 40 gp and 10 sp -> { "deltas": [{ "sheetId": "0", "goldAdd": 40, "silverAdd": 10 }] }
Example: dropped dagger id "dagger" -> { "deltas": [{ "sheetId": "0", "inventoryRemove": ["dagger"] }] }
Example: PC took damage to 4/12 HP -> { "deltas": [{ "sheetId": "0", "hp": { "current": 4, "max": 12 } }] }
Example: threw javelin id "javelins" -> { "deltas": [{ "sheetId": "0", "inventoryRemove": ["javelins"] }] }
Wrong (do not emit): { "current": 4, "max": 12 }
Wrong (do not emit): { "id": "javelin", "name": "Javelin" }`;
}

export function buildSheetSyncUser(
    narrative: string,
    playerTurns: string,
    game: GameRecord,
    presentSlots: number[],
    beatPlan?: PlayerBeatPlan
): string {
    const sheetsBlock = formatSheetSnapshot(game);
    const pcWitness =
        presentSlots.length > 0
            ? presentSlots.map(s => `"${s}"`)
            : Object.keys(game.dnd.sheets).map(k => `"${k}"`);
    const companionWitness = Object.entries(game.dnd.companions?.byId ?? {})
        .filter(([, c]) => c.status === 'active')
        .map(([id]) => `"${id}"`);
    const witness = [...pcWitness, ...companionWitness].join(', ');
    const beatPlanBlock = beatPlan
        ? `\n\nAUTHORITATIVE PLAYER BEAT PLAN (match spellCasts with spellSlotUse on the caster's sheetId):\n${formatBeatPlanForPrompt(beatPlan)}`
        : '';
    return `Witnessing sheetIds (emit deltas only for these; companions use their npc id): ${witness || '(none)'}

Narrative:
"""${narrative}"""

Player turns:
"""${playerTurns}"""

CURRENT SHEETS:
${sheetsBlock || '(none)'}${beatPlanBlock}`;
}
