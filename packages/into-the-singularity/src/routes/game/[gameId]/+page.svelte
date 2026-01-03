<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { gameState } from '$lib/stores/gameState';
    import GameView from '$lib/components/GameView.svelte';

    let loading = true;
    let error: string | null = null;

    onMount(() => {
        // For Phase 1, game state should already be initialized from the lobby
        // If not, redirect back to lobby
        $gameState;
        
        // Check if game state exists
        if (!$gameState) {
            error = 'No game state found. Please create a new game.';
            setTimeout(() => {
                goto('/');
            }, 2000);
        } else {
            loading = false;
        }
    });
</script>

{#if loading}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{:else if error}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="text-red-400 mb-4">{error}</div>
            <div class="text-sm text-gray-400">Redirecting to lobby...</div>
        </div>
    </div>
{:else}
    <GameView />
{/if}

