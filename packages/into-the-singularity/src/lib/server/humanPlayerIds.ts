import type { GameRecord } from '#lib/game/types.js';

/** Human player IDs (excludes AI) for time rate and serialization. Worker-safe — no SvelteKit/shared-ui imports. */
export function getHumanPlayerIds(game: GameRecord): Set<string> {
    const humanPlayers = game.players.filter(p => !p.isAI);
    return new Set(humanPlayers.map(p => p.playerId));
}
