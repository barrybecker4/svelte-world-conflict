<script lang="ts">
    import { GameInstructionsModal } from 'shared-ui';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '#lib/config/gameBranding.js';
    import LegalFooter from '#lib/components/shared/LegalFooter.svelte';

    interface Props {
        open: boolean;
        userName?: string;
        onclose: () => void;
    }

    let { open, userName, onclose }: Props = $props();
</script>

{#if open}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={GAME_TITLE}
        subtitle={GAME_INSTRUCTIONS_SUBTITLE}
        userName={userName}
        version={VERSION}
        oncomplete={onclose}
        onclose={onclose}
    >
        {#snippet legalFooter()}
            <LegalFooter />
        {/snippet}
    </GameInstructionsModal>
{/if}
