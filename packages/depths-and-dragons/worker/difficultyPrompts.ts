import type { GameDifficulty } from '../src/lib/game/difficulty';

export function formatDifficultyNarrativeBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return `
DIFFICULTY (Easy):
- Outcomes may favor survival when fictionally plausible and no server rolls contradict it.
- Do not gratuitously kill PCs or narrate permanent harm from minor mishaps.`;
        case 'medium':
            return `
DIFFICULTY (Medium):
- When SERVER ROLLS include PC damage or failed saves, narrate real injury — no miraculous ledges, vines, or soft landings that negate the roll.
- Voluntary reckless actions (leaping off bridges, walking into traps, self-harm) have real consequences matching the rolls.
- Do not invent outcomes that undo server roll results.`;
        case 'hard':
            return `
DIFFICULTY (Hard):
- This adventure is lethal. Enemies exploit weaknesses and press advantage.
- Do not soften failed saves, falls, or trap damage. No plot armor or last-second rescues.
- Describe serious wounds, unconsciousness, and death when rolls or HP dictate.`;
    }
}

export function formatDifficultyBeatPlanBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return '';
        case 'medium':
            return `
- DIFFICULTY (Medium): REQUIRED when players fall, jump into chasms, trigger traps, or intentionally harm themselves — plan save and/or damage rolls with the acting PC's sheetId.
- Voluntary leaps (e.g. jump off a bridge) → unconditional damage roll with sheetId (e.g. expression "2d6" or higher for long falls) or Dex save plus damage on fail via onlyIfRollId.
- When hostile monsters are present and combat is underway, enemy attacks on PCs must include damage rolls with target sheetId.
- Do not skip rolls for environmental hazards because the outcome seems harsh.`;
        case 'hard':
            return `
- DIFFICULTY (Hard): Same hazard rules as Medium, plus:
- When hostile blueprint monsters are in the party's room, plan at least one enemy attack roll with modifier +2 and a matching damage roll with target sheetId each combat beat unless players clearly avoid or flee.
- Favor multiple enemy attacks when several monsters are active.
- REQUIRED hazard rolls for falls, traps, and self-harm — use substantial damage expressions for high-risk actions.`;
    }
}

export function formatDifficultyBookkeepingBlock(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return '';
        case 'medium':
            return `
- DIFFICULTY (Medium): REQUIRED when SERVER ROLLS or beat plan include PC-targeting damage, emit matching hp.current delta even if prose is vague. Subtract damage total from CURRENT SHEETS HP for that sheetId.`;
        case 'hard':
            return `
- DIFFICULTY (Hard): REQUIRED PC damage hp deltas same as Medium.
- When every PC sheet would be at 0 HP after applying deltas, set objectiveUpdate.scenarioFailed true and failureConditionId "tpk".`;
    }
}

export function formatDifficultyBookkeepingSchemaHint(difficulty: GameDifficulty): string {
    if (difficulty === 'easy') return '';
    const base =
        ' DIFFICULTY: REQUIRED PC-targeting damage rolls -> hp.current delta (subtract from CURRENT SHEETS).';
    if (difficulty === 'hard') {
        return `${base} When all PCs would be at 0 HP -> objectiveUpdate.scenarioFailed true, failureConditionId "tpk".`;
    }
    return base;
}
