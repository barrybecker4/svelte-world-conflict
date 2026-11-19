import { TankBattleRoom } from '#lib/server/room/TankBattleRoom.js';
import type { TankBattleRoomEnv } from './env';

export { TankBattleRoom };

export default {
    async fetch(request: Request, env: TankBattleRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.TANK_BATTLE_ROOM.idFromName(gameId);
            const stub = env.TANK_BATTLE_ROOM.get(id);
            return stub.fetch(request);
        }

        const gameId =
            url.searchParams.get('gameId') ??
            (
                (await request
                    .clone()
                    .json()
                    .catch(() => ({}))) as { gameId?: string }
            ).gameId;

        if (!gameId) {
            return new Response('Missing gameId', { status: 400 });
        }

        const id = env.TANK_BATTLE_ROOM.idFromName(gameId);
        const stub = env.TANK_BATTLE_ROOM.get(id);
        return stub.fetch(request);
    }
};
