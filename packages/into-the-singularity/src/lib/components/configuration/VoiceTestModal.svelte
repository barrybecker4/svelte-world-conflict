<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import {
        speak,
        cancel,
        ensureVoicesLoaded,
        NATURAL_HINTS,
        PLEASANT_FEMALE_NAMES
    } from 'multiplayer-framework/shared';
    import type { VoicePreset } from 'multiplayer-framework/shared';

    interface Props {
        isOpen: boolean;
        onclose: () => void;
    }

    let { isOpen, onclose }: Props = $props();

    let testText = $state('Type something here for the voice to speak.');
    let voicePreset = $state<VoicePreset>('pleasant_female');
    let naturalHint = $state('');
    let pleasantFemaleName = $state('');
    let rate = $state(0.95);
    let pitch = $state(1);
    let volume = $state(1);
    let voices = $state<SpeechSynthesisVoice[]>([]);

    const PRESETS: { value: VoicePreset; label: string }[] = [
        { value: 'default', label: 'Default' },
        { value: 'pleasant_female', label: 'Pleasant female' },
        { value: 'urgent', label: 'Urgent' }
    ];

    $effect(() => {
        if (isOpen && voices.length === 0) {
            ensureVoicesLoaded().then((loaded) => {
                voices = loaded;
            });
        }
    });

    function findMatchingVoice(): SpeechSynthesisVoice | null {
        if (voices.length === 0) return null;
        const hint = naturalHint.trim().toLowerCase();
        const name = pleasantFemaleName.trim().toLowerCase();
        const en = voices.filter((v) => v.lang.startsWith('en'));
        const pool = en.length ? en : voices;
        const matching = pool.filter((v) => {
            const vLower = v.name.toLowerCase();
            const matchHint = !hint || vLower.includes(hint);
            const matchName = !name || vLower.includes(name);
            return matchHint && matchName;
        });
        return matching[0] ?? null;
    }

    function handleSpeak() {
        const text = testText.trim();
        if (!text) return;
        cancel();
        const voice = findMatchingVoice();
        if (voice) {
            speak(text, { voice, rate, pitch, volume });
        } else {
            speak(text, {
                voicePreset,
                rate,
                pitch,
                volume
            });
        }
    }

    function handleStop() {
        cancel();
    }
</script>

<Modal
    isOpen={isOpen}
    title="Test Voice"
    width="min(90vw, 480px)"
    onclose={onclose}
>
    <div class="voice-test-container">
        <label class="label" for="voice-test-text">Text to speak</label>
        <textarea
            id="voice-test-text"
            class="text-input"
            bind:value={testText}
            rows="3"
            placeholder="Type something for the voice to speak..."
        ></textarea>

        <div class="options">
            <div class="option-group">
                <span class="option-label">Voice preset</span>
                <div class="preset-buttons">
                    {#each PRESETS as preset}
                        <button
                            type="button"
                            class="preset-btn"
                            class:selected={voicePreset === preset.value}
                            onclick={() => (voicePreset = preset.value)}
                        >
                            {preset.label}
                        </button>
                    {/each}
                </div>
            </div>

            <div class="option-group">
                <label class="option-label" for="voice-natural-hint">Natural hint</label>
                <select
                    id="voice-natural-hint"
                    class="select"
                    bind:value={naturalHint}
                >
                    <option value="">Any</option>
                    {#each NATURAL_HINTS as hint}
                        <option value={hint}>{hint}</option>
                    {/each}
                </select>
            </div>

            <div class="option-group">
                <label class="option-label" for="voice-pleasant-female">Pleasant female name</label>
                <select
                    id="voice-pleasant-female"
                    class="select"
                    bind:value={pleasantFemaleName}
                >
                    <option value="">Any</option>
                    {#each PLEASANT_FEMALE_NAMES as name}
                        <option value={name}>{name}</option>
                    {/each}
                </select>
            </div>

            <div class="option-group">
                <label class="option-label" for="voice-rate">Rate: {rate.toFixed(2)}</label>
                <input
                    id="voice-rate"
                    type="range"
                    class="slider"
                    min="0.5"
                    max="2"
                    step="0.05"
                    bind:value={rate}
                />
            </div>

            <div class="option-group">
                <label class="option-label" for="voice-pitch">
                    Pitch: {pitch.toFixed(2)}
                </label>
                <input
                    id="voice-pitch"
                    type="range"
                    class="slider"
                    min="0.5"
                    max="2"
                    step="0.05"
                    bind:value={pitch}
                />
            </div>

            <div class="option-group">
                <label class="option-label" for="voice-volume">
                    Volume: {volume.toFixed(2)}
                </label>
                <input
                    id="voice-volume"
                    type="range"
                    class="slider"
                    min="0"
                    max="1"
                    step="0.05"
                    bind:value={volume}
                />
            </div>
        </div>

        <div class="action-row">
            <Button variant="primary" onclick={handleSpeak}>
                Speak
            </Button>
            <Button variant="secondary" onclick={handleStop}>
                Stop
            </Button>
        </div>
    </div>

    {#snippet footer()}
        <Button variant="primary" onclick={onclose}>
            Close
        </Button>
    {/snippet}
</Modal>

<style>
    .voice-test-container {
        padding: 0.5rem 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .label {
        font-size: 0.9rem;
        color: var(--text-muted, #9ca3af);
        display: block;
        margin-bottom: 0.25rem;
    }

    .text-input {
        width: 100%;
        padding: 0.5rem 0.75rem;
        font-size: 0.95rem;
        font-family: inherit;
        color: #e5e7eb;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 6px;
        resize: vertical;
        min-height: 4rem;
        box-sizing: border-box;
    }

    .text-input::placeholder {
        color: #9ca3af;
    }

    .text-input:focus {
        outline: none;
        border-color: #7c3aed;
    }

    .options {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .option-group {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .option-label {
        font-size: 0.85rem;
        color: var(--text-muted, #9ca3af);
    }

    .preset-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }

    .preset-btn {
        padding: 0.35rem 0.75rem;
        font-size: 0.85rem;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 6px;
        color: #e5e7eb;
        cursor: pointer;
    }

    .preset-btn:hover {
        background: #4b5563;
    }

    .preset-btn.selected {
        background: #7c3aed;
        border-color: #7c3aed;
        color: white;
    }

    .select {
        width: 100%;
        padding: 0.4rem 0.6rem;
        font-size: 0.9rem;
        color: #e5e7eb;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 6px;
        cursor: pointer;
    }

    .select:focus {
        outline: none;
        border-color: #7c3aed;
    }

    .slider {
        width: 100%;
        accent-color: #7c3aed;
    }

    .action-row {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.25rem;
    }
</style>
