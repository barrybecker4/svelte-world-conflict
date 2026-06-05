import type { MapDirection } from '../directions/mapDirections';
import type { LevelTransitionExitView, RoomExitView } from './explorationMapFormat';
import type { MovementIntent } from '../../turn/plan/playerBeatPlan';

const TRANSITION_KIND: Record<
    LevelTransitionExitView['direction'],
    NonNullable<MovementIntent['levelTransition']>['kind']
> = {
    down: 'descend',
    up: 'ascend',
    exit: 'town',
    enter: 'custom'
};

/** Structured movement from a room exit button (skips NL parsing on the server). */
export function movementIntentForRoomExit(exit: Pick<RoomExitView, 'roomId'>): MovementIntent | undefined {
    if (!exit.roomId) return undefined;
    return { destinationRoomId: exit.roomId };
}

/** Structured movement from a level-transition button. */
export function movementIntentForLevelTransition(transition: LevelTransitionExitView): MovementIntent {
    return {
        levelTransition: {
            kind: TRANSITION_KIND[transition.direction],
            toLevelId: transition.toLevelId,
            toRoomId: transition.toRoomId
        }
    };
}

export function actionTextForRoomExit(direction: MapDirection, label: string): string {
    const dir =
        direction === 'n'
            ? 'north'
            : direction === 's'
              ? 'south'
              : direction === 'e'
                ? 'east'
                : 'west';
    return `Head ${dir} into ${label}.`;
}
