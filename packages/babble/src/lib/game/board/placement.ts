import type { Premium } from '../constants';
import type { BoardCell, PlacementTile, PlayedWord, PlayScoreReveal, Tile } from '../types';
import { materializePlacement } from './materializePlacement';
import { newCellKeys, validatePlacementShape } from './placementShape';
import { collectPlayedWordSpans } from './collectWords';
import { scoreAndValidateWords } from './scoreWords';

export type PlacementOk = {
    ok: true;
    board: BoardCell[][];
    words: PlayedWord[];
    totalScore: number;
    scoreReveal: PlayScoreReveal;
    usedTileIds: string[];
};

export type PlacementFail = { ok: false; reason: string; invalidWords?: string[] };

export type PlacementResult = PlacementOk | PlacementFail;

/**
 * Validate and score a placement. Returns a new board on success (does not mutate input).
 */
export function validateAndScorePlacement(
    board: BoardCell[][],
    premiums: Premium[][],
    rack: Tile[],
    placements: PlacementTile[],
    bingoBonus: number
): PlacementResult {
    const material = materializePlacement(board, rack, placements);
    if (!material.ok) return material;

    const shape = validatePlacementShape(board, material.board, placements);
    if (!shape.ok) return shape;

    const spans = collectPlayedWordSpans(material.board, placements, shape.horizontal);
    const scored = scoreAndValidateWords(
        material.board,
        premiums,
        spans,
        newCellKeys(placements),
        bingoBonus,
        placements.length
    );
    if (!scored.ok) {
        return {
            ok: false,
            reason: scored.reason,
            invalidWords: scored.invalidWords.length > 0 ? scored.invalidWords : undefined
        };
    }

    return {
        ok: true,
        board: material.board,
        words: scored.played,
        totalScore: scored.totalScore,
        scoreReveal: scored.scoreReveal,
        usedTileIds: material.usedTileIds
    };
}
