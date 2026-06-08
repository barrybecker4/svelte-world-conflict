import type { PlayerSetup } from '@dnd/game-core/types';

export { TEST_PLAYERS, TIMEOUTS } from 'e2e-shared/constants/test-players';

export const MINIMAL_PLAYER_SETUP: PlayerSetup = {
    characterName: 'Aldric',
    charClass: 'Fighter',
    race: 'Human',
    gender: 'Male'
};

export function playerSetupForName(playerName: string): PlayerSetup {
    return { ...MINIMAL_PLAYER_SETUP, characterName: playerName };
}
