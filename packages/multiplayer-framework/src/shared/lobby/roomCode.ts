/**
 * Short party room codes (Jackbox-style): 4 chars, no look-alikes (I/O/0/1).
 */

/** Ambiguous-safe alphabet: letters without I/O, digits without 0/1. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const ROOM_CODE_LENGTH = 4;

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/**
 * Generate a random room code (crypto when available).
 */
export function generateRoomCode(length: number = ROOM_CODE_LENGTH): string {
    const alphabet = ROOM_CODE_ALPHABET;
    const chars: string[] = [];
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(length);
        crypto.getRandomValues(bytes);
        for (let i = 0; i < length; i++) {
            chars.push(alphabet[bytes[i]! % alphabet.length]!);
        }
    } else {
        for (let i = 0; i < length; i++) {
            chars.push(alphabet[Math.floor(Math.random() * alphabet.length)]!);
        }
    }
    return chars.join('');
}

/**
 * Lossy input formatting only. Use parseRoomCode for lookups.
 */
export function normalizeRoomCode(input: string): string {
    return input
        .trim()
        .toUpperCase()
        .split('')
        .filter(ch => ROOM_CODE_ALPHABET.includes(ch))
        .join('')
        .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code: string): boolean {
    return ROOM_CODE_PATTERN.test(code);
}

/**
 * Validate the entire input without stripping characters or truncating IDs and URLs.
 */
export function parseRoomCode(input: string): string | null {
    const code = input.trim().toUpperCase();
    return isValidRoomCode(code) ? code : null;
}
