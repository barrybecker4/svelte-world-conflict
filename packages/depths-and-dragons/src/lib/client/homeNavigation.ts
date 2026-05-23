export type JoinByGameIdResult =
    | { type: 'goToGame' }
    | { type: 'openJoinDialog'; slotIndex: number }
    | { type: 'error'; message: string };

export function resolveJoinByGameIdStatus(gameStatus: string, openSlotIndex: number): JoinByGameIdResult {
    if (gameStatus !== 'PENDING') {
        if (gameStatus === 'ACTIVE' || gameStatus === 'PAUSED') {
            return { type: 'goToGame' };
        }
        return { type: 'error', message: 'Game is not accepting new players' };
    }
    if (openSlotIndex < 0) {
        return { type: 'error', message: 'Game is full' };
    }
    return { type: 'openJoinDialog', slotIndex: openSlotIndex };
}

export type NewGameNavigation = '/login?next=/configure' | '/account' | '/configure';

export function resolveHomeNewGameNavigation(opts: {
    emailVerified: boolean;
    isEntitled: boolean;
}): NewGameNavigation {
    if (!opts.emailVerified) return '/login?next=/configure';
    if (!opts.isEntitled) return '/account';
    return '/configure';
}
