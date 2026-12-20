import { parseRoomCode } from '../../shared/lobby/roomCode';
import type { RoomCodeRegistry } from '../../shared/storage/roomCodeRegistry';

type Room = { status: string; roomCode?: string };
type LookupRequest = { params: { code?: string }; platform?: unknown };

export function createRoomCodeLookupHandler(
    registry: Pick<RoomCodeRegistry, 'resolve'>,
    load: (gameId: string, platform: any) => Promise<Room | null>
) {
    return async ({ params, platform }: LookupRequest): Promise<Response> => {
        const headers = { 'Cache-Control': 'no-store' };
        const fail = (status: number, error: string) => Response.json({ error }, { headers, status });
        const code = parseRoomCode(params.code ?? '');
        if (!code) return fail(400, 'Enter a valid four-character room code.');
        try {
            const gameId = await registry.resolve(code);
            const room = gameId ? await load(gameId, platform) : null;
            if (!room || room.status !== 'PENDING' || room.roomCode !== code) {
                return fail(404, 'Room not found or no longer open. Check the code with the host.');
            }
            return Response.json({ gameId }, { headers });
        } catch {
            return fail(503, 'Could not reach the room service. Try again.');
        }
    };
}
