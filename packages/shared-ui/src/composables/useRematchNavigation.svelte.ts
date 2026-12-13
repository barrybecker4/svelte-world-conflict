/**
 * Shared copy for rematch waiting rooms (passed as WaitingRoomShell `waitingText`).
 */
export const REMATCH_WAITING_TEXT =
    'Rematch starts automatically when every player is here. The host can also start early.';

type RematchWaitingSlot = { type: string; reservedFor?: string };

/**
 * Rematch lobby status: name peers still deciding (Open + reservedFor), else default copy.
 */
export function buildRematchWaitingText(game: {
    pendingConfiguration?: { playerSlots?: RematchWaitingSlot[] };
}): string {
    const waiting = (game.pendingConfiguration?.playerSlots ?? [])
        .filter(s => s.type === 'Open' && s.reservedFor?.trim())
        .map(s => s.reservedFor!.trim());
    if (waiting.length === 0) return REMATCH_WAITING_TEXT;
    const names =
        waiting.length === 1 ? waiting[0] : `${waiting.slice(0, -1).join(', ')} and ${waiting[waiting.length - 1]}`;
    return `Waiting for ${names}. Rematch starts automatically when every player is here. The host can also start early.`;
}

export type EnterRematchGameOptions = {
    rematchId: string;
    /** Persist the player's seat for the new gameId before navigating. */
    persistSeat: (rematchId: string) => void;
    /** Navigate to the rematch game page (e.g. goto(`/game/${id}`)). */
    gotoGame: (rematchId: string) => void | Promise<void>;
    /** Optional cleanup after navigation (reload room state, reset UI). */
    afterEnter?: (rematchId: string) => void | Promise<void>;
};

export type UseRematchNavigationOptions = {
    /** Create rematch via API; return the new rematchGameId. */
    createRematch: () => Promise<string>;
    /** Current rematchGameId from the completed source game, if any. */
    getRematchGameId: () => string | undefined;
    persistSeat: (rematchId: string) => void;
    gotoGame: (rematchId: string) => void | Promise<void>;
    afterEnter?: (rematchId: string) => void | Promise<void>;
    /** Called after a successful create so the local completed game can show Join rematch. */
    onRematchLinked?: (rematchGameId: string) => void;
    /** Called when rematch fails and the game-over UI should reopen. */
    onRematchFailed?: () => void;
};

export async function enterRematchGame(options: EnterRematchGameOptions): Promise<void> {
    options.persistSeat(options.rematchId);
    await options.gotoGame(options.rematchId);
    if (options.afterEnter) {
        await options.afterEnter(options.rematchId);
    }
}

/**
 * Busy/error state + Rematch / Join rematch handlers shared across game-over UIs.
 */
export function useRematchNavigation(options: UseRematchNavigationOptions) {
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);

    async function enter(rematchId: string) {
        rematchError = null;
        await enterRematchGame({
            rematchId,
            persistSeat: options.persistSeat,
            gotoGame: options.gotoGame,
            afterEnter: options.afterEnter
        });
    }

    async function handleRematch() {
        if (rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const rematchGameId = await options.createRematch();
            options.onRematchLinked?.(rematchGameId);
            await enter(rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
            options.onRematchFailed?.();
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (rematchBusy) return;
        if (!options.getRematchGameId()) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            // Idempotent POST /rematch claims the caller's Open/reserved seat before navigate.
            const rematchGameId = await options.createRematch();
            options.onRematchLinked?.(rematchGameId);
            await enter(rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to join rematch';
            options.onRematchFailed?.();
        } finally {
            rematchBusy = false;
        }
    }

    return {
        get rematchBusy() {
            return rematchBusy;
        },
        get rematchError() {
            return rematchError;
        },
        set rematchError(value: string | null) {
            rematchError = value;
        },
        handleRematch,
        handleJoinRematch,
        enterRematchGame: enter
    };
}
