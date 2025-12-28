/**
 * Roll dice endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const gameState = GalactopolyGameState.fromJSON(game.gameState);
        const playerSlot = parseInt(body.playerId);

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        if (gameState.state.hasRolled) {
            return json({ error: 'Already rolled this turn' }, { status: 400 });
        }

        // Check if in jail
        if (gameState.isPlayerInJail(playerSlot)) {
            return json({ error: 'Player is in jail. Use jail action endpoint.' }, { status: 400 });
        }

        // Roll dice
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;
        gameState.state.hasRolled = true;

        // Check for triple doubles (go to jail)
        if (DiceRoller.checkTripleDoubles(gameState, roll.isDoubles)) {
            gameState.putPlayerInJail(playerSlot);
            gameState.state.doublesCount = 0;
        } else {
            // Move player
            const newPosition = gameState.movePlayer(playerSlot, roll.total);
            
            // Handle landing on space (will be handled by client or separate endpoint)
            // For now, just save the state
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        return json({
            success: true,
            roll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total,
                isDoubles: roll.isDoubles
            },
            newPosition: gameState.getPlayerPosition(playerSlot),
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error rolling dice:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to roll dice' },
            { status: 500 }
        );
    }
};

