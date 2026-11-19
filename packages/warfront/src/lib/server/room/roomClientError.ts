import { ApiError } from '#lib/server/api-utils.js';

/** Maps labeled tick-room client failures like `WarfrontRoom resign failed (404): ...`. */
export function apiErrorFromRoomFailure(error: unknown, label: string): ApiError | null {
    if (!(error instanceof Error)) {
        return null;
    }

    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp(`^${escaped} \\w+ failed \\((\\d+)\\)`).exec(error.message);
    if (!match) {
        return null;
    }

    const status = Number(match[1]);
    if (!Number.isInteger(status) || status < 400 || status > 599) {
        return null;
    }

    return new ApiError(error.message, status);
}
