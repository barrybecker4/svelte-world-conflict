import type { GameRecord } from '../types';
import { formatSceneEnvironmentForImage, resolveAnchorRoomId } from './environmentContext';

/** Current mapped room id per slot key (`"0"`, `"1"`, …). */
export function partyRoomIdsBySlot(game: GameRecord, slots: number[]): Record<string, string> {
    const map = game.dnd.explorationMap;
    const out: Record<string, string> = {};
    if (!map) return out;
    for (const slot of slots) {
        const roomId = map.positions[String(slot)]?.trim();
        if (roomId && map.locations[roomId]) {
            out[String(slot)] = roomId;
        }
    }
    return out;
}

export function partyRoomsChanged(
    before: Record<string, string>,
    after: Record<string, string>
): boolean {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
        if ((before[key] ?? '') !== (after[key] ?? '')) return true;
    }
    return false;
}

/** Deterministic Flux prompt when the DM omitted `<IMAGE>` after a mapped room change. */
export function fallbackSceneImagePromptForRoomChange(
    game: GameRecord,
    anchorSlot: number
): string | undefined {
    const roomId = resolveAnchorRoomId(game, anchorSlot);
    if (!roomId) return undefined;
    const label = game.dnd.explorationMap?.locations[roomId]?.label?.trim() || roomId;
    const env = formatSceneEnvironmentForImage(game, anchorSlot);
    const base = `The adventurers enter ${label}. Cinematic fantasy scene of the party in this place.`;
    return env ? `${base} ${env}` : base;
}

/**
 * Prefer the DM `<IMAGE>` prompt; if missing and the party changed rooms, use map-derived art.
 */
export function resolveSceneImagePrompt(input: {
    narrativePrompt: string | null | undefined;
    roomsChanged: boolean;
    game: GameRecord;
    anchorSlot: number;
}): string | null {
    const fromNarrative = input.narrativePrompt?.trim();
    if (fromNarrative) return fromNarrative;
    if (!input.roomsChanged) return null;
    return fallbackSceneImagePromptForRoomChange(input.game, input.anchorSlot) ?? null;
}
