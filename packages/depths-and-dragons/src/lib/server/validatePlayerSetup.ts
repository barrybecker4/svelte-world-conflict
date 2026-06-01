import type { PlayerSetup } from '@dnd/game-core/types';
import {
    normalizeCharacterClass,
    normalizeCharacterGender,
    normalizeCharacterRace
} from '@dnd/game-core/character/characterOptions';
import { isRaceClassAllowed } from '@dnd/game-core/character/raceClassRestrictions';

export function validatePlayerSetup(setup: unknown): { valid: boolean; error?: string; setup?: PlayerSetup } {
    if (!setup || typeof setup !== 'object') {
        return { valid: false, error: 'Character setup is required' };
    }

    const raw = setup as Partial<PlayerSetup>;
    const characterName = typeof raw.characterName === 'string' ? raw.characterName.trim() : '';
    if (!characterName) {
        return { valid: false, error: 'Character name is required' };
    }

    const charClass = typeof raw.charClass === 'string' ? normalizeCharacterClass(raw.charClass) : undefined;
    if (!charClass) {
        return { valid: false, error: 'Invalid class' };
    }

    const race = typeof raw.race === 'string' ? normalizeCharacterRace(raw.race) : undefined;
    if (!race) {
        return { valid: false, error: 'Invalid race' };
    }

    const gender = typeof raw.gender === 'string' ? normalizeCharacterGender(raw.gender) : undefined;
    if (!gender) {
        return { valid: false, error: 'Invalid gender' };
    }

    if (!isRaceClassAllowed(race, charClass)) {
        return { valid: false, error: `${race} cannot be a ${charClass} for this table's race/class limits` };
    }

    return {
        valid: true,
        setup: { characterName, charClass, race, gender }
    };
}
