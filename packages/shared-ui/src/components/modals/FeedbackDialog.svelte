<script lang="ts">
    import Modal from '../ui/Modal.svelte';
    import Button from '../ui/Button.svelte';
    import { getBrowserString, getDeviceString } from '../../utils/browserDetection';
    import { captureGameScreenshot } from '../../utils/captureGameScreenshot';
    import { getGameName, getGameVersion } from '../../utils/gameInfo';

    interface Props {
        isOpen?: boolean;
        gameName?: string;
        gameVersion?: string;
        playerName?: string;
        onclose?: () => void;
    }

    let {
        isOpen = false,
        gameName: providedGameName,
        gameVersion: providedGameVersion,
        playerName: providedPlayerName,
        onclose
    }: Props = $props();

    // Feedback type selection
    let feedbackType = $state<'bug' | 'feature' | null>(null);

    // Form fields
    let gameName = $state('');
    let version = $state('');
    let submitter = $state('');
    let device = $state('');
    let browser = $state('');
    let problem = $state('');
    let stepsToReproduce = $state('');
    let featureDescription = $state('');

    // Screenshot (captured when dialog opens)
    let screenshotDataUrl = $state<string | null>(null);
    let screenshotStatus = $state<'idle' | 'capturing' | 'ready' | 'failed'>('idle');
    let captureGeneration = 0;

    // UI state
    let isSubmitting = $state(false);
    let submitError = $state<string | null>(null);
    let submitSuccess = $state(false);

    function resetScreenshotState() {
        captureGeneration += 1;
        screenshotDataUrl = null;
        screenshotStatus = 'idle';
    }

    async function startScreenshotCapture() {
        const generation = ++captureGeneration;
        screenshotDataUrl = null;
        screenshotStatus = 'capturing';

        // Wait a frame so the modal is in the DOM and can be filtered out
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        const dataUrl = await captureGameScreenshot();

        if (generation !== captureGeneration) {
            return;
        }

        if (dataUrl) {
            screenshotDataUrl = dataUrl;
            screenshotStatus = 'ready';
        } else {
            screenshotDataUrl = null;
            screenshotStatus = 'failed';
        }
    }

    // Initialize auto-filled fields when dialog opens
    $effect(() => {
        if (isOpen) {
            // Reset state when opening
            feedbackType = null;
            submitError = null;
            submitSuccess = false;
            problem = '';
            stepsToReproduce = '';
            featureDescription = '';

            // Auto-fill game info
            gameName = providedGameName || getGameName();
            version = providedGameVersion || getGameVersion();
            submitter = providedPlayerName || '';
            device = getDeviceString();
            browser = getBrowserString();

            void startScreenshotCapture();
        } else {
            resetScreenshotState();
        }
    });

    function handleTypeSelect(type: 'bug' | 'feature') {
        feedbackType = type;
        submitError = null;
    }

    function handleBack() {
        feedbackType = null;
        submitError = null;
    }

    function handleClose() {
        if (isSubmitting) return;
        feedbackType = null;
        submitError = null;
        submitSuccess = false;
        resetScreenshotState();
        onclose?.();
    }

    async function handleSubmit() {
        if (isSubmitting) return;

        // Validation
        if (feedbackType === 'bug') {
            if (!problem.trim()) {
                submitError = 'Please describe the problem';
                return;
            }
        } else if (feedbackType === 'feature') {
            if (!featureDescription.trim()) {
                submitError = 'Please describe your feature request';
                return;
            }
        }

        isSubmitting = true;
        submitError = null;

        try {
            const payload = {
                type: feedbackType!,
                gameName,
                version,
                submitter,
                device,
                browser,
                ...(feedbackType === 'bug'
                    ? {
                          problem: problem.trim(),
                          stepsToReproduce: stepsToReproduce.trim(),
                          ...(screenshotDataUrl ? { screenshot: screenshotDataUrl } : {})
                      }
                    : {
                          featureDescription: featureDescription.trim()
                      })
            };

            const response = await fetch('/api/feedback', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errorData = (await response.json().catch(() => ({ error: 'Failed to submit feedback' }))) as {
                    error?: string;
                };
                throw new Error(errorData.error || `Server error: ${response.status}`);
            }

            submitSuccess = true;
            // Auto-close after 2 seconds
            setTimeout(() => {
                handleClose();
            }, 2000);
        } catch (error) {
            submitError = error instanceof Error ? error.message : 'Failed to submit feedback. Please try again.';
        } finally {
            isSubmitting = false;
        }
    }

    function canSubmit() {
        if (feedbackType === 'bug') {
            return problem.trim().length > 0;
        } else if (feedbackType === 'feature') {
            return featureDescription.trim().length > 0;
        }
        return false;
    }
</script>

<Modal {isOpen} title="Submit Feedback" onclose={handleClose} width="600px">
    {#if submitSuccess}
        <div class="success-message">
            <p>✓ Thank you for your feedback! Your submission has been sent successfully.</p>
        </div>
    {:else if !feedbackType}
        <!-- Type selection -->
        <div class="type-selection">
            <p class="prompt">What would you like to submit?</p>
            <div class="type-buttons">
                <Button variant="danger" size="lg" onclick={() => handleTypeSelect('bug')}>🐛 Report a Bug</Button>
                <Button variant="success" size="lg" onclick={() => handleTypeSelect('feature')}>
                    💡 Feature Request
                </Button>
            </div>
        </div>
    {:else if feedbackType === 'bug'}
        <!-- Bug report form -->
        <div class="feedback-form">
            <div class="form-field horizontal">
                <label for="bug-game-name">Game Name</label>
                <input id="bug-game-name" type="text" bind:value={gameName} disabled />
            </div>

            <div class="form-field horizontal">
                <label for="bug-version">Version</label>
                <input id="bug-version" type="text" bind:value={version} disabled />
            </div>

            <div class="form-field horizontal">
                <label for="bug-browser">Browser</label>
                <input id="bug-browser" type="text" bind:value={browser} disabled />
            </div>

            <div class="form-field horizontal">
                <label for="bug-submitter">Submitter</label>
                <input
                    id="bug-submitter"
                    type="text"
                    bind:value={submitter}
                    placeholder="Your name..."
                    disabled={isSubmitting}
                />
            </div>

            <div class="form-field horizontal screenshot-field">
                <span class="screenshot-label">Screenshot</span>
                <div class="screenshot-preview">
                    {#if screenshotStatus === 'capturing'}
                        <span class="screenshot-status">Capturing game window…</span>
                    {:else if screenshotStatus === 'ready' && screenshotDataUrl}
                        <img src={screenshotDataUrl} alt="Game screenshot at report time" class="screenshot-thumb" />
                        <span class="screenshot-status success">Screenshot attached</span>
                    {:else}
                        <span class="screenshot-status muted">Screenshot unavailable (report can still be sent)</span>
                    {/if}
                </div>
            </div>

            <div class="form-field horizontal">
                <label for="problem">Problem <span class="required">*</span></label>
                <input
                    id="problem"
                    type="text"
                    bind:value={problem}
                    placeholder="Brief summary of the issue..."
                    disabled={isSubmitting}
                />
            </div>

            <div class="form-field">
                <label for="steps">Steps to Reproduce</label>
                <textarea
                    id="steps"
                    bind:value={stepsToReproduce}
                    placeholder="1. Go to...&#10;2. Click on...&#10;3. See error..."
                    rows="5"
                    disabled={isSubmitting}
                ></textarea>
            </div>

            {#if submitError}
                <div class="error-message">{submitError}</div>
            {/if}

            <div class="form-actions">
                <Button variant="secondary" onclick={handleBack} disabled={isSubmitting}>Back</Button>
                <Button
                    variant="primary"
                    onclick={handleSubmit}
                    disabled={!canSubmit() || isSubmitting}
                    loading={isSubmitting}
                >
                    Submit
                </Button>
            </div>
        </div>
    {:else if feedbackType === 'feature'}
        <!-- Feature request form -->
        <div class="feedback-form">
            <div class="form-field horizontal">
                <label for="feature-game-name">Game Name</label>
                <input id="feature-game-name" type="text" bind:value={gameName} disabled />
            </div>

            <div class="form-field horizontal">
                <label for="feature-version">Version</label>
                <input id="feature-version" type="text" bind:value={version} disabled />
            </div>

            <div class="form-field horizontal">
                <label for="feature-submitter">Submitter</label>
                <input
                    id="feature-submitter"
                    type="text"
                    bind:value={submitter}
                    placeholder="Your name..."
                    disabled={isSubmitting}
                />
            </div>

            <div class="form-field">
                <label for="feature">Feature Request Description <span class="required">*</span></label>
                <textarea
                    id="feature"
                    bind:value={featureDescription}
                    placeholder="Describe the feature you would like to see..."
                    rows="8"
                    disabled={isSubmitting}
                ></textarea>
            </div>

            {#if submitError}
                <div class="error-message">{submitError}</div>
            {/if}

            <div class="form-actions">
                <Button variant="secondary" onclick={handleBack} disabled={isSubmitting}>Back</Button>
                <Button
                    variant="primary"
                    onclick={handleSubmit}
                    disabled={!canSubmit() || isSubmitting}
                    loading={isSubmitting}
                >
                    Submit
                </Button>
            </div>
        </div>
    {/if}
</Modal>

<style>
    .type-selection {
        padding: 1rem;
        text-align: center;
    }

    .prompt {
        font-size: 1.1rem;
        margin-bottom: 2rem;
        color: var(--text-primary, #e5e7eb);
    }

    .type-buttons {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .feedback-form {
        padding: 1rem;
    }

    .form-field {
        margin-bottom: 1.5rem;
    }

    .form-field.horizontal {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        margin-bottom: 1rem;
    }

    .form-field label {
        display: block;
        margin-bottom: 0.5rem;
        font-weight: 600;
        color: var(--text-primary, #e5e7eb);
        font-size: 0.9rem;
        white-space: nowrap;
    }

    .form-field.horizontal label {
        flex: 0 0 120px;
        margin-bottom: 0;
        text-align: right;
    }

    .screenshot-label {
        flex: 0 0 120px;
        font-weight: 600;
        color: var(--text-primary, #e5e7eb);
        font-size: 0.9rem;
        text-align: right;
        white-space: nowrap;
    }

    .screenshot-preview {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.5rem;
        min-width: 0;
    }

    .screenshot-thumb {
        max-width: 100%;
        max-height: 120px;
        border-radius: 6px;
        border: 1px solid var(--border-medium, #4b5563);
        object-fit: contain;
        background: var(--bg-secondary, #1f2937);
    }

    .screenshot-status {
        font-size: 0.85rem;
        color: var(--text-primary, #e5e7eb);
    }

    .screenshot-status.success {
        color: var(--color-success, #10b981);
    }

    .screenshot-status.muted {
        color: var(--text-secondary, #9ca3af);
    }

    .required {
        color: var(--color-danger, #ef4444);
    }

    .form-field input,
    .form-field textarea {
        width: 100%;
        padding: 0.75rem;
        border: 1px solid var(--border-medium, #4b5563);
        border-radius: 6px;
        background: var(--bg-secondary, #1f2937);
        color: var(--text-primary, #e5e7eb);
        font-family: inherit;
        font-size: 0.9rem;
    }

    .form-field input:disabled,
    .form-field textarea:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .form-field textarea {
        resize: vertical;
        min-height: 100px;
    }

    .form-field input:focus,
    .form-field textarea:focus {
        outline: none;
        border-color: var(--border-accent, #60a5fa);
        box-shadow: 0 0 0 2px rgba(96, 165, 250, 0.2);
    }

    .form-actions {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
        margin-top: 2rem;
        padding-top: 1rem;
        border-top: 1px solid var(--border-medium, #4b5563);
    }

    .error-message {
        padding: 0.75rem;
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid var(--color-danger, #ef4444);
        border-radius: 6px;
        color: var(--color-danger, #ef4444);
        margin-bottom: 1rem;
        font-size: 0.9rem;
    }

    .success-message {
        padding: 2rem;
        text-align: center;
    }

    .success-message p {
        color: var(--color-success, #10b981);
        font-size: 1.1rem;
        font-weight: 600;
    }
</style>
