<script lang="ts">
    import { onMount } from 'svelte';
    import { AudioButton, FeedbackButton, FeedbackDialog, GameInstructionsModal, IconButton } from 'shared-ui';
    import type { TutorialCard } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';

    interface Props {
        gameTitle: string;
        subtitle?: string;
        tutorialCards: TutorialCard[];
        playerName?: string;
        testid?: string;
    }

    let {
        gameTitle,
        subtitle = 'Toy post-quantum signatures',
        tutorialCards,
        playerName,
        testid = 'mode-chrome'
    }: Props = $props();

    let showInstructions = $state(false);
    let showFeedback = $state(false);
    // SSR markup is clickable before client handlers attach; e2e waits on this.
    let hydrated = $state(false);

    onMount(() => {
        hydrated = true;
    });
</script>

<div class="chrome" data-testid={testid} data-hydrated={hydrated ? 'true' : 'false'}>
    <AudioButton {audioSystem} testSound={SOUNDS.READY} />
    <IconButton
        title="How to Play"
        aria-label="How to Play"
        onclick={() => (showInstructions = true)}
        data-testid="how-to-play-btn"
    >
        ❓
    </IconButton>
    <FeedbackButton onclick={() => (showFeedback = true)} />
</div>

{#if showInstructions}
    <GameInstructionsModal
        {tutorialCards}
        {gameTitle}
        {subtitle}
        userName={playerName}
        version={VERSION}
        oncomplete={() => (showInstructions = false)}
        onclose={() => (showInstructions = false)}
    />
{/if}

<FeedbackDialog
    isOpen={showFeedback}
    gameName={gameTitle}
    gameVersion={VERSION}
    {playerName}
    onclose={() => (showFeedback = false)}
/>

<style>
    .chrome {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
</style>
