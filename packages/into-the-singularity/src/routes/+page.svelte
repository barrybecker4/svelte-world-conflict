<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { GameInstructionsModal } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import Lobby from '$lib/components/lobby/Lobby.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import { loadPlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');

    onMount(() => {
        userName = loadPlayerName() || '';
    });

    function setView(next: View) {
        previousView = currentView;
        currentView = next;
    }

    function openHowToPlay() {
        userName = loadPlayerName() || '';
        showInstructionsModal = true;
    }

    function handleInstructionsComplete() {
        showInstructionsModal = false;
    }

    function handleConfigurationClose() {
        currentView = previousView === 'configure' ? 'home' : previousView;
    }

    function isRecord(value: unknown): value is Record<string, unknown> {
        return !!value && typeof value === 'object';
    }

    function getErrorMessageFromJson(value: unknown): string | null {
        if (!value || typeof value !== 'object') return null;

        if ('error' in value) {
            const { error } = value as { error?: unknown };
            if (typeof error === 'string' && error.trim()) return error;
        }

        if ('message' in value) {
            const { message } = value as { message?: unknown };
            if (typeof message === 'string' && message.trim()) return message;
        }

        return null;
    }

    async function handleGameCreated(payload: { playerSlots: any[]; config: any; playerSetup: any }) {
        try {
            const companyName =
                payload?.playerSetup?.companyName && String(payload.playerSetup.companyName).trim()
                    ? String(payload.playerSetup.companyName).trim()
                    : 'Player';

            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: companyName,
                    playerSetup: payload.playerSetup,
                    config: payload.config,
                    playerSlots: payload.playerSlots
                })
            });

            const data: unknown = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(getErrorMessageFromJson(data) ?? 'Failed to create game');
            }
            if (!isRecord(data)) throw new Error('Invalid create game response');

            const gameId = typeof data.gameId === 'string' ? data.gameId : '';
            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : 0;
            const playerId = typeof data.playerId === 'string' ? data.playerId : '';

            if (!gameId || !gameId.startsWith('its-')) {
                throw new Error(`Invalid game ID format: ${gameId || '(empty)'}`);
            }

            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName: companyName,
                isCreator: true
            });

            if (typeof window !== 'undefined') {
                localStorage.setItem('its_player_setup', JSON.stringify(payload.playerSetup));
            }

            await goto(`/game/${gameId}`);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error('[Into the Singularity] Failed to create game:', err);
            alert(`Failed to create game: ${message}`);
            currentView = previousView === 'configure' ? 'home' : previousView;
        }
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Into the Singularity"
        subtitle="An AI-era economic strategy game"
        {userName}
        version="1.0.0"
        oncomplete={handleInstructionsComplete}
    />
{/if}

{#if currentView === 'home'}
    <Home onPlayLobby={() => setView('lobby')} onConfigureNewGame={() => setView('configure')} onHowToPlay={openHowToPlay} />
{/if}

{#if currentView === 'lobby'}
    <Lobby on:newGame={() => setView('configure')} on:backHome={() => setView('home')} on:howToPlay={openHowToPlay} />
{/if}

{#if currentView === 'configure'}
    <GameConfiguration onclose={handleConfigurationClose} onhowToPlay={openHowToPlay} ongameCreated={handleGameCreated} />
{/if}
