import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { clamp01, disconnectNode, rampTo, setAt, setTarget, stopSourceAt } from "./AudioUtils";
import {
    FALLBACK_IDENTITY,
    IDENTITIES,
    resolveMusicKey,
    semitoneRatio,
    triad,
    type MusicContext,
    type MusicIdentity,
    type Voice,
} from "./MusicIdentities";

export type { MusicContext } from "./MusicIdentities";
export { resolveMusicKey } from "./MusicIdentities";

export class AdaptiveMusic {
    private context: AudioContext | null = null;
    private destination: AudioNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private output: GainNode | null = null;
    private voice: Voice | null = null;
    private key: string | null = null;
    private enabled = true;
    private stepClock = 0;
    private stepIndex = 0;
    private readonly fadeSeconds = 0.8;

    get currentKey(): string | null {
        return this.key;
    }

    attach(context: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer): void {
        this.disposeVoice();
        disconnectNode(this.output);
        this.context = context;
        this.destination = destination;
        this.noiseBuffer = noiseBuffer;
        const output = context.createGain();
        output.gain.value = this.enabled ? 0.9 : 0;
        output.connect(destination);
        this.output = output;
        this.stepClock = 0;
        this.stepIndex = 0;
        if (this.key) {
            this.voice = this.createVoice(IDENTITIES[this.key] ?? FALLBACK_IDENTITY, 0.6);
        }
    }

    setContext(context: MusicContext): void {
        const key = resolveMusicKey(context.mapId, context.theme);
        if (key === this.key) return;
        this.key = key;
        if (!this.context || !this.output) return;
        this.switchVoice(key);
    }

    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (this.output && this.context) {
            setTarget(this.output.gain, enabled ? 0.9 : 0, this.context.currentTime, 0.15);
        }
    }

    update(state: VehicleRenderState, dt: number): void {
        const context = this.context;
        const voice = this.voice;
        if (!context || !voice || !this.enabled) return;
        if (context.state !== "running") return;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
        const speed = Number.isFinite(state.speedMps) ? Math.max(0, state.speedMps) : 0;
        const rpm = Number.isFinite(state.rpm) ? Math.max(0, state.rpm) : 0;
        const throttle = clamp01(state.throttle);
        const gear = Number.isFinite(state.gear) ? Math.min(6, Math.abs(state.gear)) : 1;
        const speedNorm = clamp01(speed / 55);
        const gearNorm = clamp01(gear / 6);
        const moving = clamp01(Math.max(speed / 2.5, throttle * 3));
        const intensity = clamp01(
            0.16 + speedNorm * 0.46 + throttle * 0.2 + gearNorm * 0.08 + clamp01(rpm / 7000) * 0.08,
        );
        const now = context.currentTime;
        const id = voice.identity;
        // Keep the long pad/bass quiet at rest so idling does not sound like a hum.
        setTarget(
            voice.padGain.gain,
            id.padLevel * (0.75 + intensity * 0.35) * (0.08 + 0.92 * moving) * 0.8,
            now,
            0.3,
        );
        setTarget(
            voice.bassGain.gain,
            id.bassLevel * (0.55 + intensity * 0.45) * (0.06 + 0.94 * moving) * 0.75,
            now,
            0.25,
        );
        setTarget(
            voice.arpGain.gain,
            id.arpLevel * (0.65 + intensity * 0.35) * (0.05 + 0.95 * moving),
            now,
            0.2,
        );
        setTarget(voice.percGain.gain, id.percLevel * intensity ** 1.4 * moving, now, 0.25);
        setTarget(voice.padFilter.frequency, id.cutoff * (0.7 + intensity * 0.5), now, 0.25);
        setTarget(voice.bassFilter.frequency, 180 + intensity * 140, now, 0.25);
        setTarget(voice.arpFilter.frequency, id.cutoff * (0.9 + intensity * 0.7), now, 0.25);

        const stepDuration = 60 / id.bpm / 2;
        this.stepClock += step / stepDuration;
        let guard = 0;
        while (this.stepClock >= 1 && guard < 8) {
            this.stepClock -= 1;
            this.stepIndex += 1;
            guard += 1;
            this.triggerStep(voice, intensity, now);
        }
        if (guard === 8) this.stepClock = 0;
    }

    dispose(): void {
        this.disposeVoice();
        disconnectNode(this.output);
        this.context = null;
        this.destination = null;
        this.noiseBuffer = null;
        this.output = null;
    }

    private switchVoice(key: string): void {
        const now = this.context?.currentTime ?? 0;
        const old = this.voice;
        this.voice = null;
        if (old) {
            setTarget(old.bus.gain, 0, now, this.fadeSeconds / 3);
            this.stopVoice(old, now + this.fadeSeconds);
            const last = old.padOscs[old.padOscs.length - 1];
            if (last) {
                try {
                    last.onended = () => disconnectNode(old.bus);
                } catch {
                    // onended is optional on some implementations.
                }
            }
        }
        this.stepClock = 0;
        this.stepIndex = 0;
        this.voice = this.createVoice(IDENTITIES[key] ?? FALLBACK_IDENTITY, this.fadeSeconds);
    }

    private createVoice(identity: MusicIdentity, fadeIn: number): Voice | null {
        const context = this.context;
        if (!context || !this.output) return null;
        const now = context.currentTime;
        const bus = context.createGain();
        setAt(bus.gain, fadeIn > 0 ? 0.0001 : 1, now);
        if (fadeIn > 0) rampTo(bus.gain, 1, now + fadeIn, false);
        bus.connect(this.output);

        const padFilter = context.createBiquadFilter();
        padFilter.type = "lowpass";
        padFilter.frequency.value = identity.cutoff;
        padFilter.Q.value = 0.5;
        const padGain = context.createGain();
        padGain.gain.value = identity.padLevel * 0.75;
        padFilter.connect(padGain);
        padGain.connect(bus);
        const padOscs: OscillatorNode[] = [];
        const opening = triad(identity.scale, identity.progression[0] ?? 0);
        for (const semitones of opening) {
            const osc = context.createOscillator();
            osc.type = identity.padWave;
            osc.frequency.value = identity.root * 2 * semitoneRatio(semitones);
            osc.connect(padFilter);
            osc.start();
            padOscs.push(osc);
        }

        const bassFilter = context.createBiquadFilter();
        bassFilter.type = "lowpass";
        bassFilter.frequency.value = 240;
        bassFilter.Q.value = 0.5;
        const bassGain = context.createGain();
        bassGain.gain.value = identity.bassLevel * 0.55;
        const bassOsc = context.createOscillator();
        bassOsc.type = identity.bassWave;
        bassOsc.frequency.value = identity.root;
        bassOsc.connect(bassFilter);
        bassFilter.connect(bassGain);
        bassGain.connect(bus);
        bassOsc.start();

        const arpGain = context.createGain();
        arpGain.gain.value = identity.arpLevel * 0.65;
        const arpFilter = context.createBiquadFilter();
        arpFilter.type = "lowpass";
        arpFilter.frequency.value = Math.max(1000, identity.cutoff);
        arpFilter.Q.value = 0.5;
        arpGain.connect(arpFilter);
        arpFilter.connect(bus);

        const percGain = context.createGain();
        percGain.gain.value = 0;
        percGain.connect(bus);

        return {
            identity,
            bus,
            padOscs,
            padFilter,
            padGain,
            bassOsc,
            bassFilter,
            bassGain,
            arpGain,
            arpFilter,
            percGain,
        };
    }

    private disposeVoice(): void {
        const voice = this.voice;
        this.voice = null;
        if (!voice) return;
        this.stopVoice(voice);
        disconnectNode(voice.bus);
    }

    private stopVoice(voice: Voice, when?: number): void {
        const stop = (osc: OscillatorNode): void => {
            if (when !== undefined) stopSourceAt(osc, when);
            else {
                try {
                    osc.stop();
                } catch {
                    // Already stopped.
                }
            }
        };
        for (const osc of voice.padOscs) stop(osc);
        stop(voice.bassOsc);
    }

    private triggerStep(voice: Voice, intensity: number, now: number): void {
        const id = voice.identity;
        const step = this.stepIndex;
        const chordIndex = Math.floor(step / 16) % id.progression.length;
        const chordDegree = id.progression[chordIndex] ?? 0;
        const chord = triad(id.scale, chordDegree);
        const chordStart = step % 16 === 0;

        if (chordStart) {
            for (let index = 0; index < voice.padOscs.length; index += 1) {
                const osc = voice.padOscs[index]!;
                const semitones = chord[index] ?? 0;
                setTarget(osc.frequency, id.root * 2 * semitoneRatio(semitones), now, 0.025);
            }
            setTarget(voice.bassOsc.frequency, id.root * semitoneRatio(chord[0] ?? 0), now, 0.025);
        }

        // Arpeggio walks the current chord in a fixed, consonant pattern.
        const arpPattern = [0, 1, 2, 1, 0, 2, 1, 2];
        const arpStep = step % arpPattern.length;
        const arpActive =
            step % 2 === 0 && this.hash(step, id.bpm) < 0.55 + id.density * 0.35 + intensity * 0.15;
        if (arpActive) {
            const note = chord[arpPattern[arpStep] ?? 0] ?? 0;
            const octave = arpStep === 2 || arpStep === 5 ? 12 : 0;
            this.playArpNote(voice, id.root * 2 * semitoneRatio(note + octave), id, now, intensity);
        }

        if (id.perc === "none" || intensity <= 0.24) return;
        const beat = step % 8;
        if (beat === 0 || (beat === 4 && intensity > 0.45)) {
            this.playKick(voice, now, intensity);
        } else if (id.perc === "soft" && (beat === 2 || beat === 6) && intensity > 0.32) {
            this.playHat(voice, now, intensity * 0.5, "hat");
        } else if (id.perc === "brush" && (beat === 2 || beat === 6) && intensity > 0.3) {
            this.playHat(voice, now, intensity * 0.55, "brush");
        }
    }

    private hash(a: number, b: number): number {
        let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
        x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
        return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
    }

    private playArpNote(
        voice: Voice,
        frequency: number,
        identity: MusicIdentity,
        now: number,
        intensity: number,
    ): void {
        const context = this.context;
        if (!context) return;
        const osc = context.createOscillator();
        osc.type = identity.arpWave;
        setAt(osc.frequency, frequency, now);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, 0.045 * (0.5 + intensity * 0.5), now + 0.03, false);
        rampTo(gain.gain, 0.0001, now + 0.42, true);
        osc.connect(gain);
        gain.connect(voice.arpGain);
        osc.start(now);
        osc.stop(now + 0.46);
    }

    private playKick(voice: Voice, now: number, intensity: number): void {
        const context = this.context;
        if (!context) return;
        const osc = context.createOscillator();
        osc.type = "sine";
        setAt(osc.frequency, 95, now);
        rampTo(osc.frequency, 52, now + 0.1, true);
        const gain = context.createGain();
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, 0.3 * (0.35 + intensity * 0.55), now + 0.01, false);
        rampTo(gain.gain, 0.0001, now + 0.16, true);
        osc.connect(gain);
        gain.connect(voice.percGain);
        osc.start(now);
        osc.stop(now + 0.18);
    }

    private playHat(voice: Voice, now: number, intensity: number, kind: "hat" | "brush"): void {
        const context = this.context;
        if (!context || !this.noiseBuffer) return;
        const source = context.createBufferSource();
        source.buffer = this.noiseBuffer;
        const filter = context.createBiquadFilter();
        if (kind === "brush") {
            filter.type = "lowpass";
            filter.frequency.value = 1100;
            filter.Q.value = 0.5;
        } else {
            filter.type = "highpass";
            filter.frequency.value = 6500;
            filter.Q.value = 0.5;
        }
        const gain = context.createGain();
        const duration = kind === "brush" ? 0.09 : 0.035;
        const peak = (kind === "brush" ? 0.12 : 0.07) * (0.35 + intensity * 0.5);
        setAt(gain.gain, 0.0001, now);
        rampTo(gain.gain, peak, now + 0.006, false);
        rampTo(gain.gain, 0.0001, now + duration, true);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(voice.percGain);
        source.start(now);
        source.stop(now + duration + 0.02);
    }
}
