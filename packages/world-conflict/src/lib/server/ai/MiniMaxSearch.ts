/**
 * Minimax Search Algorithm
 * Tree search for AI move selection
 */

import type { GameState, Player, Region } from '$lib/game/state/GameState';
import type { Command } from '$lib/game/commands/Command';
import { ArmyMoveCommand } from '$lib/game/commands/ArmyMoveCommand';
import { EndTurnCommand } from '$lib/game/commands/EndTurnCommand';
import { CommandProcessor } from '$lib/game/commands/CommandProcessor';
import { heuristicForPlayer } from './AiHeuristics';
import { shuffleWithRng } from '$lib/game/utils/arrayUtils';
import { AI_LEVELS, getAiLevelFromPersonality, type AiLevel } from '$lib/game/entities/aiPersonalities';

/**
 * Represents a node in the minimax game tree
 */
class Node {
    parent: Node | null;
    activePlayer: Player;
    depth: number;
    move: Command | null;
    state: GameState;
    possibleMoves: Command[];
    bestMove: Command | null;
    value: number | null;

    constructor(
        parent: Node | null,
        activePlayer: Player,
        depth: number,
        move: Command | null,
        state: GameState,
        possibleMoves: Command[]
    ) {
        this.parent = parent;
        this.activePlayer = activePlayer;
        this.depth = depth;
        this.move = move;
        this.state = state;
        this.possibleMoves = possibleMoves;
        this.bestMove = null;
        this.value = null;
    }
}

/**
 * Perform minimax search to find the best move
 * Uses iterative deepening with time limit. Depth and evaluation use per-player difficulty.
 * Evil AIs collaborate by preferring moves that hurt human players (humanSlots).
 *
 * @param forPlayer - The player to maximize for
 * @param fromState - Current game state
 * @param depth - Search depth (capped by difficulty: Nice=1, Rude=2, Mean/Evil=full)
 * @param maxTime - Maximum thinking time in ms (by difficulty)
 * @param humanSlots - Slot indices of human players; Evil opponents bias toward minimizing their score
 * @returns Promise<Command> - Best move found
 */
const STEPS_BETWEEN_TIME_CHECKS = 20;
const MAX_STEPS = 2000;

export async function miniMaxSearch(
    forPlayer: Player,
    fromState: GameState,
    depth: number,
    maxTime: number,
    humanSlots: number[] = []
): Promise<Command> {
    const simulation = fromState.copy();
    const initialNode = new Node(null, forPlayer, depth, null, simulation, possibleMoves(fromState));

    let currentNode: Node | null = initialNode;
    const timeStart = Date.now();
    let steps = 0;

    while (currentNode && steps < MAX_STEPS) {
        currentNode = minMaxDoSomeWork(currentNode, forPlayer, humanSlots);
        steps++;
        if (steps % STEPS_BETWEEN_TIME_CHECKS === 0 && Date.now() - timeStart > maxTime) break;
    }

    const bestMove = initialNode.bestMove ?? new EndTurnCommand(fromState, forPlayer);
    return Promise.resolve(bestMove);
}

/**
 * Perform one iteration of minimax work
 * Uses per-player level for evaluation; Evil opponents add human-harm term so they collaborate against humans.
 */
function minMaxDoSomeWork(node: Node | null, forPlayer: Player, humanSlots: number[]): Node | null {
    if (!node) return null;

    if (node.depth === 0) {
        const activeLevel = getAiLevelFromPersonality(node.activePlayer.personality);
        node.value = evaluateTerminal(node.activePlayer, node.state, activeLevel, forPlayer, humanSlots);
        return minMaxReturnFromChild(node.parent, node, forPlayer, humanSlots);
    }

    const move = node.possibleMoves.shift();
    if (!move) {
        return minMaxReturnFromChild(node.parent, node, forPlayer, humanSlots);
    } else {
        const childState = executeMove(node.state, move);
        const nextPlayer = childState.activePlayer();
        return new Node(
            node,
            nextPlayer ?? node.activePlayer,
            node.depth - 1,
            move,
            childState,
            possibleMoves(childState)
        );
    }
}

/**
 * Evaluate a terminal state from forPlayer's perspective (so root maximization is correct).
 * Evil opponents get a bonus for hurting humans (collaboration).
 */
function evaluateTerminal(
    activePlayer: Player,
    state: GameState,
    _activeLevel: AiLevel,
    forPlayer: Player,
    humanSlots: number[]
): number {
    const forPlayerLevel = getAiLevelFromPersonality(forPlayer.personality);
    let value = heuristicForPlayer(forPlayer, state, forPlayerLevel);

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
 * Backpropagate value from child to parent.
 * Nice (forPlayer): on ties, prefer EndTurn / safer move.
 */
function minMaxReturnFromChild(
    node: Node | null,
    child: Node,
    forPlayer: Player,
    humanSlots: number[]
): Node | null {
    if (node) {
        const activePlayer = node.state.activePlayer();
        const maximizingNode = activePlayer && activePlayer.slotIndex === forPlayer.slotIndex;
        const forPlayerLevel = getAiLevelFromPersonality(forPlayer.personality);

        let better =
            !node.bestMove ||
            (maximizingNode && child.value !== null && (node.value === null || child.value > node.value)) ||
            (!maximizingNode && child.value !== null && (node.value === null || child.value < node.value));

        if (better && maximizingNode && child.value !== null && node.value !== null && child.value === node.value) {
            const childIsEndTurn = child.move instanceof EndTurnCommand;
            const currentIsEndTurn = node.bestMove instanceof EndTurnCommand;
            if (forPlayerLevel === AI_LEVELS.NICE) {
                better = childIsEndTurn && !currentIsEndTurn;
            } else {
                better = !childIsEndTurn && currentIsEndTurn;
            }
        }

        if (better) {
            node.bestMove = child.move;
            node.value = child.value;
        }
    }

    return node;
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

/**
 * Check if a move is obviously bad (suicide move)
 */
function isDumbMove(state: GameState, player: Player, source: Region, dest: Region, soldierCount: number): boolean {
    // Suicide moves are dumb - attacking with fewer soldiers than defender has
    if (!state.isOwnedBy(dest.index, player) && state.soldierCount(dest.index) > soldierCount) {
        return true;
    }
    return false;
}

/**
 * Execute a move and return the resulting state
 */
function executeMove(state: GameState, move: Command): GameState {
    const processor = new CommandProcessor();
    processor.isSimulation = true; // Suppress logs during AI thinking
    const result = processor.process(move);

    if (result.success && result.newState) {
        return result.newState;
    }

    // If move fails, return the original state
    return state;
}
