import { isValidRoomCode, parseRoomCode } from '../lobby/roomCode';
import { getWorkerHttpUrl, type WebSocketConfig } from '../platform/config';

export interface RoomCodeRegistry {
    assign(gameId: string): Promise<string>;
    resolve(code: string): Promise<string | null>;
    release(gameId: string): Promise<void>;
}

/** Reserve before the first write so the record and its lobby announcement agree. */
export async function withRoomCode<T extends { gameId: string; status: string; roomCode?: string }, R>(
    registry: RoomCodeRegistry,
    game: T,
    save: () => Promise<R>
): Promise<R> {
    const reserved = game.status === 'PENDING' && !game.roomCode;
    const closing = game.status !== 'PENDING' ? game.roomCode : undefined;
    if (reserved) game.roomCode = await registry.assign(game.gameId);
    if (closing) delete game.roomCode;
    let result: R;
    try {
        result = await save();
    } catch (error) {
        if (closing) game.roomCode = closing;
        if (reserved) {
            delete game.roomCode;
            await registry.release(game.gameId);
        }
        throw error;
    }
    if (closing) await registry.release(game.gameId);
    return result;
}

/**
 * Server-side client for one game package. Reserve before publishing a PENDING game,
 * release on failed creation, and verify the resolved game is still joinable.
 */
export function createRoomCodeRegistry(
    config: WebSocketConfig,
    scope: string,
    useLocal: boolean | (() => boolean)
): RoomCodeRegistry {
    function endpoint(): URL {
        const local = typeof useLocal === 'function' ? useLocal() : useLocal;
        const url = new URL('/room-code', getWorkerHttpUrl(config, local));
        url.searchParams.set('scope', scope);
        return url;
    }

    async function request(method: 'GET' | 'PUT' | 'DELETE', value: string): Promise<Response> {
        const url = endpoint();
        url.searchParams.set(method === 'GET' ? 'code' : 'gameId', value);
        const response = await fetch(url.toString(), { method, signal: AbortSignal.timeout(3000) });
        if (!response.ok) throw new Error(`Room code ${method} failed (${response.status})`);
        return response;
    }

    return {
        async assign(gameId) {
            const response = await request('PUT', gameId);
            const { code } = (await response.json()) as { code?: unknown };
            if (typeof code !== 'string' || !isValidRoomCode(code)) throw new Error('Invalid room code response');
            return code;
        },
        async resolve(input) {
            const code = parseRoomCode(input);
            if (!code) return null;
            const response = await request('GET', code);
            const { gameId } = (await response.json()) as { gameId?: unknown };
            if (gameId === null || (typeof gameId === 'string' && gameId)) return gameId;
            throw new Error('Invalid room lookup response');
        },
        async release(gameId) {
            await request('DELETE', gameId);
        }
    };
}
