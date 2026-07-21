export interface SetCellResult {
    ok: boolean;
    reason?: string;
    gameEnded?: boolean;
}

export function reject(reason: string): SetCellResult {
    return { ok: false, reason };
}
