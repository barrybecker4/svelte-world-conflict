/**
 * Minimax search for AI move selection (shared alpha–beta via game-search).
 */

import type { MinimaxHooks } from 'game-search';
import { minimaxAlphaBeta } from 'game-search';
import type { GameState, Player, Region } from '$lib/game/state/GameState';
import type { Command } from '$lib/game/commands/Command';
import { ArmyMoveCommand } from '$lib/game/commands/ArmyMoveCommand';
import { EndTurnCommand } from '$lib/game/commands/EndTurnCommand';
import { CommandProcessor } from '$lib/game/commands/CommandProcessor';
import { heuristicForPlayer } from './AiHeuristics';
import { shuffleWithRng } from '$lib/game/utils/arrayUtils';
import { AI_LEVELS, getAiLevelFromPersonality } from '$lib/game/entities/aiPersonalities';

/**
 * Evaluate a terminal state from forPlayer's perspective (so root maximization is correct).
 * Evil opponents get a bonus for hurting humans (collaboration).
 */
function evaluateTerminal(
    activePlayer: Player | undefined,
    state: GameState,
    forPlayer: Player,
    humanSlots: number[]
): number {
    const forPlayerLevel = getAiLevelFromPersonality(forPlayer.personality);
    let value = heuristicForPlayer(forPlayer, state, forPlayerLevel);

    if (!activePlayer) return value;

    const isMinNode = activePlayer.slotIndex !== forPlayer.slotIndex;
    const activeLevel = getAiLevelFromPersonality(activePlayer.personality);
    const isEvil = activeLevel === AI_LEVELS.EVIL;
    if (isMinNode && isEvil && humanSlots.length > 0) {
        const evilCollaborationWeight = 0.4;
        for (const slot of humanSlots) {
            const human = state.getPlayerBySlotIndex(slot);
            if (human && state.regionCount(human) > 0) {
                value += evilCollaborationWeight * heuristicForPlayer(human, state, AI_LEVELS.RUDE);
            }
        }
    }

    return value;
}

/**
 * Generate all possible moves from a state.
 * Army moves are listed first (so we explore attacks before EndTurn); then we shuffle only army moves and cap; EndTurn is last.
 */
function possibleMoves(state: GameState): Command[] {
    const player = state.activePlayer();

    if (!player) {
        return [];
    }

    if (!state.movesRemaining) {
        return [new EndTurnCommand(state, player)];
    }

    const conquered = state.conqueredRegions ?? [];
    const armyMoves: Command[] = [];
    for (const region of state.regions) {
        if (conquered.includes(region.index)) continue;
        if (state.regionHasActiveArmy(player, region)) {
            const soldiers = state.soldierCount(region.index);
            const neighbors = region.neighbors || [];

            for (const neighborIdx of neighbors) {
                const neighbor = state.regions[neighborIdx];
                if (!neighbor) continue;

                if (!isDumbMove(state, player, region, neighbor, soldiers)) {
                    armyMoves.push(new ArmyMoveCommand(state, player, region.index, neighborIdx, soldiers));
                }
                if (soldiers > 1) {
                    const halfSoldiers = Math.floor(soldiers / 2);
                    if (!isDumbMove(state, player, region, neighbor, halfSoldiers)) {
                        armyMoves.push(new ArmyMoveCommand(state, player, region.index, neighborIdx, halfSoldiers));
                    }
                }
            }
        }
    }

    const shuffledArmy = shuffleWithRng(armyMoves, state.rng);
    const maxArmyMoves = 7;
    const capped = shuffledArmy.length <= maxArmyMoves ? shuffledArmy : shuffledArmy.slice(0, maxArmyMoves);
    capped.push(new EndTurnCommand(state, player));
    return capped;
}

function isDumbMove(state: GameState, player: Player, source: Region, dest: Region, soldierCount: number): boolean {
    if (!state.isOwnedBy(dest.index, player) && state.soldierCount(dest.index) > soldierCount) {
        return true;
    }
    return false;
}

function executeMove(state: GameState, move: Command): GameState {
    const processor = new CommandProcessor();
    processor.isSimulation = true;
    const result = processor.process(move);

    if (result.success && result.newState) {
        return result.newState;
    }

    return state;
}

function createWorldConflictHooks(
    forPlayer: Player,
    humanSlots: number[],
    deadline: number
): MinimaxHooks<GameState> {
    return {
        shouldAbort: () => Date.now() > deadline,
        cutoffScore(state, depth) {
            if (depth <= 0) {
                return evaluateTerminal(state.activePlayer(), state, forPlayer, humanSlots);
            }
            const moves = possibleMoves(state);
            if (moves.length === 0) {
                return evaluateTerminal(state.activePlayer(), state, forPlayer, humanSlots);
            }
            return undefined;
        },
        expand(state) {
            const active = state.activePlayer();
            const moves = possibleMoves(state);
            return {
                maximizing: !!active && active.slotIndex === forPlayer.slotIndex,
                children: moves.map(move => executeMove(state, move))
            };
        }
    };
}

function isBetterRootMove(
    candidate: Command,
    candidateScore: number,
    current: Command | null,
    currentScore: number | null,
    forPlayer: Player
): boolean {
    if (!current || currentScore === null) return true;
    if (candidateScore > currentScore) return true;
    if (candidateScore < currentScore) return false;

    const forPlayerLevel = getAiLevelFromPersonality(forPlayer.personality);
    const candidateIsEndTurn = candidate instanceof EndTurnCommand;
    const currentIsEndTurn = current instanceof EndTurnCommand;
    if (forPlayerLevel === AI_LEVELS.NICE) {
        return candidateIsEndTurn && !currentIsEndTurn;
    }
    return !candidateIsEndTurn && currentIsEndTurn;
}

/**
 * Perform minimax search to find the best move.
 * Depth and evaluation use per-player difficulty.
 * Evil AIs collaborate by preferring moves that hurt human players (humanSlots).
 */
export async function miniMaxSearch(
    forPlayer: Player,
    fromState: GameState,
    depth: number,
    maxTime: number,
    humanSlots: number[] = []
): Promise<Command> {
    if (depth <= 0) {
        return Promise.resolve(new EndTurnCommand(fromState, forPlayer));
    }

    const deadline = Date.now() + maxTime;
    const hooks = createWorldConflictHooks(forPlayer, humanSlots, deadline);
    const rootMoves = possibleMoves(fromState);

    if (rootMoves.length === 0) {
        return Promise.resolve(new EndTurnCommand(fromState, forPlayer));
    }

    let bestMove: Command | null = null;
    let bestScore: number | null = null;

    for (const move of rootMoves) {
        if (Date.now() > deadline) break;
        const child = executeMove(fromState, move);
        const { score, timedOut } = minimaxAlphaBeta(child, depth - 1, -Infinity, Infinity, hooks);
        if (timedOut) break;
        if (isBetterRootMove(move, score, bestMove, bestScore, forPlayer)) {
            bestMove = move;
            bestScore = score;
        }
    }

    return Promise.resolve(bestMove ?? new EndTurnCommand(fromState, forPlayer));
}
