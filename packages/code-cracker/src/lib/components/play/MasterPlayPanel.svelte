<script lang="ts">
    import type { ColorIndex, GameRecord } from '#lib/game/types.js';
    import MasterSecretBar from '#lib/components/master/MasterSecretBar.svelte';
    import MasterColumns from '#lib/components/master/MasterColumns.svelte';
    import { shouldForceRevealSecret } from '#lib/client/secretReveal.js';

    let {
        game,
        focusedSlot,
        busy,
        now,
        celebrateCrack,
        onFocus,
        onLock,
        onAutoScore
    }: {
        game: GameRecord;
        focusedSlot: number | null;
        busy: boolean;
        now: number;
        celebrateCrack: boolean;
        onFocus: (slot: number) => void;
        onLock: (pegs: ColorIndex[]) => void;
        onAutoScore: (guesserSlot: number) => void;
    } = $props();
</script>

<MasterSecretBar
    options={game.codeCracker.options}
    secret={game.codeCracker.secret}
    locked={game.codeCracker.secretLocked}
    canEdit={true}
    {busy}
    forceReveal={shouldForceRevealSecret({ status: game.status })}
    onLock={onLock}
/>
{#if !game.codeCracker.secretLocked}
    <div class="setup-notice" data-testid="setup-notice" role="status">
        Set each color, then Lock secret so Guessers can begin.
    </div>
{/if}
<MasterColumns
    {game}
    focusedSlot={focusedSlot ?? game.codeCracker.boards[0]?.slotIndex ?? 0}
    {onFocus}
    {onAutoScore}
    {now}
    {celebrateCrack}
/>

<style>
    .setup-notice {
        background: rgb(251 191 36 / 0.12);
        border: 1px solid rgb(251 191 36 / 0.45);
        padding: 0.5rem 0.75rem;
        border-radius: 0.4rem;
        color: #fbbf24;
        margin: 0.5rem 0.75rem 0;
        flex-shrink: 0;
        font-weight: 600;
        font-size: 0.9rem;
    }
</style>
