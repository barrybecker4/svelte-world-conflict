import { describe, it, expect } from 'vitest';
import { validateResign } from './validateResign';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function record(phase: SplashState['phase'], withPlayer = true): GameRecord {
    return {
        gameId: 'sp-r',
        status: 'ACTIVE',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        playMode: 'room',
        players: withPlayer
            ? [
                  {
                      slotIndex: 0,
                      name: 'A',
                      color: '#51B8FF',
                      isAI: false,
                      stealVolume: 0,
                      ownDrained: 0
                  }
              ]
            : [],
        gameState: {
            gameId: 'sp-r',
            phase,
            players: withPlayer
                ? [
                      {
                          slotIndex: 0,
                          name: 'A',
                          color: '#51B8FF',
                          isAI: false,
                          stealVolume: 0,
                          ownDrained: 0
                      }
                  ]
                : [],
            seats: withPlayer
                ? [
                      {
                          slotIndex: 0,
                          power: 100,
                          paintMode: 'build',
                          paintIndicator: { cell: 0, mode: 'build', active: false },
                          active: true
                      }
                  ]
                : [],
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
            winnerSlotIndices: [],
            fluid: { soupB64: '', occupancyB64: '', particleCount: 0 },
            sfxEvents: [],
            rngSeed: 1,
            rngState: 1
        }
    };
}

describe('validateResign', () => {
    it('rejects when not playing', () => {
        expect(validateResign(record('countdown'), 0)).toEqual({
            ok: false,
            status: 400,
            error: 'Game not active'
        });
    });

    it('rejects missing player', () => {
        expect(validateResign(record('playing', true), 9)).toEqual({
            ok: false,
            status: 400,
            error: 'Player not found'
        });
    });

    it('accepts playing seat', () => {
        expect(validateResign(record('playing'), 0)).toEqual({
            ok: true,
            action: { type: 'resign', slotIndex: 0 }
        });
    });

    it('rejects already eliminated seat', () => {
        const r = record('playing');
        r.gameState!.seats[0]!.active = false;
        expect(validateResign(r, 0)).toEqual({
            ok: false,
            status: 400,
            error: 'Player already eliminated'
        });
    });
});
