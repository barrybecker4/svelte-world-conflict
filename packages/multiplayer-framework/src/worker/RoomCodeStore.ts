import { generateRoomCode, parseRoomCode } from '../shared/lobby/roomCode';
import { ROOM_CODE_ALLOCATION_ATTEMPTS } from '../shared/storage/roomCodeIndex';
import { gameStateKeys, type GameStateMeta } from './GameStateStore';

// Fixed lifetime from first assignment, including reservations abandoned before a save.
const ROOM_CODE_TTL_MS = 24 * 60 * 60 * 1000;

/** Both index directions live on one row in the SQLite-backed SharedGameStateDO. */
export class RoomCodeStore {
    constructor(private readonly storage: DurableObjectStorage) {
        storage.sql.exec(`CREATE TABLE IF NOT EXISTS room_codes (
            game_id TEXT NOT NULL,
            scope TEXT NOT NULL,
            code TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            PRIMARY KEY (game_id, scope),
            UNIQUE (scope, code)
        )`);
        storage.sql.exec('CREATE INDEX IF NOT EXISTS room_codes_expiry ON room_codes (expires_at)');
    }

    private assign(scope: string, gameId: string): string | null {
        const sql = this.storage.sql;
        return this.storage.transactionSync(() => {
            const now = Date.now();
            sql.exec('DELETE FROM room_codes WHERE expires_at <= ?', now);
            const [existing] = sql
                .exec<{ code: string }>('SELECT code FROM room_codes WHERE game_id = ? AND scope = ?', gameId, scope)
                .toArray();
            if (existing) return existing.code;

            for (let attempt = 0; attempt < ROOM_CODE_ALLOCATION_ATTEMPTS; attempt++) {
                const code = generateRoomCode();
                const result = sql.exec(
                    `INSERT INTO room_codes (game_id, scope, code, expires_at) VALUES (?, ?, ?, ?)
                     ON CONFLICT (scope, code) DO NOTHING`,
                    gameId,
                    scope,
                    code,
                    now + ROOM_CODE_TTL_MS
                );
                if (result.rowsWritten > 0) return code;
            }
            return null;
        });
    }

    private resolve(scope: string, code: string): string | null {
        const [row] = this.storage.sql
            .exec<{ game_id: string }>(
                'SELECT game_id FROM room_codes WHERE scope = ? AND code = ? AND expires_at > ?',
                scope,
                code,
                Date.now()
            )
            .toArray();
        return row?.game_id ?? null;
    }

    releaseForState(gameId: string): void {
        // /state only knows the global gameId. Leave ambiguous IDs for explicit scoped release.
        this.storage.sql.exec(
            `DELETE FROM room_codes WHERE game_id = ?
             AND (SELECT count(*) FROM room_codes WHERE game_id = ?) = 1`,
            gameId,
            gameId
        );
    }

    async handleRequest(request: Request): Promise<Response> {
        const params = new URL(request.url).searchParams;
        const scope = params.get('scope');
        if (!scope || !/^[a-z0-9][a-z0-9._-]{0,213}$/.test(scope)) {
            return Response.json({ error: 'Invalid game package' }, { status: 400 });
        }
        if (request.method === 'GET') {
            const code = parseRoomCode(params.get('code') ?? '');
            if (!code) return Response.json({ error: 'Invalid room code' }, { status: 400 });
            return Response.json({ gameId: this.resolve(scope, code) }, { headers: { 'Cache-Control': 'no-store' } });
        }
        if (request.method !== 'PUT' && request.method !== 'DELETE') {
            return Response.json({ error: 'Method not allowed' }, { status: 405 });
        }
        const gameId = params.get('gameId');
        if (!gameId?.trim() || gameId.length > 256) {
            return Response.json({ error: 'Invalid gameId' }, { status: 400 });
        }
        if (request.method === 'DELETE') {
            this.storage.sql.exec('DELETE FROM room_codes WHERE game_id = ? AND scope = ?', gameId, scope);
            return new Response(null, { status: 204 });
        }

        const meta = await this.storage.get<GameStateMeta>(gameStateKeys(gameId).metaKey);
        if (meta?.roomClosed) return Response.json({ error: 'Room is closed' }, { status: 409 });
        const code = this.assign(scope, gameId);
        if (!code) return Response.json({ error: 'Room code allocation exhausted' }, { status: 503 });
        return Response.json({ code });
    }
}
