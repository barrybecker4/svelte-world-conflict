export type ParseOk<T> = { ok: true; value: T };
export type ParseErr = { ok: false; error: string; status: 400 };
export type ParseResult<T> = ParseOk<T> | ParseErr;

export interface ClaimBody {
    playerSlotIndex: number;
    cardIds: [string, string, string];
}

export interface CreateGameBody {
    playerName: string;
    maxPlayers?: number;
    showTriads?: boolean;
}

function fail(error: string): ParseErr {
    return { ok: false, error, status: 400 };
}

export function parseClaimBody(body: unknown): ParseResult<ClaimBody> {
    if (body === null || typeof body !== 'object') {
        return fail('Request body must be a JSON object');
    }
    const record = body as Record<string, unknown>;
    const slot = record.playerSlotIndex;
    const cardIds = record.cardIds;

    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0) {
        return fail('playerSlotIndex is required');
    }
    if (!Array.isArray(cardIds) || cardIds.length !== 3 || !cardIds.every(id => typeof id === 'string')) {
        return fail('cardIds must contain exactly three card ids');
    }

    return {
        ok: true,
        value: {
            playerSlotIndex: slot,
            cardIds: cardIds as [string, string, string]
        }
    };
}

export function parseCreateGameBody(body: unknown): ParseResult<CreateGameBody> {
    if (body === null || typeof body !== 'object') {
        return fail('Request body must be a JSON object');
    }
    const record = body as Record<string, unknown>;
    const playerName = typeof record.playerName === 'string' ? record.playerName.trim() : '';
    if (!playerName) {
        return fail('Player name is required');
    }

    const value: CreateGameBody = { playerName };
    if (record.maxPlayers !== undefined) {
        if (typeof record.maxPlayers !== 'number') {
            return fail('maxPlayers must be a number');
        }
        value.maxPlayers = record.maxPlayers;
    }
    if (record.showTriads !== undefined) {
        if (typeof record.showTriads !== 'boolean') {
            return fail('showTriads must be a boolean');
        }
        value.showTriads = record.showTriads;
    }
    return { ok: true, value };
}
