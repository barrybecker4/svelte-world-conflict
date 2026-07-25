export interface SetCellResult {
    ok: boolean;
    reason?: string;
    gameEnded?: boolean;
    mistake?: boolean;
    eliminated?: boolean;
}

export function reject(reason: string): SetCellResult {
    return { ok: false, reason };
}
