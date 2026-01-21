<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { AdBanner, GameInstructionsModal } from 'shared-ui';
    import Home from '$lib/components/home/Home.svelte';
    import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
    import Lobby from '$lib/components/lobby/Lobby.svelte';
    import { saveGameCreator, loadPlayerName } from '$lib/client/stores/clientStorage';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';

    type View = 'home' | 'lobby' | 'configure';

    let currentView = $state<View>('home');
    let previousView = $state<View>('home');
    let showInstructionsModal = $state(false);
    let userName = $state('');

    const adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    const showAds = $derived(adUnitId && (currentView === 'lobby' || currentView === 'configure'));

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

    async function handleGameCreated(event: CustomEvent) {
        try {
            const gameConfig = event.detail;
            const humanPlayer = extractHumanPlayer(gameConfig);

            const result = await GameApiClient.createGame({
                playerName: humanPlayer.name,
                playerSlots: gameConfig.playerSlots,
                settings: gameConfig.settings
            });

            const player = result.player || { slotIndex: 0, name: humanPlayer.name };

            saveGameCreator(result.gameId, {
                playerId: player.slotIndex.toString(),
                playerSlotIndex: player.slotIndex,
                playerName: player.name
            });

            await goto(`/game/${result.gameId}`);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error('Failed to create game:', err);
            // Minimal user-facing feedback (avoids silent infinite spinner)
            alert(`Failed to create game: ${message}`);
        }
    }

    function extractHumanPlayer(gameConfig: any) {
        const humanPlayer = gameConfig.playerSlots.find((slot: any) => slot.type === 'Set');
        if (!humanPlayer) {
            throw new Error('No human player found in game configuration');
        }
        return humanPlayer;
    }

    function handleLobbyClose() {
        setView('configure');
    }

    function handleConfigurationClose() {
        currentView = previousView === 'configure' ? 'home' : previousView;
    }
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Galactopoly"
        {userName}
        version="1.0.0"
        oncomplete={handleInstructionsComplete}
    />
{/if}

<div class="page-container">
    <div class="main-content">
        {#if currentView === 'home'}
            <Home
                onPlayLobby={() => setView('lobby')}
                onConfigureNewGame={() => setView('configure')}
                onHowToPlay={openHowToPlay}
            />
        {/if}

        {#if currentView === 'lobby'}
            <Lobby on:close={handleLobbyClose} />
        {/if}

        {#if currentView === 'configure'}
            <GameConfiguration on:close={handleConfigurationClose} on:gameCreated={handleGameCreated} />
        {/if}
    </div>

    {#if showAds}
        <aside class="ad-sidebar">
            <AdBanner {adUnitId} adFormat="rectangle" className="desktop-ad" />
        </aside>
        <div class="ad-banner-mobile">
            <AdBanner {adUnitId} adFormat="horizontal" className="mobile-ad" />
        </div>
    {/if}
</div>

<style>
    .page-container {
        position: relative;
        min-height: 100vh;
    }

    .main-content {
        width: 100%;
    }

    .ad-sidebar {
        position: fixed;
        right: 1rem;
        top: 50%;
        transform: translateY(-50%);
        z-index: 100;
        display: none;
    }

    .ad-banner-mobile {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        z-index: 100;
        display: none;
        background: rgba(0, 0, 0, 0.8);
        padding: 0.5rem;
        text-align: center;
    }

    @media (min-width: 1024px) {
        .ad-sidebar {
            display: block;
        }
    }

    @media (max-width: 1023px) {
        .ad-banner-mobile {
            display: block;
        }
    }
</style>

