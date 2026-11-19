import type { Company, GameState } from '#lib/game/types.js';
import { applyAiBankruptcyMitigation } from './aiBankruptcyMitigation';
import { processWorkforceChanges } from './WorkforceProcessor';

export function applyWeeklyAiWorkforcePasses(company: Company, state: GameState): void {
    applyAiBankruptcyMitigation(company, state);
    processWorkforceChanges(company, state);
}
