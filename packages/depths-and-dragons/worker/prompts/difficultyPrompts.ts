import type { GameDifficulty } from '@dnd/game-core/game/difficulty';

export function formatDifficultyNarrativeBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return `
DIFFICULTY (Easy):
- Outcomes may favor survival when fictionally plausible and no server rolls contradict it.
- When SERVER ROLLS include PC-targeting damage, narrate that damage — do not invent extra damage totals beyond SERVER ROLLS.
- Do not gratuitously kill PCs or narrate permanent harm from minor mishaps.`;
        case 'medium':
            return `
DIFFICULTY (Medium):
- When SERVER ROLLS include PC damage or failed saves, narrate real injury — no miraculous ledges, vines, or soft landings that negate the roll.
- When SERVER ROLLS show low damage totals or near-misses, bruises and knocked-down stumbles are fine — but still narrate hits and failed saves honestly; do not skip or reduce SERVER ROLLS damage.
- When SERVER ROLLS include enemy attacks that hit a PC, describe the blow landing and the wound — do not narrate only tension or closing distance without resolving the hit.
- Voluntary reckless actions (leaping off bridges, walking into traps, self-harm) have real consequences matching the rolls.
- When a PLAYER TURN line states a voluntary handicap (hands behind back, bound, blindfolded, no weapons, etc.), narrate the full beat within that limit — do not have the PC draw weapons, free their hands, or drop the handicap unless their message explicitly changes it.
- Do not invent outcomes that undo server roll results.`;
        case 'hard':
            return `
DIFFICULTY (Hard):
- This adventure is lethal. Enemies exploit weaknesses and press advantage.
- When SERVER ROLLS include enemy attacks that hit a PC, narrate serious wounds — passive or reckless PCs still take full damage; do not stall combat with only "they close in" when rolls already resolved hits.
- Do not soften failed saves, falls, or trap damage. No plot armor or last-second rescues.
- Describe serious wounds, unconsciousness, and death when rolls or HP dictate.`;
    }
}

export function formatDifficultyBeatPlanBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return `
- DIFFICULTY (Easy): When hostile monsters share the party's room this beat, plan at least one enemy attack roll (modifier +0, no sheetId, vsAc = target PC AC) plus a matching damage roll (sheetId = that PC, onlyIfRollId = attack id) unless players clearly flee or negotiate. The server may inject missing pairs — still plan them when combat is active.`;
        case 'medium':
            return `
- DIFFICULTY (Medium): REQUIRED when players fall, jump into chasms, trigger traps, or intentionally harm themselves — plan save and/or damage rolls with the acting PC's sheetId.
- Voluntary leaps (e.g. jump off a bridge) → unconditional damage roll with sheetId (e.g. expression "1d6" for moderate falls, "2d6" for long falls) or Dex save plus damage on fail via onlyIfRollId.
- COMBAT (Medium): REQUIRED whenever active hostile monsters share the party's room this beat — including when PCs attack, defend, wait, brace, or "take it" with no PC attack rolls. Plan at least one enemy attack roll (modifier +0, no sheetId, vsAc = target PC AC) plus a matching damage roll (sheetId = that PC, onlyIfRollId = attack id, e.g. "1d8+3") unless players clearly flee to another room or negotiate a truce. When 3+ monsters are active, plan at least two enemy attack+damage pairs. Do not plan defeatedEntities unless PC attack rolls hit; passive PCs should take damage, not kill monsters.
- PLAYER CONSTRAINTS: When player text imposes a voluntary handicap (hands behind back, bound, blindfolded, no weapons, unarmed only), honor it — do NOT plan weapon attacks or freeing hands unless the player explicitly does. Use unarmed/improvised attacks with modifier -2 (or omit PC attack if impossible). Enemies still attack. A handicapped PC vs multiple monsters should NOT defeat all of them in one beat unless enemy attacks miss and rolls justify it.
- Do not skip rolls for environmental hazards because the outcome seems harsh.`;
        case 'hard':
            return `
- DIFFICULTY (Hard): Same hazard rules as Medium, plus:
- COMBAT (Hard): REQUIRED every beat active hostile monsters share the party room — even when PCs do not attack (waiting, bracing, taking hits). Plan at least one enemy attack roll with modifier +2 and a matching damage roll with target sheetId unless players flee to another room. Passive or reckless PCs must still take real damage from hits; do not plan defeatedEntities without PC attack rolls that hit.
- Favor multiple enemy attacks when several monsters are active.
- REQUIRED hazard rolls for falls, traps, and self-harm — use substantial damage expressions for high-risk actions.`;
    }
}

export function formatDifficultyBookkeepingBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return `
- DIFFICULTY (Easy): REQUIRED when SERVER ROLLS include PC-targeting damage, emit matching hp.current delta (subtract damage total from CURRENT SHEETS HP for that sheetId). When prose describes PC injury from those rolls, sync the sheet even if HP numbers are not repeated in prose.`;
        case 'medium':
            return `
- DIFFICULTY (Medium): REQUIRED when SERVER ROLLS or beat plan include PC-targeting damage, emit matching hp.current delta even if prose is vague. Subtract damage total from CURRENT SHEETS HP for that sheetId.`;
        case 'hard':
            return `
- DIFFICULTY (Hard): REQUIRED PC damage hp deltas same as Medium.
- When every PC would be at 0 HP from SERVER ROLLS damage this beat (not from enemy defeats), set objectiveUpdate.scenarioFailed true and failureConditionId "tpk". Never set tpk when monsters are slain and PCs remain above 0 HP.
- A single PC (or any subset less than the whole party) dropping to 0 HP — from combat, drowning, falling, poison, or any other cause — is that PC becoming unconscious or dying, NOT a scenario failure. Surviving PCs may still act, retreat, or attempt to stabilize/resurrect the downed PC. Never set scenarioFailed or any failureConditionId while at least one PC is above 0 HP.`;
    }
}

export function formatDifficultyBookkeepingSchemaHint(difficulty: GameDifficulty): string {
    if (difficulty === 'easy') {
        return ' DIFFICULTY: REQUIRED PC-targeting damage rolls -> hp.current delta (subtract from CURRENT SHEETS).';
    }
    const base = ' DIFFICULTY: REQUIRED PC-targeting damage rolls -> hp.current delta (subtract from CURRENT SHEETS).';
    if (difficulty === 'hard') {
        return `${base} When all PCs would be at 0 HP -> objectiveUpdate.scenarioFailed true, failureConditionId "tpk".`;
    }
    return base;
}
