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
import { ShapePreservingCurve } from "../core/MathUtils";
import { TelemetryRecorder, type TelemetrySample } from "../telemetry/TelemetryRecorder";
import { gearLabel, type VehicleRenderState } from "./VehicleTypes";
import {
    createDrivingAssists,
    DEFAULT_DRIVING_MODE,
    type DrivingAssists,
    type HandlingMode,
} from "./DrivingMode";
import { buildRenderState } from "./VehicleRenderState";
import { resetVehicle } from "./VehicleReset";
import { stepVehicle } from "./VehicleStep";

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

// Internal state is readable by the sibling vehicle modules that share the step and
// render logic, so it stays public instead of private.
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
    neutralInputOmega = 0;
    launchState: "idle" | "holding" | "releasing" | "launched" = "idle";
    launchClutchPedal = 1;
    autoClutchPedalValue = 1;
    readonly launchRpm: number;
    events: SimEvent[] = [];
    eventCooldowns = new Map<SimEventType, number>();
    wheelLoads: [number, number, number, number] = [0, 0, 0, 0];
    wheelCompressions: [number, number, number, number] = [0, 0, 0, 0];
    slopeForward = 0;
    slopeLateral = 0;
    surfaceMu = 1;
    suspensionPitchRad = 0;
    suspensionRollRad = 0;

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
        stepVehicle(this, dt, controls);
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

    outputShaftOmega(): number {
        return this.driveline.outputShaftOmega(
            [this.wheels[0].omega, this.wheels[1].omega],
            [this.wheels[2].omega, this.wheels[3].omega],
        );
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

    getRenderState(alpha = 0): VehicleRenderState {
        return buildRenderState(this, alpha);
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
        resetVehicle(this, options, DEFAULT_CONTROLS);
    }

    makeEnginePlaceholder(): EngineResult {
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

    makeClutchPlaceholder(): ClutchResult {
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

    pushEvent(type: SimEventType, message: string, cooldownS: number): void {
        const now = this.timeS;
        const nextAllowed = this.eventCooldowns.get(type) ?? 0;
        if (now < nextAllowed) return;
        if (cooldownS > 0) this.eventCooldowns.set(type, now + cooldownS);
        this.events.push({ timeS: now, type, message });
        if (this.events.length > 30) this.events.shift();
    }
}
