import { findTopPlays, type HintPlay } from '../hints/moveFinder';
import type { GameRecord, Tile } from '../types';

export function hintsForTurn(game: GameRecord | null, slotIndex: number | null): HintPlay[] {
    if (!game?.babble.hintsEnabled || slotIndex === null || game.status !== 'ACTIVE') {
        return [];
    }
    const rack = game.babble.racks[String(slotIndex)] ?? [];
    return findTopPlays(game.babble.board, game.babble.premiums, rack, 5);
}

export function retainSelectedHint(
    selected: HintPlay | null,
    rack: Tile[]
): HintPlay | null {
    if (!selected) return null;
    const ids = new Set(rack.map(t => t.id));
    if (!selected.placements.every(p => ids.has(p.tileId))) {
        return null;
    }
    return selected;
}
