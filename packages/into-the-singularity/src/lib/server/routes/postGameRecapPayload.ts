import { getEndGameStandings } from '#lib/composables/game-end/endGameSummary.js';
import type { MacroRecapHistoryEntry } from '#lib/game/macro/buildMacroRecapHighlights.js';
import { buildMacroRecapHighlights } from '#lib/game/macro/buildMacroRecapHighlights.js';
import { buildMacroWhatIfOneLiner } from '#lib/game/macro/buildMacroWhatIfOneLiner.js';
import { getMilestone } from '#lib/game/techTree/techTree.js';
import type { GameEvent, GameRecord, GameState } from '#lib/game/types.js';
import { getWinnerCompanyName } from '#lib/server/game/lifecycle/getWinnerCompanyName.js';

export interface PostGameRecapKeyMilestone {
    id: string;
    name: string;
}

export interface PostGameRecapRanking {
    rank: number;
    companyId: string;
    companyName: string;
    playerName: string;
    industry: string;
    stance: string;
    difficulty: string;
    netWorth: number;
}

export interface PostGameRecapPayload {
    gameId: string;
    status: 'COMPLETED';
    completedAt: number | null;
    endDate: string;
    endReason?: GameRecord['endReason'];
    winnerCompanyId?: string;
    winnerName: string | null;
    rankings: PostGameRecapRanking[];
    keyMilestones: {
        global: PostGameRecapKeyMilestone[];
        fromEventLog: PostGameRecapKeyMilestone[];
    };
    macro: { highlights: string[] };
    whatIfLine: string;
}

function formatEndDate(state: GameState): string {
    const d = state.currentDate;
    if (d instanceof Date) return d.toISOString();
    return String(d);
}

function capGlobalMilestoneIds(ids: string[]): string[] {
    if (ids.length <= 8) return [...ids];
    return [...new Set([...ids.slice(0, 3), ...ids.slice(-5)])];
}

function toKeyMilestones(ids: string[]): PostGameRecapKeyMilestone[] {
    return ids.map(id => ({ id, name: getMilestone(id)?.name ?? id }));
}

function eventTimestampMs(e: GameEvent): number {
    const t = e.timestamp;
    if (t instanceof Date) return t.getTime();
    return new Date(t as string).getTime();
}

function milestonesFromEventLog(events: GameEvent[]): PostGameRecapKeyMilestone[] {
    const chronological = [...events].sort((a, b) => eventTimestampMs(a) - eventTimestampMs(b));
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const e of chronological) {
        if (e.type !== 'tech_unlock') continue;
        const m = (e.data as { milestone?: string } | undefined)?.milestone;
        if (!m || typeof m !== 'string' || seen.has(m)) continue;
        seen.add(m);
        ids.push(m);
    }
    return toKeyMilestones(ids);
}

function macroHistoryAsRecapEntries(state: GameState): MacroRecapHistoryEntry[] {
    return (state.macroHistory ?? []).map(entry => ({
        date: entry.date,
        indicators: entry.indicators
    }));
}

function standingsToRankings(rows: ReturnType<typeof getEndGameStandings>): PostGameRecapRanking[] {
    return rows.map(r => ({
        rank: r.rank,
        companyId: r.companyId,
        companyName: r.companyName,
        playerName: r.playerName,
        industry: r.industry,
        stance: r.stance,
        difficulty: r.difficulty,
        netWorth: r.netWorth
    }));
}

export function buildPostGameRecapPayload(game: GameRecord): PostGameRecapPayload {
    const state = game.gameState;
    if (!state) {
        throw new Error('buildPostGameRecapPayload requires gameState');
    }

    const achieved = state.macro?.achievedMilestones ?? [];
    const standings = getEndGameStandings(state, game.players, null);
    const winnerName = getWinnerCompanyName(game);
    const macroCtx = {
        macroHistory: macroHistoryAsRecapEntries(state),
        currentDate: state.currentDate,
        achievedMilestones: achieved,
        singularityReached: state.macro?.singularityReached,
        extinctionReached: state.macro?.extinctionReached,
        endReason: game.endReason,
        winnerName,
        eventLog: state.eventLog ?? [],
        variantSalt: game.gameId,
        occurredEventIds: state.macro?.occurredEventIds ?? [],
        monetaryStandard: state.macro?.monetaryStandard
    };

    return {
        gameId: game.gameId,
        status: 'COMPLETED',
        completedAt: game.completedAt ?? null,
        endDate: formatEndDate(state),
        endReason: game.endReason,
        winnerCompanyId: game.winnerCompanyId,
        winnerName,
        rankings: standingsToRankings(standings),
        keyMilestones: {
            global: toKeyMilestones(capGlobalMilestoneIds(achieved)),
            fromEventLog: milestonesFromEventLog(state.eventLog ?? [])
        },
        macro: { highlights: buildMacroRecapHighlights(macroCtx) },
        whatIfLine: buildMacroWhatIfOneLiner(macroCtx)
    };
}
