import { describe, it, expect } from 'vitest';
import { recordWinnerOutcome } from './statsOutcomes';
import type { GameRecord } from './types';

function game(winnerSlotIndices: number[], includePlayers = true): GameRecord {
    return {
        gameId: 'sp-stats',
        status: 'COMPLETED',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'AI',
        players: includePlayers
            ? [
                  {
                      slotIndex: 0,
                      name: 'Alice',
                      color: '#fff',
                      isAI: false,
                      stealVolume: 1,
                      ownDrained: 0
                  },
                  {
                      slotIndex: 1,
                      name: 'Bot',
                      color: '#000',
                      isAI: true,
                      stealVolume: 0,
                      ownDrained: 0
                  }
              ]
            : [],
        gameState: {
            gameId: 'sp-stats',
            phase: 'finished',
            winnerSlotIndices,
            players: [],
            seats: [],
            actionSeq: 0,
            tick: 0,
            settings: {
                matchMinutes: 2,
                renderMethod: 'particle',
                powerRegenPerSec: 10,
                spawnSpeed: 3,
                viscosity: 0.35,
                maxParticles: 3500,
                gridN: 80
            },
            matchStartedAt: null,
            matchEndsAt: null,
            countdownEndsAt: null,
            fluid: { soupB64: '', occupancyB64: '', particleCount: 0 },
            sfxEvents: [],
            rngSeed: 1,
            rngState: 1
        }
    };
}

describe('recordWinnerOutcome', () => {
    it('counts draw when winners missing or unknown', () => {
        const stats = { humanWins: 0, aiWins: 0, draws: 0 };
        recordWinnerOutcome(stats, game([]));
        expect(stats.draws).toBe(1);

        const unknown = { humanWins: 0, aiWins: 0, draws: 0 };
        recordWinnerOutcome(unknown, game([9]));
        expect(unknown.draws).toBe(1);
        expect(unknown.aiWins).toBe(0);
    });

    it('counts human and AI wins', () => {
        const human = { humanWins: 0, aiWins: 0, draws: 0 };
        recordWinnerOutcome(human, game([0]));
        expect(human.humanWins).toBe(1);

        const ai = { humanWins: 0, aiWins: 0, draws: 0 };
        recordWinnerOutcome(ai, game([1]));
        expect(ai.aiWins).toBe(1);
    });

    it('counts multi-winner as draw', () => {
        const stats = { humanWins: 0, aiWins: 0, draws: 0 };
        recordWinnerOutcome(stats, game([0, 1]));
        expect(stats.draws).toBe(1);
    });
});
