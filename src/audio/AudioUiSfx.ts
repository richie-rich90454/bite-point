import { clamp01 } from "./AudioUtils";
import { AudioSfx, type SimEventLike, type UiSoundKind } from "./AudioSfx";

export class AudioUiSfx extends AudioSfx {
    playTireScrub(intensity = 0.6, surfaceMu = 1): void {
        const level = clamp01(intensity);
        const mu = Number.isFinite(surfaceMu) ? surfaceMu : 1;
        const rough = mu < 0.6;
        this.burst({
            duration: 0.18,
            gain: 0.08 * level,
            filterType: "bandpass",
            frequency: rough ? 500 : 1400,
            frequencyTo: rough ? 700 : 2100,
            q: 2.2,
        });
        if (!rough) {
            this.tone({
                type: "sawtooth",
                from: 1100,
                to: 1500,
                duration: 0.16,
                gain: 0.035 * level,
                filter: { type: "bandpass", frequency: 1300, q: 5 },
            });
        }
    }

    playImpact(strength = 0.6): void {
        const level = clamp01(strength);
        this.tone({ type: "sine", from: 110, to: 40, duration: 0.25, gain: 0.16 * level });
        this.burst({
            duration: 0.22,
            gain: 0.12 * level,
            filterType: "lowpass",
            frequency: 900,
            frequencyTo: 200,
        });
    }

    playHorn(seconds = 0.35): void {
        const duration = Math.max(0.05, Math.min(2, Number.isFinite(seconds) ? seconds : 0.35));
        this.tone({
            type: "sawtooth",
            from: 420,
            duration,
            gain: 0.055,
            filter: { type: "lowpass", frequency: 1800, q: 1.2 },
        });
        this.tone({
            type: "square",
            from: 528,
            duration,
            gain: 0.04,
            filter: { type: "lowpass", frequency: 1700, q: 1.2 },
        });
    }

    playLimiterHit(): void {
        this.tone({
            type: "square",
            from: 170,
            to: 150,
            duration: 0.09,
            gain: 0.05,
            filter: { type: "lowpass", frequency: 900, q: 0.8 },
        });
        this.burst({ duration: 0.05, gain: 0.04, filterType: "bandpass", frequency: 1200, q: 2 });
    }

    playStall(): void {
        this.tone({
            type: "sawtooth",
            from: 58,
            to: 24,
            duration: 0.4,
            gain: 0.1,
            filter: { type: "lowpass", frequency: 500, q: 0.8 },
        });
    }

    playUi(kind: UiSoundKind): void {
        switch (kind) {
            case "hover":
                this.tone({
                    type: "sine",
                    from: 920,
                    to: 980,
                    duration: 0.035,
                    gain: 0.025,
                    destination: this.master,
                });
                break;
            case "click":
                this.tone({
                    type: "triangle",
                    from: 680,
                    to: 480,
                    duration: 0.055,
                    gain: 0.05,
                    destination: this.master,
                });
                break;
            case "confirm":
                this.tone({
                    type: "sine",
                    from: 660,
                    duration: 0.09,
                    gain: 0.05,
                    destination: this.master,
                });
                this.tone({
                    type: "sine",
                    from: 990,
                    duration: 0.11,
                    gain: 0.05,
                    delay: 0.085,
                    destination: this.master,
                });
                break;
            case "back":
                this.tone({
                    type: "triangle",
                    from: 520,
                    to: 340,
                    duration: 0.09,
                    gain: 0.045,
                    destination: this.master,
                });
                break;
            case "error":
                this.tone({
                    type: "square",
                    from: 190,
                    to: 150,
                    duration: 0.16,
                    gain: 0.05,
                    destination: this.master,
                    filter: { type: "lowpass", frequency: 800, q: 0.8 },
                });
                break;
            default:
                break;
        }
    }

    handleSimEvent(event: SimEventLike, options: { gear?: number; quality?: number } = {}): void {
        switch (event.type) {
            case "stall":
                this.playStall();
                break;
            case "engine-start":
                this.playEngineStart();
                break;
            case "engine-stop":
                this.playEngineStop();
                break;
            case "gear-engaged":
                this.playGearShift(options.gear ?? 1, options.quality ?? 1);
                break;
            case "gear-rejected":
            case "reverse-blocked":
                this.playGearReject();
                break;
            case "redline":
                this.playLimiterHit();
                break;
            case "clutch-overheat":
                this.playUi("error");
                break;
            case "wheel-lock":
                this.playAbs(0.8);
                break;
            case "shift-hint":
                this.playUi("hover");
                break;
            case "barrier":
                this.playImpact(0.7);
                break;
            default:
                break;
        }
    }
}
