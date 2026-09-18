import { postJsonRejectingConflict } from './namedSeatGameApi';

export type RematchApiResponse<TGame = unknown> = {
    rematchGameId: string;
    game: TGame;
    created: boolean;
};

export type RematchArriveApiResponse<TGame = unknown> = {
    started: boolean;
    game: TGame;
};

export function postRematch<TGame = unknown>(
    gameId: string,
    playerSlotIndex: number,
    gameState?: unknown
): Promise<RematchApiResponse<TGame>> {
    const body: { playerSlotIndex: number; gameState?: unknown } = { playerSlotIndex };
    if (gameState !== undefined) {
        body.gameState = gameState;
    }
    return postJsonRejectingConflict(`/api/game/${gameId}/rematch`, body, 'create rematch');
}

export function postRematchArrive<TGame = unknown>(
    gameId: string,
    playerSlotIndex: number
): Promise<RematchArriveApiResponse<TGame>> {
    return postJsonRejectingConflict(
        `/api/game/${gameId}/arrive`,
        { playerSlotIndex },
        'record rematch arrival'
    );
}
