import { clamp, lerpAngle, wrapAngle } from "../simulation/core/MathUtils";
import type { TelemetrySample } from "../simulation/telemetry/TelemetryRecorder";
import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import { gearLabel } from "../simulation/vehicle/VehicleTypes";
import type { SimulatorApplication } from "./SimulatorApplication";

export interface ReplaySession {
    samples: TelemetrySample[];
    elapsedS: number;
    durationS: number;
}

export function startReplay(app: SimulatorApplication): void {
    const samples = app.simulation.recorder.samples();
    if (samples.length < 4) {
        app.ui.showToast("Drive for a moment before replaying.", "warning");
        return;
    }
    const startTime = Math.max(samples[0]!.t, samples[samples.length - 1]!.t - 20);
    const windowSamples = samples.filter((sample) => sample.t >= startTime);
    if (windowSamples.length < 4) {
        app.ui.showToast("Not enough recent telemetry to replay.", "warning");
        return;
    }
    app.replay = {
        samples: windowSamples,
        elapsedS: 0,
        durationS: Math.max(0.5, windowSamples[windowSamples.length - 1]!.t - windowSamples[0]!.t),
    };
    app.input.releaseAllForReset();
    app.ui.showToast("Replaying the last 20 seconds. Press Esc to stop.", "info");
}

export function stopReplay(app: SimulatorApplication, resume: boolean): void {
    app.replay = null;
    app.clock.reset();
    app.lastFrameMs = performance.now();
    if (resume) {
        void app.audio.resume();
        app.ui.showToast("Replay stopped.", "info");
    }
}

export function renderReplayFrame(app: SimulatorApplication, delta: number): void {
    const replay = app.replay;
    if (!replay) return;
    replay.elapsedS += delta;
    if (replay.elapsedS >= replay.durationS) {
        stopReplay(app, false);
        app.ui.openPause("drive");
        app.ui.showToast("Replay finished.", "info");
        return;
    }
    const time = replay.samples[0]!.t + replay.elapsedS;
    const state = buildReplayState(app, replay.samples, time);
    app.renderer.sync(state, delta);
    app.renderer.render();
    app.audio.update(state, delta);
    app.updateUi(state, app.clock.stats(), []);
}

export function buildReplayState(
    app: SimulatorApplication,
    samples: TelemetrySample[],
    time: number,
): VehicleRenderState {
    let low = 0;
    let high = samples.length - 1;
    while (high - low > 1) {
        const mid = (low + high) >>> 1;
        if (samples[mid]!.t <= time) low = mid;
        else high = mid;
    }
    const a = samples[low]!;
    const b = samples[high]!;
    const span = b.t - a.t;
    const t = span > 0 ? clamp((time - a.t) / span, 0, 1) : 0;
    const sample = a;
    const heading = wrapAngle(lerpAngle(a.heading, b.heading, t));
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    const speed = a.speedMps + (b.speedMps - a.speedMps) * t;
    const rpm = a.engineRpm + (b.engineRpm - a.engineRpm) * t;
    const config = app.config;
    const front = config.wheelbaseM * (1 - config.frontWeightBias);
    const rear = -config.wheelbaseM * config.frontWeightBias;
    const halfTrack = config.trackM / 2;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const hFL = app.road.heightAt(
        x + cos * front - sin * -halfTrack,
        y + sin * front + cos * -halfTrack,
    );
    const hFR = app.road.heightAt(
        x + cos * front - sin * halfTrack,
        y + sin * front + cos * halfTrack,
    );
    const hRL = app.road.heightAt(
        x + cos * rear - sin * -halfTrack,
        y + sin * rear + cos * -halfTrack,
    );
    const hRR = app.road.heightAt(
        x + cos * rear - sin * halfTrack,
        y + sin * rear + cos * halfTrack,
    );
    const pitch = Math.atan2((hFL + hFR) / 2 - (hRL + hRR) / 2, config.wheelbaseM);
    const roll = Math.atan2((hFL + hRL) / 2 - (hFR + hRR) / 2, config.trackM);
    const slopeLateral = Math.atan2((hFR + hRR) / 2 - (hFL + hRL) / 2, config.trackM);
    const engagement = app.simulation.clutch.engagementForPedal(sample.clutchPedal);
    const mode =
        engagement < 0.01
            ? "open"
            : Math.abs(sample.clutchSlipRadPerSec) > 2
              ? "slipping"
              : "locked";
    const gearPosition =
        config.gearbox.gates.find((position) => position.gear === sample.gear) ??
        config.gearbox.gates.find((position) => position.gear === 0)!;
    const staticLoad = (config.massKg * 9.80665) / 4;
    return {
        timeS: sample.t,
        pose: {
            x,
            y,
            z,
            heading,
            pitch,
            roll,
            vx: sample.forwardSpeed,
            vy: sample.lateralSpeed,
            yawRate: sample.yawRate,
        },
        speedMps: speed,
        speedKph: speed * 3.6,
        rpm,
        gear: sample.gear,
        gearLabel: gearLabel(sample.gear),
        throttle: sample.throttle,
        brake: sample.brake,
        clutchPedal: sample.clutchPedal,
        clutchBitePedal: config.clutch.bitePoint,
        clutchEngagementWidth: config.clutch.engagementWidth,
        handbrake: sample.handbrake,
        steeringInput: 0,
        steeringAngleRad: sample.wheelSteer,
        steeringWheelAngleRad: sample.wheelSteer * 13,
        ignition: true,
        starter: false,
        engineRunning: sample.running,
        cranking: false,
        fuelCut: sample.fuelCut,
        engineTorqueNm: sample.engineTorqueNm,
        clutchMode: mode,
        clutchSlipRadPerSec: sample.clutchSlipRadPerSec,
        clutchCapacityNm: config.clutch.maxCapacityNm * engagement,
        clutchEngagement: engagement,
        clutchTemperatureC: sample.clutchTempC,
        clutchWear: sample.clutchWear,
        gearboxTorqueFactor: sample.gear === 0 ? 0 : 1,
        shifterGate: gearPosition.gate,
        shifterSlot: gearPosition.slot,
        shifterGrabbed: false,
        sessionSurfaceMu: sample.surfaceMu,
        slopeForward: sample.slope,
        slopeLateral,
        wheelLocked: false,
        wheels: [0, 1, 2, 3].map((index) => ({
            omega: sample.wheelOmegas[index]!,
            steerAngleRad: index < 2 ? sample.wheelSteer : 0,
            normalLoadN: staticLoad,
            slipRatio: index < 2 ? sample.frontSlip : sample.rearSlip,
            compressionM: 0.12,
            longitudinalForceN: 0,
        })),
    };
}
