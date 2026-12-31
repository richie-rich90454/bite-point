import type { VehicleRenderState } from "../simulation/vehicle/VehicleTypes";
import type { SpeedUnits } from "../settings/SettingsRepository";

const AMBER = "#d4a24f";
const AMBER_BRIGHT = "#ecc27a";
const AMBER_DIM = "rgba(212, 162, 79, 0.3)";
const TEXT = "#eef1f3";
const TEXT_SECONDARY = "#c5ccd1";
const MUTED = "rgba(197, 204, 209, 0.6)";
const RED = "#e0806f";
const SAGE = "#8bc78f";
const FONT = "'Noto Sans'";
const DEFAULT_SPEEDOMETER_MAX_KPH = 260;

export interface DashboardPresenterOptions {
    speedometerMaxKph?: number;
    maxRpm?: number;
    units?: SpeedUnits;
}

export class DashboardPresenter {
    private readonly context: CanvasRenderingContext2D;
    private speedometerMaxKph: number;
    private maxRpm: number;
    private units: SpeedUnits;
    private width = 0;
    private height = 0;
    private dpr = 1;

    constructor(
        private readonly canvas: HTMLCanvasElement,
        options: DashboardPresenterOptions = {},
    ) {
        const context = canvas.getContext("2d");
        if (!context) throw new Error("The dashboard canvas could not be created.");
        this.context = context;
        const configured = options.speedometerMaxKph;
        this.speedometerMaxKph =
            typeof configured === "number" && Number.isFinite(configured) && configured > 0
                ? configured
                : DEFAULT_SPEEDOMETER_MAX_KPH;
        this.maxRpm = options.maxRpm ?? 9000;
        this.units = options.units ?? "metric";
        canvas.style.fontVariantNumeric = "tabular-nums";
    }

    setUnits(units: SpeedUnits): void {
        this.units = units;
    }

    setLimits(options: DashboardPresenterOptions): void {
        if (
            typeof options.speedometerMaxKph === "number" &&
            Number.isFinite(options.speedometerMaxKph) &&
            options.speedometerMaxKph > 0
        ) {
            this.speedometerMaxKph = options.speedometerMaxKph;
        }
        if (
            typeof options.maxRpm === "number" &&
            Number.isFinite(options.maxRpm) &&
            options.maxRpm > 0
        ) {
            this.maxRpm = options.maxRpm;
        }
    }

    draw(state: VehicleRenderState, shifterGrabbed: boolean): void {
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (rect.width !== this.width || rect.height !== this.height || dpr !== this.dpr) {
            this.width = rect.width;
            this.height = rect.height;
            this.dpr = dpr;
            this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
            this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
        }
        const context = this.context;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, rect.width, rect.height);

        const scale = Math.min(rect.width / 560, rect.height / 200);
        context.save();
        context.translate((rect.width - 560 * scale) / 2, (rect.height - 200 * scale) / 2);
        context.scale(scale, scale);

        this.drawPlaque();
        this.drawShiftLights(state);
        this.drawTachometer(state, 122, 108);
        this.drawSpeedometer(state, 282, 104);
        this.drawGear(state, 426, 76, shifterGrabbed);
        this.drawPedals(state, 448, 130);
        this.drawShifter(state, 347, 164);

        context.restore();
    }

    private drawPlaque(): void {
        const context = this.context;
        const fill = context.createLinearGradient(0, 4, 0, 196);
        fill.addColorStop(0, "rgba(24, 27, 31, 0.97)");
        fill.addColorStop(0.5, "rgba(15, 18, 21, 0.97)");
        fill.addColorStop(1, "rgba(8, 10, 12, 0.98)");
        roundedRect(context, 12, 4, 536, 192, 10);
        context.fillStyle = fill;
        context.fill();
        context.strokeStyle = "rgba(255, 255, 255, 0.09)";
        context.lineWidth = 1;
        context.stroke();

        const sheen = context.createLinearGradient(0, 4, 0, 42);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0.06)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        roundedRect(context, 13, 5, 534, 36, 9);
        context.fillStyle = sheen;
        context.fill();

        context.fillStyle = AMBER;
        context.font = `600 12px ${FONT}`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("Bite Point", 280, 17);
        context.fillStyle = MUTED;
        context.font = `400 11px ${FONT}`;
        context.fillText("Instrument cluster", 280, 30);
    }

    private drawShiftLights(state: VehicleRenderState): void {
        const context = this.context;
        const count = 9;
        const width = 12;
        const gap = 4;
        const total = count * width + (count - 1) * gap;
        const startX = 280 - total / 2;
        const fraction = Math.min(1, Math.max(0, state.rpm / this.maxRpm));
        for (let index = 0; index < count; index += 1) {
            const threshold = 0.68 + (0.97 - 0.68) * (index / (count - 1));
            const lit = state.engineRunning && fraction >= threshold;
            const color = index < 3 ? SAGE : index < 7 ? AMBER : RED;
            context.fillStyle = lit ? color : "rgba(255,255,255,0.08)";
            if (lit) {
                context.shadowColor = color;
                context.shadowBlur = 8;
            }
            roundedRect(context, startX + index * (width + gap), 38, width, 4, 2);
            context.fill();
            context.shadowBlur = 0;
        }
        context.shadowColor = "transparent";
        if (state.fuelCut) {
            context.fillStyle = RED;
            context.font = `600 11px ${FONT}`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText("Limiter", 280, 52);
        }
    }

    private drawTachometer(state: VehicleRenderState, cx: number, cy: number): void {
        const context = this.context;
        const radius = 72;
        const start = Math.PI * 0.75;
        const end = Math.PI * 2.25;
        const fraction = Math.min(1, Math.max(0, state.rpm / this.maxRpm));
        const redlineFraction = 0.94;

        const disc = context.createRadialGradient(cx, cy - 8, 8, cx, cy, radius + 4);
        disc.addColorStop(0, "rgba(255, 255, 255, 0.04)");
        disc.addColorStop(1, "rgba(255, 255, 255, 0)");
        context.beginPath();
        context.arc(cx, cy, radius + 6, 0, Math.PI * 2);
        context.fillStyle = disc;
        context.fill();

        context.beginPath();
        context.arc(cx, cy, radius, start, end);
        context.lineWidth = 4;
        context.strokeStyle = "rgba(255, 255, 255, 0.09)";
        context.stroke();

        context.beginPath();
        context.arc(cx, cy, radius, start + (end - start) * redlineFraction, end);
        context.lineWidth = 4;
        context.strokeStyle = "rgba(168, 73, 66, 0.55)";
        context.stroke();

        if (fraction > 0.002) {
            context.beginPath();
            context.arc(cx, cy, radius, start, start + (end - start) * fraction);
            context.lineWidth = 4;
            context.lineCap = "round";
            context.strokeStyle = fraction > redlineFraction ? RED : AMBER;
            context.stroke();
            context.lineCap = "butt";
        }

        for (let index = 0; index <= 36; index += 1) {
            const angle = start + (end - start) * (index / 36);
            const major = index % 4 === 0;
            const inner = radius - (major ? 11 : 5);
            const outer = radius - 1;
            context.beginPath();
            context.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
            context.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
            context.strokeStyle =
                index / 36 >= redlineFraction
                    ? "rgba(168, 73, 66, 0.82)"
                    : major
                      ? "rgba(197, 204, 209, 0.72)"
                      : "rgba(197, 204, 209, 0.26)";
            context.lineWidth = major ? 1.5 : 0.8;
            context.stroke();
        }

        for (let index = 1; index <= 9; index += 1) {
            const angle = start + (end - start) * (index / 9);
            context.fillStyle = index / 9 >= redlineFraction ? RED : TEXT_SECONDARY;
            context.font = `500 13px ${FONT}`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(
                String(index),
                cx + Math.cos(angle) * (radius - 23),
                cy + Math.sin(angle) * (radius - 23),
            );
        }

        const needleAngle = start + (end - start) * fraction;
        context.save();
        context.shadowColor = fraction > redlineFraction ? RED : AMBER_BRIGHT;
        context.shadowBlur = 8;
        context.beginPath();
        context.moveTo(cx - Math.cos(needleAngle) * 10, cy - Math.sin(needleAngle) * 10);
        context.lineTo(
            cx + Math.cos(needleAngle) * (radius - 16),
            cy + Math.sin(needleAngle) * (radius - 16),
        );
        context.strokeStyle = fraction > redlineFraction ? RED : AMBER_BRIGHT;
        context.lineWidth = 2.2;
        context.lineCap = "round";
        context.stroke();
        context.restore();

        const cap = context.createRadialGradient(cx - 1, cy - 1, 1, cx, cy, 7);
        cap.addColorStop(0, "#5a5548");
        cap.addColorStop(1, "#141416");
        context.beginPath();
        context.arc(cx, cy, 7, 0, Math.PI * 2);
        context.fillStyle = cap;
        context.fill();
        context.strokeStyle = AMBER_DIM;
        context.lineWidth = 1;
        context.stroke();

        context.fillStyle = TEXT;
        context.font = `500 18px ${FONT}`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(`${Math.max(0, state.rpm).toFixed(0)}`, cx, cy + 35);
        context.fillStyle = MUTED;
        context.font = `500 11px ${FONT}`;
        context.fillText("rpm", cx, cy + 51);
    }

    private drawSpeedometer(state: VehicleRenderState, cx: number, cy: number): void {
        const context = this.context;
        const imperial = this.units === "imperial";
        const displayedSpeed = imperial ? state.speedKph * 0.621371 : state.speedKph;
        const displayedMax = imperial ? this.speedometerMaxKph * 0.621371 : this.speedometerMaxKph;
        const speedFraction = Math.min(1, Math.max(0, displayedSpeed) / displayedMax);
        const arcRadius = 54;
        const arcCenterY = cy - 6;
        const arcStart = Math.PI * 1.18;
        const arcSpan = Math.PI * 0.64;

        context.beginPath();
        context.arc(cx, arcCenterY, arcRadius, arcStart, arcStart + arcSpan);
        context.strokeStyle = "rgba(255, 255, 255, 0.1)";
        context.lineWidth = 3;
        context.stroke();
        if (speedFraction > 0.002) {
            const speedArc = context.createLinearGradient(
                cx - arcRadius,
                arcCenterY,
                cx + arcRadius,
                arcCenterY,
            );
            speedArc.addColorStop(0, "rgba(212, 162, 79, 0.35)");
            speedArc.addColorStop(1, AMBER);
            context.beginPath();
            context.arc(cx, arcCenterY, arcRadius, arcStart, arcStart + arcSpan * speedFraction);
            context.strokeStyle = speedArc;
            context.lineWidth = 3;
            context.lineCap = "round";
            context.stroke();
            context.lineCap = "butt";
        }

        const speedText = Math.max(0, displayedSpeed).toFixed(0);
        let fontSize = 48;
        context.font = `500 ${fontSize}px ${FONT}`;
        const maxWidth = 150;
        while (fontSize > 24 && context.measureText(speedText).width > maxWidth) {
            fontSize -= 2;
            context.font = `500 ${fontSize}px ${FONT}`;
        }
        context.fillStyle = TEXT;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(speedText, cx, cy + 1);
        context.fillStyle = MUTED;
        context.font = `500 12px ${FONT}`;
        context.fillText(imperial ? "mph" : "km/h", cx, cy + 32);

        const surface = state.sessionSurfaceMu < 0.8 ? "Wet" : "Dry";
        context.font = `400 12px ${FONT}`;
        context.fillStyle = state.sessionSurfaceMu < 0.8 ? SAGE : MUTED;
        context.fillText(surface, cx, cy + 54);
    }

    private drawGear(state: VehicleRenderState, x: number, y: number, grabbed: boolean): void {
        const context = this.context;
        const boxFill = context.createLinearGradient(0, y - 40, 0, y + 30);
        boxFill.addColorStop(
            0,
            grabbed ? "rgba(212, 162, 79, 0.16)" : "rgba(255, 255, 255, 0.045)",
        );
        boxFill.addColorStop(
            1,
            grabbed ? "rgba(212, 162, 79, 0.05)" : "rgba(255, 255, 255, 0.015)",
        );
        roundedRect(context, x - 28, y - 40, 56, 72, 5);
        context.fillStyle = boxFill;
        context.fill();
        context.strokeStyle = grabbed ? AMBER : "rgba(255, 255, 255, 0.12)";
        context.lineWidth = 1;
        context.stroke();

        context.fillStyle = grabbed ? AMBER_BRIGHT : TEXT;
        context.font = `500 42px ${FONT}`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(state.gearLabel, x, y - 2);
        const phase = state.launchControlPhase ?? "idle";
        if (phase !== "idle") {
            context.fillStyle = phase === "launched" ? SAGE : AMBER_BRIGHT;
            context.font = `600 11px ${FONT}`;
            context.fillText(
                phase === "holding" ? "Armed" : phase === "releasing" ? "Launch" : "Go",
                x,
                y + 24,
            );
            return;
        }
        context.fillStyle = MUTED;
        context.font = `500 11px ${FONT}`;
        context.fillText(grabbed ? "Lever" : "Gear", x, y + 24);
    }

    private drawPedals(state: VehicleRenderState, x: number, y: number): void {
        const context = this.context;
        const bars: Array<{ label: string; value: number; color: string }> = [
            { label: "C", value: state.clutchPedal, color: AMBER },
            { label: "B", value: state.brake, color: RED },
            { label: "T", value: state.throttle, color: SAGE },
        ];
        const low = state.clutchBitePedal - state.clutchEngagementWidth / 2;
        const high = state.clutchBitePedal + state.clutchEngagementWidth / 2;
        bars.forEach((bar, index) => {
            const bx = x + index * 28;
            roundedRect(context, bx, y, 15, 46, 2);
            context.fillStyle = "rgba(255, 255, 255, 0.045)";
            context.fill();
            context.strokeStyle = "rgba(255, 255, 255, 0.08)";
            context.lineWidth = 1;
            context.stroke();

            if (index === 0) {
                context.fillStyle = "rgba(212, 162, 79, 0.12)";
                context.fillRect(bx + 1, y + 46 - high * 44, 13, (high - low) * 44);
                context.strokeStyle = AMBER_DIM;
                context.beginPath();
                context.moveTo(bx - 2, y + 46 - high * 44);
                context.lineTo(bx + 17, y + 46 - high * 44);
                context.stroke();
            }

            const height = Math.max(0, Math.min(1, bar.value)) * 44;
            if (height > 0) {
                context.fillStyle = bar.color;
                context.fillRect(bx + 2, y + 46 - height, 11, height);
            }
            context.fillStyle =
                index === 0 && bar.value > low && bar.value < high ? AMBER_BRIGHT : MUTED;
            context.font = `500 11px ${FONT}`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(bar.label, bx + 7.5, y + 56);
        });
    }

    private drawShifter(state: VehicleRenderState, x: number, y: number): void {
        const context = this.context;
        const gateSpacing = 16;
        const slotHeight = 10;
        const positions: Array<[number, number, string, number]> = [
            [0, -1, "1", 1],
            [0, 1, "2", 2],
            [1, -1, "3", 3],
            [1, 1, "4", 4],
            [2, -1, "5", 5],
            [2, 1, "6", 6],
            [3, -1, "R", -1],
        ];
        context.strokeStyle = "rgba(197, 204, 209, 0.22)";
        context.lineWidth = 1;
        for (let gate = 0; gate < 4; gate += 1) {
            const gx = x + (gate - 1) * gateSpacing;
            context.beginPath();
            context.moveTo(gx, y - slotHeight);
            context.lineTo(gx, y + slotHeight);
            context.stroke();
        }
        context.beginPath();
        context.moveTo(x - gateSpacing, y);
        context.lineTo(x + gateSpacing * 2, y);
        context.stroke();

        for (const [gate, slot, label, gear] of positions) {
            const gx = x + (gate - 1) * gateSpacing;
            const gy = y + slot * slotHeight;
            context.fillStyle = state.gear === gear ? AMBER_BRIGHT : MUTED;
            context.font = `500 12px ${FONT}`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(label, gx + 7, gy);
        }

        const leverX = x + (state.shifterGate - 1) * gateSpacing;
        const leverY = y + state.shifterSlot * slotHeight;
        context.beginPath();
        context.moveTo(leverX, leverY - 4);
        context.lineTo(leverX + 4, leverY);
        context.lineTo(leverX, leverY + 4);
        context.lineTo(leverX - 4, leverY);
        context.closePath();
        context.fillStyle = state.shifterGrabbed ? AMBER_BRIGHT : TEXT_SECONDARY;
        context.fill();
    }
}

function roundedRect(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): void {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
}
