import { describe, it, expect, vi } from 'vitest';
import {
    interpretPutStateSaveResponse,
    parseGetStateGameRecordResponse,
    parseGetStateMetaResponse
} from '../workerGameStateHttpHelpers';
import { RemoteVersionConflictError } from '../versionConflict';

vi.mock('multiplayer-framework/shared', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
}

describe('workerGameStateHttpHelpers', () => {
    describe('parseGetStateMetaResponse', () => {
        it('returns null on 404', async () => {
            expect(await parseGetStateMetaResponse(new Response(null, { status: 404 }))).toBeNull();
        });

        it('returns lastUpdateAt when present', async () => {
            const res = jsonResponse(200, { lastUpdateAt: 42 });
            expect(await parseGetStateMetaResponse(res)).toEqual({ lastUpdateAt: 42 });
        });

        it('returns null when lastUpdateAt is not a number', async () => {
            const res = jsonResponse(200, { lastUpdateAt: 'x' });
            expect(await parseGetStateMetaResponse(res)).toBeNull();
        });
    });

    describe('parseGetStateGameRecordResponse', () => {
        it('returns gameRecord field', async () => {
            const record = { gameId: 'g1', status: 'PENDING' };
            const res = jsonResponse(200, { gameRecord: record });
            expect(await parseGetStateGameRecordResponse(res)).toEqual(record);
        });

        it('returns null on 404', async () => {
            expect(await parseGetStateGameRecordResponse(new Response(null, { status: 404 }))).toBeNull();
        });
    });

    describe('interpretPutStateSaveResponse', () => {
        it('throws RemoteVersionConflictError on 409', async () => {
            const res = jsonResponse(409, { actualLastUpdateAt: 99, expectedLastUpdateAt: 1 });
            await expect(interpretPutStateSaveResponse(res, 5)).rejects.toMatchObject({
                name: 'RemoteVersionConflict',
                actualLastUpdateAt: 99
            });
        });

        it('returns lastUpdateAt on success', async () => {
            const res = jsonResponse(200, { success: true, lastUpdateAt: 123 });
            expect(await interpretPutStateSaveResponse(res)).toBe(123);
        });

        it('throws when lastUpdateAt missing on 200', async () => {
            const res = jsonResponse(200, { success: true });
            await expect(interpretPutStateSaveResponse(res)).rejects.toThrow(/did not return lastUpdateAt/);
        });
    });
});
