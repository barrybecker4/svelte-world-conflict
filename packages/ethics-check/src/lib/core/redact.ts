import type { EthicsGameState, GameRecord, Reply, VerdictVote } from './types';

function maskHands(
    hands: EthicsGameState['hands'],
    forSlot: number | null
): Record<string, string[] | { count: number }> {
    const out: Record<string, string[] | { count: number }> = {};
    for (const [k, v] of Object.entries(hands)) {
        if (forSlot !== null && k === String(forSlot)) {
            out[k] = [...v];
        } else {
            out[k] = { count: v.length };
        }
    }
    return out;
}

function maskReplies(
    replies: EthicsGameState['replies'],
    forSlot: number | null,
    revealedAskerReply: Reply | null
): Record<string, Reply | 'HIDDEN'> {
    const out: Record<string, Reply | 'HIDDEN'> = {};
    for (const [k, v] of Object.entries(replies)) {
        if (forSlot !== null && k === String(forSlot)) {
            out[k] = v;
        } else if (revealedAskerReply && k === String(
            // revealed only for asking player after answer
            -1
        )) {
            out[k] = revealedAskerReply;
        } else {
            out[k] = 'HIDDEN';
        }
    }
    return out;
}

/**
 * `forSlot` null: broadcast mask (no private hands/replies/votes).
 * `forSlot` number: that player sees their own hand, reply, and own vote.
 */
export function redactGameForSlot(game: GameRecord, forSlot: number | null): GameRecord {
    if (game.status === 'PENDING') return game;

    const s = game.ethicsState;
    const a = s.active;
    const phase = s.phase;
    const showAskerReply =
        a &&
        a.replyWas &&
        (phase === 'REVEAL' ||
            phase === 'CHALLENGE_WINDOW' ||
            phase === 'CHALLENGE_PLEA' ||
            phase === 'DEFENSE' ||
            phase === 'REBUTTAL' ||
            phase === 'VOTE' ||
            phase === 'JUDGE' ||
            phase === 'GIVE_CARD' ||
            phase === 'GAME_OVER');

    const replies: Record<string, Reply | 'HIDDEN'> = {};
    for (const [k, v] of Object.entries(s.replies)) {
        if (forSlot !== null && k === String(forSlot)) {
            replies[k] = v;
        } else if (showAskerReply && a && k === String(a.askingSlot)) {
            replies[k] = a.replyWas!;
        } else {
            replies[k] = 'HIDDEN';
        }
    }

    let votes: Record<string, VerdictVote | true> = {};
    if (a) {
        if (a.voteReveal || phase === 'GIVE_CARD' || phase === 'GAME_OVER') {
            votes = { ...a.votes };
        } else {
            for (const [k, v] of Object.entries(a.votes)) {
                if (forSlot !== null && k === String(forSlot)) votes[k] = v;
                else votes[k] = true;
            }
        }
    }

    const active = a
        ? {
              ...a,
              votes: votes as Record<string, VerdictVote>,
              // Keep replyWas only once revealed
              replyWas: showAskerReply ? a.replyWas : null
          }
        : null;

    return {
        ...game,
        ethicsState: {
            ...s,
            // Never send undealt piles to clients
            dilemmaDeck: [],
            dilemmaDiscard: [],
            replyDeck: [],
            replyDiscard: [],
            hands: maskHands(s.hands, forSlot) as EthicsGameState['hands'],
            replies: replies as EthicsGameState['replies'],
            active
        }
    };
}

// silence unused helper if tree-shaken differently
void maskReplies;
