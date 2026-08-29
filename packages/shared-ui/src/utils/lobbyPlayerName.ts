export type LobbyPlayerNameResolution = {
    playerName: string;
    nameConfirmed: boolean;
    prefilledFromPlatform: boolean;
};

/** Placeholder labels from the UI (`Player 1`, etc.) are not real chosen names. */
export function isGenericPlayerLabel(name: string | null | undefined): boolean {
    const trimmed = name?.trim() ?? '';
    if (!trimmed) return true;
    return /^player\s*\d+$/i.test(trimmed);
}

/**
 * Resolve lobby / configure creator name.
 * When a platform display name is present (signed-in), it wins so SSO identity
 * is consistent across games. Guests still use a real localStorage name.
 */
export function resolveLobbyPlayerName(
    storedName: string | null | undefined,
    platformDisplayName: string | null | undefined
): LobbyPlayerNameResolution {
    const stored = storedName?.trim() ?? '';
    const platform = platformDisplayName?.trim() ?? '';

    if (platform) {
        return { playerName: platform, nameConfirmed: true, prefilledFromPlatform: true };
    }

    if (stored && !isGenericPlayerLabel(stored)) {
        return { playerName: stored, nameConfirmed: true, prefilledFromPlatform: false };
    }

    if (stored) {
        return { playerName: stored, nameConfirmed: true, prefilledFromPlatform: false };
    }

    return { playerName: '', nameConfirmed: false, prefilledFromPlatform: false };
}

/** Apply resolved creator name onto the YOU (slot 0 Set) entry. */
export function withCreatorPlayerName<T extends { slotIndex: number; type: string; name?: string }>(
    slots: T[],
    creatorName: string
): T[] {
    const name = creatorName.trim();
    if (!name) return slots;
    return slots.map(slot =>
        slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot
    );
}
