// Aerodynamic load transfer follows Hucho [R11].
import type { VehicleConfig } from "../config/VehicleConfig";
import { EngineModel, type EngineResult } from "../engine/EngineModel";
import { ClutchModel, type ClutchResult } from "../clutch/ClutchModel";
import { HPatternShifter } from "../gearbox/HPatternShifter";
import { ManualGearbox, SynchronizerModel, type EngagementResult } from "../gearbox/ManualGearbox";
import { DrivelineModel } from "../driveline/DrivelineModel";
import { TireModel } from "../tires/TireModel";
import { SteeringModel } from "../steering/SteeringModel";
import { BrakeModel } from "../brakes/BrakeModel";
import { SuspensionModel } from "../suspension/SuspensionModel";
import { WheelModel } from "./WheelModel";
import { VehicleBodyModel } from "./VehicleBodyModel";
import { RoadContactProvider } from "../road/RoadContactProvider";
import { clamp, clamp01, GRAVITY, moveTowards, ShapePreservingCurve } from "../core/MathUtils";
import { TelemetryRecorder, type TelemetrySample } from "../telemetry/TelemetryRecorder";
import { gearLabel, type VehicleRenderState } from "./VehicleTypes";
import {
    createDrivingAssists,
    DEFAULT_DRIVING_MODE,
    type DrivingAssists,
    type HandlingMode,
} from "./DrivingMode";

export interface VehicleControls {
    throttle: number;
    brake: number;
    clutchPedal: number;
    steering: number;
    handbrake: boolean;
    ignition: boolean;
    starter: boolean;
}

export type SimEventType =
    | "stall"
    | "engine-start"
    | "engine-stop"
    | "gear-engaged"
    | "gear-rejected"
    | "reverse-blocked"
    | "redline"
    | "clutch-overheat"
    | "wheel-lock"
    | "shift-hint"
    | "barrier";

export interface SimEvent {
    timeS: number;
    type: SimEventType;
    message: string;
}

export interface ResetOptions {
    x?: number;
    y?: number;
    heading?: number;
    engineRunning?: boolean;
    gear?: number;
    clutchPedal?: number;
    ignition?: boolean;
}

const DEFAULT_CONTROLS: VehicleControls = {
    throttle: 0,
    brake: 0,
    clutchPedal: 1,
    steering: 0,
    handbrake: false,
    ignition: false,
    starter: false,
};

export class VehicleSimulation {
    readonly body: VehicleBodyModel;
    readonly engine: EngineModel;
    readonly clutch: ClutchModel;
    readonly gearbox: ManualGearbox;
    readonly shifter: HPatternShifter;
    readonly driveline: DrivelineModel;
    readonly tire: TireModel;
    readonly steering: SteeringModel;
    readonly brakes: BrakeModel;
    readonly suspensionFront: SuspensionModel;
    readonly suspensionRear: SuspensionModel;
    readonly wheels: [WheelModel, WheelModel, WheelModel, WheelModel];
    readonly road: RoadContactProvider;
    readonly recorder: TelemetryRecorder;
    controls: VehicleControls = { ...DEFAULT_CONTROLS };
    speedLimitKph: number | null = null;
    readonly assists: DrivingAssists = createDrivingAssists();
    handlingMode: HandlingMode = DEFAULT_DRIVING_MODE.handlingMode;
    launchControl = true;
    timeS = 0;

    get autoClutch(): boolean {
        return this.assists.autoClutch;
    }

    set autoClutch(value: boolean) {
        this.assists.autoClutch = value;
    }

    get stabilityAssist(): boolean {
        return this.assists.stabilityControl;
    }

    set stabilityAssist(value: boolean) {
        this.assists.stabilityControl = value;
    }
    lastEngineResult: EngineResult;
    lastClutchResult: ClutchResult;
    lastEngagement: EngagementResult | null = null;
    private neutralInputOmega = 0;
    private launchState: "idle" | "holding" | "releasing" | "launched" = "idle";
    private launchClutchPedal = 1;
    private autoClutchPedalValue = 1;
    private readonly launchRpm: number;
    private events: SimEvent[] = [];
    private eventCooldowns = new Map<SimEventType, number>();
    private wheelLoads: [number, number, number, number] = [0, 0, 0, 0];
    private wheelCompressions: [number, number, number, number] = [0, 0, 0, 0];
    private slopeForward = 0;
    private slopeLateral = 0;
    private surfaceMu = 1;
    private suspensionPitchRad = 0;
    private suspensionRollRad = 0;

    constructor(
        readonly config: VehicleConfig,
        road = new RoadContactProvider(),
    ) {
        this.body = new VehicleBodyModel(
            config.massKg,
            config.wheelbaseM,
            config.trackM,
            config.cgHeightM,
            0,
            0,
            0,
        );
        this.launchRpm = Math.min(5200, config.engine.redlineRpm * 0.55);
        const curve = new ShapePreservingCurve(config.engine.torqueCurve);
        this.engine = new EngineModel({
            ...config.engine,
            torqueAtRpm: (rpm) => curve.evaluate(rpm),
        });
        this.clutch = new ClutchModel(config.clutch);
        const synchronizer = new SynchronizerModel(config.gearbox.syncSpeedThresholdRadPerSec);
        this.gearbox = new ManualGearbox({
            gearRatios: config.gearRatios,
            reverseRatio: config.reverseRatio,
            shiftTimeS: config.gearbox.shiftTimeS,
            reverseMaxSpeedMps: config.gearbox.reverseMaxSpeedMps,
            synchronizer,
        });
        this.shifter = new HPatternShifter({
            positions: config.gearbox.gates,
            shiftTimeS: config.gearbox.shiftTimeS,
        });
        this.driveline = new DrivelineModel(
            config.finalDriveRatio,
            config.drivetrainEfficiency,
            config.drivetrain,
            config.awdTorqueSplit,
        );
        this.tire = new TireModel(config.tires);
        this.steering = new SteeringModel(config.steering);
        this.brakes = new BrakeModel(config.brakes);
        this.suspensionFront = new SuspensionModel({
            springRateNm: config.suspension.springRateFrontNm,
            damperNsm: config.suspension.damperNsm,
            rideHeightM: config.suspension.rideHeightM,
            maxCompressionM: config.suspension.maxCompressionM,
            bumpStopRateNm: config.suspension.bumpStopRateNm,
        });
        this.suspensionRear = new SuspensionModel({
            springRateNm: config.suspension.springRateRearNm,
            damperNsm: config.suspension.damperNsm,
            rideHeightM: config.suspension.rideHeightM,
            maxCompressionM: config.suspension.maxCompressionM,
            bumpStopRateNm: config.suspension.bumpStopRateNm,
        });
        this.wheels = [
            new WheelModel("front-left", this.tire),
            new WheelModel("front-right", this.tire),
            new WheelModel("rear-left", this.tire),
            new WheelModel("rear-right", this.tire),
        ];
        this.road = road;
        this.recorder = new TelemetryRecorder();

        this.lastEngineResult = this.makeEnginePlaceholder();
        this.lastClutchResult = this.makeClutchPlaceholder();
        this.reset({});
    }

    get x(): number {
        return this.body.state.x;
    }

    get y(): number {
        return this.body.state.y;
    }

    get speedMps(): number {
        return this.body.speedMps;
    }

    get gear(): number {
        return this.gearbox.gear;
    }

    get wheelOmegas(): [number, number, number, number] {
        return [
            this.wheels[0].omega,
            this.wheels[1].omega,
            this.wheels[2].omega,
            this.wheels[3].omega,
        ];
    }

    step(dt: number, controls: VehicleControls): void {
        if (!(dt > 0)) return;
        this.controls = {
            throttle: clamp01(controls.throttle),
            brake: clamp01(controls.brake),
            clutchPedal: clamp01(controls.clutchPedal),
            steering: clamp(controls.steering, -1, 1),
            handbrake: controls.handbrake,
            ignition: controls.ignition,
            starter: controls.starter,
        };
        this.body.capturePrevious();
        this.timeS += dt;

        this.shifter.update(dt);
        this.gearbox.update(dt);
        const playerThrottle = this.controls.throttle;
        if (this.autoClutch) this.controls.clutchPedal = this.autoClutchPedal(dt);
        this.applyLaunchControl(dt, playerThrottle);
        this.steering.update(dt, this.controls.steering, this.body.state.vx);
        this.surfaceMu =
            this.handlingMode === "simulation"
                ? this.road.surfaceAt(this.body.state.x, this.body.state.y).friction
                : this.road.surfaceMuAt(this.body.state.x, this.body.state.y);

        const wheelPositions = this.wheelPositions();
        const frontHeights = [
            this.road.heightAt(wheelPositions[0]!.x, wheelPositions[0]!.y),
            this.road.heightAt(wheelPositions[1]!.x, wheelPositions[1]!.y),
        ];
        const rearHeights = [
            this.road.heightAt(wheelPositions[2]!.x, wheelPositions[2]!.y),
            this.road.heightAt(wheelPositions[3]!.x, wheelPositions[3]!.y),
        ];
        const zFront = (frontHeights[0]! + frontHeights[1]!) / 2;
        const zRear = (rearHeights[0]! + rearHeights[1]!) / 2;
        const zLeft = (frontHeights[0]! + rearHeights[0]!) / 2;
        const zRight = (frontHeights[1]! + rearHeights[1]!) / 2;
        const slopeForward = Math.atan2(zFront - zRear, this.config.wheelbaseM);
        const slopeLateral = Math.atan2(zRight - zLeft, this.config.trackM);
        this.slopeForward = slopeForward;
        this.slopeLateral = slopeLateral;

        const outputOmega = this.outputShaftOmega();
        const ratio = this.gearbox.ratio;
        let inputOmega: number;
        if (this.gearbox.gear !== 0) {
            inputOmega = outputOmega * ratio;
        } else {
            const engagement = this.clutch.engagementForPedal(this.controls.clutchPedal);
            if (engagement > 0.5) {
                this.neutralInputOmega +=
                    (this.engine.angularVelocity - this.neutralInputOmega) * Math.min(1, 24 * dt);
            } else {
                this.neutralInputOmega *= Math.exp(-2.2 * dt);
            }
            inputOmega = this.neutralInputOmega;
        }

        const reflectedInertia =
            this.gearbox.gear !== 0
                ? this.driveline.reflectedInertiaKgM2(
                      ratio,
                      this.config.massKg,
                      this.config.wheelRadiusM,
                      this.config.wheelInertiaKgM2,
                      this.driveline.drivenWheelCount,
                  )
                : 0.05;
        const clutchResult = this.clutch.computeTorque(
            this.controls.clutchPedal,
            this.engine.angularVelocity,
            inputOmega,
            dt,
            this.config.engine.inertiaKgM2,
            reflectedInertia,
        );
        this.lastClutchResult = clutchResult;
        const engineResult = this.engine.update(
            {
                throttle: this.controls.throttle,
                ignition: this.controls.ignition,
                starter: this.controls.starter,
            },
            clutchResult.torqueNm,
            dt,
        );
        const wasRunning = this.lastEngineResult.running;
        this.lastEngineResult = engineResult;
        if (engineResult.running && !wasRunning)
            this.pushEvent("engine-start", "Engine started.", 0);
        if (engineResult.stalledThisStep) {
            this.pushEvent("stall", "Engine stalled. Press the clutch, then hold K to restart.", 0);
        }
        if (!engineResult.running && wasRunning && !engineResult.stalledThisStep) {
            this.pushEvent("engine-stop", "Engine stopped.", 0.5);
        }

        const speedMagnitude = Math.abs(this.body.state.vx);
        const cosSlope =
            1 /
            Math.sqrt(
                1 + this.slopeForward * this.slopeForward + this.slopeLateral * this.slopeLateral,
            );
        const weight = this.config.massKg * GRAVITY * cosSlope;
        const staticFront = weight * this.config.frontWeightBias;
        const staticRear = weight * (1 - this.config.frontWeightBias);
        const longAccel = clamp(this.body.lastLongitudinalAcceleration, -14, 14);
        const latAccel = clamp(this.body.lastLateralAcceleration, -14, 14);
        const longTransfer =
            (this.config.massKg * longAccel * this.config.cgHeightM) / this.config.wheelbaseM;
        const dynamicPressure =
            0.5 * this.config.aero.airDensity * this.body.state.vx * this.body.state.vx;
        const downforceN = dynamicPressure * (this.config.aero.downforceCoefficient ?? 0);
        const frontLiftN = dynamicPressure * (this.config.aero.frontLiftCoefficient ?? 0);
        const rearLiftN = dynamicPressure * (this.config.aero.rearLiftCoefficient ?? 0);
        // Downforce loads the axles; a positive lift coefficient unloads them.
        const frontAxleLoad = Math.max(
            0,
            staticFront - longTransfer + downforceN * 0.45 - frontLiftN,
        );
        const rearAxleLoad = Math.max(0, staticRear + longTransfer + downforceN * 0.55 - rearLiftN);
        const lateralTransfer =
            (this.config.massKg * latAccel * this.config.cgHeightM) / this.config.trackM;
        const frontLateralTransfer = lateralTransfer * 0.55;
        const rearLateralTransfer = lateralTransfer * 0.45;
        this.wheelLoads = [
            Math.max(0, frontAxleLoad / 2 + frontLateralTransfer),
            Math.max(0, frontAxleLoad / 2 - frontLateralTransfer),
            Math.max(0, rearAxleLoad / 2 + rearLateralTransfer),
            Math.max(0, rearAxleLoad / 2 - rearLateralTransfer),
        ];
        this.wheelCompressions = [
            this.suspensionFront.compressionForLoad(this.wheelLoads[0]),
            this.suspensionFront.compressionForLoad(this.wheelLoads[1]),
            this.suspensionRear.compressionForLoad(this.wheelLoads[2]),
            this.suspensionRear.compressionForLoad(this.wheelLoads[3]),
        ];
        if (this.handlingMode === "simulation") {
            const staticFrontLoad =
                (this.config.massKg * GRAVITY * this.config.frontWeightBias) / 2;
            const staticRearLoad =
                (this.config.massKg * GRAVITY * (1 - this.config.frontWeightBias)) / 2;
            const frontDeflection =
                (this.wheelCompressions[0] + this.wheelCompressions[1]) / 2 -
                this.suspensionFront.compressionForLoad(staticFrontLoad);
            const rearDeflection =
                (this.wheelCompressions[2] + this.wheelCompressions[3]) / 2 -
                this.suspensionRear.compressionForLoad(staticRearLoad);
            const leftDeflection = (this.wheelCompressions[0] + this.wheelCompressions[2]) / 2;
            const rightDeflection = (this.wheelCompressions[1] + this.wheelCompressions[3]) / 2;
            this.suspensionPitchRad = clamp(
                Math.atan2(-(frontDeflection - rearDeflection), this.config.wheelbaseM),
                -0.12,
                0.12,
            );
            this.suspensionRollRad = clamp(
                Math.atan2(-(leftDeflection - rightDeflection), this.config.trackM),
                -0.12,
                0.12,
            );
        } else {
            this.suspensionPitchRad = 0;
            this.suspensionRollRad = 0;
        }

        let drivenSlip = 0;
        for (const index of this.drivenWheelIndices()) {
            drivenSlip = Math.max(drivenSlip, Math.abs(this.wheels[index]!.slipRatio));
        }
        const tractionScale =
            this.handlingMode === "simulation"
                ? this.assists.tractionControl
                    ? clamp(1 - (drivenSlip - 0.1) * 4, 0.15, 1)
                    : 1
                : this.stabilityAssist
                  ? clamp(1 - (drivenSlip - 0.08) * 4, 0.25, 1)
                  : 1;
        const totalDriveTorque =
            this.driveline.totalWheelDriveTorque(
                clutchResult.mode === "locked" && this.gearbox.gear !== 0
                    ? this.lastEngineResult.torqueNm
                    : clutchResult.torqueNm,
                ratio,
                this.gearbox.torqueFactor,
            ) * tractionScale;
        const axleTorque = this.driveline.driveTorqueByAxle(totalDriveTorque);
        const [frontLeftDrive, frontRightDrive] = this.driveline.frontDifferential.distribute(
            axleTorque.frontNm,
        );
        const [rearLeftDrive, rearRightDrive] = this.driveline.rearDifferential.distribute(
            axleTorque.rearNm,
        );
        const driveTorques = [
            frontLeftDrive,
            frontRightDrive,
            rearLeftDrive,
            rearRightDrive,
        ] as const;
        const yawRate = this.body.state.yawRate;
        const halfTrack = this.config.trackM / 2;
        const frontBrake = this.brakes.torqueForWheel(
            this.controls.brake,
            this.controls.handbrake,
            "front",
        );
        const rearBrake = this.brakes.torqueForWheel(
            this.controls.brake,
            this.controls.handbrake,
            "rear",
        );
        let wheelSurfaceMu: number[];
        let wheelSurfaceLateralMu: number[];
        if (this.handlingMode === "simulation") {
            const grips = wheelPositions.map((position) =>
                this.road.surfaceAt(position.x, position.y),
            );
            wheelSurfaceMu = grips.map((grip) => grip.friction);
            wheelSurfaceLateralMu = grips.map((grip) => grip.lateralGrip);
        } else {
            wheelSurfaceMu = wheelPositions.map((position) =>
                this.road.surfaceMuAt(position.x, position.y),
            );
            wheelSurfaceLateralMu = wheelSurfaceMu;
        }
        const wheelSpeeds = [
            this.body.state.vx - yawRate * -halfTrack,
            this.body.state.vx - yawRate * halfTrack,
            this.body.state.vx - yawRate * -halfTrack,
            this.body.state.vx - yawRate * halfTrack,
        ];

        const absActive = this.handlingMode === "simulation" && this.assists.abs;
        const wheelResults = this.wheels.map((wheel, index) =>
            wheel.update({
                dt,
                driveTorqueNm: driveTorques[index]!,
                brakeTorqueNm: index < 2 ? frontBrake : rearBrake,
                normalLoadN: this.wheelLoads[index]!,
                forwardSpeedMps: wheelSpeeds[index]!,
                surfaceMu: wheelSurfaceMu[index]!,
                wheelRadiusM: this.config.wheelRadiusM,
                wheelInertiaKgM2: this.config.wheelInertiaKgM2,
                abs: absActive,
            }),
        );

        const steerAngle = this.steering.angleRad;
        let longitudinalN: number;
        let lateralN: number;
        let yawMoment: number;
        if (this.handlingMode === "simulation") {
            const vxSafe = Math.max(speedMagnitude, 1);
            const effectiveSteer = this.body.state.vx >= 0 ? steerAngle : -steerAngle;
            const a = this.config.wheelbaseM * (1 - this.config.frontWeightBias);
            const b = this.config.wheelbaseM * this.config.frontWeightBias;
            const lowSpeedGrip = clamp(speedMagnitude / 1.2, 0, 1);
            const wheelLongOffsets = [a, a, -b, -b];
            const wheelLatOffsets = [-halfTrack, halfTrack, -halfTrack, halfTrack];
            let totalLongitudinal = 0;
            let totalLateral = 0;
            let totalYaw = 0;
            for (let index = 0; index < 4; index += 1) {
                const result = wheelResults[index]!;
                const load = this.wheelLoads[index]!;
                const steer = index < 2 ? effectiveSteer : 0;
                const alpha =
                    Math.atan2(this.body.state.vy + yawRate * wheelLongOffsets[index]!, vxSafe) -
                    steer;
                const lateralRaw =
                    -this.tire.lateralForce(alpha, load, wheelSurfaceLateralMu[index]!) *
                    lowSpeedGrip;
                const combined = this.tire.combinedForces(
                    result.longitudinalForceN,
                    lateralRaw,
                    load,
                    wheelSurfaceMu[index]!,
                    wheelSurfaceLateralMu[index]!,
                );
                const cosSteer = Math.cos(steer);
                const sinSteer = Math.sin(steer);
                const bodyLongitudinal =
                    combined.longitudinal * cosSteer - combined.lateral * sinSteer;
                const bodyLateral = combined.longitudinal * sinSteer + combined.lateral * cosSteer;
                totalLongitudinal += bodyLongitudinal;
                totalLateral += bodyLateral;
                totalYaw +=
                    wheelLongOffsets[index]! * bodyLateral -
                    wheelLatOffsets[index]! * bodyLongitudinal;
            }
            if (this.assists.stabilityControl) {
                const slipAngle = Math.atan2(this.body.state.vy, vxSafe);
                const slide = clamp((Math.abs(slipAngle) - 0.035) * 4, 0, 1);
                const kinematicYaw =
                    (this.body.state.vx / this.config.wheelbaseM) * Math.tan(steerAngle);
                const yawTargetError = this.body.state.yawRate - kinematicYaw;
                const yawHold = clamp(speedMagnitude / 16, 0, 1);
                totalLateral += -this.body.state.vy * this.config.massKg * 3.5 * slide;
                totalYaw +=
                    -this.body.state.yawRate * this.config.massKg * 2 * slide -
                    clamp(yawTargetError, -1.2, 1.2) * this.config.massKg * 0.9 * yawHold;
            }
            longitudinalN = totalLongitudinal;
            lateralN = totalLateral;
            yawMoment = totalYaw;
        } else {
            const frontLongitudinal =
                wheelResults[0]!.longitudinalForceN + wheelResults[1]!.longitudinalForceN;
            const rearLongitudinal =
                wheelResults[2]!.longitudinalForceN + wheelResults[3]!.longitudinalForceN;
            const vxSafe = Math.max(speedMagnitude, 1);
            const effectiveSteer = this.body.state.vx >= 0 ? steerAngle : -steerAngle;
            const a = this.config.wheelbaseM * (1 - this.config.frontWeightBias);
            const b = this.config.wheelbaseM * this.config.frontWeightBias;
            const alphaFront =
                Math.atan2(this.body.state.vy + yawRate * a, vxSafe) - effectiveSteer;
            const alphaRear = Math.atan2(this.body.state.vy - yawRate * b, vxSafe);
            const muFront = (wheelSurfaceMu[0]! + wheelSurfaceMu[1]!) / 2;
            const muRear = (wheelSurfaceMu[2]! + wheelSurfaceMu[3]!) / 2;
            const lowSpeedGrip = clamp(speedMagnitude / 1.2, 0, 1);
            const frontLateralRaw =
                -this.tire.lateralForce(alphaFront, frontAxleLoad, muFront) * lowSpeedGrip;
            const rearLateralRaw =
                -this.tire.lateralForce(alphaRear, rearAxleLoad, muRear) * lowSpeedGrip;
            const combinedFront = this.tire.combinedForces(
                frontLongitudinal,
                frontLateralRaw,
                frontAxleLoad,
                muFront,
            );
            const combinedRear = this.tire.combinedForces(
                rearLongitudinal,
                rearLateralRaw,
                rearAxleLoad,
                muRear,
            );

            const slipAngle = Math.atan2(this.body.state.vy, Math.max(speedMagnitude, 1));
            const slide = clamp((Math.abs(slipAngle) - 0.035) * 4, 0, 1);
            const kinematicYaw =
                (this.body.state.vx / this.config.wheelbaseM) * Math.tan(steerAngle);
            const yawTargetError = this.body.state.yawRate - kinematicYaw;
            const yawHold = clamp(speedMagnitude / 16, 0, 1);
            const stabilityLateralN = this.stabilityAssist
                ? -this.body.state.vy * this.config.massKg * 3.8 * slide
                : 0;
            const stabilityYawNm = this.stabilityAssist
                ? -this.body.state.yawRate * this.config.massKg * 2 * slide -
                  clamp(yawTargetError, -1.2, 1.2) * this.config.massKg * 0.9 * yawHold
                : 0;
            const yawMomentArcade =
                a * combinedFront.lateral * Math.cos(effectiveSteer) -
                b * combinedRear.lateral +
                stabilityYawNm;
            longitudinalN = combinedFront.longitudinal + combinedRear.longitudinal;
            lateralN = combinedFront.lateral + combinedRear.lateral + stabilityLateralN;
            yawMoment = yawMomentArcade;
        }
        const dragN =
            0.5 *
            this.config.aero.airDensity *
            this.config.aero.dragAreaCdA *
            this.body.state.vx *
            speedMagnitude;
        const rollingResistanceN =
            speedMagnitude > 0.05
                ? Math.sign(this.body.state.vx) *
                  this.config.tires.rollingResistance *
                  weight *
                  this.road.rollingResistanceScaleAt(this.body.state.x, this.body.state.y)
                : 0;

        this.body.step(dt, {
            longitudinalN,
            lateralN,
            yawMomentNm: yawMoment,
            dragN,
            rollingResistanceN,
            slopeForward,
            slopeLateral,
            steerAngleRad: steerAngle,
        });
        if (this.stabilityAssist) {
            const stabilitySpeed = Math.abs(this.body.state.vx);
            const maxYawRate = clamp(15 / Math.max(5, stabilitySpeed), 0.03, 3.2);
            if (Math.abs(this.body.state.yawRate) > maxYawRate) {
                this.body.state.yawRate = moveTowards(
                    this.body.state.yawRate,
                    Math.sign(this.body.state.yawRate) * maxYawRate,
                    24 * dt,
                );
            }
            const maxLateralSpeed = clamp(0.4 + stabilitySpeed * 0.12, 1, 8);
            if (Math.abs(this.body.state.vy) > maxLateralSpeed) {
                this.body.state.vy = moveTowards(
                    this.body.state.vy,
                    Math.sign(this.body.state.vy) * maxLateralSpeed,
                    16 * dt,
                );
            }
        }
        // No default top-speed clamp: maximum road speed emerges from engine power,
        // aerodynamic drag, gearing, rolling resistance and the rev limiter. The
        // optional limiter exists only for players who explicitly enable it.
        if (this.speedLimitKph !== null) {
            const limitMps = this.speedLimitKph / 3.6;
            if (this.body.state.vx > limitMps) this.body.state.vx = limitMps;
        }
        // reverseMaxSpeedMps is the engagement lockout threshold, not a driving
        // speed limiter. Reverse road speed follows its ratio and the engine limit.

        const frame = this.road.project(this.body.state.x, this.body.state.y);
        if (frame) {
            const edge = frame.halfWidthM + 1.7;
            const over = Math.abs(frame.lateralM) - edge;
            if (over > 0) {
                const side = Math.sign(frame.lateralM) || 1;
                this.body.shiftPosition(-side * frame.normalX * over, -side * frame.normalY * over);
                const impact = Math.min(1, over / 1.5);
                this.body.state.vx *= 1 - impact * 0.35;
                this.body.state.vy *= 1 - impact * 0.5;
                this.body.state.yawRate *= 1 - impact * 0.25;
                if (impact > 0.02) {
                    this.pushEvent(
                        "barrier",
                        "Barrier contact. Keep the car between the guardrails.",
                        1.5,
                    );
                }
            }
        }
        if (this.road.cityMode) this.resolveCityCollision();

        const pose = this.wheelPositions();
        const finalHeights = pose.map((position) => this.road.heightAt(position.x, position.y));
        this.body.state.z =
            (finalHeights[0]! + finalHeights[1]! + finalHeights[2]! + finalHeights[3]!) / 4;
        this.body.state.pitch = clamp(
            Math.atan2(
                (finalHeights[0]! + finalHeights[1]!) / 2 -
                    (finalHeights[2]! + finalHeights[3]!) / 2,
                this.config.wheelbaseM,
            ),
            -0.32,
            0.32,
        );
        this.body.state.roll = clamp(
            Math.atan2(
                (finalHeights[0]! + finalHeights[2]!) / 2 -
                    (finalHeights[1]! + finalHeights[3]!) / 2,
                this.config.trackM,
            ),
            -0.32,
            0.32,
        );
        if (this.handlingMode === "simulation") {
            this.body.state.pitch = clamp(
                this.body.state.pitch + this.suspensionPitchRad,
                -0.36,
                0.36,
            );
            this.body.state.roll = clamp(
                this.body.state.roll + this.suspensionRollRad,
                -0.36,
                0.36,
            );
        }

        const newInputOmega =
            this.gearbox.gear !== 0 ? this.outputShaftOmega() * ratio : this.neutralInputOmega;
        if (
            clutchResult.mode === "locked" &&
            this.gearbox.gear !== 0 &&
            this.gearbox.torqueFactor > 0.5
        ) {
            this.engine.setAngularVelocity(Math.max(0, newInputOmega));
        }

        if (this.engine.rpm > this.config.engine.redlineRpm - 80) {
            this.pushEvent("redline", "Rev limiter active.", 2);
        }
        if (clutchResult.temperatureC > 320) {
            this.pushEvent(
                "clutch-overheat",
                "Clutch is overheating. Let it cool and slip less.",
                4,
            );
        }
        if (this.wheels.some((wheel) => wheel.lockup)) {
            this.pushEvent("wheel-lock", "A wheel is locked. Ease the brake to keep steering.", 3);
        }

        this.recorder.update(dt, () => this.makeSample());
    }

    setHandlingMode(mode: HandlingMode): void {
        this.handlingMode = mode;
    }

    setAssists(assists: Partial<DrivingAssists>): void {
        Object.assign(this.assists, assists);
    }

    grabShifter(): void {
        if (this.gearbox.gear !== 0) this.shifter.setPositionForGear(this.gearbox.gear);
        this.shifter.grab();
    }

    releaseShifter(): void {
        if (!this.shifter.grabbed) return;
        const requested = this.shifter.release();
        const result = this.tryEngage(requested);
        if (!result.engaged) {
            this.shifter.setPositionForGear(this.gearbox.gear);
        } else if (requested !== 0) {
            this.pushEvent("gear-engaged", `Engaged ${gearLabel(requested)}.`, 0);
        }
    }

    toggleShifter(): void {
        if (this.shifter.grabbed) this.releaseShifter();
        else this.grabShifter();
    }

    cancelShifter(): void {
        if (!this.shifter.grabbed) return;
        this.shifter.cancel();
        this.shifter.setPositionForGear(this.gearbox.gear);
    }

    moveShifter(direction: "up" | "down" | "left" | "right"): boolean {
        if (!this.shifter.grabbed) {
            this.pushEvent("shift-hint", "Press Enter to grab the gear lever first.", 2);
            return false;
        }
        const result =
            direction === "up"
                ? this.shifter.moveUp()
                : direction === "down"
                  ? this.shifter.moveDown()
                  : direction === "left"
                    ? this.shifter.moveLeft()
                    : this.shifter.moveRight();
        return result.moved;
    }

    requestNeutral(): void {
        this.shifter.requestNeutral();
        this.gearbox.tryEngage(0, this.engagementContext());
        this.neutralInputOmega = 0;
        this.pushEvent("gear-engaged", "Selected neutral.", 0.4);
    }

    requestReverse(): void {
        this.shifter.requestReverse();
        const result = this.tryEngage(-1);
        if (!result.engaged) {
            this.shifter.setPositionForGear(this.gearbox.gear);
        }
    }

    selectGearDirect(gear: number): void {
        if (gear < -1 || gear > 6) return;
        if (gear === 0) {
            this.requestNeutral();
            return;
        }
        this.shifter.setPositionForGear(gear);
        const result = this.tryEngage(gear);
        if (!result.engaged) this.shifter.setPositionForGear(this.gearbox.gear);
    }

    private tryEngage(gear: number): EngagementResult {
        const result = this.gearbox.tryEngage(gear, this.engagementContext());
        this.lastEngagement = result;
        if (!result.engaged) {
            const message =
                result.reason === "reverse-lockout"
                    ? "Reverse is locked out above walking pace."
                    : "The synchronizer refused the shift. Press the clutch or match engine speed.";
            this.pushEvent(
                result.reason === "reverse-lockout" ? "reverse-blocked" : "gear-rejected",
                message,
                1.5,
            );
        }
        return result;
    }

    private applyLaunchControl(dt: number, playerThrottle: number): void {
        if (!this.launchControl) {
            this.launchState = "idle";
            return;
        }
        const speed = Math.abs(this.body.state.vx);
        const inGear = this.gearbox.gear > 0 && this.gearbox.torqueFactor > 0.5;

        if (this.launchState === "idle") {
            if (
                inGear &&
                this.engine.running &&
                speed < 1.2 &&
                this.controls.brake > 0.35 &&
                playerThrottle > 0.35
            ) {
                this.launchState = "holding";
                this.launchClutchPedal = 1;
            }
            return;
        }

        if (this.launchState === "holding") {
            if (!inGear || !this.engine.running || playerThrottle < 0.15) {
                this.launchState = "idle";
                this.launchClutchPedal = 1;
                return;
            }
            // Clutch fully open so the engine revs freely to the launch RPM.
            this.launchClutchPedal = 1;
            this.controls.clutchPedal = 1;
            const error = this.launchRpm - this.engine.rpm;
            this.controls.throttle = clamp(0.5 + error / 900, 0, 1);
            // Releasing the brake starts the launch; the clutch stays open until then.
            if (this.controls.brake <= 0.25) this.launchState = "releasing";
            return;
        }

        if (this.launchState === "releasing") {
            this.launchClutchPedal = Math.max(0, this.launchClutchPedal - dt / 0.45);
            this.controls.clutchPedal = this.launchClutchPedal;
            // Feed the engine through the clutch so the launch does not bog or stall.
            this.controls.throttle = Math.max(playerThrottle, 0.5);
            if (this.launchClutchPedal <= 0) {
                this.launchState = "launched";
                this.controls.clutchPedal = 0;
            }
            return;
        }

        // Launched: keep the clutch fully engaged until the driver grabs the lever,
        // selects neutral, stops, or the drivetrain stops making torque.
        if (
            this.gearbox.gear <= 0 ||
            this.shifter.grabbed ||
            !inGear ||
            (speed < 0.6 && this.controls.brake > 0.2)
        ) {
            this.launchState = "idle";
            return;
        }
        this.controls.clutchPedal = 0;
    }

    private resolveCityCollision(): void {
        const heading = this.body.state.heading;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        for (const offset of [-1.35, 0, 1.35]) {
            const px = this.body.state.x + cos * offset;
            const py = this.body.state.y + sin * offset;
            const push = this.road.resolveCollision(px, py, 1.05);
            if (!push) continue;
            this.body.shiftPosition(push.x, push.y);
            const worldVx = this.body.state.vx * cos - this.body.state.vy * sin;
            const worldVy = this.body.state.vx * sin + this.body.state.vy * cos;
            const length = Math.hypot(push.x, push.y) || 1;
            const nx = push.x / length;
            const ny = push.y / length;
            const into = worldVx * nx + worldVy * ny;
            let nextVx = worldVx;
            let nextVy = worldVy;
            if (into < 0) {
                nextVx -= nx * into * 1.15;
                nextVy -= ny * into * 1.15;
                if (-into > 2) {
                    this.pushEvent(
                        "barrier",
                        "Wall contact. Ease off the throttle and steer away.",
                        1.5,
                    );
                }
            }
            nextVx *= 0.82;
            nextVy *= 0.82;
            this.body.state.vx = nextVx * cos + nextVy * sin;
            this.body.state.vy = -nextVx * sin + nextVy * cos;
            this.body.state.yawRate *= 0.6;
        }
    }

    private outputShaftOmega(): number {
        return this.driveline.outputShaftOmega(
            [this.wheels[0].omega, this.wheels[1].omega],
            [this.wheels[2].omega, this.wheels[3].omega],
        );
    }

    private drivenWheelIndices(): number[] {
        if (this.driveline.drivetrain === "FWD") return [0, 1];
        if (this.driveline.drivetrain === "RWD") return [2, 3];
        return [0, 1, 2, 3];
    }

    private autoClutchPedal(dt: number): number {
        const open = (): number => this.moveAutoClutch(1, dt);
        if (this.shifter.grabbed || this.gearbox.gear === 0 || this.gearbox.torqueFactor < 0.99) {
            return open();
        }
        if (!this.engine.running) return open();
        const speed = Math.abs(this.body.state.vx);
        const throttle = this.controls.throttle;
        const brake = this.controls.brake + (this.controls.handbrake ? 1 : 0);
        const bite = this.config.clutch.bitePoint;
        const width = this.config.clutch.engagementWidth;
        if (speed < 0.35 && brake > 0.05) return open();

        const rpm = this.engine.rpm;
        const idle = this.config.engine.idleRpm;
        if (rpm < idle * 0.78) return open();
        if (throttle < 0.04 && speed < 4) {
            // Creep engagement: enough bite to move at idle without stalling.
            let target = (bite + width * 0.3) * clamp(1 - speed / 4, 0, 1);
            if (rpm < idle * 0.9) target = Math.min(1, target + 0.08);
            return this.moveAutoClutch(clamp(target, 0, 1), dt);
        }

        const targetRpm = idle + 350 + throttle * 2200;
        const launchPedal = clamp(bite + width * (0.32 - 0.27 * throttle), bite, 1);
        const closeWindow = 6 + throttle * 4;
        const closing = clamp(1 - speed / closeWindow, 0, 1);
        let target = clamp(launchPedal * closing, 0, 1);
        if (rpm < idle * 0.9) target = Math.min(1, target + 0.12);
        else if (rpm > targetRpm + 450) target = Math.min(1, target + 0.08);
        return this.moveAutoClutch(clamp(target, 0, 1), dt);
    }

    private moveAutoClutch(target: number, dt: number): number {
        const current = this.autoClutchPedalValue;
        const rate = target > current ? 7 : 2.6;
        const maxStep = rate * dt;
        this.autoClutchPedalValue = current + clamp(target - current, -maxStep, maxStep);
        return this.autoClutchPedalValue;
    }

    private engagementContext() {
        const outputOmega = this.outputShaftOmega();
        const inputOmega =
            this.gearbox.gear !== 0 ? outputOmega * this.gearbox.ratio : this.neutralInputOmega;
        return {
            clutchDisengaged:
                this.autoClutch || this.clutch.engagementForPedal(this.controls.clutchPedal) < 0.12,
            inputOmega,
            outputOmega,
            speedMps: Math.abs(this.body.state.vx),
        };
    }

    private wheelPositions(): Array<{ x: number; y: number }> {
        const heading = this.body.state.heading;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const halfTrack = this.config.trackM / 2;
        const a = this.config.wheelbaseM * (1 - this.config.frontWeightBias);
        const b = this.config.wheelbaseM * this.config.frontWeightBias;
        const offsets: Array<[number, number]> = [
            [a, -halfTrack],
            [a, halfTrack],
            [-b, -halfTrack],
            [-b, halfTrack],
        ];
        return offsets.map(([longitudinal, lateral]) => ({
            x: this.body.state.x + cos * longitudinal - sin * lateral,
            y: this.body.state.y + sin * longitudinal + cos * lateral,
        }));
    }

    getRenderState(alpha = 0): VehicleRenderState {
        const pose = this.body.interpolated(alpha);
        const speedMps = Math.hypot(pose.vx, pose.vy);
        const wheels = this.wheels.map((wheel, index) => ({
            omega: wheel.omega,
            steerAngleRad: index < 2 ? this.steering.angleRad : 0,
            normalLoadN: this.wheelLoads[index]!,
            slipRatio: wheel.slipRatio,
            compressionM: this.wheelCompressions[index]!,
            longitudinalForceN: wheel.longitudinalForceN,
        }));
        return {
            timeS: this.timeS,
            pose,
            speedMps,
            speedKph: speedMps * 3.6,
            rpm: this.engine.rpm,
            gear: this.gearbox.gear,
            gearLabel: gearLabel(this.gearbox.gear),
            throttle: this.controls.throttle,
            brake: this.controls.brake,
            clutchPedal: this.controls.clutchPedal,
            clutchBitePedal: this.config.clutch.bitePoint,
            clutchEngagementWidth: this.config.clutch.engagementWidth,
            handbrake: this.controls.handbrake,
            launchControlActive: this.launchState === "holding" || this.launchState === "releasing",
            launchControlPhase: this.launchState,
            steeringInput: this.controls.steering,
            steeringAngleRad: this.steering.angleRad,
            steeringWheelAngleRad: this.steering.steeringWheelAngleRad,
            ignition: this.controls.ignition,
            starter: this.controls.starter,
            engineRunning: this.engine.running,
            cranking: this.engine.cranking,
            fuelCut: this.engine.fuelCut,
            engineTorqueNm: this.lastEngineResult.torqueNm,
            clutchMode: this.lastClutchResult.mode,
            clutchSlipRadPerSec: this.lastClutchResult.slipRadPerSec,
            clutchCapacityNm: this.lastClutchResult.capacityNm,
            clutchEngagement: this.lastClutchResult.engagement,
            clutchTemperatureC: this.clutch.temperatureC,
            clutchWear: this.clutch.wear,
            gearboxTorqueFactor: this.gearbox.torqueFactor,
            shifterGate: this.shifter.visualGate,
            shifterSlot: this.shifter.visualSlot,
            shifterGrabbed: this.shifter.grabbed,
            sessionSurfaceMu: this.surfaceMu,
            slopeForward: this.slopeForward,
            slopeLateral: this.slopeLateral,
            wheelLocked: this.wheels.some((wheel) => wheel.lockup),
            wheels,
        };
    }

    getLatestTelemetry(): TelemetrySample | undefined {
        return this.recorder.latest();
    }

    drainEvents(): SimEvent[] {
        const result = this.events;
        this.events = [];
        return result;
    }

    reset(options: ResetOptions = {}): void {
        const x = options.x ?? 0;
        const y = options.y ?? 0;
        const heading = options.heading ?? 0;
        this.timeS = 0;
        this.body.reset(x, y, heading);
        this.road.syncHint(x, y);
        for (const wheel of this.wheels) wheel.reset();
        this.steering.reset();
        this.gearbox.reset(options.gear ?? 0);
        this.shifter.reset(options.gear ?? 0);
        this.clutch.reset();
        this.engine.reset();
        if (options.engineRunning) {
            this.engine.setAngularVelocity((this.config.engine.idleRpm * Math.PI) / 30);
            this.engine.setRunning(true);
        }
        this.neutralInputOmega =
            options.gear === 0 || options.gear === undefined ? this.engine.angularVelocity : 0;
        this.controls = {
            ...DEFAULT_CONTROLS,
            clutchPedal: options.clutchPedal ?? 1,
            ignition: options.ignition ?? Boolean(options.engineRunning),
        };
        this.lastEngineResult = this.makeEnginePlaceholder();
        this.lastClutchResult = this.makeClutchPlaceholder();
        this.lastEngagement = null;
        this.launchState = "idle";
        this.launchClutchPedal = 1;
        this.autoClutchPedalValue = 1;
        this.events = [];
        this.eventCooldowns.clear();
        this.recorder.clear();
        this.suspensionPitchRad = 0;
        this.suspensionRollRad = 0;
        this.surfaceMu =
            this.handlingMode === "simulation"
                ? this.road.surfaceAt(x, y).friction
                : this.road.surfaceMuAt(x, y);
        this.updateTerrainPose();
    }

    private updateTerrainPose(): void {
        const positions = this.wheelPositions();
        const heights = positions.map((position) => this.road.heightAt(position.x, position.y));
        this.body.state.z = (heights[0]! + heights[1]! + heights[2]! + heights[3]!) / 4;
        this.body.state.pitch = clamp(
            Math.atan2(
                (heights[0]! + heights[1]!) / 2 - (heights[2]! + heights[3]!) / 2,
                this.config.wheelbaseM,
            ),
            -0.32,
            0.32,
        );
        this.body.state.roll = clamp(
            Math.atan2(
                (heights[0]! + heights[2]!) / 2 - (heights[1]! + heights[3]!) / 2,
                this.config.trackM,
            ),
            -0.32,
            0.32,
        );
    }

    private makeSample(): TelemetrySample {
        return {
            t: this.timeS,
            x: this.body.state.x,
            y: this.body.state.y,
            z: this.body.state.z,
            heading: this.body.state.heading,
            speedMps: this.body.speedMps,
            forwardSpeed: this.body.state.vx,
            lateralSpeed: this.body.state.vy,
            yawRate: this.body.state.yawRate,
            engineRpm: this.engine.rpm,
            engineTorqueNm: this.lastEngineResult.torqueNm,
            clutchPedal: this.controls.clutchPedal,
            clutchSlipRadPerSec: this.lastClutchResult.slipRadPerSec,
            clutchTempC: this.clutch.temperatureC,
            clutchWear: this.clutch.wear,
            gear: this.gearbox.gear,
            throttle: this.controls.throttle,
            brake: this.controls.brake,
            steering: this.steering.angleRad,
            handbrake: this.controls.handbrake,
            running: this.engine.running,
            fuelCut: this.engine.fuelCut,
            frontSlip: this.wheels[0].slipRatio,
            rearSlip: this.wheels[2].slipRatio,
            wheelOmegas: this.wheelOmegas,
            wheelSteer: this.steering.angleRad,
            surfaceMu: this.surfaceMu,
            slope: this.slopeForward,
        };
    }

    private makeEnginePlaceholder(): EngineResult {
        return {
            rpm: 0,
            angularVelocity: 0,
            torqueNm: 0,
            combustionTorqueNm: 0,
            lossTorqueNm: 0,
            starterTorqueNm: 0,
            clutchTorqueNm: 0,
            running: false,
            cranking: false,
            fuelCut: false,
            idleThrottle: 0,
            effectiveThrottle: 0,
            stalledThisStep: false,
        };
    }

    private makeClutchPlaceholder(): ClutchResult {
        return {
            torqueNm: 0,
            capacityNm: 0,
            engagement: 0,
            slipRadPerSec: 0,
            slipPowerW: 0,
            mode: "open",
            temperatureC: this.config.clutch.ambientTempC,
            wear: 0,
            heatAddedJ: 0,
        };
    }

    private pushEvent(type: SimEventType, message: string, cooldownS: number): void {
        const now = this.timeS;
        const nextAllowed = this.eventCooldowns.get(type) ?? 0;
        if (now < nextAllowed) return;
        if (cooldownS > 0) this.eventCooldowns.set(type, now + cooldownS);
        this.events.push({ timeS: now, type, message });
        if (this.events.length > 30) this.events.shift();
    }
}
