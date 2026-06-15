import { describe, expect, it } from 'vitest';
import { buildCreateGameRequest, clampPlayerSeats } from './createGameRequest';

describe('clampPlayerSeats', () => {
    it('clamps below minimum to minimum', () => {
        expect(clampPlayerSeats(0)).toBe(1);
    });

    it('clamps above maximum to maximum', () => {
        expect(clampPlayerSeats(99)).toBe(6);
    });
});

describe('buildCreateGameRequest', () => {
    it('uses player name when character name is blank', () => {
        const request = buildCreateGameRequest(
            {
                playerName: 'Barry',
                characterName: '   ',
                selectedRace: 'Human',
                selectedClass: 'Fighter',
                selectedGender: 'Male',
                maxPlayers: 3,
                scenarioId: 'test',
                difficulty: 'medium',
                narrativeVerbosity: 'terse',
                consistentSceneImages: true,
                largeSceneImages: false,
                narrativeModel: 'default'
            },
            'claim-1'
        );
        expect(request.characterName).toBe('Barry');
        expect(request.playerSetup.characterName).toBe('Barry');
        expect(request.maxPlayers).toBe(3);
        expect(request.claimId).toBe('claim-1');
    });
});
