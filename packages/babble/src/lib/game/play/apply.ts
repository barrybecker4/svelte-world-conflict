import { BINGO_BONUS } from '../constants';
import { validateAndScorePlacement } from '../board/placement';
import { drawTiles, fillRack, shuffle } from '../board/tiles';
import type { GameRecord, PlacementTile, Tile } from '../types';
import {
    applyEndgameScoring,
    recordAsyncPass,
    shouldEndAfterPass,
    shouldEndAfterPlace,
    shouldEndWhenNoLegalPlays
} from './endgame';
import { coerceSlotIndex } from './slot';
import { armTurnTimer, nextTurnSlot } from './turn';

export type PlayOutcome =
    | { ok: true; game: GameRecord }
    | { ok: false; reason: string; invalidWords?: string[] };

export { applyEndgameScoring } from './endgame';

function requireActiveTurn(game: GameRecord, slot: number): PlayOutcome | null {
    const b = game.babble;
    if (game.status !== 'ACTIVE') return { ok: false, reason: 'Game is not active' };
    if (b.playMode === 'turn' && b.currentPlayerSlot !== slot) {
        return { ok: false, reason: 'Not your turn' };
    }
    return null;
}

function advanceTurn(game: GameRecord, slot: number, now: number): void {
    if (game.babble.playMode === 'turn') {
        game.babble.currentPlayerSlot = nextTurnSlot(game, slot);
        armTurnTimer(game, now);
    }
}

function resolveSlot(slot: unknown): { ok: true; slot: number } | { ok: false; reason: string } {
    const n = coerceSlotIndex(slot);
    if (n == null) return { ok: false, reason: 'Invalid player slot' };
    return { ok: true, slot: n };
}

function maybeEndNoLegalPlays(game: GameRecord): boolean {
    if (!shouldEndWhenNoLegalPlays(game)) return false;
    applyEndgameScoring(game, 'no_legal_plays');
    return true;
}

export function applyPlace(
    game: GameRecord,
    slot: number,
    placements: PlacementTile[],
    now: number
): PlayOutcome {
    const resolved = resolveSlot(slot);
    if (!resolved.ok) return { ok: false, reason: resolved.reason };
    slot = resolved.slot;

    const denied = requireActiveTurn(game, slot);
    if (denied) return denied;

    const b = game.babble;
    const rack = b.racks[String(slot)] ?? [];
    const result = validateAndScorePlacement(b.board, b.premiums, rack, placements, BINGO_BONUS);
    if (!result.ok) {
        return { ok: false, reason: result.reason, invalidWords: result.invalidWords };
    }

    b.board = result.board;
    b.scores[String(slot)] = (b.scores[String(slot)] ?? 0) + result.totalScore;
    b.racks[String(slot)] = rack.filter(t => !result.usedTileIds.includes(t.id));
    const filled = fillRack(b.racks[String(slot)], b.bag);
    b.racks[String(slot)] = filled.rack;
    b.bag = filled.bag;

    b.consecutivePasses = 0;
    b.passedSinceLastPlay = [];
    b.moveHistory.push({
        slotIndex: slot,
        kind: 'place',
        words: result.words,
        score: result.totalScore,
        scoreReveal: result.scoreReveal,
        at: now
    });

    if (shouldEndAfterPlace(game, slot)) {
        applyEndgameScoring(game);
        return { ok: true, game };
    }

    if (maybeEndNoLegalPlays(game)) {
        return { ok: true, game };
    }

    advanceTurn(game, slot, now);
    return { ok: true, game };
}

function applyPassLike(
    game: GameRecord,
    slot: number,
    now: number,
    kind: 'pass' | 'timeout'
): PlayOutcome {
    const resolved = resolveSlot(slot);
    if (!resolved.ok) return { ok: false, reason: resolved.reason };
    slot = resolved.slot;

    const denied = requireActiveTurn(game, slot);
    if (denied) return denied;

    const b = game.babble;
    b.consecutivePasses += 1;
    recordAsyncPass(game, slot);
    b.moveHistory.push({ slotIndex: slot, kind, at: now });

    if (shouldEndAfterPass(game)) {
        applyEndgameScoring(game, 'consecutive_passes');
        return { ok: true, game };
    }

    if (maybeEndNoLegalPlays(game)) {
        return { ok: true, game };
    }

    advanceTurn(game, slot, now);
    return { ok: true, game };
}

export function applyPass(game: GameRecord, slot: number, now: number): PlayOutcome {
    return applyPassLike(game, slot, now, 'pass');
}

export function applyExchange(
    game: GameRecord,
    slot: number,
    tileIds: string[],
    now: number
): PlayOutcome {
    const resolved = resolveSlot(slot);
    if (!resolved.ok) return { ok: false, reason: resolved.reason };
    slot = resolved.slot;

    const denied = requireActiveTurn(game, slot);
    if (denied) return denied;

    const b = game.babble;
    if (b.bag.length === 0) return { ok: false, reason: 'Bag is empty' };
    if (tileIds.length === 0) return { ok: false, reason: 'Select tiles to exchange' };
    if (tileIds.length > b.bag.length) {
        return { ok: false, reason: 'Not enough tiles in the bag' };
    }

    const rack = b.racks[String(slot)] ?? [];
    const toReturn: Tile[] = [];
    const keep: Tile[] = [];
    const idSet = new Set(tileIds);
    for (const t of rack) {
        if (idSet.has(t.id)) toReturn.push(t);
        else keep.push(t);
    }
    if (toReturn.length !== tileIds.length) {
        return { ok: false, reason: 'Tile not on your rack' };
    }

    const { drawn, bag: afterDraw } = drawTiles(b.bag, tileIds.length);
    b.bag = shuffle([...afterDraw, ...toReturn]);
    b.racks[String(slot)] = [...keep, ...drawn];
    b.consecutivePasses = 0;
    b.passedSinceLastPlay = [];
    b.moveHistory.push({ slotIndex: slot, kind: 'exchange', at: now });

    advanceTurn(game, slot, now);
    return { ok: true, game };
}

export function applyTurnTimeoutPass(game: GameRecord, now: number): PlayOutcome | null {
    const b = game.babble;
    if (game.status !== 'ACTIVE' || b.playMode !== 'turn') return null;
    if (b.turnEndsAt == null || now < b.turnEndsAt) return null;
    return applyPassLike(game, b.currentPlayerSlot, now, 'timeout');
}
