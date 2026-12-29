import type { CreateGameSeat } from '#lib/GameApiClient.js';

/**
 * Ensure every human seat carries the creator's name.
 * First-time create builds seats before the name prompt, so human seats may still be empty.
 */
export function applyCreatorNameToSeats(seats: CreateGameSeat[], playerName: string): CreateGameSeat[] {
    const name = playerName.trim();
    return seats.map(seat => (seat.kind === 'human' ? { kind: 'human', name } : seat));
}
