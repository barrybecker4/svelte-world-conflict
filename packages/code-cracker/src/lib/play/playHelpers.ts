import type { ColorIndex, GameRecord, GuesserBoard, Player } from '#lib/game/types.js';

export type PlayPhase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';

export function phaseFromStatus(status: GameRecord['status']): Exclude<PlayPhase, 'loading' | 'error'> {
    if (status === 'PENDING') return 'waiting';
    if (status === 'ACTIVE') return 'playing';
    return 'completed';
}

export function emptyPegDraft(positions: number): (ColorIndex | null)[] {
    return Array.from({ length: positions }, () => null);
}

export function winnerDisplayName(game: GameRecord): string {
    const winnerSlot = game.codeCracker.winnerSlotIndex;
    if (winnerSlot === null) return 'A guesser';
    return game.players.find(p => p.slotIndex === winnerSlot)?.name || 'A guesser';
}

export function canResign(input: {
    phase: PlayPhase;
    game: GameRecord | null;
    mySlotIndex: number | null;
    me: Player | null;
}): boolean {
    const { phase, game, mySlotIndex, me } = input;
    if (phase !== 'playing' || !game || mySlotIndex === null || !me || me.isAI) return false;
    if (me.role === 'master') return true;
    const board = game.codeCracker.boards.find(b => b.slotIndex === mySlotIndex);
    return board?.status === 'active' || board?.status === 'waiting_score';
}

export const RESIGN_TITLE_MASTER = 'Resign: end the match for everyone with no winner';
export const RESIGN_TITLE_GUESSER = 'Resign: forfeit and leave this match';

/**
 * Sidebar resign (flag) control. Hidden for spectators and AI; once it no longer applies it stays
 * visible but disabled, with `reason` explaining why.
 */
export function resignButtonState(input: {
    phase: PlayPhase;
    game: GameRecord | null;
    mySlotIndex: number | null;
    me: Player | null;
}): { show: boolean; title: string; reason: string | null } {
    const { phase, me } = input;
    if (!me || me.isAI || (phase !== 'playing' && phase !== 'completed')) {
        return { show: false, title: '', reason: null };
    }
    const title = me.role === 'master' ? RESIGN_TITLE_MASTER : RESIGN_TITLE_GUESSER;
    if (canResign(input)) return { show: true, title, reason: null };
    const reason =
        phase === 'completed'
            ? 'The match is over, so there is nothing to resign.'
            : 'You are already out of this match.';
    return { show: true, title, reason };
}

export function hasOverdueScoreDeadline(boards: GuesserBoard[], now: number): boolean {
    return boards.some(b => b.pending !== null && b.pending.scoreDeadlineAt <= now);
}

export function rematchCreatorSnapshot(input: { game: GameRecord; mySlotIndex: number; myName: string }): {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator?: true;
} {
    const { game, mySlotIndex, myName } = input;
    return {
        playerId: String(mySlotIndex),
        playerSlotIndex: mySlotIndex,
        playerName: myName,
        ...(mySlotIndex === game.hostSlotIndex ? { isCreator: true as const } : {})
    };
}
