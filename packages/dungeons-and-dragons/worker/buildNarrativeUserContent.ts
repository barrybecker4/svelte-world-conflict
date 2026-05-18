import type { NarrativeRequest } from './llm/types';
import { formatChatMessageForLlm } from './formatChatForLlm';

export function buildNarrativeUserContent(req: NarrativeRequest): string {
    const rules = req.rules.map((r) => `[SRD ${r.section}]\n${r.text}`).join('\n\n');
    const format = (m: (typeof req.history)[0]) => formatChatMessageForLlm(m, req.sheets);
    const history = req.history.map(format).join('\n');
    const batch = req.userBatch.map(format).join('\n');
    return `RELEVANT RULES:\n${rules}\n\nRECENT CHAT:\n${history}\n\nPLAYER TURN(S):\n${batch}`;
}
