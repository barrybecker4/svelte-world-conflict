import type { EthicsGameState, Reply } from './types';

export interface CardMotion {
    discardedId: string;
    drawnId: string | null;
    matched: boolean;
}

export interface ResolvedTurnSnapshot {
    key: string;
    askingSlot: number;
    answeringSlot: number;
    dilemmaId: string;
    prompt: string;
    answer: Reply;
    dependsReason?: string;
    replyWas: Reply;
    matched: boolean;
}

export function resolvedTurnSnapshot(
    state: Pick<EthicsGameState, 'phase' | 'turnIndex' | 'active' | 'turnLog'>
): ResolvedTurnSnapshot | null {
    const active = state.active;
    if (
        active?.dilemmaId &&
        active.answer &&
        active.replyWas &&
        active.matched !== null &&
        active.answeringSlot !== null
    ) {
        return {
            key: `${state.turnIndex}:${active.dilemmaId}:${active.matched}`,
            askingSlot: active.askingSlot,
            answeringSlot: active.answeringSlot,
            dilemmaId: active.dilemmaId,
            prompt: active.promptText ?? active.dilemmaId,
            answer: active.answer,
            dependsReason: active.dependsReason ?? undefined,
            replyWas: active.replyWas,
            matched: active.matched
        };
    }
    const unansweredActive = !active?.answer;
    if (state.phase === 'GAME_OVER' || (state.phase === 'ASK' && unansweredActive)) {
        const last = state.turnLog.at(-1);
        if (!last) return null;
        return {
            key: `${last.turnIndex}:${last.dilemmaId}:${last.matched}`,
            askingSlot: last.askingSlot,
            answeringSlot: last.answeringSlot,
            dilemmaId: last.dilemmaId,
            prompt: last.prompt,
            answer: last.answer,
            dependsReason: last.dependsReason,
            replyWas: last.replyWas,
            matched: last.matched
        };
    }
    return null;
}

export function cardMotionFromHands(
    previousHand: string[],
    nextHand: string[],
    askedId: string,
    matched: boolean
): CardMotion | null {
    if (!previousHand.includes(askedId) || nextHand.includes(askedId)) return null;
    const drawnId = matched ? null : (nextHand.find(id => !previousHand.includes(id)) ?? null);
    return { discardedId: askedId, drawnId, matched };
}
