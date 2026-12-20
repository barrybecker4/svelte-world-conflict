import type { GameRecord } from '#lib/game/types.js';
import type { MonetaryStandard } from '#lib/game/types/core.js';
import { buildMacroRecapHighlights, type MacroRecapHistoryEntry } from '#lib/game/macro/buildMacroRecapHighlights.js';
import { getGameEndReasonText } from '#lib/composables/useGameEndState.js';

export interface PostGameSharePayload {
    gameId: string;
    gameUrl: string;
    status?: string;
    winnerCompanyName?: string;
    endReason?: GameRecord['endReason'];
    completedAt?: number;
    macroHistory: MacroRecapHistoryEntry[];
    currentDate: string;
    achievedMilestones?: string[];
    singularityReached?: boolean;
    extinctionReached?: boolean;
    occurredEventIds?: readonly string[];
    monetaryStandard?: MonetaryStandard;
    variantSalt?: string;
}

function formatCompletedAt(ms: number | undefined): string {
    if (ms == null || !Number.isFinite(ms)) return '';
    try {
        return new Date(ms).toISOString().slice(0, 10);
    } catch {
        return '';
    }
}

/**
 * Plain-text blurb for clipboard / Web Share API (no new server endpoint).
 */
export function buildPostGameShareText(payload: PostGameSharePayload): string {
    const title = 'Into the Singularity — game recap';
    const lines: string[] = [title, payload.gameUrl, ''];

    if (payload.winnerCompanyName?.trim()) {
        lines.push(`Winner: ${payload.winnerCompanyName.trim()}`);
    }
    if (payload.endReason) {
        lines.push(`Outcome: ${getGameEndReasonText(payload.endReason)}`);
    }
    const completed = formatCompletedAt(payload.completedAt);
    if (completed) {
        lines.push(`Completed: ${completed}`);
    }

    const macroBullets = buildMacroRecapHighlights({
        macroHistory: payload.macroHistory,
        currentDate: payload.currentDate,
        achievedMilestones: payload.achievedMilestones,
        singularityReached: payload.singularityReached,
        extinctionReached: payload.extinctionReached,
        endReason: payload.endReason,
        winnerName: payload.winnerCompanyName ?? null,
        occurredEventIds: payload.occurredEventIds,
        monetaryStandard: payload.monetaryStandard,
        variantSalt: payload.variantSalt ?? payload.gameId
    }).slice(0, 4);

    if (macroBullets.length > 0) {
        lines.push('');
        lines.push('Macro highlights:');
        for (const b of macroBullets) {
            lines.push(`• ${b}`);
        }
    }

    if (payload.gameUrl && new URL(payload.gameUrl).pathname !== '/') {
        lines.push('');
        lines.push(`Spectate / replay: ${payload.gameUrl}?spectate=1`);
    }

    return lines.join('\n');
}
