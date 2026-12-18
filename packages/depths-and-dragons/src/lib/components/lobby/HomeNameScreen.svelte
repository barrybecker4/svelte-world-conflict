<script lang="ts">
    import { Button, BackToGamesLink, SourceCodeLink } from 'shared-ui';
    import { GAME_TAGLINE, GAME_TITLE } from '#lib/config/gameBranding.js';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    let {
        playerName = $bindable(''),
        onsubmit
    }: {
        playerName: string;
        onsubmit: (name: string) => void;
    } = $props();
</script>

<div class="home-screen-bg">
    <div class="name-screen">
        <BackToGamesLink variant="overlay" />
        <h1>{GAME_TITLE}</h1>
        <p class="tagline">{GAME_TAGLINE}</p>
        <form
            class="name-form"
            onsubmit={e => {
                e.preventDefault();
                const input = (e.currentTarget.elements as HTMLFormControlsCollection).namedItem('name') as
                    HTMLInputElement | undefined;
                if (input?.value?.trim()) onsubmit(input.value.trim());
            }}
        >
            <input
                type="text"
                name="name"
                placeholder="Your name…"
                bind:value={playerName}
                maxlength={PLAYER_NAME_MAX_LENGTH}
            />
            <Button variant="primary" type="submit">Continue</Button>
        </form>
        <SourceCodeLink />
    </div>
</div>

<style>
    .home-screen-bg {
        min-height: 100vh;
        background-image:
            linear-gradient(145deg, rgba(12, 10, 9, 0.53), rgba(28, 25, 23, 0.41)), url('/images/home-bg.png');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }
    .name-screen {
        position: relative;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        color: #f5f5f4;
    }
    .name-screen h1 {
        margin: 0 0 0.35rem;
        font-size: 1.75rem;
        color: #fde68a;
    }
    .tagline {
        margin: 0 0 1rem;
        font-size: 0.9rem;
        color: #a8a29e;
    }
    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: 100%;
        max-width: 280px;
    }
    .name-form input {
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #57534e;
        background: #292524;
        color: #fafaf9;
    }
</style>
