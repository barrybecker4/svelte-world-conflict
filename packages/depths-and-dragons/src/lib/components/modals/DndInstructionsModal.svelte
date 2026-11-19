<script lang="ts">
    import { GameInstructionsModal } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/content/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';

    let {
        isOpen = false,
        userName,
        onClose
    }: {
        isOpen?: boolean;
        userName?: string;
        onClose?: () => void;
    } = $props();
</script>

{#if isOpen}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        {userName}
        version={VERSION}
        oncomplete={() => onClose?.()}
        onclose={() => onClose?.()}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}
