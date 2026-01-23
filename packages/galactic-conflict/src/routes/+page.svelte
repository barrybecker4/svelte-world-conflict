<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { AdBanner, GameInstructionsModal, Lobby, useLobbyPolling, useLobbyWebSocket } from 'shared-ui';
  import Home from '$lib/components/home/Home.svelte';
  import GameConfiguration from '$lib/components/configuration/GameConfiguration.svelte';
  import GameCard from '$lib/components/lobby/GameCard.svelte';
  import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
  import { saveGameCreator, loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
  import { GameApiClient } from '$lib/client/gameController/GameApiClient';
  import { logger } from 'multiplayer-framework/shared';
  import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

  type View = 'home' | 'lobby' | 'configure';

  let currentView = $state<View>('home');
  let showInstructionsModal = $state(false);
  let games: any[] = $state([]);
  let loading = $state(true);
  let error: string | null = $state(null);
  let playerName = $state('');
  let showNameInput = $state(true);
  let isInitialLoad = $state(true);

  // Ad configuration - use environment variable or default
  const adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
  const showAds = $derived(adUnitId && (currentView === 'lobby' || currentView === 'configure'));

  onMount(async () => {
    const storedName = loadPlayerName();
    if (storedName) {
      playerName = storedName;
      showNameInput = false;
      await loadGames();
    }
  });

  // Use composable for polling with visibility handling (fallback)
  const { startPolling, stopPolling } = useLobbyPolling({
    pollInterval: 10000, // Reduced frequency since WebSocket provides real-time updates
    onPoll: loadGames
  });

  // Use WebSocket for real-time lobby updates
  useLobbyWebSocket({
    config: WEBSOCKET_CONFIG,
    gameIdentifier: 'galactic-conflict',
    onUpdate: loadGames,
    enabled: () => currentView === 'lobby' && !showNameInput
  });

  // Start polling only when on lobby view (as fallback)
  $effect(() => {
    if (currentView === 'lobby' && !showNameInput && !loading) {
      startPolling();
    } else {
      stopPolling();
    }
  });

  async function loadGames() {
    // Only show loading indicator on initial load, not on subsequent polls
    if (isInitialLoad) {
      loading = true;
    }
    error = null;
    try {
      const result = await GameApiClient.getOpenGames();
      const loadedGames = result.games || [];
      // Sort by duration (time since creation) in increasing order - most recently created first
      const now = Date.now();
      games = loadedGames.sort((a, b) => {
        const durationA = now - (a.createdAt || 0);
        const durationB = now - (b.createdAt || 0);
        return durationA - durationB;
      });
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load games';
      logger.error('Failed to load games:', err);
    } finally {
      loading = false;
      isInitialLoad = false;
    }
  }

  async function handleJoinGame(gameId: string, slotIndex: number) {
    try {
      stopPolling();
      const result = await GameApiClient.joinGame(gameId, playerName, slotIndex);
      if (result.success && result.player) {
        saveGameCreator(gameId, {
          playerId: result.player.slotIndex.toString(),
          playerSlotIndex: result.player.slotIndex,
          playerName: result.player.name,
          isCreator: false
        });
        await goto(`/game/${gameId}`);
      }
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to join game';
      startPolling();
    }
  }

  function handleNameSubmit(name: string) {
    playerName = name;
    savePlayerName(name);
    showNameInput = false;
    loadGames();
  }

  function handleNameChange(name: string) {
    playerName = name;
    savePlayerName(name);
  }

  async function handleGameJoin(event: CustomEvent<{ gameId: string; slotIndex: number }>) {
    await handleJoinGame(event.detail.gameId, event.detail.slotIndex);
  }

  function handleInstructionsComplete() {
    showInstructionsModal = false;
  }

  async function handleGameCreated(gameConfig: { playerSlots: any[]; settings: any }) {
    const humanPlayer = extractHumanPlayer(gameConfig);

    const result = await GameApiClient.createGame({
      playerName: humanPlayer.name,
      gameType: 'MULTIPLAYER',
      armadaSpeed: gameConfig.settings.armadaSpeed,
      gameDuration: gameConfig.settings.gameDuration,
      playerSlots: gameConfig.playerSlots,
      settings: gameConfig.settings
    });

    const player = result.player || { slotIndex: 0, name: humanPlayer.name };

    saveGameCreator(result.gameId, {
      playerId: player.slotIndex.toString(),
      playerSlotIndex: player.slotIndex,
      playerName: player.name,
      isCreator: true
    });

    await goto(`/game/${result.gameId}`);
  }

  function extractHumanPlayer(gameConfig: any) {
    const humanPlayer = gameConfig.playerSlots.find((slot: any) => slot.type === 'Set');
    if (!humanPlayer) {
      throw new Error('No human player found in game configuration');
    }
    return humanPlayer;
  }
</script>

<div class="page-container">
  <div class="main-content">
    {#if showInstructionsModal}
      <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Galactic Conflict™"
        subtitle="A Real-Time Space Strategy Game"
        oncomplete={handleInstructionsComplete}
      />
    {/if}

    {#if currentView === 'home'}
      <Home
        onPlayLobby={() => currentView = 'lobby'}
        onConfigureNewGame={() => currentView = 'configure'}
        onHowToPlay={() => showInstructionsModal = true}
      />
    {/if}

    {#if currentView === 'lobby'}
      <Lobby
        gameTitle="Galactic Conflict™"
        {playerName}
        {showNameInput}
        {games}
        {loading}
        {error}
        useGameCard={true}
        onNameSubmit={handleNameSubmit}
        onNameChange={handleNameChange}
        onJoinGame={handleJoinGame}
        onbackHome={() => {
          stopPolling();
          currentView = 'home';
        }}
        onhowToPlay={() => showInstructionsModal = true}
      >
        {#snippet gameCardSlot(game)}
          <GameCard {game} on:join={handleGameJoin} />
        {/snippet}
      </Lobby>
    {/if}

    {#if currentView === 'configure'}
      <GameConfiguration
        on:backHome={() => currentView = 'home'}
        on:howToPlay={() => showInstructionsModal = true}
        on:gameCreated={(event: CustomEvent<{ playerSlots: any[]; settings: any }>) => handleGameCreated(event.detail)}
      />
    {/if}
  </div>

  {#if showAds}
    <aside class="ad-sidebar">
      <AdBanner
        adUnitId={adUnitId}
        adFormat="rectangle"
        className="desktop-ad"
      />
    </aside>
    <div class="ad-banner-mobile">
      <AdBanner
        adUnitId={adUnitId}
        adFormat="horizontal"
        className="mobile-ad"
      />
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
