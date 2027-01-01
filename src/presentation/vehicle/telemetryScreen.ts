import { DynamicTexture, Scene } from "../babylon";
import type { VehicleRenderState } from "../../simulation/vehicle/VehicleTypes";

export class TelemetryScreen {
    readonly texture: DynamicTexture;

    constructor(scene: Scene, redlineRpm: number) {
        this.texture = new DynamicTexture(
            "cockpit-display-texture",
            { width: 1024, height: 640 },
            scene,
            true,
        );
        this.draw(null, redlineRpm);
    }

    draw(state: VehicleRenderState | null, redlineRpm: number): void {
        const texture = this.texture;
        const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
        // Draw at 2x for a crisp 1024x640 texture while keeping the 512x320 layout grid.
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        const W = 512;
        const H = 320;
        const fps = (value: number, fallback = 0): number =>
            Number.isFinite(value) ? value : fallback;
        const clamp = (value: number): number => Math.max(0, Math.min(1, value));
        const rounded = (x: number, y: number, w: number, h: number, r: number): void => {
            const radius = Math.min(r, w / 2, h / 2);
            ctx.beginPath();
            ctx.moveTo(x + radius, y);
            ctx.arcTo(x + w, y, x + w, y + h, radius);
            ctx.arcTo(x + w, y + h, x, y + h, radius);
            ctx.arcTo(x, y + h, x, y, radius);
            ctx.arcTo(x, y, x + w, y, radius);
            ctx.closePath();
        };
        const fillRound = (
            x: number,
            y: number,
            w: number,
            h: number,
            r: number,
            fill: string,
            stroke?: string,
        ): void => {
            rounded(x, y, w, h, r);
            ctx.fillStyle = fill;
            ctx.fill();
            if (stroke) {
                ctx.strokeStyle = stroke;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        };

        ctx.fillStyle = "#08111a";
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = "rgba(95, 170, 205, 0.12)";
        ctx.fillRect(0, 0, W, 40);
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = "left";
        ctx.fillStyle = "#e8b04b";
        ctx.font = '700 23px "Noto Sans"';
        ctx.fillText("BITE POINT", 20, 28);

        // Header status badges, right aligned.
        const badges: Array<[string, string, string]> = [];
        if (state?.launchControlActive) badges.push(["Launch", "#ffe4b0", "#3a2910"]);
        if (state?.handbrake) badges.push(["Handbrake", "#ffd6cd", "#3d1c18"]);
        if (state?.wheelLocked) badges.push(["Wheel lock", "#ffd6cd", "#3d1c18"]);
        if (state?.engineRunning ?? false) badges.push(["Engine on", "#b9e8c4", "#12301f"]);
        else badges.push(["Engine off", "#ddc4be", "#351b17"]);
        let badgeRight = W - 14;
        ctx.font = '600 15px "Noto Sans"';
        for (const [label, color, background] of badges) {
            const width = Math.ceil(ctx.measureText(label).width) + 14;
            badgeRight -= width;
            fillRound(badgeRight, 9, width, 24, 5, background);
            ctx.fillStyle = color;
            ctx.textAlign = "left";
            ctx.fillText(label, badgeRight + 7, 26);
            badgeRight -= 4;
        }

        const speed = state ? Math.max(0, fps(state.speedKph)) : 0;
        const gear = state?.gearLabel ?? "N";
        const rpm = state ? Math.max(0, fps(state.rpm)) : 0;
        const redline = redlineRpm;
        const rpmScale = Math.max(1000, Math.ceil((redline * 1.1) / 1000) * 1000);
        const rpmFraction = clamp(rpm / rpmScale);
        const redlineFraction = clamp(redline / rpmScale);

        // Speed.
        ctx.textAlign = "left";
        ctx.fillStyle = "#9fb4c0";
        ctx.font = '600 15px "Noto Sans"';
        ctx.fillText("SPEED", 24, 64);
        const speedText = Math.round(speed).toString();
        ctx.fillStyle = "#f4f8fa";
        ctx.font = '700 86px "Noto Sans"';
        ctx.fillText(speedText, 22, 136);
        const speedWidth = ctx.measureText(speedText).width;
        ctx.fillStyle = "#a8bcc8";
        ctx.font = '600 20px "Noto Sans"';
        ctx.fillText("km/h", 22 + speedWidth + 10, 133);

        // Gear.
        fillRound(356, 50, 132, 92, 10, "#0a141c", "#c58a3c");
        ctx.textAlign = "center";
        const gearNumber = state?.gear ?? 0;
        const shiftCue =
            gearNumber > 0 && gearNumber < 6 && rpm > redline * 0.9
                ? "SHIFT UP"
                : gearNumber > 1 && rpm > 0 && rpm < redline * 0.3
                  ? "SHIFT DOWN"
                  : null;
        ctx.fillStyle = shiftCue ? "#ffd07a" : "#9bb0bc";
        ctx.font = '700 14px "Noto Sans"';
        ctx.fillText(shiftCue ?? "GEAR", 422, 72);
        ctx.fillStyle = "#e8b04b";
        ctx.font = '700 58px "Noto Sans"';
        ctx.fillText(gear, 422, 126);
        ctx.textAlign = "left";

        // RPM bar.
        ctx.fillStyle = "#9fb4c0";
        ctx.font = '600 15px "Noto Sans"';
        ctx.fillText("RPM", 24, 158);
        ctx.textAlign = "right";
        ctx.fillStyle = "#dce7ee";
        ctx.font = '600 17px "Noto Sans"';
        ctx.fillText(`${Math.round(rpm)} rpm`, W - 24, 158);
        ctx.textAlign = "left";
        fillRound(24, 165, W - 48, 13, 6, "#16242f");
        fillRound(
            24 + (W - 48) * redlineFraction,
            165,
            (W - 48) * (1 - redlineFraction),
            13,
            6,
            "rgba(196, 74, 52, 0.35)",
        );
        const rpmColor =
            rpm > redline * 0.92 ? "#ff856e" : rpm > redline * 0.75 ? "#f0b64c" : "#5fc0df";
        if (rpmFraction > 0) {
            fillRound(24, 165, Math.max(6, (W - 48) * rpmFraction), 13, 6, rpmColor);
        }

        // Pedal bars.
        const pedalRows: Array<[string, number, string, string]> = [];
        const clutchState =
            state?.clutchMode === "slipping"
                ? "Slipping"
                : state?.clutchMode === "locked"
                  ? "Engaged"
                  : "Open";
        const clutchStateColor =
            state?.clutchMode === "slipping"
                ? "#ffc266"
                : state?.clutchMode === "locked"
                  ? "#8fe0a0"
                  : "#a9bcc7";
        pedalRows.push([
            `Clutch ${clutchState}`,
            state ? clamp(fps(state.clutchPedal)) : 0,
            "#6fb1ff",
            clutchStateColor,
        ]);
        pedalRows.push(["Throttle", state ? clamp(fps(state.throttle)) : 0, "#79d68a", "#a9bcc7"]);
        pedalRows.push(["Brake", state ? clamp(fps(state.brake)) : 0, "#ff7f70", "#a9bcc7"]);
        let pedalY = 188;
        for (const [label, value, color, labelColor] of pedalRows) {
            ctx.fillStyle = labelColor;
            ctx.font = '600 14px "Noto Sans"';
            ctx.fillText(label, 24, pedalY + 12);
            fillRound(132, pedalY + 1, 270, 13, 6, "#16242f");
            if (value > 0.005) {
                fillRound(132, pedalY + 1, Math.max(6, 270 * value), 13, 6, color);
            }
            ctx.textAlign = "right";
            ctx.fillStyle = value > 0.005 ? "#eef5f8" : "#6f8592";
            ctx.font = '600 16px "Noto Sans"';
            ctx.fillText(`${Math.round(value * 100)}%`, W - 24, pedalY + 13);
            ctx.textAlign = "left";
            pedalY += 26;
        }

        // Footer statistics.
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(24, 272, W - 48, 1);
        const steering = state?.steeringInput ?? 0;
        const steeringText =
            Math.abs(steering) < 0.02
                ? "Center"
                : `${steering < 0 ? "Left" : "Right"} ${Math.round(Math.abs(steering) * 100)}%`;
        const stats: Array<[string, string]> = [
            ["Torque", `${Math.round(fps(state?.engineTorqueNm ?? 0))} Nm`],
            ["Clutch temp", `${Math.round(fps(state?.clutchTemperatureC ?? 0))} °C`],
            ["Steering", steeringText],
            ["Grip", `${fps(state?.sessionSurfaceMu ?? 1, 1).toFixed(2)}`],
        ];
        const columnWidth = (W - 48) / stats.length;
        for (let index = 0; index < stats.length; index += 1) {
            const x = 24 + index * columnWidth;
            ctx.fillStyle = "#8fa6b3";
            ctx.font = '600 11px "Noto Sans"';
            ctx.fillText(stats[index]![0], x, 287);
            ctx.fillStyle = "#eef5f8";
            ctx.font = '600 16px "Noto Sans"';
            ctx.fillText(stats[index]![1], x, 307);
        }

        texture.update(false);
    }
}
