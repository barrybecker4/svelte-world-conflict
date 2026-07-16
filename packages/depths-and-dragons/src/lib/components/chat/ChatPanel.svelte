<script lang="ts">
    import { tick } from 'svelte';
    import type { ChatMessage, Player } from '@dnd/game-core/types';
    import type { OocIntent } from '@dnd/game-core/chat/oocIntent';
    import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
    import { WWIK_SKILLS, type WwikSkill } from '@dnd/game-core/dice/skills';
    import { formatNarrativeModelLabel } from '@dnd/game-core/display/chat/modelLabel';
    import { sanitizeDmNarrationForPlayers } from '@dnd/game-core/display/narration/sanitizeDmNarrationForPlayers';
    import {
        chatAuthorLabel,
        chatAuthorSuffix,
        displayMessageText,
        visibleChatMessages
    } from '@dnd/game-core/display/chat/chatPanelDisplay';

    type InputMode = 'action' | 'speech' | 'ooc' | 'look';

    const MODE_PILLS: { label: string; value: InputMode; tooltip: string }[] = [
        {
            label: 'Act',
            value: 'action',
            tooltip: 'Describe what your character does—fight, explore, move, or interact with the world.'
        },
        {
            label: 'Say',
            value: 'speech',
            tooltip: 'Speak out loud to anyone within hearing distance.'
        },
        {
            label: 'Whisper',
            value: 'ooc',
            tooltip: 'Ask the DM something privately (out of character).'
        },
        {
            label: 'Look around',
            value: 'look',
            tooltip: 'Ask what your character would notice; runs a skill check without moving on the map.'
        }
    ];

    interface Props {
        messages: ChatMessage[];
        players?: Player[];
        dmModel?: string;
        streamingText?: string;
        disabled?: boolean;
        onSend: (
            text: string,
            kind: 'speech' | 'action' | 'ooc',
            movementIntent?: MovementIntent,
            oocIntent?: OocIntent
        ) => void;
    }

    let { messages, players = [], dmModel = '', streamingText = '', disabled = false, onSend }: Props = $props();

    let draft = $state('');
    let kind = $state<InputMode>('action');
    let lookSkill = $state<WwikSkill>('Investigation');

    const isLook = $derived(kind === 'look');
    const placeholder = $derived(isLook ? 'What are you looking for?' : 'What do you do?');

    function submit() {
        const text = draft.trim();
        if (!text || disabled) return;
        if (kind === 'look') {
            onSend(text, 'ooc', undefined, {
                type: 'wwik',
                skill: lookSkill,
                topic: text
            });
        } else {
            onSend(text, kind);
        }
        draft = '';
    }

    const streamingModelLabel = $derived(dmModel ? formatNarrativeModelLabel(dmModel) : null);

    const displayStreamingText = $derived(sanitizeDmNarrationForPlayers(streamingText, { streaming: true }));

    const visibleMessages = $derived(visibleChatMessages(messages));

    const NEAR_BOTTOM_PX = 80;

    let logEl = $state<HTMLDivElement | undefined>();
    let pinnedToBottom = $state(true);
    let showJumpToLatest = $state(false);

    function distanceFromBottom(el: HTMLDivElement): number {
        return el.scrollHeight - el.scrollTop - el.clientHeight;
    }

    function isNearBottom(el: HTMLDivElement): boolean {
        return distanceFromBottom(el) <= NEAR_BOTTOM_PX;
    }

    function onLogScroll() {
        if (!logEl) return;
        pinnedToBottom = isNearBottom(logEl);
        if (pinnedToBottom) showJumpToLatest = false;
    }

    function scrollToLatest() {
        if (!logEl) return;
        logEl.scrollTo({ top: logEl.scrollHeight });
        pinnedToBottom = true;
        showJumpToLatest = false;
    }

    $effect(() => {
        messages.length;
        streamingText;
        void tick().then(() => {
            if (!logEl) return;
            if (pinnedToBottom) {
                logEl.scrollTo({ top: logEl.scrollHeight });
                showJumpToLatest = false;
            } else {
                showJumpToLatest = true;
            }
        });
    });

    function messageBadge(m: ChatMessage): string {
        if (m.kind === 'action') return 'action';
        const intent = (m as { oocIntent?: OocIntent }).oocIntent;
        if (intent?.type === 'wwik') return `${intent.skill} check`;
        if (m.kind === 'ooc') return 'whisper';
        return 'say';
    }

    const jumpLabel = $derived(displayStreamingText ? 'Latest ↓' : 'New messages ↓');
</script>

<div class="chat-panel" data-testid="chat-panel">
    <div class="log-wrap">
        <div bind:this={logEl} class="narrative-log" role="log" onscroll={onLogScroll}>
            {#each visibleMessages as m (m.id)}
                {#if m.authorSlot === 'DM'}
                    {@const suffix = chatAuthorSuffix(m, dmModel)}
                    <div class="gm-entry">
                        <div class="entry-bar gm-bar"></div>
                        <div class="entry-body">
                            <div class="entry-speaker gm-speaker">
                                <span class="speaker-label">Game Master</span>
                                {#if suffix}
                                    <span class="model-chip">{suffix}</span>
                                {/if}
                            </div>
                            <p class="gm-text">{displayMessageText(m)}</p>
                        </div>
                    </div>
                {:else}
                    {@const badge = messageBadge(m)}
                    <div class="player-entry">
                        <div class="entry-bar player-bar"></div>
                        <div class="entry-body">
                            <div class="entry-speaker player-speaker">
                                <span class="speaker-label">{chatAuthorLabel(m, players)}</span>
                                <span class="action-badge">{badge}</span>
                            </div>
                            <p class="player-text">{displayMessageText(m)}</p>
                        </div>
                    </div>
                {/if}
            {/each}
            {#if displayStreamingText}
                <div class="gm-entry streaming">
                    <div class="entry-bar gm-bar"></div>
                    <div class="entry-body">
                        <div class="entry-speaker gm-speaker">
                            <span class="speaker-label">Game Master</span>
                            {#if streamingModelLabel}
                                <span class="model-chip">{streamingModelLabel}</span>
                            {/if}
                        </div>
                        <p class="gm-text">{displayStreamingText}</p>
                    </div>
                </div>
            {/if}
        </div>
        {#if showJumpToLatest}
            <button type="button" class="jump-to-latest" onclick={scrollToLatest}>
                {jumpLabel}
            </button>
        {/if}
    </div>

    <div class="input-area">
        <div class="mode-pills">
            {#each MODE_PILLS as pill}
                <button
                    type="button"
                    class="mode-pill {kind === pill.value ? 'mode-pill-active' : ''}"
                    title={pill.tooltip}
                    onclick={() => {
                        kind = pill.value;
                    }}
                    {disabled}>{pill.label}</button
                >
            {/each}
        </div>
        <form
            class="input-row"
            onsubmit={e => {
                e.preventDefault();
                submit();
            }}
        >
            {#if isLook}
                <select bind:value={lookSkill} class="skill-picker" {disabled}>
                    {#each WWIK_SKILLS as skill (skill)}
                        <option value={skill}>{skill}</option>
                    {/each}
                </select>
            {/if}
            <span class="prompt-glyph" aria-hidden="true">›</span>
            <input bind:value={draft} class="chat-input" {placeholder} data-testid="chat-input" {disabled} />
            <button type="submit" class="send-btn" data-testid="chat-send-btn" {disabled}>Send</button>
        </form>
    </div>
</div>

<style>
    .chat-panel {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        background: #05090f;
    }

    .log-wrap {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }

    .narrative-log {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 1.25rem 1.5rem;
    }

    .jump-to-latest {
        position: absolute;
        bottom: 0.75rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        background: rgba(124, 58, 237, 0.92);
        color: #fff;
        border: 1px solid rgba(167, 139, 250, 0.45);
        border-radius: 20px;
        padding: 6px 14px;
        font-size: 0.72rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
        white-space: nowrap;
        transition:
            background 0.15s,
            box-shadow 0.15s;
    }

    .jump-to-latest:hover {
        background: rgba(139, 92, 246, 0.98);
        box-shadow: 0 4px 20px rgba(124, 58, 237, 0.4);
    }

    .jump-to-latest:focus-visible {
        outline: 2px solid #a78bfa;
        outline-offset: 2px;
    }

    .gm-entry,
    .player-entry {
        display: flex;
        gap: 0.55rem;
        margin-bottom: 1.1rem;
    }

    .entry-bar {
        width: 2px;
        border-radius: 2px;
        align-self: stretch;
        min-height: 18px;
        flex-shrink: 0;
    }

    .gm-bar {
        background: linear-gradient(180deg, rgba(124, 58, 237, 0.7), rgba(124, 58, 237, 0));
    }

    .player-bar {
        background: linear-gradient(180deg, rgba(59, 130, 246, 0.7), rgba(59, 130, 246, 0));
    }

    .entry-body {
        flex: 1;
        min-width: 0;
        max-width: 62ch;
    }

    .entry-speaker {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        margin-bottom: 0.3rem;
    }

    .speaker-label {
        font-size: 0.58rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
    }

    .gm-speaker .speaker-label {
        color: rgba(124, 58, 237, 0.75);
    }

    .player-speaker .speaker-label {
        color: #3b82f6;
    }

    .model-chip {
        font-size: 0.55rem;
        color: #64748b;
        font-weight: 400;
        text-transform: none;
        letter-spacing: 0;
    }

    .action-badge {
        background: rgba(59, 130, 246, 0.1);
        border: 1px solid rgba(59, 130, 246, 0.22);
        border-radius: 10px;
        padding: 1px 7px;
        font-size: 0.56rem;
        font-weight: 700;
        color: #60a5fa;
    }

    .gm-text {
        font-size: 0.88rem;
        color: #c9d1d9;
        line-height: 1.8;
        text-wrap: pretty;
        margin: 0;
        white-space: pre-wrap;
    }

    .player-text {
        font-size: 0.88rem;
        color: #93c5fd;
        font-style: italic;
        margin: 0;
        white-space: pre-wrap;
    }

    .streaming {
        opacity: 0.85;
    }

    .input-area {
        flex-shrink: 0;
        border-top: 1px solid #0d1526;
        background: rgba(3, 7, 18, 0.95);
        padding: 0.7rem 1rem;
    }

    .mode-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        margin-bottom: 0.45rem;
    }

    .mode-pill {
        background: transparent;
        border: 1px solid rgba(55, 65, 81, 0.4);
        color: #64748b;
        border-radius: 20px;
        font-size: 0.65rem;
        font-weight: 700;
        padding: 3px 12px;
        cursor: pointer;
        transition:
            border-color 0.15s,
            color 0.15s,
            background 0.15s;
    }

    .mode-pill:hover:not(:disabled) {
        border-color: rgba(100, 116, 139, 0.5);
        color: #475569;
    }

    .mode-pill-active {
        background: rgba(124, 58, 237, 0.16);
        border-color: rgba(124, 58, 237, 0.38) !important;
        color: #a78bfa !important;
    }

    .mode-pill:disabled,
    .send-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .input-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .skill-picker {
        background: rgba(34, 197, 94, 0.07);
        border: 1px solid rgba(34, 197, 94, 0.25);
        color: #4ade80;
        border-radius: 5px;
        font-size: 0.68rem;
        font-weight: 600;
        padding: 3px 8px;
        flex-shrink: 0;
        cursor: pointer;
        appearance: auto;
    }

    .skill-picker:hover {
        border-color: rgba(34, 197, 94, 0.5);
    }

    .prompt-glyph {
        font-size: 0.85rem;
        color: #64748b;
        font-family: monospace;
        flex-shrink: 0;
        user-select: none;
    }

    .chat-input {
        flex: 1;
        background: transparent;
        border: none;
        border-bottom: 1px solid rgba(71, 85, 105, 0.35);
        color: #e5e7eb;
        padding: 4px 0;
        font-size: 0.88rem;
        outline: none;
    }

    .chat-input::placeholder {
        color: #1e293b;
    }

    .chat-input:focus {
        border-bottom-color: rgba(124, 58, 237, 0.5);
    }

    .send-btn {
        background: linear-gradient(135deg, #7c3aed, #6d28d9);
        color: #fff;
        border: none;
        border-radius: 6px;
        padding: 7px 16px;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 0 12px rgba(124, 58, 237, 0.22);
        white-space: nowrap;
        transition: box-shadow 0.15s;
    }

    .send-btn:hover:not(:disabled) {
        box-shadow: 0 0 20px rgba(124, 58, 237, 0.4);
    }
</style>
