import type { TickRoomActionBase, TickRoomGameState } from './types';

export const TICK_ROOM_CLIENT_DRIVE_KEY = 'clientDrive';

export type ClientDriveActionEntry<TAction> = {
    atTick: number;
    action: TAction;
};

export type ClientDrivePersisted<TState, TAction> = {
    matchStartAt: number;
    baseState: TState;
    actions: ClientDriveActionEntry<TAction>[];
};

export function stripAtTick<TAction extends TickRoomActionBase>(action: TAction): TAction {
    if (!('atTick' in action)) return action;
    const { atTick: _atTick, ...rest } = action as TAction & { atTick?: number };
    return rest as TAction;
}

export function stampAtTick<TAction extends TickRoomActionBase>(
    action: TAction,
    atTick: number
): TAction {
    return { ...action, atTick };
}

/**
 * Advance `live` from its current sim tick through `targetTick` (inclusive of
 * actions scheduled at `targetTick`, exclusive of a tickFrame beyond it).
 */
export function catchUpClientDriveState<TState extends TickRoomGameState, TAction extends TickRoomActionBase>(
    args: {
        live: TState;
        actions: ClientDriveActionEntry<TAction>[];
        actionCursor: { value: number };
        targetTick: number;
        getSimTick: (state: TState) => number;
        reduce: (state: TState, action: TAction) => void;
        createTickAction: () => TAction;
    }
): void {
    const { live, actions, actionCursor, targetTick, getSimTick, reduce, createTickAction } = args;

    const applyActionsForCurrentTick = () => {
        const t = getSimTick(live);
        while (actionCursor.value < actions.length && actions[actionCursor.value]!.atTick === t) {
            reduce(live, stripAtTick(actions[actionCursor.value]!.action));
            actionCursor.value += 1;
        }
    };

    while (getSimTick(live) < targetTick && live.phase !== 'finished') {
        applyActionsForCurrentTick();
        if (live.phase === 'finished') return;
        reduce(live, createTickAction());
    }
    applyActionsForCurrentTick();
}

export function rebuildClientDriveLive<TState extends TickRoomGameState, TAction extends TickRoomActionBase>(
    args: {
        baseState: TState;
        actions: ClientDriveActionEntry<TAction>[];
        targetTick: number;
        cloneState: (state: TState) => TState;
        getSimTick: (state: TState) => number;
        reduce: (state: TState, action: TAction) => void;
        createTickAction: () => TAction;
    }
): { live: TState; actionCursor: number } {
    const live = args.cloneState(args.baseState);
    const actionCursor = { value: 0 };
    catchUpClientDriveState({
        live,
        actions: args.actions,
        actionCursor,
        targetTick: args.targetTick,
        getSimTick: args.getSimTick,
        reduce: args.reduce,
        createTickAction: args.createTickAction
    });
    return { live, actionCursor: actionCursor.value };
}
