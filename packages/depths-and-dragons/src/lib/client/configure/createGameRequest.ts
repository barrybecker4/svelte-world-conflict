import { MAX_PLAYERS, MIN_PLAYERS } from '@dnd/game-core/player/limits';
import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
import type { PlayerSetup, GameDifficulty, NarrativeVerbosity } from '@dnd/game-core/types';

export function clampPlayerSeats(n: number): number {
    return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.trunc(n)));
}

export type CreateGameFormState = {
    playerName: string;
    characterName: string;
    selectedRace: CharacterRace;
    selectedClass: CharacterClass;
    selectedGender: CharacterGender;
    maxPlayers: number;
    scenarioId: string;
    difficulty: GameDifficulty;
    narrativeVerbosity: NarrativeVerbosity;
    consistentSceneImages: boolean;
    largeSceneImages: boolean;
    narrativeModel: string;
};

export function buildCreateGameRequest(form: CreateGameFormState, claimId: string) {
    const seats = clampPlayerSeats(form.maxPlayers);
    const characterName = form.characterName.trim() || form.playerName;
    const playerSetup: PlayerSetup = {
        characterName,
        race: form.selectedRace,
        charClass: form.selectedClass,
        gender: form.selectedGender
    };
    return {
        playerName: form.playerName,
        maxPlayers: seats,
        scenarioId: form.scenarioId,
        difficulty: form.difficulty,
        narrativeVerbosity: form.narrativeVerbosity,
        claimId,
        consistentSceneImages: form.consistentSceneImages,
        largeSceneImages: form.largeSceneImages,
        narrativeModel: form.narrativeModel,
        playerSetup,
        characterName
    };
}
