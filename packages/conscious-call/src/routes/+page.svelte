<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        Lobby,
        Home,
        GameInstructionsModal,
        Button,
        useLobbyHomePage,
        NameInput,
        PlatformAuthChip
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { OpenGamesManager, type OpenGameDisplay } from '#lib/OpenGamesManager.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import {
        ALL_TAGS,
        DEFAULT_MAX_PLAYERS,
        MAX_PLAYERS,
        MIN_PLAYERS
    } from '#lib/game/constants.js';
    import type { ContentRating } from '#lib/game/types.js';

    let { data } = $props();

    const GAME_IDENTIFIER = 'conscious-call';
    const storage = createClientStorage({ prefix: 'ccall_' });

    const lobby = useLobbyHomePage<OpenGameDisplay>({
        storage,
        gameIdentifier: GAME_IDENTIFIER,
        websocketConfig: WEBSOCKET_CONFIG,
        createGamesManager: () => new OpenGamesManager(),
        platformDisplayName: untrack(() => data.user?.displayName)
    });

    let showInstructionsModal = $state(false);
    let showCreate = $state(false);
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let ratingCap = $state<ContentRating>('teen');
    let selectedTags = $state<string[]>([]);

    function toggleTag(tag: string) {
        if (selectedTags.includes(tag)) {
            selectedTags = selectedTags.filter(t => t !== tag);
        } else {
            selectedTags = [...selectedTags, tag];
        }
    }

    async function handleCreateGame() {
        if (!lobby.playerName.trim()) {
            lobby.requestName(() => void handleCreateGame());
            return;
        }
        lobby.error = null;
        try {
            const result = await GameApiClient.createGame(lobby.playerName, {
                maxPlayers,
                ratingCap,
                tagFilter: selectedTags
            });
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: result.player.name
            });
            showCreate = false;
            await goto(playPath(result.gameId));
        } catch (e) {
            lobby.error = e instanceof Error ? e.message : 'Failed to create game';
        }
    }
</script>

{#if lobby.showNameInput}
    <div class="name-screen">
        <NameInput
            value={lobby.playerName}
            title="Enter your name"
            buttonText="Continue"
            autofocus={true}
            onsubmit={({ name }) => lobby.handleNameSubmit(name)}
        />
        <button type="button" onclick={() => lobby.cancelNameRequest()}>Cancel</button>
    </div>
{:else}
    {#if showInstructionsModal}
        <GameInstructionsModal
            tutorialCards={TUTORIAL_CARDS}
            gameTitle="Conscious Call"
            subtitle="Moral dilemmas · bluffing · jury votes"
            userName={lobby.playerName || undefined}
            version={VERSION}
            oncomplete={() => (showInstructionsModal = false)}
            onclose={() => (showInstructionsModal = false)}
        />
    {/if}

    {#if lobby.view === 'home'}
        <PlatformAuthChip user={data.user} signInUrl={data.signInUrl} accountProfileUrl={data.accountProfileUrl} />
        <Home
            gameTitle="Conscious Call"
            tagline="Would you? Could you? Prove it."
            titleGradient={['#f59e0b', '#a855f7']}
            backgroundImageSrc="/images/conscious-call-home-bg.png"
            backgroundGradient="linear-gradient(135deg, rgba(9, 9, 11, 0.72), rgba(67, 20, 7, 0.4))"
            openGamesCount={lobby.games.length}
            onPlayLobby={lobby.goToLobby}
            onConfigureNewGame={() => {
                lobby.error = null;
                showCreate = true;
            }}
            onHowToPlay={() => (showInstructionsModal = true)}
        />
        {#if showCreate}
            <div class="create-overlay" role="dialog" aria-modal="true">
                <div class="create-panel">
                    <h2>New Conscious Call</h2>
                    <label class="field">
                        <span>Players ({MIN_PLAYERS}–{MAX_PLAYERS})</span>
                        <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                    </label>
                    <label class="field">
                        <span>Content rating</span>
                        <select bind:value={ratingCap}>
                            <option value="everyone">Everyone</option>
                            <option value="teen">Teen</option>
                            <option value="mature">Mature</option>
                        </select>
                    </label>
                    <fieldset class="tags">
                        <legend>Tags (optional filter)</legend>
                        <div class="tag-grid">
                            {#each ALL_TAGS as tag}
                                <label class="tag">
                                    <input
                                        type="checkbox"
                                        checked={selectedTags.includes(tag)}
                                        onchange={() => toggleTag(tag)}
                                    />
                                    {tag}
                                </label>
                            {/each}
                        </div>
                    </fieldset>
                    {#if lobby.error}
                        <p class="error">{lobby.error}</p>
                    {/if}
                    <div class="actions">
                        <Button variant="ghost" onclick={() => (showCreate = false)}>Cancel</Button>
                        <Button variant="primary" onclick={handleCreateGame}>Create</Button>
                    </div>
                </div>
            </div>
        {/if}
    {:else}
        <div class="lobby-page">
            <div class="lobby-header">
                <h1>Conscious Call Lobby</h1>
                <Button
                    variant="primary"
                    onclick={() => {
                        showCreate = true;
                    }}>Create Game</Button
                >
                <Button variant="ghost" onclick={lobby.goHome}>Back</Button>
            </div>
            {#if showCreate}
                <div class="create-panel inline">
                    <h2>New game</h2>
                    <label class="field">
                        <span>Players</span>
                        <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
                    </label>
                    <label class="field">
                        <span>Rating</span>
                        <select bind:value={ratingCap}>
                            <option value="everyone">Everyone</option>
                            <option value="teen">Teen</option>
                            <option value="mature">Mature</option>
                        </select>
                    </label>
                    <div class="actions">
                        <Button variant="primary" onclick={handleCreateGame}>Create</Button>
                        <Button variant="ghost" onclick={() => (showCreate = false)}>Cancel</Button>
                    </div>
                </div>
            {/if}
            <Lobby
                gameTitle="Conscious Call"
                maxPlayers={MAX_PLAYERS}
                playerName={lobby.playerName}
                showNameInput={false}
                games={lobby.games}
                loading={lobby.loading}
                error={lobby.error}
                wsConnected={lobby.wsConnected}
                gamesManager={lobby.gamesManager ?? undefined}
                joinMode="single"
                onCreateGame={handleCreateGame}
                onNameSubmit={lobby.handleNameSubmit}
                onNameChange={lobby.handleNameChange}
                onRetry={() => lobby.gamesManager?.loadOpenGames()}
                onbackHome={lobby.goHome}
            />
        </div>
    {/if}
{/if}

<style>
    .lobby-page {
        max-width: 960px;
        margin: 0 auto;
        padding: 1rem;
    }
    .lobby-header {
        display: flex;
        gap: 0.75rem;
        align-items: center;
        margin-bottom: 1rem;
    }
    .name-screen {
        display: grid;
        place-items: center;
        min-height: 60vh;
        gap: 1rem;
    }
    .create-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: grid;
        place-items: center;
        z-index: 40;
        padding: 1rem;
    }
    .create-panel {
        background: var(--bg-panel, #18181b);
        border: 1px solid #3f3f46;
        border-radius: 12px;
        padding: 1.25rem;
        width: min(28rem, 100%);
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .create-panel.inline {
        margin-bottom: 1rem;
        width: 100%;
    }
    .field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.9rem;
    }
    .field input,
    .field select {
        background: #09090b;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        color: inherit;
        padding: 0.5rem 0.75rem;
    }
    .tag-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .tag {
        display: inline-flex;
        gap: 0.35rem;
        align-items: center;
        font-size: 0.85rem;
        background: #27272a;
        padding: 0.25rem 0.5rem;
        border-radius: 999px;
    }
    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
    }
    .error {
        color: #f87171;
        margin: 0;
    }
</style>
