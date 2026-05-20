<script lang="ts">
    import { tick } from 'svelte';
    import type { ChatMessage, Player } from '$lib/game/types';
    import { formatNarrativeModelLabel } from '$lib/game/display/modelLabel';
    import { stripImageTagsForDisplay } from '$lib/game/display/stripImageTags';

    interface Props {
        messages: ChatMessage[];
        players?: Player[];
        dmModel?: string;
        streamingText?: string;
        disabled?: boolean;
        onSend: (text: string, kind: 'speech' | 'action' | 'ooc') => void;
    }

    let {
        messages,
        players = [],
        dmModel = '',
        streamingText = '',
        disabled = false,
        onSend
    }: Props = $props();

    let draft = $state('');
    let kind = $state<'speech' | 'action' | 'ooc'>('speech');

    function submit() {
        const text = draft.trim();
        if (!text || disabled) return;
        onSend(text, kind);
        draft = '';
    }

    function playerName(slot: number): string {
        const name = players.find((p) => p.slotIndex === slot)?.name.trim();
        return name || `Player ${slot}`;
    }

    function labelAuthor(m: ChatMessage): string {
        if (m.authorSlot === 'DM') return 'Dungeon Master';
        return playerName(m.authorSlot);
    }

    function chatKindLabel(kind: ChatMessage['kind']): string {
        if (kind === 'ooc') return 'OOC Ask';
        return kind;
    }

    function labelSuffix(m: ChatMessage): string | null {
        if (m.authorSlot === 'DM') {
            if (m.kind === 'system') {
                const model = m.model ?? dmModel;
                return model ? formatNarrativeModelLabel(model) : null;
            }
            if (m.kind !== 'speech') return chatKindLabel(m.kind);
            return null;
        }
        if (m.kind !== 'speech') return chatKindLabel(m.kind);
        return null;
    }

    const streamingModelLabel = $derived(
        dmModel ? formatNarrativeModelLabel(dmModel) : null
    );

    const displayStreamingText = $derived(stripImageTagsForDisplay(streamingText));

    function displayMessageText(m: ChatMessage): string {
        if (m.authorSlot === 'DM') return stripImageTagsForDisplay(m.text);
        return m.text;
    }

    const visibleMessages = $derived(
        messages.filter(
            (m) => m.authorSlot !== 'DM' || displayMessageText(m).trim().length > 0
        )
    );

    let logEl = $state<HTMLDivElement | undefined>();

    $effect(() => {
        messages.length;
        streamingText;
        void tick().then(() => {
            logEl?.scrollTo({ top: logEl.scrollHeight });
        });
    });
</script>

<div class="flex h-full min-h-0 flex-col rounded-lg border border-stone-700 bg-stone-900/80">
    <div
        bind:this={logEl}
        class="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 text-sm"
        role="log"
    >
        {#each visibleMessages as m (m.id)}
            {@const suffix = labelSuffix(m)}
            <div class={m.authorSlot === 'DM' ? 'text-amber-200/90' : 'text-stone-200'}>
                <span class="font-medium text-stone-400">{labelAuthor(m)}</span>
                {#if suffix}
                    <span class="text-xs text-stone-500"> ({suffix})</span>
                {/if}
                <p class="mt-0.5 whitespace-pre-wrap">{displayMessageText(m)}</p>
            </div>
        {/each}
        {#if displayStreamingText}
            <div class="text-amber-200/70">
                <span class="font-medium text-stone-400">Dungeon Master</span>
                {#if streamingModelLabel}
                    <span class="text-xs text-stone-500"> ({streamingModelLabel})</span>
                {/if}
                <p class="mt-0.5 whitespace-pre-wrap">{displayStreamingText}</p>
            </div>
        {/if}
    </div>
    <form
        class="flex shrink-0 gap-2 border-t border-stone-700 p-2"
        onsubmit={(e) => {
            e.preventDefault();
            submit();
        }}
    >
        <select bind:value={kind} class="rounded bg-stone-800 px-2 text-xs text-stone-300" {disabled}>
            <option value="speech">Say</option>
            <option value="action">Action</option>
            <option value="ooc">OOC Ask</option>
        </select>
        <input
            bind:value={draft}
            class="min-w-0 flex-1 rounded bg-stone-800 px-3 py-2 text-sm text-stone-100"
            placeholder="What do you do?"
            {disabled}
        />
        <button
            type="submit"
            class="rounded bg-amber-800 px-4 py-2 text-sm font-medium text-amber-50 hover:bg-amber-700 disabled:opacity-50"
            {disabled}
        >
            Send
        </button>
    </form>
</div>
