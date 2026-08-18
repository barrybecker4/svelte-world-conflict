import { isRenderMethod, SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPlayerColor, getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
import type {
    GameplaySettings,
    GameSettings,
    PendingGameConfiguration,
    Player,
    PlayerSlot,
    SeatRuntime,
    SplashState
} from '$lib/game/entities/gameTypes';
import { packOccupancyBase64, createEmptyOccupancy } from '$lib/mpm/occupancy';

export function resolveGameplaySettings(settings: GameSettings = {}): GameplaySettings {
    const cfg = SPLASH_CONSTANTS.CONFIG.MATCH_MINUTES;
    const matchMinutes = clamp(settings.matchMinutes ?? cfg.default, cfg.min, cfg.max);
    const renderMethod = isRenderMethod(settings.renderMethod)
        ? settings.renderMethod
        : SPLASH_CONSTANTS.CONFIG.RENDER_METHOD.default;
    const speedCfg = SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED;
    const rawSpeed = settings.spawnSpeed;
    const spawnSpeed = clamp(
        typeof rawSpeed === 'number' && Number.isFinite(rawSpeed) ? rawSpeed : speedCfg.default,
        speedCfg.min,
        speedCfg.max
    );
    const viscCfg = SPLASH_CONSTANTS.CONFIG.VISCOSITY;
    const rawVisc = settings.viscosity;
    const viscosity = clamp(
        typeof rawVisc === 'number' && Number.isFinite(rawVisc) ? rawVisc : viscCfg.default,
        viscCfg.min,
        viscCfg.max
    );
    return { matchMinutes, renderMethod, spawnSpeed, viscosity };
}

/** Build PendingGameConfiguration from concrete players, then create countdown state. */
export function createInitialState(
    gameId: string,
    players: Player[],
    settings: GameSettings = {}
): SplashState {
    void gameId;
    const playerSlots: PlayerSlot[] = players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty
    }));
    const state = createSplashState({ playerSlots, settings });
    state.players = players.map(p => ({
        ...p,
        color: p.color || getPlayerColor(p.slotIndex),
        stealVolume: p.stealVolume ?? 0,
        ownDrained: p.ownDrained ?? 0
    }));
    state.seats = state.players.map(p => ({
        slotIndex: p.slotIndex,
        power: SPLASH_CONSTANTS.POWER_MAX,
        paintMode: 'build' as const
    }));
    return state;
}

export function createSplashState(
    config: PendingGameConfiguration,
    opts?: { now?: number; seed?: number }
): SplashState {
    const now = opts?.now ?? Date.now();
    const seed = opts?.seed ?? (Math.floor(Math.random() * 1e9) | 1);
    const settings = resolveGameplaySettings(config.settings);
    const activeSlots = config.playerSlots.filter(s => s.type === 'Set' || s.type === 'AI');

    const players: Player[] = activeSlots.map((slot, idx) => ({
        slotIndex: slot.slotIndex,
        name:
            slot.name ??
            (slot.type === 'AI' ? `CPU ${idx + 1}` : getPlayerDefaultName(slot.slotIndex)),
        color: getPlayerColor(slot.slotIndex),
        isAI: slot.type === 'AI',
        difficulty: slot.difficulty,
        stealVolume: 0,
        ownDrained: 0
    }));

    const seats: SeatRuntime[] = players.map(p => ({
        slotIndex: p.slotIndex,
        power: SPLASH_CONSTANTS.POWER_MAX,
        paintMode: 'build'
    }));

    const n = SPLASH_CONSTANTS.GRID_N;
    const emptyOcc = packOccupancyBase64(createEmptyOccupancy(n));

    return {
        actionSeq: 0,
        phase: 'countdown',
        tick: 0,
        players,
        seats,
        settings,
        matchStartedAt: null,
        matchEndsAt: null,
        countdownEndsAt: now + SPLASH_CONSTANTS.COUNTDOWN_SECONDS * 1000,
        winnerSlotIndices: [],
        fluid: {
            soupB64: '',
            occupancyB64: emptyOcc,
            particleCount: 0
        },
        rngSeed: seed,
        rngState: seed
    };
}

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}
