export const ITS_GAME_RECORD_KEY_PREFIX = 'its_game:';

export function itsGameRecordKey(gameId: string): string {
    return `${ITS_GAME_RECORD_KEY_PREFIX}${gameId}`;
}

export function gameIdFromItsGameRecordKey(keyName: string): string {
    return keyName.startsWith(ITS_GAME_RECORD_KEY_PREFIX) ? keyName.slice(ITS_GAME_RECORD_KEY_PREFIX.length) : keyName;
}
