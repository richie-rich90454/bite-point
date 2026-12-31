export type AudioContextConstructor = new () => AudioContext;

export function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

export function getAudioContextConstructor(): AudioContextConstructor | null {
    const scope = (typeof window !== "undefined" ? window : globalThis) as unknown as {
        AudioContext?: AudioContextConstructor;
        webkitAudioContext?: AudioContextConstructor;
    };
    return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

export async function safeResume(context: AudioContext | null | undefined): Promise<void> {
    if (!context || typeof context.resume !== "function") return;
    if (context.state === "running") return;
    try {
        await context.resume();
    } catch {
        // Autoplay policy or a closed context: stay silent, the game keeps running.
    }
}

export async function safeSuspend(context: AudioContext | null | undefined): Promise<void> {
    if (!context || typeof context.suspend !== "function") return;
    if (context.state !== "running") return;
    try {
        await context.suspend();
    } catch {
        // Suspending is best effort.
    }
}

export function safeClose(context: AudioContext | null | undefined): void {
    if (!context || typeof context.close !== "function") return;
    try {
        const result = context.close();
        if (result && typeof result.catch === "function") void result.catch(() => undefined);
    } catch {
        // Already closed.
    }
}

export function setAt(param: AudioParam | null | undefined, value: number, time: number): void {
    if (!param) return;
    const safe = Number.isFinite(value) ? value : 0;
    if (typeof param.setValueAtTime === "function") param.setValueAtTime(safe, time);
    else param.value = safe;
}

export function rampTo(
    param: AudioParam | null | undefined,
    value: number,
    time: number,
    exponential = false,
): void {
    if (!param) return;
    if (exponential) {
        const target = Math.max(0.0001, Number.isFinite(value) ? value : 0.0001);
        if (typeof param.exponentialRampToValueAtTime === "function") {
            param.exponentialRampToValueAtTime(target, time);
        } else {
            param.value = target;
        }
        return;
    }
    const safe = Number.isFinite(value) ? value : 0;
    if (typeof param.linearRampToValueAtTime === "function") {
        param.linearRampToValueAtTime(safe, time);
    } else {
        param.value = safe;
    }
}

export function setTarget(
    param: AudioParam | null | undefined,
    value: number,
    now: number,
    timeConstant = 0.05,
): void {
    if (!param) return;
    const safe = Number.isFinite(value) ? value : 0;
    if (typeof param.setTargetAtTime === "function") {
        param.setTargetAtTime(safe, now, Math.max(0.001, timeConstant));
    } else {
        param.value = safe;
    }
}

export function createNoiseBuffer(context: AudioContext, seconds = 2): AudioBuffer {
    const sampleRate = context.sampleRate > 0 ? context.sampleRate : 44100;
    const length = Math.max(1, Math.floor(sampleRate * seconds));
    const buffer = context.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 987654321;
    for (let index = 0; index < data.length; index += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[index] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
}

export function stopSource(node: { stop?: () => void } | null | undefined): void {
    try {
        node?.stop?.();
    } catch {
        // Already stopped.
    }
}

export function stopSourceAt(
    node: { stop?: (when: number) => void } | null | undefined,
    when: number,
): void {
    try {
        node?.stop?.(when);
    } catch {
        // Already stopped.
    }
}

export function disconnectNode(node: { disconnect?: () => void } | null | undefined): void {
    try {
        node?.disconnect?.();
    } catch {
        // Already disconnected.
    }
}
