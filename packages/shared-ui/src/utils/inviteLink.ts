import { isValidRoomCode } from './roomCode';

export function requireRoomCode(input: string): string {
    const code = input.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
        throw new Error('Enter a four-character room code using letters or numbers, excluding I, O, 0 and 1.');
    }
    return code;
}

export function buildRoomInviteUrl(roomCode: string, origin?: string): string {
    const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
    return `${base.replace(/\/$/, '')}/join/${requireRoomCode(roomCode)}`;
}

/** @deprecated Use buildRoomInviteUrl when the room code is available. */
export function buildGameInviteUrl(gameId: string, origin?: string): string {
    const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
    return `${base}/game/${gameId}`;
}
