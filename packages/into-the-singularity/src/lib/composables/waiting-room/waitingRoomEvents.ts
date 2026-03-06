export function fireWaitingRoomStarted(
    dispatch: (event: string, detail?: unknown) => void,
    gameId: string,
    getOnGameStarted:
        | (() => ((event: CustomEvent<{ gameId: string }>) => void) | undefined)
        | undefined
): void {
    dispatch('gameStarted', { gameId });
    const onGameStarted = getOnGameStarted?.();
    if (!onGameStarted) return;
    onGameStarted(new CustomEvent('gameStarted', { detail: { gameId } }));
}

export function fireWaitingRoomLeft(
    dispatch: (event: string) => void,
    getOnGameLeft: (() => (() => void) | undefined) | undefined
): void {
    dispatch('gameLeft');
    const onGameLeft = getOnGameLeft?.();
    if (!onGameLeft) return;
    onGameLeft();
}
