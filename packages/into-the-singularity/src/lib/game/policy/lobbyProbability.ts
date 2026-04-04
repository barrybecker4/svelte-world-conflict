// Lobby probability formula for policy decisions

import type { PolicyVote } from '../types/policy';

const BASE_FACTOR = 0.1;

/**
 * Calculate effective probability of a "yes" outcome based on votes and lobby dollars.
 *
 * When any lobby money was spent (sum of lobbyDollars > 0):
 *   SUM_LOBBY_DOLLARS = sum of all lobby dollars spent
 *   MIN_LOBBY = BASE_FACTOR * SUM_LOBBY_DOLLARS
 *   LOBBY_FOR = sum over yes voters of (lobbyDollars + MIN_LOBBY)
 *   LOBBY_AGAINST = sum over no voters of (lobbyDollars + MIN_LOBBY)
 *   TOTAL = LOBBY_FOR + LOBBY_AGAINST
 *   probability = BASE_PROBABILITY + (LOBBY_FOR - LOBBY_AGAINST) / (TOTAL * numPlayers)
 *
 * When sum of lobbyDollars is 0 but there are votes, each vote counts as weight 1 on its side:
 *   probability = BASE_PROBABILITY + (yesCount - noCount) / (totalVotes * numPlayers)
 *
 * effectiveProbability = clamp(probability, 0.01, 0.99)
 */
export function calculateEffectiveProbability(
    baseProbability: number,
    votes: Map<string, PolicyVote>,
    numPlayers: number
): number {
    if (!Number.isFinite(baseProbability)) {
        throw new RangeError(`calculateEffectiveProbability: baseProbability must be finite, got ${baseProbability}`);
    }

    const voteValues = [...votes.values()];
    if (voteValues.length === 0) {
        return baseProbability;
    }

    if (numPlayers < 1) {
        throw new RangeError(
            `calculateEffectiveProbability: numPlayers must be >= 1 when there are votes, got ${numPlayers}`
        );
    }

    for (const v of voteValues) {
        if (!Number.isFinite(v.lobbyDollars)) {
            throw new RangeError(
                `calculateEffectiveProbability: lobbyDollars must be finite for each vote, got ${v.lobbyDollars}`
            );
        }
    }

    const sumLobby = voteValues.reduce((s, v) => s + v.lobbyDollars, 0);

    if (sumLobby === 0) {
        let yesCount = 0;
        let noCount = 0;
        for (const v of voteValues) {
            if (v.vote === 'yes') {
                yesCount++;
            } else {
                noCount++;
            }
        }
        const totalVotes = yesCount + noCount;
        const probability = baseProbability + (yesCount - noCount) / (totalVotes * numPlayers);
        if (!Number.isFinite(probability)) {
            throw new RangeError('calculateEffectiveProbability: computed probability is not finite');
        }
        return Math.max(0.01, Math.min(0.99, probability));
    }

    const minLobby = BASE_FACTOR * sumLobby;

    let lobbyFor = 0;
    let lobbyAgainst = 0;

    for (const { vote, lobbyDollars } of voteValues) {
        const contribution = lobbyDollars + minLobby;
        if (vote === 'yes') {
            lobbyFor += contribution;
            continue;
        }
        lobbyAgainst += contribution;
    }

    const total = lobbyFor + lobbyAgainst;
    if (total === 0) {
        return baseProbability;
    }

    const probability = baseProbability + (lobbyFor - lobbyAgainst) / (total * numPlayers);
    if (!Number.isFinite(probability)) {
        throw new RangeError('calculateEffectiveProbability: computed probability is not finite');
    }
    return Math.max(0.01, Math.min(0.99, probability));
}
