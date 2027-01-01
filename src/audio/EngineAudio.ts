import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { clamp01, disconnectNode, setTarget, stopSource } from "./AudioUtils";
import { ENGINE_PROFILES, resolveEngineProfile, type Profile } from "./EngineProfiles";
import { EngineSampleLayers, type EngineAudioOptions } from "./EngineSamples";
import { playBlowOff, playCrackle } from "./EngineTransients";

export type { EngineAudioOptions, EngineSampleUrls } from "./EngineSamples";
export type EngineSoundSet = string;

const MAX_HARMONICS = 6;

export class EngineAudio {
    private context: AudioContext | null = null;
    private output: GainNode | null = null;
    private toneFilter: BiquadFilterNode | null = null;
    private harmonicBus: GainNode | null = null;
    private harmonicOscillators: OscillatorNode[] = [];
    private harmonicGains: GainNode[] = [];
    private intakeSource: AudioBufferSourceNode | null = null;
    private intakeFilter: BiquadFilterNode | null = null;
    private intakeGain: GainNode | null = null;
    private exhaustSource: AudioBufferSourceNode | null = null;
    private exhaustFilter: BiquadFilterNode | null = null;
    private exhaustGain: GainNode | null = null;
    private whistleOscillator: OscillatorNode | null = null;
    private whistleGain: GainNode | null = null;
    private motorOscillator: OscillatorNode | null = null;
    private motorHighOscillator: OscillatorNode | null = null;
    private motorGain: GainNode | null = null;
    private motorHighGain: GainNode | null = null;
    private motorWhineOscillator: OscillatorNode | null = null;
    private motorWhineGain: GainNode | null = null;
    private exhaustPulseOscillator: OscillatorNode | null = null;
    private exhaustPulseDepth: GainNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private lastThrottle = 0;
    private crackleCooldown = 0;
    private blowOffCooldown = 0;
    private limiterPhase = 0;
    private soundSet: EngineSoundSet = "na";
    private profile: Profile = ENGINE_PROFILES.na!;
    private readonly sampleLayers: EngineSampleLayers;
    private sampleToken = 0;

    constructor(soundSet: string = "na", options: EngineAudioOptions = {}) {
        this.sampleLayers = new EngineSampleLayers(options);
        this.setSoundSet(soundSet);
    }

    get activeSoundSet(): EngineSoundSet {
        return this.soundSet;
    }

    get usesStarter(): boolean {
        return this.profile.usesStarter;
    }

    setSoundSet(soundSet: string): void {
        this.soundSet = resolveEngineProfile(soundSet);
        this.profile = ENGINE_PROFILES[this.soundSet] ?? ENGINE_PROFILES.na!;
        if (this.context) this.applyProfile();
    }

    attach(context: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer): void {
        if (this.context) this.teardown();
        this.context = context;
        this.sampleToken += 1;
        const token = this.sampleToken;

        const output = context.createGain();
        output.gain.value = 1;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 20;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.2;
        compressor.connect(output);
        output.connect(destination);
        this.output = output;

        const toneFilter = context.createBiquadFilter();
        toneFilter.type = "lowpass";
        toneFilter.frequency.value = 800;
        toneFilter.Q.value = 0.7;
        const harmonicBus = context.createGain();
        harmonicBus.gain.value = 0;
        toneFilter.connect(harmonicBus);
        harmonicBus.connect(compressor);
        this.toneFilter = toneFilter;
        this.harmonicBus = harmonicBus;

        for (let index = 0; index < MAX_HARMONICS; index += 1) {
            const oscillator = context.createOscillator();
            oscillator.type = "sine";
            oscillator.frequency.value = 40;
            const gain = context.createGain();
            gain.gain.value = 0;
            oscillator.connect(gain);
            gain.connect(toneFilter);
            oscillator.start();
            this.harmonicOscillators.push(oscillator);
            this.harmonicGains.push(gain);
        }

        this.intakeSource = context.createBufferSource();
        this.intakeSource.buffer = noiseBuffer;
        this.intakeSource.loop = true;
        this.intakeFilter = context.createBiquadFilter();
        this.intakeFilter.type = "bandpass";
        this.intakeFilter.frequency.value = 720;
        this.intakeFilter.Q.value = 1;
        this.intakeGain = context.createGain();
        this.intakeGain.gain.value = 0;
        this.intakeSource.connect(this.intakeFilter);
        this.intakeFilter.connect(this.intakeGain);
        this.intakeGain.connect(compressor);
        this.intakeSource.start();

        this.exhaustSource = context.createBufferSource();
        this.exhaustSource.buffer = noiseBuffer;
        this.exhaustSource.loop = true;
        this.exhaustFilter = context.createBiquadFilter();
        this.exhaustFilter.type = "lowpass";
        this.exhaustFilter.frequency.value = 160;
        this.exhaustFilter.Q.value = 0.8;
        this.exhaustGain = context.createGain();
        this.exhaustGain.gain.value = 0;
        this.exhaustSource.connect(this.exhaustFilter);
        this.exhaustFilter.connect(this.exhaustGain);
        this.exhaustGain.connect(compressor);
        this.exhaustSource.start();
        this.noiseBuffer = noiseBuffer;

        this.exhaustPulseOscillator = context.createOscillator();
        this.exhaustPulseOscillator.type = "square";
        this.exhaustPulseOscillator.frequency.value = 60;
        this.exhaustPulseDepth = context.createGain();
        this.exhaustPulseDepth.gain.value = 0;
        this.exhaustPulseOscillator.connect(this.exhaustPulseDepth);
        this.exhaustPulseDepth.connect(this.exhaustGain.gain);
        this.exhaustPulseOscillator.start();

        this.whistleOscillator = context.createOscillator();
        this.whistleOscillator.type = "sine";
        this.whistleOscillator.frequency.value = 2000;
        this.whistleGain = context.createGain();
        this.whistleGain.gain.value = 0;
        this.whistleOscillator.connect(this.whistleGain);
        this.whistleGain.connect(compressor);
        this.whistleOscillator.start();

        this.motorOscillator = context.createOscillator();
        this.motorOscillator.type = "triangle";
        this.motorOscillator.frequency.value = 240;
        this.motorGain = context.createGain();
        this.motorGain.gain.value = 0;
        this.motorOscillator.connect(this.motorGain);
        this.motorGain.connect(compressor);
        this.motorOscillator.start();

        this.motorHighOscillator = context.createOscillator();
        this.motorHighOscillator.type = "sine";
        this.motorHighOscillator.frequency.value = 480;
        this.motorHighGain = context.createGain();
        this.motorHighGain.gain.value = 0;
        this.motorHighOscillator.connect(this.motorHighGain);
        this.motorHighGain.connect(compressor);
        this.motorHighOscillator.start();

        this.motorWhineOscillator = context.createOscillator();
        this.motorWhineOscillator.type = "sine";
        this.motorWhineOscillator.frequency.value = 1500;
        this.motorWhineGain = context.createGain();
        this.motorWhineGain.gain.value = 0;
        this.motorWhineOscillator.connect(this.motorWhineGain);
        this.motorWhineGain.connect(compressor);
        this.motorWhineOscillator.start();

        this.applyProfile();
        void this.sampleLayers.load(
            context,
            this.output,
            () => token === this.sampleToken && this.context === context,
        );
    }

    update(state: VehicleRenderState, engineLevel: number, dt = 1 / 60): void {
        const context = this.context;
        if (!context || !this.harmonicBus) return;
        const now = context.currentTime;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
        const profile = this.profile;
        const level = clamp01(engineLevel);
        const throttle = clamp01(state.throttle);
        const rpm = Number.isFinite(state.rpm) ? Math.max(0, state.rpm) : 0;
        const speed = Number.isFinite(state.speedMps) ? Math.max(0, state.speedMps) : 0;
        const running = Boolean(state.engineRunning);
        const limiterActive = Boolean(state.fuelCut);
        const firing =
            profile.firingPerRev === null
                ? 0
                : Math.min(320, Math.max(20, (rpm / 60) * profile.firingPerRev));

        if (limiterActive) this.limiterPhase += step * 46;
        else this.limiterPhase = 0;
        const limiterWave = Math.sin(this.limiterPhase);
        const limiterPulse = limiterActive ? (limiterWave > 0 ? 1 : 0.24) : 1;
        const limiterRough = limiterActive ? 1 + 0.12 * Math.sin(this.limiterPhase * 3.3) : 1;

        for (let index = 0; index < this.harmonicOscillators.length; index += 1) {
            const spec = profile.harmonics[index];
            const oscillator = this.harmonicOscillators[index]!;
            const gain = this.harmonicGains[index]!;
            if (spec && firing > 0 && running) {
                setTarget(oscillator.frequency, Math.min(9000, firing * spec.ratio), now, 0.04);
                setTarget(
                    gain.gain,
                    spec.level * (0.65 + throttle * 0.35) * limiterRough,
                    now,
                    0.08,
                );
            } else {
                setTarget(gain.gain, 0, now, 0.06);
            }
        }

        const engineTarget =
            running && profile.firingPerRev !== null
                ? (profile.gain.idle + throttle * profile.gain.load) * level * limiterPulse
                : 0;
        setTarget(this.harmonicBus.gain, engineTarget, now, 0.07);

        if (this.toneFilter) {
            const cutoff = Math.min(
                profile.lowpass.max,
                profile.lowpass.base +
                    rpm * profile.lowpass.rpm +
                    throttle * profile.lowpass.load +
                    (limiterActive ? 600 : 0),
            );
            setTarget(this.toneFilter.frequency, cutoff, now, 0.06);
            setTarget(this.toneFilter.Q, 0.7 + throttle * 1.1, now, 0.1);
        }

        if (this.intakeGain && this.intakeFilter) {
            const intake = profile.intake;
            const target =
                intake && running
                    ? (intake.idle + throttle * intake.load) * level * limiterPulse
                    : 0;
            setTarget(this.intakeGain.gain, target, now, 0.09);
            if (intake) {
                setTarget(
                    this.intakeFilter.frequency,
                    intake.frequency + rpm * intake.rpm + throttle * 180,
                    now,
                    0.08,
                );
                setTarget(this.intakeFilter.Q, intake.q + throttle * 0.8, now, 0.1);
            }
        }

        let exhaustTarget = 0;
        if (this.exhaustGain && this.exhaustFilter) {
            const exhaust = profile.exhaust;
            exhaustTarget =
                exhaust && running
                    ? (exhaust.idle + throttle * exhaust.load) * level * limiterPulse
                    : 0;
            setTarget(this.exhaustGain.gain, exhaustTarget, now, 0.09);
            if (exhaust) {
                setTarget(
                    this.exhaustFilter.frequency,
                    exhaust.frequency + rpm * 0.02 + throttle * 90,
                    now,
                    0.09,
                );
                setTarget(this.exhaustFilter.Q, exhaust.q + throttle * 0.4, now, 0.1);
            }
        }
        if (this.exhaustPulseOscillator && this.exhaustPulseDepth) {
            const pulseHz = Math.max(20, firing * 0.5);
            setTarget(this.exhaustPulseOscillator.frequency, pulseHz, now, 0.03);
            setTarget(this.exhaustPulseDepth.gain, exhaustTarget * 0.62, now, 0.06);
        }

        if (this.whistleGain && this.whistleOscillator) {
            const whistle = profile.whistle;
            let target = 0;
            if (whistle && running && rpm > whistle.minRpm) {
                const spool = Math.min(1, (rpm - whistle.minRpm) / 2500);
                target = (0.25 + throttle * 0.75) * spool * whistle.load * level;
                setTarget(
                    this.whistleOscillator.frequency,
                    Math.min(7000, whistle.base + rpm * whistle.rpm + throttle * whistle.span),
                    now,
                    0.08,
                );
            }
            setTarget(this.whistleGain.gain, target, now, 0.12);
        }

        const motor = profile.motor;
        const motorActive = motor !== null && (running || speed > 0.5);
        if (
            this.motorGain &&
            this.motorHighGain &&
            this.motorOscillator &&
            this.motorHighOscillator
        ) {
            let target = 0;
            if (motor && motorActive) {
                const speedFactor = clamp01(0.18 + speed * 0.06);
                target =
                    (motor.level + throttle * motor.load) *
                    Math.max(speedFactor, 0.22 + throttle * 0.2) *
                    level *
                    limiterPulse;
                const frequency = Math.min(
                    6500,
                    motor.base + speed * motor.speed + rpm * 0.06 + throttle * 110,
                );
                setTarget(this.motorOscillator.frequency, frequency, now, 0.06);
                setTarget(
                    this.motorHighOscillator.frequency,
                    Math.min(11000, frequency * motor.harmonic),
                    now,
                    0.06,
                );
            }
            setTarget(this.motorGain.gain, target, now, 0.09);
            setTarget(this.motorHighGain.gain, target * 0.38, now, 0.09);
        }

        if (this.motorWhineOscillator && this.motorWhineGain) {
            let target = 0;
            if (motor && motorActive) {
                const whineDrive = Math.max(
                    clamp01(speed / 34),
                    clamp01(rpm / 6000),
                    throttle * 0.45,
                );
                target =
                    (motor.whineLevel + throttle * motor.whineLoad) *
                    whineDrive *
                    level *
                    limiterPulse;
                setTarget(
                    this.motorWhineOscillator.frequency,
                    Math.min(
                        12000,
                        motor.whineBase + speed * motor.whineSpeed + rpm * 0.35 + throttle * 420,
                    ),
                    now,
                    0.07,
                );
            }
            setTarget(this.motorWhineGain.gain, target, now, 0.08);
        }

        this.sampleLayers.update(now, running, level, throttle, rpm);

        this.crackleCooldown = Math.max(0, this.crackleCooldown - step);
        this.blowOffCooldown = Math.max(0, this.blowOffCooldown - step);
        const lifting = this.lastThrottle > 0.35 && throttle < 0.08;
        if (running && rpm > 2200 && (lifting || limiterActive) && this.crackleCooldown <= 0) {
            playCrackle(context, this.output, this.noiseBuffer, now, rpm);
            this.crackleCooldown = 0.035 + Math.random() * 0.13;
        }
        if (running && profile.whistle && lifting && rpm > 2800 && this.blowOffCooldown <= 0) {
            playBlowOff(context, this.output, this.noiseBuffer, now);
            this.blowOffCooldown = 0.35;
        }
        this.lastThrottle = throttle;
    }

    dispose(): void {
        this.teardown();
        this.context = null;
    }

    private applyProfile(): void {
        const context = this.context;
        const now = context?.currentTime ?? 0;
        for (let index = 0; index < this.harmonicOscillators.length; index += 1) {
            const spec = this.profile.harmonics[index];
            const oscillator = this.harmonicOscillators[index]!;
            const gain = this.harmonicGains[index]!;
            oscillator.type = spec?.type ?? "sine";
            setTarget(gain.gain, spec?.level ?? 0, now, 0.05);
        }
        if (this.intakeFilter) {
            setTarget(this.intakeFilter.Q, this.profile.intake?.q ?? 1, now, 0.05);
        }
        if (this.exhaustFilter) {
            setTarget(this.exhaustFilter.Q, this.profile.exhaust?.q ?? 0.8, now, 0.05);
        }
    }

    private teardown(): void {
        this.sampleToken += 1;
        for (const oscillator of this.harmonicOscillators) stopSource(oscillator);
        stopSource(this.intakeSource);
        stopSource(this.exhaustSource);
        stopSource(this.whistleOscillator);
        stopSource(this.motorOscillator);
        stopSource(this.motorHighOscillator);
        stopSource(this.motorWhineOscillator);
        stopSource(this.exhaustPulseOscillator);
        this.sampleLayers.clear();
        disconnectNode(this.output);
        this.harmonicOscillators = [];
        this.harmonicGains = [];
        this.intakeSource = null;
        this.intakeFilter = null;
        this.intakeGain = null;
        this.exhaustSource = null;
        this.exhaustFilter = null;
        this.exhaustGain = null;
        this.whistleOscillator = null;
        this.whistleGain = null;
        this.motorOscillator = null;
        this.motorHighOscillator = null;
        this.motorGain = null;
        this.motorHighGain = null;
        this.motorWhineOscillator = null;
        this.motorWhineGain = null;
        this.exhaustPulseOscillator = null;
        this.exhaustPulseDepth = null;
        this.noiseBuffer = null;
        this.lastThrottle = 0;
        this.crackleCooldown = 0;
        this.blowOffCooldown = 0;
        this.limiterPhase = 0;
        this.toneFilter = null;
        this.harmonicBus = null;
        this.output = null;
    }
}
