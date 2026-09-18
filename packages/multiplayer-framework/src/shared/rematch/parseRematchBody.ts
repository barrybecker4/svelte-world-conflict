export type ParseRematchOk = {
    ok: true;
    value: {
        playerSlotIndex: number;
        /** Arena clients may send finished sim state when Pages still has ACTIVE. */
        gameState?: Record<string, unknown>;
    };
};
export type ParseRematchErr = { ok: false; error: string; status: 400 };
export type ParseRematchResult = ParseRematchOk | ParseRematchErr;

export function parseRematchBody(body: unknown): ParseRematchResult {
    if (body === null || typeof body !== 'object') {
        return { ok: false, error: 'Request body must be a JSON object', status: 400 };
    }
    const record = body as Record<string, unknown>;
    if (typeof record.playerSlotIndex !== 'number' || !Number.isInteger(record.playerSlotIndex)) {
        return { ok: false, error: 'playerSlotIndex must be an integer', status: 400 };
    }
    const value: ParseRematchOk['value'] = { playerSlotIndex: record.playerSlotIndex };
    if (record.gameState !== undefined) {
        if (
            record.gameState === null ||
            typeof record.gameState !== 'object' ||
            Array.isArray(record.gameState)
        ) {
            return { ok: false, error: 'gameState must be an object', status: 400 };
        }
        value.gameState = record.gameState as Record<string, unknown>;
    }
    return { ok: true, value };
}
