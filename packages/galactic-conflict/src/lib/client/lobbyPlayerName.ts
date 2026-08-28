export type LobbyPlayerNameResolution = {
    playerName: string;
    nameConfirmed: boolean;
    prefilledFromPlatform: boolean;
};

/** Local lobby name wins; otherwise prefill from platform display name. */
export function resolveLobbyPlayerName(
    storedName: string | null | undefined,
    platformDisplayName: string | null | undefined
): LobbyPlayerNameResolution {
    const stored = storedName?.trim();
    if (stored) {
        return { playerName: stored, nameConfirmed: true, prefilledFromPlatform: false };
    }

    const platform = platformDisplayName?.trim();
    if (platform) {
        return { playerName: platform, nameConfirmed: true, prefilledFromPlatform: true };
    }

    return { playerName: '', nameConfirmed: false, prefilledFromPlatform: false };
}
