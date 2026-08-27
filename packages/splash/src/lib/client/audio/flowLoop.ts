const FLOW_FADE_SEC = 0.18;

export interface SampleFlowLoopNodes {
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
}

/** Loop a decoded water sample for the continuous flow bed. */
export function createSampleFlowLoop(
    ctx: AudioContext,
    buffer: AudioBuffer,
    initialGain = 0
): SampleFlowLoopNodes {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 1;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    filter.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = initialGain;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    return { source, filter, gain };
}

export function setSampleFlowLoop(
    ctx: AudioContext,
    nodes: SampleFlowLoopNodes,
    targetGain: number,
    playbackRate: number,
    filterHz: number
): void {
    const now = ctx.currentTime;
    nodes.gain.gain.cancelScheduledValues(now);
    nodes.gain.gain.setValueAtTime(nodes.gain.gain.value, now);
    nodes.gain.gain.linearRampToValueAtTime(Math.max(0, targetGain), now + FLOW_FADE_SEC);

    nodes.source.playbackRate.cancelScheduledValues(now);
    nodes.source.playbackRate.setValueAtTime(nodes.source.playbackRate.value, now);
    nodes.source.playbackRate.linearRampToValueAtTime(playbackRate, now + FLOW_FADE_SEC);

    nodes.filter.frequency.cancelScheduledValues(now);
    nodes.filter.frequency.setValueAtTime(nodes.filter.frequency.value, now);
    nodes.filter.frequency.linearRampToValueAtTime(filterHz, now + FLOW_FADE_SEC);
}

export function disposeSampleFlowLoop(nodes: SampleFlowLoopNodes): void {
    try {
        nodes.source.stop();
    } catch {
        /* already stopped */
    }
    try {
        nodes.source.disconnect();
        nodes.filter.disconnect();
        nodes.gain.disconnect();
    } catch {
        /* already disconnected */
    }
}
