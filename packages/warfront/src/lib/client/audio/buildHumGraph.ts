const HUM_FADE_SEC = 0.14;

export interface BuildHumNodes {
    oscillators: OscillatorNode[];
    master: GainNode;
    lfo: OscillatorNode;
}

/** Build the layered construction-hum graph and start oscillators. */
export function createBuildHumGraph(ctx: AudioContext, targetGain: number): BuildHumNodes {
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const now = ctx.currentTime;
    master.gain.linearRampToValueAtTime(targetGain, now + HUM_FADE_SEC);

    const layers: Array<{ freq: number; type: OscillatorType; level: number }> = [
        { freq: 92, type: 'sine', level: 0.5 },
        { freq: 138, type: 'triangle', level: 0.28 },
        { freq: 184.5, type: 'sine', level: 0.16 }
    ];

    const oscillators: OscillatorNode[] = [];
    for (const layer of layers) {
        const osc = ctx.createOscillator();
        osc.type = layer.type;
        osc.frequency.value = layer.freq;
        const gain = ctx.createGain();
        gain.gain.value = layer.level;
        osc.connect(gain);
        gain.connect(master);
        osc.start();
        oscillators.push(osc);
    }

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.2;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = targetGain * 0.22;
    lfo.connect(lfoDepth);
    lfoDepth.connect(master.gain);
    lfo.start();

    return { oscillators, master, lfo };
}

export function disposeBuildHumNodes(nodes: BuildHumNodes): void {
    for (const osc of nodes.oscillators) {
        try {
            osc.stop();
            osc.disconnect();
        } catch {
            /* already stopped */
        }
    }
    try {
        nodes.lfo.stop();
    } catch {
        /* already stopped */
    }
    try {
        nodes.master.disconnect();
    } catch {
        /* already disconnected */
    }
}

/** Fade master gain, schedule oscillator stop, return dispose delay ms. */
export function fadeOutBuildHum(
    ctx: AudioContext,
    nodes: BuildHumNodes
): { stopAt: number; disposeAfterMs: number } {
    try {
        nodes.lfo.disconnect();
    } catch {
        /* already disconnected */
    }

    const now = ctx.currentTime;
    nodes.master.gain.cancelScheduledValues(now);
    nodes.master.gain.setValueAtTime(Math.max(0, nodes.master.gain.value), now);
    nodes.master.gain.linearRampToValueAtTime(0, now + HUM_FADE_SEC);
    const stopAt = now + HUM_FADE_SEC + 0.02;
    for (const osc of nodes.oscillators) {
        try {
            osc.stop(stopAt);
        } catch {
            /* already stopped */
        }
    }
    try {
        nodes.lfo.stop(stopAt);
    } catch {
        /* already stopped */
    }
    return { stopAt, disposeAfterMs: (HUM_FADE_SEC + 0.05) * 1000 };
}
