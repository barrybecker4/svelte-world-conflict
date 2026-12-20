<script lang="ts">
    import { isArenaHost } from 'multiplayer-framework/shared';
    import { WaitingRoomShell, createPendingSlotInfoBuilder, type WaitingRoomAdapter } from 'shared-ui';
    import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
    import { GameApiClient } from '#lib/client/api/GameApiClient.js';
    import {
        loadGameCreator,
        clearGameCreator,
        loadPlayerName,
        saveGameCreator,
        savePlayerName
    } from '#lib/client/storage/clientStorage.js';
    import { isRenderMethod, renderMethodLabel, SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { audioSystem } from '#lib/client/audio/index.js';

    interface Props {
        gameId: string;
        initialGame: PendingGameData | null;
        onGameStarted?: (detail: { gameId: string }) => void;
        onGameLeft?: () => void;
    }

    let { gameId, initialGame = null, onGameStarted, onGameLeft }: Props = $props();

    const cfg = SPLASH_CONSTANTS.CONFIG;

    const buildSlotInfo = createPendingSlotInfoBuilder({
        maxPlayers: SPLASH_CONSTANTS.MAX_PLAYERS,
        getPlayerColor
    });

    const adapter: WaitingRoomAdapter<PendingGameData> = {
        maxPlayers: SPLASH_CONSTANTS.MAX_PLAYERS,
        wsConfig: WEBSOCKET_CONFIG,
        joinMode: 'single',
        storage: {
            loadGameCreator,
            saveGameCreator,
            clearGameCreator,
            loadPlayerName,
            savePlayerName
        },
        game: {
            getGame: gameIdArg => GameApiClient.getGame(gameIdArg) as Promise<{ status: string } & PendingGameData>,
            joinGame: (gameIdArg, name) =>
                GameApiClient.joinGame(gameIdArg, name) as ReturnType<WaitingRoomAdapter<PendingGameData>['game']['joinGame']>,
            startGame: async gameIdArg => {
                // Unlock on Start Match click so arena drag is not the first gesture.
                audioSystem.unlockFromUserGesture();
                void audioSystem.enable();
                const creator = loadGameCreator(gameIdArg);
                if (creator == null || typeof creator.playerSlotIndex !== 'number') {
                    throw new Error('You must be in the game to start it');
                }
                await GameApiClient.startGame(gameIdArg, creator.playerSlotIndex);
            },
            leaveGame: async (gameIdArg, slotIndex) => {
                await GameApiClient.leaveGame(gameIdArg, slotIndex);
            }
        },
        buildSlotInfo,
        canStartGame: isArenaHost,
        settingsLine: game => {
            const s = game?.pendingConfiguration?.settings;
            if (!s) {
                return { prefix: 'Match', text: 'Default settings' };
            }
            const minutes = s.matchMinutes ?? cfg.MATCH_MINUTES.default;
            const method = isRenderMethod(s.renderMethod) ? s.renderMethod : cfg.RENDER_METHOD.default;
            const powerCfg = cfg.POWER_REGEN_PER_SEC;
            const powerRegenPerSec =
                typeof s.powerRegenPerSec === 'number' && Number.isFinite(s.powerRegenPerSec)
                    ? Math.max(powerCfg.min, Math.min(powerCfg.max, s.powerRegenPerSec))
                    : powerCfg.default;
            const speedCfg = cfg.SPAWN_SPEED;
            const speed =
                typeof s.spawnSpeed === 'number' && Number.isFinite(s.spawnSpeed)
                    ? Math.max(speedCfg.min, Math.min(speedCfg.max, s.spawnSpeed))
                    : speedCfg.default;
            const viscCfg = cfg.VISCOSITY;
            const viscosity =
                typeof s.viscosity === 'number' && Number.isFinite(s.viscosity)
                    ? Math.max(viscCfg.min, Math.min(viscCfg.max, s.viscosity))
                    : viscCfg.default;
            const particlesCfg = cfg.MAX_PARTICLES;
            const maxParticles =
                typeof s.maxParticles === 'number' && Number.isFinite(s.maxParticles)
                    ? Math.max(particlesCfg.min, Math.min(particlesCfg.max, s.maxParticles))
                    : particlesCfg.default;
            const gridCfg = cfg.GRID_N;
            const gridN =
                typeof s.gridN === 'number' && Number.isFinite(s.gridN)
                    ? Math.max(gridCfg.min, Math.min(gridCfg.max, s.gridN))
                    : gridCfg.default;
            return {
                prefix: 'Match',
                text: `${minutes} min · ${renderMethodLabel(method)} · Pwr ${powerRegenPerSec}/s · Speed ${speed} · Visc ${viscosity.toFixed(2)} · ${maxParticles}p · ${gridN}×${gridN}`
            };
        },
        copy: {
            loadingText: 'Loading arena...',
            joinTitle: 'Join this game',
            namePlaceholder: 'Player name...',
            startLabel: 'Start game',
            startAnywayLabel: 'Start with AIs for empty seats',
            startAnywayHint: 'Empty slots will be filled with medium AI',
            leaveLabel: 'Leave game'
        }
    };
</script>

<WaitingRoomShell {gameId} {adapter} {initialGame} {onGameStarted} {onGameLeft} />
