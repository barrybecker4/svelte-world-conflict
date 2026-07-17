import { formatResolvedRollsForPrompt } from '@dnd/game-core/dice/resolveRolls';
import type { NarrativeRequest } from './llm';
import { formatChatMessageForLlm } from './formatChatForLlm';

export function buildNarrativeUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map(r => `[SRD ${r.section}]\n${r.text}`).join('\n\n');
    const lore = req.lore.map(r => `[LORE ${r.section}]\n${r.text}`).join('\n\n');
    const format = (m: (typeof req.history)[0]) => formatChatMessageForLlm(m, req.sheets);
    const history = req.history.map(format).join('\n');
    const batch = req.userBatch.map(format).join('\n');
    const rollsBlock = req.resolvedRolls?.length ? `\n\n${formatResolvedRollsForPrompt(req.resolvedRolls)}` : '';
    const combatBlock = req.combatSceneAuthority?.trim() ? `${req.combatSceneAuthority.trim()}\n\n` : '';
    const spatialBlock = req.spatialLock?.trim() ? `${req.spatialLock.trim()}\n\n` : '';
    const loreBlock = lore ? `RELEVANT LORE:\n${lore}\n\n` : '';
    return `${combatBlock}${spatialBlock}${loreBlock}RELEVANT RULES:\n${rules}\n\nRECENT CHAT:\n${history}\n\nPLAYER TURN(S):\n${batch}${rollsBlock}`;
}
