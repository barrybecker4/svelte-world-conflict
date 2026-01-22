/**
 * API endpoint to list open games (for the lobby)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const gameStorage = GameStorage.create(platform!);
        const openGames = await gameStorage.getOpenGames();

        // Final validation pass: verify each game is still joinable
        // This ensures we don't return games that have transitioned to ACTIVE
        // or have had all slots filled since the cache was last updated
        const validGames = [];
        for (const game of openGames) {
            // Double-check by loading the actual game record
            const actualGame = await gameStorage.loadGame(game.gameId);
            if (!actualGame) continue;
            
            // Verify it's still PENDING and has available slots
            if (actualGame.status !== 'PENDING') continue;
            
            // Check if there are actually available slots
            const hasAvailableSlots = actualGame.pendingConfiguration?.playerSlots?.some(slot => {
                if (slot.type !== 'Open') return false;
                return !actualGame.players.some(p => p.slotIndex === slot.slotIndex);
            });
            
            if (!hasAvailableSlots) continue;
            
            // Game is valid - include it
            validGames.push({
                gameId: actualGame.gameId,
                status: actualGame.status,
                createdAt: actualGame.createdAt,
                players: actualGame.players.map(p => ({ slotIndex: p.slotIndex, name: p.name })),
                playerSlots: actualGame.pendingConfiguration?.playerSlots || [],
                settings: actualGame.pendingConfiguration?.settings,
            });
        }

        return json({ games: validGames });

    } catch (error) {
        return handleApiError(error, 'listing open games', { platform });
    }
};
