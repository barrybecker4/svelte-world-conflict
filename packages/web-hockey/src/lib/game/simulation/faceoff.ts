import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { malletHomePosition } from '#lib/game/table/buildTable.js';
import { getStateRng, persistRngState } from '#lib/game/simulation/stateRng.js';

/** Reset puck to center with slow drift, mallets to homes, and enter Face-off freeze. */
export function beginFaceoff(state: WebHockeyState): void {
    const rng = getStateRng(state);

    state.phase = 'faceoff';
    state.faceoffTicksRemaining = Math.round(
        WEB_HOCKEY_CONSTANTS.FACEOFF_FREEZE_SECONDS * WEB_HOCKEY_CONSTANTS.TICK_RATE_HZ
    );
    state.lastTouchSlot = null;
    state.puckStillTicks = 0;
    state.puck.x = state.table.centerX;
    state.puck.y = state.table.centerY;

    const angle = rng.next() * Math.PI * 2;
    const speed = WEB_HOCKEY_CONSTANTS.FACEOFF_DRIFT_SPEED;
    state.puck.vx = Math.cos(angle) * speed;
    state.puck.vy = Math.sin(angle) * speed;

    for (const m of Object.values(state.mallets)) {
        if (!m.active) continue;
        const home = malletHomePosition(state.table, m.slotIndex, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        m.x = home.x;
        m.y = home.y;
        m.vx = 0;
        m.vy = 0;
        m.aimX = undefined;
        m.aimY = undefined;
    }

    persistRngState(state, rng);
}
