import type { GameRecord, ProposalKind, VoteChoice } from '$lib/game/types';
import { mulberry32, nextRandom } from '$lib/game/rng';
import {
    resolveActiveProposalIfDue,
    castVote,
    submitProposal
} from '$lib/game/engine/transitions';

const MAX_AI_STEPS = 64;

function nextUnitFloat(record: GameRecord): number {
    const rng = mulberry32(record.rngSeed);
    for (let i = 0; i < record.rngCounter; i++) nextRandom(rng);
    const v = nextRandom(rng);
    record.rngCounter += 1;
    return v;
}

function pickVote(record: GameRecord): VoteChoice {
    const r = nextUnitFloat(record);
    if (r < 0.5) return 'FOR';
    if (r < 0.75) return 'AGAINST';
    return 'ABSTAIN';
}

function aiProposalKind(record: GameRecord): ProposalKind {
    void nextUnitFloat(record);
    return {
        type: 'executeEffects',
        title: 'Routine roll',
        effects: [{ type: 'rollDice', faces: 6 }]
    };
}

/**
 * Applies easy-AI votes and proposals until a human must act or nothing changes.
 * Mutates `game` in place.
 */
export function runEasyAiUntilIdle(game: GameRecord, now: number): boolean {
    if (game.status !== 'ACTIVE') return false;
    let changed = false;

    for (let step = 0; step < MAX_AI_STEPS; step++) {
        if (resolveActiveProposalIfDue(game, now)) {
            changed = true;
            continue;
        }

        const ap = game.nomic.activeProposal;
        if (ap) {
            let voted = false;
            for (const p of game.nomic.players) {
                if (!p.name || !p.isAi) continue;
                if (ap.votes[p.id] !== undefined) continue;
                if (now > ap.deadlineAt) break;

                const err = castVote(game, p.slotIndex, pickVote(game), now);
                if (!err) {
                    voted = true;
                    changed = true;
                }
            }

            if (voted) continue;

            if (resolveActiveProposalIfDue(game, now)) {
                changed = true;
                continue;
            }

            break;
        }

        const curId = game.nomic.turn.turnOrder[game.nomic.turn.currentIndex];
        const cur = game.nomic.players.find((x) => x.id === curId);
        if (
            cur?.isAi &&
            !game.nomic.activeProposal &&
            game.nomic.queue.length === 0
        ) {
            const err = submitProposal(
                game,
                cur.slotIndex,
                `Motion (${cur.name})`,
                aiProposalKind(game),
                now
            );
            if (!err) {
                changed = true;
                continue;
            }
        }

        break;
    }

    return changed;
}
