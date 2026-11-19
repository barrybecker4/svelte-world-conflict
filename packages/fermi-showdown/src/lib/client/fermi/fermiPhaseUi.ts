import {
    countOccupiedPendingSubmissions,
    countReadyToRevealUnacked,
    countRevealDwellUnacked,
    isFermiCountdownArmed
} from '#lib/game/phases.js';
import type { GameRecord } from '#lib/game/types.js';

export type FermiUiPhase = 'loading' | 'waiting' | 'playing' | 'completed' | 'error';

export type FermiWinnerRow = { name: string; color: string; slotIndex: number; score: number };

export function getFermiWinners(g: GameRecord): FermiWinnerRow[] {
    const rows = g.players
        .filter(p => p.name)
        .map(p => ({
            name: p.name,
            color: p.color,
            slotIndex: p.slotIndex,
            score: g.fermi.scores[String(p.slotIndex)] ?? 0
        }));
    if (rows.length === 0) return [];
    const maxScore = Math.max(...rows.map(r => r.score));
    return rows.filter(r => r.score === maxScore);
}

export function getFermiSlotInfo(game: GameRecord, slotIndex: number, mySlotIndex: number | null) {
    const p = game.players.find(x => x.slotIndex === slotIndex);
    if (!p?.name) {
        return {
            type: 'open' as const,
            name: 'Empty',
            canJoin: false,
            color: '#10b981',
            isCurrentPlayer: false
        };
    }
    return {
        type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
        name: p.name,
        canJoin: false,
        color: p.color,
        isCurrentPlayer: mySlotIndex === slotIndex
    };
}

export function answeringDraftKey(data: GameRecord): string | null {
    if (data.fermi.phase !== 'ANSWERING' || !data.fermi.currentQuestion?.id) return null;
    return `${data.fermi.roundIndex}:${data.fermi.currentQuestion.id}`;
}

export function fermiSecsLeft(game: GameRecord, now = Date.now()): number {
    return Math.max(0, Math.ceil((game.fermi.phaseEndsAt - now) / 1000));
}

export function fermiCountdownSessionKey(g: GameRecord): string {
    return `${g.fermi.phase}:${g.fermi.roundIndex}:${g.fermi.phaseEndsAt}`;
}

export function fermiCountdownSecsLeft(g: GameRecord, now = Date.now()): number {
    return Math.max(0, Math.ceil((g.fermi.phaseEndsAt - now) / 1000));
}

export function phaseMetaTimerLabel(game: GameRecord, tick: number): string {
    void tick;
    if (!isFermiCountdownArmed(game)) {
        if (game.fermi.phase === 'ANSWERING' && countOccupiedPendingSubmissions(game) > 1) {
            return 'no time limit until one player is left';
        }
        if (game.fermi.phase === 'DISCUSSION' && countReadyToRevealUnacked(game) > 1) {
            return 'no countdown until one player is left';
        }
        if (game.fermi.phase === 'REVEAL' && countRevealDwellUnacked(game) > 1) {
            return 'no countdown until one player is left';
        }
        return '';
    }
    return `${fermiSecsLeft(game)}s`;
}

export function showStandaloneFooterQuit(
    game: GameRecord,
    uiPhase: FermiUiPhase,
    mySlotIndex: number | null,
    isHost: boolean
): boolean {
    if (uiPhase !== 'playing') return false;
    if (game.status !== 'ACTIVE') return false;

    const phase = game.fermi.phase;
    const named = mySlotIndex !== null && game.players.some(p => p.slotIndex === mySlotIndex && p.name);

    if (phase === 'ANSWERING' && named) return false;
    if (phase === 'DISCUSSION' && named) return false;

    if (phase === 'REVEAL' && named) {
        const cq = game.fermi.currentQuestion;
        if (cq && 'truth' in cq) return false;
    }

    if (phase === 'BETWEEN_ROUNDS' && isHost) return false;

    return true;
}

export function stackedImageMaxHeightPx(): number {
    if (typeof document === 'undefined') return 14 * 16;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return 14 * rem;
}

export function intrinsicDisplayWidthForMaxHeight(nw: number, nh: number, maxH: number): number {
    if (nh <= 0 || nw <= 0) return 0;
    if (nh <= maxH) return nw;
    return (nw * maxH) / nh;
}

export function measureQuestionLayoutWide(
    layout: HTMLElement | null,
    img: HTMLImageElement | null
): boolean {
    if (!layout || !img?.naturalWidth) return false;
    const maxH = stackedImageMaxHeightPx();
    const needed = intrinsicDisplayWidthForMaxHeight(img.naturalWidth, img.naturalHeight, maxH);
    if (needed <= 0) return false;
    return layout.getBoundingClientRect().width > 2 * needed;
}
