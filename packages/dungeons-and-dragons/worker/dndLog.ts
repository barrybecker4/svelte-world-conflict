import { logger } from 'multiplayer-framework/shared';

export function dndLog(
    gameId: string,
    phase: string,
    detail?: Record<string, unknown> | string
): void {
    const suffix =
        detail === undefined ? '' : typeof detail === 'string' ? ` ${detail}` : ` ${JSON.stringify(detail)}`;
    logger.info(`[DndSession:${gameId}] ${phase}${suffix}`);
}

export function dndWarn(
    gameId: string,
    phase: string,
    detail?: Record<string, unknown> | string
): void {
    const suffix =
        detail === undefined ? '' : typeof detail === 'string' ? ` ${detail}` : ` ${JSON.stringify(detail)}`;
    logger.warn(`[DndSession:${gameId}] ${phase}${suffix}`);
}

export function dndError(
    gameId: string,
    phase: string,
    detail?: Record<string, unknown> | string | Error
): void {
    const suffix =
        detail === undefined
            ? ''
            : detail instanceof Error
              ? ` ${detail.message}`
              : typeof detail === 'string'
                ? ` ${detail}`
                : ` ${JSON.stringify(detail)}`;
    logger.error(`[DndSession:${gameId}] ${phase}${suffix}`);
}
