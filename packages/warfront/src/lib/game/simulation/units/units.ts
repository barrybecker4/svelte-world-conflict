import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { stepBuildOrder } from '#lib/game/simulation/units/unitBuild.js';
import {
    stepAttackMove,
    stepAttackOrder,
    stepIdleUnit,
    stepTravel,
    advanceOrder
} from '#lib/game/simulation/units/unitOrders.js';

export { engageOrChase } from '#lib/game/simulation/units/unitOrders.js';

export function stepUnit(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    if (unit.fireCooldown > 0) unit.fireCooldown -= dtSec;
    if (unit.scanCooldown > 0) unit.scanCooldown -= 1;

    const order = unit.orders[0];
    if (!order) {
        stepIdleUnit(state, unit, hash, dtSec);
        return;
    }

    switch (order.kind) {
        case 'move':
            if (stepTravel(state, unit, hash, dtSec, order.x, order.y)) {
                advanceOrder(state, unit);
            }
            break;
        case 'attackMove':
            stepAttackMove(state, unit, hash, dtSec, order.x, order.y);
            break;
        case 'attack':
            stepAttackOrder(state, unit, hash, dtSec);
            break;
        case 'build':
        case 'assist':
            stepBuildOrder(state, unit, hash, dtSec);
            break;
    }
}
