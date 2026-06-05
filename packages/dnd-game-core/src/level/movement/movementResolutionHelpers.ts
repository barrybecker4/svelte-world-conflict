import type { MapUpdate } from '../../bookkeeping/schema';
import { requireLevelConstraints } from '../constraints/levelConstraints';

export function buildAcceptedUpdate(
    fromRoomId: string,
    toRoomId: string,
    movingSlots: number[],
    levelTransition?: MapUpdate['levelTransition']
): MapUpdate {
    const reveal: NonNullable<MapUpdate['reveal']> = [{ roomId: toRoomId }];
    if (fromRoomId !== toRoomId) {
        reveal.push({ roomId: fromRoomId });
    }
    const move: NonNullable<MapUpdate['move']> = movingSlots.map((slot) => ({
        slot: String(slot),
        locationId: toRoomId
    }));
    return {
        reveal,
        move: fromRoomId !== toRoomId ? move : undefined,
        ...(levelTransition ? { levelTransition } : {})
    };
}

export function normalizeLabel(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function roomIdFromLabel(
    constraints: ReturnType<typeof requireLevelConstraints>,
    levelId: string,
    label: string
): string | undefined {
    const norm = normalizeLabel(label);
    if (!norm) return undefined;
    const rooms = constraints.requiredRooms.filter((r) => r.levelId === levelId);
    for (const room of rooms) {
        const roomNorm = normalizeLabel(room.label);
        const idNorm = normalizeLabel(room.roomId.replace(/-/g, ' '));
        if (norm === roomNorm || norm === idNorm) return room.roomId;
        if (roomNorm.includes(norm) || norm.includes(roomNorm)) return room.roomId;
        if (idNorm.includes(norm) || norm.includes(idNorm)) return room.roomId;
    }
    return undefined;
}
