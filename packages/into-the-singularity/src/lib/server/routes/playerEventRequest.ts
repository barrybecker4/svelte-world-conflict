import { json } from '@sveltejs/kit';

export type PlayerEventType = 'disconnect' | 'reconnect';

export type ParsedPlayerEventRequest = {
    type: PlayerEventType;
    playerId: string;
    timestamp: number;
};

export type ParsePlayerEventRequestResult =
    | { ok: true; body: ParsedPlayerEventRequest }
    | { ok: false; response: Response };

function isPlayerEventType(value: string): value is PlayerEventType {
    return value === 'disconnect' || value === 'reconnect';
}

export function parsePlayerEventRequest(raw: unknown): ParsePlayerEventRequestResult {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, response: json({ error: 'playerId is required' }, { status: 400 }) };
    }
    const body = raw as { type?: unknown; playerId?: unknown; timestamp?: unknown };
    const playerId = typeof body.playerId === 'string' ? body.playerId : '';
    if (!playerId) {
        return { ok: false, response: json({ error: 'playerId is required' }, { status: 400 }) };
    }
    const typeStr = typeof body.type === 'string' ? body.type : '';
    if (!isPlayerEventType(typeStr)) {
        return { ok: false, response: json({ error: 'Invalid event type' }, { status: 400 }) };
    }
    const timestamp = typeof body.timestamp === 'number' && Number.isFinite(body.timestamp) ? body.timestamp : 0;
    return { ok: true, body: { type: typeStr, playerId, timestamp } };
}
