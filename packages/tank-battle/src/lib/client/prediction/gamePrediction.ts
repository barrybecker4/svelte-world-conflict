import { simulateTick } from '$lib/game/simulation/tick';
import type { TankBattleState, TankInput, TankState } from '$lib/game/entities/gameTypes';

const RECONCILE_POSITION_THRESHOLD = 10;
const RECONCILE_ANGLE_THRESHOLD = 0.35;

export function cloneBattleState(state: TankBattleState): TankBattleState {
    // structuredClone fails on Svelte 5 $state proxies; game state is plain JSON data
    return JSON.parse(JSON.stringify(state)) as TankBattleState;
}

export function poseError(
    serverTank: TankState,
    predictedTank: TankState
): { posError: number; angleError: number } {
    return {
        posError: Math.hypot(serverTank.x - predictedTank.x, serverTank.y - predictedTank.y),
        angleError: Math.abs(serverTank.angle - predictedTank.angle)
    };
}

export function shouldBlendPredictedPose(posError: number, angleError: number): boolean {
    return posError < RECONCILE_POSITION_THRESHOLD && angleError < RECONCILE_ANGLE_THRESHOLD;
}

export function applyLocalInputPrediction(
    predicted: TankBattleState,
    slotIndex: number,
    input: TankInput,
    now: number
): void {
    const tank = predicted.tanks[slotIndex];
    if (!tank?.alive || predicted.phase !== 'playing') return;

    tank.input = { ...input };
    if (input.fire) {
        tank.firePressed = true;
    }

    simulateTick(predicted, now);
}

export function reconcilePredictedState(
    predicted: TankBattleState,
    authoritative: TankBattleState,
    localSlotIndex: number | null
): TankBattleState {
    const display = cloneBattleState(authoritative);
    if (localSlotIndex === null) return display;

    const serverTank = display.tanks[localSlotIndex];
    const predictedTank = predicted.tanks[localSlotIndex];
    if (!serverTank || !predictedTank) return display;

    const { posError, angleError } = poseError(serverTank, predictedTank);

    if (shouldBlendPredictedPose(posError, angleError)) {
        serverTank.x = predictedTank.x;
        serverTank.y = predictedTank.y;
        serverTank.angle = predictedTank.angle;
        serverTank.vx = predictedTank.vx;
        serverTank.vy = predictedTank.vy;
    }

    return display;
}

export function resetPredictedFromAuthoritative(authoritative: TankBattleState): TankBattleState {
    return cloneBattleState(authoritative);
}
