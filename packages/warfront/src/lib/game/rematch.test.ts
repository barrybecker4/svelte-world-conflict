import { describe, expect, it } from 'vitest';
import { createRematchRecord } from './rematch';
import { createGameInfo, shouldKeepInOpenCache } from '#lib/server/storage/OpenGamesCache.js';
import { apiRowToWarfrontLobbyGame } from '#lib/client/lobby/lobbyState.js';
import { getLobbySlotInfo } from 'shared-ui';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players: Player[] = [];
    for (let i = 0; i < humans; i++) {
        players.push({
            slotIndex: i,
            teamId: i < 2 ? 0 : i,
            name: `P${i}`,
            color: '#fff',
            isAI: false,
            spawnIndex: i,
            eliminated: i === 1,
            unitsBuilt: 5,
            unitsLost: 1,
            unitsKilled: 2,
            structuresBuilt: 3,
            structuresLost: 0,
            structuresKilled: 1
        });
    }
    for (let i = 0; i < ai; i++) {
        const slot = humans + i;
        players.push({
            slotIndex: slot,
            teamId: slot,
            name: `Bot${i}`,
            color: '#aaa',
            isAI: true,
            difficulty: 'medium',
            spawnIndex: slot,
            eliminated: false,
            unitsBuilt: 0,
            unitsLost: 0,
            unitsKilled: 0,
            structuresBuilt: 0,
            structuresLost: 0,
            structuresKilled: 0
        });
    }
    const gameState = {
        gameId: 'old',
        phase: 'finished',
        gameplaySettings: {
            arenaId: 'dustbowl',
            fogOfWar: true,
            gameSpeed: 1.5,
            unitCap: 80,
            scorchedEarthFade: '5m',
            matchMode: 'teams'
        },
        players
    } as unknown as WarfrontState;

    return {
        gameId: 'old',
        status: 'COMPLETED',
        players,
        gameState,
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'MULTIPLAYER'
    };
}

describe('createRematchRecord', () => {
    it('auto-starts single-human rematches', () => {
        const rematch = createRematchRecord(completedSource(1, 1), 'new-solo', 100);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.gameplaySettings.arenaId).toBe('dustbowl');
        expect(rematch.gameState?.gameplaySettings.unitCap).toBe(80);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with team/spawn preserved', () => {
        const source = completedSource(2);
        source.players[0]!.finishPlace = 2;
        const rematch = createRematchRecord(source, 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.arenaId).toBe('dustbowl');
        expect(rematch.pendingConfiguration?.settings.matchMode).toBe('teams');
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.players.map(p => p.teamId)).toEqual([0]);
        expect(rematch.players.map(p => p.spawnIndex)).toEqual([0]);
        expect(rematch.players.every(p => !p.eliminated && p.finishPlace === undefined && p.unitsBuilt === 0)).toBe(
            true
        );
        expect(rematch.pendingConfiguration?.playerSlots.map(s => s.teamId)).toEqual([0, 0]);
        expect(rematch.pendingConfiguration?.playerSlots.map(s => s.spawnIndex)).toEqual([0, 1]);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );
    });

    it('lists multi-human rematch in open-games cache with a joinable Open seat', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(shouldKeepInOpenCache(rematch)).toBe(true);

        const info = createGameInfo(rematch);
        expect(info.maxPlayers).toBe(2);
        expect(info.playerCount).toBe(1);
        expect(info.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );

        const lobbyGame = apiRowToWarfrontLobbyGame(info as unknown as Record<string, unknown>);
        expect(lobbyGame.maxPlayers).toBe(2);
        expect(getLobbySlotInfo(lobbyGame, 0).canJoin).toBe(false);
        expect(getLobbySlotInfo(lobbyGame, 1).canJoin).toBe(true);
        expect(getLobbySlotInfo(lobbyGame, 1).type).toBe('open');
    });
});
