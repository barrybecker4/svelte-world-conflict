import type { AiDifficulty, GameRecord, Player } from './types';
import { createInitialCodeCracker, guesserSlots, lockRandomSecret } from './logic';

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0);
}

export function hasOpenSeats(game: GameRecord): boolean {
    return game.players.some(p => !p.name.trim());
}

export function canStartAnyway(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    if (!hasOpenSeats(game)) return false;
    const master = game.pendingConfiguration?.playerSlots.find(s => s.slotIndex === game.masterSlotIndex);
    if (master?.type === 'Open' && master.reservedFor) return false;
    const host = game.players.find(p => p.slotIndex === game.hostSlotIndex);
    return Boolean(host?.name.trim());
}

export function aiDisplayName(difficulty: AiDifficulty, ordinal?: number): string {
    const label = difficulty === 'easy' ? 'Easy' : difficulty === 'hard' ? 'Hard' : 'Medium';
    return ordinal === undefined ? `AI (${label})` : `AI ${ordinal} (${label})`;
}

/** Number AI seats ("AI 1 (Easy)", "AI 2 (Easy)") in slot order when there is more than one. */
export function withNumberedAiNames(players: Player[]): Player[] {
    const aiCount = players.filter(p => p.isAI).length;
    let ordinal = 0;
    return players.map(p => {
        if (!p.isAI) return p;
        ordinal += 1;
        const name = aiDisplayName(p.aiDifficulty ?? 'medium', aiCount > 1 ? ordinal : undefined);
        return name === p.name ? p : { ...p, name };
    });
}

export function fillEmptySeatsWithMediumAi(game: GameRecord): void {
    game.players = withNumberedAiNames(game.players.map(p => {
        if (p.name.trim()) return p;
        return {
            ...p,
            name: aiDisplayName('medium'),
            isAI: true,
            aiDifficulty: 'medium' as const
        };
    }));
}

export function tryActivateWhenFull(game: GameRecord, now: number): boolean {
    if (!canHostStart(game)) return false;
    activateGameFromLobby(game, now);
    return true;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    delete game.rematchArrivedSlots;
    delete game.pendingConfiguration;
    const gSlots = guesserSlots(game.players);
    const opts = game.codeCracker?.options;
    game.codeCracker = createInitialCodeCracker(opts, gSlots);

    const master = game.players.find(p => p.slotIndex === game.masterSlotIndex);
    if (master?.isAI) {
        game.codeCracker = lockRandomSecret(game.codeCracker, now);
    }
}
