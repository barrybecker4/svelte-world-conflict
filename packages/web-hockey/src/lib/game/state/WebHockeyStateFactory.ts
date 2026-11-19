import {
    WEB_HOCKEY_CONSTANTS,
    isFrictionOption,
    type FrictionOption,
    type ScoreToOption
} from '#lib/game/constants/gameConstants.js';
import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameSettings, Player, WebHockeyState, MalletState } from '#lib/game/entities/gameTypes.js';
import { buildTable, malletHomePosition } from '#lib/game/table/buildTable.js';

export function createInitialState(
    gameId: string,
    players: Player[],
    settings?: Partial<GameSettings>
): WebHockeyState {
    const tableSize = Math.min(
        WEB_HOCKEY_CONSTANTS.MAX_PLAYERS,
        Math.max(WEB_HOCKEY_CONSTANTS.MIN_PLAYERS, settings?.tableSize ?? players.length)
    );
    const scoreTo = (settings?.scoreTo ?? WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO) as ScoreToOption;
    const puckFriction: FrictionOption = isFrictionOption(settings?.puckFriction)
        ? settings.puckFriction
        : WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION;
    const table = buildTable(tableSize);
    const mallets: Record<number, MalletState> = {};
    const scores: Record<number, number> = {};

    for (const player of players) {
        const home = malletHomePosition(table, player.slotIndex, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        mallets[player.slotIndex] = {
            slotIndex: player.slotIndex,
            x: home.x,
            y: home.y,
            vx: 0,
            vy: 0,
            active: true
        };
        scores[player.slotIndex] = 0;
        if (!player.color) {
            player.color = getPlayerColor(player.slotIndex);
        }
    }

    const rngSeed = `wh-${gameId}`;
    const rng = new RandomNumberGenerator(rngSeed);
    const rngSaved = rng.getState();

    return {
        gameId,
        phase: 'countdown',
        gameplaySettings: { scoreTo, puckFriction },
        tableSize,
        countdownTicksRemaining:
            WEB_HOCKEY_CONSTANTS.COUNTDOWN_SECONDS * WEB_HOCKEY_CONSTANTS.TICK_RATE_HZ,
        faceoffTicksRemaining: 0,
        table,
        players,
        mallets,
        puck: {
            x: table.centerX,
            y: table.centerY,
            vx: 0,
            vy: 0
        },
        scores,
        lastTouchSlot: null,
        sfxEvents: [],
        eliminated: [],
        tick: 0,
        rngSeed: rngSaved.seed,
        rngState: rngSaved.state,
        actionSeq: 0
    };
}
