export function playCrackle(
    context: AudioContext | null,
    output: GainNode | null,
    noiseBuffer: AudioBuffer | null,
    now: number,
    rpm: number,
): void {
    if (!context || !output || !noiseBuffer) return;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 700;
    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 2200 + Math.min(2600, rpm * 0.35);
    const gain = context.createGain();
    const peak = 0.018 + Math.random() * 0.035;
    const duration = 0.035 + Math.random() * 0.06;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(output);
    source.start(now);
    source.stop(now + duration + 0.02);
}

export function playBlowOff(
    context: AudioContext | null,
    output: GainNode | null,
    noiseBuffer: AudioBuffer | null,
    now: number,
): void {
    if (!context || !output || !noiseBuffer) return;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1500;
    filter.Q.value = 0.9;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    source.start(now);
    source.stop(now + 0.26);
}
