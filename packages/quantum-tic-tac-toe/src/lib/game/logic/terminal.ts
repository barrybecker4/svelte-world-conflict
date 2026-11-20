import type { CellState, PlayerMark, QuantumOutcomeDetail } from '../types';
import { WIN_LINES } from './boardConstants';

export function evaluateTerminal(cells: CellState[]): {
    winner: 0 | 1 | 'draw' | null;
    detail: QuantumOutcomeDetail | null;
} {
    const classicalMarks = cells.map(c => c.classical);

    const winningLinesFor = (mark: PlayerMark): Array<{ line: [number, number, number]; maxId: number }> => {
        const wins: Array<{ line: [number, number, number]; maxId: number }> = [];
        for (const line of WIN_LINES) {
            const [i, j, k] = line;
            const a = classicalMarks[i];
            const b = classicalMarks[j];
            const c = classicalMarks[k];
            if (a && b && c && a.player === mark && b.player === mark && c.player === mark) {
                const maxId = Math.max(a.moveId, b.moveId, c.moveId);
                wins.push({ line: [i, j, k], maxId });
            }
        }
        return wins;
    };

    const xWins = winningLinesFor('X');
    const oWins = winningLinesFor('O');

    if (xWins.length === 0 && oWins.length === 0) {
        const full = classicalMarks.every(c => c !== null);
        const hasSpooky = cells.some(c => c.spooky.length > 0);
        if (full && !hasSpooky) {
            return {
                winner: 'draw',
                detail: {
                    kind: 'draw',
                    lines: [],
                    points: [0, 0],
                    explanation: 'Board is full with no three-in-a-row of locked marks.'
                }
            };
        }
        return { winner: null, detail: null };
    }

    if (xWins.length && !oWins.length) {
        const pick = xWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
        return {
            winner: 0,
            detail: {
                kind: 'single',
                lines: [
                    {
                        playerSlot: 0,
                        cells: pick.line,
                        maxMoveId: pick.maxId,
                        playerMark: 'X'
                    }
                ],
                points: [1, 0],
                explanation: 'X has three locked marks in a row.'
            }
        };
    }

    if (oWins.length && !xWins.length) {
        const pick = oWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
        return {
            winner: 1,
            detail: {
                kind: 'single',
                lines: [
                    {
                        playerSlot: 1,
                        cells: pick.line,
                        maxMoveId: pick.maxId,
                        playerMark: 'O'
                    }
                ],
                points: [0, 1],
                explanation: 'O has three locked marks in a row.'
            }
        };
    }

    const xPick = xWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
    const oPick = oWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));

    let points: [number, number] = [0, 0];
    let explanation: string;

    if (xPick.maxId < oPick.maxId) {
        points = [1, 0.5];
        explanation = `Both players completed a row. X's row peaks at move ${xPick.maxId}; O's at ${oPick.maxId}. The earlier-finishing row scores 1 point; the other scores ½.`;
    } else if (oPick.maxId < xPick.maxId) {
        points = [0.5, 1];
        explanation = `Both players completed a row. O's row peaks at move ${oPick.maxId}; X's at ${xPick.maxId}. The earlier-finishing row scores 1 point; the other scores ½.`;
    } else {
        points = [0.75, 0.75];
        explanation = `Both completed a row with the same peak move index (${xPick.maxId}); points split evenly.`;
    }

    const winner: 0 | 1 | 'draw' = points[0] > points[1] ? 0 : points[1] > points[0] ? 1 : 'draw';

    return {
        winner,
        detail: {
            kind: 'dual',
            lines: [
                {
                    playerSlot: 0,
                    cells: xPick.line,
                    maxMoveId: xPick.maxId,
                    playerMark: 'X'
                },
                {
                    playerSlot: 1,
                    cells: oPick.line,
                    maxMoveId: oPick.maxId,
                    playerMark: 'O'
                }
            ],
            points,
            explanation
        }
    };
}

export function getWinningLineClassical(cells: CellState[]): [number, number, number] | null {
    for (const line of WIN_LINES) {
        const [i, j, k] = line;
        const a = cells[i].classical;
        const b = cells[j].classical;
        const c = cells[k].classical;
        if (a && b && c && a.player === b.player && b.player === c.player) {
            return line;
        }
    }
    return null;
}
