import { chooseAiMove, depthFor } from '#lib/game/ai.js';
import { applyFullMove, applyPawnMove, applyWall, isLegalFullMove, skipWall } from '#lib/game/rules.js';
import { applyTurnTimeoutIfDue, armTurnTimer } from '#lib/game/turnTimer.js';
import type { Cell, FullMove, GameRecord, Wall } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

function sync(game: GameRecord, now: number): void {
    game.currentPlayerSlot = game.barricade.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (game.barricade.winner !== null || game.barricade.phase === 'done') {
        game.status = 'COMPLETED';
    }
}

function refreshTurnTimer(game: GameRecord, prevPlayer: number, now: number): void {
    if (game.status === 'COMPLETED' || game.barricade.winner !== null) {
        game.turnEndsAt = null;
        return;
    }
    if (game.barricade.currentPlayer !== prevPlayer) {
        armTurnTimer(game, now);
    }
}

function playAiTurn(game: GameRecord): void {
    const state = game.barricade;
    if (game.status !== 'ACTIVE' || state.phase !== 'pawn' || state.winner !== null) return;
    const player = game.players.find(p => p.slotIndex === state.currentPlayer);
    if (!player?.isAI) return;
    const move = chooseAiMove(state, depthFor(player.aiDifficulty ?? 'medium'));
    game.barricade = applyFullMove(state, move);
}

export function applyBarricadeAction(
    game: GameRecord,
    body: {
        type?: string;
        from?: Cell;
        to?: Cell;
        wall?: Wall;
        playerSlotIndex?: number;
    },
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }

    if (applyTurnTimeoutIfDue(game, now)) {
        return { ok: true };
    }

    const prevPlayer = game.barricade.currentPlayer;

    if (body.type === 'ai') {
        const player = game.players.find(p => p.slotIndex === game.barricade.currentPlayer);
        if (!player?.isAI || game.barricade.phase !== 'pawn') {
            return { ok: false, status: 400, error: 'Not an AI turn' };
        }
        if (body.from && body.to) {
            const move: FullMove = { from: body.from, to: body.to, wall: body.wall ?? null };
            if (!isLegalFullMove(game.barricade, move)) {
                return { ok: false, status: 400, error: 'Illegal computer move' };
            }
            game.barricade = applyFullMove(game.barricade, move);
        } else {
            playAiTurn(game);
        }
        sync(game, now);
        refreshTurnTimer(game, prevPlayer, now);
        return { ok: true };
    }

    const slot = body.playerSlotIndex;
    if (slot !== game.barricade.currentPlayer) {
        return { ok: false, status: 400, error: 'Not your turn' };
    }
    const actor = game.players.find(p => p.slotIndex === slot);
    if (actor?.isAI) {
        return { ok: false, status: 400, error: 'The computer plays this turn' };
    }

    try {
        if (body.type === 'pawn') {
            if (!body.from || !body.to) return { ok: false, status: 400, error: 'Missing pawn move' };
            game.barricade = applyPawnMove(game.barricade, body.from, body.to);
        } else if (body.type === 'wall') {
            if (!body.wall) return { ok: false, status: 400, error: 'Missing wall' };
            game.barricade = applyWall(game.barricade, body.wall);
        } else if (body.type === 'skip') {
            game.barricade = skipWall(game.barricade);
        } else {
            return { ok: false, status: 400, error: 'Unknown action' };
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Illegal move';
        return { ok: false, status: 400, error: message };
    }

    sync(game, now);
    refreshTurnTimer(game, prevPlayer, now);
    return { ok: true };
}
