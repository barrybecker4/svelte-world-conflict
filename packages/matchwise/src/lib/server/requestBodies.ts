import type { EndCondition, FirstToNTarget, HintLevel, TimedSeconds } from '#lib/game/types.js';
import { FIRST_TO_N_PRESETS, HINT_LEVELS, TIMED_SECONDS_PRESETS } from '#lib/game/constants.js';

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
    endCondition?: EndCondition;
    timedSeconds?: TimedSeconds;
    firstToN?: FirstToNTarget;
    hintLevel?: HintLevel;
    /** Legacy; migrated in resolveCreateGameOptions. */
    showTriads?: boolean;
}

export interface RematchBody {
    playerSlotIndex: number;
}

export interface ExpireBody {
    playerSlotIndex: number;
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

function parseSlotBody(body: unknown): ParseResult<{ playerSlotIndex: number }> {
    if (body === null || typeof body !== 'object') {
        return fail('Request body must be a JSON object');
    }
    const record = body as Record<string, unknown>;
    const slot = record.playerSlotIndex;
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0) {
        return fail('playerSlotIndex is required');
    }
    return { ok: true, value: { playerSlotIndex: slot } };
}

export function parseRematchBody(body: unknown): ParseResult<RematchBody> {
    return parseSlotBody(body);
}

export function parseExpireBody(body: unknown): ParseResult<ExpireBody> {
    return parseSlotBody(body);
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
    if (record.endCondition !== undefined) {
        if (record.endCondition !== 'classic' && record.endCondition !== 'timed' && record.endCondition !== 'firstToN') {
            return fail('endCondition must be classic, timed, or firstToN');
        }
        value.endCondition = record.endCondition;
    }
    if (record.timedSeconds !== undefined) {
        if (typeof record.timedSeconds !== 'number' || !(TIMED_SECONDS_PRESETS as number[]).includes(record.timedSeconds)) {
            return fail('timedSeconds must be 180, 300, or 600');
        }
        value.timedSeconds = record.timedSeconds as TimedSeconds;
    }
    if (record.firstToN !== undefined) {
        if (typeof record.firstToN !== 'number' || !(FIRST_TO_N_PRESETS as number[]).includes(record.firstToN)) {
            return fail('firstToN must be 3, 5, 7, or 10');
        }
        value.firstToN = record.firstToN as FirstToNTarget;
    }
    if (record.hintLevel !== undefined) {
        if (typeof record.hintLevel !== 'string' || !(HINT_LEVELS as string[]).includes(record.hintLevel)) {
            return fail('hintLevel must be off, pulse, nudge, partial, or reveal');
        }
        value.hintLevel = record.hintLevel as HintLevel;
    }
    if (record.showTriads !== undefined) {
        if (typeof record.showTriads !== 'boolean') {
            return fail('showTriads must be a boolean');
        }
        value.showTriads = record.showTriads;
    }
    return { ok: true, value };
}
