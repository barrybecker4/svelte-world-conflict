<script lang="ts">
    import type { ChatMessage } from '$lib/game/types';

    interface Props {
        messages: ChatMessage[];
        streamingText?: string;
        disabled?: boolean;
        onSend: (text: string, kind: 'speech' | 'action' | 'ooc') => void;
    }

    let { messages, streamingText = '', disabled = false, onSend }: Props = $props();

    let draft = $state('');
    let kind = $state<'speech' | 'action' | 'ooc'>('speech');

    function submit() {
        const text = draft.trim();
        if (!text || disabled) return;
        onSend(text, kind);
        draft = '';
    }

    function labelAuthor(m: ChatMessage): string {
        if (m.authorSlot === 'DM') return 'Dungeon Master';
        return `Player ${m.authorSlot}`;
    }
</script>

<div class="flex h-full flex-col rounded-lg border border-stone-700 bg-stone-900/80">
    <div class="flex-1 space-y-2 overflow-y-auto p-3 text-sm" role="log">
        {#each messages as m (m.id)}
            <div class={m.authorSlot === 'DM' ? 'text-amber-200/90' : 'text-stone-200'}>
                <span class="font-medium text-stone-400">{labelAuthor(m)}</span>
                {#if m.kind !== 'speech'}
                    <span class="text-xs text-stone-500"> ({m.kind})</span>
                {/if}
                <p class="mt-0.5 whitespace-pre-wrap">{m.text}</p>
            </div>
        {/each}
        {#if streamingText}
            <div class="text-amber-200/70">
                <span class="font-medium text-stone-400">Dungeon Master</span>
                <p class="mt-0.5 whitespace-pre-wrap">{streamingText}</p>
            </div>
        {/if}
    </div>
    <form
        class="flex gap-2 border-t border-stone-700 p-2"
        onsubmit={(e) => {
            e.preventDefault();
            submit();
        }}
    >
        <select bind:value={kind} class="rounded bg-stone-800 px-2 text-xs text-stone-300" {disabled}>
            <option value="speech">Say</option>
            <option value="action">Action</option>
            <option value="ooc">OOC</option>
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
