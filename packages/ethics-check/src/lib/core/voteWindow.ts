import type { ActiveTurn, GameRecord, Player, VerdictVote } from './types';

function namedPlayers(game: GameRecord): Player[] {
    return game.players.filter(p => p.name.trim());
}

function occupiedSlots(game: GameRecord): number[] {
    return namedPlayers(game).map(p => p.slotIndex);
}

export function canVote(game: GameRecord, actorSlot: number): boolean {
    const a = game.ethicsState.active;
    if (!a || a.answeringSlot === null) return false;
    if (!occupiedSlots(game).includes(actorSlot)) return false;
    // Answering player would always vote Sincere on their own response.
    return actorSlot !== a.answeringSlot;
}

export function eligibleVoters(game: GameRecord): number[] {
    return occupiedSlots(game).filter(slot => canVote(game, slot));
}

export function allEligibleVotersVoted(game: GameRecord): boolean {
    const a = game.ethicsState.active;
    if (!a) return false;
    return eligibleVoters(game).every(slot => {
        const vote = a.votes[String(slot)];
        return vote === 'SINCERE' || vote === 'BLUFF';
    });
}

export function tallyVerdictVotes(active: ActiveTurn): { sincere: number; bluff: number } {
    const votes: VerdictVote[] = Object.entries(active.votes)
        .filter(([slot]) => slot !== String(active.answeringSlot))
        .map(([, vote]) => vote);
    return {
        sincere: votes.filter(v => v === 'SINCERE').length,
        bluff: votes.filter(v => v === 'BLUFF').length
    };
}
