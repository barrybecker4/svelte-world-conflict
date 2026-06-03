import type { GameRecord } from '@dnd/game-core/types';
import { getScenarioById } from './scenarioData';
import { ensureObjectiveProgress, pendingOutcome } from '@dnd/game-core/scenario/objectiveProgress';

export function buildEpilogueSystemPrompt(game: GameRecord, outcome: 'success' | 'failure'): string {
    const scenario = getScenarioById(game.dnd.scenarioId);
    const guidance =
        outcome === 'success'
            ? scenario?.outcomes.success
            : scenario?.outcomes.failure;

    return `You are the game master delivering the FINAL EPILOGUE for this adventure.
Outcome: ${outcome === 'success' ? 'SUCCESS' : 'FAILURE'}.

EPILOGUE GUIDANCE (weave into prose; do not read verbatim):
${guidance ?? 'Bring the story to a clear, satisfying close.'}

RULES:
- This is the last narration. No new combat, traps, or threats.
- No dice rolls. No "what do you do next?" prompts.
- Resolve loose threads briefly; honor what happened in the session.
- Aim for 150–250 words. Use PC names from the party.
- Never put quoted dialogue in a PC's mouth; players speak for themselves.
- End with a clear sense of closure.`;
}

export function narrativeLooksLikeEpilogue(narrative: string, outcome: 'success' | 'failure'): boolean {
    const text = narrative.trim();
    if (text.length < 120) return false;
    const lower = text.toLowerCase();
    if (lower.includes('what do you do')) return false;
    if (lower.includes('your turn')) return false;
    const closure =
        outcome === 'success'
            ? /(victory|triumph|escape|return|sunlight|reward|gratitude|rest|home|complete|finished|at last)/
            : /(defeat|fall|retreat|lost|darkness|failure|perish|flee|broken|abandon|ends)/;
    return closure.test(lower);
}

export function markScenarioCompleted(game: GameRecord, outcome: 'success' | 'failure'): void {
    const progress = ensureObjectiveProgress(game.dnd);
    progress.outcome = outcome;
    progress.epilogueDelivered = true;
    game.status = 'COMPLETED';
    game.lastUpdateAt = Date.now();
}

export function needsEpilogueBeat(game: GameRecord): 'success' | 'failure' | null {
    const progress = game.dnd.objectiveProgress;
    if (!progress) return null;
    return pendingOutcome(progress);
}
