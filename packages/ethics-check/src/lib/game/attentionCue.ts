import type { EthicsGameState } from './types';

export type AttentionCueKind = 'ask' | 'question';

export interface AttentionCue {
    key: string;
    kind: AttentionCueKind;
}

export function attentionCueFromState(
    state: Pick<EthicsGameState, 'phase' | 'askingSlot' | 'turnIndex' | 'active'>,
    mySlot: number
): AttentionCue | null {
    if (state.phase === 'ASK' && state.askingSlot === mySlot) {
        return { key: `ask:${state.turnIndex}`, kind: 'ask' };
    }
    const answeringSlot = state.active?.answeringSlot ?? null;
    const dilemmaId = state.active?.dilemmaId ?? null;
    if (state.phase === 'ANSWER' && answeringSlot === mySlot && dilemmaId) {
        return { key: `question:${state.turnIndex}:${dilemmaId}`, kind: 'question' };
    }
    return null;
}

export function nextAttentionCue(
    lastKey: string | null,
    cue: AttentionCue | null
): { lastKey: string | null; play: AttentionCueKind | null } {
    if (!cue) return { lastKey: null, play: null };
    if (cue.key === lastKey) return { lastKey, play: null };
    return { lastKey: cue.key, play: cue.kind };
}
